import { bridge } from '../../../shared/bridge/bridge';

export type CollectionOption = {
  id: string;
  name: string;
};

export type LoadCollectionsResult =
  | { ok: true; collections: CollectionOption[] }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function createCollection(name: string): Promise<
  | {
      ok: true;
      collection: CollectionOption;
    }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string }
> {
  const trimmed = name.trim();
  if (!trimmed) {
    return { ok: false, kind: 'error', message: 'Enter a collection name.' };
  }

  const result = await bridge.request<{
    collection?: { id?: unknown; collectionId?: unknown; name?: unknown };
  }>('create-collection', { name: trimmed });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const raw = result.data?.collection;
  const id =
    typeof raw?.id === 'string' && raw.id
      ? raw.id
      : typeof raw?.collectionId === 'string' && raw.collectionId
        ? raw.collectionId
        : '';
  const collectionName =
    typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim() : trimmed;

  if (!id || !collectionName) {
    return {
      ok: false,
      kind: 'error',
      message: 'The collection was created without an id or name.',
    };
  }

  return { ok: true, collection: { id, name: collectionName } };
}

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
      const candidate = collection as { id?: unknown; collectionId?: unknown; name?: unknown };
      const id =
        typeof candidate.id === 'string' && candidate.id
          ? candidate.id
          : typeof candidate.collectionId === 'string' && candidate.collectionId
            ? candidate.collectionId
            : '';
      if (!id) return null;
      if (typeof candidate.name !== 'string' || !candidate.name.trim()) return null;
      return { id, name: candidate.name.trim() };
    })
    .filter((collection): collection is CollectionOption => collection !== null);

  return { ok: true, collections };
}
