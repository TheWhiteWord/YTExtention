<script lang="ts">
  import {
    CONTEXT_MIME,
    parseContextPayload,
    type ContextDragEvent,
    type ContextItem,
  } from './contextSession';

  let {
    items = [],
    onAddItem,
    onRemoveItem,
  }: {
    items?: readonly ContextItem[];
    onAddItem?: (item: ContextItem) => void;
    onRemoveItem?: (item: ContextItem) => void;
  } = $props();

  let dragActive = $state(false);

  // Only shelf context payloads may drop here; foreign drags pass through.
  function accepts(event: ContextDragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes(CONTEXT_MIME);
  }

  function handleDragOver(event: ContextDragEvent): void {
    if (!accepts(event)) return;
    // preventDefault on dragover is what allows the drop at all.
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    dragActive = true;
  }

  function handleDragLeave(): void {
    dragActive = false;
  }

  function handleDrop(event: ContextDragEvent): void {
    dragActive = false;
    if (!accepts(event)) return;
    event.preventDefault();
    const item = parseContextPayload(event.dataTransfer?.getData(CONTEXT_MIME));
    if (item) onAddItem?.(item);
  }
</script>

<div
  class={dragActive ? 'context-box drag-active' : 'context-box'}
  role="group"
  aria-label="Chat context"
  ondragover={handleDragOver}
  ondragleave={handleDragLeave}
  ondrop={handleDrop}
>
  {#if items.length === 0}
    <p class="context-hint">Drag videos or studies here, or type @</p>
  {:else}
    <ul class="context-cards" aria-label="Context items">
      {#each items as item (`${item.type}:${item.id}`)}
        <li class="context-card">
          {#if item.thumbnail}
            <img class="context-thumb" src={item.thumbnail} alt="" />
          {/if}
          <span class="context-title">{item.title}</span>
          <span class="context-kind">{item.type === 'video' ? 'Video' : 'Study'}</span>
          <button
            type="button"
            class="context-remove"
            aria-label={`Remove ${item.title} from context`}
            onclick={() => onRemoveItem?.(item)}
          >
            <span aria-hidden="true">×</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .context-box {
    padding: 8px;
    border: 2px dashed #1d2f30;
    border-radius: 8px;
  }

  .context-box.drag-active {
    background: #e9dcc0;
  }

  .context-hint {
    margin: 0;
    font-size: 12px;
    opacity: 0.8;
  }

  .context-cards {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .context-card {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    padding: 4px 8px;
    background: #fffdf7;
    border: 1px solid #1d2f30;
    border-radius: 6px;
  }

  .context-thumb {
    width: 32px;
    height: 18px;
    object-fit: cover;
    border-radius: 3px;
  }

  .context-title {
    font-size: 12px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .context-kind {
    font-size: 11px;
    opacity: 0.8;
  }

  .context-remove {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 20px;
    height: 20px;
    padding: 0;
    font: inherit;
    color: #1d2f30;
    background: transparent;
    border: 1px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
  }

  .context-remove:hover {
    background: #dda596;
  }

  .context-remove:focus-visible {
    outline: 2px solid #1d2f30;
    outline-offset: 1px;
  }
</style>
