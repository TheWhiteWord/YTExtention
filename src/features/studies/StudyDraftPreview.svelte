<script lang="ts">
  import { onMount } from 'svelte';
  import NoticeSlot from '../../shared/ui/NoticeSlot.svelte';
  import StatePanel from '../../shared/ui/StatePanel.svelte';
  import {
    loadStudyDraftPolled,
    onStudyDraftsChanged,
    updateStudyDraft,
    type StudyDraft,
  } from '../../shared/studyDraft';
  import {
    buildChatContext,
    saveStudy,
    sendAgentCommand,
    type ChatContextItem,
    type SaveStudyRequest,
  } from '../chat/api/chat';
  import { previewStudyAiEdit } from './api/studies';
  import type { StudyDetail } from './model';
  import StudyDetailView from './StudyDetailView.svelte';

  let { draftKey }: { draftKey: string } = $props();

  type PendingAction = 'save' | 'dismiss' | 'regenerate';

  let draft = $state<StudyDraft | null>(null);
  let loadState = $state<'loading' | 'ready' | 'missing'>('loading');
  let pending = $state<PendingAction | null>(null);
  let progressLabel = $state('');
  let instructions = $state('');
  let instructionsOpen = $state(false);
  let notice = $state('');
  let noticeTone = $state<'success' | 'error'>('success');

  onMount(() => {
    let cancelled = false;
    // Polled load: the tab can open a beat before the panel's draft write
    // lands (especially when the write is routed through the background).
    void loadStudyDraftPolled(draftKey).then((loaded) => {
      if (cancelled) return;
      if (!loaded) {
        loadState = 'missing';
        return;
      }
      draft = loaded;
      instructions = loaded.instructions ?? '';
      loadState = 'ready';
    });

    // The chat card (or another tab) mirrors draft writes through
    // chrome.storage.session; re-render whenever this draft changes.
    const unsubscribe = onStudyDraftsChanged((updated, key) => {
      if (key !== draftKey || !updated) return;
      draft = updated;
    });

    // Auto-discard: if the tab goes away while the draft is still open, mark
    // it dismissed best-effort (no await — the page is unloading) so no stale
    // open preview survives.
    const handlePageHide = () => {
      const current = draft;
      if (current && current.state === 'open') {
        void updateStudyDraft(current.key, { state: 'dismissed' });
      }
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('pagehide', handlePageHide);
    };
  });

  // A draft is not a persisted study: synthesize the StudyDetail shape the
  // shared view renders, with honest empty metadata. The version number is
  // never shown — the footer label is overridden with 'draft'. The header
  // shows the draft's own category/tags (refreshed by Regenerate).
  const study = $derived<StudyDetail | null>(
    draft
      ? {
          id: draft.key,
          title: draft.title,
          content: draft.content,
          category: draft.category ?? null,
          tags: draft.tags ?? [],
          sourceVideoIds: draft.sourceIds,
          sources: [],
          sourceCount: draft.sourceIds.length,
          createdAt: null,
          updatedAt: new Date(draft.updatedAt).toISOString(),
          version: 0,
        }
      : null,
  );

  const view = $derived(draft && study ? { draft, study } : null);
  const busy = $derived(pending !== null);
  const draftState = $derived(view?.draft.state ?? 'open');
  const savedStudyId = $derived(view?.draft.studyId ?? null);

  const emptySourcesNote = $derived(
    draft && draft.sourceIds.length > 0
      ? 'Source details appear here once the study is saved.'
      : 'No sources are linked to this draft.',
  );

  function navigateToStudy(studyId: string): void {
    const chromeRef = (
      globalThis as {
        chrome?: {
          runtime?: { getURL?: (path: string) => string };
          tabs?: { update?: (options: { url: string }) => void };
        };
      }
    ).chrome;
    const query = `?study=${encodeURIComponent(studyId)}`;
    if (chromeRef?.runtime?.getURL && chromeRef.tabs?.update) {
      // Same-tab navigation inside the extension.
      chromeRef.tabs.update({ url: chromeRef.runtime.getURL(`dist/study.html${query}`) });
      return;
    }
    // Outside the extension (dev, plain web page) fall back to a plain navigation.
    window.location.search = query;
  }

  async function handleSave(): Promise<void> {
    const current = draft;
    if (!current || busy || current.state !== 'open') return;
    pending = 'save';
    notice = '';
    const request: SaveStudyRequest = {
      title: current.title,
      content: current.content,
      sourceVideoIds: [...current.sourceIds],
      // The draft carries the agent result's tags/category; forward them so
      // the saved study keeps them (saveStudy omits them when absent).
      tags: current.tags,
      category: current.category,
    };
    if (current.instructions) request.instructions = current.instructions;
    const result = await saveStudy(request);
    if (!result.ok) {
      // Honest failure: keep the draft open and surface the real error.
      noticeTone = 'error';
      notice = result.message;
      pending = null;
      return;
    }
    if (!result.studyId) {
      // Saved, but the background surfaced no id yet: stay put rather than
      // navigate nowhere, and say so.
      noticeTone = 'success';
      notice = result.message;
      pending = null;
      return;
    }
    await updateStudyDraft(current.key, { state: 'saved', studyId: result.studyId });
    draft = { ...current, state: 'saved', studyId: result.studyId };
    pending = null;
    navigateToStudy(result.studyId);
  }

  async function handleDismiss(): Promise<void> {
    const current = draft;
    if (!current || busy || current.state !== 'open') return;
    pending = 'dismiss';
    notice = '';
    await updateStudyDraft(current.key, { state: 'dismissed' });
    // Patch locally too: without chrome.storage (dev, tests) the change
    // subscription never fires, and the UI must still reflect the dismiss.
    draft = { ...current, state: 'dismissed' };
    pending = null;
    // The preview is a decision point: once the draft is marked dismissed,
    // send this tab back to the studies page rather than leaving it undecided.
    window.location.assign('./studies.html');
  }

  async function handleRegenerate(): Promise<void> {
    const current = draft;
    if (!current || busy || current.state !== 'open') return;
    pending = 'regenerate';
    notice = '';
    progressLabel = '';
    // Thin context refs by id; the backend resolves the full material.
    const items: ChatContextItem[] = current.sourceIds.map((id) => ({
      id,
      type: 'video',
      title: '',
    }));
    // The instructions box steers the re-run (backend: 'User directive:').
    const trimmed = instructions.trim();
    const result = await sendAgentCommand(
      current.command,
      buildChatContext({ items, messages: [] }),
      {
        onProgress: (event) => {
          progressLabel = event.label;
        },
      },
      trimmed.length > 0 ? trimmed : undefined,
    );
    if (!result.ok) {
      // Keep the old draft; surface the real error.
      noticeTone = 'error';
      notice = result.message;
      pending = null;
      progressLabel = '';
      return;
    }
    const generated = result.result;
    const sourceIds = generated.sources
      .map((source) => source.entryId ?? source.youtubeId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    const patch: Partial<StudyDraft> = { state: 'open' };
    if (generated.title) patch.title = generated.title;
    if (generated.content) patch.content = generated.content;
    if (sourceIds.length > 0) patch.sourceIds = sourceIds;
    // The new agent result is authoritative for tags/category too: refresh
    // them so the header and the eventual save carry the fresh values.
    patch.tags = generated.tags;
    patch.category = generated.category;
    // An empty box leaves the previous instructions untouched (patch semantics).
    if (trimmed.length > 0) patch.instructions = trimmed;
    await updateStudyDraft(current.key, patch);
    // Re-render immediately; the storage subscription mirrors the same write.
    draft = { ...current, ...patch };
    pending = null;
    progressLabel = '';
    noticeTone = 'success';
    notice = 'Draft regenerated.';
  }

  // Manual content edit on the unsaved draft: patch the draft only, nothing
  // is persisted to the studies store until 'Save to study'.
  async function handleSaveContent(content: string): Promise<boolean> {
    const current = draft;
    if (!current) return false;
    await updateStudyDraft(current.key, { content });
    // Re-render immediately; the storage subscription mirrors the same write.
    draft = { ...current, content };
    noticeTone = 'success';
    notice = 'Draft content updated.';
    return true;
  }

  // AI edit on the unsaved draft: the bridge returns revised content without
  // persisting anything; on success patch the draft (tags/category kept).
  async function handleAiEdit(instruction: string): Promise<string | null> {
    const current = draft;
    if (!current) return null;
    const result = await previewStudyAiEdit(current.content, instruction);
    if (!result.ok) {
      // Honest failure: the draft content is untouched; surface the error.
      noticeTone = 'error';
      notice = result.message;
      return null;
    }
    await updateStudyDraft(current.key, { content: result.content });
    draft = { ...current, content: result.content };
    noticeTone = 'success';
    notice = 'Draft content revised.';
    return result.content;
  }
</script>

<div class="study-page">
  <header class="study-header">
    <p class="eyebrow">YouTube Knowledge Shelf</p>
  </header>

  <main class="study-main">
    <NoticeSlot text={notice} tone={noticeTone} duration={2000} />

    {#if loadState === 'loading'}
      <StatePanel
        state="loading"
        title="Loading preview"
        description="Please wait while the draft loads."
      />
    {:else if view}
      <section class="preview-bar" aria-label="Draft preview actions">
        <div class="preview-status">
          {#if draftState === 'saved'}
            <span class="badge badge-saved">Saved</span>
            {#if savedStudyId}
              <a class="open-saved" href="./study.html?study={encodeURIComponent(savedStudyId)}">
                Open saved study
              </a>
            {/if}
          {:else if draftState === 'dismissed'}
            <span class="badge badge-dismissed">Dismissed</span>
          {:else}
            <span class="badge badge-draft">Unsaved draft</span>
          {/if}
        </div>

        <div class="preview-buttons">
          <button
            type="button"
            class={['action', 'primary', { saved: draftState === 'saved' }]}
            disabled={busy || draftState !== 'open'}
            onclick={handleSave}
          >
            {draftState === 'saved' ? 'Saved' : pending === 'save' ? 'Saving…' : 'Save to study'}
          </button>
          <button
            type="button"
            class={['action', { dismissed: draftState === 'dismissed' }]}
            disabled={busy || draftState !== 'open'}
            onclick={handleDismiss}
          >
            {draftState === 'dismissed'
              ? 'Dismissed'
              : pending === 'dismiss'
                ? 'Dismissing…'
                : 'Dismiss'}
          </button>
          <button
            type="button"
            class="action"
            disabled={busy || draftState !== 'open'}
            onclick={handleRegenerate}
          >
            {pending === 'regenerate' ? 'Regenerating…' : 'Regenerate'}
          </button>
        </div>

        <div class="instructions">
          <button
            type="button"
            id="instructions-toggle"
            class="instructions-toggle"
            aria-expanded={instructionsOpen}
            aria-controls="draft-instructions"
            onclick={() => (instructionsOpen = !instructionsOpen)}
          >
            Instructions for regenerate (optional)
          </button>
          {#if instructionsOpen}
            <textarea
              id="draft-instructions"
              aria-labelledby="instructions-toggle"
              rows={2}
              bind:value={instructions}
              placeholder="e.g. Focus on the practical steps"></textarea>
          {/if}
        </div>

        {#if pending === 'regenerate'}
          <p class="progress" role="status">{progressLabel || 'Working…'}</p>
        {/if}
      </section>

      <StudyDetailView
        study={view.study}
        versionLabel="draft"
        {emptySourcesNote}
        editable={draftState === 'open'}
        onSaveContent={handleSaveContent}
        aiEditable={draftState === 'open'}
        onAiEdit={handleAiEdit}
      />
    {:else}
      <StatePanel
        state="empty"
        title="This preview is no longer available"
        description="The unsaved draft may have been cleared, or the link is invalid. Saved studies are still in your library."
      />
      <p class="missing-actions">
        <a class="back-link" href="./studies.html">← Back to studies</a>
      </p>
    {/if}
  </main>
</div>

<style>
  /* Page chrome mirrors StudyDetailPage; each page owns its header styles. */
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

  .preview-bar {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    max-width: 960px;
    margin: 0 auto;
    padding: var(--space-4) var(--space-5);
    color: #1d2f30;
    background: #f3efe2;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow);
  }

  .preview-status {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    padding: 4px 10px;
    font-size: var(--font-size-sm);
    font-weight: 700;
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }

  .badge-draft {
    color: #1d2f30;
    background: #e4ded0;
  }

  .badge-saved {
    color: #273b2b;
    background: #e4efdf;
    border-color: #5d7a5d;
  }

  .badge-dismissed {
    color: #7d2b24;
    background: #f0d9d4;
    border-color: #7d2b24;
  }

  .open-saved {
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #173d3f;
    text-underline-offset: 2px;
  }

  .preview-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .action {
    padding: 8px 14px;
    font: inherit;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid #1d2f30;
    border-radius: 999px;
    cursor: pointer;
  }

  .action:hover:not(:disabled) {
    background: #e4ded0;
  }

  .action:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .action.primary {
    color: #f3efe2;
    background: #1d2f30;
  }

  .action.primary:hover:not(:disabled) {
    background: #2f6f6a;
  }

  .action.saved {
    color: #273b2b;
    background: #e4efdf;
    border-color: #5d7a5d;
    opacity: 1;
  }

  .action.dismissed {
    color: #7d2b24;
    background: #f0d9d4;
    border-color: #7d2b24;
    opacity: 1;
  }

  .instructions {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    align-items: flex-start;
  }

  .instructions-toggle {
    padding: 0;
    font: inherit;
    font-size: var(--font-size-sm);
    color: #173d3f;
    text-decoration: underline;
    text-underline-offset: 2px;
    background: none;
    border: none;
    cursor: pointer;
  }

  .instructions textarea {
    box-sizing: border-box;
    width: 100%;
    padding: var(--space-2);
    font: inherit;
    font-size: var(--font-size-sm);
    color: #1d2f30;
    background: #fffdf7;
    border: 2px solid var(--color-border);
    border-radius: var(--radius-sm);
    resize: vertical;
  }

  .progress {
    margin: 0;
    color: var(--color-muted);
    font-size: var(--font-size-sm);
  }

  .missing-actions {
    max-width: 960px;
    margin: var(--space-4) auto 0;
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
