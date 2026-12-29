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
      category: null,
      tags: [],
    });
  });

  it('accepts a direct video payload and missing optional content', () => {
    expect(normalizeVideoDetail(baseVideo)).toEqual({
      ...baseVideo,
      summary: null,
      notes: null,
      studies: [],
      category: null,
      tags: [],
    });
  });

  it('reads category and tags from the video or ai insights', () => {
    expect(
      normalizeVideoDetail({
        ...baseVideo,
        category: 'Machine learning',
        tags: ['attention', 'transformers'],
      }),
    ).toMatchObject({ category: 'Machine learning', tags: ['attention', 'transformers'] });

    expect(
      normalizeVideoDetail({
        ...baseVideo,
        aiInsights: {
          suggestedCategory: 'Research',
          generatedTags: ['retrieval', 'evaluation'],
        },
      }),
    ).toMatchObject({ category: 'Research', tags: ['retrieval', 'evaluation'] });
  });

  it('reads summary and notes from the stored entry shape', () => {
    expect(
      normalizeVideoDetail({
        ...baseVideo,
        aiInsights: { summary: 'Generated summary' },
        userInputs: { notes: 'Saved note' },
      }),
    ).toMatchObject({ summary: 'Generated summary', notes: 'Saved note' });
  });

  it('prefers userInputs notes over a stale top-level notes field', () => {
    expect(
      normalizeVideoDetail({
        ...baseVideo,
        notes: 'old top-level note',
        userInputs: { notes: 'current note' },
      }),
    ).toMatchObject({ notes: 'current note' });
  });

  it('resolves stored tag IDs to their names when details are available', () => {
    expect(
      normalizeVideoDetail({
        ...baseVideo,
        tags: ['tag-1', 'tag-2'],
        tagDetails: [
          { id: 'tag-1', name: 'attention' },
          { id: 'tag-2', name: 'transformers' },
        ],
      }),
    ).toMatchObject({ tags: ['attention', 'transformers'] });
  });

  it('resolves category and generated tag IDs to names when details are available', () => {
    expect(
      normalizeVideoDetail({
        ...baseVideo,
        aiInsights: {
          suggestedCategory: 'category-1',
          suggestedCategoryDetails: { name: 'Machine learning' },
          generatedTags: ['tag-1'],
          generatedTagDetails: [{ id: 'tag-1', name: 'attention' }],
        },
      }),
    ).toMatchObject({ category: 'Machine learning', tags: ['attention'] });
  });

  it('rejects a missing title', () => {
    expect(() => normalizeVideoDetail({ video: { ...baseVideo, title: '' } })).toThrow(/title/);
  });
});
