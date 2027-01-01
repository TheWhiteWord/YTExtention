import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudyDetailPage from './StudyDetailPage.svelte';
import { updateStudy } from './api/studies';
import { sampleStudyDetails } from './fixtures/sampleStudies';
import type { StudyDetailState } from './state/study';

vi.mock('./api/studies', () => ({
  updateStudy: vi.fn(),
}));

const updateMock = vi.mocked(updateStudy);

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  updateMock.mockReset();
});

function renderPage(state: StudyDetailState, sampleMode = false) {
  const onRetry = vi.fn();
  render(StudyDetailPage, { props: { studyState: state, sampleMode, onRetry } });
  return onRetry;
}

async function openEditDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Edit study' }));
  await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit study' })).toBeTruthy());
}

async function submitTitleEdit(title: string) {
  fireEvent.input(screen.getByLabelText('Title'), { target: { value: title } });
  fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);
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

    await openEditDialog();

    expect(screen.queryByLabelText('Collection 1')).toBeNull();
    expect(screen.queryByLabelText('Watch status')).toBeNull();
  });

  it('saves edits through studies.update and shows a success notice', async () => {
    const study = sampleStudyDetails['study-1']!;
    updateMock.mockResolvedValue({ ok: true, study: { ...study, title: 'Renamed study' } });
    renderPage({ status: 'success', study }, true);

    await openEditDialog();
    await submitTitleEdit('Renamed study');

    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('study-1', {
        title: 'Renamed study',
        category: 'machine learning',
        tags: ['attention', 'retrieval'],
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Renamed study' })).toBeTruthy(),
    );
    expect(screen.getByText('Study updated.')).toBeTruthy();
    expect(screen.queryByText(/not wired/i)).toBeNull();
  });

  it('keeps the old values and shows the error when saving fails', async () => {
    const study = sampleStudyDetails['study-1']!;
    updateMock.mockResolvedValue({
      ok: false,
      kind: 'error',
      message: 'Study not found: study-1',
    });
    renderPage({ status: 'success', study }, true);

    await openEditDialog();
    await submitTitleEdit('Renamed study');

    await waitFor(() =>
      expect(screen.getAllByText('Study not found: study-1').length).toBeGreaterThan(0),
    );
    // The saved view never moves to the unsaved title.
    expect(screen.getByRole('heading', { name: 'Attention, compared' })).toBeTruthy();
    expect(screen.queryByText('Study updated.')).toBeNull();
    expect(screen.queryByText(/not wired/i)).toBeNull();
  });

  it('shows the honest bridge error when the save is not connected', async () => {
    const study = sampleStudyDetails['study-1']!;
    updateMock.mockResolvedValue({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
    renderPage({ status: 'success', study }, true);

    await openEditDialog();
    await submitTitleEdit('Renamed study');

    await waitFor(() =>
      expect(screen.getAllByText('The bridge is not connected yet.').length).toBeGreaterThan(0),
    );
    expect(screen.getByRole('heading', { name: 'Attention, compared' })).toBeTruthy();
    expect(screen.queryByText('Study updated.')).toBeNull();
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

  describe('inline content edit', () => {
    it('saves content through studies.update and shows a success notice', async () => {
      const study = sampleStudyDetails['study-1']!;
      updateMock.mockResolvedValue({
        ok: true,
        study: { ...study, content: 'Revised body', version: study.version + 1 },
      });
      renderPage({ status: 'success', study }, true);

      await fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
      await fireEvent.input(screen.getByRole('textbox', { name: 'Content' }), {
        target: { value: 'Revised body' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(updateMock).toHaveBeenCalledWith('study-1', { content: 'Revised body' }),
      );
      await waitFor(() => expect(screen.getByText('Study updated.')).toBeTruthy());
      // The editor closes and the saved content renders.
      await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Content' })).toBeNull());
      expect(screen.getByText('Revised body')).toBeTruthy();
    });

    it('keeps the editor open and shows the error when the content save fails', async () => {
      const study = sampleStudyDetails['study-1']!;
      updateMock.mockResolvedValue({
        ok: false,
        kind: 'error',
        message: 'Study not found: study-1',
      });
      renderPage({ status: 'success', study }, true);

      await fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
      await fireEvent.input(screen.getByRole('textbox', { name: 'Content' }), {
        target: { value: 'Revised body' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(screen.getAllByText('Study not found: study-1').length).toBeGreaterThan(0),
      );
      // The editor stays open with the unsaved text; the saved view is unchanged.
      expect(screen.getByRole('textbox', { name: 'Content' })).toHaveProperty(
        'value',
        'Revised body',
      );
      expect(screen.getByRole('heading', { name: 'Attention, compared' })).toBeTruthy();
      expect(screen.queryByText('Study updated.')).toBeNull();
    });

    it('shows no AI-edit button on a saved study', () => {
      renderPage({ status: 'success', study: sampleStudyDetails['study-1']! }, true);

      expect(screen.getByRole('button', { name: 'Edit content' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Edit with AI' })).toBeNull();
    });
  });
});
