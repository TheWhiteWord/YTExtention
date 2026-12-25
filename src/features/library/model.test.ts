import { describe, expect, it } from 'vitest';
import { normalizeLibraryList } from './model';

describe('normalizeLibraryList', () => {
  it('normalizes a Library video list', () => {
    const result = normalizeLibraryList({
      items: [
        {
          videoEntryId: 'entry-1',
          youtubeId: 'abcdefghijk',
          title: 'Test video',
          channelTitle: 'Test channel',
          thumbnailUrl: 'https://example.com/thumb.jpg',
          publishedAt: '2026-01-02T03:04:05Z',
          durationSeconds: 123,
          watchStatus: 'watching',
          collections: ['c1', 2, 'c2'],
        },
      ],
      total: 1,
    });

    expect(result.total).toBe(1);
    expect(result.items).toEqual([
      {
        id: 'entry-1',
        youtubeId: 'abcdefghijk',
        title: 'Test video',
        channelName: 'Test channel',
        thumbnailUrl: 'https://example.com/thumb.jpg',
        publishedAt: '2026-01-02T03:04:05Z',
        durationSeconds: 123,
        watchStatus: 'watching',
        collectionIds: ['c1', 'c2'],
      },
    ]);
  });

  it('falls back to id/channelName and defaults', () => {
    const result = normalizeLibraryList({
      items: [{ id: 'entry-2', youtubeId: 'xyz', title: 'Fallback', collections: 'nope' }],
    });

    expect(result.items[0]).toMatchObject({
      id: 'entry-2',
      channelName: 'Unknown channel',
      thumbnailUrl: null,
      publishedAt: null,
      durationSeconds: null,
      watchStatus: 'unknown',
      collectionIds: [],
    });
    expect(result.total).toBe(1);
  });

  it('throws for invalid items or missing required fields', () => {
    expect(() => normalizeLibraryList(null)).toThrow();
    expect(() => normalizeLibraryList({ items: 'nope' })).toThrow();
    expect(() => normalizeLibraryList({ items: [{ youtubeId: 'x', title: 'y' }] })).toThrow();
  });
});
