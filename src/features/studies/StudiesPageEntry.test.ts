import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudiesPageEntry from './StudiesPageEntry.svelte';
import { loadStudies } from './api/studies';

vi.mock('./api/studies', () => ({
  loadStudies: vi.fn(),
}));

const loadMock = vi.mocked(loadStudies);

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

beforeEach(() => {
  loadMock.mockReset();
});

describe('StudiesPageEntry', () => {
  it('loads the real studies state and renders not-connected', async () => {
    loadMock.mockResolvedValue({
      ok: false,
      kind: 'not-connected',
      message: 'The studies data source is not connected yet.',
    });

    render(StudiesPageEntry);

    expect(await screen.findByText('Studies not connected')).toBeTruthy();
    expect(loadMock).toHaveBeenCalledOnce();
  });

  it('renders the design sample in dev without a sample banner', async () => {
    window.history.replaceState({}, '', '/studies.html?sample=library');

    render(StudiesPageEntry);

    expect(screen.queryByText(/Design sample — not real data/)).toBeNull();
    expect(await screen.findByText('Attention, compared')).toBeTruthy();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it('renders the real empty studies library without sample entries', async () => {
    loadMock.mockResolvedValue({
      ok: true,
      response: { items: [], total: 0 },
    });

    render(StudiesPageEntry);

    expect(await screen.findByText('Nothing here yet')).toBeTruthy();
    expect(screen.queryByText('Attention, compared')).toBeNull();
  });

  it('retries after a not-connected state', async () => {
    loadMock
      .mockResolvedValueOnce({
        ok: false,
        kind: 'not-connected',
        message: 'The studies data source is not connected yet.',
      })
      .mockResolvedValueOnce({
        ok: true,
        response: { items: [], total: 0 },
      });

    render(StudiesPageEntry);

    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Nothing here yet')).toBeTruthy();
  });
});
