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

  it('shows the savable quick preview in the context box by default', () => {
    render(ChatPanelPreview);

    expect(screen.getByRole('heading', { name: 'How transformers work' })).toBeTruthy();
    expect(screen.getByText('Example Channel · Not saved yet')).toBeTruthy();
    expect(screen.getByText('Context')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Library' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save video' })).toBeTruthy();
    expect(screen.queryByText('Quick preview')).toBeNull();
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
});
