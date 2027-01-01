import { describe, expect, it } from 'vitest';
import {
  appendChunk,
  appendUserMessage,
  beginAssistantReply,
  createChatSession,
  failReply,
  finalizeReply,
  selectChatView,
} from './chatSession';
import type { ChatBlock } from './chatModel';

function lastBlock(state: ReturnType<typeof createChatSession>): ChatBlock {
  const block = state.blocks[state.blocks.length - 1];
  if (!block) throw new Error('expected at least one block');
  return block;
}

describe('chatSession', () => {
  it('starts empty and idle', () => {
    const state = createChatSession();

    expect(state).toEqual({ messages: [], blocks: [], pending: false });
    expect(selectChatView(state)).toEqual({ thread: [], sending: false });
  });

  it('appends a user message to messages and blocks', () => {
    const state = appendUserMessage(createChatSession(), '  What do my videos say?  ');

    expect(state.messages).toEqual([{ role: 'user', text: 'What do my videos say?' }]);
    expect(state.blocks).toEqual([{ type: 'user', text: 'What do my videos say?' }]);
  });

  it('ignores blank user messages', () => {
    const state = appendUserMessage(createChatSession(), '   ');

    expect(state.messages).toEqual([]);
    expect(state.blocks).toEqual([]);
  });

  it('begins an assistant reply with an empty answer block and pending', () => {
    const state = beginAssistantReply(appendUserMessage(createChatSession(), 'Hello'));

    expect(state.pending).toBe(true);
    expect(lastBlock(state)).toEqual({ type: 'answer', text: '' });
    expect(selectChatView(state).sending).toBe(true);
  });

  it('does not begin a second reply while one is pending', () => {
    const pending = beginAssistantReply(createChatSession());
    const again = beginAssistantReply(pending);

    expect(again).toBe(pending);
  });

  it('streams chunks into the pending answer block', () => {
    let state = beginAssistantReply(appendUserMessage(createChatSession(), 'Hello'));
    state = appendChunk(state, 'Hello ');
    state = appendChunk(state, 'world');

    expect(lastBlock(state)).toEqual({ type: 'answer', text: 'Hello world' });
    // Once text streams, the answer block itself is the progress indicator.
    expect(selectChatView(state).sending).toBe(false);
  });

  it('ignores chunks when no reply is pending', () => {
    const state = appendChunk(createChatSession(), 'orphan');

    expect(state.blocks).toEqual([]);
  });

  it('finalizes with streamed text, cards mapped to sources, and a Copy action', () => {
    let state = beginAssistantReply(appendUserMessage(createChatSession(), 'Hello'));
    state = appendChunk(state, 'Streamed answer');
    state = finalizeReply(state, {
      message: 'Ignored fallback',
      cards: [
        { title: 'Src', youtubeId: 'abc12345678', timestamp: '11:40' },
        { title: 'Page source', kind: 'page' },
        { title: '' },
        'not-a-card',
      ],
    });

    expect(state.pending).toBe(false);
    expect(lastBlock(state)).toEqual({
      type: 'answer',
      text: 'Streamed answer',
      sources: [
        { title: 'Src', youtubeId: 'abc12345678', timestamp: '11:40', kind: 'video' },
        { title: 'Page source', kind: 'page' },
      ],
      actions: ['Copy'],
    });
    expect(state.messages).toEqual([
      { role: 'user', text: 'Hello' },
      { role: 'assistant', text: 'Streamed answer' },
    ]);
  });

  it('falls back to result.message when no chunks streamed', () => {
    let state = beginAssistantReply(appendUserMessage(createChatSession(), 'Hello'));
    state = finalizeReply(state, { message: 'Fallback answer' });

    expect(lastBlock(state)).toEqual({
      type: 'answer',
      text: 'Fallback answer',
      actions: ['Copy'],
    });
    expect(state.messages[1]).toEqual({ role: 'assistant', text: 'Fallback answer' });
  });

  it('accepts pre-normalized sources from the api layer', () => {
    let state = beginAssistantReply(createChatSession());
    state = finalizeReply(state, {
      message: null,
      sources: [{ title: 'Already normalized', kind: 'page' }],
    });

    expect(lastBlock(state)).toEqual({
      type: 'answer',
      text: '',
      sources: [{ title: 'Already normalized', kind: 'page' }],
      actions: ['Copy'],
    });
  });

  it('fails with a state block that replaces the empty placeholder answer', () => {
    let state = beginAssistantReply(appendUserMessage(createChatSession(), 'Hello'));
    state = failReply(state, 'The bridge is not connected yet.');

    expect(state.pending).toBe(false);
    expect(state.blocks).toEqual([
      { type: 'user', text: 'Hello' },
      {
        type: 'state',
        title: 'AI is not reachable',
        text: 'The bridge is not connected yet.',
        actions: ['Try again'],
      },
    ]);
    expect(selectChatView(state).sending).toBe(false);
  });

  it('appends the state block when no placeholder answer is pending', () => {
    const state = failReply(appendUserMessage(createChatSession(), 'Hello'), 'Offline.');

    expect(state.blocks[state.blocks.length - 1]).toEqual({
      type: 'state',
      title: 'AI is not reachable',
      text: 'Offline.',
      actions: ['Try again'],
    });
  });
});
