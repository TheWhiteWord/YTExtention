<script lang="ts">
  import type { VideoDetail } from './model';
  import { formatDuration, watchStatusLabel } from '../library/format';

  let { video }: { video: VideoDetail } = $props();

  const watchUrl = $derived(
    `https://www.youtube.com/watch?v=${encodeURIComponent(video.youtubeId)}`,
  );
</script>

<article class="video-detail">
  <section class="detail-hero">
    <div class="detail-thumbnail">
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

    <div class="detail-heading">
      <p class="detail-eyebrow">Video</p>
      <h1>{video.title}</h1>
      <p class="detail-subtitle">
        {video.channelName} · {formatDuration(video.durationSeconds)} ·
        {watchStatusLabel(video.watchStatus)}
      </p>

      {#if video.collectionIds.length > 0}
        <div class="detail-tags" aria-label="Collections">
          {#each video.collectionIds as collectionId (collectionId)}
            <span class="detail-tag">{collectionId}</span>
          {/each}
        </div>
      {/if}

      <a class="watch-button" href={watchUrl} target="_blank" rel="noreferrer">
        Watch on YouTube
      </a>
    </div>
  </section>

  <section class="detail-grid">
    <div class="detail-card">
      <h2>Summary</h2>
      <p>{video.summary ?? 'No summary yet.'}</p>
    </div>

    <div class="detail-card">
      <h2>My notes</h2>
      <p>{video.notes ?? 'No notes yet.'}</p>
    </div>

    <div class="detail-card detail-card--wide">
      <h2>
        {video.studies.length === 1 ? 'Used in 1 study' : `Used in ${video.studies.length} studies`}
      </h2>
      {#if video.studies.length > 0}
        <ul class="study-list">
          {#each video.studies as study (study.id)}
            <li><span class="study-pill">{study.title}</span></li>
          {/each}
        </ul>
      {:else}
        <p>No studies yet.</p>
      {/if}
    </div>
  </section>
</article>

<style>
  .video-detail {
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: min(1200px, 100%);
    margin: 0 auto;
  }

  .detail-hero {
    display: grid;
    grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr);
    gap: 16px;
    align-items: start;
  }

  .detail-thumbnail {
    min-height: 250px;
    overflow: hidden;
    background: #a3bdb6;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .detail-thumbnail img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .thumbnail-placeholder {
    display: grid;
    place-items: center;
    min-height: 250px;
    color: #171445;
    font-size: 48px;
    line-height: 1;
  }

  .detail-heading {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .detail-eyebrow {
    margin: 0;
    color: #d9e7e1;
    font-size: 13px;
    font-weight: 700;
  }

  .detail-heading h1 {
    margin: 0;
    color: #ffffff;
    font-size: 28px;
    line-height: 1.15;
  }

  .detail-subtitle {
    margin: 0;
    color: #d9e7e1;
    font-size: 14px;
  }

  .detail-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 4px;
  }

  .detail-tag {
    padding: 4px 12px;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .watch-button {
    margin-top: 8px;
    padding: 8px 14px;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    text-decoration: none;
    background: #dda596;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .watch-button:hover {
    background: #f3efe2;
  }

  .detail-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  .detail-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-4);
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .detail-card h2 {
    margin: 0;
    font-size: 18px;
    line-height: 1.2;
  }

  .detail-card p {
    margin: 4px 0 0;
    font-size: 14px;
    line-height: 1.4;
  }

  .detail-card--wide {
    grid-column: 1 / -1;
  }

  .study-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }

  .study-pill {
    display: inline-flex;
    padding: 4px 12px;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  @media (max-width: 900px) {
    .detail-hero {
      grid-template-columns: 1fr;
    }

    .detail-thumbnail,
    .thumbnail-placeholder {
      min-height: 200px;
    }
  }

  @media (max-width: 620px) {
    .detail-grid {
      grid-template-columns: 1fr;
    }

    .detail-thumbnail,
    .thumbnail-placeholder {
      min-height: 180px;
    }

    .detail-heading h1 {
      font-size: 24px;
    }
  }
</style>
