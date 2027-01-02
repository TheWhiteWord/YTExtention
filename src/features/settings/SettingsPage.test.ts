import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsPage from './SettingsPage.svelte';
import { emptyProviderSettings, sampleProviderSettings } from './fixtures/sampleProviders';
import { sampleDataStats } from './fixtures/sampleData';
import { samplePreferences } from './fixtures/samplePreferences';
import type { ProviderSettings } from './model';
import type { SettingsState } from './state/settings';

vi.mock('./api/settings', () => ({
  saveProvider: vi.fn(),
  testProvider: vi.fn(),
  useProvider: vi.fn(),
  deleteProvider: vi.fn(),
}));

vi.mock('./api/data', () => ({
  loadDataStats: vi.fn(),
  exportData: vi.fn(),
  importData: vi.fn(),
}));

vi.mock('./api/preferences', () => ({
  loadPreferences: vi.fn(),
  savePreferences: vi.fn(),
}));

vi.mock('./api/connections', () => ({
  refreshConnections: vi.fn(),
}));

import { deleteProvider, saveProvider, testProvider, useProvider } from './api/settings';
import { loadDataStats } from './api/data';
import { loadPreferences, savePreferences } from './api/preferences';
import { refreshConnections } from './api/connections';

const saveProviderMock = vi.mocked(saveProvider);
const testProviderMock = vi.mocked(testProvider);
const useProviderMock = vi.mocked(useProvider);
const deleteProviderMock = vi.mocked(deleteProvider);
const loadDataStatsMock = vi.mocked(loadDataStats);
const loadPreferencesMock = vi.mocked(loadPreferences);
const savePreferencesMock = vi.mocked(savePreferences);
const refreshConnectionsMock = vi.mocked(refreshConnections);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

beforeEach(() => {
  loadDataStatsMock.mockResolvedValue({ ok: true, stats: sampleDataStats });
  loadPreferencesMock.mockResolvedValue({ ok: true, preferences: samplePreferences });
});

function renderPage(state: SettingsState, sampleMode = false) {
  const onRetry = vi.fn();
  render(SettingsPage, { props: { settingsState: state, sampleMode, onRetry } });
  return onRetry;
}

function provider(
  id: string,
  name: string,
  active: boolean,
): ProviderSettings['providers'][number] {
  return {
    id,
    name,
    baseUrl: 'https://example.com',
    apiKey: '',
    model: 'model',
    embedModel: 'embed',
    isActive: active,
    saved: true,
    createdAt: null,
    updatedAt: null,
  };
}

describe('SettingsPage', () => {
  it('renders saved providers and the active provider', () => {
    renderPage({ status: 'ready', settings: sampleProviderSettings });

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Provider' })).toBeTruthy();
    expect(screen.getByText('Home server')).toBeTruthy();
    expect(screen.getByText('Cloud endpoint')).toBeTruthy();
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
    const providerCards = screen
      .getAllByRole('article')
      .filter((node) => node.classList.contains('provider-card'));
    expect(providerCards).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Use Cloud endpoint' })).toBeTruthy();
  });

  it('renders the page with no providers, defaults, and data counts', async () => {
    renderPage({ status: 'ready', settings: emptyProviderSettings });

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByText('No providers yet.')).toBeTruthy();
    expect(
      screen.queryAllByRole('article').filter((node) => node.classList.contains('provider-card')),
    ).toHaveLength(0);

    const preferences = screen.getByRole('region', { name: 'Preferences' });
    await waitFor(() => expect(within(preferences).getByText('Standard')).toBeTruthy());
    expect(within(preferences).getByRole('checkbox', { name: 'Technical' })).toBeTruthy();

    const data = screen.getByRole('region', { name: 'Data' });
    await waitFor(() => expect(within(data).getByText('Videos')).toBeTruthy());
    expect(within(data).getByText('2')).toBeTruthy();
    expect(within(data).getByText('Collections')).toBeTruthy();
    expect(within(data).getByText('1')).toBeTruthy();
  });

  it('shows saved preferences when they differ from the defaults', async () => {
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: {
        ...samplePreferences,
        insightDepth: 'deep',
        directions: ['legal'],
        activeDirections: ['legal'],
        defaultDirection: 'legal',
      },
    });

    renderPage({ status: 'ready', settings: emptyProviderSettings });

    const preferences = screen.getByRole('region', { name: 'Preferences' });
    await waitFor(() => expect(within(preferences).getByText('Deep')).toBeTruthy());
    expect(within(preferences).getByRole('checkbox', { name: 'Legal' })).toBeTruthy();
  });

  it('opens an edit dialog with the selected provider values', async () => {
    renderPage({ status: 'ready', settings: sampleProviderSettings });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Cloud endpoint' }));

    expect(await screen.findByRole('dialog', { name: 'Edit provider' })).toBeTruthy();
    await waitFor(() => {
      expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Cloud endpoint');
      expect((screen.getByLabelText('Base URL') as HTMLInputElement).value).toBe(
        'https://api.example.com',
      );
    });
    expect(screen.queryByText('Edit provider')).toBeNull();
  });

  it('opens a new provider dialog from the add button', async () => {
    renderPage({ status: 'ready', settings: sampleProviderSettings });

    fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));

    expect(await screen.findByRole('dialog', { name: 'Add provider' })).toBeTruthy();
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('');
  });

  it('validates before saving and shows a specific error', async () => {
    renderPage({ status: 'ready', settings: emptyProviderSettings });

    fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));
    expect(await screen.findByRole('dialog', { name: 'Add provider' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Give the provider a name.'),
    );
    expect(saveProviderMock).not.toHaveBeenCalled();
  });

  it('saves a new provider and shows the result', async () => {
    saveProviderMock.mockResolvedValue({
      ok: true,
      reachable: true,
      settings: {
        activeProviderId: 'new-provider',
        providers: [provider('new-provider', 'Test provider', true)],
      },
    });
    renderPage({ status: 'ready', settings: emptyProviderSettings });

    fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));
    expect(await screen.findByRole('dialog', { name: 'Add provider' })).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Name'), { target: { value: 'Test provider' } });
    fireEvent.input(screen.getByLabelText('Base URL'), {
      target: { value: 'https://example.com' },
    });
    fireEvent.input(screen.getByLabelText('Chat model'), { target: { value: 'model' } });
    fireEvent.input(screen.getByLabelText('Embeddings model'), {
      target: { value: 'embed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saveProviderMock).toHaveBeenCalledOnce());
    expect(saveProviderMock).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Test provider',
        baseUrl: 'https://example.com',
        model: 'model',
        embedModel: 'embed',
      }),
    );
    expect(await screen.findByText('Provider saved and reachable.')).toBeTruthy();
    expect(screen.getByText('Test provider')).toBeTruthy();
  });

  it('activates another saved provider', async () => {
    useProviderMock.mockResolvedValue({
      ok: true,
      reachable: false,
      settings: {
        activeProviderId: 'cloud-endpoint',
        providers: sampleProviderSettings.providers.map((item) => ({
          ...item,
          isActive: item.id === 'cloud-endpoint',
        })),
      },
    });
    renderPage({ status: 'ready', settings: sampleProviderSettings });

    fireEvent.click(screen.getByRole('button', { name: 'Use Cloud endpoint' }));

    await waitFor(() => expect(useProviderMock).toHaveBeenCalledWith('cloud-endpoint'));
    const notice = await screen.findByText('Now using Cloud endpoint.');
    expect(notice.style.backgroundColor).toBe('rgb(228, 239, 223)');
    expect(notice.style.borderColor).toBe('rgb(93, 122, 93)');
  });

  it('runs a connection test and reports the result', async () => {
    testProviderMock.mockResolvedValue({ ok: true, reachable: false });
    renderPage({ status: 'ready', settings: emptyProviderSettings });

    fireEvent.click(screen.getByRole('button', { name: 'Add provider' }));
    expect(await screen.findByRole('dialog', { name: 'Add provider' })).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Name'), { target: { value: 'Test provider' } });
    fireEvent.input(screen.getByLabelText('Base URL'), {
      target: { value: 'https://example.com' },
    });
    fireEvent.input(screen.getByLabelText('Chat model'), { target: { value: 'model' } });
    fireEvent.input(screen.getByLabelText('Embeddings model'), {
      target: { value: 'embed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));

    await waitFor(() => expect(testProviderMock).toHaveBeenCalledOnce());
    expect(await screen.findByText(/Connection not reachable/)).toBeTruthy();
  });

  it('renders a not-connected state and retries', () => {
    const onRetry = renderPage({
      status: 'not-connected',
      message: 'The settings bridge is not connected yet.',
    });

    expect(screen.getByText('Settings not connected')).toBeTruthy();
    expect(screen.getByText('The settings bridge is not connected yet.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('updates the preview in sample mode without calling the bridge', async () => {
    renderPage({ status: 'ready', settings: sampleProviderSettings }, true);

    fireEvent.click(screen.getByRole('button', { name: 'Use Cloud endpoint' }));

    await waitFor(() => expect(screen.getByText('Now using Cloud endpoint.')).toBeTruthy());
    expect(useProviderMock).not.toHaveBeenCalled();
    expect(
      screen.getByText('Cloud endpoint').closest('.provider-card')?.classList.contains('is-active'),
    ).toBe(true);
  });

  it('deletes a saved provider after confirmation', async () => {
    deleteProviderMock.mockResolvedValue({
      ok: true,
      reachable: false,
      settings: {
        activeProviderId: null,
        providers: sampleProviderSettings.providers.filter((item) => item.id !== 'home-server'),
      },
    });
    renderPage({ status: 'ready', settings: sampleProviderSettings });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Home server' }));

    const dialog = await screen.findByRole('dialog', { name: 'Delete provider?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deleteProviderMock).toHaveBeenCalledWith('home-server'));
    expect(await screen.findByText('Home server deleted.')).toBeTruthy();
    expect(screen.queryByText('Home server')).toBeNull();
  });

  it('does not delete when cancel is chosen', async () => {
    renderPage({ status: 'ready', settings: sampleProviderSettings });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Home server' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete provider?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(deleteProviderMock).not.toHaveBeenCalled();
    expect(screen.getByText('Home server')).toBeTruthy();
  });

  it('updates the summary depth from preferences', async () => {
    savePreferencesMock.mockResolvedValue({
      ok: true,
      preferences: { ...samplePreferences, insightDepth: 'deep' },
    });
    renderPage({ status: 'ready', settings: sampleProviderSettings });
    await screen.findByText('Standard');

    fireEvent.click(screen.getByRole('radio', { name: /Deep/ }));

    await waitFor(() => expect(savePreferencesMock).toHaveBeenCalledWith({ insightDepth: 'deep' }));
    expect(await screen.findByText('Deep')).toBeTruthy();
  });

  it('refreshes connections and reports the counts', async () => {
    refreshConnectionsMock.mockResolvedValue({
      ok: true,
      videosProcessed: 2,
      totalConnections: 3,
    });
    renderPage({ status: 'ready', settings: sampleProviderSettings });
    await screen.findByText('Standard');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh Connections' }));

    await waitFor(() => expect(refreshConnectionsMock).toHaveBeenCalledOnce());
    expect(await screen.findByText('Connections refreshed. 2 videos, 3 connections.')).toBeTruthy();
  });
});
