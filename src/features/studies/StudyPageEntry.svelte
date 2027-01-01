<script lang="ts">
  import StudyDetailPage from './StudyDetailPage.svelte';
  import StudyDraftPreview from './StudyDraftPreview.svelte';
  import type { StudyDetail } from './model';
  import { loadStudyDetail } from './api/studies';
  import type { StudyDetailState } from './state/study';

  const params = new URLSearchParams(window.location.search);
  const sampleMode = import.meta.env.DEV && params.has('sample');
  const studyId = params.get('study') ?? '';
  // Unsaved-study preview (design §4): the chat card opens ?draft=<key>.
  // Draft mode wins when both params are present.
  const draftMode = params.has('draft');
  const draftKey = params.get('draft') ?? '';

  let detailState: StudyDetailState = $state({ status: 'loading' });
  let retryToken = $state(0);

  $effect(() => {
    if (draftMode) return;

    if (sampleMode) {
      void import('./fixtures/sampleStudies').then((module) => {
        const detail: StudyDetail | null = module.sampleStudyDetails[studyId] ?? null;
        detailState = detail ? { status: 'success', study: detail } : { status: 'empty' };
      });
      return;
    }

    if (!studyId) {
      detailState = { status: 'error', message: 'A study id is required.', retryable: false };
      return;
    }

    const token = retryToken;
    let cancelled = false;

    void loadStudyDetail(studyId)
      .then((result) => {
        if (cancelled || token !== retryToken) {
          return;
        }

        if (!result.ok) {
          detailState =
            result.kind === 'not-connected'
              ? { status: 'not-connected', message: result.message }
              : { status: 'error', message: result.message, retryable: true };
          return;
        }

        detailState = { status: 'success', study: result.study };
      })
      .catch((error: unknown) => {
        if (cancelled || token !== retryToken) {
          return;
        }

        detailState = {
          status: 'error',
          message: error instanceof Error ? error.message : 'The study could not be loaded.',
          retryable: true,
        };
      });

    return () => {
      cancelled = true;
    };
  });

  function retry() {
    if (sampleMode) return;
    detailState = { status: 'loading' };
    retryToken += 1;
  }
</script>

{#if draftMode}
  <StudyDraftPreview {draftKey} />
{:else}
  <StudyDetailPage studyState={detailState} {sampleMode} onRetry={retry} />
{/if}
