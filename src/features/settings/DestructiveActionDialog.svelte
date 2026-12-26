<script lang="ts">
  type DestructiveAction = 'clear-data' | 'reset-settings';

  let {
    action,
    busy = false,
    error = '',
    everything = false,
    onToggleEverything,
    onConfirm,
    onClose,
  }: {
    action: DestructiveAction;
    busy?: boolean;
    error?: string;
    everything?: boolean;
    onToggleEverything?: (value: boolean) => void;
    onConfirm: () => void | Promise<void>;
    onClose: () => void;
  } = $props();

  const isClear = $derived(action === 'clear-data');
  const title = $derived(isClear ? 'Clear data?' : 'Reset settings?');
  const warning = $derived(
    isClear
      ? everything
        ? 'This removes videos, collections, insights, connections, and studies. Settings and preferences stay. This cannot be undone.'
        : 'This removes videos, collections, insights, and connections. Studies and settings stay. This cannot be undone.'
      : 'This resets provider settings and clears the active provider. Preferences stay. This cannot be undone.',
  );
  const confirmLabel = $derived(
    isClear ? (everything ? 'Clear everything' : 'Clear data') : 'Reset settings',
  );
  const busyLabel = $derived(busy ? (isClear ? 'Clearing…' : 'Resetting…') : confirmLabel);

  let dialogElement = $state<HTMLDialogElement | null>(null);

  $effect(() => {
    dialogElement?.showModal();
    return () => dialogElement?.close();
  });
</script>

<dialog
  bind:this={dialogElement}
  class="destructive-dialog"
  aria-labelledby="destructive-title"
  aria-describedby="destructive-warning"
  oncancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }}
>
  <form
    class="destructive-dialog-form"
    onsubmit={(event) => {
      event.preventDefault();
      void onConfirm();
    }}
  >
    <h2 id="destructive-title">{title}</h2>
    <p id="destructive-warning">{warning}</p>

    {#if isClear}
      <label class="everything-option">
        <input
          type="checkbox"
          checked={everything}
          disabled={busy}
          onchange={(event) => onToggleEverything?.(event.currentTarget.checked)}
        />
        <span>Clear everything</span>
      </label>
    {/if}

    {#if error}
      <p class="destructive-error" role="alert">{error}</p>
    {/if}

    <div class="destructive-actions">
      <button type="button" class="secondary" onclick={onClose} disabled={busy}>Cancel</button>
      <button type="submit" class="danger" disabled={busy}>{busyLabel}</button>
    </div>
  </form>
</dialog>

<style>
  .destructive-dialog {
    width: min(460px, calc(100vw - 32px));
    padding: var(--space-5);
    color: var(--color-text);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .destructive-dialog::backdrop {
    background: rgba(29, 47, 48, 0.45);
  }

  .destructive-dialog-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .destructive-dialog-form h2 {
    margin: 0;
    font-size: var(--font-size-lg);
  }

  .destructive-dialog-form > p {
    margin: 0;
    line-height: 1.45;
  }

  .everything-option {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--font-size-sm);
    font-weight: 700;
    cursor: pointer;
  }

  .everything-option input {
    width: 18px;
    height: 18px;
    accent-color: var(--color-danger);
  }

  .destructive-error {
    color: var(--color-danger);
    font-weight: 700;
  }

  .destructive-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: flex-end;
  }

  .destructive-actions button {
    padding: 9px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .destructive-actions .secondary {
    color: var(--color-text);
    background: #fffdf7;
  }

  .destructive-actions .danger {
    color: #ffffff;
    background: var(--color-danger);
    border-color: #1d2f30;
  }

  .destructive-actions button:hover:not(:disabled) {
    background: #f3efe2;
  }

  .destructive-actions .danger:hover:not(:disabled) {
    background: #8c3129;
  }

  .destructive-actions button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>
