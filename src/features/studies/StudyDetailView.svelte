<script lang="ts">
  import type { StudyDetail } from './model';
  import StudyContentView from './StudyContentView.svelte';

  let { study }: { study: StudyDetail } = $props();

  const category = $derived(study.category?.trim() ? study.category : 'Uncategorized');

  const createdLabel = $derived(formatDate(study.createdAt));
  const updatedLabel = $derived(formatDate(study.updatedAt));

  const sourceCount = $derived(
    `${study.sourceCount} ${study.sourceCount === 1 ? 'source' : 'sources'}`,
  );

  function youtubeUrl(id: string): string {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  }

  function formatDate(value: string | null): string {
    if (!value) return 'Not available';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Not available'
      : date.toLocaleString('en-GB', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
  }
</script>

<article class="study-detail">
  <header class="detail-header">
    <p class="eyebrow">Study</p>
    <h1>{study.title}</h1>

    <dl class="detail-meta">
      <div>
        <dt>Category</dt>
        <dd>{category}</dd>
      </div>
      <div>
        <dt>Version</dt>
        <dd>v{study.version}</dd>
      </div>
      <div>
        <dt>Created</dt>
        <dd>{createdLabel}</dd>
      </div>
      <div>
        <dt>Updated</dt>
        <dd>{updatedLabel}</dd>
      </div>
      <div>
        <dt>Sources</dt>
        <dd>{sourceCount}</dd>
      </div>
    </dl>
  </header>

  <section class="detail-content" aria-labelledby="study-content-title">
    <h2 id="study-content-title">Content</h2>
    <StudyContentView content={study.content} />
  </section>

  <section class="detail-sources" aria-labelledby="study-sources-title">
    <div class="section-heading">
      <h2 id="study-sources-title">Source videos</h2>
      <span>{sourceCount}</span>
    </div>

    {#if study.sources.length === 0}
      <p class="empty">No sources are linked to this study.</p>
    {:else}
      <ol class="source-list">
        {#each study.sources as source (source.youtubeId)}
          <li class="source-item">
            {#if source.title}
              <a class="source-link" href={youtubeUrl(source.youtubeId)}>
                {source.title}
              </a>
              {#if source.channelName}
                <span class="source-channel">{source.channelName}</span>
              {/if}
            {:else}
              <span class="source-missing">Source unavailable</span>
              <span class="source-id">{source.youtubeId}</span>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}
  </section>

  {#if study.tags.length > 0}
    <section class="detail-tags" aria-labelledby="study-tags-title">
      <h2 id="study-tags-title">Tags</h2>
      <ul class="tags">
        {#each study.tags as tag (tag)}
          <li>{tag}</li>
        {/each}
      </ul>
    </section>
  {/if}

  <footer class="detail-footer">
    <span>Version {study.version}</span>
    <span>Read-only view</span>
  </footer>
</article>

<style>
  .study-detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    max-width: 960px;
    margin: 0 auto;
    padding: var(--space-6) var(--space-5) var(--space-8);
  }

  .detail-header {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .eyebrow {
    margin: 0;
    color: #ffffff;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .detail-header h1 {
    margin: 0;
    color: #ffffff;
    font-size: 32px;
    line-height: 1.15;
  }

  .detail-meta {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: var(--space-3) 0 0;
    color: #ffffff;
    font-size: var(--font-size-sm);
  }

  .detail-meta > div {
    min-width: 0;
  }

  .detail-meta dt {
    margin: 0;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.75;
  }

  .detail-meta dd {
    margin: 2px 0 0;
    overflow-wrap: anywhere;
  }

  .detail-content,
  .detail-sources,
  .detail-tags {
    padding: var(--space-5);
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .detail-content h2,
  .detail-sources h2,
  .detail-tags h2 {
    margin: 0 0 var(--space-3);
    color: #1d2f30;
    font-size: 20px;
    line-height: 1.3;
  }

  .section-heading {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: baseline;
    justify-content: space-between;
  }

  .section-heading h2 {
    margin: 0;
  }

  .section-heading span {
    color: var(--color-muted);
    font-size: var(--font-size-sm);
  }

  .source-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .source-item {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: baseline;
    padding: var(--space-2) 0;
    border-top: 1px solid #d9d2c4;
  }

  .source-item:first-child {
    border-top: 0;
  }

  .source-link {
    color: #173d3f;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .source-channel,
  .source-id {
    color: var(--color-muted);
    font-size: var(--font-size-sm);
  }

  .source-missing {
    color: #7d2b24;
    font-weight: 700;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tags li {
    padding: 4px 10px;
    color: #1d2f30;
    font-size: var(--font-size-sm);
    font-weight: 700;
    background: #e4ded0;
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }

  .empty {
    margin: 0;
    color: var(--color-muted);
  }

  .detail-footer {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    justify-content: space-between;
    padding: 0 var(--space-1);
    color: #ffffff;
    font-size: var(--font-size-sm);
    opacity: 0.8;
  }
</style>
