import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('../../../shared/bridge/extension', () => ({
  createExtensionBridge: () => ({ request }),
}));

import { refreshConnections } from './connections';

describe('api/connections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns not-connected when the bridge is not connected', async () => {
    request.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected.' },
    });

    expect(await refreshConnections()).toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected.',
    });
  });

  it('returns refreshed counts', async () => {
    request.mockResolvedValue({
      ok: true,
      data: { videosProcessed: 4, totalConnections: 9 },
    });

    expect(await refreshConnections()).toEqual({
      ok: true,
      videosProcessed: 4,
      totalConnections: 9,
    });
  });

  it('coerces missing counts to zero', async () => {
    request.mockResolvedValue({ ok: true, data: {} });

    expect(await refreshConnections()).toEqual({
      ok: true,
      videosProcessed: 0,
      totalConnections: 0,
    });
  });
});
