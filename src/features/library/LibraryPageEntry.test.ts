import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LibraryPageEntry from './LibraryPageEntry.svelte';
import { sampleLibraryVideos } from './fixtures/sampleLibrary';
import { loadLibraryState } from './state/library';

vi.mock('./state/library', () => ({
  initialLibraryState: { status: 'idle' },
  loadLibraryState: vi.fn(),
}));

const loadMock = vi.mocked(loadLibraryState);

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

beforeEach(() => {
  loadMock.mockReset();
});

describe('LibraryPageEntry', () => {
  it('loads the real library state and renders not-connected', async () => {
    loadMock.mockResolvedValue({
      status: 'not-connected',
      message: 'The Library data source is not connected yet.',
    });

    render(LibraryPageEntry);

    expect(await screen.findByText('Library not connected')).toBeTruthy();
    expect(loadMock).toHaveBeenCalledOnce();
  });

  it('renders the labeled design sample in dev', async () => {
    window.history.replaceState({}, '', '/library.html?sample=library');

    render(LibraryPageEntry);

    expect(
      await screen.findByText(
        'Design sample — not real data. This mode is for layout review only.',
      ),
    ).toBeTruthy();
    expect(await screen.findByText('Notes on context windows')).toBeTruthy();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it('passes a deleted id from the URL to the library', async () => {
    window.history.replaceState({}, '', '/library.html?deleted=sample-1');
    loadMock.mockResolvedValue({
      status: 'success',
      items: sampleLibraryVideos,
      total: sampleLibraryVideos.length,
    });

    render(LibraryPageEntry);

    expect(await screen.findByText('Video deleted.')).toBeTruthy();
  });

  it('retries after a not-connected state', async () => {
    loadMock
      .mockResolvedValueOnce({
        status: 'not-connected',
        message: 'The Library data source is not connected yet.',
      })
      .mockResolvedValueOnce({
        status: 'success',
        items: [],
        total: 0,
      });

    render(LibraryPageEntry);

    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Nothing here yet')).toBeTruthy();
  });
});
