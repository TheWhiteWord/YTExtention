import { cleanup, render, screen, waitFor } from '@testing-library/svelte';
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

  it('shows not-connected for a production-style request', async () => {
    window.history.replaceState({}, '', '/video.html?video=sample-1');
    render(VideoPageEntry);

    await waitFor(() => expect(screen.getByText('Video is not connected')).toBeTruthy());
  });
});
