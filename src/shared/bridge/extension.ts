import type { AppEvent, Bridge, BridgeCommand, BridgeResult, BridgeStatus } from './protocol';

type Runtime = {
  sendMessage: (message: unknown) => Promise<unknown>;
};

type RuntimeMessage = {
  kind?: unknown;
  payload?: unknown;
};

type RuntimeEvents = {
  addListener: (listener: (message: RuntimeMessage) => void) => void;
  removeListener: (listener: (message: RuntimeMessage) => void) => void;
};

type ChromeCandidate = {
  runtime?: {
    sendMessage?: unknown;
    onMessage?: RuntimeEvents;
  };
};

function chromeRuntime(): ChromeCandidate['runtime'] {
  return (globalThis as unknown as { chrome?: ChromeCandidate }).chrome?.runtime;
}

function runtime(): Runtime | null {
  const sendMessage = chromeRuntime()?.sendMessage;
  return typeof sendMessage === 'function' ? ({ sendMessage } as Runtime) : null;
}

function runtimeEvents(): RuntimeEvents | null {
  const onMessage = chromeRuntime()?.onMessage;
  return onMessage &&
    typeof onMessage.addListener === 'function' &&
    typeof onMessage.removeListener === 'function'
    ? onMessage
    : null;
}

// Map the background's streaming notifications onto AppEvents. Kinds the bridge
// does not know are ignored so unrelated runtime traffic never reaches handlers.
function toAppEvent(message: RuntimeMessage): AppEvent | null {
  const payload = message.payload as
    { chunk?: unknown; message?: unknown; progress?: unknown } | undefined;

  switch (message.kind) {
    case 'chat-stream-chunk':
      return { type: 'partial', id: 'chat', payload: payload?.chunk };
    case 'agent-progress':
      return {
        type: 'stage',
        id: 'agent',
        label: typeof payload?.message === 'string' ? payload.message : 'Working',
        ...(typeof payload?.progress === 'number' ? { progress: payload.progress } : {}),
      };
    case 'ai-progress':
      return {
        type: 'stage',
        id: 'ai',
        label: typeof payload?.message === 'string' ? payload.message : 'Working',
      };
    default:
      return null;
  }
}

function notConnected(): BridgeResult<never> {
  return {
    ok: false,
    error: {
      code: 'BRIDGE_NOT_CONNECTED',
      message: 'The settings bridge is not connected yet.',
    },
  };
}

export function createExtensionBridge(status: BridgeStatus = 'connected'): Bridge {
  return {
    status,

    async request<T>(command: BridgeCommand, payload?: unknown): Promise<BridgeResult<T>> {
      const sendMessage = runtime()?.sendMessage;
      if (!sendMessage) return notConnected();

      try {
        const response = await sendMessage({ kind: command, payload, source: 'sidepanel' });
        if (!response || typeof response !== 'object') {
          return {
            ok: false,
            error: { code: 'REQUEST_FAILED', message: 'The background did not return a response.' },
          };
        }

        const record = response as { success?: unknown; data?: unknown; error?: unknown };
        if (record.success !== true) {
          return {
            ok: false,
            error: {
              code: 'REQUEST_FAILED',
              message:
                typeof record.error === 'string' ? record.error : 'The settings request failed.',
            },
          };
        }

        return { ok: true, data: record.data as T };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: 'REQUEST_FAILED',
            message: error instanceof Error ? error.message : 'The settings request failed.',
          },
        };
      }
    },

    subscribeEvents(handler: (event: AppEvent) => void): () => void {
      // Tests/jsdom have no chrome.runtime.onMessage; stay a no-op there.
      const events = runtimeEvents();
      if (!events) return () => {};

      const listener = (message: RuntimeMessage) => {
        const event = toAppEvent(message);
        if (event) handler(event);
      };
      events.addListener(listener);
      return () => events.removeListener(listener);
    },
  };
}
