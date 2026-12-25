import { describe, expect, it, vi } from 'vitest';
import { createBridge } from './bridge';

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
