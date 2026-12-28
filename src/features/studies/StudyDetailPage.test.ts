import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StudyDetailPage from './StudyDetailPage.svelte';
import { sampleStudyDetails } from './fixtures/sampleStudies';
import type { StudyDetailState } from './state/study';

afterEach(() => {
  cleanup();
});

function renderPage(state: StudyDetailState, sampleMode = false) {
  const onRetry = vi.fn();
  render(StudyDetailPage, { props: { studyState: state, sampleMode, onRetry } });
  return onRetry;
}

describe('StudyDetailPage', () => {
  it('renders sample metadata, content, sources, and tags', () => {
    renderPage({ status: 'success', study: sampleStudyDetails['study-1']! }, true);

    expect(screen.getByRole('heading', { name: 'Attention, compared' })).toBeTruthy();
    expect(screen.getByText('machine learning')).toBeTruthy();
    expect(screen.queryByText('Category')).toBeNull();
    expect(screen.getByText('v3')).toBeTruthy();
    expect(screen.getByText('Content')).toBeTruthy();
    expect(screen.getByText('Key themes')).toBeTruthy();
    expect(screen.getByText('Attention as a routing problem')).toBeTruthy();
    expect(screen.getByText('Source videos')).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(5);
    expect(screen.getByRole('link', { name: 'Attention fundamentals' })?.getAttribute('href')).toBe(
      'https://www.youtube.com/watch?v=sample-1',
    );
    expect(screen.getAllByText('ml').length).toBeGreaterThan(0);
    expect(screen.getByText('10 min')).toBeTruthy();
    expect(screen.getByText('8 min')).toBeTruthy();
    expect(screen.getByText('15 min')).toBeTruthy();
    expect(screen.getByText('12 min')).toBeTruthy();
    expect(screen.getByText('attention')).toBeTruthy();
    expect(screen.getByText('Version')).toBeTruthy();
    expect(screen.getByText('Created')).toBeTruthy();
    expect(screen.getByText('Updated')).toBeTruthy();
    expect(screen.queryByText('Tags')).toBeNull();
    expect(screen.getByText('retrieval')).toBeTruthy();
    expect(screen.getAllByText('attention')).toHaveLength(1);
    expect(screen.queryByText(/Primary source:/)).toBeNull();
  });

  it('opens a study edit form with only study fields', async () => {
    renderPage({ status: 'success', study: sampleStudyDetails['study-1']! }, true);

    fireEvent.click(screen.getByRole('button', { name: 'Edit study' }));

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit study' })).toBeTruthy());
    expect(screen.queryByLabelText('Collection 1')).toBeNull();
    expect(screen.queryByLabelText('Watch status')).toBeNull();
  });

  it('updates the study preview locally and shows the prototype notice', async () => {
    renderPage({ status: 'success', study: sampleStudyDetails['study-1']! }, true);

    fireEvent.click(screen.getByRole('button', { name: 'Edit study' }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit study' })).toBeTruthy());

    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed study' } });
    fireEvent.input(screen.getByLabelText('Category 1'), {
      target: { value: 'Machine learning (revised)' },
    });
    fireEvent.input(screen.getByLabelText('Tag 1'), { target: { value: 'attention (revised)' } });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByText('Renamed study')).toBeTruthy());
    expect(screen.getByText('Machine learning (revised)')).toBeTruthy();
    expect(screen.getByText('attention (revised)')).toBeTruthy();
    expect(screen.getByText(/Library saving is not wired yet/)).toBeTruthy();
  });

  it('labels missing source metadata instead of hiding it', () => {
    renderPage({ status: 'success', study: sampleStudyDetails['study-2']! }, false);

    expect(screen.getByText('Source unavailable')).toBeTruthy();
    expect(screen.getByText('Unknown duration')).toBeTruthy();
    expect(screen.getByText('v1')).toBeTruthy();
  });

  it('links back to the sample or real Studies list', () => {
    renderPage({ status: 'loading' }, true);
    expect(screen.getByRole('link', { name: /Studies/ })?.getAttribute('href')).toBe(
      './studies.html?sample=library',
    );

    cleanup();
    renderPage({ status: 'loading' }, false);
    expect(screen.getByRole('link', { name: /Studies/ })?.getAttribute('href')).toBe(
      './studies.html',
    );
  });

  it('renders a loading state', () => {
    renderPage({ status: 'loading' });

    expect(screen.getByText('Loading study')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('renders a not-connected state and retries', () => {
    const onRetry = renderPage({
      status: 'not-connected',
      message: 'The study data source is not connected yet.',
    });

    expect(screen.getByText('Study not connected')).toBeTruthy();
    expect(screen.getByText('The study data source is not connected yet.')).toBeTruthy();

    screen.getByRole('button', { name: 'Retry' }).click();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders an empty state', () => {
    renderPage({ status: 'empty' });

    expect(screen.getByText('Study not found')).toBeTruthy();
  });
});
