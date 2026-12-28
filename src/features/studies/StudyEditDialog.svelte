<script lang="ts">
  import TagForm from '../../shared/ui/TagForm.svelte';
  import type { StudyDetail, StudyDetailPatch } from './model';

  type SaveResult = { ok: true } | { ok: false; message: string };

  let {
    study,
    onSave,
    onClose,
  }: {
    study: StudyDetail;
    onSave: (patch: StudyDetailPatch) => Promise<SaveResult>;
    onClose: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let title = $state(study.title);
  // svelte-ignore state_referenced_locally
  let category = $state<string[]>(study.category ? [study.category] : []);
  // svelte-ignore state_referenced_locally
  let tags = $state<string[]>([...study.tags]);
  let saving = $state(false);
  let error = $state('');
  let dialog: HTMLDialogElement | undefined;

  function normalizeChips(list: string[]): string[] {
    return list.map((entry) => entry.trim()).filter(Boolean);
  }

  const dirty = $derived(
    title !== study.title ||
      normalizeChips(category).join(', ') !== (study.category ?? '') ||
      normalizeChips(tags).join('\u0000') !== study.tags.join('\u0000'),
  );

  $effect(() => {
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  });

  async function handleSubmit(event: Event) {
    event.preventDefault();
    if (!dirty || saving) return;

    saving = true;
    error = '';

    try {
      const result = await onSave({
        title: title.trim(),
        category: normalizeChips(category).join(', ') || null,
        tags: normalizeChips(tags),
      });

      if (result.ok) {
        onClose();
      } else {
        error = result.message;
      }
    } catch {
      error = 'The study could not be updated.';
    } finally {
      saving = false;
    }
  }

  function requestClose() {
    if (saving) return;
    onClose();
  }
</script>

<dialog
  class="edit-dialog"
  bind:this={dialog}
  aria-label="Edit study"
  aria-labelledby="edit-study-heading"
  oncancel={(event) => {
    event.preventDefault();
    requestClose();
  }}
>
  <form class="edit-dialog-form" onsubmit={handleSubmit}>
    <div class="edit-dialog-header">
      <h2 id="edit-study-heading">Edit study</h2>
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
      <label for="edit-study-title">Title</label>
      <input id="edit-study-title" bind:value={title} maxlength="240" disabled={saving} />
    </div>

    <div class="chip-editor">
      <TagForm
        label="Category"
        bind:chips={category}
        ariaPrefix="Category"
        placeholder="Category"
        emptyLabel="No category"
        disabled={saving}
      />

      <TagForm
        label="Tags"
        bind:chips={tags}
        ariaPrefix="Tag"
        placeholder="Tag"
        emptyLabel="No tags"
        disabled={saving}
      />
    </div>

    <p class="edit-hint">
      Prototype: saving updates this study view only. Library saving is not wired yet.
    </p>

    {#if error}
      <p class="edit-error" role="alert">{error}</p>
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

  .icon-button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  .edit-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .edit-field label {
    color: #1d2f30;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .edit-field input {
    width: 100%;
    padding: 10px 12px;
    color: #1d2f30;
    font: inherit;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-sm);
  }

  .edit-field input:focus-visible {
    outline: 3px solid var(--color-accent);
    outline-offset: 2px;
  }

  .edit-field input:disabled {
    background: #e6e0d3;
    cursor: not-allowed;
  }

  .chip-editor {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .edit-hint {
    margin: 0;
    color: #566666;
    font-size: 12px;
    line-height: 1.4;
  }

  .edit-error {
    margin: 0;
    color: #8d2b22;
    font-size: 13px;
    font-weight: 700;
  }

  .edit-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;
  }

  .secondary-button,
  .primary-button {
    padding: 9px 14px;
    font: inherit;
    font-size: 13px;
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

  .secondary-button:disabled,
  .primary-button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>
