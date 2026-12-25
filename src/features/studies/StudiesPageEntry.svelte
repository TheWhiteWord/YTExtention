<script lang="ts">
  import StudiesPage from './StudiesPage.svelte';
  import type { StudySummary } from './model';
  import type { StudiesState } from './state/studies';
  import { loadStudies } from './api/studies';

  const sampleMode =
    import.meta.env.DEV && new URLSearchParams(window.location.search).has('sample');

  let sampleStudies: readonly StudySummary[] = $state([]);
  let studiesState: StudiesState = $state({ status: 'loading' });
  let retryToken = $state(0);

  $effect(() => {
    if (sampleMode) {
      void import('./fixtures/sampleStudies').then((module) => {
        sampleStudies = module.sampleStudies;
        studiesState = {
          status: 'success',
          items: module.sampleStudies,
          total: module.sampleStudies.length,
        };
      });
      return;
    }

    const token = retryToken;
    let cancelled = false;

    void loadStudies()
      .then((result) => {
        if (cancelled || token !== retryToken) {
          return;
        }

        if (!result.ok) {
          studiesState =
            result.kind === 'not-connected'
              ? { status: 'not-connected', message: result.message }
              : { status: 'error', message: result.message, retryable: true };
          return;
        }

        studiesState =
          result.response.items.length === 0
            ? { status: 'empty' }
            : {
                status: 'success',
                items: result.response.items,
                total: result.response.total,
              };
      })
      .catch((error: unknown) => {
        if (cancelled || token !== retryToken) {
          return;
        }

        studiesState = {
          status: 'error',
          message: error instanceof Error ? error.message : 'The Studies list could not be loaded.',
          retryable: true,
        };
      });

    return () => {
      cancelled = true;
    };
  });

  function retry() {
    studiesState = { status: 'loading' };
    retryToken += 1;
  }
</script>

<StudiesPage state={studiesState} {sampleMode} {sampleStudies} onRetry={retry} />
