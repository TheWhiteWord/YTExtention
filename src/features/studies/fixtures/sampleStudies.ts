import type { StudyDetail, StudySummary } from '../model';

/**
 * Design-sample data for layout review only. Never served by the production
 * Studies path; the page exposes this fixture only through the dev-only
 * `?sample=library` request.
 */
export const sampleStudies: readonly StudySummary[] = [
  {
    id: 'study-1',
    title: 'Attention, compared',
    sourceVideoIds: ['sample-1', 'sample-2', 'sample-3', 'sample-4'],
    sources: [
      {
        youtubeId: 'sample-1',
        title: 'Attention fundamentals',
        thumbnailUrl: null,
        channelName: 'Sample Channel',
        durationSeconds: 612,
        watchStatus: 'watched',
        collectionIds: ['ml'],
      },
      {
        youtubeId: 'sample-2',
        title: 'Embedding spaces explained',
        thumbnailUrl: null,
        channelName: 'Sample Channel',
        durationSeconds: 486,
        watchStatus: 'watching',
        collectionIds: ['ml'],
      },
      {
        youtubeId: 'sample-3',
        title: 'A practical fine-tuning loop',
        thumbnailUrl: null,
        channelName: 'Sample Channel',
        durationSeconds: 900,
        watchStatus: 'unwatched',
        collectionIds: ['design'],
      },
      {
        youtubeId: 'sample-4',
        title: 'Evaluating retrieval quality',
        thumbnailUrl: null,
        channelName: 'Sample Research',
        durationSeconds: 720,
        watchStatus: 'unwatched',
        collectionIds: ['research'],
      },
    ],
    sourceCount: 4,
    tags: ['attention', 'retrieval'],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-20T09:30:00.000Z',
    version: 3,
  },
  {
    id: 'study-2',
    title: 'Retrieval review',
    sourceVideoIds: ['sample-2', 'missing-source'],
    sources: [
      {
        youtubeId: 'sample-2',
        title: 'Embedding spaces explained',
        thumbnailUrl: null,
        channelName: 'Sample Channel',
        durationSeconds: 486,
        watchStatus: 'watching',
        collectionIds: ['ml'],
      },
      {
        youtubeId: 'missing-source',
        title: null,
        thumbnailUrl: null,
        channelName: null,
        durationSeconds: null,
        watchStatus: 'unknown',
        collectionIds: [],
      },
    ],
    sourceCount: 2,
    tags: ['retrieval', 'evaluation'],
    createdAt: '2026-12-05T12:00:00.000Z',
    updatedAt: '2026-12-12T18:00:00.000Z',
    version: 1,
  },
  {
    id: 'study-3',
    title: 'Design review synthesis',
    sourceVideoIds: ['sample-5', 'sample-6'],
    sources: [
      {
        youtubeId: 'sample-5',
        title: 'Designing a review workflow',
        thumbnailUrl: null,
        channelName: 'Sample Design',
        durationSeconds: 540,
        watchStatus: 'watched',
        collectionIds: ['design'],
      },
      {
        youtubeId: 'sample-6',
        title: 'Notes on context windows',
        thumbnailUrl: null,
        channelName: 'Sample Research',
        durationSeconds: 1200,
        watchStatus: 'watching',
        collectionIds: ['research'],
      },
    ],
    sourceCount: 2,
    tags: ['design', 'review'],
    createdAt: '2026-12-10T08:15:00.000Z',
    updatedAt: '2026-12-18T14:45:00.000Z',
    version: 2,
  },
];

function detail(
  study: StudySummary,
  content: string,
  category: string | null,
  tags: string[],
): StudyDetail {
  return { ...study, content, category, tags };
}

export const sampleStudyDetails: Record<string, StudyDetail> = {
  'study-1': detail(
    sampleStudies[0]!,
    'This study compares attention mechanisms across several talks.\n\n## Key themes\n\n- Attention as a routing problem\n- Trade-offs between cost and precision\n- What changes when context length grows\n',
    'machine learning',
    ['attention', 'retrieval'],
  ),
  'study-2': detail(
    sampleStudies[1]!,
    'A short review of retrieval evaluation, with one source still unavailable.\n\n## Open questions\n\n- Which failure modes repeat across collections?\n',
    'machine learning',
    ['retrieval', 'evaluation'],
  ),
  'study-3': detail(
    sampleStudies[2]!,
    'Synthesizing review workflows and context-window notes.\n\n## Takeaways\n\n- Review loops need explicit handoff points\n- Context windows shape what can be reviewed\n',
    'design',
    ['design', 'review'],
  ),
};
