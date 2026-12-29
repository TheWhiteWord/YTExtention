import { bridge } from '../../../shared/bridge/bridge';

export type VideoSavedStatusResult =
  | { ok: true; saved: boolean; entryId: string | null }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function checkVideoSaved(videoId: string): Promise<VideoSavedStatusResult> {
  const result = await bridge.request<{ saved?: unknown; entryId?: unknown }>('check-video-saved', {
    videoId,
  });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  return {
    ok: true,
    saved: result.data?.saved === true,
    entryId: typeof result.data?.entryId === 'string' ? result.data.entryId : null,
  };
}
