import { loadLibraryVideos } from '../api/library';
import type { LibraryVideo } from '../model';

export type LibraryState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; items: readonly LibraryVideo[]; total: number }
  | { status: 'empty' }
  | { status: 'error'; message: string; retryable: boolean }
  | { status: 'partial'; items: readonly LibraryVideo[]; total: number; message: string }
  | { status: 'not-connected'; message: string };

export const initialLibraryState: LibraryState = { status: 'idle' };

export async function loadLibraryState(): Promise<LibraryState> {
  const result = await loadLibraryVideos();

  if (result.ok) {
    if (result.response.items.length === 0) {
      return { status: 'empty' };
    }
    return {
      status: 'success',
      items: result.response.items,
      total: result.response.total,
    };
  }

  if (result.kind === 'not-connected') {
    return { status: 'not-connected', message: result.message };
  }

  return { status: 'error', message: result.message, retryable: true };
}
