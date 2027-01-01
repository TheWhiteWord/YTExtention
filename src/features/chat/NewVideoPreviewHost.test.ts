import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../video/api/newVideo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../video/api/newVideo')>();
  return {
    ...actual,
    generateVideoInsights: vi.fn(),
    regenerateNewVideoFieldPreview: vi.fn(),
    regenerateNewVideoAllPreview: vi.fn(),
    saveNewVideo: vi.fn(),
    subscribeAiProgress: vi.fn(),
  };
});

vi.mock('../video/api/collections', () => ({
  loadCollections: vi.fn(),
  createCollection: vi.fn(),
}));

import NewVideoPreviewHost from './NewVideoPreviewHost.svelte';
import type { SavableVideo } from './savableVideo';
import {
  generateVideoInsights,
  saveNewVideo,
  subscribeAiProgress,
  type NewVideoInsights,
  type NewVideoSavePayload,
} from '../video/api/newVideo';
import { loadCollections, createCollection } from '../video/api/collections';

const generateMock = vi.mocked(generateVideoInsights);
const saveMock = vi.mocked(saveNewVideo);
const subscribeAiProgressMock = vi.mocked(subscribeAiProgress);
const collectionsMock = vi.mocked(loadCollections);
const createCollectionMock = vi.mocked(createCollection);

let progressHandler: ((label: string) => void) | null = null;
const unsubscribeAiProgressMock = vi.fn();

beforeEach(() => {
  // Default: capture the label handler and hand back a trackable unsubscribe.
  progressHandler = null;
  unsubscribeAiProgressMock.mockReset();
  subscribeAiProgressMock.mockImplementation((handler) => {
    progressHandler = handler;
    return unsubscribeAiProgressMock;
  });
});

const metadata: SavableVideo = {
  youtubeId: 'X5pKRuzYG_Y',
  title: "THIS ISN'T NORMAL: Sam Altman reportedly builds $30M doomsday bunker",
  channelName: 'Fox News Clips',
  thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
  publishedAt: '2026-12-23T00:00:00Z',
  durationSeconds: 207,
  transcript: [{ start: 0, end: 5, text: 'Hello.' }],
  chapters: [],
};

const insights: NewVideoInsights = {
  summary: 'A generated summary.',
  category: 'News & Politics',
  tags: ['ai', 'sam-altman'],
  sections: null,
};

afterEach(() => {
  cleanup();
  generateMock.mockReset();
  saveMock.mockReset();
  subscribeAiProgressMock.mockReset();
  collectionsMock.mockReset();
  createCollectionMock.mockReset();
});

describe('NewVideoPreviewHost', () => {
  it('creates a collection and saves into it', async () => {
    collectionsMock.mockResolvedValue({ ok: true, collections: [] });
    createCollectionMock.mockResolvedValue({
      ok: true,
      collection: { id: 'new-collection', name: 'New collection' },
    });
    generateMock.mockResolvedValue({
      ok: true,
      insights,
      transcript: metadata.transcript,
    });
    saveMock.mockResolvedValue({
      ok: true,
      video: {
        id: 'video-1',
        youtubeId: metadata.youtubeId,
        title: 'Created collection video',
        channelName: metadata.channelName,
        thumbnailUrl: metadata.thumbnailUrl,
        publishedAt: metadata.publishedAt,
        durationSeconds: metadata.durationSeconds,
        watchStatus: 'unwatched',
        collectionIds: ['new-collection'],
        summary: 'A generated summary.',
        notes: null,
        studies: [],
        category: 'News & Politics',
        tags: ['ai', 'sam-altman'],
      },
    });

    render(NewVideoPreviewHost, { metadata, onSaved: vi.fn(), onDiscard: vi.fn() });

    await waitFor(() => expect(screen.getByLabelText('Collection')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Collection'), {
      target: { value: '__new__' },
    });
    await waitFor(() => expect(screen.getByLabelText('New collection name')).toBeTruthy());
    fireEvent.input(screen.getByLabelText('New collection name'), {
      target: { value: 'New collection' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(createCollectionMock).toHaveBeenCalledWith('New collection'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy());

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userInputs: expect.objectContaining({ collections: ['new-collection'] }),
      }),
    );
  });

  it('surfaces the collection error from handleSave without calling the bridge', async () => {
    collectionsMock.mockResolvedValue({ ok: true, collections: [] });
    generateMock.mockResolvedValue({
      ok: true,
      insights,
      transcript: metadata.transcript,
    });

    render(NewVideoPreviewHost, { metadata, onSaved: vi.fn(), onDiscard: vi.fn() });

    await waitFor(() => expect(screen.getByLabelText('Collection')).toBeTruthy());

    const saveButton = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);

    // The disabled button blocks this in the UI; fire it anyway to prove the
    // host's onSave contract never throws and never reaches the bridge.
    await fireEvent.click(saveButton);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Choose a collection before saving this video.',
    );
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('shows the seeded default collections', async () => {
    collectionsMock.mockResolvedValue({
      ok: true,
      collections: [
        { id: 'watch-later', name: '📺 Watch Later' },
        { id: 'learning', name: '🎓 Learning' },
        { id: 'favorites', name: '⭐ Favorites' },
      ],
    });
    generateMock.mockResolvedValue({
      ok: true,
      insights,
      transcript: metadata.transcript,
    });

    render(NewVideoPreviewHost, { metadata, onSaved: vi.fn(), onDiscard: vi.fn() });

    await waitFor(() => expect(screen.getByLabelText('Collection')).toBeTruthy());
    const collectionSelect = screen.getByLabelText('Collection') as HTMLSelectElement;
    expect(within(collectionSelect).getByRole('option', { name: '📺 Watch Later' })).toBeTruthy();
    expect(within(collectionSelect).getByRole('option', { name: '🎓 Learning' })).toBeTruthy();
    expect(within(collectionSelect).getByRole('option', { name: '⭐ Favorites' })).toBeTruthy();
  });

  it('opens the new-entry form with insights, saves, and reports the saved video', async () => {
    collectionsMock.mockResolvedValue({
      ok: true,
      collections: [{ id: 'collection-1', name: 'Research' }],
    });
    generateMock.mockResolvedValue({
      ok: true,
      insights,
      transcript: metadata.transcript,
    });
    saveMock.mockResolvedValue({
      ok: true,
      video: {
        id: 'video-1',
        youtubeId: metadata.youtubeId,
        title: 'Edited title',
        channelName: metadata.channelName,
        thumbnailUrl: metadata.thumbnailUrl,
        publishedAt: metadata.publishedAt,
        durationSeconds: metadata.durationSeconds,
        watchStatus: 'unwatched',
        collectionIds: ['collection-1'],
        summary: 'A generated summary.',
        notes: null,
        studies: [],
        category: 'News & Politics',
        tags: ['ai', 'sam-altman'],
      },
    });
    const onSaved = vi.fn();

    render(NewVideoPreviewHost, { metadata, onSaved, onDiscard: vi.fn() });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy());

    fireEvent.input(screen.getByLabelText('Title'), {
      target: { value: 'Edited title' },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ youtubeId: metadata.youtubeId }),
        userInputs: expect.objectContaining({ collections: ['collection-1'] }),
        aiInsights: expect.objectContaining({ summary: 'A generated summary.' }),
      }),
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('carries the generated sections into the save payload', async () => {
    collectionsMock.mockResolvedValue({
      ok: true,
      collections: [{ id: 'collection-1', name: 'Research' }],
    });
    generateMock.mockResolvedValue({
      ok: true,
      insights: {
        ...insights,
        sections: [
          {
            chapterTitle: 'Introduction',
            chapterIndex: 0,
            title: 'Introduction',
            text: 'First leaf text.',
            entities: ['ai'],
            keyPoints: ['point one'],
            segStart: 0,
            segEnd: 12,
          },
          {
            chapterTitle: null,
            chapterIndex: 1,
            title: 'Deep dive',
            text: 'Second leaf text.',
            entities: [],
            keyPoints: [],
          },
        ],
      },
      transcript: metadata.transcript,
    });
    saveMock.mockResolvedValue({
      ok: true,
      video: {
        id: 'video-1',
        youtubeId: metadata.youtubeId,
        title: metadata.title,
        channelName: metadata.channelName,
        thumbnailUrl: metadata.thumbnailUrl,
        publishedAt: metadata.publishedAt,
        durationSeconds: metadata.durationSeconds,
        watchStatus: 'unwatched',
        collectionIds: ['collection-1'],
        summary: 'A generated summary.',
        notes: null,
        studies: [],
        category: 'News & Politics',
        tags: ['ai', 'sam-altman'],
      },
    });

    render(NewVideoPreviewHost, { metadata, onSaved: vi.fn(), onDiscard: vi.fn() });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    const payload = saveMock.mock.calls[0]?.[0] as NewVideoSavePayload;
    expect(payload.aiInsights.sections).toHaveLength(2);
    expect(payload.aiInsights.sections?.map((section) => section.text)).toEqual([
      'First leaf text.',
      'Second leaf text.',
    ]);
  });

  it('shows the loading overlay with live AI progress stages while preparing', async () => {
    collectionsMock.mockResolvedValue({ ok: true, collections: [] });
    // Never resolves: the host stays in the loading state for this test.
    generateMock.mockReturnValue(new Promise<never>(() => {}));

    const { container } = render(NewVideoPreviewHost, {
      metadata,
      onSaved: vi.fn(),
      onDiscard: vi.fn(),
    });

    await waitFor(() => expect(subscribeAiProgressMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('status').textContent).toBe('Preparing the save preview…');
    expect(screen.getByText(metadata.title)).toBeTruthy();
    expect(screen.getByText('Fox News Clips · 3:27')).toBeTruthy();

    progressHandler?.('Fetching video transcript...');
    await tick();
    expect(screen.getByRole('status').textContent).toBe('Fetching video transcript...');

    progressHandler?.('Generating smart summary...');
    await tick();
    expect(screen.getByRole('status').textContent).toBe('Generating smart summary...');

    const items = [...container.querySelectorAll('.loading-stages li')].map(
      (item) => item.textContent,
    );
    expect(items).toEqual(['Fetching video transcript...', 'Generating smart summary...']);
  });

  it('swaps the overlay for the modal once ready and stops listening', async () => {
    collectionsMock.mockResolvedValue({
      ok: true,
      collections: [{ id: 'collection-1', name: 'Research' }],
    });
    generateMock.mockResolvedValue({
      ok: true,
      insights,
      transcript: metadata.transcript,
    });

    render(NewVideoPreviewHost, { metadata, onSaved: vi.fn(), onDiscard: vi.fn() });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy());
    expect(screen.queryByText('Preparing the save preview…')).toBeNull();
    expect(unsubscribeAiProgressMock).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes from AI progress when destroyed mid-preparation', async () => {
    collectionsMock.mockResolvedValue({ ok: true, collections: [] });
    generateMock.mockReturnValue(new Promise<never>(() => {}));

    const { unmount } = render(NewVideoPreviewHost, {
      metadata,
      onSaved: vi.fn(),
      onDiscard: vi.fn(),
    });

    await waitFor(() => expect(subscribeAiProgressMock).toHaveBeenCalledTimes(1));
    expect(unsubscribeAiProgressMock).not.toHaveBeenCalled();

    unmount();
    expect(unsubscribeAiProgressMock).toHaveBeenCalledTimes(1);
  });
});
