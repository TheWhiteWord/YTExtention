<script lang="ts">
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import NoticeSlot from '../../shared/ui/NoticeSlot.svelte';
  import StudyDetailView from './StudyDetailView.svelte';
  import StudyEditDialog from './StudyEditDialog.svelte';
  import { updateStudy } from './api/studies';
  import type { StudyDetail, StudyDetailPatch } from './model';
  import type { StudyDetailState } from './state/study';

  let {
    studyState,
    sampleMode,
    onRetry,
  }: {
    studyState: StudyDetailState;
    sampleMode: boolean;
    onRetry: () => void;
  } = $props();

  const studiesHref = $derived(sampleMode ? './studies.html?sample=library' : './studies.html');

  let currentStudy = $state<StudyDetail | null>(null);
  let editing = $state(false);
  let notice = $state('');
  let noticeTone = $state<'success' | 'error'>('success');

  $effect(() => {
    if (studyState.status === 'success') {
      currentStudy = studyState.study;
    }
  });

  const study = $derived(
    currentStudy ?? (studyState.status === 'success' ? studyState.study : null),
  );

  async function handleSave(
    patch: StudyDetailPatch,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!currentStudy) {
      return { ok: false, message: 'The study is not available.' };
    }

    const result = await updateStudy(currentStudy.id, patch);
    if (!result.ok) {
      // Honest failure: keep the old values and surface the real error.
      noticeTone = 'error';
      notice = result.message;
      return { ok: false, message: result.message };
    }

    currentStudy = result.study;
    noticeTone = 'success';
    notice = 'Study updated.';
    return { ok: true };
  }

  // Inline content edit (pencil on the content section): a content change
  // bumps the study version backend-side (locked rule).
  async function handleSaveContent(content: string): Promise<boolean> {
    if (!currentStudy) {
      noticeTone = 'error';
      notice = 'The study is not available.';
      return false;
    }

    const result = await updateStudy(currentStudy.id, { content });
    if (!result.ok) {
      // Honest failure: the editor stays open and surfaces the real error.
      noticeTone = 'error';
      notice = result.message;
      return false;
    }

    currentStudy = result.study;
    noticeTone = 'success';
    notice = 'Study updated.';
    return true;
  }
</script>

<div class="study-page">
  <header class="study-header">
    <a class="back-link" href={studiesHref}>← Studies</a>
    <p class="eyebrow">YouTube Knowledge Shelf</p>
  </header>

  <main class="study-main">
    <NoticeSlot text={notice} tone={noticeTone} duration={2000} />

    {#if sampleMode}
      {#if studyState.status === 'success'}
        {#if study}
          <StudyDetailView
            {study}
            onEdit={() => (editing = true)}
            editable
            onSaveContent={handleSaveContent}
          />
          {#if editing}
            <StudyEditDialog {study} onSave={handleSave} onClose={() => (editing = false)} />
          {/if}
        {:else}
          <StatePanel
            state="error"
            title="Study could not be loaded"
            description="The study data is missing."
          />
        {/if}
      {:else if studyState.status === 'empty'}
        <StatePanel
          state="empty"
          title="Study not found"
          description="The design sample does not include a study with that id."
        />
      {:else}
        <StatePanel
          state="loading"
          title="Loading study"
          description="Preparing the design sample."
        />
      {/if}
    {:else if studyState.status === 'idle' || studyState.status === 'loading'}
      <StatePanel
        state="loading"
        title="Loading study"
        description="Please wait while the study loads."
      />
    {:else if studyState.status === 'not-connected'}
      <StatePanel
        state="not-connected"
        title="Study not connected"
        description={studyState.message}
        actionLabel="Retry"
        onAction={onRetry}
      />
    {:else if studyState.status === 'success'}
      {#if study}
        <StudyDetailView
          {study}
          onEdit={() => (editing = true)}
          editable
          onSaveContent={handleSaveContent}
        />
        {#if editing}
          <StudyEditDialog {study} onSave={handleSave} onClose={() => (editing = false)} />
        {/if}
      {:else}
        <StatePanel
          state="error"
          title="Study could not be loaded"
          description="The study data is missing."
        />
      {/if}
    {:else if studyState.status === 'error'}
      {#if studyState.retryable}
        <StatePanel
          state="error"
          title="Something went wrong"
          description={studyState.message}
          actionLabel="Retry"
          onAction={onRetry}
        />
      {:else}
        <StatePanel state="error" title="Something went wrong" description={studyState.message} />
      {/if}
    {:else if studyState.status === 'empty'}
      <StatePanel
        state="empty"
        title="Study not found"
        description="This study is not available."
      />
    {:else}
      <StatePanel
        state="error"
        title="Study could not be loaded"
        description="The study state was unexpected. Reload the page to try again."
      />
    {/if}
  </main>
</div>

<style>
  .study-page {
    min-height: 100vh;
    background: #3f6668;
    color: #ffffff;
  }

  .study-header {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: var(--space-5) var(--space-5) var(--space-4);
  }

  .back-link {
    padding: 8px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    text-decoration: none;
    background: #f3efe2;
    border: 2px solid #1d2f30;
    border-radius: 999px;
  }

  .back-link:hover {
    color: #1d2f30;
  }

  .eyebrow {
    margin: 0;
    color: #ffffff;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
  }

  .study-main {
    width: min(1200px, 100%);
    margin: 0 auto;
    padding: 0 var(--space-5) var(--space-8);
  }

  @media (max-width: 620px) {
    .study-header {
      padding: var(--space-4) var(--space-3) var(--space-3);
    }

    .study-main {
      padding: 0 var(--space-3) var(--space-6);
    }
  }
</style>
