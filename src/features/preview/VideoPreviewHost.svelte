<script lang="ts">
  import VideoPreviewModal from './VideoPreviewModal.svelte';
  import {
    createCollection,
    loadCollections,
    type CollectionOption,
  } from '../video/api/collections';
  import {
    aiEditVideoFieldPreview,
    regenerateVideoAllPreview,
    regenerateVideoFieldPreview,
    updateVideoDetail,
  } from '../video/api/video';
  import type { VideoDetail, VideoDetailPatch } from '../video/model';
  import type { VideoPreviewField } from './session';

  type Props = {
    video: VideoDetail;
    mode: 'saved-full' | 'saved-targeted';
    targetField?: VideoPreviewField;
    actionKind?: 'regeneration' | 'ai-edit';
    collections: readonly (CollectionOption | string)[];
    onCreateCollection?: (name: string) => Promise<CollectionOption>;
    onSaved: (video: VideoDetail) => void;
    onDiscard: () => void;
    onClosed?: (saved: boolean) => void;
  };

  let {
    video,
    mode,
    targetField,
    actionKind,
    collections,
    onCreateCollection,
    onSaved,
    onDiscard,
    onClosed,
  }: Props = $props();

  const baseCollections = $derived(
    collections.map((collection) =>
      typeof collection === 'string' ? { id: collection, name: collection } : collection,
    ),
  );
  let remoteCollections = $state<CollectionOption[]>([]);
  let extraCollections = $state<CollectionOption[]>([]);

  const allCollections = $derived.by(() => {
    const result: CollectionOption[] = [];
    for (const collection of [...remoteCollections, ...baseCollections, ...extraCollections]) {
      if (!result.some((existing) => existing.id === collection.id)) {
        result.push(collection);
      }
    }
    return result;
  });

  $effect(() => {
    let cancelled = false;
    void loadCollections()
      .then((result) => {
        if (!cancelled && result.ok) remoteCollections = result.collections;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  });

  async function handleCreateCollection(name: string): Promise<CollectionOption> {
    const result = await createCollection(name);
    if (!result.ok) throw new Error(result.message);
    extraCollections = [result.collection, ...extraCollections];
    return result.collection;
  }

  async function handleSave(
    patch: VideoDetailPatch,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const result = await updateVideoDetail(video.id, patch);
    if (result.ok) {
      onSaved(result.video);
      return { ok: true };
    }
    return { ok: false, message: result.message };
  }

  async function handleRegenerate(field: VideoPreviewField, instruction: string) {
    const result = await regenerateVideoFieldPreview(
      video.id,
      field as 'summary' | 'category' | 'tags',
      instruction,
    );
    if (!result.ok) throw new Error(result.message);
    const value = result.value;
    return (Array.isArray(value) ? [...value] : value) as string | string[];
  }

  async function handleAiEdit(field: VideoPreviewField, instruction: string) {
    const result = await aiEditVideoFieldPreview(
      video.id,
      field as 'summary' | 'category' | 'tags',
      instruction,
    );
    if (!result.ok) throw new Error(result.message);
    const value = result.value;
    return (Array.isArray(value) ? [...value] : value) as string | string[];
  }

  async function handleRegenerateAll(instruction: string) {
    const result = await regenerateVideoAllPreview(video.id, instruction);
    if (!result.ok) throw new Error(result.message);
    return { values: result.newValues, errors: result.errors };
  }
</script>

<VideoPreviewModal
  {video}
  entryId={video.id}
  {mode}
  collections={allCollections}
  onCreateCollection={onCreateCollection ?? handleCreateCollection}
  onSave={handleSave}
  {onDiscard}
  {onClosed}
  onRegenerate={handleRegenerate}
  onRegenerateAll={handleRegenerateAll}
  onAiEdit={handleAiEdit}
  {targetField}
  {actionKind}
/>
