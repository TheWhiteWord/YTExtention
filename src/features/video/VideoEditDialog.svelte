<script lang="ts">
  import type { VideoDetail, VideoDetailPatch } from './model';
  import TagForm from '../../shared/ui/TagForm.svelte';

  type RegenerateField = 'category' | 'tags';

  type RegenerateResult =
    { ok: true; value: string | readonly string[] } | { ok: false; message: string };

  let {
    video,
    collectionOptions = [],
    onSave,
    onRegenerate,
    onClose,
  }: {
    video: VideoDetail;
    collectionOptions?: readonly string[];
    onSave: (patch: VideoDetailPatch) => Promise<{ ok: true } | { ok: false; message: string }>;
    onRegenerate?: (
      field: RegenerateField,
      instruction: string,
    ) => Promise<{ ok: true; value: string | readonly string[] } | { ok: false; message: string }>;
    onClose: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let title = $state(video.title);
  // svelte-ignore state_referenced_locally
  let watchStatus = $state(video.watchStatus);
  // svelte-ignore state_referenced_locally
  let collectionId = $state(video.collectionIds[0] ?? '');
  // svelte-ignore state_referenced_locally
  let categories = $state<string[]>(video.category ? [video.category] : []);
  // svelte-ignore state_referenced_locally
  let tags = $state<string[]>([...video.tags]);
  let categoryInstruction = $state('');
  let tagsInstruction = $state('');
  let saving = $state(false);
  let error = $state<string | null>(null);
  let status = $state<string | null>(null);
  let dialog = $state<{ showModal(): void; close(): void } | null>(null);

  const watchOptions = [
    { value: 'unwatched', label: 'Not started' },
    { value: 'watching', label: 'In progress' },
    { value: 'watched', label: 'Finished' },
    { value: 'unknown', label: 'Unknown' },
  ] as const;

  function normalizeChips(list: string[]): string[] {
    return list.map((entry) => entry.trim()).filter(Boolean);
  }

  const selectableCollections = $derived(
    collectionId && !collectionOptions.includes(collectionId)
      ? [collectionId, ...collectionOptions]
      : collectionOptions,
  );

  const dirty = $derived(
    title !== video.title ||
      watchStatus !== video.watchStatus ||
      collectionId !== (video.collectionIds[0] ?? '') ||
      normalizeChips(categories).join(', ') !== (video.category ?? '') ||
      normalizeChips(tags).join('\u0000') !== video.tags.join('\u0000'),
  );

  $effect(() => {
    dialog?.showModal();
    return () => dialog?.close();
  });

  function requestClose() {
    onClose();
  }

  async function handleSubmit(event: { preventDefault(): void }) {
    event.preventDefault();
    if (saving) {
      return;
    }

    if (!title.trim()) {
      error = 'Title cannot be empty.';
      return;
    }

    saving = true;
    error = null;
    status = null;

    try {
      const result = await onSave({
        title: title.trim(),
        watchStatus,
        collectionIds: collectionId ? [collectionId] : [],
        category: normalizeChips(categories).join(', ') || null,
        tags: normalizeChips(tags),
      });
      if (result.ok) {
        onClose();
      } else {
        error = result.message;
      }
    } catch {
      error = 'The video could not be updated.';
    } finally {
      saving = false;
    }
  }

  async function regenerateField(
    field: RegenerateField,
    instruction: string,
  ): Promise<RegenerateResult> {
    if (!onRegenerate) {
      return { ok: false, message: 'Regeneration is not available.' };
    }

    try {
      return await onRegenerate(field, instruction);
    } catch {
      return { ok: false, message: 'Regeneration failed.' };
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="edit-dialog"
  aria-labelledby="edit-video-title"
  oncancel={(event) => {
    event.preventDefault();
    requestClose();
  }}
>
  <form class="edit-dialog-form" onsubmit={handleSubmit}>
    <div class="edit-dialog-header">
      <h2 id="edit-video-title">Edit video</h2>
      <button
        class="icon-button"
        type="button"
        aria-label="Close edit dialog"
        onclick={requestClose}
        disabled={saving}
      >
        ×
      </button>
    </div>

    <div class="edit-field">
      <label for="edit-title">Title</label>
      <input id="edit-title" bind:value={title} maxlength="240" disabled={saving} />
    </div>

    <div class="edit-field">
      <label for="edit-watch-status">Watch status</label>
      <select id="edit-watch-status" bind:value={watchStatus} disabled={saving}>
        {#each watchOptions as option (option.value)}
          <option value={option.value}>{option.label}</option>
        {/each}
      </select>
    </div>

    <div class="edit-field">
      <label for="edit-collection">Collection</label>
      <select id="edit-collection" bind:value={collectionId} disabled={saving}>
        <option value="">No collection</option>
        {#each selectableCollections as option (option)}
          <option value={option}>{option}</option>
        {/each}
      </select>
    </div>

    <div class="chip-editor">
      <TagForm
        label="Category"
        bind:chips={categories}
        bind:instruction={categoryInstruction}
        ariaPrefix="Category"
        placeholder="Category"
        emptyLabel="No category"
        disabled={saving}
        showRegenerate
        onRegenerate={(instruction) => regenerateField('category', instruction)}
        onRegenerated={() => {
          status = 'Category regenerated.';
        }}
        onRegenerateError={(message) => {
          error = message;
        }}
      />

      <TagForm
        label="Tags"
        bind:chips={tags}
        bind:instruction={tagsInstruction}
        ariaPrefix="Tag"
        placeholder="Tag"
        emptyLabel="No tags"
        disabled={saving}
        showRegenerate
        onRegenerate={(instruction) => regenerateField('tags', instruction)}
        onRegenerated={() => {
          status = 'Tags regenerated.';
        }}
        onRegenerateError={(message) => {
          error = message;
        }}
      />
    </div>

    {#if status}
      <p class="edit-status" role="status">{status}</p>
    {/if}

    {#if error}
      <p class="edit-error" id="edit-error" role="alert">{error}</p>
    {/if}

    <div class="edit-actions">
      <button class="secondary-button" type="button" onclick={requestClose} disabled={saving}>
        Cancel
      </button>
      <button class="primary-button" type="submit" disabled={saving || !dirty}>
        {saving ? 'Saving…' : 'Save changes'}
      </button>
    </div>
  </form>
</dialog>

<style>
  .edit-dialog {
    width: min(520px, calc(100vw - 32px));
    max-height: calc(100vh - 32px);
    padding: 0;
    overflow-y: auto;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .edit-dialog::backdrop {
    background: rgba(29, 47, 48, 0.55);
  }

  .edit-dialog-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5);
  }

  .edit-dialog-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .edit-dialog-header h2 {
    margin: 0;
    font-size: var(--font-size-lg);
    line-height: 1.2;
  }

  .icon-button {
    display: inline-grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    color: #1d2f30;
    font-size: 22px;
    line-height: 1;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
  }

  .icon-button:hover:not(:disabled) {
    background: #dda596;
  }

  .icon-button:disabled,
  .primary-button:disabled,
  .secondary-button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .edit-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .edit-field label {
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .edit-field input,
  .edit-field select {
    width: 100%;
    padding: 10px 12px;
    color: #1d2f30;
    font: inherit;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-sm);
  }

  .edit-field input:disabled,
  .edit-field select:disabled {
    background: #e6e0d3;
    cursor: not-allowed;
  }

  .chip-editor {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .edit-status {
    margin: 0;
    color: #2f4a35;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .edit-error {
    margin: 0;
    color: #8d241c;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .edit-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: flex-end;
  }

  .secondary-button,
  .primary-button {
    padding: 9px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    cursor: pointer;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .secondary-button {
    color: #1d2f30;
    background: #fffdf7;
  }

  .primary-button {
    color: #1d2f30;
    background: #dda596;
  }

  .secondary-button:hover:not(:disabled),
  .primary-button:hover:not(:disabled) {
    background: #f3efe2;
  }
</style>
