import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('../../../shared/bridge/extension', () => ({
  createExtensionBridge: () => ({ request }),
}));

import { loadPreferences, savePreferences } from './preferences';

describe('api/preferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns not-connected when the bridge is not connected', async () => {
    request.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected.' },
    });

    expect(await loadPreferences()).toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected.',
    });
  });

  it('normalizes loaded preferences and fills default directions', async () => {
    request.mockResolvedValue({
      ok: true,
      data: { insightDepth: 'deep', directions: ['technical', 'Legal'] },
    });

    expect(await loadPreferences()).toEqual({
      ok: true,
      preferences: {
        insightDepth: 'deep',
        directions: ['technical', 'Legal'],
        activeDirections: ['technical', 'Legal'],
        defaultDirection: undefined,
      },
    });
  });

  it('saves a patch and reloads the stored preferences', async () => {
    request.mockResolvedValueOnce({ ok: true, data: null });
    request.mockResolvedValueOnce({
      ok: true,
      data: { insightDepth: 'standard', directions: ['technical', 'Legal'] },
    });

    await expect(savePreferences({ insightDepth: 'standard' })).resolves.toEqual({
      ok: true,
      preferences: {
        insightDepth: 'standard',
        directions: ['technical', 'Legal'],
        activeDirections: ['technical', 'Legal'],
        defaultDirection: undefined,
      },
    });
    expect(request).toHaveBeenNthCalledWith(1, 'save-preferences', {
      insightDepth: 'standard',
    });
  });
});
