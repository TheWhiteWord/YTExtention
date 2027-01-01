<script lang="ts">
  import type { SavableVideo } from './savableVideo';
  import type { CollectionOption } from '../video/api/collections';
  import {
    SUMMARY_DEPTHS,
    SUMMARY_DEPTH_LABELS,
    directionLabel,
    type SummaryDepth,
  } from '../settings/preferencesModel';
  import type { VideoSaveOptions } from '../../shared/videoDraft';

  let {
    video = null,
    notice = '',
    onSaveVideo,
    onOpenSavedEntry,
    onUpdateVideo,
    updateVideoPending = false,
    collections = [],
    collectionId = null,
    depth = 'standard',
    availableDirections = [],
    direction = null,
    instructions = '',
    onCollectionChange,
    onCreateCollection,
    onDepthChange,
    onDirectionChange,
    onInstructionsChange,
    onReopenPreview,
  }: {
    video?: SavableVideo | null;
    notice?: string;
    onSaveVideo: (video: SavableVideo, options: VideoSaveOptions) => void;
    onOpenSavedEntry: (video: SavableVideo) => void;
    onUpdateVideo: (video: SavableVideo) => void;
    updateVideoPending?: boolean;
    collections?: CollectionOption[];
    collectionId?: string | null;
    depth?: SummaryDepth;
    availableDirections?: readonly string[];
    direction?: string | null;
    instructions?: string;
    onCollectionChange?: (id: string | null) => void;
    onCreateCollection?: (name: string) => Promise<string | null>;
    onDepthChange?: (depth: SummaryDepth) => void;
    onDirectionChange?: (direction: string | null) => void;
    onInstructionsChange?: (instructions: string) => void;
    onReopenPreview?: (() => void) | undefined;
  } = $props();

  // Inline create-new collection state; the list itself is owned by the
  // parent, which returns the new id for us to select.
  let newCollectionOpen = $state(false);
  let newCollectionName = $state('');
  let creatingCollection = $state(false);
  let collectionError = $state<string | null>(null);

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

  function handleCollectionSelect(value: string): void {
    if (value === '__new__') {
      newCollectionOpen = true;
      newCollectionName = '';
      collectionError = null;
      return;
    }
    newCollectionOpen = false;
    onCollectionChange?.(value || null);
  }

  async function createNewCollection(): Promise<void> {
    if (!onCreateCollection || creatingCollection) return;
    const name = newCollectionName.trim();
    if (!name) {
      collectionError = 'Enter a collection name.';
      return;
    }
    creatingCollection = true;
    collectionError = null;
    try {
      const id = await onCreateCollection(name);
      if (!id) {
        collectionError = 'Could not create the collection.';
        return;
      }
      newCollectionOpen = false;
      newCollectionName = '';
      onCollectionChange?.(id);
    } catch (caught) {
      collectionError =
        caught instanceof Error ? caught.message : 'Could not create the collection.';
    } finally {
      creatingCollection = false;
    }
  }

  function currentSaveOptions(): VideoSaveOptions {
    return { collectionId, depth, direction, instructions };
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
      {#if !video.saved}
        <!-- Pre-save decisions: they steer the generation that runs on Save
             and seed the shared draft the preview window edits. -->
        <div class="detect-fields">
          <label class="detect-field">
            <span class="detect-field-label">Collection</span>
            {#if newCollectionOpen}
              <span class="inline-collection">
                <input
                  aria-label="New collection name"
                  placeholder="Collection name"
                  bind:value={newCollectionName}
                  onkeydown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void createNewCollection();
                    } else if (event.key === 'Escape') {
                      newCollectionOpen = false;
                      newCollectionName = '';
                      collectionError = null;
                    }
                  }}
                />
                <button
                  type="button"
                  onclick={() => void createNewCollection()}
                  disabled={creatingCollection}
                >
                  {creatingCollection ? 'Creating…' : 'Create'}
                </button>
              </span>
              {#if collectionError}
                <p class="field-error">{collectionError}</p>
              {/if}
            {:else}
              <select
                value={collectionId ?? ''}
                onchange={(event) => handleCollectionSelect(event.currentTarget.value)}
              >
                <option value="">Choose a collection…</option>
                {#each collections as collection (collection.id)}
                  <option value={collection.id}>{collection.name}</option>
                {/each}
                {#if onCreateCollection}
                  <option value="__new__">New collection…</option>
                {/if}
              </select>
            {/if}
          </label>

          <label class="detect-field">
            <span class="detect-field-label">Depth</span>
            <select
              value={depth}
              onchange={(event) => onDepthChange?.(event.currentTarget.value as SummaryDepth)}
            >
              {#each SUMMARY_DEPTHS as option (option)}
                <option value={option}>{SUMMARY_DEPTH_LABELS[option]}</option>
              {/each}
            </select>
          </label>

          <label class="detect-field">
            <span class="detect-field-label">Direction</span>
            <select
              value={direction ?? ''}
              onchange={(event) => onDirectionChange?.(event.currentTarget.value || null)}
            >
              <option value="">No direction</option>
              {#each availableDirections as option (option)}
                <option value={option}>{directionLabel(option)}</option>
              {/each}
            </select>
          </label>

          <label class="detect-field">
            <span class="detect-field-label">Instructions</span>
            <textarea
              value={instructions}
              placeholder="Optional instructions for the AI…"
              rows={2}
              oninput={(event) => onInstructionsChange?.(event.currentTarget.value)}></textarea>
          </label>
        </div>
      {/if}
      <div class="detect-actions">
        {#if video.saved}
          <button type="button" onclick={() => onOpenSavedEntry(video)}>Open saved entry</button>
          <button type="button" onclick={() => onUpdateVideo(video)} disabled={updateVideoPending}>
            {updateVideoPending ? 'Loading…' : 'Update video'}
          </button>
        {:else}
          <button
            type="button"
            class="primary"
            onclick={() => onSaveVideo(video, currentSaveOptions())}
            disabled={!collectionId}
          >
            Save video
          </button>
          {#if onReopenPreview}
            <button type="button" onclick={() => onReopenPreview()}>Reopen preview</button>
          {/if}
        {/if}
      </div>
      {#if !video.saved && !collectionId}
        <p class="field-hint">Choose a collection to save into</p>
      {/if}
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

  .detect-fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: 100%;
    margin-top: var(--space-2);
    text-align: left;
  }

  .detect-field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
  }

  .detect-field select,
  .detect-field textarea,
  .inline-collection input {
    width: 100%;
    padding: 6px 8px;
    font: inherit;
    font-weight: normal;
    color: var(--color-text);
    background: var(--color-surface);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
  }

  .detect-field textarea {
    resize: vertical;
  }

  .inline-collection {
    display: flex;
    gap: var(--space-1);
  }

  .inline-collection button {
    flex-shrink: 0;
    padding: 6px 10px;
    font: inherit;
    font-weight: var(--font-weight-bold);
    color: var(--color-text);
    background: var(--color-surface);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .inline-collection button:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .field-error {
    margin: 0;
    font-size: var(--font-size-xs, 12px);
    font-weight: normal;
    color: var(--error-text, #8a1f1f);
  }

  .field-hint {
    margin: 0;
    font-size: var(--font-size-xs, 12px);
    color: var(--color-muted);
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
