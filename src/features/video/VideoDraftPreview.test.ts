import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VideoDraftPreview from './VideoDraftPreview.svelte';
import {
  loadVideoDraftPolled,
  onVideoDraftsChanged,
  updateVideoDraft,
  type VideoDraft,
} from '../../shared/videoDraft';
import { openVideoEntry } from '../../shared/openVideoEntry';
import {
  buildNewVideoSaveData,
  previewVideoAiEdit,
  regenerateNewVideoAllPreview,
  saveNewVideo,
  type NewVideoSavePayload,
} from './api/newVideo';
import { loadCollections } from './api/collections';
import type { VideoDetail } from './model';

vi.mock('../../shared/videoDraft', () => ({
  loadVideoDraftPolled: vi.fn(),
  updateVideoDraft: vi.fn(),
  onVideoDraftsChanged: vi.fn(),
}));

vi.mock('../../shared/openVideoEntry', () => ({
  openVideoEntry: vi.fn(),
}));

vi.mock('./api/newVideo', () => ({
  buildNewVideoSaveData: vi.fn(),
  saveNewVideo: vi.fn(),
  regenerateNewVideoAllPreview: vi.fn(),
  previewVideoAiEdit: vi.fn(),
}));

vi.mock('./api/collections', () => ({
  loadCollections: vi.fn(),
}));

const loadMock = vi.mocked(loadVideoDraftPolled);
const updateMock = vi.mocked(updateVideoDraft);
const onChangedMock = vi.mocked(onVideoDraftsChanged);
const openEntryMock = vi.mocked(openVideoEntry);
const buildSaveDataMock = vi.mocked(buildNewVideoSaveData);
const saveMock = vi.mocked(saveNewVideo);
const regenerateAllMock = vi.mocked(regenerateNewVideoAllPreview);
const aiEditMock = vi.mocked(previewVideoAiEdit);
const loadCollectionsMock = vi.mocked(loadCollections);

type DraftListener = (draft: VideoDraft | null, key: string) => void;

let draftListener: DraftListener | null = null;

function makeDraft(key: string, patch: Partial<VideoDraft> = {}): VideoDraft {
  return {
    key,
    metadata: {
      youtubeId: 'yt-1',
      title: 'Metadata title',
      channelName: 'Example channel',
      thumbnailUrl: 'https://img.example/thumb.jpg',
      publishedAt: '2027-01-01T00:00:00.000Z',
      durationSeconds: 612,
      transcript: null,
      chapters: null,
    },
    transcript: [{ start: 0, end: 5, text: 'hello world' }],
    sections: [
      {
        chapterTitle: null,
        chapterIndex: null,
        title: 'Intro',
        text: 'Section text',
        entities: [],
        keyPoints: [],
      },
    ],
    draft: {
      title: 'Draft video title',
      watchStatus: 'unwatched',
      collectionIds: ['col-1'],
      summary: 'Draft summary',
      notes: 'Draft notes',
      category: 'Draft category',
      tags: ['alpha', 'beta'],
    },
    options: { collectionId: 'col-1', depth: 'standard', direction: null, instructions: '' },
    state: 'open',
    updatedAt: 0,
    ...patch,
  };
}

function fullMetadataOf(draft: VideoDraft) {
  return { ...draft.metadata, transcript: draft.transcript ?? draft.metadata.transcript };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  draftListener = null;
  loadMock.mockResolvedValue(makeDraft('key-1'));
  updateMock.mockResolvedValue(undefined);
  onChangedMock.mockImplementation((handler: DraftListener) => {
    draftListener = handler;
    return () => {};
  });
  loadCollectionsMock.mockResolvedValue({
    ok: true,
    collections: [{ id: 'col-1', name: 'Research' }],
  });
  buildSaveDataMock.mockReturnValue({} as NewVideoSavePayload);
});

describe('VideoDraftPreview', () => {
  it('loads and renders the draft fields like a saved video page', async () => {
    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });

    expect(await screen.findByRole('heading', { name: 'Draft video title' })).toBeTruthy();
    expect(screen.getByText('Draft summary')).toBeTruthy();
    expect(screen.getByText('Draft notes')).toBeTruthy();
    expect(screen.getByText('Draft category')).toBeTruthy();
    expect(screen.getByText('alpha')).toBeTruthy();
    expect(screen.getByText('beta')).toBeTruthy();
    // The collection chip resolves the name via loadCollections.
    expect(await screen.findByText('Research')).toBeTruthy();
    expect(screen.getByText('Unsaved draft')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to library' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Regenerate all' })).toBeTruthy();
    expect(loadMock).toHaveBeenCalledWith('key-1');
  });

  it('shows the honest empty state for an unknown draft key', async () => {
    loadMock.mockResolvedValue(null);

    render(VideoDraftPreview, { props: { draftKey: 'missing' } });

    expect(await screen.findByText('This preview is no longer available')).toBeTruthy();
    expect(screen.getByRole('link', { name: '← Back to library' })?.getAttribute('href')).toBe(
      './library.html',
    );
    expect(screen.queryByRole('button', { name: 'Save to library' })).toBeNull();
  });

  it('manual edit patches the draft summary and re-renders', async () => {
    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft video title' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary' }));
    fireEvent.input(await screen.findByLabelText('Summary editor'), {
      target: { value: 'Manually revised summary' },
    });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Save' }).closest('form') as HTMLFormElement,
    );

    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', {
        draft: { ...makeDraft('key-1').draft, summary: 'Manually revised summary' },
      }),
    );
    expect(await screen.findByText('Manually revised summary')).toBeTruthy();
    expect(aiEditMock).not.toHaveBeenCalled();
  });

  it('manual edit patches the draft notes', async () => {
    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft video title' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit My notes' }));
    fireEvent.input(await screen.findByLabelText('My notes editor'), {
      target: { value: 'Manually revised notes' },
    });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Save' }).closest('form') as HTMLFormElement,
    );

    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', {
        draft: { ...makeDraft('key-1').draft, notes: 'Manually revised notes' },
      }),
    );
    expect(await screen.findByText('Manually revised notes')).toBeTruthy();
  });

  it('AI edit revises the summary only', async () => {
    aiEditMock.mockResolvedValue({ ok: true, content: 'AI revised summary' });

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft video title' });

    // The AI affordance exists on the summary section only.
    expect(screen.queryByRole('button', { name: 'Edit My notes with AI' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary with AI' }));
    fireEvent.input(await screen.findByRole('textbox', { name: 'Instruction for the AI edit' }), {
      target: { value: 'Shorten it' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(aiEditMock).toHaveBeenCalledWith('Draft summary', 'Shorten it'));
    // Only the summary is patched; every other draft field stays untouched.
    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', {
        draft: { ...makeDraft('key-1').draft, summary: 'AI revised summary' },
      }),
    );
    expect(await screen.findByText('AI revised summary')).toBeTruthy();
    expect(screen.getByText('Draft notes')).toBeTruthy();
  });

  it('keeps the summary and shows the error when the AI edit fails', async () => {
    aiEditMock.mockResolvedValue({ ok: false, kind: 'error', message: 'AI edit failed' });

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft video title' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Summary with AI' }));
    fireEvent.input(await screen.findByRole('textbox', { name: 'Instruction for the AI edit' }), {
      target: { value: 'Shorten it' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByText('AI edit failed')).toBeTruthy();
    expect(updateMock).not.toHaveBeenCalled();
    expect(screen.getByText('Draft summary')).toBeTruthy();
  });

  it('regenerate all patches summary, category, tags and sections', async () => {
    const newSections = [
      {
        chapterTitle: null,
        chapterIndex: null,
        title: 'New section',
        text: 'New section text',
        entities: [],
        keyPoints: [],
      },
    ];
    regenerateAllMock.mockResolvedValue({
      ok: true,
      newValues: {
        summary: 'Regenerated summary',
        category: 'Regenerated category',
        tags: ['gamma'],
        sections: newSections,
      },
      errors: {},
    } as unknown as Awaited<ReturnType<typeof regenerateNewVideoAllPreview>>);

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft video title' });

    fireEvent.click(screen.getByRole('button', { name: 'Instructions for regenerate (optional)' }));
    fireEvent.input(await screen.findByLabelText('Instructions for regenerate (optional)'), {
      target: { value: 'Focus on steps' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate all' }));

    const base = makeDraft('key-1');
    await waitFor(() =>
      expect(regenerateAllMock).toHaveBeenCalledWith(
        fullMetadataOf(base),
        'Focus on steps',
        base.options,
      ),
    );
    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', {
        draft: {
          ...base.draft,
          summary: 'Regenerated summary',
          category: 'Regenerated category',
          tags: ['gamma'],
        },
        sections: newSections,
      }),
    );
    expect(await screen.findByText('Regenerated summary')).toBeTruthy();
    expect(screen.getByText('Regenerated category')).toBeTruthy();
    expect(screen.getByText('gamma')).toBeTruthy();
  });

  it('shows per-field errors from the regenerate result', async () => {
    regenerateAllMock.mockResolvedValue({
      ok: true,
      newValues: { summary: 'Regenerated summary' },
      errors: { tags: 'Tag generation failed' },
    });

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft video title' });

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate all' }));

    expect(await screen.findByText('Tags: Tag generation failed')).toBeTruthy();
    // The fields that did regenerate are still patched.
    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', {
        draft: { ...makeDraft('key-1').draft, summary: 'Regenerated summary' },
      }),
    );
  });

  it('keeps the old draft and shows the error when regenerate fails', async () => {
    regenerateAllMock.mockResolvedValue({ ok: false, kind: 'error', message: 'Regenerate failed' });

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft video title' });

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate all' }));

    expect(await screen.findByText('Regenerate failed')).toBeTruthy();
    expect(updateMock).not.toHaveBeenCalled();
    expect(screen.getByText('Draft summary')).toBeTruthy();
  });

  it('save persists via saveNewVideo, marks the draft saved and navigates', async () => {
    const payload = { metadata: {}, userInputs: {}, aiInsights: {} } as NewVideoSavePayload;
    buildSaveDataMock.mockReturnValue(payload);
    saveMock.mockResolvedValue({
      ok: true,
      video: { id: 'entry-9', youtubeId: 'yt-1' } as VideoDetail,
    });

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Save to library' }));

    const base = makeDraft('key-1');
    await waitFor(() =>
      expect(buildSaveDataMock).toHaveBeenCalledWith(
        fullMetadataOf(base),
        base.draft,
        base.sections ? [...base.sections] : null,
      ),
    );
    await waitFor(() => expect(saveMock).toHaveBeenCalledWith(payload));
    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', {
        state: 'saved',
        savedEntryId: 'entry-9',
      }),
    );
    await waitFor(() => expect(openEntryMock).toHaveBeenCalledWith('entry-9'));
  });

  it('shows an inline error and stays when saving fails', async () => {
    saveMock.mockResolvedValue({ ok: false, kind: 'error', message: 'Save failed' });

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Save to library' }));

    expect(await screen.findByText('Save failed')).toBeTruthy();
    expect(updateMock).not.toHaveBeenCalled();
    expect(openEntryMock).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Draft video title' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to library' })).toBeTruthy();
  });

  it('shows the payload error and stays when the save data cannot be built', async () => {
    buildSaveDataMock.mockImplementation(() => {
      throw new Error('Choose a collection before saving this video.');
    });

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Save to library' }));

    expect(await screen.findByText('Choose a collection before saving this video.')).toBeTruthy();
    expect(saveMock).not.toHaveBeenCalled();
    expect(openEntryMock).not.toHaveBeenCalled();
  });

  it('dismiss marks the draft dismissed and disables the actions', async () => {
    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledWith('key-1', { state: 'dismissed' }));
    const dismissed = await screen.findByRole('button', { name: 'Dismissed' });
    expect(dismissed).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Save to library' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getByRole('button', { name: 'Regenerate all' })).toHaveProperty('disabled', true);
    // The content stays visible.
    expect(screen.getByRole('heading', { name: 'Draft video title' })).toBeTruthy();
  });

  it('shows Saved plus Open saved entry for an already-saved draft', async () => {
    loadMock.mockResolvedValue(makeDraft('key-1', { state: 'saved', savedEntryId: 'entry-9' }));

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });

    expect(await screen.findByRole('heading', { name: 'Draft video title' })).toBeTruthy();
    expect(screen.getByText('Saved', { selector: '.badge-saved' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Saved' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Dismiss' })).toHaveProperty('disabled', true);

    fireEvent.click(screen.getByRole('button', { name: 'Open saved entry' }));
    expect(openEntryMock).toHaveBeenCalledWith('entry-9');
  });

  it('shows the Dismissed badge for an already-dismissed draft', async () => {
    loadMock.mockResolvedValue(makeDraft('key-1', { state: 'dismissed' }));

    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });

    expect(await screen.findByRole('heading', { name: 'Draft video title' })).toBeTruthy();
    expect(screen.getByText('Dismissed', { selector: '.badge-dismissed' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismissed' })).toHaveProperty('disabled', true);
  });

  it('re-renders when the storage subscription reports a change for this key', async () => {
    render(VideoDraftPreview, { props: { draftKey: 'key-1' } });
    expect(await screen.findByRole('heading', { name: 'Draft video title' })).toBeTruthy();

    await act(async () => {
      const base = makeDraft('key-1');
      draftListener?.(
        makeDraft('key-1', { draft: { ...base.draft, title: 'Updated elsewhere' } }),
        'key-1',
      );
    });
    expect(await screen.findByRole('heading', { name: 'Updated elsewhere' })).toBeTruthy();

    // Changes for other keys are ignored.
    await act(async () => {
      const other = makeDraft('other-key');
      draftListener?.(
        makeDraft('other-key', { draft: { ...other.draft, title: 'Other draft' } }),
        'other-key',
      );
    });
    expect(screen.queryByRole('heading', { name: 'Other draft' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Updated elsewhere' })).toBeTruthy();
  });
});
