<script lang="ts">
  import { chatCatalogue, chatContexts, type ChatBlock, type ChatContext } from './chatModel';

  let {
    blocks = chatCatalogue,
    context = chatContexts[0],
    contextChips = [{ id: 'attention', label: 'Attention explained' }],
    panelHeight = 'min(760px, calc(100vh - 180px))',
  }: {
    blocks?: readonly ChatBlock[];
    context?: ChatContext;
    contextChips?: Array<{ id: string; label: string }>;
    panelHeight?: string;
  } = $props();

  let draft = $state('');
  let notice = $state('');

  const canSend = $derived(draft.trim().length > 0);
  const activeContext = $derived(context ?? chatContexts[0]!);
  const visibleChips = $derived(activeContext.id === 'external-url' ? [] : contextChips);

  function preview(action: string): void {
    notice = `Prototype: ${action} is not wired yet.`;
  }

  function handleComposerKeydown(event: Event & { key?: string; shiftKey?: boolean }): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      preview('Send');
    }
  }

  function handleSend(): void {
    if (!canSend) return;
    preview('Send');
  }
</script>

<main class="chat-panel" aria-label="Chat panel prototype" style:height={panelHeight}>
  <header class="panel-card context-header" data-variant={activeContext.id}>
    <div class="context-topline">
      <p class="eyebrow">Context</p>
      <button
        type="button"
        class="library-button"
        aria-label="Library"
        onclick={() => preview('Library')}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </svg>
      </button>
    </div>
    <div class="context-main">
      {#if activeContext.id === 'savable-video' || activeContext.id === 'saved-video'}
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
        <button type="button" class="primary-green" onclick={() => preview('Save video')}>
          Save video
        </button>
      </div>
    {:else if activeContext.id === 'saved-video'}
      <div class="context-actions">
        <button type="button" onclick={() => preview('Open saved entry')}>
          Open saved entry
        </button>
        <button type="button" onclick={() => preview('Update video')}>Update video</button>
      </div>
    {:else if activeContext.id === 'external-url'}
      <div class="context-actions">
        <button type="button" class="primary-red" onclick={() => preview('Open YouTube')}>
          Open YouTube
        </button>
      </div>
    {/if}
  </header>

  <section class="thread" role="log" aria-label="Conversation">
    {#each blocks as block, index (index)}
      {#if block.type === 'user'}
        <article class="panel-card user-message">
          <p>{block.text}</p>
        </article>
      {:else if block.type === 'answer'}
        <article class="panel-card answer">
          <p>{block.text}</p>
          {#if block.sources && block.sources.length > 0}
            <div class="sources">
              <p class="meta">Sources</p>
              <div class="row">
                {#each block.sources as source (source.title)}
                  <button type="button" onclick={() => preview('Open source')}>
                    {source.title}
                  </button>
                {/each}
              </div>
            </div>
          {/if}
          {#if block.actions && block.actions.length > 0}
            <div class="row">
              {#each block.actions as action (action)}
                <button type="button" onclick={() => preview(action)}>{action}</button>
              {/each}
            </div>
          {/if}
        </article>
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
                <button type="button" onclick={() => preview(action)}>{action}</button>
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
                <button type="button" onclick={() => preview(action)}>{action}</button>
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
      <button type="button" onclick={() => preview('Analyze')}>Analyze</button>
      <button type="button" onclick={() => preview('Compare')}>Compare</button>
      <button type="button" onclick={() => preview('Find gaps')}>Find gaps</button>
      <button type="button" onclick={() => preview('Depth')}>Depth: standard</button>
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
    <button type="button" class="primary" onclick={handleSend}>Send</button>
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

  .library-button svg {
    width: 16px;
    height: 16px;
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

  .sources {
    margin-top: 6px;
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
