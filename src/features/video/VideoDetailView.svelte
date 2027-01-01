<script lang="ts">
  import type { VideoDetail } from './model';
  import type { CollectionOption } from './api/collections';
  import EditableDetailSection from './EditableDetailSection.svelte';
  import Icon from '../../shared/ui/Icon.svelte';
  import { formatDuration, watchStatusLabel } from '../library/format';

  type SectionId = 'summary' | 'notes';
  type SectionSaveResult = { ok: true } | { ok: false; message: string };

  let {
    video,
    collectionOptions = [],
    onUpdateSection,
    onEdit,
    onDelete,
    onPreview,
    aiEditableSections = [],
    onAiEditSection,
  }: {
    video: VideoDetail;
    collectionOptions?: readonly CollectionOption[];
    onUpdateSection: (section: SectionId, value: string) => Promise<SectionSaveResult>;
    onEdit?: () => void;
    onDelete?: () => void;
    onPreview?: () => void;
    /** Draft page only: sections that show the AI-edit affordance. */
    aiEditableSections?: readonly SectionId[];
    /** Draft page only: returns the revised text, or null when the AI edit failed. */
    onAiEditSection?:
      ((section: SectionId, instruction: string) => Promise<string | null>) | undefined;
  } = $props();

  const collectionNames = $derived(
    new Map(collectionOptions.map((collection) => [collection.id, collection.name])),
  );
  const primaryCollection = $derived(
    video.collectionIds[0]
      ? (collectionNames.get(video.collectionIds[0]) ?? video.collectionIds[0])
      : null,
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
      <div class="detail-heading-top">
        <h1>{video.title}</h1>
        <div class="detail-actions" aria-label="Video details actions">
          {#if onPreview}
            <button
              class="detail-action-button detail-action-button--text"
              type="button"
              onclick={onPreview}
              aria-label="Open preview form"
              title="Open preview form"
            >
              Preview form
            </button>
          {/if}
          {#if onEdit}
            <button
              class="detail-action-button"
              type="button"
              onclick={onEdit}
              aria-label="Edit video"
              title="Edit video"
            >
              <Icon name="edit" size={18} />
            </button>
          {/if}
          {#if onDelete}
            <button
              class="detail-action-button"
              type="button"
              onclick={onDelete}
              aria-label="Delete video"
              title="Delete video"
            >
              <Icon name="remove" size={18} />
            </button>
          {/if}
        </div>
      </div>
      <p class="detail-subtitle">
        {video.channelName} · {formatDuration(video.durationSeconds)} ·
        {watchStatusLabel(video.watchStatus)}
      </p>

      <div class="detail-classification" aria-label="Video classification">
        {#if primaryCollection}
          <div class="detail-classification-row">
            <span class="detail-chip">{primaryCollection}</span>
          </div>
        {/if}
        {#if video.category}
          <div class="detail-classification-row">
            <span class="detail-chip">{video.category}</span>
          </div>
        {/if}
        {#if video.tags.length > 0}
          <div class="detail-classification-row">
            <div class="detail-chip-row">
              {#each video.tags as tag, index (index)}
                <span class="detail-chip">{tag}</span>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>
  </section>

  <section class="detail-grid">
    <EditableDetailSection
      id="summary"
      title="Summary"
      value={video.summary}
      emptyLabel="No summary yet."
      rows={5}
      onSave={(value) => onUpdateSection('summary', value)}
      aiEditable={aiEditableSections.includes('summary')}
      onAiEdit={onAiEditSection
        ? (instruction) => onAiEditSection('summary', instruction)
        : undefined}
    />

    <EditableDetailSection
      id="notes"
      title="My notes"
      value={video.notes}
      emptyLabel="No notes yet."
      rows={6}
      onSave={(value) => onUpdateSection('notes', value)}
      aiEditable={aiEditableSections.includes('notes')}
      onAiEdit={onAiEditSection
        ? (instruction) => onAiEditSection('notes', instruction)
        : undefined}
    />

    <div class="detail-card detail-card--wide">
      <div class="detail-study-head">
        <h2>
          {video.studies.length === 1
            ? 'Used in 1 study'
            : `Used in ${video.studies.length} studies`}
        </h2>
        {#if video.studies.length === 1}
          <span class="study-pill">{video.studies[0]?.title}</span>
        {/if}
      </div>
      {#if video.studies.length > 1}
        <ul class="study-list">
          {#each video.studies as study (study.id)}
            <li><span class="study-pill">{study.title}</span></li>
          {/each}
        </ul>
      {:else if video.studies.length === 0}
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

  .detail-heading-top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
  }

  .detail-heading-top h1 {
    flex: 1 1 220px;
  }

  .detail-actions {
    display: flex;
    flex: none;
    gap: 6px;
  }

  .detail-action-button {
    display: inline-grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
  }

  .detail-action-button:hover {
    background: #dda596;
  }

  .detail-action-button--text {
    width: auto;
    height: auto;
    padding: 0 10px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 800;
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

  .detail-classification {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 8px;
  }

  .detail-classification-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .detail-chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .detail-chip {
    padding: 4px 10px;
    color: #1d2f30;
    font-size: 13px;
    font-weight: 700;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .detail-grid {
    grid-template-columns: 1fr;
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

  .detail-study-head {
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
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
