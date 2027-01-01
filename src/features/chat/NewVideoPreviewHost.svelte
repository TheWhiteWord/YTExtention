<script lang="ts">
  import type { VideoDetail } from '../video/model';
  import VideoPreviewModal from '../preview/VideoPreviewModal.svelte';
  import type { VideoDraft, VideoPreviewField } from '../preview/session';
  import {
    buildNewVideoSaveData,
    fetchNewVideoTranscript,
    generateVideoInsights,
    regenerateNewVideoAllPreview,
    regenerateNewVideoFieldPreview,
    saveNewVideo,
    type NewVideoInsights,
    type NewVideoSavePayload,
  } from '../video/api/newVideo';
  import type { RegenerateVideoAllCandidate } from '../video/api/video';
  import {
    loadCollections,
    createCollection,
    type CollectionOption,
  } from '../video/api/collections';
  import type { SavableVideo } from '../chat/savableVideo';

  type Props = {
    metadata: SavableVideo;
    onSaved: (video: VideoDetail) => void;
    onDiscard: () => void;
  };

  let { metadata, onSaved, onDiscard }: Props = $props();

  let collections = $state<CollectionOption[]>([]);
  let insights = $state<NewVideoInsights | null>(null);
  let transcript = $state<SavableVideo['transcript']>(null);
  let ready = $state(false);
  let notice = $state<string | null>(null);

  const fullMetadata = $derived<SavableVideo>({
    ...metadata,
    transcript: transcript ?? metadata.transcript,
  });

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

  const stub = $derived<VideoDetail>({
    id: 'new-entry',
    youtubeId: metadata.youtubeId,
    title: metadata.title,
    channelName: metadata.channelName,
    thumbnailUrl: metadata.thumbnailUrl,
    publishedAt: metadata.publishedAt || new Date().toISOString(),
    durationSeconds: metadata.durationSeconds,
    watchStatus: 'unwatched',
    collectionIds: collections[0] ? [collections[0].id] : [],
    summary: insights?.summary ?? null,
    notes: null,
    studies: [],
    category: insights?.category ?? null,
    tags: insights?.tags ?? [],
  });

  async function loadInsightsAndCollections() {
    notice = null;
    try {
      const [collectionsResult, insightsResult] = await Promise.all([
        loadCollections(),
        generateVideoInsights(metadata),
      ]);

      if (!collectionsResult.ok) {
        notice = `Collections unavailable: ${collectionsResult.message}`;
      } else {
        collections = collectionsResult.collections;
      }

      if (insightsResult.ok) {
        insights = insightsResult.insights;
        transcript = insightsResult.transcript;
      } else {
        notice = `AI insights unavailable: ${insightsResult.message}. You can edit manually and save.`;
      }
    } catch (error) {
      notice = error instanceof Error ? error.message : 'Could not prepare the new-entry preview.';
    } finally {
      ready = true;
    }
  }

  $effect(() => {
    void loadInsightsAndCollections();
  });

  async function handleCreateCollection(name: string): Promise<CollectionOption> {
    const result = await createCollection(name);
    if (!result.ok) throw new Error(result.message);
    collections = [
      result.collection,
      ...collections.filter((collection) => collection.id !== result.collection.id),
    ];
    return result.collection;
  }

  function baseDraft(): VideoDraft {
    return {
      title: stub.title,
      watchStatus: stub.watchStatus,
      collectionIds: [...stub.collectionIds],
      summary: stub.summary,
      notes: stub.notes,
      category: stub.category,
      tags: [...stub.tags],
    };
  }

  async function handleSave(
    patch: Partial<VideoDraft>,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const draft = { ...baseDraft(), ...patch };
    let saveMetadata = fullMetadata;
    if (!saveMetadata.transcript) {
      const fetched = await fetchNewVideoTranscript(fullMetadata.youtubeId);
      if (fetched) saveMetadata = { ...saveMetadata, transcript: fetched };
    }
    let payload: NewVideoSavePayload;
    try {
      // Carry the RS leaves through so the save persists L2 section embeddings.
      payload = buildNewVideoSaveData(saveMetadata, draft, insights?.sections ?? null);
    } catch (caught) {
      // The modal blocks empty-collection saves; keep the onSave contract total anyway.
      return {
        ok: false,
        message: caught instanceof Error ? caught.message : 'Could not prepare the save data.',
      };
    }
    const result = await saveNewVideo(payload);
    if (result.ok) {
      onSaved(result.video);
      return { ok: true };
    }
    return { ok: false, message: result.message };
  }

  async function handleRegenerate(field: VideoPreviewField, instruction: string) {
    const result = await regenerateNewVideoFieldPreview(
      fullMetadata,
      field as 'summary' | 'category' | 'tags',
      instruction,
    );
    if (!result.ok) throw new Error(result.message);
    return result.value;
  }

  async function handleRegenerateAll(instruction: string): Promise<RegenerateVideoAllCandidate> {
    const result = await regenerateNewVideoAllPreview(fullMetadata, instruction);
    if (!result.ok) throw new Error(result.message);
    return {
      values: result.newValues as RegenerateVideoAllCandidate['values'],
      errors: result.errors,
    };
  }

  async function handleAiEdit(field: VideoPreviewField, instruction: string) {
    return handleRegenerate(field, instruction);
  }
</script>

{#if !ready}
  <div class="preview-loading" role="status" aria-busy="true">
    <img class="preview-thumb" src={metadata.thumbnailUrl} alt="" />
    <div class="preview-copy">
      <strong>{metadata.title}</strong>
      <span>{metadata.channelName} · {formatDuration(metadata.durationSeconds)}</span>
      <p>Preparing the save preview…</p>
    </div>
  </div>
{:else}
  <div class="notice-slot">
    {#if notice}
      <div class="notice" role="status">{notice}</div>
    {/if}
  </div>
  <VideoPreviewModal
    video={stub}
    entryId={null}
    mode="new-full"
    {collections}
    onCreateCollection={handleCreateCollection}
    onSave={handleSave}
    {onDiscard}
    onRegenerate={handleRegenerate}
    onRegenerateAll={handleRegenerateAll}
    onAiEdit={handleAiEdit}
  />
{/if}

<style>
  .preview-loading {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    min-height: 100%;
    padding: 16px;
    color: var(--muted, #6b7280);
    font-size: 14px;
  }

  .preview-thumb {
    width: 120px;
    flex: 0 0 120px;
    border-radius: 8px;
    background: var(--color-surface-strong, #e5e7eb);
    object-fit: cover;
  }

  .preview-copy {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }

  .preview-copy strong {
    color: var(--color-text);
    font-size: 14px;
  }

  .preview-copy span {
    font-size: 12px;
  }

  .preview-copy p {
    margin: 8px 0 0;
  }

  .notice-slot {
    position: fixed;
    inset: 0 0 auto 0;
    z-index: 1000;
    padding: 10px;
    pointer-events: none;
  }

  .notice {
    max-width: 100%;
    margin: 0 auto;
    padding: 9px 12px;
    border: 1px solid var(--warning-border, #f2c14e);
    border-radius: 8px;
    background: var(--warning-bg, #fff8e1);
    color: var(--warning-text, #7a5b00);
    font-size: 12px;
    line-height: 1.35;
  }
</style>
