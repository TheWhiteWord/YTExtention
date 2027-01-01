import { describe, expect, it } from 'vitest';
import {
  appendChunk,
  appendUserMessage,
  beginAgentRun,
  beginAssistantReply,
  createChatSession,
  failAgentRun,
  failReply,
  finalizeAgentRun,
  finalizeReply,
  markResultDismissed,
  markResultStudySaved,
  markResultStudyState,
  parseSlashCommand,
  selectChatView,
  setDraftKey,
  updateAgentProgress,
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

  describe('agent runs', () => {
    it('begins a run with a progress block titled by command and depth', () => {
      const state = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'standard' });

      expect(state.pending).toBe(true);
      expect(lastBlock(state)).toEqual({
        type: 'progress',
        title: 'Analyze — standard depth',
        steps: [],
        command: 'analyze',
      });
      // The progress block is its own indicator; no separate pending card.
      expect(selectChatView(state).sending).toBe(false);
    });

    it('does not begin a second run while one is pending', () => {
      const pending = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'quick' });
      const again = beginAgentRun(pending, { command: 'compare', depth: 'deep' });

      expect(again).toBe(pending);
    });

    it('marks steps done and active as progress labels arrive', () => {
      let state = beginAgentRun(createChatSession(), { command: 'compare', depth: 'deep' });
      state = updateAgentProgress(state, { label: 'Broad Retrieval', progress: 0 });
      state = updateAgentProgress(state, { label: 'Broad Retrieval', progress: 0.5 });
      state = updateAgentProgress(state, { label: 'Synthesis' });

      expect(lastBlock(state)).toEqual({
        type: 'progress',
        title: 'Compare — deep depth',
        steps: [
          { label: 'Broad Retrieval', status: 'done' },
          { label: 'Synthesis', status: 'active' },
        ],
        command: 'compare',
      });
    });

    it('ignores progress events when no run is pending', () => {
      const state = updateAgentProgress(createChatSession(), { label: 'Orphan' });

      expect(state.blocks).toEqual([]);
    });

    it('finalizes by replacing the progress block with a result block', () => {
      let state = beginAgentRun(createChatSession(), { command: 'gaps', depth: 'standard' });
      state = updateAgentProgress(state, { label: 'Domain Discovery' });
      state = finalizeAgentRun(state, {
        title: 'Knowledge Gap Analysis: transformers',
        items: ['Positional encoding', 'Training cost'],
      });

      expect(state.pending).toBe(false);
      expect(lastBlock(state)).toEqual({
        type: 'result',
        title: 'Knowledge Gap Analysis: transformers',
        items: ['Positional encoding', 'Training cost'],
      });
    });

    it('falls back to the command label when the result has no title', () => {
      let state = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'quick' });
      state = finalizeAgentRun(state, { items: ['Only items'] });

      expect(lastBlock(state)).toEqual({
        type: 'result',
        title: 'Analyze',
        items: ['Only items'],
      });
    });

    it('appends the result block when no progress block is pending', () => {
      const state = finalizeAgentRun(createChatSession(), { title: 'Late result' });

      expect(lastBlock(state)).toEqual({
        type: 'result',
        title: 'Late result',
        items: [],
      });
    });

    it('fails by replacing the progress block with a state block', () => {
      let state = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'standard' });
      state = updateAgentProgress(state, { label: 'Broad Retrieval' });
      state = failAgentRun(state, 'The bridge is not connected yet.');

      expect(state.pending).toBe(false);
      expect(state.blocks).toEqual([
        {
          type: 'state',
          title: 'AI is not reachable',
          text: 'The bridge is not connected yet.',
          actions: ['Try again'],
        },
      ]);
      expect(selectChatView(state).sending).toBe(false);
    });

    it('appends the state block when no progress block is pending', () => {
      const state = failAgentRun(appendUserMessage(createChatSession(), 'Hello'), 'Offline.');

      expect(state.blocks[state.blocks.length - 1]).toEqual({
        type: 'state',
        title: 'AI is not reachable',
        text: 'Offline.',
        actions: ['Try again'],
      });
    });

    it('titles hidden slash-command runs with the raw command name', () => {
      const state = beginAgentRun(createChatSession(), { command: 'deep-dive', depth: 'standard' });

      expect(lastBlock(state)).toEqual({
        type: 'progress',
        title: '/deep-dive — standard depth',
        steps: [],
        command: 'deep-dive',
      });
    });

    it('carries result sources into the result block for Save as study', () => {
      let state = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'standard' });
      state = finalizeAgentRun(state, {
        title: 'Analysis',
        items: ['Line'],
        sources: [{ title: 'Src', kind: 'video', youtubeId: 'abc12345678' }],
      });

      expect(lastBlock(state)).toEqual({
        type: 'result',
        title: 'Analysis',
        items: ['Line'],
        sources: [{ title: 'Src', kind: 'video', youtubeId: 'abc12345678' }],
      });
    });

    it('carries the generated content onto the result block for Save as study', () => {
      let state = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'standard' });
      state = finalizeAgentRun(state, {
        title: 'Analysis',
        items: ['Line'],
        content: 'Generated analysis content',
        sources: [{ title: 'Src', kind: 'video', youtubeId: 'abc12345678' }],
      });

      expect(lastBlock(state)).toEqual({
        type: 'result',
        title: 'Analysis',
        items: ['Line'],
        content: 'Generated analysis content',
        sources: [{ title: 'Src', kind: 'video', youtubeId: 'abc12345678' }],
      });
    });

    it('omits content when the run produced no text', () => {
      const state = finalizeAgentRun(createChatSession(), { title: 'Sparse', content: null });

      expect(lastBlock(state)).toEqual({
        type: 'result',
        title: 'Sparse',
        items: [],
      });
    });

    it('threads mode, depth, and command onto the result block for the study card', () => {
      let state = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'standard' });
      state = finalizeAgentRun(state, {
        title: 'Analysis',
        items: ['Line'],
        mode: 'analyze',
        depth: 'standard',
        command: '/analyze entry-1 "How transformers work" --depth=standard',
      });

      expect(lastBlock(state)).toEqual({
        type: 'result',
        title: 'Analysis',
        items: ['Line'],
        mode: 'analyze',
        depth: 'standard',
        command: '/analyze entry-1 "How transformers work" --depth=standard',
      });
    });

    it('threads tags and category onto the result block, omitting them when empty', () => {
      let state = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'standard' });
      state = finalizeAgentRun(state, {
        title: 'Analysis',
        items: ['Line'],
        tags: ['ai', 'attention'],
        category: 'Machine learning',
      });

      expect(lastBlock(state)).toEqual({
        type: 'result',
        title: 'Analysis',
        items: ['Line'],
        tags: ['ai', 'attention'],
        category: 'Machine learning',
      });

      // Empty tags / null category stay off the block.
      const sparse = finalizeAgentRun(createChatSession(), {
        title: 'Sparse',
        tags: [],
        category: null,
      });
      expect(lastBlock(sparse)).toEqual({ type: 'result', title: 'Sparse', items: [] });
    });
  });

  describe('study card actions', () => {
    function resultState() {
      let state = beginAgentRun(createChatSession(), { command: 'analyze', depth: 'standard' });
      state = finalizeAgentRun(state, { title: 'Analysis', items: ['Line'] });
      return state;
    }

    it('setDraftKey attaches the key and opens the card state immutably', () => {
      const state = resultState();
      const next = setDraftKey(state, 0, 'draft-1');

      expect(next).not.toBe(state);
      expect(state.blocks[0]).toEqual({ type: 'result', title: 'Analysis', items: ['Line'] });
      expect(next.blocks[0]).toEqual({
        type: 'result',
        title: 'Analysis',
        items: ['Line'],
        draftKey: 'draft-1',
        studyState: 'open',
      });
    });

    it('setDraftKey keeps an existing card state and ignores non-result indexes', () => {
      const saved = markResultStudySaved(resultState(), 0, 'study-1');
      const keyed = setDraftKey(saved, 0, 'draft-1');
      expect(keyed.blocks[0]).toMatchObject({ draftKey: 'draft-1', studyState: 'saved' });

      const withUser = appendUserMessage(resultState(), 'Hello');
      // Index 1 is the user block, not a result: a no-op.
      expect(setDraftKey(withUser, 1, 'draft-1')).toBe(withUser);
      expect(setDraftKey(withUser, 99, 'draft-1')).toBe(withUser);
    });

    it('markResultStudySaved marks the card saved with its study id', () => {
      const state = resultState();
      const next = markResultStudySaved(state, 0, 'study-7');

      expect(next.blocks[0]).toEqual({
        type: 'result',
        title: 'Analysis',
        items: ['Line'],
        studyState: 'saved',
        studyId: 'study-7',
      });
      expect(state.blocks[0]).toEqual({ type: 'result', title: 'Analysis', items: ['Line'] });
      expect(markResultStudySaved(state, 5, 'study-7')).toBe(state);
    });

    it('markResultDismissed marks the card dismissed', () => {
      const state = resultState();
      const next = markResultDismissed(state, 0);

      expect(next.blocks[0]).toMatchObject({ studyState: 'dismissed' });
      expect(markResultDismissed(state, 5)).toBe(state);
    });

    it('markResultStudyState finds the block by draft key and mirrors the draft', () => {
      let state = setDraftKey(resultState(), 0, 'draft-1');
      state = markResultStudyState(state, 'draft-1', {
        studyState: 'saved',
        studyId: 'study-9',
        title: 'Regenerated title',
        content: 'Regenerated content',
      });

      expect(state.blocks[0]).toEqual({
        type: 'result',
        title: 'Regenerated title',
        items: ['Line'],
        draftKey: 'draft-1',
        studyState: 'saved',
        studyId: 'study-9',
        content: 'Regenerated content',
      });
    });

    it('markResultStudyState clears the study id when the draft reopens', () => {
      let state = setDraftKey(resultState(), 0, 'draft-1');
      state = markResultStudySaved(state, 0, 'study-9');
      state = markResultStudyState(state, 'draft-1', { studyState: 'open', studyId: undefined });

      expect(state.blocks[0]).toMatchObject({ studyState: 'open' });
      expect((state.blocks[0] as { studyId?: string }).studyId).toBeUndefined();
    });

    it('markResultStudyState is a no-op when no block owns the draft key', () => {
      const state = setDraftKey(resultState(), 0, 'draft-1');

      expect(markResultStudyState(state, 'draft-unknown', { studyState: 'dismissed' })).toBe(state);
    });
  });

  describe('parseSlashCommand', () => {
    it('reads the command name from a slash message', () => {
      expect(parseSlashCommand('/analyze entry-1 "Topic" --depth=deep')).toBe('analyze');
      expect(parseSlashCommand('  /gaps "Domain"')).toBe('gaps');
    });

    it('returns null for plain messages and a bare slash', () => {
      expect(parseSlashCommand('What is attention?')).toBeNull();
      expect(parseSlashCommand('/')).toBeNull();
      expect(parseSlashCommand('')).toBeNull();
    });
  });
});
