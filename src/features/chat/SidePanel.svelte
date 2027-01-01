<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import ChatPanel from './ChatPanel.svelte';
  import DetectView from './DetectView.svelte';
  import NewVideoPreviewHost from './NewVideoPreviewHost.svelte';
  import VideoPreviewHost from '../preview/VideoPreviewHost.svelte';
  import Icon from '../../shared/ui/Icon.svelte';
  import { openLibraryPage, openVideoEntry } from '../../shared/openVideoEntry';
  import { loadSavableVideo, subscribeActiveTab, type SavableVideo } from './savableVideo';
  import type { AgentCommand, ChatSource } from './chatModel';
  import {
    addContextItem,
    removeContextItem,
    type ContextItem,
    type QuickAction,
  } from './contextSession';
  import {
    appendChunk,
    appendUserMessage,
    beginAgentRun,
    beginAssistantReply,
    createChatSession,
    failAgentRun,
    failReply,
    finalizeAgentRun,
    finalizeReply,
    parseSlashCommand,
    selectChatView,
    updateAgentProgress,
    type ChatSessionState,
  } from './chatSession';
  import {
    buildAgentCommand,
    buildChatContext,
    saveStudy,
    sendAgentCommand,
    sendChatMessage,
    type ChatContextItem,
  } from './api/chat';
  import { loadPreferences } from '../settings/api/preferences';
  import type { SummaryDepth } from '../settings/preferencesModel';
  import { loadVideoDetail } from '../video/api/video';
  import { loadCollections, type CollectionOption } from '../video/api/collections';
  import type { VideoDetail } from '../video/model';

  let video = $state<SavableVideo | null>(null);
  let view = $state<'save' | 'chat'>('save');
  let previewMetadata = $state<SavableVideo | null>(null);
  let updatePreview = $state<VideoDetail | null>(null);
  let updateCollections = $state<CollectionOption[]>([]);
  let updatePending = $state(false);
  let savedIds = $state<string[]>([]);
  let notice = $state('');
  let session = $state<ChatSessionState>(createChatSession());
  let depth = $state<SummaryDepth>('standard');
  // Chat context is explicit and curated here (D&D box + @ mentions) so it
  // survives thread updates; the detected page video is never auto-added.
  let contextItems = $state<ContextItem[]>([]);

  const chatView = $derived(selectChatView(session));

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

  async function openUpdatePreview(target: SavableVideo): Promise<void> {
    if (updatePending) return;
    updatePending = true;
    notice = '';
    const detail = await loadVideoDetail(target.videoEntryId ?? target.youtubeId);
    if (!detail.ok) {
      // Show the honest load failure (including not-connected) instead of opening.
      updatePending = false;
      notice = detail.message;
      return;
    }
    const collectionsResult = await loadCollections();
    updatePending = false;
    // The host reloads collections itself; an empty list here is not fatal.
    updateCollections = collectionsResult.ok ? collectionsResult.collections : [];
    updatePreview = detail.video;
  }

  function closeUpdatePreview() {
    updatePreview = null;
  }

  function handleReview() {
    // Review actions open the same saved-full preview as Update video.
    if (liveVideo) void openUpdatePreview(liveVideo);
  }

  function handleAddContext(item: ContextItem): void {
    contextItems = addContextItem(contextItems, item);
  }

  function handleRemoveContext(item: ContextItem): void {
    contextItems = removeContextItem(contextItems, item);
  }

  // The payload carries the curated context items only — thin refs by id.
  function contextPayloadItems(): ChatContextItem[] {
    return contextItems.map((item) => ({ id: item.id, type: item.type, title: item.title }));
  }

  async function handleChatSend(
    message: string,
    handlers: { onChunk: (chunk: string) => void },
  ): Promise<void> {
    if (session.pending) return;
    // Context history excludes the message currently being sent.
    const history = session.messages;
    notice = '';

    const slashCommand = parseSlashCommand(message);
    if (slashCommand) {
      // Hidden power shortcut: '/…' routes to the agent endpoint as-is.
      session = beginAgentRun(appendUserMessage(session, message), {
        command: slashCommand,
        depth,
      });
      const result = await sendAgentCommand(
        message,
        buildChatContext({ items: contextPayloadItems(), messages: history }),
        {
          onProgress: (event) => {
            session = updateAgentProgress(session, event);
          },
        },
      );
      if (result.ok) {
        session = finalizeAgentRun(session, {
          title: result.result.title,
          items: result.result.items,
          sources: result.result.sources,
        });
      } else {
        session = failAgentRun(session, result.message);
      }
      return;
    }

    session = beginAssistantReply(appendUserMessage(session, message));

    const result = await sendChatMessage(
      message,
      buildChatContext({ items: contextPayloadItems(), messages: history }),
      {
        onChunk: (chunk) => {
          session = appendChunk(session, chunk);
          handlers.onChunk(chunk);
        },
      },
    );

    if (result.ok) {
      session = finalizeReply(session, result.result);
      if (result.result.type === 'save-study') {
        notice = result.result.studyId ? `Study saved: ${result.result.studyId}` : 'Study saved.';
      }
    } else {
      session = failReply(session, result.message);
    }
  }

  function handleQuickAction(action: QuickAction): void {
    if (action === 'save-study') {
      runContextSaveStudy();
      return;
    }
    void runAgentAction(action);
  }

  async function runAgentAction(command: AgentCommand): Promise<void> {
    if (session.pending) return;
    if (!contextItems.some((item) => item.type === 'video')) {
      notice = 'Add a video to the context box to run agent commands.';
      return;
    }
    const history = session.messages;
    notice = '';
    session = beginAgentRun(session, { command, depth });

    const result = await sendAgentCommand(
      buildAgentCommand(command, contextPayloadItems(), depth),
      buildChatContext({ items: contextPayloadItems(), messages: history }),
      {
        onProgress: (event) => {
          session = updateAgentProgress(session, event);
        },
      },
    );

    if (result.ok) {
      session = finalizeAgentRun(session, {
        title: result.result.title,
        items: result.result.items,
        sources: result.result.sources,
      });
    } else {
      session = failAgentRun(session, result.message);
    }
  }

  function runContextSaveStudy(): void {
    const videos = contextItems.filter((item) => item.type === 'video');
    const first = videos[0];
    if (!first) {
      notice = 'Add a video to the context box to save a study.';
      return;
    }
    void runSaveStudy({
      title: `Study from ${first.title}`,
      sourceVideoIds: videos.map((item) => item.id),
    });
  }

  // Result/answer block 'Save as study' saves the block's own source ids.
  function handleSaveStudySources(sources: readonly ChatSource[]): void {
    const sourceVideoIds = sources
      .map((source) => source.youtubeId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    if (sourceVideoIds.length === 0) {
      notice = 'This result has no source videos to save as a study.';
      return;
    }
    void runSaveStudy({
      title: `Study from ${sources[0]?.title ?? 'chat result'}`,
      sourceVideoIds,
    });
  }

  async function runSaveStudy(request: { title: string; sourceVideoIds: string[] }): Promise<void> {
    notice = '';
    const result = await saveStudy(request);
    if (result.ok) {
      notice = result.studyId ? `Study saved: ${result.studyId}` : result.message;
    } else {
      notice = result.message;
    }
  }

  function handleSaved(saved: VideoDetail) {
    savedIds = [...savedIds, saved.youtubeId];
    closePreview();
    closeUpdatePreview();
    void refresh();
  }

  onMount(() => {
    void refresh();
    unsubscribe = subscribeActiveTab(refresh);
    // Depth lives in Settings only; the persisted value applies to the next
    // request. On error or not-connected the local default ('standard') stands.
    void loadPreferences().then((loaded) => {
      if (loaded.ok) {
        depth = loaded.preferences.insightDepth;
      }
    });
  });

  onDestroy(() => {
    unsubscribe();
  });
</script>

<main class="side-panel">
  <header class="side-panel-header">
    <p class="eyebrow">YouTube Knowledge Shelf</p>
    <div class="shell-bar">
      <div class="view-tabs" role="group" aria-label="Side panel views">
        <button
          type="button"
          class="view-tab"
          aria-pressed={view === 'save'}
          onclick={() => (view = 'save')}
        >
          Save
        </button>
        <button
          type="button"
          class="view-tab"
          aria-pressed={view === 'chat'}
          onclick={() => (view = 'chat')}
        >
          Chat
        </button>
      </div>
      <button type="button" class="library-button" aria-label="Library" onclick={openLibraryPage}>
        <Icon name="library" size={16} />
      </button>
    </div>
  </header>

  {#if view === 'save'}
    <DetectView
      video={liveVideo}
      {notice}
      onSaveVideo={openPreview}
      onOpenSavedEntry={openSavedEntry}
      onUpdateVideo={openUpdatePreview}
      updateVideoPending={updatePending}
    />
  {:else}
    <!-- The Save tab renders the notice inside DetectView; show it here only on
         the Chat tab so exactly one status line is live at a time. -->
    {#if notice}
      <p class="notice" role="status">{notice}</p>
    {/if}

    <div class="chat-host">
      <ChatPanel
        thread={chatView.thread}
        sending={chatView.sending}
        onSend={handleChatSend}
        onReview={handleReview}
        {contextItems}
        onAddContext={handleAddContext}
        onRemoveContext={handleRemoveContext}
        onQuickAction={handleQuickAction}
        onSaveStudy={handleSaveStudySources}
      />
    </div>
  {/if}

  {#if previewMetadata}
    <NewVideoPreviewHost
      metadata={previewMetadata}
      onSaved={handleSaved}
      onDiscard={closePreview}
    />
  {/if}

  {#if updatePreview}
    <VideoPreviewHost
      video={updatePreview}
      mode="saved-full"
      collections={updateCollections}
      onSaved={handleSaved}
      onDiscard={closeUpdatePreview}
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

  .shell-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .view-tabs {
    display: flex;
    gap: var(--space-2);
  }

  .view-tab {
    padding: 4px 14px;
    font: inherit;
    font-weight: var(--font-weight-bold);
    color: var(--color-text);
    background: transparent;
    border: 2px solid var(--color-border);
    border-radius: 999px;
    cursor: pointer;
  }

  .view-tab[aria-pressed='true'] {
    background: var(--color-accent);
    color: var(--color-accent-contrast);
  }

  .library-button {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    color: var(--color-text);
    background: transparent;
    border: 2px solid var(--color-border);
    border-radius: 50%;
    cursor: pointer;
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
