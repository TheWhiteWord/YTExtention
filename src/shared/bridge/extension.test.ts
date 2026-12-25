import { afterEach, describe, expect, it, vi } from 'vitest';
import { createExtensionBridge } from './extension';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createExtensionBridge', () => {
  it('returns not-connected when the extension runtime is unavailable', async () => {
    const bridge = createExtensionBridge();

    const result = await bridge.request('settings.get');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BRIDGE_NOT_CONNECTED');
  });

  it('maps a successful background response to data', async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      success: true,
      data: { activeProviderId: 'home', providers: [] },
    });
    vi.stubGlobal('chrome', { runtime: { sendMessage } });

    const bridge = createExtensionBridge();
    const result = await bridge.request('settings.get');

    expect(result.ok).toBe(true);
    expect(sendMessage).toHaveBeenCalledWith({
      kind: 'settings.get',
      payload: undefined,
      source: 'sidepanel',
    });
    if (!result.ok) throw new Error('expected success');
    expect(result.data).toEqual({ activeProviderId: 'home', providers: [] });
  });

  it('maps a background error to a typed failure', async () => {
    const sendMessage = vi.fn().mockResolvedValue({ success: false, error: 'Provider not found.' });
    vi.stubGlobal('chrome', { runtime: { sendMessage } });

    const bridge = createExtensionBridge();
    const result = await bridge.request('settings.useProvider', { id: 'missing' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('REQUEST_FAILED');
    expect(result.error.message).toBe('Provider not found.');
  });
});
