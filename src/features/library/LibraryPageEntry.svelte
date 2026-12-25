<script lang="ts">
  import LibraryPage from './LibraryPage.svelte';
  import type { LibraryVideo } from './model';
  import { initialLibraryState, loadLibraryState, type LibraryState } from './state/library';

  const sampleMode =
    import.meta.env.DEV && new URLSearchParams(window.location.search).has('sample');
  const deletedId = new URLSearchParams(window.location.search).get('deleted') ?? '';

  let sampleVideos: readonly LibraryVideo[] = $state([]);
  let libraryState: LibraryState = $state(sampleMode ? initialLibraryState : { status: 'loading' });
  let retryToken = $state(0);

  $effect(() => {
    if (sampleMode) {
      void import('./fixtures/sampleLibrary').then((module) => {
        sampleVideos = module.sampleLibraryVideos;
      });
      return;
    }

    const token = retryToken;
    let cancelled = false;

    void loadLibraryState()
      .then((next) => {
        if (!cancelled && token === retryToken) {
          libraryState = next;
        }
      })
      .catch((error: unknown) => {
        if (!cancelled && token === retryToken) {
          libraryState = {
            status: 'error',
            message: error instanceof Error ? error.message : 'The Library could not be loaded.',
            retryable: true,
          };
        }
      });

    return () => {
      cancelled = true;
    };
  });

  function retry() {
    libraryState = { status: 'loading' };
    retryToken += 1;
  }
</script>

<LibraryPage state={libraryState} {sampleMode} {sampleVideos} onRetry={retry} {deletedId} />
