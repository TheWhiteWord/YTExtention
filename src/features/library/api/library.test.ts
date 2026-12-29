import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/bridge/bridge', () => ({
  bridge: { request: vi.fn() },
}));

import { bridge } from '../../../shared/bridge/bridge';
import { loadLibraryVideos } from './library';

const request = vi.mocked(bridge.request);

beforeEach(() => {
  request.mockReset();
});

describe('loadLibraryVideos', () => {
  it('maps library.list data into the normalized library shape', async () => {
    request.mockResolvedValue({
      ok: true,
      data: {
        items: [
          {
            videoEntryId: 'video-1',
            youtubeId: 'abc123',
            title: 'Attention fundamentals',
            channelTitle: 'Sample Channel',
            thumbnailUrl: null,
            publishedAt: null,
            durationSeconds: 612,
            watchStatus: 'watched',
            collections: ['ml'],
          },
        ],
        total: 1,
      },
    });

    await expect(loadLibraryVideos()).resolves.toEqual({
      ok: true,
      response: {
        items: [
          {
            id: 'video-1',
            youtubeId: 'abc123',
            title: 'Attention fundamentals',
            channelName: 'Sample Channel',
            thumbnailUrl: null,
            publishedAt: null,
            durationSeconds: 612,
            watchStatus: 'watched',
            collectionIds: ['ml'],
          },
        ],
        total: 1,
      },
    });
    expect(request).toHaveBeenCalledWith('library.list');
  });

  it('maps a not-connected bridge failure to the not-connected result', async () => {
    request.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The background is not connected.' },
    });

    await expect(loadLibraryVideos()).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The background is not connected.',
    });
  });
});
