import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VideoPageEntry from './VideoPageEntry.svelte';
import {
  loadVideoDraftPolled,
  onVideoDraftsChanged,
  updateVideoDraft,
  type VideoDraft,
} from '../../shared/videoDraft';

vi.mock('../../shared/videoDraft', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/videoDraft')>();
  return {
    ...actual,
    loadVideoDraftPolled: vi.fn(),
    updateVideoDraft: vi.fn(),
    onVideoDraftsChanged: vi.fn(),
  };
});

const loadDraftMock = vi.mocked(loadVideoDraftPolled);
const updateDraftMock = vi.mocked(updateVideoDraft);
const onDraftsChangedMock = vi.mocked(onVideoDraftsChanged);

function makeVideoDraft(key: string): VideoDraft {
  return {
    key,
    metadata: {
      youtubeId: 'yt-1',
      title: 'Metadata title',
      channelName: 'Example channel',
      thumbnailUrl: 'https://img.example/thumb.jpg',
      publishedAt: '2027-01-01T00:00:00.000Z',
      durationSeconds: 612,
      transcript: null,
      chapters: null,
    },
    transcript: null,
    sections: null,
    draft: {
      title: 'Draft video title',
      watchStatus: 'unwatched',
      collectionIds: ['col-1'],
      summary: 'Draft summary',
      notes: 'Draft notes',
      category: 'Draft category',
      tags: ['alpha'],
    },
    options: { collectionId: 'col-1', depth: 'standard', direction: null, instructions: '' },
    state: 'open',
    updatedAt: 0,
  };
}

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  loadDraftMock.mockResolvedValue(makeVideoDraft('key-1'));
  updateDraftMock.mockResolvedValue(undefined);
  onDraftsChangedMock.mockReturnValue(() => {});
});

describe('VideoPageEntry', () => {
  it('loads the dev-only sample detail', async () => {
    window.history.replaceState({}, '', '/video.html?sample=library&video=sample-1');
    render(VideoPageEntry);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Attention fundamentals' })).toBeTruthy(),
    );
    expect(screen.getByText(/Design sample: an introduction to attention/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /All videos/ }).getAttribute('href')).toBe(
      './library.html?sample=library',
    );
  });

  it('offers library collections in the edit dropdown', async () => {
    window.history.replaceState({}, '', '/video.html?sample=library&video=sample-1');
    render(VideoPageEntry);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Attention fundamentals' })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit video' }));

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());
    const collection = screen.getByRole('button', { name: 'Collection: ml' });
    expect(collection.textContent).toContain('ml');
    fireEvent.click(collection);
    await tick();
    expect(screen.getByRole('option', { name: 'research' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add collection' })).toBeNull();
  });

  it('shows not-connected for a production-style request', async () => {
    window.history.replaceState({}, '', '/video.html?video=sample-1');
    render(VideoPageEntry);

    await waitFor(() => expect(screen.getByText('Video is not connected')).toBeTruthy());
  });

  it('renders the draft preview when the url carries a draft key', async () => {
    window.history.replaceState({}, '', '/video.html?draft=key-1');
    render(VideoPageEntry);

    expect(await screen.findByRole('heading', { name: 'Draft video title' })).toBeTruthy();
    expect(screen.getByText('Draft summary')).toBeTruthy();
    expect(screen.getByText('Unsaved draft')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to library' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Regenerate all' })).toBeTruthy();
    expect(loadDraftMock).toHaveBeenCalledWith('key-1');
    // The saved-video loading path never runs for a draft.
    expect(screen.queryByText('No video selected')).toBeNull();
    expect(screen.queryByText('Video is not connected')).toBeNull();
  });
});
