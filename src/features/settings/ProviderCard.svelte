<script lang="ts">
  import type { Provider } from './model';

  let {
    provider,
    busy = false,
    onEdit,
    onUse,
    onDelete,
  }: {
    provider: Provider;
    busy?: boolean;
    onEdit: (provider: Provider) => void;
    onUse: (provider: Provider) => void;
    onDelete: (provider: Provider) => void;
  } = $props();
</script>

<article class="provider-card {provider.isActive ? 'is-active' : ''}">
  <div class="card-heading">
    <h3>{provider.name}</h3>
    {#if provider.isActive}
      <span class="badge">Active</span>
    {/if}
  </div>

  <div class="card-actions">
    <button
      class="icon-button"
      type="button"
      aria-label={`Edit ${provider.name}`}
      onclick={() => onEdit(provider)}
      disabled={busy}
    >
      <svg
        class="icon"
        viewBox="0 0 24 24"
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
    <button
      class="icon-button danger"
      type="button"
      aria-label={`Delete ${provider.name}`}
      onclick={() => onDelete(provider)}
      disabled={busy}
    >
      <svg
        class="icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M5 12h14" />
      </svg>
    </button>
  </div>

  <dl class="facts">
    <div class="fact">
      <dt>Endpoint</dt>
      <dd title={provider.baseUrl}>{provider.baseUrl}</dd>
    </div>
    <div class="fact">
      <dt>Model</dt>
      <dd>{provider.model || 'Not set'}</dd>
    </div>
    <div class="fact">
      <dt>Embedding</dt>
      <dd>{provider.embedModel || 'Not set'}</dd>
    </div>
    <div class="fact">
      <dt>Status</dt>
      <dd>{provider.isActive ? 'Active' : 'Not active'}</dd>
    </div>
  </dl>

  {#if !provider.isActive}
    <button
      type="button"
      class="use-button"
      aria-label={`Use ${provider.name}`}
      onclick={() => onUse(provider)}
      disabled={busy}
    >
      Use
    </button>
  {/if}
</article>

<style>
  .provider-card {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-4);
    color: var(--color-text);
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .provider-card.is-active {
    background: #f4d7cc;
    box-shadow:
      inset 0 0 0 3px #dda596,
      var(--shadow);
  }

  .card-heading {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
    justify-content: space-between;
  }

  .card-heading h3 {
    margin: 0;
    font-size: var(--font-size-md);
    line-height: 1.3;
  }

  .badge {
    padding: 3px 8px;
    color: var(--color-accent-contrast);
    font-size: var(--font-size-sm);
    font-weight: 700;
    background: var(--color-accent);
    border-radius: 999px;
  }

  .card-actions {
    display: flex;
    flex: 0 0 auto;
    gap: 6px;
  }

  .icon-button {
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
    cursor: pointer;
  }

  .icon-button:hover:not(:disabled) {
    background: #dda596;
  }

  .icon-button.danger:hover:not(:disabled) {
    background: #f0d9d4;
  }

  .icon-button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .icon {
    display: block;
    width: 18px;
    height: 18px;
  }

  .facts {
    display: grid;
    gap: 6px;
    margin: 0;
    font-size: var(--font-size-sm);
  }

  .fact {
    display: grid;
    grid-template-columns: 84px 1fr;
    gap: var(--space-2);
  }

  .fact dt {
    margin: 0;
    color: var(--color-muted);
    font-weight: 700;
  }

  .fact dd {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .use-button {
    justify-self: start;
    margin-top: var(--space-1);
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

  .use-button:hover:not(:disabled) {
    background: #f3efe2;
  }

  .use-button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>
