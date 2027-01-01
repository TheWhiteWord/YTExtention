<script lang="ts">
  import {
    chatCatalogue,
    type ChatBlock,
    type ChatSource,
    type SaveStudyPayload,
  } from './chatModel';
  import {
    filterContextItems,
    parseMention,
    quickActionLabels,
    quickActionsFor,
    contextItemFromSource,
    type ContextItem,
    type QuickAction,
  } from './contextSession';
  import { loadLibraryVideos } from '../library/api/library';
  import { loadStudies } from '../studies/api/studies';
  import AnswerBlock from './AnswerBlock.svelte';
  import ContextBox from './ContextBox.svelte';
  import TranscriptBlock from './TranscriptBlock.svelte';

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
    panelHeight = 'min(760px, calc(100vh - 180px))',
    // Live thread owned by the parent session; when passed it replaces `blocks`.
    thread,
    sending = false,
    onSend,
    onReview,
    // Context lives in the parent (SidePanel) so it survives thread updates.
    contextItems = [],
    onAddContext,
    onRemoveContext,
    onQuickAction,
    onSaveStudy,
  }: {
    blocks?: readonly ChatBlock[];
    panelHeight?: string;
    thread?: readonly ChatBlock[];
    sending?: boolean;
    onSend?: (message: string, handlers: { onChunk: (chunk: string) => void }) => Promise<void>;
    onReview?: (block: ReviewChatBlock) => void;
    contextItems?: readonly ContextItem[];
    onAddContext?: (item: ContextItem) => void;
    onRemoveContext?: (item: ContextItem) => void;
    onQuickAction?: (action: QuickAction) => void;
    onSaveStudy?: (payload: SaveStudyPayload) => void;
  } = $props();

  let draft = $state('');
  let notice = $state('');
  let threadElement = $state<ScrollContainer | null>(null);

  // '@' mention state: the catalog loads lazily on the first mention and is
  // cached here for the panel's lifetime.
  let catalog = $state<ContextItem[] | null>(null);
  let catalogLoading = $state(false);
  let activeMentionIndex = $state(0);
  // Escape closes the dropdown for the current draft only; typing reopens it.
  let mentionDismissedFor = $state<string | null>(null);

  const canSend = $derived(draft.trim().length > 0);
  const renderedBlocks = $derived(thread ?? blocks);
  const quickActions = $derived(quickActionsFor(contextItems));
  const mention = $derived(parseMention(draft));
  const mentionOpen = $derived(mention !== null && mentionDismissedFor !== draft);
  const mentionResults = $derived(
    mentionOpen && mention ? filterContextItems(catalog ?? [], mention.query) : [],
  );

  function preview(action: string): void {
    notice = `Prototype: ${action} is not wired yet.`;
  }

  function handleReviewAction(block: ReviewChatBlock, action: string): void {
    if (onReview) {
      onReview(block);
    } else {
      preview(action);
    }
  }

  function handleContextAdd(item: ContextItem): void {
    if (onAddContext) {
      onAddContext(item);
    } else {
      preview(`Add ${item.title} to context`);
    }
  }

  function handleContextRemove(item: ContextItem): void {
    if (onRemoveContext) {
      onRemoveContext(item);
    } else {
      preview(`Remove ${item.title} from context`);
    }
  }

  function handleAddSource(source: ChatSource): void {
    const item = contextItemFromSource(source);
    if (item && onAddContext) {
      onAddContext(item);
      return;
    }
    preview(`Add ${source.title} to context`);
  }

  function runQuickAction(action: QuickAction): void {
    if (onQuickAction) {
      onQuickAction(action);
      return;
    }
    preview(quickActionLabels[action]);
  }

  // 'Save as study' is the END of the agent pipeline (design §4): it sends the
  // block's generated content and own sources. Without a handler it stays a
  // prototype notice, and without sources it says so honestly.
  function saveStudyAction(payload: SaveStudyPayload, action: string): void {
    if (!onSaveStudy) {
      preview(action);
      return;
    }
    if (payload.sources.length === 0) {
      notice = 'This result has no sources to save as a study.';
      return;
    }
    onSaveStudy(payload);
  }

  function handleResultAction(block: ResultChatBlock, action: string): void {
    if (action === 'Copy') {
      void copyText(block.items.join('\n'), action);
      return;
    }
    if (action === 'Save as study') {
      saveStudyAction(
        { title: block.title, content: block.content ?? '', sources: block.sources ?? [] },
        action,
      );
      return;
    }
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
    if (action === 'Save as study') {
      saveStudyAction(
        {
          // Answer blocks carry no title of their own; keep the legacy naming.
          title: `Study from ${block.sources?.[0]?.title ?? 'chat result'}`,
          content: block.text,
          sources: block.sources ?? [],
        },
        action,
      );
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

  async function loadMentionCatalog(): Promise<void> {
    catalogLoading = true;
    // One library.list + studies.list on the first '@', then cached locally.
    const [library, studies] = await Promise.all([loadLibraryVideos(), loadStudies()]);
    const items: ContextItem[] = [];
    if (library.ok) {
      for (const video of library.response.items) {
        items.push({
          type: 'video',
          id: video.id,
          title: video.title,
          ...(video.thumbnailUrl ? { thumbnail: video.thumbnailUrl } : {}),
        });
      }
    }
    if (studies.ok) {
      for (const study of studies.response.items) {
        items.push({ type: 'study', id: study.id, title: study.title });
      }
    }
    catalog = items;
    catalogLoading = false;
  }

  function handleComposerInput(event: Event): void {
    activeMentionIndex = 0;
    mentionDismissedFor = null;
    // Structural cast: the svelte eslint globals omit HTMLTextAreaElement.
    const target = event.target as { value?: unknown } | null;
    const value = typeof target?.value === 'string' ? target.value : '';
    if (parseMention(value) && catalog === null && !catalogLoading) {
      void loadMentionCatalog();
    }
  }

  function selectMention(item: ContextItem): void {
    const active = mention;
    if (active) {
      // The '@query' token leaves the draft; the item lands in the context box.
      draft = (draft.slice(0, active.start) + draft.slice(active.end))
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
    }
    mentionDismissedFor = null;
    activeMentionIndex = 0;
    handleContextAdd(item);
  }

  function handleComposerKeydown(event: Event & { key?: string; shiftKey?: boolean }): void {
    if (mentionOpen && mention) {
      if (event.key === 'Escape') {
        event.preventDefault();
        mentionDismissedFor = draft;
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (mentionResults.length > 0) {
          event.preventDefault();
          const delta = event.key === 'ArrowDown' ? 1 : -1;
          activeMentionIndex =
            (activeMentionIndex + delta + mentionResults.length) % mentionResults.length;
        }
        return;
      }
      if (event.key === 'Enter' && !event.shiftKey && mentionResults.length > 0) {
        event.preventDefault();
        selectMention(mentionResults[activeMentionIndex] ?? mentionResults[0]!);
        return;
      }
    }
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
          onAddSource={handleAddSource}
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
          <!-- Index keys: backend lists can repeat strings, and duplicate string
               keys crash Svelte's keyed each (each_key_duplicate). -->
          <ul>
            {#each block.items as item, index (index)}
              <li>{item}</li>
            {/each}
          </ul>
          {#if block.actions && block.actions.length > 0}
            <div class="row">
              {#each block.actions as action, index (index)}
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
            {#each block.collections as collection, index (index)}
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
              {#each block.actions as action, index (index)}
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
              {#each block.actions as action, index (index)}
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

  <ContextBox
    items={contextItems}
    onAddItem={handleContextAdd}
    onRemoveItem={handleContextRemove}
  />

  {#if quickActions.length > 0}
    <nav class="row quick-actions" aria-label="Context actions">
      {#each quickActions as action, index (index)}
        <button type="button" onclick={() => runQuickAction(action)}>
          {quickActionLabels[action]}
        </button>
      {/each}
    </nav>
  {/if}

  <div class="composer">
    <div class="composer-input">
      <textarea
        bind:value={draft}
        rows="2"
        aria-label="Message"
        aria-controls="mention-listbox"
        aria-autocomplete="list"
        aria-activedescendant={mentionOpen && mentionResults.length > 0
          ? `mention-option-${activeMentionIndex}`
          : undefined}
        placeholder="Ask, type / for actions, or @ to add"
        oninput={handleComposerInput}
        onkeydown={handleComposerKeydown}></textarea>
      {#if mentionOpen}
        <div class="mention-popup">
          {#if catalog === null}
            <p class="meta" role="status">Loading your library…</p>
          {:else if mentionResults.length === 0}
            <p class="meta">No videos or studies match “{mention?.query}”.</p>
          {:else}
            <ul id="mention-listbox" role="listbox" aria-label="Add to context">
              {#each mentionResults as item, index (`${item.type}:${item.id}`)}
                <li
                  id={`mention-option-${index}`}
                  role="option"
                  aria-selected={index === activeMentionIndex}
                >
                  <button
                    type="button"
                    class="mention-option"
                    onclick={() => selectMention(item)}
                    onmouseenter={() => (activeMentionIndex = index)}
                  >
                    <span class="mention-title">{item.title}</span>
                    <span class="meta">{item.type === 'video' ? 'Video' : 'Study'}</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}
    </div>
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

  .quick-actions {
    gap: 6px;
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

  .composer-input {
    position: relative;
    flex: 1;
    min-width: 0;
  }

  .mention-popup {
    position: absolute;
    bottom: calc(100% + 4px);
    left: 0;
    right: 0;
    max-height: 200px;
    overflow-y: auto;
    padding: 6px;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 8px;
    box-shadow: 4px 4px 0 #2a4748;
  }

  .mention-popup ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .mention-option {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    font: inherit;
    font-size: 12px;
    text-align: left;
    color: #1d2f30;
    background: transparent;
    border: 0;
    border-radius: 6px;
    cursor: pointer;
  }

  .mention-option:hover,
  [role='option'][aria-selected='true'] .mention-option {
    background: #d9e7c5;
  }

  .mention-title {
    overflow-wrap: anywhere;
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
