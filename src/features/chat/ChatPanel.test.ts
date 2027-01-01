import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChatPanel from './ChatPanel.svelte';
import { chatBlocksFor, chatContexts, type ChatBlock } from './chatModel';
import type { SavableVideo } from './savableVideo';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'clipboard');
});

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
    actions: ['Save as study'],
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

const savedVideo: SavableVideo = {
  youtubeId: 'X5pKRuzYG_Y',
  title: "THIS ISN'T NORMAL: Sam Altman reportedly builds $30M doomsday bunker",
  channelName: 'Fox News Clips',
  thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
  publishedAt: '2026-12-23T00:00:00Z',
  durationSeconds: 207,
  transcript: [],
  chapters: [],
  saved: true,
};

function stubClipboard(): ReturnType<typeof vi.fn> {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
  return writeText;
}

describe('ChatPanel', () => {
  it('renders the chat frame and catalogue blocks', () => {
    render(ChatPanel, {
      props: {
        blocks,
        context: chatContexts[0]!,
      },
    });

    expect(screen.getByRole('heading', { name: 'How transformers work' })).toBeTruthy();
    const thread = screen.getByRole('log', { name: 'Conversation' });
    expect(thread.className).toContain('thread');
    expect(screen.getAllByText('How transformers work').length).toBe(2);
    expect(screen.getByText('11:40')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Open How transformers work in Library' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Add How transformers work to context' }),
    ).toBeTruthy();
    const openSource = screen.getByRole('button', {
      name: 'Open How transformers work in Library',
    });
    expect(openSource.querySelector('svg')).toBeNull();
    const addSource = screen.getByRole('button', {
      name: 'Add How transformers work to context',
    });
    expect(addSource.querySelector('svg')).toBeTruthy();
    expect(addSource.textContent?.trim()).toBe('');
    expect(addSource.className).toContain('source-add');
    expect(
      screen.getByRole('link', { name: 'Open How transformers work on YouTube' }),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open Attention explained on YouTube' })).toBeNull();
    expect(screen.getByText('2 gaps found')).toBeTruthy();
    expect(screen.getByText('Guidance for AI (optional)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Analyze' })).toBeTruthy();
    expect(screen.getByLabelText('Message')).toBeTruthy();
  });

  it('opens the library from the header icon', async () => {
    const tabsCreate = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
      tabs: { create: tabsCreate },
    });

    render(ChatPanel, { props: { blocks, context: chatContexts[0]! } });
    fireEvent.click(screen.getByRole('button', { name: 'Library' }));

    await waitFor(() =>
      expect(tabsCreate).toHaveBeenCalledWith({
        url: 'chrome-extension://test/dist/library.html',
      }),
    );
  });

  it('renders every context variant', () => {
    for (const context of chatContexts) {
      render(ChatPanel, {
        props: {
          blocks: chatBlocksFor(context),
          context,
        },
      });

      expect(screen.getByRole('heading', { name: context.title })).toBeTruthy();
      if (context.meta) {
        expect(screen.getByText(context.meta)).toBeTruthy();
      }
      expect(document.querySelector('.context-header')?.getAttribute('data-variant')).toBe(
        context.id,
      );

      cleanup();
    }
  });

  it('integrates the savable quick preview into the context box', () => {
    render(ChatPanel, {
      props: {
        blocks: chatBlocksFor(chatContexts[0]!),
        context: chatContexts[0]!,
      },
    });

    expect(screen.getByRole('heading', { name: 'How transformers work' })).toBeTruthy();
    expect(screen.getByText('Example Channel · Not saved yet')).toBeTruthy();
    expect(screen.getByText('Context')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Library' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save video' })).toBeTruthy();
    expect(screen.queryByText('Quick preview')).toBeNull();
    expect(screen.queryByText(/Savable YouTube video/)).toBeNull();
  });

  it('uses the live savable video metadata and saves it', () => {
    const video: SavableVideo = {
      youtubeId: 'X5pKRuzYG_Y',
      title: "THIS ISN'T NORMAL: Sam Altman reportedly builds $30M doomsday bunker",
      channelName: 'Fox News Clips',
      thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
      publishedAt: '2026-12-23T00:00:00Z',
      durationSeconds: 207,
      transcript: [{ start: 0, end: 5, text: 'Hello.' }],
      chapters: [],
    };
    const onSaveVideo = vi.fn();

    render(ChatPanel, {
      props: {
        blocks,
        video,
        onSaveVideo,
      },
    });

    expect(
      screen.getByRole('heading', {
        name: "THIS ISN'T NORMAL: Sam Altman reportedly builds $30M doomsday bunker",
      }),
    ).toBeTruthy();
    expect(screen.getByText('Fox News Clips · 3:27 · Not saved yet')).toBeTruthy();
    const thumbnail = document.querySelector('.context-thumb-image img');
    expect(thumbnail?.getAttribute('src')).toBe('https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg');

    fireEvent.click(screen.getByRole('button', { name: 'Save video' }));
    expect(onSaveVideo).toHaveBeenCalledWith(video);
  });

  it('uses saved state for a live video that already exists', () => {
    const onUpdateVideo = vi.fn();

    render(ChatPanel, { props: { blocks, video: savedVideo, onUpdateVideo } });

    expect(screen.getByText('Fox News Clips · 3:27 · Already in your library')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open saved entry' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Update video' }));
    expect(onUpdateVideo).toHaveBeenCalledWith(savedVideo);
  });

  it('keeps the prototype notice for Update video without a handler', async () => {
    render(ChatPanel, { props: { blocks, video: savedVideo } });

    fireEvent.click(screen.getByRole('button', { name: 'Update video' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Update video is not wired yet.',
    );
  });

  it('shows a pending state on Update video while the entry loads', () => {
    render(ChatPanel, {
      props: {
        blocks,
        video: savedVideo,
        onUpdateVideo: vi.fn(),
        updateVideoPending: true,
      },
    });

    const pending = screen.getByRole('button', { name: 'Loading…' }) as HTMLButtonElement;
    expect(pending.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Update video' })).toBeNull();
  });

  it('shows the already-saved case in the context box', async () => {
    render(ChatPanel, {
      props: {
        blocks: chatBlocksFor(chatContexts[1]!),
        context: chatContexts[1]!,
      },
    });

    expect(screen.getByRole('heading', { name: 'How transformers work' })).toBeTruthy();
    expect(screen.getByText('Example Channel · Already in your library')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open saved entry' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Update video' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    expect(screen.queryByText('Quick preview')).toBeNull();

    // Catalogue context has no live video, so Update video stays a prototype notice.
    fireEvent.click(screen.getByRole('button', { name: 'Update video' }));
    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Update video is not wired yet.',
    );
  });

  it('integrates the external empty state into the context box', () => {
    render(ChatPanel, {
      props: {
        blocks: chatBlocksFor(chatContexts[3]!),
        context: chatContexts[3]!,
      },
    });

    expect(screen.getByRole('heading', { name: 'Nothing to see here' })).toBeTruthy();
    expect(screen.getByText('Open a YouTube video to save it.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open YouTube' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Browse library' })).toBeNull();
    expect(screen.queryByText('example.com/docs/notes')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Actions' })).toBeNull();
    expect(screen.queryByText('Attention explained')).toBeNull();
  });

  it('keeps the plugin page detail out of the context box', () => {
    render(ChatPanel, {
      props: {
        blocks: chatBlocksFor(chatContexts[2]!),
        context: chatContexts[2]!,
      },
    });

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(screen.queryByText(/Plugin page/)).toBeNull();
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
        context: chatContexts[0]!,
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
        context: chatContexts[0]!,
      },
    });

    expect(screen.getByRole('heading', { name: 'Notes transcript' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open Notes transcript on YouTube' })).toBeNull();
  });

  it('shows a prototype notice for actions', async () => {
    render(ChatPanel, { props: { blocks } });

    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Analyze is not wired yet.',
    );
  });

  it('wires Analyze, Compare and Find gaps through onAgentCommand with the current depth', async () => {
    const onAgentCommand = vi.fn();
    render(ChatPanel, { props: { blocks, depth: 'deep', onAgentCommand } });

    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    fireEvent.click(screen.getByRole('button', { name: 'Find gaps' }));

    expect(onAgentCommand).toHaveBeenNthCalledWith(1, 'analyze', 'deep');
    expect(onAgentCommand).toHaveBeenNthCalledWith(2, 'compare', 'deep');
    expect(onAgentCommand).toHaveBeenNthCalledWith(3, 'gaps', 'deep');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('cycles the depth locally and labels the button when no onDepthChange is provided', async () => {
    const onAgentCommand = vi.fn();
    render(ChatPanel, { props: { blocks, onAgentCommand } });

    fireEvent.click(screen.getByRole('button', { name: 'Depth: standard' }));
    expect(await screen.findByRole('button', { name: 'Depth: deep' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Depth: deep' }));
    expect(await screen.findByRole('button', { name: 'Depth: quick' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Depth: quick' }));
    expect(await screen.findByRole('button', { name: 'Depth: standard' })).toBeTruthy();

    // Commands go out with the cycled depth.
    fireEvent.click(screen.getByRole('button', { name: 'Depth: standard' }));
    await screen.findByRole('button', { name: 'Depth: deep' });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));
    expect(onAgentCommand).toHaveBeenCalledWith('analyze', 'deep');
  });

  it('notifies onDepthChange and follows the depth prop when the parent owns it', () => {
    const onDepthChange = vi.fn();
    const { unmount } = render(ChatPanel, {
      props: { blocks, onAgentCommand: vi.fn(), onDepthChange },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Depth: standard' }));
    expect(onDepthChange).toHaveBeenCalledWith('deep');
    unmount();

    render(ChatPanel, {
      props: { blocks, depth: 'deep', onAgentCommand: vi.fn(), onDepthChange },
    });
    expect(screen.getByRole('button', { name: 'Depth: deep' })).toBeTruthy();
  });

  it('keeps the Depth and History prototype notices when onAgentCommand is absent', async () => {
    render(ChatPanel, { props: { blocks } });

    fireEvent.click(screen.getByRole('button', { name: 'Depth: standard' }));
    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Depth is not wired yet.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: History is not wired yet.',
    );
  });

  it('keeps the History prototype notice even when onAgentCommand is wired', async () => {
    const onAgentCommand = vi.fn();
    render(ChatPanel, { props: { blocks, onAgentCommand } });

    fireEvent.click(screen.getByRole('button', { name: 'History' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: History is not wired yet.',
    );
    expect(onAgentCommand).not.toHaveBeenCalled();
  });

  it('copies result items for the Copy action and keeps Save as study a prototype notice', async () => {
    const writeText = stubClipboard();
    render(ChatPanel, {
      props: {
        blocks: [
          {
            type: 'result',
            title: '2 gaps found',
            items: ['Training cost', 'Positional encoding'],
            actions: ['Copy', 'Save as study'],
          },
        ],
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    // Wait for the async copy to settle before the next click, or its
    // 'Copied to clipboard.' notice would overwrite the prototype notice.
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('Copied to clipboard.'),
    );
    expect(writeText).toHaveBeenCalledWith('Training cost\nPositional encoding');

    fireEvent.click(screen.getByRole('button', { name: 'Save as study' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Prototype: Save as study is not wired yet.',
      ),
    );
  });

  it('shows source actions as prototype notices', async () => {
    render(ChatPanel, { props: { blocks, context: chatContexts[0]! } });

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

  it('renders no context chips when none are passed', () => {
    render(ChatPanel, { props: { blocks, context: chatContexts[0]! } });

    expect(screen.queryByRole('button', { name: 'Attention explained' })).toBeNull();
  });

  it('renders the context chips that are passed in', () => {
    render(ChatPanel, {
      props: {
        blocks,
        context: chatContexts[0]!,
        contextChips: [{ id: 'attention', label: 'Attention explained' }],
      },
    });

    expect(screen.getByRole('button', { name: 'Attention explained' })).toBeTruthy();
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
        context: chatContexts[0]!,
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
