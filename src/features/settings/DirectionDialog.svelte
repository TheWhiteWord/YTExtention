<script lang="ts">
  let {
    busy = false,
    error = '',
    onSubmit,
    onClose,
  }: {
    busy?: boolean;
    error?: string;
    onSubmit: (name: string) => Promise<void>;
    onClose: () => void;
  } = $props();

  let dialogElement = $state<HTMLDialogElement | null>(null);
  let name = $state('');

  $effect(() => {
    dialogElement?.showModal();
    return () => dialogElement?.close();
  });

  async function submit(): Promise<void> {
    if (busy) return;
    await onSubmit(name);
  }
</script>

<dialog
  bind:this={dialogElement}
  class="direction-dialog"
  aria-label="Add direction"
  oncancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }}
>
  <div class="dialog-shell">
    <button
      class="dialog-close"
      type="button"
      aria-label="Close direction editor"
      onclick={onClose}
      disabled={busy}
    >
      ×
    </button>
    <h2>Add direction</h2>
    <label class="field-label" for="direction-name">Direction name</label>
    <input
      id="direction-name"
      class="text-input"
      type="text"
      bind:value={name}
      placeholder="e.g. Legal"
      disabled={busy}
    />
    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}
    <div class="dialog-actions">
      <button class="secondary-button" type="button" onclick={onClose} disabled={busy}>
        Cancel
      </button>
      <button class="primary-button" type="button" onclick={submit} disabled={busy}>
        {busy ? 'Adding…' : 'Add direction'}
      </button>
    </div>
  </div>
</dialog>

<style>
  .direction-dialog {
    width: min(440px, calc(100vw - 32px));
    padding: 0;
    color: var(--color-text);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .direction-dialog::backdrop {
    background: rgba(29, 47, 48, 0.45);
  }

  .dialog-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-5);
  }

  .dialog-close {
    position: absolute;
    top: 10px;
    right: 10px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    padding: 0;
    color: var(--color-text);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: 50%;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
  }

  .dialog-close:hover:not(:disabled) {
    background: #dda596;
  }

  .dialog-close:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  h2 {
    margin: 0 34px 0 0;
    font-size: 20px;
  }

  .field-label {
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .text-input {
    width: 100%;
    padding: 10px 12px;
    font: inherit;
    color: var(--color-text);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
  }

  .text-input:disabled {
    cursor: not-allowed;
    opacity: 0.7;
  }

  .error {
    margin: 0;
    color: #7d2b24;
    font-size: var(--font-size-sm);
  }

  .dialog-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: flex-end;
    margin-top: var(--space-2);
  }

  .primary-button,
  .secondary-button {
    padding: 9px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .primary-button {
    color: #ffffff;
    background: #1d2f30;
    border: 2px solid #1d2f30;
  }

  .secondary-button {
    color: var(--color-text);
    background: #f3efe2;
    border: 2px solid var(--color-border);
  }

  .primary-button:disabled,
  .secondary-button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>
