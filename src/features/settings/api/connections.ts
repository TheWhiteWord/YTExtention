import { createExtensionBridge } from '../../../shared/bridge/extension';

const bridge = createExtensionBridge();

export type RefreshConnectionsResult =
  | { ok: true; videosProcessed: number; totalConnections: number }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function mapError(result: {
  ok: false;
  error: { code: string; message: string };
}): RefreshConnectionsResult {
  if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
    return { ok: false, kind: 'not-connected', message: result.error.message };
  }
  return { ok: false, kind: 'error', message: result.error.message };
}

export async function refreshConnections(): Promise<RefreshConnectionsResult> {
  const result = await bridge.request<{
    videosProcessed?: unknown;
    totalConnections?: unknown;
  }>('refresh-connections');

  if (!result.ok) return mapError(result);

  return {
    ok: true,
    videosProcessed: count(result.data?.videosProcessed),
    totalConnections: count(result.data?.totalConnections),
  };
}
