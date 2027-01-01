import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VideoDetailView from './VideoDetailView.svelte';
import type { VideoDetail } from './model';

const video: VideoDetail = {
  id: 'entry-1',
  youtubeId: 'yt-1',
  title: 'Test video',
  channelName: 'Example channel',
  thumbnailUrl: null,
  publishedAt: null,
  durationSeconds: 612,
  watchStatus: 'unwatched',
  collectionIds: ['col-1'],
  summary: 'A summary',
  notes: 'Some notes',
  studies: [],
  category: 'A category',
  tags: ['tag-a'],
};

afterEach(() => {
  cleanup();
});

describe('VideoDetailView', () => {
  it('keeps the saved-page defaults: manual edit only, no AI affordances', () => {
    render(VideoDetailView, {
      props: {
        video,
        collectionOptions: [{ id: 'col-1', name: 'Research' }],
        onUpdateSection: vi.fn(),
        onEdit: vi.fn(),
      },
    });

    expect(screen.getByRole('heading', { name: 'Test video' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit video' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit Summary' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit My notes' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit Summary with AI' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit My notes with AI' })).toBeNull();
  });

  it('omits the header edit button when onEdit is not provided', () => {
    render(VideoDetailView, {
      props: {
        video,
        onUpdateSection: vi.fn(),
      },
    });

    expect(screen.queryByRole('button', { name: 'Edit video' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Summary' })).toBeTruthy();
  });

  it('passes the AI edit through to the enabled sections only', async () => {
    const onAiEditSection = vi.fn().mockResolvedValue('AI revised summary');

    render(VideoDetailView, {
      props: {
        video,
        onUpdateSection: vi.fn(),
        aiEditableSections: ['summary'],
        onAiEditSection,
      },
    });

    expect(screen.getByRole('button', { name: 'Edit Summary with AI' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit My notes with AI' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary with AI' }));
    fireEvent.input(await screen.findByRole('textbox', { name: 'Instruction for the AI edit' }), {
      target: { value: 'Shorten it' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(onAiEditSection).toHaveBeenCalledWith('summary', 'Shorten it'));
  });
});
