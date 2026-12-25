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

  it('sends title and watch status only', async () => {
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
    fireEvent.change(screen.getByLabelText('Watch status'), { target: { value: 'watched' } });

    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: 'Renamed',
        watchStatus: 'watched',
      }),
    );
  });

  it('does not expose section fields in the popup', async () => {
    render(VideoEditDialog, {
      props: {
        video: sampleVideo,
        onSave: vi.fn(),
        onClose: vi.fn(),
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());

    expect(screen.queryByLabelText('Summary')).toBeNull();
    expect(screen.queryByLabelText('My notes')).toBeNull();
    expect(screen.getByText(/Category and tag editing/)).toBeTruthy();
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
