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

  it('sends title, watch status, collection, category, and tags', async () => {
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
    fireEvent.input(screen.getByLabelText('Collections'), {
      target: { value: 'ml, research' },
    });
    fireEvent.input(screen.getByLabelText('Category'), {
      target: { value: 'Machine learning (revised)' },
    });
    fireEvent.input(screen.getByLabelText('Tags'), {
      target: { value: 'attention, evaluation' },
    });

    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: 'Renamed',
        watchStatus: 'watched',
        collectionIds: ['ml', 'research'],
        category: 'Machine learning (revised)',
        tags: ['attention', 'evaluation'],
      }),
    );
  });

  it('shows manual classification fields and no section fields', async () => {
    render(VideoEditDialog, {
      props: {
        video: sampleVideo,
        onSave: vi.fn(),
        onClose: vi.fn(),
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());

    expect(screen.getByLabelText('Category')).toBeTruthy();
    expect(screen.getByLabelText('Tags')).toBeTruthy();
    expect(screen.getByLabelText('Collections')).toBeTruthy();
    expect(screen.queryByLabelText('Summary')).toBeNull();
    expect(screen.queryByLabelText('My notes')).toBeNull();
    expect(screen.queryByText(/Category and tag editing/)).toBeNull();
  });

  it('regenerates category and tags with a short instruction', async () => {
    const onRegenerate = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, value: 'Machine learning (revised)' })
      .mockResolvedValueOnce({ ok: true, value: ['attention', 'evaluation'] });
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    const onClose = vi.fn();

    render(VideoEditDialog, {
      props: {
        video: sampleVideo,
        onSave,
        onRegenerate,
        onClose,
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());

    fireEvent.input(screen.getByLabelText('Instruction for category regeneration'), {
      target: { value: 'Focus on evaluation' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate category' }));

    await waitFor(() =>
      expect(onRegenerate).toHaveBeenCalledWith('category', 'Focus on evaluation'),
    );
    await waitFor(() =>
      expect((screen.getByLabelText('Category') as HTMLInputElement).value).toBe(
        'Machine learning (revised)',
      ),
    );
    expect(screen.getByText('Category regenerated.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate tags' }));

    await waitFor(() => expect(onRegenerate).toHaveBeenCalledWith('tags', ''));
    await waitFor(() =>
      expect((screen.getByLabelText('Tags') as HTMLInputElement).value).toBe(
        'attention, evaluation',
      ),
    );
    expect(screen.getByText('Tags regenerated.')).toBeTruthy();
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
