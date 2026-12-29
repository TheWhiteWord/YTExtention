import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LibraryPage from './LibraryPage.svelte';
import { sampleLibraryVideos } from './fixtures/sampleLibrary';
import type { LibraryState } from './state/library';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderPage(state: LibraryState, sampleMode = false, deletedId = '') {
  const onRetry = vi.fn();
  render(LibraryPage, {
    props: {
      state,
      sampleMode,
      sampleVideos: sampleLibraryVideos,
      onRetry,
      deletedId,
    },
  });
  return onRetry;
}

describe('LibraryPage', () => {
  it('renders a not-connected state without sample data', () => {
    renderPage({
      status: 'not-connected',
      message: 'The Library data source is not connected yet.',
    });

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText('Library not connected')).toBeTruthy();
    expect(screen.getByText('The Library data source is not connected yet.')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByText('Design sample')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('renders a loading state without cards', () => {
    renderPage({ status: 'loading' });

    expect(screen.getByText('Loading Library')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('renders a success list with card metadata', () => {
    renderPage({
      status: 'success',
      items: sampleLibraryVideos.slice(0, 3),
      total: 3,
    });

    expect(screen.getByRole('heading', { name: 'My shelf' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Videos' })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    const videoLink = screen
      .getAllByRole('link')
      .find((link) => link.getAttribute('href')?.startsWith('./video.html?video=sample-1'));
    expect(videoLink?.getAttribute('href')).toBe('./video.html?video=sample-1');
    expect(screen.getByText('Attention fundamentals')).toBeTruthy();
    expect(screen.getAllByText('Sample Channel')).toHaveLength(3);
    expect(screen.getByText('10 min')).toBeTruthy();
    expect(screen.getByText('Finished')).toBeTruthy();
    expect(screen.queryByText('Design sample')).toBeNull();
  });

  it('renders an empty state inside the page shell', () => {
    renderPage({ status: 'empty' });

    expect(screen.getByRole('heading', { name: 'My shelf' })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Search videos' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeTruthy();
    expect(screen.getByText('No saved videos yet.')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('renders an error state and retries', () => {
    const onRetry = renderPage({
      status: 'error',
      message: 'The Library request failed.',
      retryable: true,
    });

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('The Library request failed.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders partial results with a completeness note', () => {
    renderPage({
      status: 'partial',
      items: sampleLibraryVideos.slice(0, 2),
      total: 2,
      message: 'The last page could not be loaded.',
    });

    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByText('Some content is available, but it may be incomplete.')).toBeTruthy();
  });

  it('shows a deletion notice when returning with a deleted id', () => {
    renderPage(
      {
        status: 'success',
        items: sampleLibraryVideos.slice(0, 2),
        total: 2,
      },
      false,
      'sample-1',
    );

    expect(screen.getByText('Video deleted.')).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('removes a deleted sample card and hides the notice after two seconds', async () => {
    vi.useFakeTimers();

    renderPage({ status: 'idle' }, true, 'sample-1');
    await act(async () => {});

    expect(screen.getByText('Video deleted.')).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(5);

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByText('Video deleted.')).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(5);
  });

  it('renders the design sample only in sample mode', () => {
    renderPage({ status: 'idle' }, true);

    expect(screen.queryByText(/Design sample — not real data/)).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(6);
    const videoLink = screen
      .getAllByRole('link')
      .find((link) => link.getAttribute('href')?.startsWith('./video.html?video=sample-1'));
    expect(videoLink?.getAttribute('href')).toBe('./video.html?video=sample-1&sample=library');
    expect(screen.getByText('Notes on context windows')).toBeTruthy();
    expect(screen.queryByText('Library not connected')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Search videos' })).toBeTruthy();
  });

  it('links Studies to the studies page, including the sample query in dev', () => {
    renderPage({ status: 'success', items: sampleLibraryVideos.slice(0, 2), total: 2 });
    expect(screen.getByRole('link', { name: 'Studies' })?.getAttribute('href')).toBe(
      './studies.html',
    );

    cleanup();
    renderPage({ status: 'idle' }, true);
    expect(screen.getByRole('link', { name: 'Studies' })?.getAttribute('href')).toBe(
      './studies.html?sample=library',
    );
  });

  it('filters the list and clears the search', async () => {
    renderPage({ status: 'idle' }, true);

    const search = screen.getByRole('searchbox', { name: 'Search videos' });
    await fireEvent.input(search, { target: { value: 'attention' } });

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));
    expect(screen.getByText('Attention fundamentals')).toBeTruthy();

    await fireEvent.input(search, { target: { value: 'zzz' } });
    expect(screen.getByText('No matching videos')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(6));
  });
});
