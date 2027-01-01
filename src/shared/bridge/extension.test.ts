import { afterEach, describe, expect, it, vi } from 'vitest';
import { createExtensionBridge } from './extension';
import type { AppEvent } from './protocol';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type RuntimeMessage = { kind?: unknown; payload?: unknown };

function stubRuntimeEvents() {
  const listeners = new Set<(message: RuntimeMessage) => void>();
  const onMessage = {
    addListener: vi.fn((listener: (message: RuntimeMessage) => void) => {
      listeners.add(listener);
    }),
    removeListener: vi.fn((listener: (message: RuntimeMessage) => void) => {
      listeners.delete(listener);
    }),
  };
  vi.stubGlobal('chrome', { runtime: { onMessage } });
  return {
    onMessage,
    emit: (message: RuntimeMessage) => {
      for (const listener of listeners) listener(message);
    },
  };
}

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

  it('maps chat stream chunks to partial events', () => {
    const runtime = stubRuntimeEvents();
    const bridge = createExtensionBridge();
    const events: AppEvent[] = [];
    bridge.subscribeEvents((event) => events.push(event));

    runtime.emit({ kind: 'chat-stream-chunk', payload: { chunk: 'Hello ' } });
    runtime.emit({ kind: 'chat-stream-chunk', payload: { chunk: 'world' } });

    expect(events).toEqual([
      { type: 'partial', id: 'chat', payload: 'Hello ' },
      { type: 'partial', id: 'chat', payload: 'world' },
    ]);
  });

  it('maps agent and ai progress to stage events with label fallbacks', () => {
    const runtime = stubRuntimeEvents();
    const bridge = createExtensionBridge();
    const events: AppEvent[] = [];
    bridge.subscribeEvents((event) => events.push(event));

    runtime.emit({
      kind: 'agent-progress',
      payload: { message: 'Reading transcripts', progress: 0.5 },
    });
    runtime.emit({ kind: 'agent-progress', payload: {} });
    runtime.emit({ kind: 'ai-progress', payload: { message: 'Thinking' } });
    runtime.emit({ kind: 'ai-progress' });

    expect(events).toEqual([
      { type: 'stage', id: 'agent', label: 'Reading transcripts', progress: 0.5 },
      { type: 'stage', id: 'agent', label: 'Working' },
      { type: 'stage', id: 'ai', label: 'Thinking' },
      { type: 'stage', id: 'ai', label: 'Working' },
    ]);
  });

  it('ignores runtime messages with unknown kinds', () => {
    const runtime = stubRuntimeEvents();
    const bridge = createExtensionBridge();
    const events: AppEvent[] = [];
    bridge.subscribeEvents((event) => events.push(event));

    runtime.emit({ kind: 'something-else', payload: { chunk: 'nope' } });
    runtime.emit({});

    expect(events).toEqual([]);
  });

  it('unsubscribes by removing the runtime listener', () => {
    const runtime = stubRuntimeEvents();
    const bridge = createExtensionBridge();
    const events: AppEvent[] = [];
    const unsubscribe = bridge.subscribeEvents((event) => events.push(event));

    expect(runtime.onMessage.addListener).toHaveBeenCalledTimes(1);
    unsubscribe();
    expect(runtime.onMessage.removeListener).toHaveBeenCalledTimes(1);

    runtime.emit({ kind: 'chat-stream-chunk', payload: { chunk: 'late' } });
    expect(events).toEqual([]);
  });

  it('keeps subscribeEvents a no-op without chrome.runtime.onMessage', () => {
    const bridge = createExtensionBridge();
    const handler = vi.fn();

    const unsubscribe = bridge.subscribeEvents(handler);

    expect(handler).not.toHaveBeenCalled();
    expect(() => unsubscribe()).not.toThrow();
  });
});
