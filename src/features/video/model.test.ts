import { describe, expect, it } from 'vitest';
import { normalizeVideoDetail } from './model';

const baseVideo = {
  id: 'video-1',
  youtubeId: 'abc123',
  title: 'Attention fundamentals',
  channelName: 'Sample Channel',
  thumbnailUrl: null,
  publishedAt: null,
  durationSeconds: 612,
  watchStatus: 'watched' as const,
  collectionIds: ['ml'],
};

describe('normalizeVideoDetail', () => {
  it('normalizes a wrapped detail payload', () => {
    expect(
      normalizeVideoDetail({
        video: {
          ...baseVideo,
          summary: 'A summary',
          notes: 'Some notes',
          studies: [{ id: 'study-1', title: 'Attention, compared' }],
        },
      }),
    ).toEqual({
      ...baseVideo,
      summary: 'A summary',
      notes: 'Some notes',
      studies: [{ id: 'study-1', title: 'Attention, compared' }],
    });
  });

  it('accepts a direct video payload and missing optional content', () => {
    expect(normalizeVideoDetail(baseVideo)).toEqual({
      ...baseVideo,
      summary: null,
      notes: null,
      studies: [],
    });
  });

  it('rejects a missing title', () => {
    expect(() => normalizeVideoDetail({ video: { ...baseVideo, title: '' } })).toThrow(/title/);
  });
});
