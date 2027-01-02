import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../library/api/library', () => ({
  loadLibraryVideos: vi.fn(),
}));

vi.mock('../studies/api/studies', () => ({
  loadStudies: vi.fn(),
}));

import ChatPanel from './ChatPanel.svelte';
import type { ChatBlock } from './chatModel';
import { CONTEXT_MIME, serializeContextItem, type ContextItem } from './contextSession';
import { loadLibraryVideos } from '../library/api/library';
import { loadStudies } from '../studies/api/studies';
import type { LibraryVideo } from '../library/model';
import type { StudySummary } from '../studies/model';

const loadLibraryMock = vi.mocked(loadLibraryVideos);
const loadStudiesMock = vi.mocked(loadStudies);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'clipboard');
});

const libraryVideo: LibraryVideo = {
  id: 'entry-1',
  youtubeId: 'abcDEF12345',
  title: 'How transformers work',
  channelName: 'Example Channel',
  thumbnailUrl: 'https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg',
  publishedAt: null,
  durationSeconds: 207,
  watchStatus: 'unwatched',
  collectionIds: [],
};

const studySummary: StudySummary = {
  id: 'study-1',
  title: 'Attention study',
  sourceVideoIds: ['abcDEF12345'],
  sources: [],
  sourceCount: 1,
  tags: [],
  createdAt: null,
  updatedAt: null,
  version: 1,
};

const contextVideo: ContextItem = { type: 'video', id: 'entry-1', title: 'How transformers work' };
const contextVideo2: ContextItem = { type: 'video', id: 'entry-2', title: 'Attention explained' };
const contextStudy: ContextItem = { type: 'study', id: 'study-1', title: 'Attention study' };

const blocks: ChatBlock[] = [
  { type: 'user', text: 'What do my videos say about attention?' },
  {
    type: 'answer',
    text: 'They agree that attention matters.',
    sources: [
      {
        title: 'How transformers work',
        timestamp: '11:40',
        kind: 'video',
        youtubeId: 'abcDEF12345',
      },
      { title: 'Attention explained', kind: 'page' },
    ],
    actions: ['Copy'],
  },
  {
    type: 'progress',
    title: 'Comparing 3 videos',
    steps: [
      { label: 'Found sources', status: 'done' },
      { label: 'Comparing claims', status: 'active' },
    ],
    action: 'Stop',
  },
  {
    type: 'result',
    title: '2 gaps found',
    items: ['Training cost'],
    content: 'Training cost',
    mode: 'gaps',
    depth: 'standard',
    sources: [{ title: 'Gap evidence', kind: 'page' }],
  },
  {
    type: 'saveForm',
    title: 'Save this video',
    collection: 'Machine learning',
    collections: ['Machine learning'],
    actions: ['Generate summary'],
  },
  {
    type: 'review',
    title: 'Review before saving',
    meta: 'Machine learning · ai',
    text: 'Self-attention lets a model relate words.',
    actions: ['Save to library'],
  },
  {
    type: 'state',
    title: 'AI is not reachable',
    text: 'Check that your local model is running.',
    actions: ['Try again'],
  },
];

function stubClipboard(): ReturnType<typeof vi.fn> {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
  return writeText;
}

function contextDataTransfer(item: ContextItem) {
  return {
    types: [CONTEXT_MIME],
    getData: (type: string) => (type === CONTEXT_MIME ? serializeContextItem(item) : ''),
    setData: vi.fn(),
    dropEffect: 'copy',
  };
}

beforeEach(() => {
  loadLibraryMock.mockReset();
  loadLibraryMock.mockResolvedValue({
    ok: true,
    response: { items: [libraryVideo], total: 1 },
  });
  loadStudiesMock.mockReset();
  loadStudiesMock.mockResolvedValue({
    ok: true,
    response: { items: [studySummary], total: 1 },
  });
});

describe('ChatPanel', () => {
  it('renders the chat frame and catalogue blocks', () => {
    render(ChatPanel, { props: { blocks } });

    const thread = screen.getByRole('log', { name: 'Conversation' });
    expect(thread.className).toContain('thread');
    expect(screen.getAllByText('How transformers work').length).toBe(1);
    expect(screen.getByText('11:40')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Open How transformers work in Library' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Add How transformers work to context' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Open How transformers work on YouTube' }),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open Attention explained on YouTube' })).toBeNull();
    expect(screen.getByText('2 gaps found')).toBeTruthy();
    expect(screen.getByText('Guidance for AI (optional)')).toBeTruthy();
    expect(screen.getByLabelText('Message')).toBeTruthy();
  });

  it('does not render the removed top context box, chips row, or action bar', () => {
    render(ChatPanel, { props: { blocks } });

    expect(screen.queryByText('Context')).toBeNull();
    expect(document.querySelector('.context-header')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Update video' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Library' })).toBeNull();
    // Phase 2 removals: the chips row and the Analyze/Compare/Depth/History bar.
    expect(screen.queryByText('Drag videos here or type @')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Actions' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Analyze' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Depth/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'History' })).toBeNull();
  });

  it('renders the D&D context box with the empty-state hint', () => {
    render(ChatPanel, { props: { blocks } });

    expect(screen.getByRole('group', { name: 'Chat context' })).toBeTruthy();
    expect(screen.getByText('Drag videos or studies here, or type @')).toBeTruthy();
  });

  it('adds a dropped context ref through onAddContext', async () => {
    const onAddContext = vi.fn();
    render(ChatPanel, { props: { blocks, onAddContext } });

    await fireEvent.drop(screen.getByRole('group', { name: 'Chat context' }), {
      dataTransfer: contextDataTransfer(contextVideo),
    });

    expect(onAddContext).toHaveBeenCalledWith(contextVideo);
  });

  it('removes a context card through onRemoveContext', async () => {
    const onRemoveContext = vi.fn();
    render(ChatPanel, {
      props: { blocks, contextItems: [contextVideo], onRemoveContext },
    });

    expect(screen.queryByText('Drag videos or studies here, or type @')).toBeNull();
    await fireEvent.click(
      screen.getByRole('button', { name: 'Remove How transformers work from context' }),
    );

    expect(onRemoveContext).toHaveBeenCalledWith(contextVideo);
  });

  it('shows quick actions only when the context supports them', () => {
    const { unmount } = render(ChatPanel, { props: { blocks, contextItems: [] } });
    expect(screen.queryByRole('navigation', { name: 'Context actions' })).toBeNull();
    unmount();

    render(ChatPanel, { props: { blocks, contextItems: [contextVideo] } });
    let nav = screen.getByRole('navigation', { name: 'Context actions' });
    expect(within(nav).getByRole('button', { name: 'Analyze' })).toBeTruthy();
    expect(within(nav).getByRole('button', { name: 'Find gaps' })).toBeTruthy();
    expect(within(nav).queryByRole('button', { name: 'Compare' })).toBeNull();
    // 'Save as study' belongs to result blocks, never raw context (design §4).
    expect(within(nav).queryByRole('button', { name: 'Save as study' })).toBeNull();
    cleanup();

    render(ChatPanel, { props: { blocks, contextItems: [contextVideo, contextVideo2] } });
    nav = screen.getByRole('navigation', { name: 'Context actions' });
    expect(within(nav).getByRole('button', { name: 'Compare' })).toBeTruthy();
    expect(within(nav).queryByRole('button', { name: 'Analyze' })).toBeNull();
    expect(within(nav).getByRole('button', { name: 'Find gaps' })).toBeTruthy();
    expect(within(nav).queryByRole('button', { name: 'Save as study' })).toBeNull();
    cleanup();

    render(ChatPanel, { props: { blocks, contextItems: [contextStudy] } });
    nav = screen.getByRole('navigation', { name: 'Context actions' });
    expect(within(nav).getByRole('button', { name: 'Find gaps' })).toBeTruthy();
    expect(within(nav).queryByRole('button', { name: 'Analyze' })).toBeNull();
    expect(within(nav).queryByRole('button', { name: 'Save as study' })).toBeNull();
  });

  it('dispatches quick actions through onQuickAction', async () => {
    const onQuickAction = vi.fn();
    render(ChatPanel, {
      props: { blocks, contextItems: [contextVideo, contextVideo2], onQuickAction },
    });

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    await fireEvent.click(within(nav).getByRole('button', { name: 'Compare' }));
    await fireEvent.click(within(nav).getByRole('button', { name: 'Find gaps' }));

    expect(onQuickAction).toHaveBeenNthCalledWith(1, 'compare');
    expect(onQuickAction).toHaveBeenNthCalledWith(2, 'gaps');
    expect(onQuickAction).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps the prototype notice for quick actions without onQuickAction', async () => {
    render(ChatPanel, { props: { blocks, contextItems: [contextVideo] } });

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    await fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Analyze is not wired yet.',
    );
  });

  it('renders the collapsible Generation block below the quick-actions row, collapsed by default', async () => {
    render(ChatPanel, {
      props: {
        blocks,
        contextItems: [contextVideo],
        depth: 'standard',
        availableDirections: ['technical', 'research'],
        direction: 'technical',
      },
    });

    // The quick-actions row stays the first row under the ContextBox.
    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    const settings = document.querySelector('.context-settings');
    expect(settings).not.toBeNull();
    expect(nav.compareDocumentPosition(settings!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Collapsed by default: the toggle names the block and the row contents
    // are not rendered yet.
    const toggle = screen.getByRole('button', { name: 'Generation' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('generation-settings');
    expect(screen.queryByLabelText('Depth')).toBeNull();
    expect(screen.queryByLabelText('Direction')).toBeNull();

    // Expanding shows the depth select (unchanged) and the direction
    // single-select with its 'No direction' option.
    await fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    const depthSelect = screen.getByLabelText('Depth') as HTMLSelectElement;
    expect(depthSelect.value).toBe('standard');
    expect(
      within(depthSelect)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Quick', 'Standard', 'Deep']);

    const directionSelect = screen.getByLabelText('Direction') as HTMLSelectElement;
    expect(directionSelect.value).toBe('technical');
    expect(
      within(directionSelect)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['No direction', 'Technical', 'Research']);

    // Collapsing again hides the row contents.
    await fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Depth')).toBeNull();
    expect(screen.queryByLabelText('Direction')).toBeNull();
  });

  it('shows the muted empty state when no directions are configured', async () => {
    render(ChatPanel, { props: { blocks } });

    await fireEvent.click(screen.getByRole('button', { name: 'Generation' }));

    expect(screen.getByText('No directions configured in Settings')).toBeTruthy();
    expect(screen.queryByLabelText('Direction')).toBeNull();
    // The depth selector still renders with its default.
    expect((screen.getByLabelText('Depth') as HTMLSelectElement).value).toBe('standard');
  });

  it('fires onDepthChange and onDirectionChange from the Generation block', async () => {
    const onDepthChange = vi.fn();
    const onDirectionChange = vi.fn();
    render(ChatPanel, {
      props: {
        blocks,
        depth: 'standard',
        availableDirections: ['technical'],
        direction: null,
        onDepthChange,
        onDirectionChange,
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Generation' }));

    await fireEvent.change(screen.getByLabelText('Depth'), { target: { value: 'deep' } });
    expect(onDepthChange).toHaveBeenCalledWith('deep');

    await fireEvent.change(screen.getByLabelText('Direction'), {
      target: { value: 'technical' },
    });
    expect(onDirectionChange).toHaveBeenCalledWith('technical');

    // 'No direction' clears the selection back to null.
    await fireEvent.change(screen.getByLabelText('Direction'), { target: { value: '' } });
    expect(onDirectionChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('reflects the direction prop when the parent updates it', async () => {
    const { rerender } = render(ChatPanel, {
      props: { blocks, availableDirections: ['technical'], direction: null },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Generation' }));
    const select = screen.getByLabelText('Direction') as HTMLSelectElement;
    expect(select.value).toBe('');

    await rerender({ availableDirections: ['technical'], direction: 'technical' });
    expect(select.value).toBe('technical');

    await rerender({ availableDirections: ['technical'], direction: null });
    expect(select.value).toBe('');
  });

  it('keeps the prototype notice for Generation block controls without handlers', async () => {
    render(ChatPanel, { props: { blocks, availableDirections: ['technical'] } });

    await fireEvent.click(screen.getByRole('button', { name: 'Generation' }));

    await fireEvent.change(screen.getByLabelText('Depth'), { target: { value: 'quick' } });
    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Depth is not wired yet.',
    );

    await fireEvent.change(screen.getByLabelText('Direction'), {
      target: { value: 'technical' },
    });
    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Direction Technical is not wired yet.',
    );
  });

  it('makes video source cards draggable with the context payload on dragstart', async () => {
    render(ChatPanel, { props: { blocks } });

    const cards = document.querySelectorAll('.source-card');
    expect(cards[0]?.getAttribute('draggable')).toBe('true');
    // Page sources without an id cannot be pinned.
    expect(cards[1]?.getAttribute('draggable')).toBe('false');

    const setData = vi.fn();
    await fireEvent.dragStart(cards[0]!, {
      dataTransfer: { setData, types: [], effectAllowed: '' },
    });

    expect(setData).toHaveBeenCalledTimes(1);
    const [mime, payload] = setData.mock.calls[0]!;
    expect(mime).toBe(CONTEXT_MIME);
    expect(JSON.parse(payload as string)).toEqual({
      type: 'video',
      id: 'abcDEF12345',
      title: 'How transformers work',
    });
  });

  it('adds an answer source to context through onAddContext', async () => {
    const onAddContext = vi.fn();
    render(ChatPanel, { props: { blocks, onAddContext } });

    await fireEvent.click(
      screen.getByRole('button', { name: 'Add How transformers work to context' }),
    );

    expect(onAddContext).toHaveBeenCalledWith({
      type: 'video',
      id: 'abcDEF12345',
      title: 'How transformers work',
    });
  });

  it('opens the @ mention autocomplete lazily and filters by the query', async () => {
    render(ChatPanel, { props: { blocks } });

    const message = screen.getByLabelText('Message');
    expect(loadLibraryMock).not.toHaveBeenCalled();

    await fireEvent.input(message, { target: { value: '@attention' } });

    const listbox = await screen.findByRole('listbox', { name: 'Add to context' });
    expect(listbox).toBeTruthy();
    // Loaded lazily on the first '@', then cached.
    expect(loadLibraryMock).toHaveBeenCalledTimes(1);
    expect(loadStudiesMock).toHaveBeenCalledTimes(1);
    // 'attention' matches the study and the second video title only.
    expect(screen.getByRole('option', { name: /Attention study/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /How transformers work/ })).toBeNull();
  });

  it('adds the mentioned item on Enter and clears the mention from the draft', async () => {
    const onAddContext = vi.fn();
    render(ChatPanel, { props: { blocks, onAddContext } });

    const message = screen.getByLabelText('Message');
    await fireEvent.input(message, { target: { value: 'Tell me about @transformers' } });
    await screen.findByRole('listbox');

    await fireEvent.keyDown(message, { key: 'Enter' });

    expect(onAddContext).toHaveBeenCalledWith({
      type: 'video',
      id: 'entry-1',
      title: 'How transformers work',
      thumbnail: 'https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg',
    });
    await waitFor(() => expect((message as HTMLTextAreaElement).value).toBe('Tell me about'));
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('adds the mentioned item on click', async () => {
    const onAddContext = vi.fn();
    render(ChatPanel, { props: { blocks, onAddContext } });

    const message = screen.getByLabelText('Message');
    await fireEvent.input(message, { target: { value: '@attention' } });
    const listbox = await screen.findByRole('listbox', { name: 'Add to context' });

    await fireEvent.click(within(listbox).getByRole('button', { name: /Attention study/ }));

    expect(onAddContext).toHaveBeenCalledWith({
      type: 'study',
      id: 'study-1',
      title: 'Attention study',
    });
    expect(screen.queryByRole('listbox', { name: 'Add to context' })).toBeNull();
  });

  it('moves the active mention option with arrow keys', async () => {
    const onAddContext = vi.fn();
    render(ChatPanel, { props: { blocks, onAddContext } });

    const message = screen.getByLabelText('Message');
    await fireEvent.input(message, { target: { value: '@' } });
    const listbox = await screen.findByRole('listbox', { name: 'Add to context' });

    // Scoped to the mention listbox: the catalogue's saveForm select also
    // renders native option elements.
    const options = within(listbox).getAllByRole('option');
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');

    await fireEvent.keyDown(message, { key: 'ArrowDown' });
    expect(within(listbox).getAllByRole('option')[1]?.getAttribute('aria-selected')).toBe('true');

    await fireEvent.keyDown(message, { key: 'Enter' });
    // The second catalog entry is the study.
    expect(onAddContext).toHaveBeenCalledWith({
      type: 'study',
      id: 'study-1',
      title: 'Attention study',
    });
  });

  it('closes the mention dropdown on Escape and reopens on typing', async () => {
    render(ChatPanel, { props: { blocks } });

    const message = screen.getByLabelText('Message');
    await fireEvent.input(message, { target: { value: '@att' } });
    await screen.findByRole('listbox', { name: 'Add to context' });

    await fireEvent.keyDown(message, { key: 'Escape' });
    expect(screen.queryByRole('listbox', { name: 'Add to context' })).toBeNull();

    await fireEvent.input(message, { target: { value: '@att ' } });
    expect(screen.queryByRole('listbox', { name: 'Add to context' })).toBeNull();

    await fireEvent.input(message, { target: { value: '@atte' } });
    expect(await screen.findByRole('listbox', { name: 'Add to context' })).toBeTruthy();
  });

  it('keeps model text as text, not raw HTML', () => {
    render(ChatPanel, {
      props: {
        blocks: [
          {
            type: 'answer',
            text: '<img src="x" onerror="window.__previewXss=1"></img>',
          },
        ],
      },
    });

    expect(document.querySelector('img')).toBeNull();
    expect(document.body.textContent).toContain('<img src="x"');
  });

  it('renders a transcript block with timestamps, video link, and actions', async () => {
    render(ChatPanel, {
      props: {
        blocks: [
          ...blocks,
          {
            type: 'transcript',
            title: 'Transformers in practice',
            meta: 'Example Channel · 12:05',
            lines: [
              {
                timestamp: '12:05',
                text: 'Attention lets a model weigh which words matter.',
              },
              {
                timestamp: '12:30',
                text: 'Each token builds a representation from the others.',
              },
              {
                timestamp: '12:55',
                text: 'Self-attention does this inside a single sentence.',
              },
            ],
            youtubeId: 'abcDEF12345',
            actions: ['Copy transcript', 'Open video'],
          },
        ],
      },
    });

    expect(screen.getByRole('heading', { name: 'Transformers in practice' })).toBeTruthy();
    expect(screen.getByText('Transcript')).toBeTruthy();
    expect(screen.getByText('12:05')).toBeTruthy();
    expect(screen.getByText('Attention lets a model weigh which words matter.')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Open Transformers in practice on YouTube' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy transcript' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Copy transcript' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Copy transcript is not wired yet.',
    );
  });

  it('omits the YouTube link when a transcript has no video id', () => {
    render(ChatPanel, {
      props: {
        blocks: [
          ...blocks,
          {
            type: 'transcript',
            title: 'Notes transcript',
            lines: [{ timestamp: '00:10', text: 'A source without a video link.' }],
          },
        ],
      },
    });

    expect(screen.getByRole('heading', { name: 'Notes transcript' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open Notes transcript on YouTube' })).toBeNull();
  });

  it('renders a result block as the compact study card with its three actions', () => {
    const onOpenStudyDraft = vi.fn();
    const onSaveStudy = vi.fn();
    const onDismissStudy = vi.fn();
    const sources = [{ title: 'Src', kind: 'video' as const, youtubeId: 'abc12345678' }];
    const block: ChatBlock = {
      type: 'result',
      title: '2 gaps found',
      items: ['Training cost', 'Positional encoding'],
      content: 'Training cost\nPositional encoding',
      sources,
      mode: 'gaps',
      depth: 'standard',
    };
    render(ChatPanel, {
      props: { blocks: [block], onOpenStudyDraft, onSaveStudy, onDismissStudy },
    });

    expect(screen.getByRole('heading', { name: '2 gaps found' })).toBeTruthy();
    expect(screen.getByText('Find gaps · standard depth · 1 source')).toBeTruthy();
    // The verbose items list and Copy action are gone from the card.
    expect(screen.queryByText('Training cost')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open preview' }));
    expect(onOpenStudyDraft).toHaveBeenCalledWith(block);

    fireEvent.click(screen.getByRole('button', { name: 'Save to study' }));
    expect(onSaveStudy).toHaveBeenCalledWith(
      {
        title: '2 gaps found',
        content: 'Training cost\nPositional encoding',
        sources,
      },
      block,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismissStudy).toHaveBeenCalledWith(block);
  });

  it('keeps the card actions as prototype notices without handlers', async () => {
    render(ChatPanel, {
      props: {
        blocks: [
          {
            type: 'result',
            title: '2 gaps found',
            items: ['Training cost'],
          },
        ],
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Open preview' }));
    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Open preview is not wired yet.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save to study' }));
    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Save to study is not wired yet.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Dismiss is not wired yet.',
    );
  });

  it('omits meta parts the result block does not carry', () => {
    const { unmount } = render(ChatPanel, {
      props: {
        blocks: [{ type: 'result', title: 'Bare result', items: ['Line'] }],
      },
    });
    expect(screen.queryByText(/depth/)).toBeNull();
    expect(screen.queryByText(/source/)).toBeNull();
    unmount();

    render(ChatPanel, {
      props: {
        blocks: [
          {
            type: 'result',
            title: 'Analyze result',
            items: ['Line'],
            mode: 'analyze',
            depth: 'deep',
            sources: [
              { title: 'A', kind: 'video', youtubeId: 'abc12345678' },
              { title: 'B', kind: 'video', youtubeId: 'def67890123' },
            ],
          },
        ],
      },
    });
    expect(screen.getByText('Analyze · deep depth · 2 sources')).toBeTruthy();
  });

  it('shows the green Saved state with an Open link to the saved study', () => {
    const onOpenSavedStudy = vi.fn();
    render(ChatPanel, {
      props: {
        blocks: [
          {
            type: 'result',
            title: '2 gaps found',
            items: ['Training cost'],
            studyState: 'saved',
            studyId: 'study-7',
          },
        ],
        onOpenSavedStudy,
      },
    });

    const saved = screen.getByRole('button', { name: 'Saved' });
    expect((saved as HTMLButtonElement).disabled).toBe(true);
    expect(saved.className).toContain('study-state-saved');
    expect(screen.queryByRole('button', { name: 'Open preview' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save to study' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpenSavedStudy).toHaveBeenCalledWith('study-7');
  });

  it('shows the red Dismissed state with no further actions', () => {
    render(ChatPanel, {
      props: {
        blocks: [
          {
            type: 'result',
            title: '2 gaps found',
            items: ['Training cost'],
            studyState: 'dismissed',
          },
        ],
      },
    });

    const dismissed = screen.getByRole('button', { name: 'Dismissed' });
    expect((dismissed as HTMLButtonElement).disabled).toBe(true);
    expect(dismissed.className).toContain('study-state-dismissed');
    expect(screen.queryByRole('button', { name: 'Open preview' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
  });

  it('passes entryId sources through to onSaveStudy', () => {
    const onSaveStudy = vi.fn();
    const block: ChatBlock = {
      type: 'result',
      title: 'Analysis: transformers',
      items: ['First line'],
      content: 'Generated analysis content',
      sources: [{ title: 'Source video', kind: 'video', entryId: 'entry-1' }],
    };
    render(ChatPanel, {
      props: {
        blocks: [block],
        onSaveStudy,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save to study' }));

    expect(onSaveStudy).toHaveBeenCalledWith(
      {
        title: 'Analysis: transformers',
        content: 'Generated analysis content',
        sources: [{ title: 'Source video', kind: 'video', entryId: 'entry-1' }],
      },
      block,
    );
  });

  it('passes the result block tags and category through to onSaveStudy', () => {
    const onSaveStudy = vi.fn();
    const block: ChatBlock = {
      type: 'result',
      title: 'Analysis: transformers',
      items: ['First line'],
      content: 'Generated analysis content',
      tags: ['ai', 'attention'],
      category: 'Machine learning',
      sources: [{ title: 'Source video', kind: 'video', entryId: 'entry-1' }],
    };
    render(ChatPanel, {
      props: {
        blocks: [block],
        onSaveStudy,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save to study' }));

    expect(onSaveStudy).toHaveBeenCalledWith(
      {
        title: 'Analysis: transformers',
        content: 'Generated analysis content',
        sources: [{ title: 'Source video', kind: 'video', entryId: 'entry-1' }],
        tags: ['ai', 'attention'],
        category: 'Machine learning',
      },
      block,
    );
  });

  it('saves a wired result even with zero sources (manual studies exist)', () => {
    const onSaveStudy = vi.fn();
    const block: ChatBlock = {
      type: 'result',
      title: '2 gaps found',
      items: ['Training cost'],
      content: 'Training cost',
    };
    render(ChatPanel, {
      props: {
        blocks: [block],
        onSaveStudy,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save to study' }));

    expect(onSaveStudy).toHaveBeenCalledWith(
      {
        title: '2 gaps found',
        content: 'Training cost',
        sources: [],
      },
      block,
    );
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('wires the answer block Save as study action with the answer text and sources', async () => {
    const onSaveStudy = vi.fn();
    const sources = [{ title: 'Src', kind: 'video' as const, youtubeId: 'abc12345678' }];
    const block: ChatBlock = {
      type: 'answer',
      text: 'An answer.',
      sources,
      actions: ['Save as study'],
    };
    render(ChatPanel, {
      props: {
        blocks: [block],
        onSaveStudy,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save as study' }));

    expect(onSaveStudy).toHaveBeenCalledWith(
      {
        title: 'Study from Src',
        content: 'An answer.',
        sources,
      },
      block,
    );
  });

  it('renders duplicate source titles and action labels without keyed-each crashes', () => {
    // Regression: string-keyed each blocks threw each_key_duplicate on repeated
    // values (live crash when an analyze result rendered duplicate lines).
    // Result cards no longer render item lists or action chips, so the
    // duplicates that still render live in answer sources and transcripts.
    render(ChatPanel, {
      props: {
        blocks: [
          {
            type: 'result',
            title: 'Duplicate lines',
            items: ['Same line', 'Same line'],
          },
          {
            type: 'answer',
            text: 'An answer.',
            sources: [
              { title: 'Same source', kind: 'video', youtubeId: 'abc12345678' },
              { title: 'Same source', kind: 'video', youtubeId: 'def67890123' },
            ],
            actions: ['Copy', 'Copy'],
          },
          {
            type: 'transcript',
            title: 'Duplicate actions',
            lines: [{ timestamp: '00:10', text: 'A line.' }],
            actions: ['Copy transcript', 'Copy transcript'],
          },
        ],
      },
    });

    // Every row renders; nothing threw.
    expect(screen.getByRole('heading', { name: 'Duplicate lines' })).toBeTruthy();
    expect(screen.getAllByText('Same source')).toHaveLength(2);
    // 2 answer Copy buttons; the result card contributes none.
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Copy transcript' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Save to study' })).toBeTruthy();
  });

  it('shows source actions as prototype notices', async () => {
    render(ChatPanel, { props: { blocks } });

    fireEvent.click(screen.getByRole('button', { name: 'Open How transformers work in Library' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Open How transformers work in Library is not wired yet.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add How transformers work to context' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Add How transformers work to context is not wired yet.',
    );
  });

  it('dispatches review block actions through onReview when provided', () => {
    const onReview = vi.fn();
    render(ChatPanel, { props: { blocks, onReview } });

    fireEvent.click(screen.getByRole('button', { name: 'Save to library' }));

    expect(onReview).toHaveBeenCalledTimes(1);
    expect(onReview).toHaveBeenCalledWith(expect.objectContaining({ type: 'review' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps the prototype notice for review actions without onReview', async () => {
    render(ChatPanel, { props: { blocks } });

    fireEvent.click(screen.getByRole('button', { name: 'Save to library' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Save to library is not wired yet.',
    );
  });

  it('copies the answer text for the Copy action', async () => {
    const writeText = stubClipboard();
    render(ChatPanel, { props: { blocks } });

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith('They agree that attention matters.'),
    );
    expect((await screen.findByRole('status')).textContent).toContain('Copied to clipboard.');
  });

  it('copies the transcript text for the Copy transcript action', async () => {
    const writeText = stubClipboard();
    render(ChatPanel, {
      props: {
        blocks: [
          {
            type: 'transcript',
            title: 'Transformers in practice',
            lines: [
              { timestamp: '12:05', text: 'Attention lets a model weigh which words matter.' },
              { timestamp: '12:30', text: 'Each token builds a representation from the others.' },
            ],
            actions: ['Copy transcript'],
          },
        ],
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Copy transcript' }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        '12:05 Attention lets a model weigh which words matter.\n' +
          '12:30 Each token builds a representation from the others.',
      ),
    );
  });

  it('falls back to the prototype notice when the clipboard API is missing', async () => {
    render(ChatPanel, { props: { blocks } });

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Copy is not wired yet.',
    );
  });

  it('handles Enter and Shift+Enter in the composer', async () => {
    render(ChatPanel, { props: { blocks } });

    const message = screen.getByLabelText('Message');
    fireEvent.input(message, { target: { value: 'Hello' } });
    fireEvent.keyDown(message, { key: 'Enter', shiftKey: true });

    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.keyDown(message, { key: 'Enter' });

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Send is not wired yet.',
    );
  });

  it('sends through onSend on Enter and clears the draft when wired', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(ChatPanel, { props: { blocks: [], onSend } });

    const message = screen.getByLabelText('Message');
    fireEvent.input(message, { target: { value: '  Hello there  ' } });
    fireEvent.keyDown(message, { key: 'Enter' });

    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    expect(onSend).toHaveBeenCalledWith('Hello there', { onChunk: expect.any(Function) });
    await waitFor(() => expect((message as HTMLTextAreaElement).value).toBe(''));
    expect(screen.queryByRole('status')).toBeNull();

    // The chunk handler the panel passes is safe to call (best-effort scroll).
    const handlers = onSend.mock.calls[0]?.[1];
    expect(() => handlers?.onChunk('chunk')).not.toThrow();
  });

  it('sends through the Send button when onSend is wired', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(ChatPanel, { props: { blocks: [], onSend } });

    fireEvent.input(screen.getByLabelText('Message'), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() =>
      expect(onSend).toHaveBeenCalledWith('Hi', { onChunk: expect.any(Function) }),
    );
  });

  it('keeps the prototype notice for the Send button without onSend', async () => {
    render(ChatPanel, { props: { blocks } });

    fireEvent.input(screen.getByLabelText('Message'), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Send is not wired yet.',
    );
  });

  it('shows a pending indicator and disables Send while sending', () => {
    render(ChatPanel, { props: { blocks: [], onSend: vi.fn(), sending: true } });

    expect(screen.getByText('Waiting for the AI…')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('renders the live thread instead of the sample blocks when thread is passed', () => {
    render(ChatPanel, {
      props: {
        blocks,
        thread: [
          { type: 'user', text: 'A real question' },
          { type: 'answer', text: 'A real answer.', actions: ['Copy'] },
        ],
      },
    });

    expect(screen.getByText('A real question')).toBeTruthy();
    expect(screen.getByText('A real answer.')).toBeTruthy();
    expect(screen.queryByText('What do my videos say about attention?')).toBeNull();
    expect(screen.queryByText('Comparing 3 videos')).toBeNull();
  });
});
