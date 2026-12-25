<script lang="ts">
  import type { LibraryVideo } from './model';
  import LibraryVideoCard from './LibraryVideoCard.svelte';

  let { items, sampleMode }: { items: readonly LibraryVideo[]; sampleMode: boolean } = $props();

  const detailHref = (videoId: string) =>
    `./video.html?video=${encodeURIComponent(videoId)}${sampleMode ? '&sample=library' : ''}`;
</script>

<section class="library-grid-section" aria-label="Library videos">
  {#if items.length === 0}
    <p class="empty">No videos to show.</p>
  {:else}
    <div class="library-grid">
      {#each items as video (video.id)}
        <a class="library-card-link" href={detailHref(video.id)}>
          <LibraryVideoCard {video} />
        </a>
      {/each}
    </div>
  {/if}
</section>

<style>
  .library-grid-section {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .empty {
    margin: 0;
    padding: var(--space-4);
    color: #566666;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
  }

  .library-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
  }

  .library-card-link {
    display: block;
    color: inherit;
    text-decoration: none;
  }

  @media (max-width: 1000px) {
    .library-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 620px) {
    .library-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
