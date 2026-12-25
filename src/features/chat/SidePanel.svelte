<script lang="ts">
</script>

<main class="side-panel">
  <header class="side-panel-header">
    <p class="eyebrow">YouTube Knowledge Shelf</p>
    <h1>Chat</h1>
  </header>

  <section class="side-panel-body" aria-labelledby="chat-status-title">
    <h2 id="chat-status-title">Chat is not built yet</h2>
    <p>
      This panel is reserved for chat. It stays chat-only; library content opens in a separate
      full-page view.
    </p>
  </section>
</main>

<style>
  .side-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 360px;
    max-width: 100%;
    min-height: 100vh;
    padding: var(--space-4);
    background: var(--color-surface);
    color: var(--color-text);
  }

  .side-panel-header {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .eyebrow {
    margin: 0;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
  }

  .side-panel-header h1 {
    margin: 0;
    font-size: var(--font-size-xl);
    line-height: 1.2;
  }

  .side-panel-body {
    padding: var(--space-4);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .side-panel-body h2 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-size-md);
  }

  .side-panel-body p:last-child {
    margin: 0;
    color: var(--color-muted);
  }

  @media (max-width: 420px) {
    .side-panel {
      width: 100%;
    }
  }
</style>
