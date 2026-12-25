<script lang="ts">
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import VideoDetailView from './VideoDetailView.svelte';
  import type { VideoDetailState } from './state/video';

  let {
    state,
    sampleMode,
    onRetry,
  }: { state: VideoDetailState; sampleMode: boolean; onRetry: () => void } = $props();

  const libraryHref = $derived(sampleMode ? './library.html?sample=library' : './library.html');
</script>

<div class="video-page">
  <header class="video-page-header">
    <a class="back-link" href={libraryHref}>← All videos</a>
    <span class="page-label">Video</span>
  </header>

  {#if sampleMode}
    <p class="sample-banner" role="status">
      Design sample — not real data. This mode is for layout review only.
    </p>
  {/if}

  {#if state.status === 'idle' || state.status === 'loading'}
    <StatePanel state="loading" title="Loading video" description="Preparing the video." />
  {:else if state.status === 'not-connected'}
    <StatePanel
      state="not-connected"
      title="Video is not connected"
      description={state.message}
      actionLabel="Retry"
      onAction={onRetry}
    />
  {:else if state.status === 'error'}
    {#if state.retryable}
      <StatePanel
        state="error"
        title="Could not load video"
        description={state.message}
        actionLabel="Retry"
        onAction={onRetry}
      />
    {:else}
      <StatePanel state="error" title="Could not load video" description={state.message} />
    {/if}
  {:else if state.status === 'empty'}
    <section class="empty-state">
      <h2>No video selected</h2>
      <p>Choose a video from the library to see its detail.</p>
      <a class="primary-link" href={libraryHref}>Back to library</a>
    </section>
  {:else}
    <VideoDetailView video={state.video} />
  {/if}
</div>

<style>
  .video-page {
    min-height: 100vh;
    padding: 22px 28px 32px;
    background: #3f6668;
    color: #ffffff;
  }

  .video-page-header,
  .sample-banner,
  .empty-state {
    width: min(1200px, 100%);
    margin: 0 auto;
  }

  .video-page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }

  .back-link,
  .primary-link {
    display: inline-flex;
    align-items: center;
    padding: 8px 14px;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .back-link:hover,
  .primary-link:hover {
    background: #dda596;
  }

  .page-label {
    color: #ffffff;
    font-size: 13px;
    font-weight: 700;
  }

  .sample-banner {
    margin-bottom: 16px;
    padding: 12px 16px;
    color: #1d2f30;
    font-size: 13px;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-4);
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .empty-state h2 {
    margin: 0;
    color: #1d2f30;
    font-size: 20px;
  }

  .empty-state p {
    margin: 0;
    color: #566666;
  }

  .empty-state .primary-link {
    margin-top: var(--space-2);
  }

  @media (max-width: 620px) {
    .video-page {
      padding: 16px;
    }
  }
</style>
