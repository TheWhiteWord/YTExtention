<script lang="ts">
  import type { StudySource } from './model';
  import { formatDuration } from '../library/format';

  let { source }: { source: StudySource } = $props();

  const title = $derived(source.title?.trim() ? source.title : 'Source unavailable');
  const collectionId = $derived(source.collectionIds[0] ?? null);

  function youtubeUrl(id: string): string {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  }
</script>

<article class="source-card">
  <div class="thumbnail">
    {#if source.thumbnailUrl}
      <img src={source.thumbnailUrl} alt={`Thumbnail for ${title}`} />
    {:else}
      <div
        class="thumbnail-placeholder"
        role="img"
        aria-label={`Thumbnail placeholder for ${title}`}
      >
        <span aria-hidden="true">▶</span>
      </div>
    {/if}
  </div>

  <div class="body">
    {#if source.title}
      <a class="title" href={youtubeUrl(source.youtubeId)}>{source.title}</a>
    {:else}
      <span class="title missing">Source unavailable</span>
    {/if}

    <div class="meta">
      {#if collectionId}
        <span class="collection">{collectionId}</span>
      {/if}
      <span class="duration">{formatDuration(source.durationSeconds)}</span>
    </div>
  </div>
</article>

<style>
  .source-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    padding: 10px;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .thumbnail {
    height: 92px;
    overflow: hidden;
    background: #a3bdb6;
    border-radius: var(--radius-sm);
  }

  .thumbnail img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .thumbnail-placeholder {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: #171445;
    font-size: 24px;
    line-height: 1;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .title {
    overflow-wrap: anywhere;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.35;
    text-decoration: none;
  }

  .title:hover {
    text-decoration: underline;
  }

  .title.missing {
    color: #7d2b24;
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    color: var(--color-muted);
    font-size: 11px;
    line-height: 1.3;
  }

  .collection {
    padding: 2px 7px;
    color: #1d2f30;
    font-weight: 700;
    background: #e4ded0;
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }

  .duration {
    white-space: nowrap;
  }
</style>
