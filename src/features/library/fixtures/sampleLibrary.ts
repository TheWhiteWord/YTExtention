import type { LibraryVideo } from '../model';

/**
 * Design-sample data for layout review only. Never served by the production
 * Library path; the page exposes this fixture only through the dev-only
 * `?sample=library` request.
 */
export const sampleLibraryVideos: readonly LibraryVideo[] = [
  {
    id: 'sample-1',
    youtubeId: 'sample-1',
    title: 'Attention fundamentals',
    channelName: 'Sample Channel',
    thumbnailUrl: null,
    publishedAt: null,
    durationSeconds: 612,
    watchStatus: 'watched',
    collectionIds: ['ml'],
  },
  {
    id: 'sample-2',
    youtubeId: 'sample-2',
    title: 'Embedding spaces explained',
    channelName: 'Sample Channel',
    thumbnailUrl: null,
    publishedAt: null,
    durationSeconds: 486,
    watchStatus: 'watching',
    collectionIds: ['ml'],
  },
  {
    id: 'sample-3',
    youtubeId: 'sample-3',
    title: 'A practical fine-tuning loop',
    channelName: 'Sample Channel',
    thumbnailUrl: null,
    publishedAt: null,
    durationSeconds: 900,
    watchStatus: 'unwatched',
    collectionIds: ['ml'],
  },
  {
    id: 'sample-4',
    youtubeId: 'sample-4',
    title: 'Evaluating retrieval quality',
    channelName: 'Sample Research',
    thumbnailUrl: null,
    publishedAt: null,
    durationSeconds: 720,
    watchStatus: 'unwatched',
    collectionIds: ['research'],
  },
  {
    id: 'sample-5',
    youtubeId: 'sample-5',
    title: 'Designing a review workflow',
    channelName: 'Sample Design',
    thumbnailUrl: null,
    publishedAt: null,
    durationSeconds: 540,
    watchStatus: 'watched',
    collectionIds: ['design'],
  },
  {
    id: 'sample-6',
    youtubeId: 'sample-6',
    title: 'Notes on context windows',
    channelName: 'Sample Research',
    thumbnailUrl: null,
    publishedAt: null,
    durationSeconds: 1200,
    watchStatus: 'watching',
    collectionIds: ['research'],
  },
];
