import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudyPageEntry from './StudyPageEntry.svelte';
import { loadStudyDetail } from './api/studies';
import { sampleStudyDetails } from './fixtures/sampleStudies';
import { saveStudyDraft, type StudyDraft } from '../../shared/studyDraft';

vi.mock('./api/studies', () => ({
  loadStudyDetail: vi.fn(),
}));

const loadMock = vi.mocked(loadStudyDetail);

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

beforeEach(() => {
  loadMock.mockReset();
});

function makeDraft(key: string, patch: Partial<StudyDraft> = {}): StudyDraft {
  return {
    key,
    title: 'Draft study',
    content: '# Draft\n\nSome content.',
    sourceIds: ['entry-1'],
    mode: 'analyze',
    depth: 'standard',
    command: '/analyze entry-1 "topic" --depth=standard',
    state: 'open',
    updatedAt: 0,
    ...patch,
  };
}

describe('StudyPageEntry', () => {
  it('loads the real study state and renders not-connected', async () => {
    window.history.replaceState({}, '', '/study.html?study=study-1');
    loadMock.mockResolvedValue({
      ok: false,
      kind: 'not-connected',
      message: 'The study data source is not connected yet.',
    });

    render(StudyPageEntry);

    expect(await screen.findByText('Study not connected')).toBeTruthy();
    expect(loadMock).toHaveBeenCalledWith('study-1');
  });

  it('renders the design sample without a sample banner', async () => {
    window.history.replaceState({}, '', '/study.html?study=study-1&sample=library');

    render(StudyPageEntry);

    expect(screen.queryByText(/Design sample — not real data/)).toBeNull();
    expect(await screen.findByText('Attention, compared')).toBeTruthy();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it('shows an empty state for an unknown sample id', async () => {
    window.history.replaceState({}, '', '/study.html?study=missing&sample=library');

    render(StudyPageEntry);

    expect(await screen.findByText('Study not found')).toBeTruthy();
  });

  it('keeps the saved-study flow when the study param is present', async () => {
    window.history.replaceState({}, '', '/study.html?study=study-1');
    loadMock.mockResolvedValue({ ok: true, study: sampleStudyDetails['study-1']! });

    render(StudyPageEntry);

    expect(await screen.findByRole('heading', { name: 'Attention, compared' })).toBeTruthy();
    expect(loadMock).toHaveBeenCalledWith('study-1');
    expect(screen.queryByRole('button', { name: 'Save to study' })).toBeNull();
  });

  it('renders the draft preview when a draft key is present', async () => {
    await saveStudyDraft(makeDraft('entry-draft-1'));
    window.history.replaceState({}, '', '/study.html?draft=entry-draft-1');

    render(StudyPageEntry);

    expect(await screen.findByRole('heading', { name: 'Draft study' })).toBeTruthy();
    expect(screen.getByText('Unsaved draft')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to study' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeTruthy();
    // Draft mode never loads a saved study.
    expect(loadMock).not.toHaveBeenCalled();
  });

  it('shows the honest empty state for an unknown draft key', async () => {
    window.history.replaceState({}, '', '/study.html?draft=no-such-draft');

    render(StudyPageEntry);

    // The draft load is polled briefly before the missing state is shown.
    expect(
      await screen.findByText('This preview is no longer available', {}, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: '← Back to studies' })?.getAttribute('href')).toBe(
      './studies.html',
    );
    expect(loadMock).not.toHaveBeenCalled();
  });
});
