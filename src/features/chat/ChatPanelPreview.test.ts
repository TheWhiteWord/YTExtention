import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ChatPanelPreview from './ChatPanelPreview.svelte';

afterEach(() => {
  cleanup();
});

describe('ChatPanelPreview', () => {
  it('marks the page as mock data without a backend', () => {
    render(ChatPanelPreview);

    expect(screen.getByText('Mock data · no backend')).toBeTruthy();
    expect(screen.getByText('Chat panel prototype')).toBeTruthy();
  });

  it('shows the savable quick preview by default', () => {
    render(ChatPanelPreview);

    expect(screen.getByText('Quick preview')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save video' })).toBeTruthy();
  });

  it('offers the context preview states', () => {
    render(ChatPanelPreview);

    expect(screen.getByRole('link', { name: 'Savable video' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Plugin page' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'External URL' })).toBeTruthy();
  });
});
