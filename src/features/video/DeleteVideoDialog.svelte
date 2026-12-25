<script lang="ts">
  import type { VideoDetail } from './model';

  let {
    video,
    sampleMode,
    onConfirm,
    onClose,
  }: {
    video: VideoDetail;
    sampleMode: boolean;
    onConfirm: () => Promise<{ ok: true } | { ok: false; message: string }>;
    onClose: () => void;
  } = $props();

  let deleting = $state(false);
  let error = $state<string | null>(null);
  let dialog = $state<{ showModal(): void; close(): void } | null>(null);

  $effect(() => {
    dialog?.showModal();
    return () => dialog?.close();
  });

  function requestClose() {
    if (!deleting) {
      onClose();
    }
  }

  async function handleSubmit(event: { preventDefault(): void }) {
    event.preventDefault();

    if (deleting) {
      return;
    }

    deleting = true;
    error = null;

    try {
      const result = await onConfirm();
      if (result.ok) {
        onClose();
      } else {
        error = result.message;
      }
    } catch {
      error = 'The video could not be deleted.';
    } finally {
      deleting = false;
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="delete-dialog"
  aria-labelledby="delete-video-title"
  oncancel={(event) => {
    event.preventDefault();
    if (!deleting) {
      requestClose();
    }
  }}
>
  <form class="delete-dialog-form" onsubmit={handleSubmit}>
    <div class="delete-dialog-header">
      <h2 id="delete-video-title">Delete this video?</h2>
      <button
        class="icon-button"
        type="button"
        aria-label="Close delete dialog"
        onclick={requestClose}
        disabled={deleting}
      >
        ×
      </button>
    </div>

    <p class="delete-dialog-lead">
      <strong>{video.title}</strong>
      {sampleMode
        ? 'will be removed from this sample preview.'
        : 'will be removed from your library.'}
    </p>
    <p class="delete-dialog-note">
      {sampleMode ? 'This is a design sample; removal is local to this preview. ' : ''}
      Any unsaved Summary/My notes changes will be discarded. Studies that use this video stay in your
      library.
    </p>

    {#if error}
      <p class="delete-error" role="alert">{error}</p>
    {/if}

    <div class="delete-actions">
      <button class="secondary-button" type="button" onclick={requestClose} disabled={deleting}>
        Cancel
      </button>
      <button class="danger-button" type="submit" disabled={deleting}>
        {deleting ? 'Deleting…' : 'Delete video'}
      </button>
    </div>
  </form>
</dialog>

<style>
  .delete-dialog {
    width: min(520px, calc(100vw - 32px));
    padding: 0;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .delete-dialog::backdrop {
    background: rgba(29, 47, 48, 0.55);
  }

  .delete-dialog-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5);
  }

  .delete-dialog-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .delete-dialog-header h2 {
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
  .secondary-button:disabled,
  .danger-button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .delete-dialog-lead,
  .delete-dialog-note {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.45;
  }

  .delete-dialog-note {
    color: #5b6b68;
  }

  .delete-error {
    margin: 0;
    color: #8d241c;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .delete-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: flex-end;
  }

  .secondary-button,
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

  .danger-button {
    color: #ffffff;
    background: var(--color-danger);
  }

  .secondary-button:hover:not(:disabled) {
    background: #f3efe2;
  }

  .danger-button:hover:not(:disabled) {
    background: #8c3129;
  }
</style>
