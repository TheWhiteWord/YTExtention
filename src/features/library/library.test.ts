import { afterEach, describe, expect, it, vi } from 'vitest';
import { bridge } from '../../shared/bridge/bridge';
import { loadLibraryState } from './state/library';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('library data boundary', () => {
  it('maps a BRIDGE_NOT_CONNECTED result to a not-connected state', async () => {
    vi.spyOn(bridge, 'request').mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    await expect(loadLibraryState()).resolves.toEqual({
      status: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('maps a normalized list to success', async () => {
    vi.spyOn(bridge, 'request').mockResolvedValue({
      ok: true,
      data: {
        items: [
          {
            videoEntryId: 'entry-1',
            youtubeId: 'abcdefghijk',
            title: 'Test video',
            channelTitle: 'Test channel',
            thumbnailUrl: 'https://example.com/thumb.jpg',
            durationSeconds: 123,
            watchStatus: 'watching',
            collections: ['c1'],
          },
        ],
        total: 1,
      },
    });

    const state = await loadLibraryState();
    expect(state.status).toBe('success');
    if (state.status !== 'success') return;
    expect(state.total).toBe(1);
    expect(state.items).toHaveLength(1);
    expect(state.items[0]).toMatchObject({ id: 'entry-1', channelName: 'Test channel' });
  });

  it('maps an empty list to empty', async () => {
    vi.spyOn(bridge, 'request').mockResolvedValue({
      ok: true,
      data: { items: [], total: 0 },
    });

    await expect(loadLibraryState()).resolves.toEqual({ status: 'empty' });
  });

  it('maps an invalid payload to a retryable error', async () => {
    vi.spyOn(bridge, 'request').mockResolvedValue({
      ok: true,
      data: { items: 'nope' },
    });

    const state = await loadLibraryState();
    expect(state.status).toBe('error');
    if (state.status !== 'error') return;
    expect(state.retryable).toBe(true);
    expect(state.message).toContain('unexpected shape');
  });

  it('maps a bridge failure to an error state', async () => {
    vi.spyOn(bridge, 'request').mockResolvedValue({
      ok: false,
      error: { code: 'REQUEST_FAILED', message: 'Request failed.' },
    });

    await expect(loadLibraryState()).resolves.toEqual({
      status: 'error',
      message: 'Request failed.',
      retryable: true,
    });
  });
});
