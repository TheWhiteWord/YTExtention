import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import SidePanel from './SidePanel.svelte';

afterEach(() => {
  cleanup();
});

describe('SidePanel', () => {
  it('renders a chat-only placeholder with no library navigation', () => {
    render(SidePanel);

    expect(screen.getByRole('heading', { name: 'Chat' })).toBeTruthy();
    expect(screen.getByText('Chat is not built yet')).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByText('My shelf')).toBeNull();
    expect(screen.queryByText('Videos')).toBeNull();
    expect(screen.queryByText('Studies')).toBeNull();
  });
});
