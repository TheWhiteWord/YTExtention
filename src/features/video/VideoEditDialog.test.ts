import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VideoEditDialog from './VideoEditDialog.svelte';
import { sampleVideoDetails } from './fixtures/sampleVideoDetails';

afterEach(() => {
  cleanup();
});

describe('VideoEditDialog', () => {
  const sampleVideo = sampleVideoDetails[0];
  if (!sampleVideo) {
    throw new Error('Expected the sample detail fixture to contain a video.');
  }

  it('sends summary and notes with the edited fields', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    const onClose = vi.fn();

    render(VideoEditDialog, {
      props: {
        video: sampleVideo,
        onSave,
        onClose,
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());

    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed' } });
    fireEvent.input(screen.getByLabelText('Summary'), { target: { value: 'New summary' } });
    fireEvent.input(screen.getByLabelText('My notes'), { target: { value: 'New notes' } });

    await waitFor(() =>
      expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe('New summary'),
    );

    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: 'Renamed',
        watchStatus: sampleVideo.watchStatus,
        summary: 'New summary',
        notes: 'New notes',
      }),
    );
  });

  it('sends null for cleared summary and notes', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoEditDialog, {
      props: {
        video: sampleVideo,
        onSave,
        onClose: vi.fn(),
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());
    fireEvent.input(screen.getByLabelText('Summary'), { target: { value: '' } });
    fireEvent.input(screen.getByLabelText('My notes'), { target: { value: '' } });

    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: sampleVideo.title,
        watchStatus: sampleVideo.watchStatus,
        summary: null,
        notes: null,
      }),
    );
  });

  it('closes without a discard prompt after a dirty edit', async () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(VideoEditDialog, {
      props: {
        video: sampleVideo,
        onSave,
        onClose,
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());
    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(screen.queryByText('Discard changes?')).toBeNull();
  });
});
