import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudyDraftPreview from './StudyDraftPreview.svelte';
import {
  loadStudyDraftPolled,
  onStudyDraftsChanged,
  updateStudyDraft,
  type StudyDraft,
} from '../../shared/studyDraft';
import { saveStudy, sendAgentCommand, type AgentCommandResult } from '../chat/api/chat';

vi.mock('../../shared/studyDraft', () => ({
  loadStudyDraftPolled: vi.fn(),
  updateStudyDraft: vi.fn(),
  onStudyDraftsChanged: vi.fn(),
}));

vi.mock('../chat/api/chat', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../chat/api/chat')>();
  return {
    ...actual,
    saveStudy: vi.fn(),
    sendAgentCommand: vi.fn(),
  };
});

vi.mock('./api/studies', () => ({
  previewStudyAiEdit: vi.fn(),
}));

import { previewStudyAiEdit } from './api/studies';

const loadMock = vi.mocked(loadStudyDraftPolled);
const updateMock = vi.mocked(updateStudyDraft);
const onChangedMock = vi.mocked(onStudyDraftsChanged);
const saveMock = vi.mocked(saveStudy);
const agentMock = vi.mocked(sendAgentCommand);
const aiEditMock = vi.mocked(previewStudyAiEdit);

type DraftListener = (draft: StudyDraft | null, key: string) => void;

let draftListener: DraftListener | null = null;

function makeDraft(key: string, patch: Partial<StudyDraft> = {}): StudyDraft {
  return {
    key,
    title: 'Draft study',
    content: '# Draft\n\nSome content.',
    sourceIds: ['entry-1'],
    mode: 'analyze',
    depth: 'standard',
    command: '/analyze entry-1 "topic" --depth=standard',
    state: 'open',
    updatedAt: 0,
    ...patch,
  };
}

// jsdom's window.location is non-configurable, but vitest defines `location`
// on the global (window === globalThis in this environment), so stubGlobal
// replaces what `window.location.assign` resolves to.
function stubLocationAssign() {
  const assignMock = vi.fn();
  const realLocation = window.location;
  vi.stubGlobal('location', {
    get href() {
      return realLocation.href;
    },
    assign: assignMock,
  });
  return assignMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  draftListener = null;
  loadMock.mockResolvedValue(makeDraft('key-1'));
  updateMock.mockResolvedValue(undefined);
  aiEditMock.mockReset();
  onChangedMock.mockImplementation((handler: DraftListener) => {
    draftListener = handler;
    return () => {};
  });
});

describe('StudyDraftPreview', () => {
  it('renders the draft like a saved study plus the preview action bar', async () => {
    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });

    expect(await screen.findByRole('heading', { name: 'Draft study' })).toBeTruthy();
    expect(screen.getByText('Some content.')).toBeTruthy();
    expect(screen.getByText('Unsaved draft')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to study' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeTruthy();
    // Honest metadata: no fake version number, no fake source cards.
    expect(screen.getByText('draft')).toBeTruthy();
    expect(screen.queryByText('v0')).toBeNull();
    expect(screen.getByText('1 source')).toBeTruthy();
    expect(screen.getByText('Source details appear here once the study is saved.')).toBeTruthy();
    expect(loadMock).toHaveBeenCalledWith('key-1');
  });

  it('shows the honest empty state for an unknown draft key', async () => {
    loadMock.mockResolvedValue(null);

    render(StudyDraftPreview, { props: { draftKey: 'missing' } });

    expect(await screen.findByText('This preview is no longer available')).toBeTruthy();
    expect(screen.getByRole('link', { name: '← Back to studies' })?.getAttribute('href')).toBe(
      './studies.html',
    );
    expect(screen.queryByRole('button', { name: 'Save to study' })).toBeNull();
  });

  it('saves through the save-study bridge, marks the draft saved, and navigates', async () => {
    const tabsUpdate = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
      tabs: { update: tabsUpdate },
    });
    loadMock.mockResolvedValue(makeDraft('key-1', { instructions: 'keep it short' }));
    saveMock.mockResolvedValue({ ok: true, studyId: 'study-9', message: 'Study saved.' });

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Save to study' }));

    await waitFor(() =>
      expect(saveMock).toHaveBeenCalledWith({
        title: 'Draft study',
        content: '# Draft\n\nSome content.',
        sourceVideoIds: ['entry-1'],
        instructions: 'keep it short',
      }),
    );
    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', { state: 'saved', studyId: 'study-9' }),
    );
    await waitFor(() =>
      expect(tabsUpdate).toHaveBeenCalledWith({
        url: 'chrome-extension://test/dist/study.html?study=study-9',
      }),
    );
  });

  it('passes the draft tags and category through to the save-study request', async () => {
    const tabsUpdate = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
      tabs: { update: tabsUpdate },
    });
    loadMock.mockResolvedValue(
      makeDraft('key-1', { tags: ['ai', 'attention'], category: 'Machine learning' }),
    );
    saveMock.mockResolvedValue({ ok: true, studyId: 'study-9', message: 'Study saved.' });

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Save to study' }));

    await waitFor(() =>
      expect(saveMock).toHaveBeenCalledWith({
        title: 'Draft study',
        content: '# Draft\n\nSome content.',
        sourceVideoIds: ['entry-1'],
        tags: ['ai', 'attention'],
        category: 'Machine learning',
      }),
    );
  });

  it('keeps the draft open and shows the error when saving fails', async () => {
    saveMock.mockResolvedValue({ ok: false, kind: 'error', message: 'Save failed' });

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Save to study' }));

    expect(await screen.findByText('Save failed')).toBeTruthy();
    expect(updateMock).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Draft study' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to study' })).toBeTruthy();
  });

  it('stays put with an honest notice when the save surfaces no study id', async () => {
    saveMock.mockResolvedValue({ ok: true, message: 'Study saved.' });

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Save to study' }));

    expect(await screen.findByText('Study saved.')).toBeTruthy();
    expect(updateMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save to study' })).toBeTruthy();
  });

  it('dismiss patches the draft state, navigates to the studies page, and shows the read-only dismissed state', async () => {
    const assignMock = stubLocationAssign();

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledWith('key-1', { state: 'dismissed' }));
    await waitFor(() => expect(assignMock).toHaveBeenCalledWith('./studies.html'));
    const dismissed = await screen.findByRole('button', { name: 'Dismissed' });
    expect(dismissed.hasAttribute('disabled')).toBe(true);
    // The content stays visible, read-only.
    expect(screen.getByRole('heading', { name: 'Draft study' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to study' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Regenerate' })).toHaveProperty('disabled', true);
  });

  it('renders no back link in the draft view header (no way to leave undecided)', async () => {
    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft study' });

    expect(screen.queryByRole('link', { name: '← Studies' })).toBeNull();
    expect(document.querySelector('a[href="./studies.html"]')).toBeNull();
  });

  it('auto-discards an open draft when the tab goes away (pagehide)', async () => {
    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft study' });

    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(updateMock).toHaveBeenCalledWith('key-1', { state: 'dismissed' });
  });

  it('does not auto-discard on pagehide when the draft is no longer open', async () => {
    loadMock.mockResolvedValue(makeDraft('key-1', { state: 'saved', studyId: 'study-9' }));

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    await screen.findByRole('heading', { name: 'Draft study' });

    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(updateMock).not.toHaveBeenCalled();
  });

  it('regenerate runs the draft command with context and updates the draft', async () => {
    let resolveAgent: (result: AgentCommandResult) => void = () => {};
    agentMock.mockImplementation((_command, _context, handlers) => {
      handlers?.onProgress?.({ label: 'Analyzing transcript' });
      return new Promise<AgentCommandResult>((resolve) => {
        resolveAgent = resolve;
      });
    });

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Instructions for regenerate (optional)' }),
    );
    fireEvent.input(await screen.findByLabelText('Instructions for regenerate (optional)'), {
      target: { value: 'Focus on practical steps' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));

    // Progress state with the stage label while the run is in flight.
    expect(await screen.findByText('Analyzing transcript')).toBeTruthy();
    expect(agentMock).toHaveBeenCalledWith(
      '/analyze entry-1 "topic" --depth=standard',
      { items: [{ id: 'entry-1', type: 'video', title: '' }], messages: [] },
      expect.objectContaining({ onProgress: expect.any(Function) }),
      'Focus on practical steps',
    );

    resolveAgent({
      ok: true,
      result: {
        status: 'completed',
        title: 'Regenerated title',
        content: 'Regenerated content',
        tags: [],
        category: null,
        sources: [{ title: 'Source video', kind: 'video', entryId: 'entry-2' }],
        raw: {},
      },
    });

    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', {
        state: 'open',
        title: 'Regenerated title',
        content: 'Regenerated content',
        sourceIds: ['entry-2'],
        instructions: 'Focus on practical steps',
        tags: [],
        category: null,
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Regenerated title' })).toBeTruthy();
    expect(screen.getByText('Regenerated content')).toBeTruthy();
  });

  it('keeps the old draft and shows the error when regenerate fails', async () => {
    agentMock.mockResolvedValue({ ok: false, kind: 'error', message: 'Agent run failed' });

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate' }));

    expect(await screen.findByText('Agent run failed')).toBeTruthy();
    expect(updateMock).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Draft study' })).toBeTruthy();
    expect(screen.getByText('Some content.')).toBeTruthy();
  });

  it('re-renders when the storage subscription reports a change for this key', async () => {
    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    expect(await screen.findByRole('heading', { name: 'Draft study' })).toBeTruthy();

    await act(async () => {
      draftListener?.(makeDraft('key-1', { title: 'Updated elsewhere' }), 'key-1');
    });
    expect(await screen.findByRole('heading', { name: 'Updated elsewhere' })).toBeTruthy();

    // Changes for other keys are ignored.
    await act(async () => {
      draftListener?.(makeDraft('other-key', { title: 'Other draft' }), 'other-key');
    });
    expect(screen.queryByRole('heading', { name: 'Other draft' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Updated elsewhere' })).toBeTruthy();
  });

  it('shows Saved plus Open saved study for an already-saved draft', async () => {
    loadMock.mockResolvedValue(makeDraft('key-1', { state: 'saved', studyId: 'study-9' }));

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });

    expect(await screen.findByRole('heading', { name: 'Draft study' })).toBeTruthy();
    const savedButton = screen.getByRole('button', { name: 'Saved' });
    expect(savedButton).toHaveProperty('disabled', true);
    expect(screen.getByRole('link', { name: 'Open saved study' })?.getAttribute('href')).toBe(
      './study.html?study=study-9',
    );
    expect(screen.getByRole('button', { name: 'Dismiss' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Regenerate' })).toHaveProperty('disabled', true);
  });

  it('shows a disabled Dismissed button for an already-dismissed draft', async () => {
    loadMock.mockResolvedValue(makeDraft('key-1', { state: 'dismissed' }));

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });

    expect(await screen.findByRole('heading', { name: 'Draft study' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismissed' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Some content.')).toBeTruthy();
  });

  it('renders the draft category and tags in the header title block', async () => {
    loadMock.mockResolvedValue(
      makeDraft('key-1', { tags: ['ai', 'attention'], category: 'Machine learning' }),
    );

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });

    expect(await screen.findByRole('heading', { name: 'Draft study' })).toBeTruthy();
    expect(screen.getByText('Machine learning')).toBeTruthy();
    expect(screen.getByText('ai')).toBeTruthy();
    expect(screen.getByText('attention')).toBeTruthy();
  });

  it('regenerate refreshes the draft tags/category from the new agent result', async () => {
    agentMock.mockResolvedValue({
      ok: true,
      result: {
        status: 'completed',
        title: 'Regenerated title',
        content: 'Regenerated content',
        tags: ['ai', 'attention'],
        category: 'Machine learning',
        sources: [{ title: 'Source video', kind: 'video', entryId: 'entry-2' }],
        raw: {},
      },
    });

    render(StudyDraftPreview, { props: { draftKey: 'key-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate' }));

    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith('key-1', {
        state: 'open',
        title: 'Regenerated title',
        content: 'Regenerated content',
        sourceIds: ['entry-2'],
        tags: ['ai', 'attention'],
        category: 'Machine learning',
      }),
    );
    // The synthesized header re-renders with the refreshed category/tags.
    expect(await screen.findByText('Machine learning')).toBeTruthy();
    expect(screen.getByText('ai')).toBeTruthy();
    expect(screen.getByText('attention')).toBeTruthy();
  });

  describe('content editing on the unsaved draft', () => {
    it('manual edit patches the draft content and re-renders', async () => {
      render(StudyDraftPreview, { props: { draftKey: 'key-1' } });

      await fireEvent.click(await screen.findByRole('button', { name: 'Edit content' }));
      await fireEvent.input(screen.getByRole('textbox', { name: 'Content' }), {
        target: { value: 'Manually revised' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(updateMock).toHaveBeenCalledWith('key-1', { content: 'Manually revised' }),
      );
      expect(await screen.findByText('Manually revised')).toBeTruthy();
      expect(screen.getByText('Draft content updated.')).toBeTruthy();
      expect(aiEditMock).not.toHaveBeenCalled();
    });

    it('ai-edit calls the preview bridge and patches the draft content', async () => {
      aiEditMock.mockResolvedValue({ ok: true, content: 'AI revised content' });

      render(StudyDraftPreview, { props: { draftKey: 'key-1' } });

      await fireEvent.click(await screen.findByRole('button', { name: 'Edit with AI' }));
      await fireEvent.input(screen.getByRole('textbox', { name: 'Instruction for the AI edit' }), {
        target: { value: 'Shorten it' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

      await waitFor(() =>
        expect(aiEditMock).toHaveBeenCalledWith('# Draft\n\nSome content.', 'Shorten it'),
      );
      // Only the content is patched; tags/category stay untouched.
      await waitFor(() =>
        expect(updateMock).toHaveBeenCalledWith('key-1', { content: 'AI revised content' }),
      );
      expect(await screen.findByText('AI revised content')).toBeTruthy();
      expect(screen.getByText('Draft content revised.')).toBeTruthy();
    });

    it('shows the error and keeps the old content when the AI edit fails', async () => {
      aiEditMock.mockResolvedValue({ ok: false, kind: 'error', message: 'AI edit failed' });

      render(StudyDraftPreview, { props: { draftKey: 'key-1' } });

      await fireEvent.click(await screen.findByRole('button', { name: 'Edit with AI' }));
      await fireEvent.input(screen.getByRole('textbox', { name: 'Instruction for the AI edit' }), {
        target: { value: 'Shorten it' },
      });
      await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

      expect(await screen.findByText('AI edit failed')).toBeTruthy();
      expect(updateMock).not.toHaveBeenCalled();
      expect(screen.getByText('Some content.')).toBeTruthy();
    });

    it('hides the content edit buttons for a saved or dismissed draft', async () => {
      loadMock.mockResolvedValue(makeDraft('key-1', { state: 'saved', studyId: 'study-9' }));

      render(StudyDraftPreview, { props: { draftKey: 'key-1' } });

      expect(await screen.findByRole('heading', { name: 'Draft study' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Edit content' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Edit with AI' })).toBeNull();
    });
  });
});
