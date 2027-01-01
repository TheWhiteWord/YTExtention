<script lang="ts">
  import type { ChatSource } from './chatModel';
  import {
    CONTEXT_MIME,
    contextItemFromSource,
    serializeContextItem,
    type ContextDragEvent,
  } from './contextSession';
  import Icon from '../../shared/ui/Icon.svelte';

  let {
    text,
    sources = [] as ChatSource[],
    actions = [] as string[],
    onOpenSource,
    onAddSource,
    onAction,
  }: {
    text: string;
    sources?: ChatSource[];
    actions?: string[];
    onOpenSource: (source: ChatSource) => void;
    onAddSource: (source: ChatSource) => void;
    onAction: (action: string) => void;
  } = $props();

  function youtubeUrl(source: ChatSource): string {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(source.youtubeId ?? '')}`;
  }

  function handleSourceDragStart(event: ContextDragEvent, source: ChatSource): void {
    const item = contextItemFromSource(source);
    if (!item || !event.dataTransfer) return;
    // Same-document DnD: the context box reads this payload on drop so source
    // cards can be pinned into the chat context.
    event.dataTransfer.setData(CONTEXT_MIME, serializeContextItem(item));
    event.dataTransfer.effectAllowed = 'copy';
  }
</script>

<article class="answer-card">
  <p class="answer-text">{text}</p>

  {#if sources.length > 0}
    <section class="sources" aria-label="Sources">
      <h3 class="sources-title">Sources</h3>
      <ul class="source-list">
        <!-- Index keys: duplicate source titles must not crash the keyed each
             (each_key_duplicate). -->
        {#each sources as source, index (index)}
          <li
            class="source-card"
            draggable={contextItemFromSource(source) !== null}
            ondragstart={(event) => handleSourceDragStart(event, source)}
          >
            <button
              type="button"
              class="source-open"
              aria-label={`Open ${source.title} in Library`}
              onclick={() => onOpenSource(source)}
            >
              <span class="source-copy">
                <span class="source-title">{source.title}</span>
                {#if source.timestamp}
                  <span class="source-time">{source.timestamp}</span>
                {/if}
              </span>
            </button>
            {#if source.kind === 'video' && source.youtubeId}
              <a
                class="source-icon source-yt"
                href={youtubeUrl(source)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${source.title} on YouTube`}
              >
                <Icon name="youtube" size={16} />
              </a>
            {/if}
            <button
              type="button"
              class="source-icon source-add"
              aria-label={`Add ${source.title} to context`}
              onclick={() => onAddSource(source)}
            >
              <Icon name="add" size={16} />
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if actions.length > 0}
    <div class="answer-actions">
      {#each actions as action, index (index)}
        <button type="button" onclick={() => onAction(action)}>{action}</button>
      {/each}
    </div>
  {/if}
</article>

<style>
  .answer-card {
    padding: 12px;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 8px;
    box-shadow: 4px 4px 0 #2a4748;
  }

  .answer-text {
    margin: 0 0 8px;
    font-size: 14px;
    line-height: 1.4;
  }

  .sources {
    margin-top: 8px;
  }

  .sources-title {
    margin: 0 0 6px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    opacity: 0.8;
  }

  .source-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .source-card {
    display: flex;
    align-items: center;
    gap: 3px;
    padding: 4px;
    background: #fffdf7;
    border: 1px solid #1d2f30;
    border-radius: 6px;
  }

  /* Pinnable source cards show they can be dragged into the context box. */
  .source-card[draggable='true'] {
    cursor: grab;
  }

  .source-open {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    padding: 6px;
    color: inherit;
    font: inherit;
    text-align: left;
    background: transparent;
    border: 0;
    border-radius: 4px;
    cursor: pointer;
  }

  .source-open:hover {
    background: #d9e7c5;
  }

  .source-open:focus-visible {
    outline: 2px solid #1d2f30;
    outline-offset: -2px;
  }

  .source-copy {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .source-title {
    font-size: 12px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .source-time {
    font-size: 11px;
    opacity: 0.8;
  }

  .source-icon {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 22px;
    height: 22px;
    padding: 0;
    color: #1d2f30;
    background: transparent;
    border: 0;
    border-radius: 50%;
    cursor: pointer;
    text-decoration: none;
  }

  .source-icon:hover {
    background: #d9e7c5;
  }

  .source-icon:focus-visible {
    outline: 2px solid #1d2f30;
    outline-offset: 1px;
  }

  .source-add {
    background: #fffdf7;
    border: 1px solid #1d2f30;
  }

  .answer-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
  }

  .answer-actions button {
    padding: 4px 12px;
    font:
      700 13px 'Rubik',
      sans-serif;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .answer-actions button:hover {
    background: #d9e7c5;
  }
</style>
