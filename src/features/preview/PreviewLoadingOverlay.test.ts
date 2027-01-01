import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import PreviewLoadingOverlay from './PreviewLoadingOverlay.svelte';

afterEach(cleanup);

describe('PreviewLoadingOverlay', () => {
  it('renders the title, meta, and thumbnail context', () => {
    const { container } = render(PreviewLoadingOverlay, {
      title: 'A video title',
      meta: 'Example Channel · 3:27',
      thumbnailUrl: 'https://i.ytimg.com/vi/abc/hqdefault.jpg',
      stages: [],
    });

    expect(screen.getByText('A video title')).toBeTruthy();
    expect(screen.getByText('Example Channel · 3:27')).toBeTruthy();
    const thumb = container.querySelector('img');
    expect(thumb?.getAttribute('src')).toBe('https://i.ytimg.com/vi/abc/hqdefault.jpg');
  });

  it('shows the default message when no stages have arrived yet', () => {
    render(PreviewLoadingOverlay, { title: 'A video title', stages: [] });

    expect(screen.getByRole('status').textContent).toBe('Preparing the save preview…');
  });

  it('shows the last stage as the current message', () => {
    render(PreviewLoadingOverlay, {
      title: 'A video title',
      stages: ['Fetching video transcript...', 'Generating smart summary...'],
    });

    expect(screen.getByRole('status').textContent).toBe('Generating smart summary...');
  });

  it('lists every stage so far in order', () => {
    const stages = [
      'Checking AI availability...',
      'Fetching video transcript...',
      'Generating smart summary...',
    ];
    const { container } = render(PreviewLoadingOverlay, { title: 'A video title', stages });

    const items = [...container.querySelectorAll('.loading-stages li')].map(
      (item) => item.textContent,
    );
    expect(items).toEqual(stages);
  });

  it('exposes a polite status region and marks the panel busy', () => {
    const { container } = render(PreviewLoadingOverlay, {
      title: 'A video title',
      stages: ['Analyzing category...'],
    });

    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(container.querySelector('.loading-overlay')?.getAttribute('aria-busy')).toBe('true');
  });
});
