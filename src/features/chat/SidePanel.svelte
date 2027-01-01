<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import ChatPanel from './ChatPanel.svelte';
  import DetectView from './DetectView.svelte';
  import NewVideoPreviewHost from './NewVideoPreviewHost.svelte';
  import VideoPreviewHost from '../preview/VideoPreviewHost.svelte';
  import Icon from '../../shared/ui/Icon.svelte';
  import { openLibraryPage, openVideoEntry } from '../../shared/openVideoEntry';
  import { loadSavableVideo, subscribeActiveTab, type SavableVideo } from './savableVideo';
  import { chatBlocksFor, chatContexts } from './chatModel';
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
    selectChatView,
    updateAgentProgress,
    type ChatSessionState,
  } from './chatSession';
  import type { AgentCommand } from './chatModel';
  import {
    buildAgentCommand,
    buildChatContext,
    sendAgentCommand,
    sendChatMessage,
  } from './api/chat';
  import { loadPreferences, savePreferences } from '../settings/api/preferences';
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

  async function handleChatSend(
    message: string,
    handlers: { onChunk: (chunk: string) => void },
  ): Promise<void> {
    if (session.pending) return;
    // Context history excludes the message currently being sent.
    const history = session.messages;
    notice = '';
    session = beginAssistantReply(appendUserMessage(session, message));

    const result = await sendChatMessage(message, buildChatContext(liveVideo, history), {
      onChunk: (chunk) => {
        session = appendChunk(session, chunk);
        handlers.onChunk(chunk);
      },
    });

    if (result.ok) {
      session = finalizeReply(session, result.result);
      if (result.result.type === 'save-study') {
        notice = result.result.studyId ? `Study saved: ${result.result.studyId}` : 'Study saved.';
      }
    } else {
      session = failReply(session, result.message);
    }
  }

  async function handleAgentCommand(
    command: AgentCommand,
    commandDepth: SummaryDepth,
  ): Promise<void> {
    if (session.pending) return;
    const live = liveVideo;
    if (!live) {
      notice = 'Open a YouTube video to run agent commands.';
      return;
    }
    const history = session.messages;
    notice = '';
    session = beginAgentRun(session, { command, depth: commandDepth });

    const result = await sendAgentCommand(
      buildAgentCommand(command, live, commandDepth),
      buildChatContext(live, history),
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
      });
    } else {
      session = failAgentRun(session, result.message);
    }
  }

  function handleDepthChange(next: SummaryDepth): void {
    depth = next;
    // Persistence is best-effort: the local value stands for this session even
    // when the bridge is not connected, and chat never blocks on it.
    void savePreferences({ insightDepth: next }).then((saved) => {
      if (!saved.ok) {
        notice = saved.message;
      }
    });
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
    // The depth preference is nice-to-have: on error or not-connected the
    // local default ('standard') stands and chat is never blocked on it.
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
        video={liveVideo}
        {blocks}
        thread={chatView.thread}
        sending={chatView.sending}
        onSend={handleChatSend}
        onReview={handleReview}
        {context}
        {depth}
        onAgentCommand={handleAgentCommand}
        onDepthChange={handleDepthChange}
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
