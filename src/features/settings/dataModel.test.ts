import { describe, expect, it } from 'vitest';
import { normalizeDataExport, normalizeDataStats, normalizeImportCounts } from './dataModel';

describe('dataModel', () => {
  it('normalizes valid stats and rejects missing or negative values', () => {
    expect(normalizeDataStats({ videos: 2, collections: 1, insights: 0, connections: 3 })).toEqual({
      videos: 2,
      collections: 1,
      insights: 0,
      connections: 3,
    });
    expect(
      normalizeDataStats({ videos: -1, collections: 0, insights: 0, connections: 0 }),
    ).toBeNull();
    expect(normalizeDataStats({ videos: 1 })).toBeNull();
  });

  it('normalizes a valid export bundle and rejects an invalid one', () => {
    const bundle = {
      metadata: {
        version: '1.0',
        exportedAt: '2026-12-25T00:00:00.000Z',
        totalVideos: 1,
        totalCollections: 0,
      },
      videos: [{ id: 'video-1' }],
      collections: [],
      insights: [],
      preferences: { defaultDirection: 'technical' },
    };

    expect(normalizeDataExport(bundle)).toEqual(bundle);
    expect(normalizeDataExport({ metadata: bundle.metadata, videos: {} })).toBeNull();
  });

  it('normalizes import counts', () => {
    expect(normalizeImportCounts({ videos: 2, collections: 1 })).toEqual({
      videos: 2,
      collections: 1,
    });
    expect(normalizeImportCounts({ videos: 2 })).toBeNull();
  });
});
