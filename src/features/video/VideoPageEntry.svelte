<script lang="ts">
  import VideoPage from './VideoPage.svelte';
  import VideoDraftPreview from './VideoDraftPreview.svelte';
  import { loadLibraryVideos } from '../library/api/library';
  import {
    loadCollections,
    type CollectionOption,
    type LoadCollectionsResult,
  } from '../video/api/collections';
  import {
    initialVideoDetailState,
    loadVideoDetailState,
    type VideoDetailState,
  } from './state/video';
  import type { VideoDetail } from './model';

  const params = new URLSearchParams(window.location.search);
  const videoId = params.get('video') ?? '';
  const draftKey = params.get('draft') ?? '';
  const sampleMode = import.meta.env.DEV && params.has('sample');

  let detail: VideoDetailState = $state(
    sampleMode ? initialVideoDetailState : { status: 'loading' },
  );
  let retryToken = $state(0);
  let collectionOptions = $state<CollectionOption[]>([]);

  function collectionIdsFrom(videos: readonly { collectionIds: readonly string[] }[]): string[] {
    const seen: string[] = [];
    for (const video of videos) {
      for (const collectionId of video.collectionIds) {
        if (!seen.includes(collectionId)) {
          seen.push(collectionId);
        }
      }
    }
    return seen;
  }

  function collectionOptionsFromIds(ids: readonly string[]): CollectionOption[] {
    const result: CollectionOption[] = [];
    for (const id of ids) {
      if (!result.some((collection) => collection.id === id)) {
        result.push({ id, name: id });
      }
    }
    return result;
  }

  $effect(() => {
    // The draft branch renders VideoDraftPreview, which loads its own data.
    if (draftKey) return;
    if (sampleMode) {
      void import('../library/fixtures/sampleLibrary').then((module) => {
        collectionOptions = collectionOptionsFromIds(collectionIdsFrom(module.sampleLibraryVideos));
      });
      return;
    }

    let cancelled = false;
    const libraryPromise = loadLibraryVideos();
    const collectionsPromise: Promise<LoadCollectionsResult> = loadCollections().catch(() => ({
      ok: false,
      kind: 'not-connected',
      message: 'Collections are not available.',
    }));
    Promise.all([libraryPromise, collectionsPromise])
      .then(([libraryResult, collectionsResult]) => {
        if (cancelled || !libraryResult.ok) return;
        const byId = new Map(
          collectionsResult.ok
            ? collectionsResult.collections.map((collection) => [collection.id, collection])
            : [],
        );
        collectionOptions = collectionIdsFrom(libraryResult.response.items).map(
          (id) => byId.get(id) ?? { id, name: id },
        );
      })
      .catch(() => {
        collectionOptions = [];
      });
    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    // The draft branch renders VideoDraftPreview, which loads its own data.
    if (draftKey) return;
    if (sampleMode) {
      void import('./fixtures/sampleVideoDetails').then((module) => {
        const found = module.findSampleVideoDetail(videoId);
        detail = found ? { status: 'success', video: found } : { status: 'empty' };
      });
      return;
    }

    const token = retryToken;
    let cancelled = false;

    void loadVideoDetailState(videoId)
      .then((next) => {
        if (!cancelled && token === retryToken) {
          detail = next;
        }
      })
      .catch((error: unknown) => {
        if (!cancelled && token === retryToken) {
          detail = {
            status: 'error',
            message: error instanceof Error ? error.message : 'The video could not be loaded.',
            retryable: true,
          };
        }
      });

    return () => {
      cancelled = true;
    };
  });

  function retry() {
    detail = { status: 'loading' };
    retryToken += 1;
  }

  function updateVideo(video: VideoDetail) {
    detail = { status: 'success', video };
  }

  function handleDeleted(videoId: string, libraryHref: string) {
    const url = new window.URL(libraryHref, window.location.href);
    url.searchParams.set('deleted', videoId);
    window.location.assign(url.toString());
  }
</script>

{#if draftKey}
  <VideoDraftPreview {draftKey} />
{:else}
  <VideoPage
    {detail}
    {sampleMode}
    {collectionOptions}
    onRetry={retry}
    onUpdated={updateVideo}
    onDeleted={handleDeleted}
  />
{/if}
