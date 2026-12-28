<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import VideoPreviewModal from './VideoPreviewModal.svelte';
  import type { RegenerateVideoAllCandidate } from '../video/api/video';
  import type { VideoDetail } from '../video/model';
  import { sampleVideoDetails } from '../video/fixtures/sampleVideoDetails';

  type ModalProps = ComponentProps<typeof VideoPreviewModal>;

  type PreviewCase = {
    id: string;
    label: string;
    meta: string;
    description: string;
    props: Omit<ModalProps, 'onDiscard' | 'onClosed'>;
  };

  const base = sampleVideoDetails[0]!;
  const noSummaryVideo: VideoDetail = {
    ...base,
    summary: null,
    notes: null,
    category: null,
    tags: [],
  };

  const cases: PreviewCase[] = [
    {
      id: 'full-ready',
      label: 'Full saved · ready',
      meta: 'All fields present · bulk regenerate available',
      description:
        'The normal saved-entry form. Use Regenerate all to replace summary, category, and tags in one non-persisting pass, then Save to keep the changes.',
      props: {
        video: base,
        entryId: 'video-1',
        mode: 'saved-full',
        caseLabel: 'Full saved · ready',
        collections: ['ml', 'research'],
        onSave: async () => ({ ok: true }),
        onRegenerateAll: async (): Promise<RegenerateVideoAllCandidate> => ({
          values: {
            summary: 'Bulk candidate summary',
            category: 'Programming',
            tags: ['ai', 'web'],
          },
          errors: {},
        }),
      },
    },
    {
      id: 'full-partial',
      label: 'Full saved · partial failure',
      meta: 'One field fails · old value retained',
      description:
        'The bulk pass returns a new summary and tags but fails category. The category field keeps its old value and shows its error while the other candidates update.',
      props: {
        video: base,
        entryId: 'video-1',
        mode: 'saved-full',
        caseLabel: 'Full saved · partial failure',
        collections: ['ml'],
        onSave: async () => ({ ok: true }),
        onRegenerateAll: async (): Promise<RegenerateVideoAllCandidate> => ({
          values: {
            summary: 'Bulk summary with one failure',
            tags: ['ai', 'web'],
          },
          errors: {
            category: 'Category regeneration failed',
          },
        }),
      },
    },
    {
      id: 'targeted-regen',
      label: 'Targeted · summary regenerate',
      meta: 'One field only · save until dirty',
      description:
        'A targeted summary regeneration. Only the summary field is editable; Save stays disabled until the field is regenerated or changed manually.',
      props: {
        video: base,
        entryId: 'video-1',
        mode: 'saved-targeted',
        targetField: 'summary',
        actionKind: 'regeneration',
        caseLabel: 'Targeted · summary regenerate',
        collections: ['ml'],
        onSave: async () => ({ ok: true }),
        onRegenerate: async () => 'Targeted summary candidate',
      },
    },
    {
      id: 'targeted-ai',
      label: 'Targeted · summary AI edit',
      meta: 'One field · no regenerate action',
      description:
        'A targeted AI edit. Only the summary field is shown, and the action set is manual edit plus AI edit; regenerate is intentionally absent.',
      props: {
        video: base,
        entryId: 'video-1',
        mode: 'saved-targeted',
        targetField: 'summary',
        actionKind: 'ai-edit',
        caseLabel: 'Targeted · summary AI edit',
        collections: ['ml'],
        onSave: async () => ({ ok: true }),
        onAiEdit: async () => 'AI-edited summary candidate',
      },
    },
    {
      id: 'new-entry',
      label: 'New entry · no summary',
      meta: 'Full form · regenerate all disabled',
      description:
        'A new-entry draft with no summary or notes yet. The full fields are present, but Regenerate all and summary regeneration are disabled because there is no source content.',
      props: {
        video: noSummaryVideo,
        entryId: null,
        mode: 'new-full',
        caseLabel: 'New entry · no summary',
        collections: ['ml'],
        onSave: async () => ({ ok: true }),
      },
    },
    {
      id: 'save-failure',
      label: 'Full saved · save failure',
      meta: 'Save fails · form stays open',
      description:
        'A full saved form with a failing Save. Change the title, save, and the error keeps the form open with the edit intact; use Save to retry or Discard to close.',
      props: {
        video: base,
        entryId: 'video-1',
        mode: 'saved-full',
        caseLabel: 'Full saved · save failure',
        collections: ['ml'],
        onSave: async () => ({
          ok: false,
          message: 'Save failed: the bridge is not connected.',
        }),
      },
    },
  ];

  let selectedId = $state<string | null>(null);
  let openId = $state<string | null>(null);

  const selectedCase = $derived(cases.find((testCase) => testCase.id === selectedId) ?? null);
  const activeCase = $derived(cases.find((testCase) => testCase.id === openId) ?? null);

  function openCase(id: string): void {
    selectedId = id;
    openId = id;
  }

  function closeCase(): void {
    openId = null;
  }
</script>

<main class="gallery">
  <header class="gallery-header">
    <p class="kicker">Dev preview gallery</p>
    <h1>Preview form</h1>
    <p class="lede">
      Walk through the saved-entry and new-entry shapes. These are prototype cases only; the gallery
      is development-only and is not part of the production build.
    </p>
  </header>

  <nav class="case-list" aria-label="Preview cases">
    {#each cases as testCase, index (testCase.id)}
      <button
        class="case-card {selectedId === testCase.id ? 'active' : ''}"
        type="button"
        onclick={() => openCase(testCase.id)}
      >
        <span class="case-number">{String(index + 1).padStart(2, '0')}</span>
        <span class="case-copy">
          <strong>{testCase.label}</strong>
          <small>{testCase.meta}</small>
        </span>
      </button>
    {/each}
  </nav>

  {#if selectedCase}
    <section class="case-detail" aria-labelledby="case-detail-title">
      <div class="case-detail-copy">
        <p class="kicker">Case {cases.indexOf(selectedCase) + 1}</p>
        <h2 id="case-detail-title">{selectedCase.label}</h2>
        <p>{selectedCase.description}</p>
      </div>
      <button class="primary" type="button" onclick={() => (openId = selectedCase.id)}>
        Open preview
      </button>
    </section>
  {:else}
    <section class="empty-state">
      <h2>Choose a case</h2>
      <p>Select a case above to open the preview form.</p>
    </section>
  {/if}

  {#if activeCase}
    <div class="modal-host">
      <VideoPreviewModal {...activeCase.props} onDiscard={closeCase} onClosed={closeCase} />
    </div>
  {/if}
</main>

<style>
  .gallery {
    width: min(1180px, 100%);
    margin: 0 auto;
    padding: 34px 28px 56px;
  }

  .gallery-header {
    max-width: 760px;
  }

  .kicker {
    margin: 0 0 8px;
    color: var(--color-accent);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  h1 {
    margin: 0 0 12px;
    font-size: clamp(32px, 5vw, 54px);
    line-height: 0.98;
    letter-spacing: -0.04em;
  }

  h2 {
    margin: 0 0 10px;
    font-size: 30px;
    line-height: 1.05;
    letter-spacing: -0.02em;
  }

  .lede {
    margin: 0;
    color: var(--color-muted);
    font-size: 16px;
    line-height: 1.5;
  }

  .case-list {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin: 28px 0 18px;
  }

  .case-card {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 16px;
    color: var(--color-text);
    text-align: left;
    background: var(--color-surface);
    border: 2px solid var(--color-border);
    border-radius: 14px;
    cursor: pointer;
  }

  .case-card:hover,
  .case-card.active {
    background: #ffffff;
    box-shadow: 4px 4px 0 var(--color-accent);
  }

  .case-number {
    flex: 0 0 auto;
    color: var(--color-accent);
    font-size: 12px;
    font-weight: 800;
  }

  .case-copy {
    display: grid;
    gap: 4px;
  }

  .case-copy strong {
    font-size: 14px;
    line-height: 1.2;
  }

  .case-copy small {
    color: var(--color-muted);
    font-size: 12px;
    line-height: 1.35;
  }

  .case-detail {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 24px;
    padding: 22px;
    background: var(--color-surface);
    border: 2px solid var(--color-border);
    border-radius: 16px;
  }

  .case-detail-copy {
    max-width: 760px;
  }

  .case-detail-copy p:last-child {
    margin: 0;
    color: var(--color-muted);
    line-height: 1.5;
  }

  .primary {
    flex: 0 0 auto;
    padding: 11px 16px;
    color: #ffffff;
    font-weight: 800;
    background: var(--color-accent);
    border: 2px solid var(--color-border);
    border-radius: 999px;
    cursor: pointer;
  }

  .empty-state {
    padding: 40px;
    text-align: center;
    background: var(--color-surface);
    border: 2px dashed var(--color-border);
    border-radius: 16px;
  }

  .empty-state p {
    margin: 0;
    color: var(--color-muted);
  }

  .modal-host {
    position: relative;
    z-index: 20;
  }

  @media (max-width: 860px) {
    .case-list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .case-detail {
      align-items: flex-start;
      flex-direction: column;
    }
  }

  @media (max-width: 560px) {
    .gallery {
      padding: 24px 16px 40px;
    }

    .case-list {
      grid-template-columns: 1fr;
    }

    .case-detail {
      padding: 18px;
    }
  }
</style>
