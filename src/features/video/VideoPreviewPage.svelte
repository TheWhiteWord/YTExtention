<script lang="ts">
  import NoticeSlot from '../../shared/ui/NoticeSlot.svelte';
  import VideoDetailView from './VideoDetailView.svelte';
  import VideoEditDialog from './VideoEditDialog.svelte';
  import type { VideoDetail, VideoDetailPatch } from './model';

  type SaveResult = { ok: true } | { ok: false; message: string };

  let {
    video,
    onCancel,
  }: {
    video: VideoDetail;
    onCancel: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let draft = $state(video);
  let editing = $state(false);
  let notice = $state<string | null>(null);

  async function updateSection(section: 'summary' | 'notes', value: string): Promise<{ ok: true }> {
    const next = value.trim() ? value : null;
    draft = section === 'summary' ? { ...draft, summary: next } : { ...draft, notes: next };
    notice = 'Preview updated.';
    return { ok: true };
  }

  async function saveDraft(patch: VideoDetailPatch): Promise<SaveResult> {
    draft = { ...draft, ...patch };
    notice = 'Preview updated.';
    return { ok: true };
  }

  function handleSave(): void {
    notice = 'Prototype: saving this preview is not wired yet.';
  }
</script>

<div class="video-preview">
  <NoticeSlot text={notice ?? ''} duration={2000} />

  <header class="preview-header">
    <div class="preview-actions">
      <button class="back-link" type="button" onclick={onCancel}>← Back</button>
      <span class="preview-badge">Preview · unsaved</span>
      <button class="action-button" type="button" onclick={() => (editing = true)}> Edit </button>
      <button class="save-button" type="button" onclick={handleSave}>Save</button>
    </div>
  </header>

  <VideoDetailView video={draft} onUpdateSection={updateSection} />

  {#if editing}
    <VideoEditDialog video={draft} onSave={saveDraft} onClose={() => (editing = false)} />
  {/if}
</div>

<style>
  .video-preview {
    min-height: 100vh;
    padding: 22px 28px 32px;
    background: #3f6668;
    color: #ffffff;
  }

  .preview-header {
    width: min(1200px, 100%);
    margin: 0 auto 16px;
  }

  .preview-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .back-link,
  .action-button,
  .save-button {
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
    cursor: pointer;
  }

  .back-link:hover,
  .action-button:hover {
    background: #dda596;
  }

  .save-button {
    background: #dda596;
  }

  .save-button:hover {
    background: #f3efe2;
  }

  .preview-badge {
    display: inline-flex;
    align-items: center;
    padding: 6px 10px;
    color: #1d2f30;
    font-size: 12px;
    font-weight: 700;
    background: #d9e7c5;
    border: 1px solid #1d2f30;
    border-radius: 999px;
  }

  @media (max-width: 620px) {
    .video-preview {
      padding: 16px;
    }
  }
</style>
