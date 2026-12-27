<script lang="ts">
  import ChatPanel from './ChatPanel.svelte';
  import { chatCatalogue } from './chatModel';
</script>

<main class="preview-page">
  <header class="preview-header">
    <div>
      <p class="eyebrow">YouTube Knowledge Shelf</p>
      <h1>Chat panel prototype</h1>
    </div>
    <p class="preview-badge">Mock data · no backend</p>
  </header>

  <ChatPanel blocks={chatCatalogue} />

  <p class="preview-footnote">
    Frame and catalogue only. Actions, saving and bridge calls are not wired yet.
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

  @media (max-width: 620px) {
    .preview-page {
      padding: 16px;
    }

    .preview-header h1 {
      font-size: 20px;
    }
  }
</style>
