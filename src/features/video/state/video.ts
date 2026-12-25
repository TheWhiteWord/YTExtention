import { loadVideoDetail } from '../api/video';
import type { VideoDetail } from '../model';

export type VideoDetailState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; video: VideoDetail }
  | { status: 'empty' }
  | { status: 'error'; message: string; retryable: boolean }
  | { status: 'not-connected'; message: string };

export const initialVideoDetailState: VideoDetailState = { status: 'idle' };

export async function loadVideoDetailState(videoId: string): Promise<VideoDetailState> {
  if (!videoId) {
    return { status: 'empty' };
  }

  const result = await loadVideoDetail(videoId);

  if (result.ok) {
    return { status: 'success', video: result.video };
  }

  if (result.kind === 'not-connected') {
    return { status: 'not-connected', message: result.message };
  }

  return { status: 'error', message: result.message, retryable: true };
}
