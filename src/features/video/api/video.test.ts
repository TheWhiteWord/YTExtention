import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/bridge/bridge', () => ({
  bridge: {
    request: vi.fn(),
  },
}));

import { bridge } from '../../../shared/bridge/bridge';
import { deleteVideoDetail } from './video';

const requestMock = vi.mocked(bridge.request);

beforeEach(() => {
  requestMock.mockReset();
});

describe('deleteVideoDetail', () => {
  it('maps a not-connected bridge to a not-connected result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'BRIDGE_NOT_CONNECTED',
        message: 'The bridge is not connected yet.',
      },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
    expect(requestMock).toHaveBeenCalledWith('video.delete', { videoId: 'sample-1' });
  });

  it('maps a backend failure to an error result', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: {
        code: 'REQUEST_FAILED',
        message: 'The delete request failed.',
      },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The delete request failed.',
    });
  });

  it('accepts a successful delete', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { videoId: 'sample-1', deleted: true },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: true,
      videoId: 'sample-1',
      deleted: true,
    });
  });

  it('accepts an idempotent no-op for an already-missing video', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { videoId: 'sample-1', deleted: false },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: true,
      videoId: 'sample-1',
      deleted: false,
    });
  });

  it('rejects a mismatched response shape', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { videoId: 'other', deleted: true },
    });

    await expect(deleteVideoDetail('sample-1')).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'The delete response was in an unexpected shape.',
    });
  });
});
