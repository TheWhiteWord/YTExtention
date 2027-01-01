<script lang="ts">
  type SaveResult = { ok: true } | { ok: false; message: string };
  import Icon from '../../shared/ui/Icon.svelte';

  let {
    id,
    title,
    value,
    emptyLabel,
    rows = 5,
    onSave,
    aiEditable = false,
    onAiEdit,
  }: {
    id: string;
    title: string;
    value: string | null;
    emptyLabel: string;
    rows?: number;
    onSave: (value: string) => Promise<SaveResult>;
    /** Draft page only: show the AI-edit affordance next to the pencil. */
    aiEditable?: boolean;
    /** Returns the revised text, or null when the AI edit failed. */
    onAiEdit?: ((instruction: string) => Promise<string | null>) | undefined;
  } = $props();

  let editing = $state(false);
  // svelte-ignore state_referenced_locally
  let draft = $state(value ?? '');
  let saving = $state(false);
  let error = $state<string | null>(null);

  let aiOpen = $state(false);
  let aiInstruction = $state('');
  let aiPending = $state(false);
  let aiError = $state<string | null>(null);

  const dirty = $derived(draft !== (value ?? ''));

  function startEdit() {
    // One editor at a time: the manual textarea and the AI panel never stack.
    aiOpen = false;
    aiError = null;
    draft = value ?? '';
    error = null;
    editing = true;
  }

  function toggleAiEdit() {
    if (aiOpen) {
      aiOpen = false;
      aiError = null;
      return;
    }
    editing = false;
    error = null;
    aiOpen = true;
    aiError = null;
  }

  function cancelAiEdit() {
    aiOpen = false;
    aiError = null;
  }

  async function handleAiApply(): Promise<void> {
    const trimmed = aiInstruction.trim();
    if (aiPending || !onAiEdit || !trimmed) {
      return;
    }

    aiPending = true;
    aiError = null;

    try {
      const revised = await onAiEdit(trimmed);
      if (revised === null) {
        // The parent surfaces the real reason via its notice; the displayed
        // value is untouched on failure.
        aiError = 'The AI edit failed. The section is unchanged.';
        return;
      }
      // The parent patches the value prop with the revised text.
      aiOpen = false;
      aiInstruction = '';
    } catch {
      aiError = 'The AI edit failed. The section is unchanged.';
    } finally {
      aiPending = false;
    }
  }

  function cancelEdit() {
    editing = false;
    error = null;
  }

  async function handleSubmit(event: { preventDefault(): void }) {
    event.preventDefault();
    if (saving) {
      return;
    }

    saving = true;
    error = null;

    try {
      const result = await onSave(draft);
      if (result.ok) {
        editing = false;
      } else {
        error = result.message;
      }
    } catch {
      error = 'The section could not be updated.';
    } finally {
      saving = false;
    }
  }
</script>

<div class="detail-card">
  <div class="detail-card-head">
    <h2>{title}</h2>
    {#if !editing}
      <div class="section-head-actions">
        {#if aiEditable && onAiEdit}
          <button
            class="section-edit-button"
            type="button"
            onclick={toggleAiEdit}
            aria-label={`Edit ${title} with AI`}
            aria-expanded={aiOpen}
          >
            <Icon name="edit-ai" size={18} />
          </button>
        {/if}
        <button
          class="section-edit-button"
          type="button"
          onclick={startEdit}
          aria-label={`Edit ${title}`}
        >
          <Icon name="edit" size={18} />
        </button>
      </div>
    {/if}
  </div>

  {#if aiOpen && !editing}
    <div class="section-form">
      <label class="ai-instruction-label">
        Instruction for the AI edit
        <input
          type="text"
          bind:value={aiInstruction}
          disabled={aiPending}
          placeholder="e.g. Make it shorter"
        />
      </label>
      {#if aiError}
        <p class="section-error" role="alert">{aiError}</p>
      {/if}
      <div class="section-actions">
        <button class="secondary-button" type="button" onclick={cancelAiEdit} disabled={aiPending}>
          Cancel
        </button>
        <button
          class="primary-button"
          type="button"
          onclick={handleAiApply}
          disabled={aiPending || !aiInstruction.trim()}
        >
          {aiPending ? 'Applying…' : 'Apply'}
        </button>
      </div>
    </div>
  {/if}

  {#if editing}
    <form class="section-form" onsubmit={handleSubmit}>
      <textarea
        id={`section-${id}`}
        bind:value={draft}
        {rows}
        disabled={saving}
        aria-label={`${title} editor`}></textarea>
      {#if error}
        <p class="section-error" role="alert">{error}</p>
      {/if}
      <div class="section-actions">
        <button class="secondary-button" type="button" onclick={cancelEdit} disabled={saving}>
          Cancel
        </button>
        <button class="primary-button" type="submit" disabled={saving || !dirty}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  {:else}
    <p class="section-value">{value ?? emptyLabel}</p>
  {/if}
</div>

<style>
  .detail-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-4);
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .detail-card-head {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .detail-card-head h2 {
    margin: 0;
    font-size: 18px;
    line-height: 1.2;
  }

  .section-edit-button {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    padding: 0;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
  }

  .section-edit-button:hover {
    background: #dda596;
  }

  .section-head-actions {
    display: flex;
    flex: 0 0 auto;
    gap: 6px;
  }

  .ai-instruction-label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    width: 100%;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .ai-instruction-label input {
    box-sizing: border-box;
    width: 100%;
    padding: var(--space-2);
    font: inherit;
    font-size: 15px;
    font-weight: 400;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-sm);
  }

  .section-value {
    margin: 4px 0 0;
    font-size: 14px;
    line-height: 1.4;
  }

  .section-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
  }

  .section-form textarea {
    width: 100%;
    min-height: 120px;
    padding: 10px 12px;
    color: #1d2f30;
    font: inherit;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-sm);
    resize: vertical;
  }

  .section-error {
    margin: 0;
    color: #8d241c;
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .section-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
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

  .secondary-button:disabled,
  .primary-button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
</style>
