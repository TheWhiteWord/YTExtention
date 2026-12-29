<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import ChatPanel from './ChatPanel.svelte';
  import NewVideoPreviewHost from './NewVideoPreviewHost.svelte';
  import { loadSavableVideo, subscribeActiveTab, type SavableVideo } from './savableVideo';
  import { chatContexts } from './chatModel';

  let video = $state<SavableVideo | null>(null);
  let previewMetadata = $state<SavableVideo | null>(null);
  let notice = $state('');

  let unsubscribe = () => {};

  async function refresh() {
    const result = await loadSavableVideo();
    video = result.ok ? result.video : null;
    if (!result.ok) {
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

  function handleSaved() {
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
      {video}
      onSaveVideo={openPreview}
      context={chatContexts.find((entry) => entry.id === 'external-url') ?? chatContexts[0]!}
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
