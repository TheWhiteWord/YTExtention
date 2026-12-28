<script lang="ts">
  import VideoPreviewModal from './VideoPreviewModal.svelte';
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
    collections: readonly string[];
    onSaved: (video: VideoDetail) => void;
    onDiscard: () => void;
    onClosed?: (saved: boolean) => void;
  };

  let { video, mode, targetField, actionKind, collections, onSaved, onDiscard, onClosed }: Props =
    $props();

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
  {collections}
  onSave={handleSave}
  {onDiscard}
  {onClosed}
  onRegenerate={handleRegenerate}
  onRegenerateAll={handleRegenerateAll}
  onAiEdit={handleAiEdit}
  {targetField}
  {actionKind}
/>
