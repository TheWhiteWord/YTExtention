import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VideoPreviewHost from './VideoPreviewHost.svelte';
import {
  aiEditVideoFieldPreview,
  regenerateVideoFieldPreview,
  updateVideoDetail,
} from '../video/api/video';
import { sampleVideoDetails } from '../video/fixtures/sampleVideoDetails';

vi.mock('../video/api/video', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../video/api/video')>();
  return {
    ...actual,
    updateVideoDetail: vi.fn(),
    regenerateVideoFieldPreview: vi.fn(),
    aiEditVideoFieldPreview: vi.fn(),
  };
});

const updateMock = vi.mocked(updateVideoDetail);
const regenerateMock = vi.mocked(regenerateVideoFieldPreview);
const aiEditMock = vi.mocked(aiEditVideoFieldPreview);

afterEach(() => {
  cleanup();
  updateMock.mockReset();
  regenerateMock.mockReset();
  aiEditMock.mockReset();
});

describe('VideoPreviewHost', () => {
  const video = sampleVideoDetails[0]!;

  it('saves a full preview through updateVideoDetail and reports the updated video', async () => {
    const updated = { ...video, title: 'Renamed host preview' };
    updateMock.mockResolvedValue({ ok: true, video: updated });
    const onSaved = vi.fn();

    render(VideoPreviewHost, {
      props: {
        video,
        mode: 'saved-full',
        collections: ['ml'],
        onSaved,
        onDiscard: vi.fn(),
      },
    });

    fireEvent.input(screen.getByLabelText('Title'), {
      target: { value: 'Renamed host preview' },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith(
      video.id,
      expect.objectContaining({ title: 'Renamed host preview' }),
    );
    expect(onSaved).toHaveBeenCalledWith(updated);
  });

  it('regenerates a targeted field and saves only that dirty field', async () => {
    regenerateMock.mockResolvedValue({ ok: true, value: 'Targeted host summary' });
    updateMock.mockResolvedValue({
      ok: true,
      video: { ...video, summary: 'Targeted host summary' },
    });
    const onSaved = vi.fn();

    render(VideoPreviewHost, {
      props: {
        video,
        mode: 'saved-targeted',
        targetField: 'summary',
        actionKind: 'regeneration',
        collections: ['ml'],
        onSaved,
        onDiscard: vi.fn(),
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));

    await waitFor(() => expect(regenerateMock).toHaveBeenCalledWith(video.id, 'summary', ''));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(
      'Targeted host summary',
    );

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock).toHaveBeenCalledWith(video.id, {
      summary: 'Targeted host summary',
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('runs an AI edit through the no-context preview API', async () => {
    aiEditMock.mockResolvedValue({ ok: true, value: 'AI-edited host summary' });
    const onSaved = vi.fn();

    render(VideoPreviewHost, {
      props: {
        video,
        mode: 'saved-targeted',
        targetField: 'summary',
        actionKind: 'ai-edit',
        collections: ['ml'],
        onSaved,
        onDiscard: vi.fn(),
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'AI edit' }));

    await waitFor(() => expect(aiEditMock).toHaveBeenCalledWith(video.id, 'summary', ''));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(
      'AI-edited host summary',
    );
  });
});
