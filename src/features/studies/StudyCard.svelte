<script lang="ts">
  import type { StudySummary } from './model';

  let { study, sampleMode }: { study: StudySummary; sampleMode: boolean } = $props();

  const href = $derived(
    sampleMode
      ? `./study.html?study=${encodeURIComponent(study.id)}&sample=library`
      : `./study.html?study=${encodeURIComponent(study.id)}`,
  );

  const channels = $derived(
    Array.from(new Set(study.sources.map((source) => source.channelName).filter(Boolean))),
  );
  const updatedLabel = $derived.by(() => {
    if (!study.updatedAt) return 'No update date';
    const date = new Date(study.updatedAt);
    return Number.isNaN(date.getTime())
      ? 'No update date'
      : `Updated ${date.toISOString().slice(0, 10)}`;
  });
  const hasMissingSource = $derived(study.sources.some((source) => !source.title));
</script>

<a class="study-card-link" {href} aria-label={`Open ${study.title}`}>
  <article class="study-card">
    <h2 class="title">{study.title}</h2>

    <div class="source-row" aria-label="Source videos">
      {#each study.sources.slice(0, 3) as source (source.youtubeId)}
        <span class="source-thumb" title={source.youtubeId}>
          {#if source.thumbnailUrl}
            <img src={source.thumbnailUrl} alt="" />
          {:else}
            <span aria-hidden="true">▶</span>
          {/if}
        </span>
      {/each}
      {#if study.sources.length > 3}
        <span class="source-more">+{study.sources.length - 3}</span>
      {/if}
    </div>

    {#if study.tags.length > 0}
      <ul class="tags" aria-label="Tags">
        {#each study.tags as tag (tag)}
          <li>{tag}</li>
        {/each}
      </ul>
    {/if}

    <p class="channels">
      {channels.length > 0 ? `Channels: ${channels.join(' · ')}` : 'Channel details unavailable'}
    </p>

    <p class="summary">
      Study from {study.sourceCount}
      {study.sourceCount === 1 ? 'video' : 'videos'}
      {#if hasMissingSource}<span class="warning">· One source is unavailable.</span>{/if}
    </p>

    <div class="meta">
      <span>v{study.version}</span>
      <span>{updatedLabel}</span>
    </div>
  </article>
</a>

<style>
  .study-card-link {
    display: block;
    color: inherit;
    text-decoration: none;
    border-radius: var(--radius-md);
  }

  .study-card-link:focus-visible {
    outline: 3px solid var(--color-accent);
    outline-offset: 2px;
  }

  .study-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    padding: 12px;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.4;
  }

  .source-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .source-thumb {
    display: grid;
    place-items: center;
    width: 84px;
    height: 52px;
    overflow: hidden;
    color: #171445;
    background: #a3bdb6;
    border-radius: var(--radius-sm);
  }

  .source-thumb img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .source-more {
    padding: 2px 8px;
    font-size: 12px;
    font-weight: 700;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tags li {
    padding: 3px 8px;
    color: #1d2f30;
    font-size: 11px;
    font-weight: 700;
    background: #e4ded0;
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }

  .channels,
  .summary {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: baseline;
    margin: 0;
    color: var(--color-muted);
    font-size: 12px;
    line-height: 1.4;
    opacity: 0.9;
  }

  .warning {
    color: #7d2b24;
    font-weight: 700;
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: space-between;
    margin-top: auto;
    color: var(--color-muted);
    font-size: 12px;
    opacity: 0.8;
  }
</style>
