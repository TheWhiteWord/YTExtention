import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StudiesPage from './StudiesPage.svelte';
import { sampleStudies } from './fixtures/sampleStudies';
import type { StudiesState } from './state/studies';

afterEach(() => {
  cleanup();
});

function renderPage(state: StudiesState, sampleMode = false, studies = sampleStudies) {
  const onRetry = vi.fn();
  render(StudiesPage, {
    props: {
      state,
      sampleMode,
      sampleStudies: studies,
      onRetry,
    },
  });
  return onRetry;
}

describe('StudiesPage', () => {
  it('renders a not-connected state without sample data', () => {
    renderPage({
      status: 'not-connected',
      message: 'The studies data source is not connected yet.',
    });

    expect(screen.getByText('Studies not connected')).toBeTruthy();
    expect(screen.getByText('The studies data source is not connected yet.')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByText('Design sample')).toBeNull();
  });

  it('renders a loading state without cards', () => {
    renderPage({ status: 'loading' });

    expect(screen.getByText('Loading Studies')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('renders a success list with study metadata and source count', () => {
    renderPage({ status: 'success', items: sampleStudies, total: 3 });

    expect(screen.getByRole('heading', { name: 'Studies' })).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByText('Attention, compared')).toBeTruthy();
    expect(screen.getByText('Study from 4 videos')).toBeTruthy();
    expect(screen.getByText('Channels: Sample Channel · Sample Research')).toBeTruthy();
    expect(screen.queryByText(/Primary source:/)).toBeNull();
    expect(screen.getByText('attention')).toBeTruthy();
    expect(screen.getAllByText('retrieval').length).toBeGreaterThan(0);
    expect(screen.getByText('v3')).toBeTruthy();
    const retrievalSummary = screen
      .getAllByText(/Study from 2 videos/)
      .find((node) => node.textContent?.includes('One source is unavailable.'));
    expect(retrievalSummary).toBeTruthy();
    expect(screen.queryByText('Design sample')).toBeNull();
  });

  it('filters studies by title, tags, and source details, and clears search', async () => {
    renderPage({ status: 'success', items: sampleStudies, total: 3 });

    const search = screen.getByRole('searchbox', { name: 'Search studies' });
    expect(search.getAttribute('placeholder')).toBe('Search by words or meaning');

    await fireEvent.input(search, { target: { value: 'retrieval' } });

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2));
    expect(screen.getByText('Attention, compared')).toBeTruthy();
    expect(screen.getByText('Retrieval review')).toBeTruthy();

    await fireEvent.input(search, { target: { value: 'zzz' } });
    expect(screen.getByText('No matching studies')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
  });

  it('renders an empty state inside the page shell', () => {
    renderPage({ status: 'empty' });

    expect(screen.getByRole('heading', { name: 'Studies' })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Search studies' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeTruthy();
    expect(screen.getByText('No studies yet. Studies are made from several videos.')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('offers a refresh outside sample mode', () => {
    const onRetry = renderPage({ status: 'empty' });

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('does not offer refresh in sample mode', () => {
    renderPage({ status: 'success', items: sampleStudies, total: 3 }, true);

    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
  });

  it('renders an error state and retries when retryable', () => {
    const onRetry = renderPage({
      status: 'error',
      message: 'The studies request failed.',
      retryable: true,
    });

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('The studies request failed.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders partial results with a completeness note', () => {
    renderPage({
      status: 'partial',
      items: sampleStudies.slice(0, 2),
      total: 2,
      message: 'The last page could not be loaded.',
    });

    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByText('Some content is available, but it may be incomplete.')).toBeTruthy();
  });

  it('renders the design sample in sample mode without a sample banner', () => {
    renderPage({ status: 'loading' }, true);

    expect(screen.queryByText(/Design sample — not real data/)).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByText('Design review synthesis')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Open Design review synthesis' })?.getAttribute('href'),
    ).toBe('./study.html?study=study-3&sample=library');
    expect(screen.queryByText('Studies not connected')).toBeNull();
  });

  it('links cards to the individual study route', () => {
    renderPage({ status: 'success', items: sampleStudies, total: 3 }, false);

    expect(
      screen.getByRole('link', { name: 'Open Attention, compared' })?.getAttribute('href'),
    ).toBe('./study.html?study=study-1');
  });

  it('links back to the real or sample Library', () => {
    renderPage({ status: 'loading' }, false);
    expect(screen.getByRole('link', { name: 'Videos' })?.getAttribute('href')).toBe(
      './library.html',
    );

    cleanup();
    renderPage({ status: 'loading' }, true);
    expect(screen.getByRole('link', { name: 'Videos' })?.getAttribute('href')).toBe(
      './library.html?sample=library',
    );
  });
});
