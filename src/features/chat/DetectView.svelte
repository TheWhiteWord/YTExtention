<script lang="ts">
  import type { SavableVideo } from './savableVideo';

  let {
    video = null,
    notice = '',
    onSaveVideo,
    onOpenSavedEntry,
    onUpdateVideo,
    updateVideoPending = false,
  }: {
    video?: SavableVideo | null;
    notice?: string;
    onSaveVideo: (video: SavableVideo) => void;
    onOpenSavedEntry: (video: SavableVideo) => void;
    onUpdateVideo: (video: SavableVideo) => void;
    updateVideoPending?: boolean;
  } = $props();

  function formatDuration(totalSeconds: number): string {
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);
    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }
</script>

<section class="detect-view" aria-label="Detected video">
  <header class="detect-brand">
    <p class="eyebrow">YouTube Knowledge Shelf</p>
  </header>

  {#if video}
    <article class="detect-card">
      <img class="detect-thumb" src={video.thumbnailUrl} alt="" />
      <h2 class="detect-title">{video.title}</h2>
      <p class="detect-meta">{video.channelName} · {formatDuration(video.durationSeconds)}</p>
      {#if video.saved}
        <p class="saved-badge">Already in your library</p>
      {/if}
      <div class="detect-actions">
        {#if video.saved}
          <button type="button" onclick={() => onOpenSavedEntry(video)}>Open saved entry</button>
          <button type="button" onclick={() => onUpdateVideo(video)} disabled={updateVideoPending}>
            {updateVideoPending ? 'Loading…' : 'Update video'}
          </button>
        {:else}
          <button type="button" class="primary" onclick={() => onSaveVideo(video)}>
            Save video
          </button>
        {/if}
      </div>
    </article>
  {:else}
    <!-- Honest empty state: no fake video data when the tab is not a watch page. -->
    <p class="detect-empty">No YouTube video detected on this page</p>
  {/if}

  {#if notice}
    <p class="notice" role="status">{notice}</p>
  {/if}
</section>

<style>
  .detect-view {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-5) var(--space-3);
    text-align: center;
  }

  .detect-brand .eyebrow {
    margin: 0;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--color-muted);
  }

  .detect-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-4);
    background: var(--color-surface-strong);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .detect-thumb {
    display: block;
    width: 100%;
    border-radius: var(--radius-sm);
  }

  .detect-title {
    margin: 0;
    font-size: var(--font-size-md);
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .detect-meta {
    margin: 0;
    font-size: var(--font-size-sm);
    color: var(--color-muted);
  }

  .saved-badge {
    margin: 0;
    padding: 2px 10px;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
    background: #d9e7c5;
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }

  .detect-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: center;
    margin-top: var(--space-2);
  }

  .detect-actions button {
    padding: 6px 14px;
    font: inherit;
    font-weight: var(--font-weight-bold);
    color: var(--color-text);
    background: var(--color-surface);
    border: 2px solid var(--color-border);
    border-radius: 999px;
    cursor: pointer;
  }

  .detect-actions button:hover {
    background: #e9dcc0;
  }

  .detect-actions button.primary {
    background: var(--color-accent);
    color: var(--color-accent-contrast);
  }

  .detect-actions button.primary:hover {
    background: #275e5a;
  }

  .detect-actions button:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .detect-empty {
    margin: 0;
    color: var(--color-muted);
  }

  .notice {
    margin: 0;
    padding: 8px 10px;
    border: 1px solid var(--warning-border, #f2c14e);
    border-radius: var(--radius-sm, 8px);
    background: var(--warning-bg, #fff8e1);
    color: var(--warning-text, #7a5b00);
    font-size: var(--font-size-xs, 12px);
    line-height: 1.35;
  }
</style>
