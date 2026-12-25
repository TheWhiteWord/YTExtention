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
  let saving = $state(false);
  let error = $state<string | null>(null);
  let confirmingDiscard = $state(false);
  let dialog = $state<{ showModal(): void; close(): void } | null>(null);

  const dirty = $derived(title !== video.title || watchStatus !== video.watchStatus);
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
    if (dirty && !saving) {
      confirmingDiscard = true;
      return;
    }
    onClose();
  }

  function discard() {
    confirmingDiscard = false;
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
      const result = await onSave({ title: title.trim(), watchStatus });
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

    {#if error}
      <p class="edit-error" id="edit-error" role="alert">{error}</p>
    {/if}

    {#if confirmingDiscard}
      <div class="discard-confirm" aria-labelledby="discard-title">
        <p id="discard-title">Discard changes?</p>
        <div class="discard-actions">
          <button
            class="secondary-button"
            type="button"
            onclick={() => (confirmingDiscard = false)}
          >
            Keep editing
          </button>
          <button class="danger-button" type="button" onclick={discard}>Discard</button>
        </div>
      </div>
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

  .edit-error {
    margin: 0;
    color: #8d241c;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .discard-confirm {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3);
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-sm);
  }

  .discard-confirm p {
    margin: 0;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .discard-actions,
  .edit-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: flex-end;
  }

  .secondary-button,
  .primary-button,
  .danger-button {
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

  .danger-button {
    color: #fffdf7;
    background: #8d241c;
  }

  .secondary-button:hover:not(:disabled),
  .primary-button:hover:not(:disabled) {
    background: #f3efe2;
  }

  .danger-button:hover {
    background: #6f1c16;
  }
</style>
