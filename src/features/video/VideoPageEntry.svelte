<script lang="ts">
  import VideoPage from './VideoPage.svelte';
  import { loadLibraryVideos } from '../library/api/library';
  import {
    initialVideoDetailState,
    loadVideoDetailState,
    type VideoDetailState,
  } from './state/video';
  import type { VideoDetail } from './model';

  const params = new URLSearchParams(window.location.search);
  const videoId = params.get('video') ?? '';
  const sampleMode = import.meta.env.DEV && params.has('sample');

  let detail: VideoDetailState = $state(
    sampleMode ? initialVideoDetailState : { status: 'loading' },
  );
  let retryToken = $state(0);
  let collectionOptions = $state<string[]>([]);

  function collectionOptionsFrom(
    videos: readonly { collectionIds: readonly string[] }[],
  ): string[] {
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

  $effect(() => {
    if (sampleMode) {
      void import('../library/fixtures/sampleLibrary').then((module) => {
        collectionOptions = collectionOptionsFrom(module.sampleLibraryVideos);
      });
      return;
    }

    let cancelled = false;
    void loadLibraryVideos()
      .then((result) => {
        if (!cancelled && result.ok) {
          collectionOptions = collectionOptionsFrom(result.response.items);
        }
      })
      .catch(() => {
        collectionOptions = [];
      });
    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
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

<VideoPage
  {detail}
  {sampleMode}
  {collectionOptions}
  onRetry={retry}
  onUpdated={updateVideo}
  onDeleted={handleDeleted}
/>
