<script lang="ts">
  import TagForm from '../../shared/ui/TagForm.svelte';
  import type { VideoDetail } from '../video/model';
  import type { CollectionOption } from '../video/api/collections';
  import type { RegenerateVideoAllCandidate } from '../video/api/video';
  import {
    createVideoPreviewSession,
    getVideoSavePatch,
    reduceVideoPreviewSession,
    type VideoDraft,
    type VideoPreviewField,
    type VideoPreviewSession,
  } from './session';

  type Props = {
    video: VideoDetail;
    entryId: string | null;
    mode: 'new-full' | 'saved-full' | 'saved-targeted';
    targetField?: VideoPreviewField | undefined;
    actionKind?: 'regeneration' | 'ai-edit' | undefined;
    caseLabel?: string | undefined;
    collections: readonly (CollectionOption | string)[];
    onCreateCollection?: (name: string) => Promise<CollectionOption>;
    onSave: (patch: Partial<VideoDraft>) => Promise<{ ok: true } | { ok: false; message: string }>;
    onDiscard: () => void;
    onClosed?: ((saved: boolean) => void) | undefined;
    onRegenerate?: (field: VideoPreviewField, instruction: string) => Promise<string | string[]>;
    onRegenerateAll?: (instruction: string) => Promise<RegenerateVideoAllCandidate>;
    onAiEdit?: (field: VideoPreviewField, instruction: string) => Promise<string | string[]>;
  };

  let {
    video,
    entryId,
    mode,
    collections,
    onSave,
    onDiscard,
    onClosed,
    onRegenerate,
    onRegenerateAll,
    onAiEdit,
    onCreateCollection,
    targetField,
    actionKind = 'regeneration',
    caseLabel,
  }: Props = $props();

  const initialEntryId = entryId;
  const initialMode = mode;
  const initialVideo = video;
  const initialTargetField = targetField;

  const isTargeted = initialMode === 'saved-targeted';

  let session = $state<VideoPreviewSession>(
    createVideoPreviewSession({
      entryId: initialEntryId,
      mode:
        initialMode === 'new-full'
          ? 'new-full'
          : initialMode === 'saved-targeted'
            ? 'saved-targeted'
            : 'saved-full',
      video: initialVideo,
      ...(isTargeted && initialTargetField ? { targetField: initialTargetField } : {}),
    }),
  );
  let saving = $state(false);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  let instruction = $state('');
  let lastActions = $state<Partial<Record<VideoPreviewField, 'regeneration' | 'ai-edit'>>>({});
  let extraCollections = $state<CollectionOption[]>([]);
  let newCollectionOpen = $state(false);
  let newCollectionName = $state('');
  let creatingCollection = $state(false);
  let collectionError = $state<string | null>(null);

  const actionFields: VideoPreviewField[] = ['summary', 'category', 'tags'];
  const regenerateFields: Array<'summary' | 'category' | 'tags'> = ['summary', 'category', 'tags'];
  const fieldLabels: Record<VideoPreviewField, string> = {
    title: 'Title',
    watchStatus: 'Watch status',
    collectionIds: 'Collection',
    summary: 'Summary',
    notes: 'Notes',
    category: 'Category',
    tags: 'Tags',
  };

  const activeFields: VideoPreviewField[] =
    isTargeted && initialTargetField ? [initialTargetField] : actionFields;
  const targetedAiOnly = isTargeted && actionKind === 'ai-edit';

  const collectionOptions = $derived.by(() => {
    const base = collections.map((collection) =>
      typeof collection === 'string' ? { id: collection, name: collection } : collection,
    );
    const seen = new Set(base.map((collection) => collection.id));
    const items = [...base, ...extraCollections.filter((collection) => !seen.has(collection.id))];
    const current = session.draft.collectionIds[0] ?? '';
    if (current && !items.some((collection) => collection.id === current)) {
      return [{ id: current, name: current }, ...items];
    }
    return items;
  });

  // Full saves need a collection; targeted saves never touch collections.
  const collectionMissing = $derived(!isTargeted && session.draft.collectionIds.length === 0);
  const saveDisabled = $derived(isTargeted ? session.dirtyFields.length === 0 : collectionMissing);

  function updateField(field: VideoPreviewField, value: VideoDraft[VideoPreviewField]) {
    session = reduceVideoPreviewSession(session, {
      type: 'editField',
      field,
      value,
    });
    error = null;
  }

  function normalizeFieldValue(
    field: VideoPreviewField,
    value: string | string[],
  ): VideoDraft[VideoPreviewField] {
    if (field === 'tags') return value as unknown as string[];
    if (field === 'category') {
      return Array.isArray(value) ? (value[0] ?? null) : (value as string);
    }
    return value as string;
  }

  function canRegenerate(field: VideoPreviewField): boolean {
    return (
      actionFields.includes(field) &&
      !targetedAiOnly &&
      session.draft.summary !== null &&
      session.pendingFields.length === 0
    );
  }

  function canAiEdit(field: VideoPreviewField): boolean {
    if (session.pendingFields.length > 0) return false;
    if (field === 'summary') return session.draft.summary !== null;
    return true;
  }

  async function createNewCollection() {
    const name = newCollectionName.trim();
    if (!name) {
      collectionError = 'Enter a collection name.';
      return;
    }
    if (!onCreateCollection) return;

    creatingCollection = true;
    collectionError = null;
    try {
      const created = await onCreateCollection(name);
      extraCollections = [...extraCollections, created];
      updateField('collectionIds', [created.id]);
      newCollectionOpen = false;
      newCollectionName = '';
    } catch (caught) {
      collectionError =
        caught instanceof Error ? caught.message : 'Could not create the collection.';
    } finally {
      creatingCollection = false;
    }
  }

  function handleCollectionChange(value: string) {
    if (value === '__new__') {
      newCollectionOpen = true;
      newCollectionName = '';
      collectionError = null;
      return;
    }
    newCollectionOpen = false;
    updateField('collectionIds', value ? [value] : []);
  }

  async function runRegenerateAll() {
    if (isTargeted || session.status !== 'open' || session.pendingFields.length > 0) {
      return;
    }

    const callback = onRegenerateAll;
    if (!callback) {
      error = 'Regenerate all is not wired yet.';
      return;
    }

    const next = reduceVideoPreviewSession(session, {
      type: 'requestRegeneration',
      fields: regenerateFields,
      instruction,
    });
    if (next === session) return;
    session = next;

    let result: RegenerateVideoAllCandidate;
    try {
      result = await callback(instruction);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Regenerate all failed.';
      return;
    }

    for (const field of regenerateFields) {
      const value = result.values[field];
      if (value === undefined) {
        lastActions[field] = 'regeneration';
        session = reduceVideoPreviewSession(session, {
          type: 'regenerationFailed',
          field,
          error: result.errors[field] ?? 'No candidate was returned.',
        });
        continue;
      }
      lastActions[field] = 'regeneration';
      session = reduceVideoPreviewSession(session, {
        type: 'regenerationSucceeded',
        field,
        value: normalizeFieldValue(field, value),
      });
    }
  }

  async function runAction(
    kind: 'regeneration' | 'ai-edit',
    fields: VideoPreviewField[],
    nextInstruction: string,
  ) {
    if (session.status !== 'open' || session.pendingFields.length > 0) return;

    const callback = kind === 'regeneration' ? onRegenerate : onAiEdit;
    if (!callback) {
      error = `${kind === 'regeneration' ? 'Regeneration' : 'AI edit'} is not wired yet.`;
      return;
    }

    const target = fields[0] ?? 'summary';
    const next =
      kind === 'regeneration'
        ? reduceVideoPreviewSession(session, {
            type: 'requestRegeneration',
            fields,
            instruction: nextInstruction,
          })
        : reduceVideoPreviewSession(session, {
            type: 'requestAiEdit',
            field: target,
            instruction: nextInstruction,
          });

    if (next === session) return;
    session = next;

    for (const field of fields) {
      lastActions[field] = kind;
      try {
        const value = await callback(field, nextInstruction);
        const normalized = normalizeFieldValue(field, value);
        session = reduceVideoPreviewSession(
          session,
          kind === 'regeneration'
            ? { type: 'regenerationSucceeded', field, value: normalized }
            : { type: 'aiEditSucceeded', field, value: normalized },
        );
      } catch (caught) {
        const message =
          caught instanceof Error
            ? caught.message
            : `${kind === 'regeneration' ? 'Regeneration' : 'AI edit'} failed.`;
        session = reduceVideoPreviewSession(
          session,
          kind === 'regeneration'
            ? { type: 'regenerationFailed', field, error: message }
            : { type: 'aiEditFailed', field, error: message },
        );
      }
    }
  }

  async function handleSave() {
    const patch = getVideoSavePatch(session);
    if (!patch) return;

    saving = true;
    error = null;
    notice = null;

    try {
      const result = await onSave(patch);
      if (result.ok) {
        session = reduceVideoPreviewSession(session, { type: 'saveSucceeded' });
        notice = 'Saved.';
        onClosed?.(true);
      } else {
        error = result.message;
      }
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Save failed.';
    } finally {
      saving = false;
    }
  }

  function handleDiscard() {
    session = reduceVideoPreviewSession(session, { type: 'discard' });
    onDiscard();
    onClosed?.(false);
  }
</script>

<div
  class="backdrop"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget) handleDiscard();
  }}
>
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="preview-title">
    <header class="modal-header">
      <div>
        <p class="kicker">Preview</p>
        <h2 id="preview-title">{caseLabel ?? (entryId ? 'Edit entry' : 'New entry')}</h2>
      </div>
      <button class="ghost" type="button" onclick={handleDiscard}>Discard preview</button>
    </header>

    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}
    {#if notice}
      <p class="notice" role="status">{notice}</p>
    {/if}

    {#if session.stage}
      <p class="stage" role="status">{session.stage}</p>
    {/if}

    <div class="action-bar">
      <label class="instruction-field">
        Instructions for the next action
        <input bind:value={instruction} placeholder="Optional context" />
      </label>
      <button
        class="primary"
        type="button"
        onclick={runRegenerateAll}
        disabled={!session.draft.summary || isTargeted || session.pendingFields.length > 0}
      >
        Regenerate all
      </button>
    </div>

    <div class="action-grid">
      {#each activeFields as field (field)}
        <div class="action-item">
          <div class="action-head">
            <span>{fieldLabels[field]}</span>
            {#if session.fieldStates[field].status === 'success'}
              <span class="badge">Updated</span>
            {:else if session.fieldStates[field].status === 'pending'}
              <span class="badge">Working…</span>
            {/if}
          </div>
          <div class="action-buttons">
            {#if session.fieldStates[field].status === 'error' && lastActions[field]}
              <button
                type="button"
                onclick={() =>
                  runAction(
                    lastActions[field]!,
                    [field],
                    session.fieldStates[field].instruction ?? instruction,
                  )}
              >
                Retry
              </button>
            {:else}
              {#if canRegenerate(field)}
                <button
                  type="button"
                  onclick={() => runAction('regeneration', [field], instruction)}
                >
                  Regenerate
                </button>
              {/if}
              {#if canAiEdit(field)}
                <button type="button" onclick={() => runAction('ai-edit', [field], instruction)}>
                  AI edit
                </button>
              {/if}
            {/if}
          </div>
          {#if session.fieldStates[field].status === 'error'}
            <p class="field-error">{session.fieldStates[field].error}</p>
          {/if}
        </div>
      {/each}
    </div>

    <div class="fields">
      {#if !isTargeted}
        <label>
          Title
          <input
            value={session.draft.title}
            oninput={(event) => updateField('title', event.currentTarget.value)}
          />
        </label>

        <label>
          Watch status
          <select
            value={session.draft.watchStatus}
            onchange={(event) =>
              updateField('watchStatus', event.currentTarget.value as VideoDraft['watchStatus'])}
          >
            <option value="unwatched">Unwatched</option>
            <option value="watching">Watching</option>
            <option value="watched">Watched</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>

        <div>
          <label>
            Collection
            {#if newCollectionOpen}
              <span class="inline-collection">
                <input
                  aria-label="New collection name"
                  placeholder="Collection name"
                  bind:value={newCollectionName}
                  onkeydown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void createNewCollection();
                    } else if (event.key === 'Escape') {
                      newCollectionOpen = false;
                      newCollectionName = '';
                      collectionError = null;
                    }
                  }}
                />
                <button
                  type="button"
                  onclick={() => void createNewCollection()}
                  disabled={creatingCollection}
                >
                  {creatingCollection ? 'Creating…' : 'Create'}
                </button>
              </span>
              {#if collectionError}
                <p class="field-error">{collectionError}</p>
              {/if}
            {:else}
              <select
                value={session.draft.collectionIds[0] ?? ''}
                onchange={(event) => handleCollectionChange(event.currentTarget.value)}
              >
                <option value="">No collection</option>
                {#each collectionOptions as collection (collection.id)}
                  <option value={collection.id}>{collection.name}</option>
                {/each}
                {#if onCreateCollection}
                  <option value="__new__">New collection</option>
                {/if}
              </select>
            {/if}
          </label>
          {#if collectionMissing}
            <p class="field-error">Choose or create a collection to save.</p>
          {/if}
        </div>
      {/if}

      {#if !isTargeted || initialTargetField === 'summary'}
        <label>
          Summary
          <textarea
            rows={4}
            value={session.draft.summary ?? ''}
            oninput={(event) => updateField('summary', event.currentTarget.value || null)}
          ></textarea>
        </label>
      {/if}

      {#if !isTargeted || initialTargetField === 'notes'}
        <label>
          Notes
          <textarea
            rows={3}
            value={session.draft.notes ?? ''}
            oninput={(event) => updateField('notes', event.currentTarget.value || null)}></textarea>
        </label>
      {/if}
    </div>

    <div class="chip-editors">
      {#if !isTargeted || initialTargetField === 'category'}
        <TagForm
          label="Category"
          chips={session.draft.category ? [session.draft.category] : []}
          allowAddRemove={false}
          ariaPrefix="Category"
          placeholder="Category"
          emptyLabel="No category"
          onChange={(chips) => updateField('category', chips[0] ?? null)}
        />
      {/if}
      {#if !isTargeted || initialTargetField === 'tags'}
        <TagForm
          label="Tags"
          chips={session.draft.tags}
          ariaPrefix="Tag"
          placeholder="Tag"
          emptyLabel="No tags"
          onChange={(chips) => updateField('tags', chips)}
        />
      {/if}
    </div>

    <footer>
      <p class="dirty-count">
        {session.dirtyFields.length} changed
        {session.dirtyFields.length === 1 ? 'field' : 'fields'}
      </p>
      <div>
        <button class="ghost" type="button" onclick={handleDiscard}>Discard changes</button>
        <button
          class="primary"
          type="button"
          onclick={handleSave}
          disabled={saving || saveDisabled}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </footer>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    place-items: center;
    padding: 24px;
    background: rgba(15, 31, 32, 0.62);
  }

  .modal {
    width: min(760px, 100%);
    max-height: calc(100vh - 48px);
    overflow: auto;
    padding: 22px;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 20px;
    box-shadow: 0 24px 80px rgba(0, 0, 0, 0.28);
  }

  .modal-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
  }

  .kicker {
    margin: 0 0 4px;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    opacity: 0.65;
  }

  h2 {
    margin: 0;
    font-size: 24px;
    line-height: 1.1;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 16px;
  }

  label {
    display: grid;
    gap: 6px;
    font-size: 13px;
    font-weight: 700;
  }

  input,
  select,
  textarea {
    width: 100%;
    box-sizing: border-box;
    padding: 9px 10px;
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    color: #1d2f30;
    background: #fffdf7;
    border: 1.5px solid #b9ad97;
    border-radius: 10px;
  }

  .inline-collection {
    display: flex;
    gap: 6px;
  }

  .inline-collection input {
    flex: 1;
    min-width: 0;
  }

  .inline-collection button {
    flex: 0 0 auto;
  }

  textarea {
    resize: vertical;
  }

  .chip-editors {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    margin-top: 16px;
  }

  .action-bar {
    display: flex;
    align-items: flex-end;
    gap: 12px;
    margin-top: 16px;
  }

  .instruction-field {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 700;
  }

  .instruction-field input {
    flex: 1;
  }

  .action-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin-top: 12px;
  }

  .action-item {
    padding: 10px;
    background: #fffdf7;
    border: 1.5px solid #b9ad97;
    border-radius: 12px;
  }

  .action-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 13px;
    font-weight: 800;
  }

  .action-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }

  .action-buttons button {
    padding: 6px 10px;
    font-size: 12px;
  }

  .badge {
    padding: 3px 7px;
    font-size: 11px;
    font-weight: 800;
    background: #d9e7c5;
    border-radius: 999px;
  }

  .field-error {
    margin: 8px 0 0;
    font-size: 12px;
    font-weight: 700;
    color: #7a1f1f;
  }

  .stage {
    margin: 14px 0 0;
    padding: 9px 11px;
    font-size: 13px;
    font-weight: 700;
    background: #e7dfcd;
    border-radius: 10px;
  }

  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1.5px solid #cfc3ae;
  }

  footer > div {
    display: flex;
    gap: 8px;
  }

  .dirty-count {
    margin: 0;
    font-size: 13px;
    font-weight: 700;
    opacity: 0.72;
  }

  button {
    padding: 9px 14px;
    font: inherit;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;
    background: #fffdf7;
    border: 1.5px solid #1d2f30;
    border-radius: 999px;
  }

  button.primary {
    color: #ffffff;
    background: #2f5d5e;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .error,
  .notice {
    margin: 0 0 14px;
    padding: 10px 12px;
    font-size: 13px;
    font-weight: 700;
    border-radius: 10px;
  }

  .error {
    color: #7a1f1f;
    background: #f3c9c1;
  }

  .notice {
    color: #1d2f30;
    background: #d9e7c5;
  }

  @media (max-width: 640px) {
    .backdrop {
      padding: 12px;
    }

    .fields,
    .chip-editors,
    .action-grid {
      grid-template-columns: 1fr;
    }

    footer {
      align-items: flex-start;
      flex-direction: column;
    }
  }
</style>
