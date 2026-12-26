import { cleanup, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import SettingsPanel from './SettingsPanel.svelte';

afterEach(() => {
  cleanup();
});

describe('SettingsPanel', () => {
  it('renders a title, optional subtitle, actions, and content', () => {
    render(SettingsPanel, {
      props: {
        title: 'Provider',
        subtitle: 'Connect an endpoint.',
        children: createRawSnippet(() => ({ render: () => '<div>Content</div>' })),
      },
    });

    expect(screen.getByRole('heading', { name: 'Provider' })).toBeTruthy();
    expect(screen.getByText('Connect an endpoint.')).toBeTruthy();
    expect(screen.getByText('Content')).toBeTruthy();
  });

  it('renders action content when provided', () => {
    render(SettingsPanel, {
      props: {
        title: 'Data',
        actions: createRawSnippet(() => ({ render: () => '<button>Export data</button>' })),
        children: createRawSnippet(() => ({ render: () => '<div>Content</div>' })),
      },
    });

    expect(screen.getByRole('button', { name: 'Export data' })).toBeTruthy();
    expect(screen.getByText('Content')).toBeTruthy();
  });

  it('omits the subtitle when it is not provided', () => {
    render(SettingsPanel, {
      props: {
        title: 'Preferences',
        children: createRawSnippet(() => ({ render: () => '<div>Content</div>' })),
      },
    });

    expect(screen.getByRole('heading', { name: 'Preferences' })).toBeTruthy();
    expect(screen.queryByText('Connect an endpoint.')).toBeNull();
    expect(screen.getByText('Content')).toBeTruthy();
  });
});
