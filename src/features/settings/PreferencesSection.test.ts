import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PreferencesSection from './PreferencesSection.svelte';
import { refreshConnections } from './api/connections';
import { loadPreferences, savePreferences } from './api/preferences';
import type { Preferences } from './preferencesModel';

vi.mock('./api/preferences', () => ({
  loadPreferences: vi.fn(),
  savePreferences: vi.fn(),
}));

vi.mock('./api/connections', () => ({
  refreshConnections: vi.fn(),
}));

const loadPreferencesMock = vi.mocked(loadPreferences);
const savePreferencesMock = vi.mocked(savePreferences);
const refreshConnectionsMock = vi.mocked(refreshConnections);

const basePreferences: Preferences = {
  insightDepth: 'standard',
  directions: ['technical', 'educational'],
  activeDirections: ['technical', 'educational'],
  defaultDirection: 'technical',
};

let currentPreferences = basePreferences;

function renderSection(sampleMode = false) {
  const onNotify = vi.fn();
  render(PreferencesSection, { props: { sampleMode, onNotify } });
  return onNotify;
}

beforeEach(() => {
  currentPreferences = basePreferences;
  loadPreferencesMock.mockResolvedValue({ ok: true, preferences: basePreferences });
  savePreferencesMock.mockImplementation(async (patch) => {
    currentPreferences = { ...currentPreferences, ...patch };
    return { ok: true, preferences: currentPreferences };
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PreferencesSection', () => {
  it('loads the depth and directions', async () => {
    renderSection();

    expect(await screen.findByText('Standard')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Standard/ })?.getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('checkbox', { name: 'Technical' })?.getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(
      screen.getByRole('checkbox', { name: 'Educational' })?.getAttribute('aria-checked'),
    ).toBe('true');
    expect(screen.getByRole('radio', { name: 'Quick' }).classList.contains('option-chip')).toBe(
      true,
    );
    expect(
      screen.getByRole('checkbox', { name: 'Technical' }).classList.contains('option-chip'),
    ).toBe(true);
    expect(screen.queryByText('Short summary')).toBeNull();
    expect(screen.queryByText('Balanced analysis')).toBeNull();
    expect(screen.queryByText('Comprehensive dive')).toBeNull();
    const add = screen.getByRole('button', { name: 'Add direction' });
    expect(add.textContent?.trim() ?? '').toBe('');
    expect(
      screen.getByRole('heading', { name: 'Summary directions shown in chat and save' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Default direction (applied)' })).toBeTruthy();
    const defaultSelect = screen.getByRole('combobox', {
      name: 'Default direction (applied)',
    }) as HTMLSelectElement;
    expect(defaultSelect.value).toBe('technical');
    expect(screen.getByRole('heading', { name: 'Connections' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh Connections' })).toBeTruthy();
  });

  it('saves a new summary depth', async () => {
    renderSection();
    await screen.findByText('Standard');

    fireEvent.click(screen.getByRole('radio', { name: /Deep/ }));

    await waitFor(() => expect(savePreferencesMock).toHaveBeenCalledWith({ insightDepth: 'deep' }));
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: /Deep/ })?.getAttribute('aria-checked')).toBe(
        'true',
      ),
    );
  });

  it('toggles a shown direction without changing the applied default', async () => {
    renderSection();
    await screen.findByText('Standard');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Educational' }));

    await waitFor(() =>
      expect(savePreferencesMock).toHaveBeenCalledWith({ activeDirections: ['technical'] }),
    );
    const patch = savePreferencesMock.mock.calls[0]![0];
    expect('defaultDirection' in patch).toBe(false);
    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'Educational' })?.getAttribute('aria-checked'),
      ).toBe('false'),
    );
    const defaultSelect = screen.getByRole('combobox', {
      name: 'Default direction (applied)',
    }) as HTMLSelectElement;
    expect(defaultSelect.value).toBe('technical');

    // Toggling off the chip that holds the current default still leaves the
    // applied default untouched — the two settings are independent.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Technical' }));

    await waitFor(() => expect(savePreferencesMock).toHaveBeenCalledWith({ activeDirections: [] }));
    const secondPatch = savePreferencesMock.mock.calls[1]![0];
    expect('defaultDirection' in secondPatch).toBe(false);
  });

  it('lists only the shown directions plus No default in the default-direction select', async () => {
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: {
        ...basePreferences,
        directions: ['technical', 'educational', 'business'],
        activeDirections: ['technical', 'educational'],
      },
    });
    renderSection();
    await screen.findByText('Standard');

    const defaultSelect = screen.getByRole('combobox', {
      name: 'Default direction (applied)',
    }) as HTMLSelectElement;
    const options = within(defaultSelect).getAllByRole('option') as HTMLOptionElement[];
    expect(options.map((option) => option.value)).toEqual(['', 'technical', 'educational']);
    expect(options.map((option) => option.textContent)).toEqual([
      'No default',
      'Technical',
      'Educational',
    ]);
    expect(defaultSelect.value).toBe('technical');
  });

  it('saves the default direction when the select changes', async () => {
    const onNotify = renderSection();
    await screen.findByText('Standard');

    const defaultSelect = screen.getByRole('combobox', {
      name: 'Default direction (applied)',
    }) as HTMLSelectElement;

    fireEvent.change(defaultSelect, { target: { value: 'educational' } });

    await waitFor(() =>
      expect(savePreferencesMock).toHaveBeenCalledWith({ defaultDirection: 'educational' }),
    );
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith('Default direction updated.', 'success'),
    );
    await waitFor(() => expect(defaultSelect.value).toBe('educational'));

    // '' is the wire value for "No default"; normalizePreferences maps it back
    // to undefined on load.
    fireEvent.change(defaultSelect, { target: { value: '' } });

    await waitFor(() => expect(savePreferencesMock).toHaveBeenCalledWith({ defaultDirection: '' }));
    await waitFor(() => expect(defaultSelect.value).toBe(''));
  });

  it('adds a custom direction through the dialog without changing the default', async () => {
    renderSection();
    await screen.findByText('Standard');

    fireEvent.click(screen.getByRole('button', { name: 'Add direction' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add direction' });
    fireEvent.input(within(dialog).getByLabelText('Direction name'), {
      target: { value: 'Legal' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add direction' }));

    await waitFor(() =>
      expect(savePreferencesMock).toHaveBeenCalledWith({
        directions: ['technical', 'educational', 'Legal'],
        activeDirections: ['technical', 'educational', 'Legal'],
      }),
    );
    const patch = savePreferencesMock.mock.calls[0]![0];
    expect('defaultDirection' in patch).toBe(false);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add direction' })).toBeNull());
    const legal = await screen.findByRole('checkbox', { name: 'Legal' });
    expect(legal?.getAttribute('aria-checked')).toBe('true');
    const defaultSelect = screen.getByRole('combobox', {
      name: 'Default direction (applied)',
    }) as HTMLSelectElement;
    expect(defaultSelect.value).toBe('technical');
    expect(
      within(defaultSelect).getByRole('option', { name: 'Legal' })?.getAttribute('value'),
    ).toBe('Legal');
  });

  it('refreshes connections and reports the counts', async () => {
    refreshConnectionsMock.mockResolvedValue({
      ok: true,
      videosProcessed: 4,
      totalConnections: 9,
    });
    const onNotify = renderSection();
    await screen.findByText('Standard');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh Connections' }));

    await waitFor(() => expect(refreshConnectionsMock).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'Connections refreshed. 4 videos, 9 connections.',
        'success',
      ),
    );
  });
});
