<script lang="ts">
  import ProviderForm from './ProviderForm.svelte';
  import type { ProviderDraft } from './model';

  let {
    initialDraft,
    busy,
    formVersion,
    statusMessage = '',
    statusTone = 'success',
    mode,
    onSave,
    onTest,
    onClose,
  }: {
    initialDraft: ProviderDraft;
    busy: boolean;
    formVersion: number;
    statusMessage?: string;
    statusTone?: 'success' | 'error';
    mode: 'new' | 'edit';
    onSave: (draft: ProviderDraft) => Promise<void>;
    onTest: (draft: ProviderDraft) => Promise<void>;
    onClose: () => void;
  } = $props();

  let dialogElement = $state<HTMLDialogElement | null>(null);

  $effect(() => {
    dialogElement?.showModal();
    return () => dialogElement?.close();
  });
</script>

<dialog
  bind:this={dialogElement}
  class="provider-dialog"
  aria-label={mode === 'edit' ? 'Edit provider' : 'Add provider'}
  oncancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }}
>
  <div class="dialog-shell">
    <button
      class="dialog-close"
      type="button"
      aria-label="Close provider editor"
      onclick={onClose}
      disabled={busy}
    >
      ×
    </button>
    <ProviderForm
      {initialDraft}
      {busy}
      {formVersion}
      {statusMessage}
      {statusTone}
      {onSave}
      {onTest}
      onCancel={onClose}
    />
  </div>
</dialog>

<style>
  .provider-dialog {
    width: min(560px, calc(100vw - 32px));
    max-height: calc(100vh - 32px);
    padding: 0;
    color: var(--color-text);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .provider-dialog::backdrop {
    background: rgba(29, 47, 48, 0.45);
  }

  .dialog-shell {
    position: relative;
    padding: var(--space-4);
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
</style>
