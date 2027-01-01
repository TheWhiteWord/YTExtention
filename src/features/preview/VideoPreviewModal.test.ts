import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VideoPreviewModal from './VideoPreviewModal.svelte';
import { sampleVideoDetails } from '../video/fixtures/sampleVideoDetails';

afterEach(() => {
  cleanup();
});

describe('VideoPreviewModal', () => {
  const video = sampleVideoDetails[0]!;

  it('saves the full draft for a new entry', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    const onDiscard = vi.fn();
    const onClosed = vi.fn();

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: null,
        mode: 'new-full',
        collections: ['ml', 'research'],
        onSave,
        onDiscard,
        onClosed,
      },
    });

    fireEvent.input(screen.getByLabelText('Title'), {
      target: { value: 'Renamed preview' },
    });
    fireEvent.change(screen.getByLabelText('Collection'), {
      target: { value: 'research' },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Renamed preview',
        collectionIds: ['research'],
      }),
    );
    expect(onClosed).toHaveBeenCalledWith(true);
    expect(screen.getByRole('status').textContent).toContain('Saved.');
  });

  it('creates a collection from the new-collection option', async () => {
    const onCreateCollection = vi
      .fn()
      .mockResolvedValue({ id: 'new-collection', name: 'New collection' });
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: null,
        mode: 'new-full',
        collections: [{ id: 'ml', name: 'Machine learning' }],
        onCreateCollection,
        onSave,
        onDiscard: vi.fn(),
      },
    });

    fireEvent.change(screen.getByLabelText('Collection'), {
      target: { value: '__new__' },
    });
    await waitFor(() => expect(screen.getByLabelText('New collection name')).toBeTruthy());
    fireEvent.input(screen.getByLabelText('New collection name'), {
      target: { value: '  New collection  ' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(onCreateCollection).toHaveBeenCalledWith('New collection'));

    fireEvent.input(screen.getByLabelText('Title'), {
      target: { value: 'Created collection video' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Created collection video',
        collectionIds: ['new-collection'],
      }),
    );
  });

  it('updates tags and category through the shared chip editor', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: null,
        mode: 'new-full',
        collections: [],
        onSave,
        onDiscard: vi.fn(),
      },
    });

    fireEvent.input(screen.getByLabelText('Category 1'), {
      target: { value: 'science' },
    });
    fireEvent.input(screen.getByLabelText('Tag 1'), {
      target: { value: 'ai' },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'science',
        tags: expect.arrayContaining(['ai']),
      }),
    );
  });

  it('regenerates a field and saves the updated draft', async () => {
    const onRegenerate = vi.fn().mockResolvedValue('A fresh summary');
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: null,
        mode: 'new-full',
        collections: [],
        onSave,
        onDiscard: vi.fn(),
        onRegenerate,
      },
    });

    const regenerateButtons = screen.getAllByRole('button', { name: 'Regenerate' });
    await fireEvent.click(regenerateButtons[0]!);

    await waitFor(() => expect(onRegenerate).toHaveBeenCalledWith('summary', ''));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe('A fresh summary');

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ summary: 'A fresh summary' }));
  });

  it('shows a field error and keeps the previous value until retry succeeds', async () => {
    const onRegenerate = vi
      .fn()
      .mockRejectedValueOnce(new Error('Regenerate failed'))
      .mockResolvedValueOnce('Recovered summary');

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: null,
        mode: 'new-full',
        collections: [],
        onSave: vi.fn(),
        onDiscard: vi.fn(),
        onRegenerate,
      },
    });

    const regenerateButtons = screen.getAllByRole('button', { name: 'Regenerate' });
    await fireEvent.click(regenerateButtons[0]!);

    expect(await screen.findByText('Regenerate failed')).toBeTruthy();
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(video.summary);

    await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(onRegenerate).toHaveBeenCalledTimes(2));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(
      'Recovered summary',
    );
  });

  it('regenerates all fields through the bulk candidate call', async () => {
    const onRegenerateAll = vi.fn().mockResolvedValue({
      values: {
        summary: 'Bulk summary',
        category: 'Programming',
        tags: ['js', 'web'],
      },
      errors: {},
    });
    const onRegenerate = vi.fn();
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: 'video-1',
        mode: 'saved-full',
        collections: ['ml'],
        onSave,
        onDiscard: vi.fn(),
        onRegenerate,
        onRegenerateAll,
      },
    });

    fireEvent.input(screen.getByLabelText(/Instructions for the next action/), {
      target: { value: 'Make it shorter' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Regenerate all' }));

    await waitFor(() => expect(onRegenerateAll).toHaveBeenCalledWith('Make it shorter'));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe('Bulk summary');
    expect((screen.getByLabelText('Category 1') as HTMLInputElement).value).toBe('Programming');
    expect((screen.getByLabelText('Tag 1') as HTMLInputElement).value).toBe('js');
    expect(onRegenerate).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('opens a targeted summary preview and saves only that field', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    const onRegenerate = vi.fn().mockResolvedValue('Targeted summary');

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: 'video-1',
        mode: 'saved-targeted',
        targetField: 'summary',
        actionKind: 'regeneration',
        collections: ['ml'],
        onSave,
        onDiscard: vi.fn(),
        onRegenerate,
      },
    });

    expect(screen.queryByLabelText('Title')).toBeNull();
    expect(screen.getByLabelText('Summary')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));

    await waitFor(() => expect(onRegenerate).toHaveBeenCalledWith('summary', ''));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(
      'Targeted summary',
    );

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({ summary: 'Targeted summary' });
  });

  it('hides regeneration for a targeted AI edit and saves only the edited field', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    const onAiEdit = vi.fn().mockResolvedValue('AI-edited summary');

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: 'video-1',
        mode: 'saved-targeted',
        targetField: 'summary',
        actionKind: 'ai-edit',
        collections: ['ml'],
        onSave,
        onDiscard: vi.fn(),
        onAiEdit,
      },
    });

    expect(screen.queryByRole('button', { name: 'Regenerate' })).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: 'AI edit' }));

    await waitFor(() => expect(onAiEdit).toHaveBeenCalledWith('summary', ''));
    expect((screen.getByLabelText('Summary') as HTMLTextAreaElement).value).toBe(
      'AI-edited summary',
    );

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({ summary: 'AI-edited summary' });
  });

  it('shows a save error without closing', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: false, message: 'Save failed' });
    const onClosed = vi.fn();

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: null,
        mode: 'new-full',
        collections: [],
        onSave,
        onDiscard: vi.fn(),
        onClosed,
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Save failed');
    expect(onClosed).not.toHaveBeenCalled();
  });

  it('blocks saving a new entry until a collection is chosen', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoPreviewModal, {
      props: {
        video: { ...video, collectionIds: [] },
        entryId: null,
        mode: 'new-full',
        collections: ['ml', 'research'],
        onSave,
        onDiscard: vi.fn(),
      },
    });

    const saveButton = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);
    expect(screen.getByText('Choose or create a collection to save.')).toBeTruthy();

    await fireEvent.change(screen.getByLabelText('Collection'), {
      target: { value: 'research' },
    });

    expect(saveButton.disabled).toBe(false);
    expect(screen.queryByText('Choose or create a collection to save.')).toBeNull();

    await fireEvent.click(saveButton);

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ collectionIds: ['research'] }));
  });

  it('enables saving once a collection is created inline', async () => {
    const onCreateCollection = vi
      .fn()
      .mockResolvedValue({ id: 'new-collection', name: 'New collection' });
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoPreviewModal, {
      props: {
        video: { ...video, collectionIds: [] },
        entryId: null,
        mode: 'new-full',
        collections: [{ id: 'ml', name: 'Machine learning' }],
        onCreateCollection,
        onSave,
        onDiscard: vi.fn(),
      },
    });

    const saveButton = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);

    await fireEvent.change(screen.getByLabelText('Collection'), {
      target: { value: '__new__' },
    });
    fireEvent.input(screen.getByLabelText('New collection name'), {
      target: { value: 'New collection' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(onCreateCollection).toHaveBeenCalledWith('New collection'));
    await waitFor(() => expect(saveButton.disabled).toBe(false));
    expect(screen.queryByText('Choose or create a collection to save.')).toBeNull();

    await fireEvent.click(saveButton);

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ collectionIds: ['new-collection'] }),
    );
  });

  it('disables saving a saved entry when its collection is cleared', async () => {
    render(VideoPreviewModal, {
      props: {
        video,
        entryId: 'video-1',
        mode: 'saved-full',
        collections: ['ml'],
        onSave: vi.fn(),
        onDiscard: vi.fn(),
      },
    });

    const saveButton = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(false);

    await fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '' } });

    expect(saveButton.disabled).toBe(true);
    expect(screen.getByText('Choose or create a collection to save.')).toBeTruthy();
  });

  it('keeps targeted save gating on dirty fields, not collections', async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });

    render(VideoPreviewModal, {
      props: {
        video: { ...video, collectionIds: [] },
        entryId: 'video-1',
        mode: 'saved-targeted',
        targetField: 'summary',
        collections: [],
        onSave,
        onDiscard: vi.fn(),
      },
    });

    const saveButton = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);
    expect(screen.queryByText('Choose or create a collection to save.')).toBeNull();

    await fireEvent.input(screen.getByLabelText('Summary'), {
      target: { value: 'Edited summary' },
    });

    expect(saveButton.disabled).toBe(false);

    await fireEvent.click(saveButton);

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({ summary: 'Edited summary' });
  });

  it('discards without saving', async () => {
    const onDiscard = vi.fn();
    const onClosed = vi.fn();

    render(VideoPreviewModal, {
      props: {
        video,
        entryId: 'video-1',
        mode: 'saved-full',
        collections: ['ml'],
        onSave: vi.fn(),
        onDiscard,
        onClosed,
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Discard preview' }));

    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onClosed).toHaveBeenCalledWith(false);
  });
});
