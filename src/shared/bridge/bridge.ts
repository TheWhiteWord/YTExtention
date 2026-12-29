import type { AppEvent, Bridge, BridgeResult, BridgeStatus } from './protocol';
import { createExtensionBridge } from './extension';

export function createBridge(status: BridgeStatus = 'stub'): Bridge {
  return {
    status,

    async request<T>(): Promise<BridgeResult<T>> {
      return {
        ok: false,
        error: {
          code: 'BRIDGE_NOT_CONNECTED',
          message: 'The bridge is not connected yet.',
        },
      };
    },

    subscribeEvents(handler: (event: AppEvent) => void): () => void {
      void handler;
      return () => {};
    },
  };
}

export const bridge = createExtensionBridge();
