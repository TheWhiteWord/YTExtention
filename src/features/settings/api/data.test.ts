import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('../../../shared/bridge/extension', () => ({
  createExtensionBridge: () => ({ request }),
}));

import { exportData, importData, loadDataStats } from './data';
import { sampleExportBundle } from '../fixtures/sampleData';

describe('api/data', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns not-connected when the bridge is not connected', async () => {
    request.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected.' },
    });

    expect(await loadDataStats()).toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected.',
    });
  });

  it('normalizes stats, exports, and import counts', async () => {
    request.mockResolvedValueOnce({
      ok: true,
      data: { videos: 2, collections: 1, insights: 0, connections: 3 },
    });
    await expect(loadDataStats()).resolves.toEqual({
      ok: true,
      stats: { videos: 2, collections: 1, insights: 0, connections: 3 },
    });

    request.mockResolvedValueOnce({ ok: true, data: sampleExportBundle });
    const exported = await exportData();
    expect(exported).toEqual({ ok: true, bundle: sampleExportBundle });

    request.mockResolvedValueOnce({ ok: true, data: { videos: 2, collections: 1 } });
    await expect(importData(sampleExportBundle)).resolves.toEqual({
      ok: true,
      imported: { videos: 2, collections: 1 },
    });
  });

  it('rejects an unexpected export shape', async () => {
    request.mockResolvedValue({ ok: true, data: { metadata: {} } });

    expect(await exportData()).toEqual({
      ok: false,
      kind: 'error',
      message: 'The exported data was in an unexpected shape.',
    });
  });
});
