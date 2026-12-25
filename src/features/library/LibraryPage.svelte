<script lang="ts">
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import type { LibraryVideo } from './model';
  import LibraryResults from './LibraryResults.svelte';
  import type { LibraryState } from './state/library';

  let {
    state: libraryState,
    sampleMode,
    sampleVideos,
    onRetry,
    deletedId,
  }: {
    state: LibraryState;
    sampleMode: boolean;
    sampleVideos: readonly LibraryVideo[];
    onRetry: () => void;
    deletedId?: string;
  } = $props();

  let deletionNotice = $state(false);

  const visibleSampleVideos = $derived(
    sampleMode && deletedId ? sampleVideos.filter((video) => video.id !== deletedId) : sampleVideos,
  );

  $effect(() => {
    if (!deletedId) {
      deletionNotice = false;
      return;
    }

    deletionNotice = true;
    const timer = window.setTimeout(() => {
      deletionNotice = false;
    }, 4000);

    return () => window.clearTimeout(timer);
  });
</script>

<div class="library-page">
  <header class="library-header">
    <div class="library-heading">
      <p class="eyebrow">YouTube Knowledge Shelf</p>
      <h1>My shelf</h1>
    </div>

    <nav class="library-nav" aria-label="Library sections">
      <span class="nav-item active" aria-current="page">Videos</span>
      <button type="button" disabled aria-label="Studies (not built yet)">Studies</button>
      <button type="button" disabled aria-label="Settings (not built yet)">Settings</button>
    </nav>
  </header>

  <main class="library-main" id="library-main">
    {#if deletionNotice}
      <p class="deletion-notice" role="status">Video deleted.</p>
    {/if}

    {#if sampleMode}
      <p class="sample-banner" role="status">
        Design sample — not real data. This mode is for layout review only. Deleting a sample video
        removes it from this preview only.
      </p>
      {#if visibleSampleVideos.length > 0}
        <LibraryResults videos={visibleSampleVideos} {sampleMode} />
      {:else}
        <StatePanel
          state="loading"
          title="Loading sample"
          description="Preparing the design sample."
        />
      {/if}
    {:else if libraryState.status === 'idle' || libraryState.status === 'loading'}
      <StatePanel
        state="loading"
        title="Loading Library"
        description="Please wait while the Library loads."
      />
    {:else if libraryState.status === 'not-connected'}
      <StatePanel
        state="not-connected"
        title="Library not connected"
        description={libraryState.message}
        actionLabel="Retry"
        onAction={onRetry}
      />
    {:else if libraryState.status === 'error'}
      <StatePanel
        state="error"
        title="Something went wrong"
        description={libraryState.message}
        actionLabel="Retry"
        onAction={onRetry}
      />
    {:else if libraryState.status === 'empty' || (libraryState.status === 'success' && libraryState.items.length === 0)}
      <StatePanel state="empty" title="Nothing here yet" description="No saved videos yet." />
    {:else if libraryState.status === 'partial' || libraryState.status === 'success'}
      <LibraryResults videos={libraryState.items} {sampleMode} />
      {#if libraryState.status === 'partial'}
        <p class="partial-note" role="status">
          Some content is available, but it may be incomplete.
        </p>
      {/if}
    {/if}
  </main>
</div>

<style>
  .library-page {
    min-height: 100vh;
    background: #3f6668;
    color: #ffffff;
  }

  .library-header {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    align-items: flex-end;
    justify-content: space-between;
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: var(--space-6) var(--space-5) var(--space-5);
  }

  .library-heading {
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

  .library-heading h1 {
    margin: 0;
    color: #ffffff;
    font-size: 28px;
    line-height: 1.15;
  }

  .library-nav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    align-items: center;
  }

  .nav-item,
  .library-nav button {
    padding: 8px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .nav-item.active,
  .library-nav button:disabled {
    color: #566666;
    background: #f3efe2;
  }

  .nav-item.active {
    color: #1d2f30;
    background: #dda596;
  }

  .library-nav button:not(:disabled) {
    color: #1d2f30;
  }

  .library-nav button:disabled {
    cursor: not-allowed;
    opacity: 1;
  }

  .library-main {
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: 0 var(--space-5) var(--space-8);
  }

  .deletion-notice {
    margin: 0 0 var(--space-4);
    padding: var(--space-3) var(--space-4);
    color: #1d2f30;
    font-size: var(--font-size-sm);
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .sample-banner {
    margin: 0 0 var(--space-4);
    padding: var(--space-3) var(--space-4);
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
    font-size: var(--font-size-sm);
  }

  .partial-note {
    margin: var(--space-4) 0 0;
    color: #ffffff;
    font-size: var(--font-size-sm);
    opacity: 0.8;
  }

  @media (max-width: 620px) {
    .library-header {
      align-items: flex-start;
      padding: var(--space-4) var(--space-3) var(--space-3);
    }

    .library-heading h1 {
      font-size: 24px;
    }

    .library-main {
      padding: 0 var(--space-3) var(--space-6);
    }
  }
</style>
