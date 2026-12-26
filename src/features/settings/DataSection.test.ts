import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DataSection from './DataSection.svelte';
import { clearData, exportData, importData, loadDataStats } from './api/data';
import { resetProviderSettings } from './api/settings';
import { sampleExportBundle } from './fixtures/sampleData';
import { downloadJson } from '../../shared/fileDownload';
import type { ProviderSettings } from './model';

vi.mock('./api/data', () => ({
  loadDataStats: vi.fn(),
  exportData: vi.fn(),
  importData: vi.fn(),
  clearData: vi.fn(),
}));

vi.mock('./api/settings', () => ({
  resetProviderSettings: vi.fn(),
}));

vi.mock('../../shared/fileDownload', () => ({
  downloadJson: vi.fn(),
}));

const loadDataStatsMock = vi.mocked(loadDataStats);
const exportDataMock = vi.mocked(exportData);
const importDataMock = vi.mocked(importData);
const clearDataMock = vi.mocked(clearData);
const resetProviderSettingsMock = vi.mocked(resetProviderSettings);
const downloadJsonMock = vi.mocked(downloadJson);

const stats = {
  videos: 5,
  collections: 2,
  insights: 1,
  connections: 3,
};

function renderSection(sampleMode = false) {
  const notifications: string[] = [];
  const resets: ProviderSettings[] = [];
  const onNotify = (message: string, tone: 'success' | 'error') => {
    notifications.push(`${message}:${tone}`);
  };
  const onResetSettings = (settings?: ProviderSettings) => {
    if (settings) resets.push(settings);
  };
  render(DataSection, { props: { sampleMode, onNotify, onResetSettings } });
  return { onNotify, notifications, onResetSettings, resets };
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

    const { notifications } = renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Export data' }));

    await waitFor(() => expect(downloadJsonMock).toHaveBeenCalledOnce());
    expect(downloadJsonMock).toHaveBeenCalledWith(
      sampleExportBundle,
      expect.stringMatching(/^youtube-knowledge-shelf-.*\.json$/),
    );
    expect(exportDataMock).toHaveBeenCalledOnce();
    expect(notifications).toContain('Export ready.:success');
  });

  it('exports a labeled sample in sample mode without calling the bridge', async () => {
    const { notifications } = renderSection(true);
    fireEvent.click(screen.getByRole('button', { name: 'Export data' }));

    await waitFor(() => expect(downloadJsonMock).toHaveBeenCalledOnce());
    expect(downloadJsonMock).toHaveBeenCalledWith(
      sampleExportBundle,
      expect.stringMatching(/sample-.*\.json$/),
    );
    expect(exportDataMock).not.toHaveBeenCalled();
    expect(notifications).toContain('Sample export ready. This preview does not persist.:success');
  });

  it('previews an import, imports it, and refreshes stats', async () => {
    importDataMock.mockResolvedValue({
      ok: true,
      imported: { videos: 2, collections: 1 },
    });
    loadDataStatsMock
      .mockResolvedValueOnce({ ok: true, stats })
      .mockResolvedValueOnce({ ok: true, stats: { ...stats, videos: 7 } });

    const { notifications } = renderSection();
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
      expect(notifications).toContain('Imported 2 videos and 1 collections.:success'),
    );
    expect(await screen.findByText('7')).toBeTruthy();
  });

  it('clears library data by default and refreshes stats', async () => {
    clearDataMock.mockResolvedValue({
      ok: true,
      counts: { videos: 0, collections: 0, insights: 0, connections: 0, studies: 0 },
    });
    loadDataStatsMock
      .mockResolvedValueOnce({ ok: true, stats })
      .mockResolvedValueOnce({ ok: true, stats: { ...stats, videos: 0 } });

    const { notifications } = renderSection();
    await screen.findByText('Collections');

    fireEvent.click(screen.getByRole('button', { name: 'Clear data' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Clear data?')).toBeTruthy();
    expect(within(dialog).getByRole('checkbox')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear data' }));

    await waitFor(() => expect(clearDataMock).toHaveBeenCalledWith(false));
    await waitFor(() => expect(notifications).toContain('Data cleared.:success'));
    await waitFor(() => expect(loadDataStatsMock).toHaveBeenCalledTimes(2));
  });

  it('clears everything when the confirmation checkbox is checked', async () => {
    clearDataMock.mockResolvedValue({
      ok: true,
      counts: { videos: 0, collections: 0, insights: 0, connections: 0, studies: 0 },
    });
    loadDataStatsMock.mockResolvedValue({ ok: true, stats });

    const { notifications } = renderSection();
    await screen.findByText('Collections');

    fireEvent.click(screen.getByRole('button', { name: 'Clear data' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('checkbox'), {
      target: { checked: true },
    });
    await waitFor(() => within(dialog).getByRole('button', { name: 'Clear everything' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear everything' }));

    await waitFor(() => expect(clearDataMock).toHaveBeenCalledWith(true));
    await waitFor(() => expect(notifications).toContain('Data cleared.:success'));
  });

  it('resets provider settings and updates the settings panel', async () => {
    resetProviderSettingsMock.mockResolvedValue({
      ok: true,
      settings: { activeProviderId: null, providers: [] },
      reachable: false,
    });

    const { resets } = renderSection();

    fireEvent.click(screen.getByRole('button', { name: 'Reset settings' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset settings' }));

    await waitFor(() => expect(resetProviderSettingsMock).toHaveBeenCalledOnce());
    await waitFor(() => expect(resets).toEqual([{ activeProviderId: null, providers: [] }]));
  });
});
