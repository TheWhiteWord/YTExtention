import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DetectView from './DetectView.svelte';
import type { SavableVideo } from './savableVideo';

afterEach(() => {
  cleanup();
});

const video: SavableVideo = {
  youtubeId: 'X5pKRuzYG_Y',
  title: "THIS ISN'T NORMAL: Sam Altman reportedly builds $30M doomsday bunker",
  channelName: 'Fox News Clips',
  thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
  publishedAt: '2026-12-23T00:00:00Z',
  durationSeconds: 207,
  transcript: null,
  chapters: null,
};

function renderDetectView(overrides: Record<string, unknown> = {}) {
  const handlers = {
    onSaveVideo: vi.fn(),
    onOpenSavedEntry: vi.fn(),
    onUpdateVideo: vi.fn(),
  };
  render(DetectView, { props: { video, notice: '', ...handlers, ...overrides } });
  return handlers;
}

describe('DetectView', () => {
  it('renders the brand block', () => {
    renderDetectView({ video: null });

    expect(screen.getByText('YouTube Knowledge Shelf')).toBeTruthy();
  });

  it('renders the detected card with a Save video action when unsaved', () => {
    const handlers = renderDetectView();

    expect(screen.getByRole('heading', { name: video.title })).toBeTruthy();
    expect(screen.getByText('Fox News Clips · 3:27')).toBeTruthy();
    expect(screen.queryByText('Already in your library')).toBeNull();
    const thumbnail = document.querySelector('.detect-thumb');
    expect(thumbnail?.getAttribute('src')).toBe(video.thumbnailUrl);

    fireEvent.click(screen.getByRole('button', { name: 'Save video' }));
    expect(handlers.onSaveVideo).toHaveBeenCalledWith(video);
    expect(screen.queryByRole('button', { name: 'Open saved entry' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Update video' })).toBeNull();
  });

  it('renders Open saved entry and Update video when the video is saved', () => {
    const saved = { ...video, saved: true, videoEntryId: 'entry-1' };
    const handlers = renderDetectView({ video: saved });

    expect(screen.getByText('Already in your library')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open saved entry' }));
    expect(handlers.onOpenSavedEntry).toHaveBeenCalledWith(saved);

    fireEvent.click(screen.getByRole('button', { name: 'Update video' }));
    expect(handlers.onUpdateVideo).toHaveBeenCalledWith(saved);
  });

  it('shows a pending state on Update video while the entry loads', () => {
    renderDetectView({ video: { ...video, saved: true }, updateVideoPending: true });

    const pending = screen.getByRole('button', { name: 'Loading…' }) as HTMLButtonElement;
    expect(pending.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Update video' })).toBeNull();
  });

  it('renders the empty state when no video is detected', () => {
    renderDetectView({ video: null });

    expect(screen.getByText('No YouTube video detected on this page')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open saved entry' })).toBeNull();
    expect(document.querySelector('.detect-card')).toBeNull();
  });

  it('shows the notice as a status line only when set', () => {
    const { unmount } = render(DetectView, {
      props: {
        video: null,
        notice: 'Open a YouTube video page to see its information and save it.',
        onSaveVideo: vi.fn(),
        onOpenSavedEntry: vi.fn(),
        onUpdateVideo: vi.fn(),
      },
    });

    expect(screen.getByRole('status').textContent).toContain(
      'Open a YouTube video page to see its information and save it.',
    );
    unmount();

    renderDetectView({ video: null, notice: '' });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
