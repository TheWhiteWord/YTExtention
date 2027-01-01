import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ChatPanelPreview from './ChatPanelPreview.svelte';

afterEach(() => {
  cleanup();
  // The preview reads the selected context from the query string.
  window.history.pushState({}, '', '/');
});

describe('ChatPanelPreview', () => {
  it('marks the page as mock data without a backend', () => {
    render(ChatPanelPreview);

    expect(screen.getByText('Mock data · no backend')).toBeTruthy();
    expect(screen.getByText('Chat panel prototype')).toBeTruthy();
  });

  it('labels the selected context outside the panel (no context box anymore)', () => {
    render(ChatPanelPreview);

    expect(screen.getByText(/Context: Savable video/)).toBeTruthy();
    expect(screen.queryByText('Context', { exact: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Library' })).toBeNull();
    // The catalogue still renders inside the panel.
    expect(screen.getByRole('heading', { name: 'Review before saving' })).toBeTruthy();
  });

  it('offers the context preview states', () => {
    render(ChatPanelPreview);

    expect(screen.getByRole('link', { name: 'Savable video' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Already saved' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Plugin page' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'External URL' })).toBeTruthy();
  });

  it('still renders the catalogue chips and review block', () => {
    render(ChatPanelPreview);

    expect(screen.getByRole('button', { name: 'Attention explained' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Review before saving' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to library' })).toBeTruthy();
  });

  it('hides the chips and action bar for the external-url context', () => {
    window.history.pushState({}, '', '/?context=external-url');
    render(ChatPanelPreview);

    expect(screen.getByText(/Context: External URL/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Attention explained' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Actions' })).toBeNull();
  });
});
