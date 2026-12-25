import { sampleLibraryVideos } from '../../library/fixtures/sampleLibrary';
import type { VideoDetail, VideoStudy } from '../model';

interface SampleDetail {
  summary: string;
  notes: string;
  studies: readonly VideoStudy[];
}

const sampleDetails: Record<string, SampleDetail> = {
  'sample-1': {
    summary: 'Design sample: an introduction to attention and why it matters in sequence models.',
    notes: 'Design sample note: review the query/key/value example before the next session.',
    studies: [{ id: 'study-1', title: 'Attention, compared' }],
  },
  'sample-2': {
    summary: 'Design sample: how embedding spaces represent similarity and structure.',
    notes: 'Design sample note: check the nearest-neighbor examples.',
    studies: [],
  },
  'sample-3': {
    summary: 'Design sample: a practical loop for fine-tuning a model on a small task.',
    notes: 'Design sample note: compare the baseline and fine-tuned outputs.',
    studies: [],
  },
  'sample-4': {
    summary: 'Design sample: evaluating retrieval quality with the right checks.',
    notes: 'Design sample note: inspect the failure cases, not only the score.',
    studies: [{ id: 'study-2', title: 'Retrieval review' }],
  },
  'sample-5': {
    summary: 'Design sample: designing a review workflow that keeps decisions explicit.',
    notes: 'Design sample note: simplify the handoff between reviewers.',
    studies: [],
  },
  'sample-6': {
    summary: 'Design sample: context windows and what fits, what matters, and what gets cut.',
    notes: 'Design sample note: map the long context to the final answer.',
    studies: [],
  },
};

export const sampleVideoDetails: readonly VideoDetail[] = sampleLibraryVideos.map((video) => {
  const detail = sampleDetails[video.id];

  return {
    ...video,
    summary: detail?.summary ?? null,
    notes: detail?.notes ?? null,
    studies: detail?.studies ?? [],
  };
});

export function findSampleVideoDetail(videoId: string): VideoDetail | null {
  return sampleVideoDetails.find((video) => video.id === videoId) ?? null;
}
