<script lang="ts">
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import NoticeSlot from '../../shared/ui/NoticeSlot.svelte';
  import StudiesResults from './StudiesResults.svelte';
  import type { StudySummary } from './model';
  import type { StudiesState } from './state/studies';

  let {
    state: studiesState,
    sampleMode,
    sampleStudies,
    onRetry,
  }: {
    state: StudiesState;
    sampleMode: boolean;
    sampleStudies: readonly StudySummary[];
    onRetry: () => void;
  } = $props();

  const libraryHref = $derived(sampleMode ? './library.html?sample=library' : './library.html');
</script>

<div class="studies-page">
  <header class="studies-header">
    <div class="studies-heading">
      <p class="eyebrow">YouTube Knowledge Shelf</p>
      <h1>Studies</h1>
    </div>

    <nav class="studies-nav" aria-label="Library sections">
      <a class="nav-item" href={libraryHref}>Videos</a>
      <span class="nav-item active" aria-current="page">Studies</span>
      <a class="nav-item" href={sampleMode ? './settings.html?sample=library' : './settings.html'}>
        Settings
      </a>
      {#if !sampleMode && studiesState.status !== 'loading'}
        <button type="button" class="nav-button" onclick={onRetry}>Refresh</button>
      {/if}
    </nav>
  </header>

  <main class="studies-main" id="studies-main">
    <NoticeSlot text="" duration={2000} />

    {#if sampleMode}
      {#if sampleStudies.length > 0}
        <StudiesResults studies={sampleStudies} {sampleMode} />
      {:else}
        <StatePanel
          state="loading"
          title="Loading sample"
          description="Preparing the design sample."
        />
      {/if}
    {:else if studiesState.status === 'idle' || studiesState.status === 'loading'}
      <StatePanel
        state="loading"
        title="Loading Studies"
        description="Please wait while the Studies list loads."
      />
    {:else if studiesState.status === 'not-connected'}
      <StatePanel
        state="not-connected"
        title="Studies not connected"
        description={studiesState.message}
        actionLabel="Retry"
        onAction={onRetry}
      />
    {:else if studiesState.status === 'error'}
      {#if studiesState.retryable}
        <StatePanel
          state="error"
          title="Something went wrong"
          description={studiesState.message}
          actionLabel="Retry"
          onAction={onRetry}
        />
      {:else}
        <StatePanel state="error" title="Something went wrong" description={studiesState.message} />
      {/if}
    {:else if studiesState.status === 'empty'}
      <StatePanel
        state="empty"
        title="Nothing here yet"
        description="No studies yet. Studies are made from several videos."
      />
    {:else if studiesState.status === 'partial'}
      <StudiesResults studies={studiesState.items} {sampleMode} />
      <p class="partial-note" role="status">Some content is available, but it may be incomplete.</p>
    {:else if studiesState.status === 'success'}
      <StudiesResults studies={studiesState.items} {sampleMode} />
    {:else}
      <StatePanel
        state="error"
        title="Studies could not be loaded"
        description="The Studies state was unexpected. Reload the page to try again."
      />
    {/if}
  </main>

  <footer class="studies-footer">
    <span>Build 2026-12-29-studies-list</span>
  </footer>
</div>

<style>
  .studies-page {
    min-height: 100vh;
    background: #3f6668;
    color: #ffffff;
  }

  .studies-header {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    align-items: flex-end;
    justify-content: space-between;
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: var(--space-6) var(--space-5) var(--space-5);
  }

  .studies-heading {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .eyebrow {
    margin: 0;
    color: #ffffff;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
  }

  .studies-heading h1 {
    margin: 0;
    color: #ffffff;
    font-size: 28px;
    line-height: 1.15;
  }

  .studies-nav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    align-items: center;
  }

  .nav-item,
  .studies-nav a,
  .studies-nav button {
    padding: 8px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .nav-item.active,
  .studies-nav button:disabled {
    color: #566666;
    background: #f3efe2;
  }

  .nav-item.active {
    color: #1d2f30;
    background: #dda596;
  }

  .studies-nav a:hover,
  .studies-nav button:hover {
    color: #1d2f30;
  }

  .studies-main {
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: 0 var(--space-5) var(--space-8);
  }

  .partial-note {
    margin: var(--space-4) 0 0;
    color: #ffffff;
    font-size: var(--font-size-sm);
    opacity: 0.8;
  }

  .studies-footer {
    display: flex;
    justify-content: flex-end;
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: 0 var(--space-5) var(--space-4);
    color: rgba(255, 255, 255, 0.65);
    font-size: 11px;
  }

  @media (max-width: 620px) {
    .studies-header {
      align-items: flex-start;
      padding: var(--space-4) var(--space-3) var(--space-3);
    }

    .studies-heading h1 {
      font-size: 24px;
    }

    .studies-main {
      padding: 0 var(--space-3) var(--space-6);
    }
  }
</style>
