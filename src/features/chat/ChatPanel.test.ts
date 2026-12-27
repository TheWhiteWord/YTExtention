import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import ChatPanel from './ChatPanel.svelte';
import { chatBlocksFor, chatContexts, type ChatBlock } from './chatModel';

afterEach(() => {
  cleanup();
});

const blocks: ChatBlock[] = [
  { type: 'user', text: 'What do my videos say about attention?' },
  {
    type: 'answer',
    text: 'They agree that attention matters.',
    sources: [{ title: 'How transformers work · 11:40' }],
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
    expect(screen.getByText('How transformers work · 11:40')).toBeTruthy();
    expect(screen.getByText('2 gaps found')).toBeTruthy();
    expect(screen.getByText('Guidance for AI (optional)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Analyze' })).toBeTruthy();
    expect(screen.getByLabelText('Message')).toBeTruthy();
  });

  it('renders every context variant', () => {
    for (const context of chatContexts) {
      render(ChatPanel, { props: { blocks, context } });

      expect(screen.getByRole('heading', { name: context.title })).toBeTruthy();
      expect(screen.getByText(context.meta)).toBeTruthy();
      expect(document.querySelector('.context-header')?.getAttribute('data-variant')).toBe(
        context.id,
      );

      cleanup();
    }
  });

  it('renders the quick preview and the nothing-to-see state', () => {
    const savable = chatBlocksFor(chatContexts[0]!);
    render(ChatPanel, {
      props: {
        blocks: savable,
        context: chatContexts[0]!,
      },
    });

    expect(screen.getByText('Quick preview')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save video' })).toBeTruthy();

    cleanup();

    const external = chatBlocksFor(chatContexts[2]!);
    render(ChatPanel, {
      props: {
        blocks: external,
        context: chatContexts[2]!,
      },
    });

    expect(screen.getByText('Nothing to see here')).toBeTruthy();
    expect(screen.getByText('Open a YouTube video to save it.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open YouTube' })).toBeTruthy();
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

  it('shows a prototype notice for actions', async () => {
    render(ChatPanel, { props: { blocks } });

    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Prototype: Analyze is not wired yet.',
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
});
