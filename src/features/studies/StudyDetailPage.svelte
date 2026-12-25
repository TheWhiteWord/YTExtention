<script lang="ts">
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import StudyDetailView from './StudyDetailView.svelte';
  import type { StudyDetailState } from './state/study';

  let {
    state,
    sampleMode,
    onRetry,
  }: {
    state: StudyDetailState;
    sampleMode: boolean;
    onRetry: () => void;
  } = $props();

  const studiesHref = $derived(sampleMode ? './studies.html?sample=library' : './studies.html');
</script>

<div class="study-page">
  <header class="study-header">
    <a class="back-link" href={studiesHref}>← Studies</a>
    <p class="eyebrow">YouTube Knowledge Shelf</p>
  </header>

  <main class="study-main">
    {#if sampleMode}
      <p class="sample-banner" role="status">
        Design sample — not real data. This mode is for layout review only.
      </p>

      {#if state.status === 'success'}
        <StudyDetailView study={state.study} />
      {:else if state.status === 'empty'}
        <StatePanel
          state="empty"
          title="Study not found"
          description="The design sample does not include a study with that id."
        />
      {:else}
        <StatePanel
          state="loading"
          title="Loading study"
          description="Preparing the design sample."
        />
      {/if}
    {:else if state.status === 'idle' || state.status === 'loading'}
      <StatePanel
        state="loading"
        title="Loading study"
        description="Please wait while the study loads."
      />
    {:else if state.status === 'not-connected'}
      <StatePanel
        state="not-connected"
        title="Study not connected"
        description={state.message}
        actionLabel="Retry"
        onAction={onRetry}
      />
    {:else if state.status === 'success'}
      <StudyDetailView study={state.study} />
    {:else if state.status === 'error'}
      {#if state.retryable}
        <StatePanel
          state="error"
          title="Something went wrong"
          description={state.message}
          actionLabel="Retry"
          onAction={onRetry}
        />
      {:else}
        <StatePanel state="error" title="Something went wrong" description={state.message} />
      {/if}
    {:else if state.status === 'empty'}
      <StatePanel
        state="empty"
        title="Study not found"
        description="This study is not available."
      />
    {:else}
      <StatePanel
        state="error"
        title="Study could not be loaded"
        description="The study state was unexpected. Reload the page to try again."
      />
    {/if}
  </main>
</div>

<style>
  .study-page {
    min-height: 100vh;
    background: #3f6668;
    color: #ffffff;
  }

  .study-header {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: var(--space-5) var(--space-5) var(--space-4);
  }

  .back-link {
    padding: 8px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .back-link:hover {
    color: #1d2f30;
  }

  .eyebrow {
    margin: 0;
    color: #ffffff;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
  }

  .study-main {
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: 0 var(--space-5) var(--space-8);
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

  @media (max-width: 620px) {
    .study-header {
      padding: var(--space-4) var(--space-3) var(--space-3);
    }

    .study-main {
      padding: 0 var(--space-3) var(--space-6);
    }
  }
</style>
