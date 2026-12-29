<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import ChatPanel from './ChatPanel.svelte';
  import NewVideoPreviewHost from './NewVideoPreviewHost.svelte';
  import { openVideoEntry } from '../../shared/openVideoEntry';
  import { loadSavableVideo, subscribeActiveTab, type SavableVideo } from './savableVideo';
  import { chatBlocksFor, chatContexts } from './chatModel';
  import type { VideoDetail } from '../video/model';

  let video = $state<SavableVideo | null>(null);
  let previewMetadata = $state<SavableVideo | null>(null);
  let savedIds = $state<string[]>([]);
  let notice = $state('');

  function openSavedEntry(saved: SavableVideo): void {
    openVideoEntry(saved.videoEntryId ?? saved.youtubeId);
  }

  const liveVideo = $derived<SavableVideo | null>(
    video
      ? {
          ...video,
          saved: video.saved || savedIds.includes(video.youtubeId),
        }
      : null,
  );

  const context = chatContexts.find((entry) => entry.id === 'external-url') ?? chatContexts[0]!;
  const blocks = $derived(video ? [] : chatBlocksFor(context));

  let unsubscribe = () => {};
  let refreshRequest = 0;

  async function refresh() {
    const request = ++refreshRequest;
    const result = await loadSavableVideo();
    if (request !== refreshRequest) return;

    if (result.ok) {
      video = result.video;
      notice = '';
    } else {
      video = null;
      notice = result.message;
    }
  }

  function openPreview(savableVideo: SavableVideo) {
    previewMetadata = savableVideo;
    notice = '';
  }

  function closePreview() {
    previewMetadata = null;
  }

  function handleSaved(saved: VideoDetail) {
    savedIds = [...savedIds, saved.youtubeId];
    closePreview();
    void refresh();
  }

  onMount(() => {
    void refresh();
    unsubscribe = subscribeActiveTab(refresh);
  });

  onDestroy(() => {
    unsubscribe();
  });
</script>

<main class="side-panel">
  <header class="side-panel-header">
    <p class="eyebrow">YouTube Knowledge Shelf</p>
    <h1>Chat</h1>
  </header>

  {#if notice}
    <p class="notice" role="status">{notice}</p>
  {/if}

  <div class="chat-host">
    <ChatPanel
      video={liveVideo}
      {blocks}
      onSaveVideo={openPreview}
      onOpenSavedEntry={openSavedEntry}
      {context}
    />
  </div>

  {#if previewMetadata}
    <NewVideoPreviewHost
      metadata={previewMetadata}
      onSaved={handleSaved}
      onDiscard={closePreview}
    />
  {/if}
</main>

<style>
  .side-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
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

  .notice {
    margin: 0;
    padding: 8px 10px;
    border: 1px solid var(--warning-border, #f2c14e);
    border-radius: var(--radius-sm, 8px);
    background: var(--warning-bg, #fff8e1);
    color: var(--warning-text, #7a5b00);
    font-size: var(--font-size-xs);
    line-height: 1.35;
  }

  .chat-host {
    min-height: 0;
  }

  @media (max-width: 420px) {
    .side-panel {
      width: 100%;
    }
  }
</style>
