<script lang="ts">
  import type { LibraryVideo } from './model';
  import { formatDuration, watchStatusLabel } from './format';

  let { video }: { video: LibraryVideo } = $props();
</script>

<article class="library-card">
  <div class="thumbnail">
    {#if video.thumbnailUrl}
      <img src={video.thumbnailUrl} alt={`Thumbnail for ${video.title}`} />
    {:else}
      <div
        class="thumbnail-placeholder"
        role="img"
        aria-label={`Thumbnail placeholder for ${video.title}`}
      >
        <span aria-hidden="true">▶</span>
      </div>
    {/if}
  </div>

  <div class="card-body">
    <h2 class="title">{video.title}</h2>
    <p class="channel">{video.channelName}</p>
    <div class="meta">
      <span class="duration">{formatDuration(video.durationSeconds)}</span>
      <span class="status" data-status={video.watchStatus}>
        {watchStatusLabel(video.watchStatus)}
      </span>
    </div>
  </div>
</article>

<style>
  .library-card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .thumbnail {
    height: 118px;
    border-radius: var(--radius-md);
    background: #a3bdb6;
    overflow: hidden;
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
    font-size: 28px;
    line-height: 1;
  }

  .card-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 0;
  }

  .title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.4;
  }

  .channel {
    margin: 0;
    color: var(--color-muted);
    font-size: 12px;
    opacity: 0.8;
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin-top: 0;
    color: var(--color-muted);
    font-size: 12px;
    opacity: 0.8;
  }

  .status {
    padding: 2px 8px;
    background: #f3efe2;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    color: #1d2f30;
    font-weight: 700;
  }
</style>
