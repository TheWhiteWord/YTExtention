import type { AppEvent, Bridge, BridgeCommand, BridgeResult, BridgeStatus } from './protocol';

type Runtime = {
  sendMessage: (message: unknown) => Promise<unknown>;
};

function runtime(): Runtime | null {
  const candidate = (globalThis as unknown as { chrome?: { runtime?: { sendMessage?: unknown } } })
    .chrome;
  const sendMessage = candidate?.runtime?.sendMessage;
  return typeof sendMessage === 'function' ? ({ sendMessage } as Runtime) : null;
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
      void handler;
      return () => {};
    },
  };
}
