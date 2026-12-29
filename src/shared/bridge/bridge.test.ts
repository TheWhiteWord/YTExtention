import { describe, expect, it, vi } from 'vitest';
import { bridge, createBridge } from './bridge';

describe('bridge stub', () => {
  it('returns BRIDGE_NOT_CONNECTED for commands', async () => {
    const bridge = createBridge();

    const result = await bridge.request('library.list');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BRIDGE_NOT_CONNECTED');
    expect(result.error.message).toContain('not connected');
  });

  it('subscribes and unsubscribes without emitting events', () => {
    const bridge = createBridge();
    const handler = vi.fn();
    const unsubscribe = bridge.subscribeEvents(handler);
    unsubscribe();

    expect(handler).not.toHaveBeenCalled();
  });
});

describe('extension bridge', () => {
  it('routes commands through chrome.runtime.sendMessage', async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      success: true,
      data: { collections: [] },
    });
    vi.stubGlobal('chrome', { runtime: { sendMessage } });

    const result = await bridge.request('get-collections');

    expect(sendMessage).toHaveBeenCalledWith({
      kind: 'get-collections',
      payload: undefined,
      source: 'sidepanel',
    });
    expect(result).toEqual({ ok: true, data: { collections: [] } });
    vi.unstubAllGlobals();
  });
});
