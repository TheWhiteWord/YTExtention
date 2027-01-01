import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DetectView from './DetectView.svelte';
import type { SavableVideo } from './savableVideo';
import type { CollectionOption } from '../video/api/collections';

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

const collections: CollectionOption[] = [
  { id: 'collection-1', name: 'Research' },
  { id: 'collection-2', name: 'Reading' },
];

function renderDetectView(overrides: Record<string, unknown> = {}) {
  const handlers = {
    onSaveVideo: vi.fn(),
    onOpenSavedEntry: vi.fn(),
    onUpdateVideo: vi.fn(),
    onCollectionChange: vi.fn(),
    onCreateCollection: vi.fn(),
    onDepthChange: vi.fn(),
    onDirectionChange: vi.fn(),
    onInstructionsChange: vi.fn(),
  };
  render(DetectView, {
    props: {
      video,
      notice: '',
      collections,
      collectionId: 'collection-1',
      depth: 'standard',
      availableDirections: ['technical', 'research'],
      direction: null,
      instructions: '',
      ...handlers,
      ...overrides,
    },
  });
  return handlers;
}

describe('DetectView', () => {
  it('renders the brand block', () => {
    renderDetectView({ video: null });

    expect(screen.getByText('YouTube Knowledge Shelf')).toBeTruthy();
  });

  it('renders the detected card with the pre-save fields and a Save video action', () => {
    const handlers = renderDetectView();

    expect(screen.getByRole('heading', { name: video.title })).toBeTruthy();
    expect(screen.getByText('Fox News Clips · 3:27')).toBeTruthy();
    expect(screen.queryByText('Already in your library')).toBeNull();
    const thumbnail = document.querySelector('.detect-thumb');
    expect(thumbnail?.getAttribute('src')).toBe(video.thumbnailUrl);

    // The pre-save decision fields render above the Save button.
    const collectionSelect = screen.getByLabelText('Collection') as HTMLSelectElement;
    expect(collectionSelect.value).toBe('collection-1');
    expect(within(collectionSelect).getByRole('option', { name: 'Research' })).toBeTruthy();
    expect(within(collectionSelect).getByRole('option', { name: 'Reading' })).toBeTruthy();
    expect(within(collectionSelect).getByRole('option', { name: 'New collection…' })).toBeTruthy();

    const depthSelect = screen.getByLabelText('Depth') as HTMLSelectElement;
    expect(depthSelect.value).toBe('standard');
    expect(within(depthSelect).getByRole('option', { name: 'Quick' })).toBeTruthy();
    expect(within(depthSelect).getByRole('option', { name: 'Standard' })).toBeTruthy();
    expect(within(depthSelect).getByRole('option', { name: 'Deep' })).toBeTruthy();

    const directionSelect = screen.getByLabelText('Direction') as HTMLSelectElement;
    expect(directionSelect.value).toBe('');
    expect(within(directionSelect).getByRole('option', { name: 'No direction' })).toBeTruthy();
    expect(within(directionSelect).getByRole('option', { name: 'Technical' })).toBeTruthy();
    expect(within(directionSelect).getByRole('option', { name: 'Research' })).toBeTruthy();

    expect(screen.getByPlaceholderText('Optional instructions for the AI…')).toBeTruthy();

    const saveButton = screen.getByRole('button', { name: 'Save video' }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(false);
    fireEvent.click(saveButton);
    expect(handlers.onSaveVideo).toHaveBeenCalledWith(video, {
      collectionId: 'collection-1',
      depth: 'standard',
      direction: null,
      instructions: '',
    });
    expect(screen.queryByRole('button', { name: 'Open saved entry' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Update video' })).toBeNull();
  });

  it('disables Save with a hint when no collection is chosen', () => {
    renderDetectView({ collectionId: null });

    const saveButton = screen.getByRole('button', { name: 'Save video' }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);
    expect(screen.getByText('Choose a collection to save into')).toBeTruthy();
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('');
  });

  it('forwards the pre-save field changes to their handlers', () => {
    const handlers = renderDetectView();

    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: 'collection-2' } });
    expect(handlers.onCollectionChange).toHaveBeenCalledWith('collection-2');

    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '' } });
    expect(handlers.onCollectionChange).toHaveBeenCalledWith(null);

    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: 'deep' } });
    expect(handlers.onDepthChange).toHaveBeenCalledWith('deep');

    fireEvent.change(screen.getByLabelText('Direction'), { target: { value: 'technical' } });
    expect(handlers.onDirectionChange).toHaveBeenCalledWith('technical');

    fireEvent.change(screen.getByLabelText('Direction'), { target: { value: '' } });
    expect(handlers.onDirectionChange).toHaveBeenCalledWith(null);

    fireEvent.input(screen.getByLabelText('Instructions'), {
      target: { value: 'Focus on the bunker.' },
    });
    expect(handlers.onInstructionsChange).toHaveBeenCalledWith('Focus on the bunker.');
  });

  it('creates a collection inline and selects the new id', async () => {
    const onCreateCollection = vi.fn().mockResolvedValue('new-collection');
    const handlers = renderDetectView({ onCreateCollection });

    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '__new__' } });

    const input = await screen.findByLabelText('New collection name');
    fireEvent.input(input, { target: { value: 'Fresh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(onCreateCollection).toHaveBeenCalledWith('Fresh'));
    await waitFor(() => expect(handlers.onCollectionChange).toHaveBeenCalledWith('new-collection'));
    // The inline input closes and the select is back.
    await waitFor(() =>
      expect((screen.getByLabelText('Collection') as HTMLSelectElement).tagName).toBe('SELECT'),
    );
    expect(screen.queryByLabelText('New collection name')).toBeNull();
  });

  it('shows an honest error when the inline collection creation fails', async () => {
    const onCreateCollection = vi.fn().mockResolvedValue(null);
    const handlers = renderDetectView({ onCreateCollection });

    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '__new__' } });

    const input = await screen.findByLabelText('New collection name');
    fireEvent.input(input, { target: { value: 'Fresh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(onCreateCollection).toHaveBeenCalledWith('Fresh'));
    expect(await screen.findByText('Could not create the collection.')).toBeTruthy();
    expect(handlers.onCollectionChange).not.toHaveBeenCalled();
    // The inline input stays open so the name can be corrected.
    expect(screen.getByLabelText('New collection name')).toBeTruthy();
  });

  it('offers Reopen preview when the parent wires it', () => {
    const onReopenPreview = vi.fn();
    renderDetectView({ onReopenPreview });

    fireEvent.click(screen.getByRole('button', { name: 'Reopen preview' }));
    expect(onReopenPreview).toHaveBeenCalledTimes(1);
  });

  it('renders Open saved entry and Update video when the video is saved', () => {
    const saved = { ...video, saved: true, videoEntryId: 'entry-1' };
    const handlers = renderDetectView({ video: saved });

    expect(screen.getByText('Already in your library')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    // Saved-state rendering is unchanged: no pre-save fields.
    expect(screen.queryByLabelText('Collection')).toBeNull();
    expect(screen.queryByLabelText('Depth')).toBeNull();
    expect(screen.queryByLabelText('Direction')).toBeNull();
    expect(screen.queryByLabelText('Instructions')).toBeNull();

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
    expect(screen.queryByLabelText('Collection')).toBeNull();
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
