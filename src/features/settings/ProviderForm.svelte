<script lang="ts">
  import { onMount } from 'svelte';
  import { emptyProviderDraft, validateProviderDraft, type ProviderDraft } from './model';

  let {
    initialDraft,
    busy,
    formVersion,
    statusMessage = '',
    statusTone = 'success',
    onSave,
    onTest,
    onCancel,
  }: {
    initialDraft: ProviderDraft;
    busy: boolean;
    formVersion: number;
    statusMessage?: string;
    statusTone?: 'success' | 'error';
    onSave: (draft: ProviderDraft) => Promise<void>;
    onTest: (draft: ProviderDraft) => Promise<void>;
    onCancel: () => void;
  } = $props();

  let draft = $state<ProviderDraft>(emptyProviderDraft());
  let validationError = $state<string | null>(null);
  let lastVersion = $state<number | null>(null);

  $effect(() => {
    if (formVersion === lastVersion) return;
    lastVersion = formVersion;
    draft = { ...initialDraft };
    validationError = null;
  });

  onMount(() => {
    document.getElementById('provider-name')?.focus();
  });

  async function submit() {
    const error = validateProviderDraft(draft);
    if (error) {
      validationError = error;
      return;
    }

    validationError = null;
    await onSave(draft);
  }

  async function test() {
    const error = validateProviderDraft(draft);
    if (error) {
      validationError = error;
      return;
    }

    validationError = null;
    await onTest(draft);
  }
</script>

<form
  class="provider-form"
  onsubmit={(event) => {
    event.preventDefault();
    void submit();
  }}
>
  <div class="form-heading">
    <p>
      Use an OpenAI-compatible endpoint. Enter the origin only; <code>/v1</code> is appended by the extension.
    </p>
  </div>

  <div class="field">
    <label for="provider-name">Name</label>
    <input
      id="provider-name"
      type="text"
      bind:value={draft.name}
      disabled={busy}
      placeholder="e.g. Home server"
    />
  </div>

  <div class="field">
    <label for="provider-base-url">Base URL</label>
    <input
      id="provider-base-url"
      type="text"
      bind:value={draft.baseUrl}
      disabled={busy}
      placeholder="http://127.0.0.1:1234"
      autocomplete="url"
    />
  </div>

  <div class="field">
    <label for="provider-api-key">API key <span>(optional)</span></label>
    <input
      id="provider-api-key"
      type="password"
      bind:value={draft.apiKey}
      disabled={busy}
      placeholder="Leave empty for local endpoints"
      autocomplete="off"
    />
  </div>

  <div class="field">
    <label for="provider-chat-model">Chat model</label>
    <input
      id="provider-chat-model"
      type="text"
      bind:value={draft.model}
      disabled={busy}
      placeholder="e.g. qwen3:4b"
    />
  </div>

  <div class="field">
    <label for="provider-embed-model">Embeddings model</label>
    <input
      id="provider-embed-model"
      type="text"
      bind:value={draft.embedModel}
      disabled={busy}
      placeholder="e.g. nomic-embed-text"
    />
  </div>

  {#if validationError}
    <p class="error" role="alert">{validationError}</p>
  {/if}

  {#if statusMessage}
    <p
      class="status {statusTone === 'error' ? 'error' : ''}"
      role={statusTone === 'error' ? 'alert' : 'status'}
    >
      {statusMessage}
    </p>
  {/if}

  <div class="actions">
    <button type="submit" disabled={busy}>
      {busy ? 'Saving…' : 'Save'}
    </button>
    <button type="button" class="secondary" onclick={() => void test()} disabled={busy}>
      {busy ? 'Working…' : 'Test connection'}
    </button>
    <button type="button" class="ghost" onclick={onCancel} disabled={busy}>Cancel</button>
  </div>
</form>

<style>
  .provider-form {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-4);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .form-heading {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .form-heading p {
    margin: 0;
    color: var(--color-muted);
    font-size: var(--font-size-sm);
  }

  .form-heading code {
    font-size: 0.95em;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .field label {
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .field label span {
    color: var(--color-muted);
    font-weight: 400;
  }

  .field input {
    width: 100%;
    padding: 9px 10px;
    font: inherit;
    color: var(--color-text);
    background: var(--color-surface);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
  }

  .field input:focus-visible {
    outline: 3px solid var(--color-accent);
    outline-offset: 2px;
  }

  .field input:disabled {
    opacity: 0.65;
  }

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .status {
    margin: 0;
    color: var(--color-text);
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .status.error {
    color: var(--color-danger);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-1);
  }

  .actions button {
    padding: 8px 12px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: var(--color-accent-contrast);
    background: var(--color-accent);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .actions button.secondary {
    background: var(--color-surface);
    color: var(--color-text);
  }

  .actions button.ghost {
    background: transparent;
  }

  .actions button:disabled {
    opacity: 0.6;
    cursor: wait;
  }
</style>
