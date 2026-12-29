<script lang="ts">
  import type { StudySummary } from './model';
  import StudiesGrid from './StudiesGrid.svelte';

  let { studies, sampleMode }: { studies: readonly StudySummary[]; sampleMode: boolean } = $props();

  let query = $state('');
  const normalizedQuery = $derived(query.trim().toLowerCase());

  function studyText(study: StudySummary): string {
    return [
      study.title,
      ...study.tags,
      ...study.sources.map((source) => `${source.title ?? ''} ${source.channelName ?? ''}`),
    ]
      .join(' ')
      .toLowerCase();
  }

  const filteredStudies = $derived(
    normalizedQuery === ''
      ? studies
      : studies.filter((study) => studyText(study).includes(normalizedQuery)),
  );
</script>

<div class="studies-results">
  <div class="search-row">
    <label class="sr-only" for="studies-search">Search studies</label>
    <input
      id="studies-search"
      class="search-input"
      type="search"
      bind:value={query}
      placeholder="Search by words or meaning"
      autocomplete="off"
    />
  </div>

  {#if studies.length === 0}
    <div class="empty-state" role="status">
      <h2>Nothing here yet</h2>
      <p>No studies yet. Studies are made from several videos.</p>
    </div>
  {:else if filteredStudies.length > 0}
    <StudiesGrid studies={filteredStudies} {sampleMode} />
  {:else}
    <div class="no-results" role="status">
      <h2>No matching studies</h2>
      <p>No studies match “{query.trim()}”.</p>
      <button type="button" class="clear-button" onclick={() => (query = '')}>
        Clear search
      </button>
    </div>
  {/if}
</div>

<style>
  .studies-results {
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
