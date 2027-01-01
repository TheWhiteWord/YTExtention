<script lang="ts">
  import type { StudyDetail } from './model';
  import StudyContentView from './StudyContentView.svelte';
  import StudySourceCard from './StudySourceCard.svelte';
  import Icon from '../../shared/ui/Icon.svelte';

  let {
    study,
    onEdit,
    versionLabel,
    emptySourcesNote,
    editable = false,
    onSaveContent,
    aiEditable = false,
    onAiEdit,
  }: {
    study: StudyDetail;
    onEdit?: () => void;
    /** Draft previews have no version number; show an honest label instead. */
    versionLabel?: string;
    /** Draft previews only know source ids, not source-card metadata. */
    emptySourcesNote?: string;
    /** Content section: manual edit (saved studies and the unsaved draft). */
    editable?: boolean;
    onSaveContent?: ((content: string) => Promise<boolean> | boolean) | undefined;
    /** Content section: AI edit (unsaved draft only). */
    aiEditable?: boolean;
    onAiEdit?: ((instruction: string) => Promise<string | null>) | undefined;
  } = $props();

  const categoryTag = $derived(study.category?.trim() ? study.category : null);

  const createdLabel = $derived(formatDate(study.createdAt));
  const updatedLabel = $derived(formatDate(study.updatedAt));

  const sourceCount = $derived(
    `${study.sourceCount} ${study.sourceCount === 1 ? 'source' : 'sources'}`,
  );

  function formatDate(value: string | null): string {
    if (!value) return 'Not available';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Not available'
      : date.toLocaleString('en-GB', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
  }
</script>

<article class="study-detail">
  <header class="detail-header">
    <div class="detail-header-top">
      <p class="eyebrow">Study</p>
      {#if onEdit}
        <button class="detail-edit-button" type="button" aria-label="Edit study" onclick={onEdit}>
          <Icon name="edit" size={18} />
        </button>
      {/if}
    </div>
    <h1>{study.title}</h1>
    {#if categoryTag}
      <div class="detail-meta-line">
        <span class="detail-tag">{categoryTag}</span>
      </div>
    {/if}
    {#if study.tags.length > 0}
      <div class="detail-meta-line">
        {#each study.tags as tag (tag)}
          <span class="detail-tag">{tag}</span>
        {/each}
      </div>
    {/if}
  </header>

  <section class="detail-content" aria-labelledby="study-content-title">
    <h2 id="study-content-title">Content</h2>
    <StudyContentView content={study.content} {editable} {onSaveContent} {aiEditable} {onAiEdit} />
  </section>

  <section class="detail-sources" aria-labelledby="study-sources-title">
    <div class="section-heading">
      <h2 id="study-sources-title">Source videos</h2>
      <span>{sourceCount}</span>
    </div>

    {#if study.sources.length === 0}
      <p class="empty">{emptySourcesNote ?? 'No sources are linked to this study.'}</p>
    {:else}
      <div class="source-grid">
        {#each study.sources as source (source.youtubeId)}
          <StudySourceCard {source} />
        {/each}
      </div>
    {/if}
  </section>

  <footer class="detail-footer">
    <p class="meta-primary">
      <span class="meta-label">Version</span>
      <span class="meta-value">{versionLabel ?? `v${study.version}`}</span>
    </p>
    <div class="meta-secondary">
      <p class="meta-item">
        <span class="meta-label">Created</span>
        <span class="meta-value">{createdLabel}</span>
      </p>
      <p class="meta-item">
        <span class="meta-label">Updated</span>
        <span class="meta-value">{updatedLabel}</span>
      </p>
    </div>
  </footer>
</article>

<style>
  .study-detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    max-width: 960px;
    margin: 0 auto;
    padding: var(--space-5) var(--space-5) var(--space-7);
  }

  .detail-header {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-5);
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .detail-header-top {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .detail-edit-button {
    display: inline-grid;
    width: 34px;
    height: 34px;
    place-items: center;
    padding: 0;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 50%;
    cursor: pointer;
  }

  .detail-edit-button:hover {
    background: #dda596;
  }

  .eyebrow {
    margin: 0;
    color: #566666;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .detail-header h1 {
    margin: 0;
    color: #1d2f30;
    font-size: 30px;
    line-height: 1.15;
  }

  .detail-tag {
    display: inline-flex;
    align-items: center;
    padding: 4px 10px;
    color: #1d2f30;
    font-size: var(--font-size-sm);
    font-weight: 700;
    background: #e4ded0;
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }

  .detail-content,
  .detail-sources {
    padding: var(--space-5);
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .detail-content h2,
  .detail-sources h2 {
    margin: 0 0 var(--space-3);
    color: #1d2f30;
    font-size: 20px;
    line-height: 1.3;
  }

  .section-heading {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: baseline;
    justify-content: space-between;
  }

  .section-heading h2 {
    margin: 0;
  }

  .section-heading span {
    color: var(--color-muted);
    font-size: var(--font-size-sm);
  }

  .source-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 10px;
  }

  .detail-meta-line {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .empty {
    margin: 0;
    color: var(--color-muted);
  }

  .detail-footer {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    align-items: baseline;
    justify-content: space-between;
    padding: 0 var(--space-1);
    color: #ffffff;
    font-size: 12px;
  }

  .meta-primary,
  .meta-secondary,
  .meta-item {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: baseline;
    margin: 0;
  }

  .meta-secondary {
    justify-content: flex-end;
  }

  .meta-label {
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.8;
  }

  .meta-value {
    overflow-wrap: anywhere;
  }
</style>
