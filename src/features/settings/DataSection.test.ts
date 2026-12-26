import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DataSection from './DataSection.svelte';
import { exportData, importData, loadDataStats } from './api/data';
import { sampleExportBundle } from './fixtures/sampleData';
import { downloadJson } from '../../shared/fileDownload';

vi.mock('./api/data', () => ({
  loadDataStats: vi.fn(),
  exportData: vi.fn(),
  importData: vi.fn(),
}));

vi.mock('../../shared/fileDownload', () => ({
  downloadJson: vi.fn(),
}));

const loadDataStatsMock = vi.mocked(loadDataStats);
const exportDataMock = vi.mocked(exportData);
const importDataMock = vi.mocked(importData);
const downloadJsonMock = vi.mocked(downloadJson);

const stats = {
  videos: 5,
  collections: 2,
  insights: 1,
  connections: 3,
};

function renderSection(sampleMode = false) {
  const onNotify = vi.fn();
  render(DataSection, { props: { sampleMode, onNotify } });
  return onNotify;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  loadDataStatsMock.mockResolvedValue({ ok: true, stats });
});

describe('DataSection', () => {
  it('loads and shows real stats', async () => {
    renderSection();

    expect(await screen.findByText('Collections')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(loadDataStatsMock).toHaveBeenCalledOnce();
  });

  it('shows an unavailable state when stats are not connected', async () => {
    loadDataStatsMock.mockResolvedValue({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected.',
    });

    renderSection();

    expect(
      await screen.findByText('Stats are unavailable because the bridge is not connected.'),
    ).toBeTruthy();
    expect(screen.queryByText('Videos')).toBeNull();
  });

  it('exports the bridge bundle and notifies success', async () => {
    exportDataMock.mockResolvedValue({ ok: true, bundle: sampleExportBundle });

    const onNotify = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Export data' }));

    await waitFor(() => expect(downloadJsonMock).toHaveBeenCalledOnce());
    expect(downloadJsonMock).toHaveBeenCalledWith(
      sampleExportBundle,
      expect.stringMatching(/^youtube-knowledge-shelf-.*\.json$/),
    );
    expect(onNotify).toHaveBeenCalledWith('Export ready.', 'success');
  });

  it('exports a labeled sample in sample mode without calling the bridge', async () => {
    const onNotify = renderSection(true);
    fireEvent.click(screen.getByRole('button', { name: 'Export data' }));

    await waitFor(() => expect(downloadJsonMock).toHaveBeenCalledOnce());
    expect(downloadJsonMock).toHaveBeenCalledWith(
      sampleExportBundle,
      expect.stringMatching(/sample-.*\.json$/),
    );
    expect(exportDataMock).not.toHaveBeenCalled();
    expect(onNotify).toHaveBeenCalledWith(
      'Sample export ready. This preview does not persist.',
      'success',
    );
  });

  it('previews an import, imports it, and refreshes stats', async () => {
    importDataMock.mockResolvedValue({
      ok: true,
      imported: { videos: 2, collections: 1 },
    });
    loadDataStatsMock
      .mockResolvedValueOnce({ ok: true, stats })
      .mockResolvedValueOnce({ ok: true, stats: { ...stats, videos: 7 } });

    const onNotify = renderSection();
    await screen.findByText('Collections');

    const file = new File([JSON.stringify(sampleExportBundle)], 'export.json', {
      type: 'application/json',
    });
    Object.defineProperty(file, 'text', {
      value: async () => JSON.stringify(sampleExportBundle),
    });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByText(/export\.json: 2 videos and 1 collections\./)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Import' }));

    await waitFor(() => expect(importDataMock).toHaveBeenCalledOnce());
    expect(importDataMock).toHaveBeenCalledWith(sampleExportBundle);
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith('Imported 2 videos and 1 collections.', 'success'),
    );
    expect(await screen.findByText('7')).toBeTruthy();
  });
});
