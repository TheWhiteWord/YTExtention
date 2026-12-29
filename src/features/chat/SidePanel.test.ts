import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import SidePanel from './SidePanel.svelte';

afterEach(() => {
  cleanup();
});

describe('SidePanel', () => {
  it('renders the chat shell with the external context and no library navigation', () => {
    render(SidePanel);

    expect(screen.getByRole('heading', { name: 'Chat' })).toBeTruthy();
    expect(screen.getByText('Nothing to see here')).toBeTruthy();
    expect(screen.queryByText('Chat is not built yet')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByText('My shelf')).toBeNull();
    expect(screen.queryByText('Videos')).toBeNull();
    expect(screen.queryByText('Studies')).toBeNull();
  });
});
