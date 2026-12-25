import { bridge } from '../../../shared/bridge/bridge';
import { normalizeLibraryList, type LibraryListResponse } from '../model';

export type LibraryLoadResult =
  | { ok: true; response: LibraryListResponse }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function loadLibraryVideos(): Promise<LibraryLoadResult> {
  const result = await bridge.request<unknown>('library.list');

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    return { ok: true, response: normalizeLibraryList(result.data) };
  } catch {
    return { ok: false, kind: 'error', message: 'The Library data was in an unexpected shape.' };
  }
}
