import { cleanup, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import SettingsPageEntry from './SettingsPageEntry.svelte';

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/settings.html');
});

describe('SettingsPageEntry', () => {
  it('renders the design sample without a sample banner', async () => {
    window.history.pushState({}, '', '/settings.html?sample=library');
    render(SettingsPageEntry);

    await waitFor(() => expect(screen.getByText('Home server')).toBeTruthy());
    expect(screen.queryByText(/Design sample — not real data/)).toBeNull();
    expect(screen.getByText('Cloud endpoint')).toBeTruthy();
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
  });

  it('renders a not-connected state in production-like mode without a bridge', async () => {
    window.history.pushState({}, '', '/settings.html');
    render(SettingsPageEntry);

    await waitFor(() => expect(screen.getByText('Settings not connected')).toBeTruthy());
    expect(screen.getByText(/bridge is not connected/i)).toBeTruthy();
  });
});
