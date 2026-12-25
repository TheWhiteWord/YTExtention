import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudyPageEntry from './StudyPageEntry.svelte';
import { loadStudyDetail } from './api/studies';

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
});
