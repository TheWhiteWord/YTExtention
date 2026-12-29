<script lang="ts">
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import NoticeSlot from '../../shared/ui/NoticeSlot.svelte';
  import VideoDetailView from './VideoDetailView.svelte';
  import VideoEditDialog from './VideoEditDialog.svelte';
  import DeleteVideoDialog from './DeleteVideoDialog.svelte';
  import VideoPreviewHost from '../preview/VideoPreviewHost.svelte';
  import type { VideoPreviewField } from '../preview/session';
  import { createCollection, type CollectionOption } from './api/collections';
  import { deleteVideoDetail, regenerateVideoField, updateVideoDetail } from './api/video';
  import type { VideoDetail, VideoDetailPatch } from './model';
  import type { VideoDetailState } from './state/video';

  let {
    detail,
    sampleMode,
    collectionOptions: collectionOptionsProp = [],
    onRetry,
    onUpdated,
    onDeleted,
  }: {
    detail: VideoDetailState;
    sampleMode: boolean;
    collectionOptions?: readonly (CollectionOption | string)[];
    onRetry: () => void;
    onUpdated?: (video: VideoDetail) => void;
    onDeleted?: (videoId: string, libraryHref: string) => void;
  } = $props();

  const baseCollections = $derived(
    collectionOptionsProp.map((collection) =>
      typeof collection === 'string' ? { id: collection, name: collection } : collection,
    ),
  );
  let extraCollections = $state<CollectionOption[]>([]);

  const collectionOptions = $derived.by(() => {
    const result: CollectionOption[] = [];
    for (const collection of [...baseCollections, ...extraCollections]) {
      if (!result.some((existing) => existing.id === collection.id)) {
        result.push(collection);
      }
    }
    return result;
  });

  let editing = $state(false);
  let deleting = $state(false);
  let preview = $state<{
    mode: 'saved-full' | 'saved-targeted';
    targetField?: VideoPreviewField;
    actionKind?: 'regeneration' | 'ai-edit';
  } | null>(null);
  let notice = $state<string | null>(null);

  const libraryHref = $derived(sampleMode ? './library.html?sample=library' : './library.html');
  const watchUrl = $derived(
    detail.status === 'success'
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(detail.video.youtubeId)}`
      : '',
  );

  async function regenerateField(
    field: 'category' | 'tags',
    instruction: string,
  ): Promise<{ ok: true; value: string | readonly string[] } | { ok: false; message: string }> {
    const video = detail.status === 'success' ? detail.video : null;
    if (!video) {
      return { ok: false, message: 'The video is not available.' };
    }

    const result = await regenerateVideoField(video.id, field, instruction);
    if (result.ok) {
      return { ok: true, value: result.value };
    }

    return { ok: false, message: result.message };
  }

  async function saveVideo(
    patch: VideoDetailPatch,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const video = detail.status === 'success' ? detail.video : null;
    if (!video) {
      return { ok: false, message: 'The video is not available.' };
    }

    const result = await updateVideoDetail(video.id, patch);
    if (result.ok) {
      onUpdated?.(result.video);
      notice = 'Video updated.';
      return { ok: true };
    }

    return { ok: false, message: result.message };
  }

  async function handleCreateCollection(name: string): Promise<CollectionOption> {
    const result = await createCollection(name);
    if (!result.ok) throw new Error(result.message);
    extraCollections = [
      result.collection,
      ...extraCollections.filter((collection) => collection.id !== result.collection.id),
    ];
    return result.collection;
  }

  async function updateSection(
    section: 'summary' | 'notes',
    value: string,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const video = detail.status === 'success' ? detail.video : null;
    if (!video) {
      return { ok: false, message: 'The video is not available.' };
    }

    const patch: VideoDetailPatch =
      section === 'summary'
        ? { summary: value.trim() ? value : null }
        : { notes: value.trim() ? value : null };

    const result = await updateVideoDetail(video.id, patch);
    if (result.ok) {
      onUpdated?.(result.video);
      return { ok: true };
    }

    return { ok: false, message: result.message };
  }

  async function confirmDelete(): Promise<{ ok: true } | { ok: false; message: string }> {
    const video = detail.status === 'success' ? detail.video : null;
    if (!video) {
      return { ok: false, message: 'The video is not available.' };
    }

    if (sampleMode) {
      if (onDeleted) {
        onDeleted(video.id, libraryHref);
      } else {
        window.location.assign(libraryHref);
      }
      return { ok: true };
    }

    const result = await deleteVideoDetail(video.id);
    if (result.ok) {
      if (onDeleted) {
        onDeleted(result.videoId, libraryHref);
      } else {
        window.location.assign(libraryHref);
      }
      return { ok: true };
    }

    return { ok: false, message: result.message };
  }
</script>

<div class="video-page">
  <NoticeSlot text={notice ?? ''} duration={2000} />

  {#if detail.status === 'idle' || detail.status === 'loading'}
    <StatePanel state="loading" title="Loading video" description="Preparing the video." />
  {:else if detail.status === 'not-connected'}
    <StatePanel
      state="not-connected"
      title="Video is not connected"
      description={detail.message}
      actionLabel="Retry"
      onAction={onRetry}
    />
  {:else if detail.status === 'error'}
    {#if detail.retryable}
      <StatePanel
        state="error"
        title="Could not load video"
        description={detail.message}
        actionLabel="Retry"
        onAction={onRetry}
      />
    {:else}
      <StatePanel state="error" title="Could not load video" description={detail.message} />
    {/if}
  {:else if detail.status === 'empty'}
    <section class="empty-state">
      <h2>No video selected</h2>
      <p>Choose a video from the library to see its detail.</p>
      <a class="primary-link" href={libraryHref}>Back to library</a>
    </section>
  {:else}
    <header class="video-page-header">
      <nav class="detail-actions" aria-label="Video actions">
        <a class="back-link" href={libraryHref}>← All videos</a>
        <a class="watch-button" href={watchUrl} target="_blank" rel="noreferrer">
          Watch on YouTube
        </a>
      </nav>
    </header>
    {#if notice}
      <p class="notice" role="status">{notice}</p>
    {/if}
    <VideoDetailView
      video={detail.video}
      {collectionOptions}
      onUpdateSection={updateSection}
      onEdit={() => (editing = true)}
      onDelete={() => (deleting = true)}
      onPreview={() => {
        preview = { mode: 'saved-full' };
      }}
    />
    {#if editing}
      <VideoEditDialog
        video={detail.video}
        {collectionOptions}
        onCreateCollection={handleCreateCollection}
        onSave={saveVideo}
        onRegenerate={regenerateField}
        onClose={() => (editing = false)}
      />
    {/if}
    {#if deleting && detail.status === 'success'}
      <DeleteVideoDialog
        video={detail.video}
        {sampleMode}
        onConfirm={confirmDelete}
        onClose={() => (deleting = false)}
      />
    {/if}
    {#if preview && detail.status === 'success'}
      <VideoPreviewHost
        video={detail.video}
        mode={preview.mode}
        collections={collectionOptions}
        onCreateCollection={handleCreateCollection}
        onSaved={(updated) => {
          onUpdated?.(updated);
          preview = null;
        }}
        onDiscard={() => {
          preview = null;
        }}
        onClosed={() => {
          preview = null;
        }}
        {...(preview.targetField ? { targetField: preview.targetField } : {}) as {
          targetField?: VideoPreviewField;
        }}
        {...(preview.actionKind ? { actionKind: preview.actionKind } : {}) as {
          actionKind?: 'regeneration' | 'ai-edit';
        }}
      />
    {/if}
  {/if}
</div>

<style>
  .video-page {
    min-height: 100vh;
    padding: 22px 28px 32px;
    background: #3f6668;
    color: #ffffff;
  }

  .video-page-header,
  .empty-state {
    width: min(1200px, 100%);
    margin: 0 auto;
  }

  .video-page-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
  }

  .detail-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .back-link,
  .primary-link {
    display: inline-flex;
    align-items: center;
    padding: 8px 14px;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .back-link:hover,
  .primary-link:hover {
    background: #dda596;
  }

  .watch-button {
    display: inline-flex;
    align-items: center;
    margin-top: 0;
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

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-4);
    background: #f3efe2;
    border: 2px solid #1d2f30;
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
    color: #566666;
  }

  .empty-state .primary-link {
    margin-top: var(--space-2);
  }

  @media (max-width: 620px) {
    .video-page {
      padding: 16px;
    }
  }
</style>
