<script lang="ts">
  type SaveResult = { ok: true } | { ok: false; message: string };

  let {
    id,
    title,
    value,
    emptyLabel,
    rows = 5,
    onSave,
  }: {
    id: string;
    title: string;
    value: string | null;
    emptyLabel: string;
    rows?: number;
    onSave: (value: string) => Promise<SaveResult>;
  } = $props();

  let editing = $state(false);
  // svelte-ignore state_referenced_locally
  let draft = $state(value ?? '');
  let saving = $state(false);
  let error = $state<string | null>(null);

  const dirty = $derived(draft !== (value ?? ''));

  function startEdit() {
    draft = value ?? '';
    error = null;
    editing = true;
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
      <button
        class="section-edit-button"
        type="button"
        onclick={startEdit}
        aria-label={`Edit ${title}`}
      >
        <svg
          class="section-edit-icon"
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
    {/if}
  </div>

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

  .section-edit-icon {
    display: block;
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
