import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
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
        collectionOptions: ['ml', 'research'],
        onSave,
        onClose,
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());

    fireEvent.input(screen.getByLabelText('Title'), { target: { value: 'Renamed' } });
    fireEvent.change(screen.getByLabelText('Watch status'), { target: { value: 'watched' } });
    fireEvent.click(screen.getByRole('button', { name: 'Collection: ml' }));
    await tick();
    fireEvent.click(screen.getByRole('option', { name: 'research' }));
    await tick();
    fireEvent.input(screen.getByLabelText('Category 1'), {
      target: { value: 'Machine learning (revised)' },
    });
    fireEvent.focus(screen.getByLabelText('Tag 2'));
    await tick();
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag' }));
    await tick();
    fireEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    await tick();
    fireEvent.input(screen.getByLabelText('Tag 2'), { target: { value: 'evaluation' } });

    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: 'Renamed',
        watchStatus: 'watched',
        collectionIds: ['research'],
        category: 'Machine learning (revised)',
        tags: ['attention', 'evaluation'],
      }),
    );
  });

  it('shows a collection dropdown and manual classification fields', async () => {
    render(VideoEditDialog, {
      props: {
        video: sampleVideo,
        collectionOptions: ['ml', 'research'],
        onSave: vi.fn(),
        onClose: vi.fn(),
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());

    const collection = screen.getByRole('button', { name: 'Collection: ml' });
    expect(collection.textContent).toContain('ml');
    fireEvent.click(collection);
    await tick();
    expect(screen.getByRole('option', { name: 'research' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'ml' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'No collection' })).toBeTruthy();

    fireEvent.click(document.body);
    await tick();
    expect(screen.queryByRole('option', { name: 'research' })).toBeNull();

    expect(screen.queryByRole('group', { name: 'Collections' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Category' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Tags' })).toBeTruthy();

    expect(screen.queryByLabelText('Collection 1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add collection' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove collection' })).toBeNull();
    expect(screen.queryByLabelText('Collection 2')).toBeNull();
    expect((screen.getByLabelText('Category 1') as HTMLInputElement).value).toBe(
      'Machine learning',
    );
    expect((screen.getByLabelText('Tag 1') as HTMLInputElement).value).toBe('attention');
    expect((screen.getByLabelText('Tag 2') as HTMLInputElement).value).toBe('transformers');

    expect(screen.queryByLabelText('Summary')).toBeNull();
    expect(screen.queryByLabelText('My notes')).toBeNull();
    expect(screen.queryByText('Category, tags & collections')).toBeNull();
    expect(screen.queryByText('Manual edit')).toBeNull();
    expect(screen.queryByText(/Edit classification fields/)).toBeNull();
  });

  it('creates a collection from the edit dialog and saves into it', async () => {
    const onCreateCollection = vi
      .fn()
      .mockResolvedValue({ id: 'new-collection', name: 'New collection' });
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoEditDialog, {
      props: {
        video: sampleVideo,
        collectionOptions: [{ id: 'ml', name: 'Machine learning' }],
        onCreateCollection,
        onSave,
        onClose: vi.fn(),
      },
    });

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Collection: Machine learning' }));
    await tick();
    fireEvent.click(screen.getByRole('option', { name: 'New collection' }));
    await waitFor(() => expect(screen.getByLabelText('New collection name')).toBeTruthy());
    fireEvent.input(screen.getByLabelText('New collection name'), {
      target: { value: 'New collection' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(onCreateCollection).toHaveBeenCalledWith('New collection'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Collection: New collection' })).toBeTruthy(),
    );

    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ collectionIds: ['new-collection'] }),
    );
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
      expect((screen.getByLabelText('Category 1') as HTMLInputElement).value).toBe(
        'Machine learning (revised)',
      ),
    );
    expect(screen.getByText('Category regenerated.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate tags' }));

    await waitFor(() => expect(onRegenerate).toHaveBeenCalledWith('tags', ''));
    await waitFor(() =>
      expect((screen.getByLabelText('Tag 2') as HTMLInputElement).value).toBe('evaluation'),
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
