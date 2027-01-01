<script lang="ts">
  import ChatPanel from './ChatPanel.svelte';
  import { chatBlocksFor, chatContexts } from './chatModel';
  import {
    addContextItem,
    removeContextItem,
    toggleDirection,
    type ContextItem,
  } from './contextSession';
  import type { SummaryDepth } from '../settings/preferencesModel';

  // The preview owns a small local context so the D&D box is demonstrable.
  let previewContextItems = $state<ContextItem[]>([
    { type: 'video', id: 'abcDEF12345', title: 'How transformers work' },
  ]);

  // Sample settings-row state so the catalogue shows the depth selector and
  // direction chips (session-local, like the real SidePanel).
  let previewDepth = $state<SummaryDepth>('standard');
  let previewDirections = $state<string[]>(['technical']);
  const previewAvailableDirections = ['technical', 'educational', 'research'];

  const selectedContext = $derived(
    chatContexts.find(
      (item) => item.id === new URLSearchParams(window.location.search).get('context'),
    ) ?? chatContexts[0]!,
  );
</script>

<main class="preview-page">
  <header class="preview-header">
    <div>
      <p class="eyebrow">YouTube Knowledge Shelf</p>
      <h1>Chat panel prototype</h1>
    </div>
    <p class="preview-badge">Mock data · no backend</p>
  </header>

  <!-- The panel no longer renders a context box, so the catalogue labels the
       selected state here instead. -->
  <p class="preview-context">
    Context: {selectedContext.label}{selectedContext.meta ? ` — ${selectedContext.meta}` : ''}
  </p>

  <ChatPanel
    blocks={chatBlocksFor(selectedContext)}
    contextItems={previewContextItems}
    onAddContext={(item) => (previewContextItems = addContextItem(previewContextItems, item))}
    onRemoveContext={(item) => (previewContextItems = removeContextItem(previewContextItems, item))}
    depth={previewDepth}
    availableDirections={previewAvailableDirections}
    activeDirections={previewDirections}
    onDepthChange={(next) => (previewDepth = next)}
    onToggleDirection={(direction) =>
      (previewDirections = toggleDirection(previewDirections, direction))}
    panelHeight="min(760px, calc(100vh - 260px))"
  />

  <nav class="preview-switcher" aria-label="Context preview states">
    {#each chatContexts as item (item.id)}
      <a
        href={`?context=${item.id}`}
        aria-current={item.id === selectedContext.id ? 'page' : undefined}
      >
        {item.label}
      </a>
    {/each}
  </nav>

  <p class="preview-footnote">
    Frame, context states and catalogue only. Actions, saving and bridge calls are not wired yet.
  </p>
</main>

<style>
  .preview-page {
    min-height: 100vh;
    padding: 24px;
    background: #3f6668;
    color: #ffffff;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
  }

  .preview-header,
  .preview-context,
  .preview-switcher,
  .preview-footnote {
    width: min(420px, 100%);
  }

  .preview-header {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: flex-end;
    justify-content: space-between;
  }

  .eyebrow {
    margin: 0;
    font-size: 12px;
    font-weight: 700;
    opacity: 0.8;
  }

  h1 {
    margin: 0;
    font-size: 24px;
    line-height: 1.15;
  }

  .preview-badge {
    margin: 0;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 700;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    color: #1d2f30;
  }

  .preview-footnote {
    margin: 0;
    font-size: 12px;
    opacity: 0.8;
  }

  .preview-context {
    margin: 0;
    font-size: 12px;
    font-weight: 700;
  }

  .preview-switcher {
    display: flex;
    flex-wrap: nowrap;
    gap: 6px;
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .preview-switcher a {
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 700;
    color: #1d2f30;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .preview-switcher a[aria-current='page'] {
    background: #dda596;
  }

  @media (max-width: 620px) {
    .preview-page {
      padding: 16px;
    }

    .preview-header h1 {
      font-size: 20px;
    }
  }
</style>
