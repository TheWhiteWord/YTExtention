<script lang="ts">
  import type { LibraryVideo } from './model';
  import LibraryGrid from './LibraryGrid.svelte';

  let { videos, sampleMode }: { videos: readonly LibraryVideo[]; sampleMode: boolean } = $props();

  let query = $state('');
  const normalizedQuery = $derived(query.trim().toLowerCase());

  const filteredVideos = $derived(
    normalizedQuery === ''
      ? videos
      : videos.filter((video) =>
          `${video.title} ${video.channelName}`.toLowerCase().includes(normalizedQuery),
        ),
  );
</script>

<div class="library-results">
  <div class="search-row">
    <label class="sr-only" for="library-search">Search videos</label>
    <input
      id="library-search"
      class="search-input"
      type="search"
      bind:value={query}
      placeholder="Search by words or meaning"
      autocomplete="off"
    />
  </div>

  {#if videos.length === 0}
    <div class="empty-state" role="status">
      <h2>Nothing here yet</h2>
      <p>No saved videos yet.</p>
    </div>
  {:else if filteredVideos.length > 0}
    <LibraryGrid items={filteredVideos} {sampleMode} />
  {:else}
    <div class="no-results" role="status">
      <h2>No matching videos</h2>
      <p>No videos match “{query.trim()}”.</p>
      <button type="button" class="clear-button" onclick={() => (query = '')}>
        Clear search
      </button>
    </div>
  {/if}
</div>

<style>
  .library-results {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .search-row {
    display: block;
  }

  .search-input {
    width: 100%;
    padding: 12px;
    font: inherit;
    font-size: 14px;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .search-input::placeholder {
    color: var(--color-muted);
  }

  .search-input:focus-visible {
    outline: 3px solid var(--color-accent);
    outline-offset: 2px;
  }

  .no-results {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-4);
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .no-results h2 {
    margin: 0;
    color: #1d2f30;
    font-size: 20px;
  }

  .no-results p {
    margin: 0;
    color: #566666;
  }

  .clear-button {
    padding: 8px 14px;
    font: inherit;
    font-weight: 700;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: 999px;
    cursor: pointer;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-4);
    color: #566666;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .empty-state h2 {
    margin: 0;
    color: #1d2f30;
    font-size: 20px;
  }

  .empty-state p {
    margin: 0;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
</style>
