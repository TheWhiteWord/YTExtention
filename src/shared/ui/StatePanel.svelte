<script lang="ts">
  import type { AsyncStatus } from './state';

  let {
    state,
    title,
    description,
    actionLabel,
    onAction,
  }: {
    state: AsyncStatus;
    title: string;
    description: string;
    actionLabel?: string;
    onAction?: () => void;
  } = $props();

  const role = $derived(state === 'error' ? 'alert' : 'status');
  const busy = $derived(state === 'loading' ? 'true' : 'false');
  const live = $derived(state === 'error' ? undefined : 'polite');
</script>

<div class="state-panel" {role} aria-busy={busy} aria-live={live} data-state={state}>
  <div class="state-panel__marker" aria-hidden="true"></div>
  <h2 class="state-panel__title">{title}</h2>
  <p class="state-panel__description">{description}</p>
  {#if actionLabel && onAction}
    <button type="button" class="state-panel__action" onclick={onAction}>
      {actionLabel}
    </button>
  {/if}
</div>

<style>
  .state-panel {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-4);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .state-panel__marker {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--color-accent);
    flex: none;
  }

  .state-panel[data-state='error'] .state-panel__marker {
    background: var(--color-danger);
  }

  .state-panel[data-state='loading'] .state-panel__marker {
    animation: state-pulse 1.2s ease-in-out infinite;
  }

  .state-panel__title {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-bold);
  }

  .state-panel__description {
    margin: 0;
    color: var(--color-muted);
  }

  .state-panel__action {
    margin-top: var(--space-2);
    padding: var(--space-2) var(--space-3);
    background: var(--color-accent);
    color: var(--color-accent-contrast);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  @keyframes state-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.35;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .state-panel__marker {
      animation: none;
    }
  }
</style>
