<script lang="ts">
  import type { Provider } from './model';

  let {
    provider,
    busy = false,
    error = '',
    onConfirm,
    onClose,
  }: {
    provider: Provider | null;
    busy?: boolean;
    error?: string;
    onConfirm: () => void | Promise<void>;
    onClose: () => void;
  } = $props();

  let dialogElement = $state<HTMLDialogElement | null>(null);

  $effect(() => {
    if (provider) {
      dialogElement?.showModal();
    } else {
      dialogElement?.close();
    }
    return () => dialogElement?.close();
  });
</script>

<dialog
  bind:this={dialogElement}
  class="delete-dialog"
  aria-labelledby="delete-provider-title"
  oncancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }}
>
  {#if provider}
    <form
      class="delete-dialog-form"
      onsubmit={(event) => {
        event.preventDefault();
        void onConfirm();
      }}
    >
      <h2 id="delete-provider-title">Delete provider?</h2>
      <p>
        This removes <strong>{provider.name}</strong> and its saved endpoint. This cannot be undone.
      </p>
      {#if error}
        <p class="delete-error" role="alert">{error}</p>
      {/if}
      <div class="delete-actions">
        <button type="button" class="secondary" onclick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" class="danger" disabled={busy}>
          {busy ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  .delete-dialog {
    width: min(440px, calc(100vw - 32px));
    padding: var(--space-5);
    color: var(--color-text);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .delete-dialog::backdrop {
    background: rgba(29, 47, 48, 0.45);
  }

  .delete-dialog-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .delete-dialog-form h2 {
    margin: 0;
    font-size: var(--font-size-lg);
  }

  .delete-dialog-form p {
    margin: 0;
    line-height: 1.45;
  }

  .delete-error {
    color: var(--color-danger);
    font-weight: 700;
  }

  .delete-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: flex-end;
  }

  .delete-actions button {
    padding: 9px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .delete-actions .secondary {
    color: var(--color-text);
    background: #fffdf7;
  }

  .delete-actions .danger {
    color: var(--color-accent-contrast);
    background: var(--color-accent);
  }

  .delete-actions button:hover:not(:disabled) {
    background: #f3efe2;
  }

  .delete-actions button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>
