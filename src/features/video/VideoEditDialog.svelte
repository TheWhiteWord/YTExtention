<script lang="ts">
  import type { VideoDetail, VideoDetailPatch } from './model';
  import Icon from '../../shared/ui/Icon.svelte';

  type RegenerateField = 'category' | 'tags';

  let {
    video,
    onSave,
    onRegenerate,
    onClose,
  }: {
    video: VideoDetail;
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
  let collectionsText = $state(video.collectionIds.join(', '));
  // svelte-ignore state_referenced_locally
  let category = $state(video.category ?? '');
  // svelte-ignore state_referenced_locally
  let tagsText = $state(video.tags.join(', '));
  let categoryInstruction = $state('');
  let tagsInstruction = $state('');
  let saving = $state(false);
  let regenerating = $state<RegenerateField | null>(null);
  let error = $state<string | null>(null);
  let status = $state<string | null>(null);
  let dialog = $state<{ showModal(): void; close(): void } | null>(null);

  const watchOptions = [
    { value: 'unwatched', label: 'Not started' },
    { value: 'watching', label: 'In progress' },
    { value: 'watched', label: 'Finished' },
    { value: 'unknown', label: 'Unknown' },
  ] as const;

  function parseList(value: string): string[] {
    return [
      ...new Set(
        value
          .split(/[,;]/)
          .map((entry) => entry.trim())
          .filter(Boolean),
      ),
    ];
  }

  const dirty = $derived(
    title !== video.title ||
      watchStatus !== video.watchStatus ||
      parseList(collectionsText).join('\u0000') !== video.collectionIds.join('\u0000') ||
      (category.trim() || null) !== video.category ||
      parseList(tagsText).join('\u0000') !== video.tags.join('\u0000'),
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
        collectionIds: parseList(collectionsText),
        category: category.trim() ? category.trim() : null,
        tags: parseList(tagsText),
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

  async function handleRegenerate(field: RegenerateField) {
    if (!onRegenerate || regenerating) {
      return;
    }

    regenerating = field;
    error = null;
    status = null;

    try {
      const instruction = field === 'category' ? categoryInstruction : tagsInstruction;
      const result = await onRegenerate(field, instruction);
      if (result.ok) {
        if (field === 'category') {
          category = typeof result.value === 'string' ? result.value : result.value.join(', ');
          categoryInstruction = '';
        } else {
          tagsText = typeof result.value === 'string' ? result.value : result.value.join(', ');
          tagsInstruction = '';
        }
        status = `${field === 'category' ? 'Category' : 'Tags'} regenerated.`;
      } else {
        error = result.message;
      }
    } catch {
      error = 'Regeneration failed.';
    } finally {
      regenerating = null;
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

    <section class="edit-note" aria-labelledby="edit-classification-title">
      <div class="edit-note-head">
        <h3 id="edit-classification-title">Category, tags & collections</h3>
        <span class="note-badge">Manual edit</span>
      </div>
      <p class="edit-note-hint">
        Edit classification fields manually. Regenerate category or tags with a short instruction.
      </p>

      <div class="edit-field">
        <div class="field-label-row">
          <label for="edit-category">Category</label>
          <button
            class="icon-button regenerate-button"
            type="button"
            onclick={() => handleRegenerate('category')}
            disabled={saving || regenerating === 'category'}
            aria-label="Regenerate category"
            title="Regenerate category"
          >
            <Icon name="refresh" size={18} />
          </button>
        </div>
        <input
          id="edit-category"
          bind:value={category}
          disabled={saving || regenerating === 'category'}
        />
        <input
          class="instruction-input"
          bind:value={categoryInstruction}
          placeholder="Short instruction for regeneration (optional)"
          aria-label="Instruction for category regeneration"
          disabled={saving || regenerating === 'category'}
        />
      </div>

      <div class="edit-field">
        <div class="field-label-row">
          <label for="edit-tags">Tags</label>
          <button
            class="icon-button regenerate-button"
            type="button"
            onclick={() => handleRegenerate('tags')}
            disabled={saving || regenerating === 'tags'}
            aria-label="Regenerate tags"
            title="Regenerate tags"
          >
            <Icon name="refresh" size={18} />
          </button>
        </div>
        <input id="edit-tags" bind:value={tagsText} disabled={saving || regenerating === 'tags'} />
        <input
          class="instruction-input"
          bind:value={tagsInstruction}
          placeholder="Short instruction for regeneration (optional)"
          aria-label="Instruction for tags regeneration"
          disabled={saving || regenerating === 'tags'}
        />
      </div>

      <div class="edit-field">
        <label for="edit-collections">Collections</label>
        <input
          id="edit-collections"
          bind:value={collectionsText}
          placeholder="Collection IDs, comma-separated"
          disabled={saving}
        />
      </div>

      {#if status}
        <p class="edit-status" role="status">{status}</p>
      {/if}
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

  .field-label-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .instruction-input {
    padding: 8px 10px;
    font-size: var(--font-size-sm);
  }

  .regenerate-button {
    width: 34px;
    height: 34px;
    flex: none;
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
