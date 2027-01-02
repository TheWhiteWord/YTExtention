<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import ChatPanel from './ChatPanel.svelte';
  import DetectView from './DetectView.svelte';
  import NewVideoPreviewHost from './NewVideoPreviewHost.svelte';
  import VideoPreviewHost from '../preview/VideoPreviewHost.svelte';
  import Icon from '../../shared/ui/Icon.svelte';
  import {
    openLibraryPage,
    openStudyDraft,
    openStudyPage,
    openVideoDraft,
    openVideoEntry,
  } from '../../shared/openVideoEntry';
  import {
    newStudyDraftKey,
    onStudyDraftsChanged,
    saveStudyDraft,
    updateStudyDraft,
    type StudyDraft,
  } from '../../shared/studyDraft';
  import { onVideoDraftsChanged, type VideoSaveOptions } from '../../shared/videoDraft';
  import { loadSavableVideo, subscribeActiveTab, type SavableVideo } from './savableVideo';
  import {
    isAgentCommand,
    type AgentCommand,
    type ChatBlock,
    type SaveStudyPayload,
  } from './chatModel';
  import {
    addContextItem,
    removeContextItem,
    selectDirection,
    DEFAULT_CHAT_DEPTH,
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
    markResultDismissed,
    markResultStudySaved,
    markResultStudyState,
    parseSlashCommand,
    selectChatView,
    setDraftKey,
    updateAgentProgress,
    type ChatMessage,
    type ChatSessionState,
  } from './chatSession';
  import {
    buildAgentCommand,
    buildChatContext,
    saveStudy,
    sendAgentCommand,
    sendChatMessage,
    type ChatContextItem,
    type ChatContextPayload,
    type SaveStudyRequest,
  } from './api/chat';
  import { loadPreferences } from '../settings/api/preferences';
  import type { Preferences, SummaryDepth } from '../settings/preferencesModel';
  import { loadVideoDetail } from '../video/api/video';
  import {
    createCollection,
    loadCollections,
    type CollectionOption,
  } from '../video/api/collections';
  import type { VideoDetail } from '../video/model';

  let video = $state<SavableVideo | null>(null);
  let view = $state<'save' | 'chat'>('save');
  let previewMetadata = $state<SavableVideo | null>(null);
  let previewOptions = $state<VideoSaveOptions | null>(null);
  let previewKey = $state<string | null>(null);
  let updatePreview = $state<VideoDetail | null>(null);
  let updateCollections = $state<CollectionOption[]>([]);
  let updatePending = $state(false);
  let savedIds = $state<string[]>([]);
  let notice = $state('');
  let session = $state<ChatSessionState>(createChatSession());
  // Generation block state, session-local: the depth default comes from
  // Settings (insightDepth) and can be overridden per chat session; the
  // direction is a single select that starts from the Settings default
  // (defaultDirection, none when unset). Nothing here writes back to
  // Settings — it stays the source of the defaults.
  let chatDepth = $state<SummaryDepth>(DEFAULT_CHAT_DEPTH);
  let chatDirection = $state<string | null>(null);
  let availableDirections = $state<string[]>([]);
  // Pre-save decision fields on the Save-tab autodetect card (design
  // 2027-01-02): session-local, initialized from Settings + collections.
  let saveCollections = $state<CollectionOption[]>([]);
  let saveOptions = $state<VideoSaveOptions>({
    collectionId: null,
    depth: DEFAULT_CHAT_DEPTH,
    direction: null,
    instructions: '',
  });
  // The loaded Settings row, kept so a dismissed draft can reset the pre-save
  // fields to the same defaults they started from.
  let defaultPreferences: Preferences | null = null;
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
  let unsubscribeDrafts = () => {};
  let unsubscribeVideoDrafts = () => {};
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

  function openPreview(savableVideo: SavableVideo, options: VideoSaveOptions) {
    previewMetadata = savableVideo;
    previewOptions = options;
    notice = '';
  }

  function closePreview() {
    previewMetadata = null;
    previewOptions = null;
  }

  function handleSaveVideo(savableVideo: SavableVideo, options: VideoSaveOptions) {
    openPreview(savableVideo, options);
  }

  function handlePreviewOpened(key: string) {
    previewKey = key;
  }

  function handleReopenPreview() {
    if (previewKey) openVideoDraft(previewKey);
  }

  // The pre-save defaults: the 'watch-later' collection when present (matched
  // by id or name), else the first collection; depth and direction from
  // Settings. Session-local — nothing writes back to Settings.
  function defaultCollectionId(collections: readonly CollectionOption[]): string | null {
    const watchLater = collections.find(
      (collection) =>
        collection.id === 'watch-later' || collection.name.trim().toLowerCase() === 'watch-later',
    );
    return (watchLater ?? collections[0])?.id ?? null;
  }

  function defaultSaveOptions(): VideoSaveOptions {
    return {
      collectionId: defaultCollectionId(saveCollections),
      depth: defaultPreferences?.insightDepth ?? DEFAULT_CHAT_DEPTH,
      direction: defaultPreferences?.defaultDirection ?? null,
      instructions: '',
    };
  }

  function handleSaveCollectionChange(id: string | null): void {
    saveOptions = { ...saveOptions, collectionId: id };
  }

  function handleSaveDepthChange(depth: SummaryDepth): void {
    saveOptions = { ...saveOptions, depth };
  }

  function handleSaveDirectionChange(direction: string | null): void {
    saveOptions = { ...saveOptions, direction };
  }

  function handleSaveInstructionsChange(instructions: string): void {
    saveOptions = { ...saveOptions, instructions };
  }

  async function handleCreateSaveCollection(name: string): Promise<string | null> {
    const result = await createCollection(name);
    if (!result.ok) return null;
    saveCollections = [
      result.collection,
      ...saveCollections.filter((collection) => collection.id !== result.collection.id),
    ];
    return result.collection.id;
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

  // The payload carries the curated context items only — thin refs by id —
  // plus the session-local direction when one is active.
  function contextPayloadItems(): ChatContextItem[] {
    return contextItems.map((item) => ({ id: item.id, type: item.type, title: item.title }));
  }

  function chatContext(history: readonly ChatMessage[]): ChatContextPayload {
    return buildChatContext({
      items: contextPayloadItems(),
      messages: history,
      direction: chatDirection,
    });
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
        depth: chatDepth,
      });
      const result = await sendAgentCommand(
        message,
        chatContext(history),
        {
          onProgress: (event) => {
            session = updateAgentProgress(session, event);
          },
        },
        // No instructions directive on the slash path; the session-local
        // direction rides along for the backend to consume later.
        undefined,
        chatDirection,
      );
      if (result.ok) {
        session = finalizeAgentRun(session, {
          title: result.result.title,
          items: result.result.items,
          content: result.result.content,
          sources: result.result.sources,
          // The pipeline's own tags/category ride along for 'Save as study'.
          tags: result.result.tags,
          category: result.result.category,
          // Study-card metadata (design §4): the meta line label, the depth,
          // and the raw '/' message the draft's Regenerate reuses verbatim.
          mode: isAgentCommand(slashCommand) ? slashCommand : undefined,
          depth: chatDepth,
          command: message,
        });
      } else {
        session = failAgentRun(session, result.message);
      }
      return;
    }

    session = beginAssistantReply(appendUserMessage(session, message));

    const result = await sendChatMessage(message, chatContext(history), {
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

  function handleQuickAction(action: QuickAction): void {
    void runAgentAction(action);
  }

  // Session-local Generation block handlers: no persistence — Settings stays
  // the source of the defaults for the next panel session.
  function handleDepthChange(next: SummaryDepth): void {
    chatDepth = next;
  }

  function handleDirectionChange(next: string | null): void {
    chatDirection = selectDirection(chatDirection, next);
  }

  async function runAgentAction(command: AgentCommand): Promise<void> {
    if (session.pending) return;
    if (!contextItems.some((item) => item.type === 'video')) {
      notice = 'Add a video to the context box to run agent commands.';
      return;
    }
    const history = session.messages;
    notice = '';
    session = beginAgentRun(session, { command, depth: chatDepth });

    const commandString = buildAgentCommand(command, contextPayloadItems(), chatDepth);
    const result = await sendAgentCommand(
      commandString,
      chatContext(history),
      {
        onProgress: (event) => {
          session = updateAgentProgress(session, event);
        },
      },
      undefined,
      chatDirection,
    );

    if (result.ok) {
      session = finalizeAgentRun(session, {
        title: result.result.title,
        items: result.result.items,
        content: result.result.content,
        sources: result.result.sources,
        // The pipeline's own tags/category ride along for 'Save as study'.
        tags: result.result.tags,
        category: result.result.category,
        // Study-card metadata (design §4); the built command string is what
        // the draft's Regenerate reuses verbatim.
        mode: command,
        depth: chatDepth,
        command: commandString,
      });
    } else {
      session = failAgentRun(session, result.message);
    }
  }

  // The card handlers receive the block object from the thread; the session
  // actions are index-based, so resolve the block's current index by identity.
  type ResultChatBlock = Extract<ChatBlock, { type: 'result' }>;

  function resultBlockIndex(block: ChatBlock): number {
    return session.blocks.findIndex((candidate) => candidate === block);
  }

  // 'Save as study' is the END of the agent pipeline (design §4): it persists
  // the result block's generated content with the block's own source ids.
  function handleSaveStudy(payload: SaveStudyPayload, block?: ChatBlock): void {
    if (payload.content.trim().length === 0) {
      notice = 'Nothing to save yet — run an analysis first';
      return;
    }
    // Entry uuids (pipeline `sources`) win over raw youtubeIds; the background
    // maps either to its entries. An empty list is allowed (manual studies).
    const sourceVideoIds = payload.sources
      .map((source) => source.entryId ?? source.youtubeId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    void runSaveStudy(
      {
        title: payload.title,
        content: payload.content,
        sourceVideoIds,
        // The agent result's own tags/category (undefined on answer blocks);
        // saveStudy keeps them out of the bridge payload when absent.
        tags: payload.tags,
        category: payload.category,
      },
      block,
    );
  }

  async function runSaveStudy(request: SaveStudyRequest, block?: ChatBlock): Promise<void> {
    notice = '';
    const result = await saveStudy(request);
    if (!result.ok) {
      notice = result.message;
      return;
    }
    notice = result.studyId ? `Study saved: ${result.studyId}` : result.message;
    // The card mirrors the saved state (design §4) and the shared draft
    // follows, so the study preview page shows the same state. Without a
    // studyId there is nothing to link yet: stay honest, leave the card open.
    // In chat we do NOT auto-navigate; the card offers an Open link instead.
    if (!result.studyId || block?.type !== 'result') return;
    const index = resultBlockIndex(block);
    if (index < 0) return;
    session = markResultStudySaved(session, index, result.studyId);
    if (block.draftKey) {
      await updateStudyDraft(block.draftKey, { state: 'saved', studyId: result.studyId });
    }
  }

  // The draft's mode falls back to the command's slash name when the block
  // carries none (older results); 'analyze' only when neither is knowable.
  function draftMode(block: ResultChatBlock): AgentCommand {
    if (block.mode) return block.mode;
    const parsed = block.command ? parseSlashCommand(block.command) : null;
    return parsed && isAgentCommand(parsed) ? parsed : 'analyze';
  }

  // 'Open preview' writes the shared study draft (src/shared/studyDraft.ts)
  // and opens the study preview page; the page itself is a later phase. A
  // block that already owns a draft key reopens that draft untouched, so a
  // saved/dismissed state is never reset by reopening.
  async function handleOpenStudyDraft(block: ResultChatBlock): Promise<void> {
    const index = resultBlockIndex(block);
    if (index < 0) return;
    notice = '';
    let key = block.draftKey;
    if (!key) {
      key = newStudyDraftKey();
      const draft: StudyDraft = {
        key,
        title: block.title || 'Study',
        content: block.content ?? block.items.join('\n'),
        sourceIds: (block.sources ?? [])
          .map((source) => source.entryId ?? source.youtubeId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
        // The pipeline's tags/category ride into the draft so the preview
        // page's save keeps them; undefined when the block carries none.
        tags: block.tags,
        category: block.category,
        mode: draftMode(block),
        depth: block.depth ?? chatDepth,
        command: block.command ?? '',
        state: 'open',
        // saveStudyDraft restamps updatedAt on every write; the type requires
        // the field on the literal.
        updatedAt: Date.now(),
      };
      await saveStudyDraft(draft);
      session = setDraftKey(session, index, key);
    }
    openStudyDraft(key);
  }

  async function handleDismissStudy(block: ResultChatBlock): Promise<void> {
    const index = resultBlockIndex(block);
    if (index < 0) return;
    session = markResultDismissed(session, index);
    if (block.draftKey) {
      await updateStudyDraft(block.draftKey, { state: 'dismissed' });
    }
    notice = 'Study dismissed.';
  }

  function handleOpenSavedStudy(studyId: string): void {
    openStudyPage(studyId);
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
    // The study preview page shares draft state through chrome.storage.session
    // (src/shared/studyDraft.ts); mirror draft changes — saved, dismissed, or
    // regenerated content — onto the matching result card. A draft with no
    // matching block (or a cleared draft) is ignored.
    unsubscribeDrafts = onStudyDraftsChanged((draft, key) => {
      if (!draft) return;
      session = markResultStudyState(session, key, {
        studyState: draft.state,
        studyId: draft.studyId,
        title: draft.title,
        content: draft.content,
      });
    });
    // The new-video preview window shares draft state through
    // chrome.storage.session (src/shared/videoDraft.ts); mirror the draft this
    // panel opened — saved marks the video saved, dismissed returns the card
    // to savable with the pre-save fields reset to their defaults.
    unsubscribeVideoDrafts = onVideoDraftsChanged((draft, key) => {
      if (!draft || key !== previewKey) return;
      if (draft.state === 'saved') {
        savedIds = [...savedIds, draft.metadata.youtubeId];
        previewKey = null;
        closePreview();
        void refresh();
      } else if (draft.state === 'dismissed') {
        previewKey = null;
        closePreview();
        saveOptions = defaultSaveOptions();
      }
    });
    // The Generation block and the pre-save field defaults come from Settings
    // and the collection list; the local overrides stay session-local (no
    // write-back). On error or not-connected the local defaults stand.
    void Promise.all([loadPreferences(), loadCollections()]).then(
      ([loadedPreferences, loadedCollections]) => {
        defaultPreferences = loadedPreferences.ok ? loadedPreferences.preferences : null;
        if (defaultPreferences) {
          chatDepth = defaultPreferences.insightDepth;
          // The chat's available list is the active set when Settings has
          // one, else every configured direction; the initial direction is
          // the Settings default (none when unset).
          availableDirections =
            defaultPreferences.activeDirections.length > 0
              ? defaultPreferences.activeDirections
              : defaultPreferences.directions;
          chatDirection = defaultPreferences.defaultDirection ?? null;
        }
        saveCollections = loadedCollections.ok ? loadedCollections.collections : [];
        saveOptions = defaultSaveOptions();
      },
    );
  });

  onDestroy(() => {
    unsubscribe();
    unsubscribeDrafts();
    unsubscribeVideoDrafts();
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
      onSaveVideo={handleSaveVideo}
      onOpenSavedEntry={openSavedEntry}
      onUpdateVideo={openUpdatePreview}
      updateVideoPending={updatePending}
      collections={saveCollections}
      collectionId={saveOptions.collectionId}
      depth={saveOptions.depth}
      {availableDirections}
      direction={saveOptions.direction}
      instructions={saveOptions.instructions}
      onCollectionChange={handleSaveCollectionChange}
      onCreateCollection={handleCreateSaveCollection}
      onDepthChange={handleSaveDepthChange}
      onDirectionChange={handleSaveDirectionChange}
      onInstructionsChange={handleSaveInstructionsChange}
      onReopenPreview={previewKey ? handleReopenPreview : undefined}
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
        onSaveStudy={handleSaveStudy}
        onOpenStudyDraft={handleOpenStudyDraft}
        onDismissStudy={handleDismissStudy}
        onOpenSavedStudy={handleOpenSavedStudy}
        depth={chatDepth}
        {availableDirections}
        direction={chatDirection}
        onDepthChange={handleDepthChange}
        onDirectionChange={handleDirectionChange}
      />
    </div>
  {/if}

  {#if previewMetadata && previewOptions}
    <NewVideoPreviewHost
      metadata={previewMetadata}
      options={previewOptions}
      onOpened={handlePreviewOpened}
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
