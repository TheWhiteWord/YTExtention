<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    subtitle,
    actions,
    children,
  }: {
    title: string;
    subtitle?: string;
    actions?: Snippet;
    children: Snippet;
  } = $props();
</script>

<section class="settings-panel" aria-label={title}>
  <div class="settings-panel-head">
    <div class="settings-panel-heading">
      <h2 class="settings-panel-title">{title}</h2>
      {#if subtitle}
        <p class="settings-panel-subtitle">{subtitle}</p>
      {/if}
    </div>
    {#if actions}
      <div class="settings-panel-actions">{@render actions()}</div>
    {/if}
  </div>
  <div class="settings-panel-body">{@render children()}</div>
</section>

<style>
  .settings-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .settings-panel-head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
  }

  .settings-panel-heading {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .settings-panel-title {
    margin: 0;
    color: var(--color-text);
    font-size: var(--font-size-lg);
    line-height: 1.2;
  }

  .settings-panel-subtitle {
    margin: 0;
    color: var(--color-muted);
    font-size: var(--font-size-sm);
    line-height: 1.4;
  }

  .settings-panel-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
  }

  .settings-panel-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
  }

  .settings-panel-body :global(h3) {
    margin: 0;
    color: var(--color-text);
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-bold);
    line-height: 1.3;
  }
</style>
