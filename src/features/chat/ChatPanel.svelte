<script lang="ts">
  import {
    chatCatalogue,
    chatContexts,
    type AgentCommand,
    type ChatBlock,
    type ChatContext,
  } from './chatModel';
  import type { SavableVideo } from './savableVideo';
  import { SUMMARY_DEPTHS, type SummaryDepth } from '../settings/preferencesModel';
  import { openLibraryPage } from '../../shared/openVideoEntry';
  import AnswerBlock from './AnswerBlock.svelte';
  import TranscriptBlock from './TranscriptBlock.svelte';
  import Icon from '../../shared/ui/Icon.svelte';

  type AnswerChatBlock = Extract<ChatBlock, { type: 'answer' }>;
  type TranscriptChatBlock = Extract<ChatBlock, { type: 'transcript' }>;
  type ReviewChatBlock = Extract<ChatBlock, { type: 'review' }>;
  type ResultChatBlock = Extract<ChatBlock, { type: 'result' }>;

  // Minimal scroll-container shape: jsdom and some webviews lack Element.scrollTo.
  type ScrollContainer = {
    scrollHeight: number;
    scrollTo?: (options: { top: number }) => void;
  };

  let {
    blocks = chatCatalogue,
    context = chatContexts[0],
    // No sample chips by default: production (SidePanel) passes none.
    contextChips = [],
    video = null,
    onSaveVideo,
    onOpenSavedEntry,
    onUpdateVideo,
    onReview,
    updateVideoPending = false,
    panelHeight = 'min(760px, calc(100vh - 180px))',
    // Live thread owned by the parent session; when passed it replaces `blocks`.
    thread,
    sending = false,
    onSend,
    // Agent action bar: real only when the parent wires onAgentCommand.
    depth = 'standard',
    onAgentCommand,
    onDepthChange,
  }: {
    blocks?: readonly ChatBlock[];
    context?: ChatContext;
    contextChips?: Array<{ id: string; label: string }>;
    video?: SavableVideo | null;
    onSaveVideo?: (video: SavableVideo) => void;
    onOpenSavedEntry?: (video: SavableVideo) => void;
    onUpdateVideo?: (video: SavableVideo) => void;
    onReview?: (block: ReviewChatBlock) => void;
    updateVideoPending?: boolean;
    panelHeight?: string;
    thread?: readonly ChatBlock[];
    sending?: boolean;
    onSend?: (message: string, handlers: { onChunk: (chunk: string) => void }) => Promise<void>;
    depth?: SummaryDepth;
    onAgentCommand?: (command: AgentCommand, depth: SummaryDepth) => void;
    onDepthChange?: (depth: SummaryDepth) => void;
  } = $props();

  let draft = $state('');
  let notice = $state('');
  let threadElement = $state<ScrollContainer | null>(null);
  // Local depth override for standalone use without onDepthChange; the parent
  // owns the persisted value whenever it handles depth changes.
  let localDepth = $state<SummaryDepth | null>(null);

  const canSend = $derived(draft.trim().length > 0);
  const renderedBlocks = $derived(thread ?? blocks);
  const currentDepth = $derived<SummaryDepth>(localDepth ?? depth);
  const activeContext = $derived<ChatContext>(
    video
      ? {
          id: video.saved ? 'saved-video' : 'savable-video',
          title: video.title,
          meta: `${video.channelName} · ${formatDuration(video.durationSeconds)} · ${
            video.saved ? 'Already in your library' : 'Not saved yet'
          }`,
          label: video.saved ? 'Already saved' : 'Savable video',
        }
      : (context ?? chatContexts[0]!),
  );
  const visibleChips = $derived(activeContext.id === 'external-url' ? [] : contextChips);

  function preview(action: string): void {
    notice = `Prototype: ${action} is not wired yet.`;
  }

  function openSavedEntry(): void {
    if (!video) {
      preview('Open saved entry');
      return;
    }
    if (onOpenSavedEntry) {
      onOpenSavedEntry(video);
    } else {
      preview('Open saved entry');
    }
  }

  function handleUpdateVideo(): void {
    if (video && onUpdateVideo) {
      onUpdateVideo(video);
    } else {
      preview('Update video');
    }
  }

  function handleReviewAction(block: ReviewChatBlock, action: string): void {
    if (onReview) {
      onReview(block);
    } else {
      preview(action);
    }
  }

  function runAgentCommand(command: AgentCommand, label: string): void {
    if (onAgentCommand) {
      onAgentCommand(command, currentDepth);
      return;
    }
    preview(label);
  }

  function cycleDepth(): void {
    if (!onAgentCommand) {
      preview('Depth');
      return;
    }
    const next =
      SUMMARY_DEPTHS[(SUMMARY_DEPTHS.indexOf(currentDepth) + 1) % SUMMARY_DEPTHS.length]!;
    if (onDepthChange) {
      onDepthChange(next);
    } else {
      localDepth = next;
    }
  }

  function handleResultAction(block: ResultChatBlock, action: string): void {
    if (action === 'Copy') {
      void copyText(block.items.join('\n'), action);
      return;
    }
    // 'Save as study' stays a prototype notice until the study slice lands.
    preview(action);
  }

  async function copyText(text: string, action: string): Promise<void> {
    // The async clipboard API is missing in some webviews; stay honest there.
    const clipboard = navigator.clipboard;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      preview(action);
      return;
    }
    try {
      await clipboard.writeText(text);
      notice = 'Copied to clipboard.';
    } catch {
      preview(action);
    }
  }

  function handleAnswerAction(block: AnswerChatBlock, action: string): void {
    if (action === 'Copy') {
      void copyText(block.text, action);
      return;
    }
    preview(action);
  }

  function handleTranscriptAction(block: TranscriptChatBlock, action: string): void {
    if (action === 'Copy transcript') {
      const text = block.lines.map((line) => `${line.timestamp} ${line.text}`).join('\n');
      void copyText(text, action);
      return;
    }
    preview(action);
  }

  function formatDuration(totalSeconds: number): string {
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);
    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function handleComposerKeydown(event: Event & { key?: string; shiftKey?: boolean }): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  }

  function scrollThreadToBottom(): void {
    // Scrolling is best-effort; the guard covers environments without scrollTo.
    if (threadElement && typeof threadElement.scrollTo === 'function') {
      threadElement.scrollTo({ top: threadElement.scrollHeight });
    }
  }

  async function handleSend(): Promise<void> {
    if (!canSend || sending) return;
    const text = draft.trim();
    if (!onSend) {
      preview('Send');
      return;
    }
    draft = '';
    notice = '';
    // Chunk text reaches the thread through the parent's thread prop; onChunk
    // lets the parent signal progress back (here: keep the thread scrolled down).
    await onSend(text, { onChunk: scrollThreadToBottom });
  }
</script>

<main class="chat-panel" aria-label="Chat panel prototype" style:height={panelHeight}>
  <header class="panel-card context-header" data-variant={activeContext.id}>
    <div class="context-topline">
      <p class="eyebrow">Context</p>
      <button type="button" class="library-button" aria-label="Library" onclick={openLibraryPage}>
        <Icon name="library" size={16} />
      </button>
    </div>
    <div class="context-main">
      {#if video}
        <div class="context-thumb context-thumb-image">
          <img src={video.thumbnailUrl} alt="" />
        </div>
      {:else if activeContext.id === 'savable-video' || activeContext.id === 'saved-video'}
        <div class="context-thumb" aria-hidden="true">▶</div>
      {/if}
      <div class="grow">
        <h1>{activeContext.title}</h1>
        {#if activeContext.meta}
          <p class="meta">{activeContext.meta}</p>
        {/if}
      </div>
    </div>
    {#if activeContext.id === 'savable-video'}
      <div class="context-actions">
        <button
          type="button"
          class="primary-green"
          onclick={() => {
            if (video && onSaveVideo) {
              onSaveVideo(video);
            } else {
              preview('Save video');
            }
          }}
        >
          Save video
        </button>
      </div>
    {:else if activeContext.id === 'saved-video'}
      <div class="context-actions">
        <button type="button" onclick={openSavedEntry}> Open saved entry </button>
        <button type="button" onclick={handleUpdateVideo} disabled={updateVideoPending}>
          {updateVideoPending ? 'Loading…' : 'Update video'}
        </button>
      </div>
    {:else if activeContext.id === 'external-url'}
      <div class="context-actions">
        <button type="button" class="primary-red" onclick={() => preview('Open YouTube')}>
          Open YouTube
        </button>
      </div>
    {/if}
  </header>

  <section class="thread" role="log" aria-label="Conversation" bind:this={threadElement}>
    {#each renderedBlocks as block, index (index)}
      {#if block.type === 'user'}
        <article class="panel-card user-message">
          <p>{block.text}</p>
        </article>
      {:else if block.type === 'answer'}
        <AnswerBlock
          text={block.text}
          sources={block.sources ?? []}
          actions={block.actions ?? []}
          onOpenSource={(source) => preview(`Open ${source.title} in Library`)}
          onAddSource={(source) => preview(`Add ${source.title} to context`)}
          onAction={(action) => handleAnswerAction(block, action)}
        />
      {:else if block.type === 'transcript'}
        <TranscriptBlock
          title={block.title}
          meta={block.meta ?? ''}
          lines={block.lines}
          youtubeId={block.youtubeId ?? ''}
          actions={block.actions ?? []}
          onAction={(action) => handleTranscriptAction(block, action)}
        />
      {:else if block.type === 'progress'}
        <article class="panel-card">
          <h2>{block.title}</h2>
          <ul class="progress" aria-label={`${block.title} progress`}>
            {#each block.steps as step, index (index)}
              <li class={step.status === 'active' ? 'active' : ''}>
                <span class="status" aria-hidden="true">
                  {step.status === 'done' ? '✓' : step.status === 'active' ? '●' : '○'}
                </span>
                <span>{step.label}</span>
              </li>
            {/each}
          </ul>
          {#if block.action}
            <div class="row">
              <button type="button" onclick={() => preview(block.action ?? 'Stop')}>
                {block.action}
              </button>
            </div>
          {/if}
        </article>
      {:else if block.type === 'result'}
        <article class="panel-card">
          <h2>{block.title}</h2>
          <ul>
            {#each block.items as item (item)}
              <li>{item}</li>
            {/each}
          </ul>
          {#if block.actions && block.actions.length > 0}
            <div class="row">
              {#each block.actions as action (action)}
                <button type="button" onclick={() => handleResultAction(block, action)}>
                  {action}
                </button>
              {/each}
            </div>
          {/if}
        </article>
      {:else if block.type === 'saveForm'}
        <article class="panel-card">
          <h2>{block.title}</h2>
          <label for={`save-collection-${index}`}>Collection (required)</label>
          <select id={`save-collection-${index}`}>
            {#each block.collections as collection (collection)}
              <option value={collection}>{collection}</option>
            {/each}
          </select>

          <label for={`save-tags-${index}`}>Tags</label>
          <input id={`save-tags-${index}`} type="text" placeholder="Add a tag" />

          <label for={`save-notes-${index}`}>Notes</label>
          <textarea id={`save-notes-${index}`} rows="2"></textarea>

          <label for={`save-guidance-${index}`}>Guidance for AI (optional)</label>
          <input id={`save-guidance-${index}`} type="text" />

          {#if block.actions && block.actions.length > 0}
            <div class="row">
              <button
                type="button"
                class="primary"
                onclick={() => preview(block.actions?.[0] ?? 'Generate summary')}
              >
                {block.actions[0]}
              </button>
            </div>
          {/if}
        </article>
      {:else if block.type === 'review'}
        <article class="panel-card">
          <h2>{block.title}</h2>
          <p class="meta">{block.meta}</p>
          <p>{block.text}</p>
          {#if block.actions && block.actions.length > 0}
            <div class="row">
              {#each block.actions as action (action)}
                <button type="button" onclick={() => handleReviewAction(block, action)}>
                  {action}
                </button>
              {/each}
            </div>
          {/if}
        </article>
      {:else if block.type === 'state'}
        <article class="panel-card state-card">
          <h2>{block.title}</h2>
          <p>{block.text}</p>
          {#if block.actions && block.actions.length > 0}
            <div class="row">
              {#each block.actions as action (action)}
                <button type="button" onclick={() => preview(action)}>{action}</button>
              {/each}
            </div>
          {/if}
        </article>
      {/if}
    {/each}
    {#if sending}
      <article class="panel-card pending-card">
        <p class="pending-text" role="status">Waiting for the AI…</p>
      </article>
    {/if}
  </section>

  <div class="context-row drop" role="group" aria-label="Context for this chat">
    {#each visibleChips as chip (chip.id)}
      <button type="button" onclick={() => preview('Remove context')}>
        {chip.label} <span aria-hidden="true">×</span>
      </button>
    {/each}
    <span class="meta">Drag videos here or type @</span>
  </div>

  {#if activeContext.id !== 'external-url'}
    <nav class="row actionbar" aria-label="Actions">
      <button type="button" onclick={() => runAgentCommand('analyze', 'Analyze')}>Analyze</button>
      <button type="button" onclick={() => runAgentCommand('compare', 'Compare')}>Compare</button>
      <button type="button" onclick={() => runAgentCommand('gaps', 'Find gaps')}>Find gaps</button>
      <button type="button" onclick={cycleDepth}>Depth: {currentDepth}</button>
      <button type="button" onclick={() => preview('History')}>History</button>
    </nav>
  {/if}

  <div class="composer">
    <textarea
      bind:value={draft}
      rows="2"
      aria-label="Message"
      placeholder="Ask, type / for actions, or @ to add"
      onkeydown={handleComposerKeydown}></textarea>
    <button type="button" class="primary" onclick={() => void handleSend()} disabled={sending}>
      Send
    </button>
  </div>

  {#if notice}
    <p class="notice" role="status">{notice}</p>
  {/if}
</main>

<style>
  .chat-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: min(420px, 100%);
    min-width: 320px;
    padding: 16px;
    background: #d8ba7a;
    color: #1d2f30;
  }

  .panel-card {
    padding: 12px;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 8px;
    box-shadow: 4px 4px 0 #2a4748;
  }

  .context-header {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .context-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .context-topline .eyebrow {
    margin: 0;
  }

  .library-button {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    color: #1d2f30;
    background: transparent;
    border: 2px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
  }

  .context-main {
    display: flex;
    gap: 12px;
    align-items: center;
    min-width: 0;
  }

  .context-thumb {
    width: 72px;
    height: 72px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 28px;
    background: #dda596;
    border: 2px solid #1d2f30;
    border-radius: 8px;
  }

  .context-thumb-image {
    padding: 0;
    overflow: hidden;
  }

  .context-thumb-image img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .context-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;
  }

  .context-actions button {
    background: transparent;
    color: #1d2f30;
  }

  .context-actions button:hover {
    background: transparent;
  }

  .context-actions button.primary-green {
    background: #d9e7c5;
  }

  .context-actions button.primary-green:hover {
    background: #caddb0;
  }

  .context-actions button.primary-red {
    background: #c25b4e;
    color: #ffffff;
  }

  .context-actions button.primary-red:hover {
    background: #a9483d;
  }

  .grow {
    flex: 1;
    min-width: 0;
  }

  .eyebrow {
    margin: 0;
    font-size: 12px;
    font-weight: 700;
    opacity: 0.8;
  }

  h1 {
    margin: 0 0 2px;
    font-size: 18px;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  h2 {
    margin: 0 0 6px;
    font-size: 16px;
  }

  p {
    margin: 4px 0;
  }

  .meta {
    margin: 0;
    font-size: 12px;
    opacity: 0.8;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .thread {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 0 6px 6px 0;
  }

  .thread > * {
    flex: none;
  }

  .user-message {
    margin-left: 48px;
    background: #dda596;
  }

  button {
    padding: 4px 12px;
    font:
      700 13px 'Rubik',
      ui-sans-serif,
      system-ui,
      sans-serif;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  button:hover {
    background: #e9dcc0;
  }

  button.primary {
    background: #dda596;
  }

  button:focus-visible,
  input:focus-visible,
  select:focus-visible,
  textarea:focus-visible {
    outline: 3px solid #ffffff;
    outline-offset: 2px;
  }

  .progress {
    margin: 6px 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .progress li {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .progress li.active {
    font-weight: 700;
  }

  .status {
    width: 1em;
  }

  .drop {
    padding: 8px;
    border: 2px dashed #1d2f30;
    border-radius: 8px;
  }

  .context-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  label {
    display: block;
    margin-top: 8px;
    font-weight: 700;
  }

  input,
  select,
  textarea {
    width: 100%;
    padding: 8px;
    font: inherit;
    color: #1d2f30;
    background: #ffffff;
    border: 2px solid #1d2f30;
    border-radius: 8px;
  }

  textarea {
    resize: none;
  }

  .composer {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: flex-end;
  }

  .composer textarea {
    flex: 1;
    min-width: 0;
  }

  .notice {
    margin: 0;
    font-size: 12px;
  }

  .pending-card {
    background: #fffdf7;
  }

  .pending-text {
    margin: 0;
    font-size: 12px;
    opacity: 0.8;
  }

  .state-card {
    background: #fffdf7;
  }

  @media (max-width: 420px) {
    .chat-panel {
      width: 100%;
      min-width: 0;
    }

    .user-message {
      margin-left: 24px;
    }
  }
</style>
