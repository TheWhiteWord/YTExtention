import { bridge } from '../../../shared/bridge/bridge';

export type CollectionOption = {
  id: string;
  name: string;
};

export type LoadCollectionsResult =
  | { ok: true; collections: CollectionOption[] }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function loadCollections(): Promise<LoadCollectionsResult> {
  const result = await bridge.request<{
    collections?: unknown;
    error?: string;
  }>('get-collections');

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const raw = Array.isArray(result.data?.collections) ? result.data.collections : [];
  const collections = raw
    .map((collection: unknown) => {
      if (!collection || typeof collection !== 'object') return null;
      const candidate = collection as { id?: unknown; name?: unknown };
      if (typeof candidate.id !== 'string' || !candidate.id) return null;
      if (typeof candidate.name !== 'string' || !candidate.name.trim()) return null;
      return { id: candidate.id, name: candidate.name.trim() };
    })
    .filter((collection): collection is CollectionOption => collection !== null);

  return { ok: true, collections };
}
