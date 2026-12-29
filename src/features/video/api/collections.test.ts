import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/bridge/bridge', () => ({
  bridge: {
    request: vi.fn(),
  },
}));

import { bridge } from '../../../shared/bridge/bridge';
import { createCollection, loadCollections } from './collections';

const requestMock = vi.mocked(bridge.request);

beforeEach(() => {
  requestMock.mockReset();
});

describe('loadCollections', () => {
  it('returns normalized collection options', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        collections: [
          { id: 'collection-1', name: 'Research' },
          { id: 'collection-2', name: '  Video essays  ' },
          { id: '', name: 'Empty id' },
          { id: 'collection-3', name: '   ' },
          { id: 4, name: 'Bad id' },
        ],
      },
    });

    await expect(loadCollections()).resolves.toEqual({
      ok: true,
      collections: [
        { id: 'collection-1', name: 'Research' },
        { id: 'collection-2', name: 'Video essays' },
      ],
    });
    expect(requestMock).toHaveBeenCalledWith('get-collections');
  });

  it('accepts repository-shaped collections with collectionId', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        collections: [
          { collectionId: 'collection-1', name: 'Research' },
          { collectionId: 'collection-2', name: '  Video essays  ' },
        ],
      },
    });

    await expect(loadCollections()).resolves.toEqual({
      ok: true,
      collections: [
        { id: 'collection-1', name: 'Research' },
        { id: 'collection-2', name: 'Video essays' },
      ],
    });
  });

  it('maps a bridge failure', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    await expect(loadCollections()).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });

  it('rejects a failed background response', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'REQUEST_FAILED', message: 'Collections unavailable.' },
    });

    await expect(loadCollections()).resolves.toEqual({
      ok: false,
      kind: 'error',
      message: 'Collections unavailable.',
    });
  });
});

describe('createCollection', () => {
  it('creates a collection and returns its id and name', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { collection: { collectionId: 'new-collection', name: 'New collection' } },
    });

    await expect(createCollection('  New collection  ')).resolves.toEqual({
      ok: true,
      collection: { id: 'new-collection', name: 'New collection' },
    });
    expect(requestMock).toHaveBeenCalledWith('create-collection', {
      name: 'New collection',
    });
  });

  it('maps a bridge failure', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    await expect(createCollection('New')).resolves.toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
  });
});
