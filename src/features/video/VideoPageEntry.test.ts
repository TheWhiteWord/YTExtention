import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import VideoPageEntry from './VideoPageEntry.svelte';

afterEach(() => {
  cleanup();
});

describe('VideoPageEntry', () => {
  it('loads the dev-only sample detail', async () => {
    window.history.replaceState({}, '', '/video.html?sample=library&video=sample-1');
    render(VideoPageEntry);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Attention fundamentals' })).toBeTruthy(),
    );
    expect(screen.getByText(/Design sample: an introduction to attention/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /All videos/ }).getAttribute('href')).toBe(
      './library.html?sample=library',
    );
  });

  it('offers library collections in the edit dropdown', async () => {
    window.history.replaceState({}, '', '/video.html?sample=library&video=sample-1');
    render(VideoPageEntry);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Attention fundamentals' })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit video' }));

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());
    const collection = screen.getByRole('button', { name: 'Collection: ml' });
    expect(collection.textContent).toContain('ml');
    fireEvent.click(collection);
    await tick();
    expect(screen.getByRole('option', { name: 'research' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add collection' })).toBeNull();
  });

  it('shows not-connected for a production-style request', async () => {
    window.history.replaceState({}, '', '/video.html?video=sample-1');
    render(VideoPageEntry);

    await waitFor(() => expect(screen.getByText('Video is not connected')).toBeTruthy());
  });
});
