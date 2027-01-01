<script lang="ts">
  import { onDestroy } from 'svelte';
  import PreviewLoadingOverlay from '../preview/PreviewLoadingOverlay.svelte';
  import {
    generateVideoInsights,
    subscribeAiProgress,
    type NewVideoInsights,
  } from '../video/api/newVideo';
  import { loadCollections } from '../video/api/collections';
  import type { SavableVideo } from '../chat/savableVideo';
  import {
    newVideoDraftKey,
    saveVideoDraft,
    type VideoDraft,
    type VideoSaveOptions,
  } from '../../shared/videoDraft';
  import { openVideoDraft } from '../../shared/openVideoEntry';

  type Props = {
    metadata: SavableVideo;
    options: VideoSaveOptions;
    onOpened: (key: string) => void;
  };

  let { metadata, options, onOpened }: Props = $props();

  let insights = $state<NewVideoInsights | null>(null);
  let transcript = $state<SavableVideo['transcript']>(null);
  let ready = $state(false);
  let notice = $state<string | null>(null);
  let stages = $state<string[]>([]);
  let unsubscribeAiProgress: (() => void) | null = null;

  onDestroy(() => {
    // The panel can close mid-preparation; never leave a bridge listener behind.
    unsubscribeAiProgress?.();
    unsubscribeAiProgress = null;
  });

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

  /**
   * The inline preview modal is gone: the result is written as a shared video
   * draft (chrome.storage.session) and the preview opens in a new window via
   * dist/video.html?draft=<key>, which owns editing, regenerating and saving.
   * Generation failures still open the window with null insights so the user
   * can edit manually and save; the notice explains why the fields are empty.
   */
  async function openDraftWindow(): Promise<void> {
    const key = newVideoDraftKey();
    const record: VideoDraft = {
      key,
      metadata: fullMetadata,
      transcript: transcript ?? metadata.transcript,
      sections: Array.isArray(insights?.sections) ? insights.sections : null,
      draft: {
        title: metadata.title,
        watchStatus: 'unwatched',
        collectionIds: options.collectionId ? [options.collectionId] : [],
        summary: insights?.summary ?? null,
        notes: null,
        category: insights?.category ?? null,
        tags: [...(insights?.tags ?? [])],
      },
      options,
      state: 'open',
      // saveVideoDraft restamps updatedAt on every write; the type requires
      // the field on the literal.
      updatedAt: Date.now(),
    };
    try {
      await saveVideoDraft(record);
    } catch (error) {
      notice = error instanceof Error ? error.message : 'Could not save the preview draft.';
      ready = true;
      return;
    }
    ready = true;
    openVideoDraft(key);
    onOpened(key);
  }

  async function loadInsightsAndOpenDraft() {
    notice = null;
    // AI stage labels stream in while generate-preview-insights runs; collect
    // them so the loading overlay can show progress as it happens.
    unsubscribeAiProgress = subscribeAiProgress((label) => {
      stages = [...stages, label];
    });
    try {
      const [collectionsResult, insightsResult] = await Promise.all([
        loadCollections(),
        generateVideoInsights(metadata, {
          depth: options.depth,
          direction: options.direction,
          instructions: options.instructions,
        }),
      ]);

      if (!collectionsResult.ok) {
        notice = `Collections unavailable: ${collectionsResult.message}`;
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
      // The draft window replaces the overlay once ready; stop collecting stages.
      unsubscribeAiProgress?.();
      unsubscribeAiProgress = null;
    }
    await openDraftWindow();
  }

  $effect(() => {
    void loadInsightsAndOpenDraft();
  });
</script>

{#if !ready}
  <PreviewLoadingOverlay
    title={metadata.title}
    meta="{metadata.channelName} · {formatDuration(metadata.durationSeconds)}"
    thumbnailUrl={metadata.thumbnailUrl}
    {stages}
  />
{:else if notice}
  <div class="notice-slot">
    <div class="notice" role="status">{notice}</div>
  </div>
{/if}

<style>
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
