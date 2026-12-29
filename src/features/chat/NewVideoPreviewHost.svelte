<script lang="ts">
  import type { VideoDetail } from '../video/model';
  import VideoPreviewModal from '../preview/VideoPreviewModal.svelte';
  import type { VideoDraft, VideoPreviewField } from '../preview/session';
  import {
    buildNewVideoSaveData,
    generateVideoInsights,
    regenerateNewVideoAllPreview,
    regenerateNewVideoFieldPreview,
    saveNewVideo,
    type NewVideoInsights,
  } from '../video/api/newVideo';
  import type { RegenerateVideoAllCandidate } from '../video/api/video';
  import { loadCollections, type CollectionOption } from '../video/api/collections';
  import type { SavableVideo } from '../chat/savableVideo';

  type Props = {
    metadata: SavableVideo;
    onSaved: (video: VideoDetail) => void;
    onDiscard: () => void;
  };

  let { metadata, onSaved, onDiscard }: Props = $props();

  let collections = $state<CollectionOption[]>([]);
  let insights = $state<NewVideoInsights | null>(null);
  let ready = $state(false);
  let notice = $state<string | null>(null);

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
    const payload = buildNewVideoSaveData(metadata, draft);
    const result = await saveNewVideo(payload);
    if (result.ok) {
      onSaved(result.video);
      return { ok: true };
    }
    return { ok: false, message: result.message };
  }

  async function handleRegenerate(field: VideoPreviewField, instruction: string) {
    const result = await regenerateNewVideoFieldPreview(
      metadata,
      field as 'summary' | 'category' | 'tags',
      instruction,
    );
    if (!result.ok) throw new Error(result.message);
    return result.value;
  }

  async function handleRegenerateAll(instruction: string): Promise<RegenerateVideoAllCandidate> {
    const result = await regenerateNewVideoAllPreview(metadata, instruction);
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
  <div class="preview-loading" role="status">Preparing new-entry preview…</div>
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
    collections={collections.map((collection) => collection.id)}
    onSave={handleSave}
    {onDiscard}
    onRegenerate={handleRegenerate}
    onRegenerateAll={handleRegenerateAll}
    onAiEdit={handleAiEdit}
  />
{/if}

<style>
  .preview-loading {
    display: grid;
    place-items: center;
    min-height: 100%;
    color: var(--muted, #6b7280);
    font-size: 14px;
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
