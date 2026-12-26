import type { DataExportBundle, DataStats } from '../dataModel';

export const sampleDataStats: DataStats = {
  videos: 2,
  collections: 1,
  insights: 0,
  connections: 0,
};

export const sampleExportBundle: DataExportBundle = {
  metadata: {
    version: '1.0',
    exportedAt: '2026-12-25T00:00:00.000Z',
    totalVideos: 2,
    totalCollections: 1,
  },
  videos: [
    { id: 'sample-video-1', youtubeId: 'sample-1', title: 'Sample video one' },
    { id: 'sample-video-2', youtubeId: 'sample-2', title: 'Sample video two' },
  ],
  collections: [{ id: 'sample-collection-1', name: 'Sample collection' }],
  insights: [],
  preferences: { defaultDirection: 'technical' },
};
