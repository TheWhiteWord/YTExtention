<script lang="ts">
  import { onMount } from 'svelte';
  import NoticeSlot from '../../shared/ui/NoticeSlot.svelte';
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import {
    loadVideoDraftPolled,
    onVideoDraftsChanged,
    updateVideoDraft,
    type VideoDraft,
  } from '../../shared/videoDraft';
  import { openVideoEntry } from '../../shared/openVideoEntry';
  import {
    buildNewVideoSaveData,
    previewVideoAiEdit,
    regenerateNewVideoAllPreview,
    saveNewVideo,
    type NewVideoSavePayload,
    type NewVideoSection,
  } from './api/newVideo';
  import { createCollection, loadCollections, type CollectionOption } from './api/collections';
  import VideoDetailView from './VideoDetailView.svelte';
  import VideoEditDialog from './VideoEditDialog.svelte';
  import type { VideoDetail, VideoDetailPatch } from './model';

  let { draftKey }: { draftKey: string } = $props();

  type PendingAction = 'save' | 'dismiss' | 'regenerate';
  type FieldId = 'summary' | 'category' | 'tags';

  const FIELD_LABELS: Record<FieldId, string> = {
    summary: 'Summary',
    category: 'Category',
    tags: 'Tags',
  };

  let draft = $state<VideoDraft | null>(null);
  let loadState = $state<'loading' | 'ready' | 'missing'>('loading');
  let collectionOptions = $state<CollectionOption[]>([]);
  let pending = $state<PendingAction | null>(null);
  let instruction = $state('');
  let instructionOpen = $state(false);
  let fieldErrors = $state<Partial<Record<FieldId, string>>>({});
  let notice = $state('');
  let noticeTone = $state<'success' | 'error'>('success');
  let editing = $state(false);

  onMount(() => {
    let cancelled = false;
    // Polled load: the tab can open a beat before the panel's draft write
    // lands (especially when the write is routed through the background).
    void loadVideoDraftPolled(draftKey).then((loaded) => {
      if (cancelled) return;
      if (!loaded) {
        loadState = 'missing';
        return;
      }
      draft = loaded;
      loadState = 'ready';
    });
    void loadCollections()
      .then((result) => {
        if (!cancelled) {
          collectionOptions = result.ok ? result.collections : [];
        }
      })
      .catch(() => {
        if (!cancelled) {
          collectionOptions = [];
        }
      });

    // The side panel mirrors draft writes through chrome.storage.session;
    // re-render whenever this draft changes.
    const unsubscribe = onVideoDraftsChanged((updated, key) => {
      if (key !== draftKey || !updated) return;
      draft = updated;
    });

    // Auto-discard: if the tab goes away while the draft is still open, mark
    // it dismissed best-effort (no await — the page is unloading) so no stale
    // open preview survives.
    const handlePageHide = () => {
      const current = draft;
      if (current && current.state === 'open') {
        void updateVideoDraft(current.key, { state: 'dismissed' });
      }
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('pagehide', handlePageHide);
    };
  });

  // A draft is not a persisted video: synthesize the VideoDetail shape the
  // shared view renders. The id is a placeholder — nothing is saved yet.
  const video = $derived<VideoDetail | null>(
    draft
      ? {
          id: 'draft',
          youtubeId: draft.metadata.youtubeId,
          title: draft.draft.title,
          channelName: draft.metadata.channelName,
          thumbnailUrl: draft.metadata.thumbnailUrl || null,
          publishedAt: draft.metadata.publishedAt || null,
          durationSeconds: draft.metadata.durationSeconds,
          watchStatus: draft.draft.watchStatus,
          collectionIds: draft.draft.collectionIds,
          summary: draft.draft.summary,
          notes: draft.draft.notes,
          studies: [],
          category: draft.draft.category,
          tags: draft.draft.tags,
        }
      : null,
  );

  const view = $derived(draft && video ? { draft, video } : null);
  const busy = $derived(pending !== null);
  const draftState = $derived(view?.draft.state ?? 'open');
  const savedEntryId = $derived(view?.draft.savedEntryId ?? null);
  const fieldErrorEntries = $derived(
    (Object.entries(fieldErrors) as [FieldId, string][]).filter((entry) => entry[1]),
  );

  function fullMetadata(current: VideoDraft) {
    return { ...current.metadata, transcript: current.transcript ?? current.metadata.transcript };
  }

  function openSavedEntry(): void {
    if (savedEntryId) {
      openVideoEntry(savedEntryId);
    }
  }

  function openEditDialog(): void {
    editing = true;
  }

  async function handleSave(): Promise<void> {
    const current = draft;
    if (!current || busy || current.state !== 'open') return;
    pending = 'save';
    notice = '';
    fieldErrors = {};

    let payload: NewVideoSavePayload;
    try {
      payload = buildNewVideoSaveData(
        fullMetadata(current),
        current.draft,
        Array.isArray(current.sections) ? [...current.sections] : null,
      );
    } catch (error) {
      // e.g. no collection chosen yet: honest inline error, stay on the draft.
      noticeTone = 'error';
      notice = error instanceof Error ? error.message : 'The draft could not be saved.';
      pending = null;
      return;
    }

    const result = await saveNewVideo(payload);
    if (!result.ok) {
      noticeTone = 'error';
      notice = result.message;
      pending = null;
      return;
    }

    // normalizeVideoDetail carries videoEntryId ?? id on VideoDetail.id.
    const savedId = result.video.id || result.video.youtubeId;
    await updateVideoDraft(current.key, { state: 'saved', savedEntryId: savedId });
    draft = { ...current, state: 'saved', savedEntryId: savedId };
    pending = null;
    openVideoEntry(savedId);
  }

  async function handleDismiss(): Promise<void> {
    const current = draft;
    if (!current || busy || current.state !== 'open') return;
    pending = 'dismiss';
    notice = '';
    await updateVideoDraft(current.key, { state: 'dismissed' });
    // Patch locally too: without chrome.storage (dev, tests) the change
    // subscription never fires, and the UI must still reflect the dismiss.
    draft = { ...current, state: 'dismissed' };
    pending = null;
    // The preview is a decision point: once the draft is marked dismissed,
    // send this tab back to the library rather than leaving it undecided.
    window.location.assign('./library.html');
  }

  async function handleRegenerate(): Promise<void> {
    const current = draft;
    if (!current || busy || current.state !== 'open') return;
    pending = 'regenerate';
    notice = '';
    fieldErrors = {};

    const result = await regenerateNewVideoAllPreview(
      fullMetadata(current),
      instruction.trim(),
      current.options,
    );
    if (!result.ok) {
      // Keep the old draft; surface the real error.
      noticeTone = 'error';
      notice = result.message;
      pending = null;
      return;
    }

    const newValues = result.newValues as Partial<Record<FieldId, string | string[]>> & {
      // The api type does not declare sections yet; the wire can carry them.
      sections?: unknown;
    };
    const fieldPatch: Partial<VideoDraft['draft']> = {};
    if (typeof newValues.summary === 'string') fieldPatch.summary = newValues.summary;
    if (typeof newValues.category === 'string') fieldPatch.category = newValues.category;
    if (Array.isArray(newValues.tags)) {
      fieldPatch.tags = newValues.tags.filter(
        (tag): tag is string => typeof tag === 'string' && tag.trim().length > 0,
      );
    }

    const patch: Partial<VideoDraft> = {};
    if (Object.keys(fieldPatch).length > 0) {
      patch.draft = { ...current.draft, ...fieldPatch };
    }
    if (Array.isArray(newValues.sections)) {
      patch.sections = newValues.sections as readonly NewVideoSection[];
    }
    fieldErrors = result.errors ?? {};

    if (Object.keys(patch).length > 0) {
      await updateVideoDraft(current.key, patch);
      // Re-render immediately; the storage subscription mirrors the same write.
      draft = { ...current, ...patch };
    }
    pending = null;
    noticeTone = 'success';
    notice =
      Object.keys(fieldErrors).length > 0
        ? 'Draft regenerated with field errors.'
        : 'Draft regenerated.';
  }

  // Manual edit on the unsaved draft: patch the draft only, nothing is
  // persisted to the library until 'Save to library'.
  async function handleUpdateSection(
    section: 'summary' | 'notes',
    value: string,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const current = draft;
    if (!current) {
      return { ok: false, message: 'The draft is not available.' };
    }
    const nextDraft = { ...current.draft, [section]: value };
    await updateVideoDraft(current.key, { draft: nextDraft });
    draft = { ...current, draft: nextDraft };
    return { ok: true };
  }

  // AI edit on the unsaved draft (summary only): the bridge returns revised
  // text without persisting anything; on success patch the draft summary.
  async function handleAiEditSection(
    section: 'summary' | 'notes',
    aiInstruction: string,
  ): Promise<string | null> {
    const current = draft;
    if (!current || current.state !== 'open' || section !== 'summary') return null;
    const result = await previewVideoAiEdit(current.draft.summary ?? '', aiInstruction);
    if (!result.ok) {
      // Honest failure: the draft summary is untouched; surface the error.
      noticeTone = 'error';
      notice = result.message;
      return null;
    }
    const nextDraft = { ...current.draft, summary: result.content };
    await updateVideoDraft(current.key, { draft: nextDraft });
    draft = { ...current, draft: nextDraft };
    noticeTone = 'success';
    notice = 'Summary revised.';
    return result.content;
  }

  // Edit dialog on the unsaved draft: map the detail patch onto the draft
  // fields and patch the draft only — nothing is persisted to the library
  // until 'Save to library'.
  async function handleEditSave(
    patch: VideoDetailPatch,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const current = draft;
    if (!current) {
      return { ok: false, message: 'The draft is not available.' };
    }
    const fieldPatch: Partial<VideoDraft['draft']> = {};
    if (patch.title !== undefined) fieldPatch.title = patch.title;
    if (patch.watchStatus !== undefined) fieldPatch.watchStatus = patch.watchStatus;
    if (patch.collectionIds !== undefined) fieldPatch.collectionIds = [...patch.collectionIds];
    if (patch.category !== undefined) fieldPatch.category = patch.category;
    if (patch.tags !== undefined) fieldPatch.tags = [...patch.tags];
    const nextDraft = { ...current.draft, ...fieldPatch };
    await updateVideoDraft(current.key, { draft: nextDraft });
    // Re-render immediately; the storage subscription mirrors the same write.
    draft = { ...current, draft: nextDraft };
    return { ok: true };
  }

  async function handleCreateCollection(name: string): Promise<CollectionOption> {
    const result = await createCollection(name);
    if (!result.ok) throw new Error(result.message);
    collectionOptions = [
      result.collection,
      ...collectionOptions.filter((collection) => collection.id !== result.collection.id),
    ];
    return result.collection;
  }
</script>

<div class="video-page">
  <NoticeSlot text={notice} tone={noticeTone} duration={2000} />

  {#if loadState === 'loading'}
    <StatePanel state="loading" title="Loading preview" description="Preparing the draft." />
  {:else if view}
    <section class="preview-bar" aria-label="Draft preview actions">
      <div class="preview-status">
        {#if draftState === 'saved'}
          <span class="badge badge-saved">Saved</span>
          {#if savedEntryId}
            <button type="button" class="open-saved" onclick={openSavedEntry}>
              Open saved entry
            </button>
          {/if}
        {:else if draftState === 'dismissed'}
          <span class="badge badge-dismissed">Dismissed</span>
        {:else}
          <span class="badge badge-draft">Unsaved draft</span>
        {/if}
      </div>

      <div class="preview-buttons">
        <button
          type="button"
          class={['action', 'primary', { saved: draftState === 'saved' }]}
          disabled={busy || draftState !== 'open'}
          onclick={handleSave}
        >
          {draftState === 'saved' ? 'Saved' : pending === 'save' ? 'Saving…' : 'Save to library'}
        </button>
        <button
          type="button"
          class={['action', { dismissed: draftState === 'dismissed' }]}
          disabled={busy || draftState !== 'open'}
          onclick={handleDismiss}
        >
          {draftState === 'dismissed'
            ? 'Dismissed'
            : pending === 'dismiss'
              ? 'Dismissing…'
              : 'Dismiss'}
        </button>
        <button
          type="button"
          class="action"
          disabled={busy || draftState !== 'open'}
          onclick={handleRegenerate}
        >
          {pending === 'regenerate' ? 'Regenerating…' : 'Regenerate all'}
        </button>
      </div>

      <div class="instructions">
        <button
          type="button"
          id="instructions-toggle"
          class="instructions-toggle"
          aria-expanded={instructionOpen}
          aria-controls="draft-instructions"
          onclick={() => (instructionOpen = !instructionOpen)}
        >
          Instructions for regenerate (optional)
        </button>
        {#if instructionOpen}
          <textarea
            id="draft-instructions"
            aria-labelledby="instructions-toggle"
            rows={2}
            bind:value={instruction}
            placeholder="e.g. Focus on the practical steps"></textarea>
        {/if}
      </div>

      {#if fieldErrorEntries.length > 0}
        <ul class="field-errors">
          {#each fieldErrorEntries as [field, message] (field)}
            <li role="alert">{FIELD_LABELS[field]}: {message}</li>
          {/each}
        </ul>
      {/if}
    </section>

    <VideoDetailView
      video={view.video}
      {collectionOptions}
      onUpdateSection={handleUpdateSection}
      {...(draftState === 'open' ? { onEdit: openEditDialog } : {}) as { onEdit?: () => void }}
      aiEditableSections={draftState === 'open' ? ['summary'] : []}
      onAiEditSection={handleAiEditSection}
    />
    {#if editing}
      <VideoEditDialog
        video={view.video}
        {collectionOptions}
        onCreateCollection={handleCreateCollection}
        onSave={handleEditSave}
        onClose={() => (editing = false)}
      />
    {/if}
  {:else}
    <StatePanel
      state="empty"
      title="This preview is no longer available"
      description="The unsaved draft may have been cleared, or the link is invalid. Saved videos are still in your library."
    />
    <p class="missing-actions">
      <a class="back-link" href="./library.html">← Back to library</a>
    </p>
  {/if}
</div>

<style>
  /* Page chrome mirrors VideoPage; the preview bar mirrors the study draft
     page. Each page owns its styles. The draft preview deliberately has no
     header links: the preview is a decision point (save or dismiss). */
  .video-page {
    min-height: 100vh;
    padding: 22px 28px 32px;
    background: #3f6668;
    color: #ffffff;
  }

  .preview-bar,
  .missing-actions {
    width: min(1200px, 100%);
    margin: 0 auto;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    padding: 8px 14px;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .back-link:hover {
    background: #dda596;
  }

  .preview-bar {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-bottom: 16px;
    padding: var(--space-4) var(--space-5);
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .preview-status {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    padding: 4px 10px;
    font-size: var(--font-size-sm);
    font-weight: 700;
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }

  .badge-draft {
    color: #1d2f30;
    background: #e4ded0;
  }

  .badge-saved {
    color: #273b2b;
    background: #e4efdf;
    border-color: #5d7a5d;
  }

  .badge-dismissed {
    color: #7d2b24;
    background: #f0d9d4;
    border-color: #7d2b24;
  }

  .open-saved {
    padding: 0;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #173d3f;
    text-decoration: underline;
    text-underline-offset: 2px;
    background: none;
    border: none;
    cursor: pointer;
  }

  .preview-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .action {
    padding: 8px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .action:hover:not(:disabled) {
    background: #e4ded0;
  }

  .action:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .action.primary {
    color: #f3efe2;
    background: #1d2f30;
  }

  .action.primary:hover:not(:disabled) {
    background: #2f6f6a;
  }

  .action.saved {
    color: #273b2b;
    background: #e4efdf;
    border-color: #5d7a5d;
    opacity: 1;
  }

  .action.dismissed {
    color: #7d2b24;
    background: #f0d9d4;
    border-color: #7d2b24;
    opacity: 1;
  }

  .instructions {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    align-items: flex-start;
  }

  .instructions-toggle {
    padding: 0;
    font: inherit;
    font-size: var(--font-size-sm);
    color: #173d3f;
    text-decoration: underline;
    text-underline-offset: 2px;
    background: none;
    border: none;
    cursor: pointer;
  }

  .instructions textarea {
    box-sizing: border-box;
    width: 100%;
    padding: var(--space-2);
    font: inherit;
    font-size: var(--font-size-sm);
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    resize: vertical;
  }

  .field-errors {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .field-errors li {
    color: #7d2b24;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .missing-actions {
    margin-top: var(--space-4);
  }

  @media (max-width: 620px) {
    .video-page {
      padding: 16px;
    }
  }
</style>
