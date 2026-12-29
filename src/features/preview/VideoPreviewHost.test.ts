import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VideoPreviewHost from './VideoPreviewHost.svelte';
import {
  aiEditVideoFieldPreview,
  regenerateVideoAllPreview,
  regenerateVideoFieldPreview,
  updateVideoDetail,
} from '../video/api/video';
import { createCollection, loadCollections } from '../video/api/collections';
import { sampleVideoDetails } from '../video/fixtures/sampleVideoDetails';

vi.mock('../video/api/collections', () => ({
  loadCollections: vi.fn(),
  createCollection: vi.fn(),
}));

vi.mock('../video/api/video', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../video/api/video')>();
  return {
    ...actual,
    updateVideoDetail: vi.fn(),
    regenerateVideoFieldPreview: vi.fn(),
    aiEditVideoFieldPreview: vi.fn(),
    regenerateVideoAllPreview: vi.fn(),
  };
});

const updateMock = vi.mocked(updateVideoDetail);
const regenerateMock = vi.mocked(regenerateVideoFieldPreview);
const aiEditMock = vi.mocked(aiEditVideoFieldPreview);
const regenerateAllMock = vi.mocked(regenerateVideoAllPreview);
const loadCollectionsMock = vi.mocked(loadCollections);
const createCollectionMock = vi.mocked(createCollection);

beforeEach(() => {
  loadCollectionsMock.mockResolvedValue({ ok: true, collections: [] });
  createCollectionMock.mockReset();
});

afterEach(() => {
  cleanup();
  updateMock.mockReset();
  regenerateMock.mockReset();
  aiEditMock.mockReset();
  regenerateAllMock.mockReset();
  loadCollectionsMock.mockReset();
  createCollectionMock.mockReset();
  loadCollectionsMock.mockResolvedValue({ ok: true, collections: [] });
});

describe('VideoPreviewHost', () => {
  const video = sampleVideoDetails[0]!;

  it('saves a full preview through updateVideoDetail and reports the updated video', async () => {
    const updated = { ...video, title: 'Renamed host preview' };
    updateMock.mockResolvedValue({ ok: true, video: updated });
    const onSaved = vi.fn();

    render(VideoPreviewHost, {
      props: {
        video,
        mode: 'saved-full',
        collections: ['ml'],
        onSaved,
        onDiscard: vi.fn(),
      },
    });

    fireEvent.input(screen.getByLabelText('Title'), {
      target: { value: 'Renamed host preview' },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith(
      video.id,
      expect.objectContaining({ title: 'Renamed host preview' }),
    );
    expect(onSaved).toHaveBeenCalledWith(updated);
  });

  it('creates a collection in the saved preview and saves into it', async () => {
    loadCollectionsMock.mockResolvedValue({
      ok: true,
      collections: [{ id: 'ml', name: 'Machine learning' }],
    });
    createCollectionMock.mockResolvedValue({
      ok: true,
      collection: { id: 'new-collection', name: 'New collection' },
    });
    updateMock.mockResolvedValue({
      ok: true,
      video: { ...video, collectionIds: ['new-collection'] },
    });

    render(VideoPreviewHost, {
      props: {
        video,
        mode: 'saved-full',
        collections: ['ml'],
        onSaved: vi.fn(),
        onDiscard: vi.fn(),
      },
    });

    await waitFor(() => expect(screen.getByLabelText('Collection')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Collection'), {
      target: { value: '__new__' },
    });
    await waitFor(() => expect(screen.getByLabelText('New collection name')).toBeTruthy());
    fireEvent.input(screen.getByLabelText('New collection name'), {
      target: { value: 'New collection' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(createCollectionMock).toHaveBeenCalledWith('New collection'));
    await waitFor(() =>
      expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe(
        'new-collection',
      ),
    );

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith(
      video.id,
      expect.objectContaining({ collectionIds: ['new-collection'] }),
    );
  });

  it('regenerates a targeted field and saves only that dirty field', async () => {
    regenerateMock.mockResolvedValue({ ok: true, value: 'Targeted host summary' });
    updateMock.mockResolvedValue({
      ok: true,
      video: { ...video, summary: 'Targeted host summary' },
    });
    const onSaved = vi.fn();

    render(VideoPreviewHost, {
      props: {
        video,
        mode: 'saved-targeted',
        targetField: 'summary',
        actionKind: 'regeneration',
        collections: ['ml'],
        onSaved,
        onDiscard: vi.fn(),
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));

    await waitFor(() => expect(regenerateMock).toHaveBeenCalledWith(video.id, 'summary', ''));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(
      'Targeted host summary',
    );

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith(video.id, {
      summary: 'Targeted host summary',
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('regenerates all fields through the bulk preview API and saves them', async () => {
    regenerateAllMock.mockResolvedValue({
      ok: true,
      newValues: {
        summary: 'Bulk host summary',
        category: 'Programming',
        tags: ['js', 'web'],
      },
      errors: {},
    });
    updateMock.mockResolvedValue({
      ok: true,
      video: {
        ...video,
        summary: 'Bulk host summary',
        category: 'Programming',
        tags: ['js', 'web'],
      },
    });
    const onSaved = vi.fn();

    render(VideoPreviewHost, {
      props: {
        video,
        mode: 'saved-full',
        collections: ['ml'],
        onSaved,
        onDiscard: vi.fn(),
      },
    });

    fireEvent.input(screen.getByLabelText(/Instructions for the next action/), {
      target: { value: 'Refresh everything' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Regenerate all' }));

    await waitFor(() =>
      expect(regenerateAllMock).toHaveBeenCalledWith(video.id, 'Refresh everything'),
    );
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(
      'Bulk host summary',
    );

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith(
      video.id,
      expect.objectContaining({
        summary: 'Bulk host summary',
        category: 'Programming',
        tags: ['js', 'web'],
      }),
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('runs an AI edit through the no-context preview API', async () => {
    aiEditMock.mockResolvedValue({ ok: true, value: 'AI-edited host summary' });
    const onSaved = vi.fn();

    render(VideoPreviewHost, {
      props: {
        video,
        mode: 'saved-targeted',
        targetField: 'summary',
        actionKind: 'ai-edit',
        collections: ['ml'],
        onSaved,
        onDiscard: vi.fn(),
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'AI edit' }));

    await waitFor(() => expect(aiEditMock).toHaveBeenCalledWith(video.id, 'summary', ''));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(
      'AI-edited host summary',
    );
  });
});
