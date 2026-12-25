<script lang="ts">
  import type { VideoDetail, VideoDetailUpdate } from './model';

  let {
    video,
    onSave,
    onClose,
  }: {
    video: VideoDetail;
    onSave: (patch: VideoDetailUpdate) => Promise<{ ok: true } | { ok: false; message: string }>;
    onClose: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let title = $state(video.title);
  // svelte-ignore state_referenced_locally
  let watchStatus = $state(video.watchStatus);
  // svelte-ignore state_referenced_locally
  let summary = $state(video.summary ?? '');
  // svelte-ignore state_referenced_locally
  let notes = $state(video.notes ?? '');
  let saving = $state(false);
  let error = $state<string | null>(null);
  let dialog = $state<{ showModal(): void; close(): void } | null>(null);

  const dirty = $derived(
    title !== video.title ||
      watchStatus !== video.watchStatus ||
      summary !== (video.summary ?? '') ||
      notes !== (video.notes ?? ''),
  );
  const watchOptions = [
    { value: 'unwatched', label: 'Not started' },
    { value: 'watching', label: 'In progress' },
    { value: 'watched', label: 'Finished' },
    { value: 'unknown', label: 'Unknown' },
  ] as const;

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

    try {
      const result = await onSave({
        title: title.trim(),
        watchStatus,
        summary: summary.trim() ? summary : null,
        notes: notes.trim() ? notes : null,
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

    <div class="edit-field edit-field--textarea">
      <label for="edit-summary">Summary</label>
      <textarea id="edit-summary" bind:value={summary} rows="5" disabled={saving}></textarea>
    </div>

    <div class="edit-field edit-field--textarea">
      <label for="edit-notes">My notes</label>
      <textarea id="edit-notes" bind:value={notes} rows="6" disabled={saving}></textarea>
    </div>

    <section class="edit-note" aria-labelledby="edit-categorization-title">
      <div class="edit-note-head">
        <h3 id="edit-categorization-title">Category and tags</h3>
        <span class="note-badge">Not wired yet</span>
      </div>
      <p>
        Current collections:
        {#if video.collectionIds.length > 0}
          <span class="note-tags">
            {#each video.collectionIds as collectionId (collectionId)}
              <span class="note-tag">{collectionId}</span>
            {/each}
          </span>
        {:else}
          none
        {/if}
      </p>
      <p class="edit-note-hint">
        Category and tag editing will be added in a later update; these values are not part of this
        save.
      </p>
    </section>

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
    padding: 0;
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
  .edit-field textarea,
  .edit-field select {
    width: 100%;
    padding: 10px 12px;
    color: #1d2f30;
    font: inherit;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-sm);
  }

  .edit-field textarea {
    min-height: 120px;
    resize: vertical;
  }

  .edit-field input:disabled,
  .edit-field textarea:disabled,
  .edit-field select:disabled {
    background: #e6e0d3;
    cursor: not-allowed;
  }

  .edit-error {
    margin: 0;
    color: #8d241c;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .edit-note {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: var(--space-3);
    background: #fffdf7;
    border: 2px dashed #1d2f30;
    border-radius: var(--radius-sm);
  }

  .edit-note-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .edit-note h3 {
    margin: 0;
    font-size: var(--font-size-sm);
  }

  .edit-note p {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.4;
  }

  .note-badge {
    padding: 2px 8px;
    color: #1d2f30;
    font-size: 11px;
    font-weight: 700;
    background: #e6e0d3;
    border: 1px solid #1d2f30;
    border-radius: 999px;
  }

  .note-tags {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-left: 6px;
  }

  .note-tag {
    padding: 2px 8px;
    font-size: 12px;
    font-weight: 700;
    background: #f3efe2;
    border: 1px solid #1d2f30;
    border-radius: 999px;
  }

  .edit-note-hint {
    color: #5b6b68;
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
