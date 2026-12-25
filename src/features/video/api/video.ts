import { bridge } from '../../../shared/bridge/bridge';
import { normalizeVideoDetail, type VideoDetail, type VideoDetailUpdate } from '../model';

export type VideoDetailLoadResult =
  | { ok: true; video: VideoDetail }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function loadVideoDetail(videoId: string): Promise<VideoDetailLoadResult> {
  const result = await bridge.request<unknown>('video.get', { videoId });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    return { ok: true, video: normalizeVideoDetail(result.data) };
  } catch {
    return { ok: false, kind: 'error', message: 'The video data was in an unexpected shape.' };
  }
}

export type VideoDetailUpdateResult =
  | { ok: true; video: VideoDetail }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function updateVideoDetail(
  videoId: string,
  patch: VideoDetailUpdate,
): Promise<VideoDetailUpdateResult> {
  const result = await bridge.request<unknown>('video.update', { videoId, patch });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    return { ok: true, video: normalizeVideoDetail(result.data) };
  } catch {
    return {
      ok: false,
      kind: 'error',
      message: 'The updated video data was in an unexpected shape.',
    };
  }
}
