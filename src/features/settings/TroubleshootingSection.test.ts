import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TroubleshootingSection from './TroubleshootingSection.svelte';
import type { ProviderSettings } from './model';

const settings: ProviderSettings = {
  activeProviderId: 'provider-1',
  providers: [
    {
      id: 'provider-1',
      name: 'Home endpoint',
      baseUrl: 'https://example.test/v1',
      apiKey: 'secret-should-not-appear',
      model: 'chat-model',
      embedModel: 'embed-model',
      isActive: true,
      saved: true,
      createdAt: null,
      updatedAt: null,
    },
  ],
};

function renderSection(
  bridgeState: 'ready' | 'not-connected' | 'error' = 'ready',
  sampleMode = false,
) {
  const onNotify = vi.fn();
  render(TroubleshootingSection, { props: { settings, bridgeState, sampleMode, onNotify } });
  return onNotify;
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'clipboard');
  vi.clearAllMocks();
});

describe('TroubleshootingSection', () => {
  it('shows the bridge state and active provider without the API key', () => {
    renderSection();

    expect(screen.getByText('Connected')).toBeTruthy();
    expect(screen.getByText(/Active provider: Home endpoint/)).toBeTruthy();
    expect(screen.getByText(/Chat model: chat-model/)).toBeTruthy();
    expect(screen.queryByText('secret-should-not-appear')).toBeNull();
    expect(screen.getByText(/No advanced settings are exposed/)).toBeTruthy();
  });

  it('copies diagnostics and reports success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const onNotify = renderSection();

    fireEvent.click(screen.getByRole('button', { name: 'Copy diagnostics' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    const copied = writeText.mock.calls[0]?.[0] ?? '';
    expect(copied).toContain('Bridge: ready');
    expect(copied).toContain('Endpoint: https://example.test/v1');
    expect(copied).not.toContain('secret-should-not-appear');
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith('Diagnostics copied.', 'success'));
  });

  it('reports a copy failure honestly', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('blocked')) },
      configurable: true,
    });
    const onNotify = renderSection();

    fireEvent.click(screen.getByRole('button', { name: 'Copy diagnostics' }));

    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(
        'Could not copy diagnostics. Copy them manually.',
        'error',
      ),
    );
  });

  it('uses the sample label in sample mode', () => {
    renderSection('ready', true);

    expect(screen.getByText('Version sample')).toBeTruthy();
  });
});
