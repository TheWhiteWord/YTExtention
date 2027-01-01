import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/bridge/bridge', () => ({
  bridge: {
    request: vi.fn(),
    subscribeEvents: vi.fn(),
  },
}));

import { bridge } from '../../../shared/bridge/bridge';
import type { AppEvent } from '../../../shared/bridge/protocol';
import {
  buildAgentCommand,
  buildChatContext,
  saveStudy,
  sendAgentCommand,
  sendChatMessage,
  type ChatContextItem,
} from './chat';

const requestMock = vi.mocked(bridge.request);
const subscribeEventsMock = vi.mocked(bridge.subscribeEvents);

const videoItem: ChatContextItem = { id: 'entry-1', type: 'video', title: 'How transformers work' };
const secondVideoItem: ChatContextItem = {
  id: 'entry-2',
  type: 'video',
  title: 'Attention explained',
};
const studyItem: ChatContextItem = { id: 'study-1', type: 'study', title: 'Attention study' };

const context = buildChatContext({
  items: [videoItem],
  messages: [{ role: 'user', text: 'Earlier question' }],
});

let eventHandler: ((event: AppEvent) => void) | null = null;
const unsubscribeMock = vi.fn();

beforeEach(() => {
  requestMock.mockReset();
  subscribeEventsMock.mockReset();
  unsubscribeMock.mockReset();
  eventHandler = null;
  subscribeEventsMock.mockImplementation((handler) => {
    eventHandler = handler;
    return unsubscribeMock;
  });
});

describe('buildChatContext', () => {
  it('maps the explicit context items and history to the legacy payload shape', () => {
    expect(context).toEqual({
      items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
      messages: [{ role: 'user', content: 'Earlier question' }],
    });
  });

  it('carries study items and defaults to no items when none are passed', () => {
    expect(buildChatContext({ items: [studyItem], messages: [] })).toEqual({
      items: [{ id: 'study-1', type: 'study', title: 'Attention study' }],
      messages: [],
    });

    expect(buildChatContext({ messages: [] })).toEqual({ items: [], messages: [] });
  });

  it('includes the session-local directions only when non-empty', () => {
    expect(
      buildChatContext({ items: [videoItem], messages: [], directions: ['technical'] }),
    ).toEqual({
      items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
      messages: [],
      directions: ['technical'],
    });

    // Empty or blank-only selections keep the legacy payload shape.
    expect(buildChatContext({ messages: [], directions: [] })).toEqual({
      items: [],
      messages: [],
    });
    expect(buildChatContext({ messages: [], directions: ['  '] })).toEqual({
      items: [],
      messages: [],
    });
  });

  it('trims and dedupes the directions list', () => {
    expect(
      buildChatContext({ messages: [], directions: [' technical ', 'technical', 'research'] }),
    ).toEqual({
      items: [],
      messages: [],
      directions: ['technical', 'research'],
    });
  });
});

describe('sendChatMessage', () => {
  it('sends the execute-chat payload and maps data.result', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          type: 'conversation',
          message: 'Hello world',
          cards: [{ title: 'Src', youtubeId: 'abc12345678' }],
        },
      },
    });

    const result = await sendChatMessage('Hello', context);

    expect(requestMock).toHaveBeenCalledWith('execute-chat', {
      message: 'Hello',
      context,
    });
    expect(result).toEqual({
      ok: true,
      result: {
        type: 'conversation',
        message: 'Hello world',
        sources: [{ title: 'Src', youtubeId: 'abc12345678', kind: 'video' }],
      },
    });
  });

  it('forwards chat partial events to onChunk and ignores other events', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { type: 'conversation', message: 'Hello world' } },
    });
    const onChunk = vi.fn();

    const promise = sendChatMessage('Hello', context, { onChunk });
    expect(eventHandler).not.toBeNull();
    eventHandler?.({ type: 'partial', id: 'chat', payload: 'Hello ' });
    eventHandler?.({ type: 'partial', id: 'chat', payload: 'world' });
    eventHandler?.({ type: 'partial', id: 'agent', payload: 'ignore me' });
    eventHandler?.({ type: 'stage', id: 'ai', label: 'Working' });
    await promise;

    expect(onChunk).toHaveBeenCalledTimes(2);
    expect(onChunk).toHaveBeenNthCalledWith(1, 'Hello ');
    expect(onChunk).toHaveBeenNthCalledWith(2, 'world');
  });

  it('unsubscribes from bridge events when the request settles', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { type: 'conversation', message: 'Hi' } },
    });

    await sendChatMessage('Hello', context);

    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });

  it('maps BRIDGE_NOT_CONNECTED to a not-connected failure', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    const result = await sendChatMessage('Hello', context);

    expect(result).toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });

  it('maps a bridge failure to an error failure', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'REQUEST_FAILED', message: 'The background did not respond.' },
    });

    const result = await sendChatMessage('Hello', context);

    expect(result).toEqual({
      ok: false,
      kind: 'error',
      message: 'The background did not respond.',
    });
  });

  it('treats an error-typed chat result as a failed turn', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          type: 'error',
          error: { code: 'OLLAMA_UNAVAILABLE', message: 'Ollama is offline.' },
        },
      },
    });

    const result = await sendChatMessage('Hello', context);

    expect(result).toEqual({ ok: false, kind: 'error', message: 'Ollama is offline.' });
  });

  it('fails honestly when the response carries no result', async () => {
    requestMock.mockResolvedValue({ ok: true, data: {} });

    const result = await sendChatMessage('Hello', context);

    expect(result).toEqual({
      ok: false,
      kind: 'error',
      message: 'The chat response did not include a result.',
    });
  });

  it('carries studyId through for save-study results', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { type: 'save-study', message: 'Saved.', studyId: 'study-1' } },
    });

    const result = await sendChatMessage('Save this as a study', context);

    expect(result).toEqual({
      ok: true,
      result: { type: 'save-study', message: 'Saved.', sources: [], studyId: 'study-1' },
    });
  });
});

describe('buildAgentCommand', () => {
  it('builds the id + quoted-topic form the backend parser reads as videoIds + topic', () => {
    // Verified against services/PipelineOrchestrator.js _parseCommand:
    // '/analyze entry-1 "How transformers work" --depth=standard' parses to
    // { topic: 'How transformers work', videoIds: ['entry-1'] }.
    expect(buildAgentCommand('analyze', [videoItem], 'standard')).toBe(
      '/analyze entry-1 "How transformers work" --depth=standard',
    );
    expect(buildAgentCommand('compare', [videoItem], 'deep')).toBe(
      '/compare entry-1 "How transformers work" --depth=deep',
    );
  });

  it('joins multiple video ids comma-separated before the quoted topic', () => {
    // The parser splits the pre-topic remainder on commas into videoIds.
    expect(buildAgentCommand('compare', [videoItem, secondVideoItem], 'standard')).toBe(
      '/compare entry-1,entry-2 "How transformers work" --depth=standard',
    );
  });

  it('strips quote characters from the title so the parser quote regex cannot break', () => {
    const quoted: ChatContextItem = { ...videoItem, title: `It's a "quoted", title` };

    expect(buildAgentCommand('analyze', [quoted], 'standard')).toBe(
      '/analyze entry-1 "Its a quoted, title" --depth=standard',
    );
  });

  it('sends only the quoted title for gaps, which ignores video ids', () => {
    expect(buildAgentCommand('gaps', [videoItem], 'standard')).toBe(
      '/gaps "How transformers work" --depth=standard',
    );
    // A study-only context still gives gaps a domain topic.
    expect(buildAgentCommand('gaps', [studyItem], 'quick')).toBe(
      '/gaps "Attention study" --depth=quick',
    );
  });
});

describe('sendAgentCommand', () => {
  it('sends the execute-agent-command payload and maps data.result', async () => {
    const raw = {
      type: 'analysis',
      status: 'completed',
      result: {
        title: 'Analysis: How transformers work',
        content: 'First line\nSecond line',
        tags: ['ai', 'attention'],
      },
    };
    requestMock.mockResolvedValue({ ok: true, data: { result: raw } });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(requestMock).toHaveBeenCalledWith('execute-agent-command', {
      command: '/analyze entry-1 "T" --depth=standard',
      context,
    });
    expect(result).toEqual({
      ok: true,
      result: {
        status: 'completed',
        title: 'Analysis: How transformers work',
        // Content lines win over tags per the normalization order.
        items: ['First line', 'Second line'],
        content: 'First line\nSecond line',
        sources: [],
        // The pipeline's own tags/category are extracted for 'Save as study'.
        tags: ['ai', 'attention'],
        category: null,
        raw,
      },
    });
  });

  it('extracts the pipeline tags and category, defaulting to empty when absent', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          status: 'completed',
          result: {
            title: 'Analysis',
            content: 'Generated content',
            tags: ['ai', 'attention'],
            category: 'Machine learning',
          },
        },
      },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toMatchObject({
      ok: true,
      result: { tags: ['ai', 'attention'], category: 'Machine learning' },
    });

    // Blank or missing tags/category normalize to the empty defaults.
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          status: 'completed',
          result: { title: 'Sparse', tags: [], category: '  ' },
        },
      },
    });

    const sparse = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(sparse).toMatchObject({ ok: true, result: { tags: [], category: null } });
  });

  it('includes a trimmed instructions directive in the payload only when provided', async () => {
    requestMock.mockResolvedValue({ ok: true, data: { result: { status: 'completed' } } });

    await sendAgentCommand('/analyze entry-1 "T"', context, undefined, '  focus on conclusions  ');
    expect(requestMock).toHaveBeenLastCalledWith('execute-agent-command', {
      command: '/analyze entry-1 "T"',
      context,
      instructions: 'focus on conclusions',
    });

    await sendAgentCommand('/analyze entry-1 "T"', context, undefined, '   ');
    expect(requestMock).toHaveBeenLastCalledWith('execute-agent-command', {
      command: '/analyze entry-1 "T"',
      context,
    });
  });

  it('includes the session-local directions in the payload only when non-empty', async () => {
    requestMock.mockResolvedValue({ ok: true, data: { result: { status: 'completed' } } });

    await sendAgentCommand('/analyze entry-1 "T"', context, undefined, undefined, [
      'technical',
      'research',
    ]);
    expect(requestMock).toHaveBeenLastCalledWith('execute-agent-command', {
      command: '/analyze entry-1 "T"',
      context,
      directions: ['technical', 'research'],
    });

    // Empty or blank-only selections stay off the payload (legacy shape).
    await sendAgentCommand('/analyze entry-1 "T"', context, undefined, undefined, []);
    expect(requestMock).toHaveBeenLastCalledWith('execute-agent-command', {
      command: '/analyze entry-1 "T"',
      context,
    });

    await sendAgentCommand('/analyze entry-1 "T"', context, undefined, undefined, ['  ']);
    expect(requestMock).toHaveBeenLastCalledWith('execute-agent-command', {
      command: '/analyze entry-1 "T"',
      context,
    });

    // Directions compose with the instructions directive.
    await sendAgentCommand('/analyze entry-1 "T"', context, undefined, 'focus', ['technical']);
    expect(requestMock).toHaveBeenLastCalledWith('execute-agent-command', {
      command: '/analyze entry-1 "T"',
      context,
      instructions: 'focus',
      directions: ['technical'],
    });
  });

  it('maps result cards to sources for the result block actions', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          status: 'completed',
          result: {
            title: 'Analysis',
            cards: [{ title: 'Src', youtubeId: 'abc12345678' }],
          },
        },
      },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toMatchObject({
      ok: true,
      result: { sources: [{ title: 'Src', youtubeId: 'abc12345678', kind: 'video' }] },
    });
  });

  it('maps result.sources id strings to entryId sources when no cards exist', async () => {
    // AnalysisPipeline._executeAnalyze returns sources as entry-uuid strings.
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          status: 'completed',
          result: {
            title: 'Analysis',
            content: 'Generated content',
            sources: ['entry-1', 'entry-2'],
          },
        },
      },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toMatchObject({
      ok: true,
      result: {
        sources: [
          { title: 'Source video', kind: 'video', entryId: 'entry-1' },
          { title: 'Source video', kind: 'video', entryId: 'entry-2' },
        ],
      },
    });
  });

  it('prefers source cards over sources id strings when both are present', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          status: 'completed',
          result: {
            title: 'Analysis',
            cards: [{ title: 'Src', youtubeId: 'abc12345678' }],
            sources: ['entry-1'],
          },
        },
      },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toMatchObject({
      ok: true,
      result: { sources: [{ title: 'Src', youtubeId: 'abc12345678', kind: 'video' }] },
    });
  });

  it('prefers an explicit items list and falls back to tags for list-only results', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          status: 'completed',
          result: { title: 'Gaps', items: ['Missing A'], tags: ['ignored'] },
        },
      },
    });
    const withItems = await sendAgentCommand('/gaps "T" --depth=standard', context);
    expect(withItems).toMatchObject({ ok: true, result: { items: ['Missing A'] } });

    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { status: 'completed', result: { title: 'Tags only', tags: ['ai'] } } },
    });
    const withTags = await sendAgentCommand('/gaps "T" --depth=standard', context);
    expect(withTags).toMatchObject({ ok: true, result: { items: ['ai'] } });
  });

  it('extracts the generated content from inner.content / analysis / summary / text', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ content: 'From content' }, 'From content'],
      [{ analysis: 'From analysis' }, 'From analysis'],
      [{ summary: 'From summary' }, 'From summary'],
      [{ text: 'From text' }, 'From text'],
      // The first text field wins when several are present.
      [{ content: 'From content', summary: 'Ignored' }, 'From content'],
    ];
    for (const [inner, expected] of cases) {
      requestMock.mockResolvedValue({
        ok: true,
        data: { result: { status: 'completed', result: inner } },
      });

      const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

      expect(result).toMatchObject({ ok: true, result: { content: expected } });
    }
  });

  it('falls back to the item lines when no text field is present', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          status: 'completed',
          result: { title: 'Gaps', items: ['Missing A', 'Missing B'] },
        },
      },
    });

    const result = await sendAgentCommand('/gaps "T" --depth=standard', context);

    expect(result).toMatchObject({ ok: true, result: { content: 'Missing A\nMissing B' } });
  });

  it('reports null content when the result carries no text at all', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { status: 'completed', result: { title: 'Sparse' } } },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toMatchObject({ ok: true, result: { content: null } });
  });

  it('forwards agent stage events to onProgress and ignores other events', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { status: 'completed', result: { title: 'Done' } } },
    });
    const onProgress = vi.fn();

    const promise = sendAgentCommand('/analyze entry-1 "T" --depth=standard', context, {
      onProgress,
    });
    expect(eventHandler).not.toBeNull();
    eventHandler?.({ type: 'stage', id: 'agent', label: 'Broad Retrieval', progress: 0.5 });
    eventHandler?.({ type: 'stage', id: 'agent', label: 'Synthesis' });
    eventHandler?.({ type: 'stage', id: 'chat', label: 'ignore me' });
    eventHandler?.({ type: 'partial', id: 'agent', payload: 'ignore me too' });
    await promise;

    expect(onProgress).toHaveBeenCalledTimes(2);
    expect(onProgress).toHaveBeenNthCalledWith(1, { label: 'Broad Retrieval', progress: 0.5 });
    expect(onProgress).toHaveBeenNthCalledWith(2, { label: 'Synthesis' });
  });

  it('unsubscribes from bridge events when the request settles', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { status: 'completed', result: { title: 'Done' } } },
    });

    await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });

  it('maps BRIDGE_NOT_CONNECTED to a not-connected failure', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });

  it('maps a bridge failure to an error failure', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'REQUEST_FAILED', message: 'The background did not respond.' },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toEqual({
      ok: false,
      kind: 'error',
      message: 'The background did not respond.',
    });
  });

  it('treats a failed status with an error payload as a failed run', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          status: 'failed',
          error: { code: 'NO_VIDEOS_FOUND', message: 'No videos found.', recoverable: true },
        },
      },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toEqual({ ok: false, kind: 'error', message: 'No videos found.' });
  });

  it('treats an error payload without a failed status as a failed run', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: {
          type: 'analysis',
          error: { code: 'OLLAMA_UNAVAILABLE', message: 'Ollama is offline.' },
        },
      },
    });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toEqual({ ok: false, kind: 'error', message: 'Ollama is offline.' });
  });

  it('fails honestly when the response carries no result', async () => {
    requestMock.mockResolvedValue({ ok: true, data: {} });

    const result = await sendAgentCommand('/analyze entry-1 "T" --depth=standard', context);

    expect(result).toEqual({
      ok: false,
      kind: 'error',
      message: 'The agent response did not include a result.',
    });
  });
});

describe('saveStudy', () => {
  it('sends the save-study payload and reads the studyId when the envelope carries it', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { studyId: 'study-1', message: 'Study created.' },
    });

    const result = await saveStudy({
      title: 'Study from How transformers work',
      content: 'Generated analysis content',
      sourceVideoIds: ['entry-1'],
      instructions: 'Focus on attention',
    });

    expect(requestMock).toHaveBeenCalledWith('save-study', {
      title: 'Study from How transformers work',
      content: 'Generated analysis content',
      sourceVideoIds: ['entry-1'],
      instructions: 'Focus on attention',
    });
    expect(result).toEqual({ ok: true, studyId: 'study-1', message: 'Study created.' });
  });

  it('includes tags and category in the payload only when present and non-empty', async () => {
    requestMock.mockResolvedValue({
      ok: true,
      data: { studyId: 'study-1', message: 'Study created.' },
    });

    await saveStudy({
      title: 'T',
      content: 'Body',
      sourceVideoIds: ['entry-1'],
      tags: ['ai', 'attention'],
      category: 'Machine learning',
    });

    expect(requestMock).toHaveBeenLastCalledWith('save-study', {
      title: 'T',
      content: 'Body',
      sourceVideoIds: ['entry-1'],
      tags: ['ai', 'attention'],
      category: 'Machine learning',
    });

    // Empty tags / null category stay off the payload so the backend keeps
    // its own defaults (tags=[type||'manual'], category=null).
    await saveStudy({
      title: 'T',
      content: 'Body',
      sourceVideoIds: ['entry-1'],
      tags: [],
      category: null,
    });

    expect(requestMock).toHaveBeenLastCalledWith('save-study', {
      title: 'T',
      content: 'Body',
      sourceVideoIds: ['entry-1'],
    });
  });

  it('stays honest when the background answers without the data envelope', async () => {
    // The current background sends the raw study result, so the bridge surfaces
    // no data payload; the save still succeeded.
    requestMock.mockResolvedValue({ ok: true, data: undefined });

    const result = await saveStudy({
      title: 'T',
      content: 'Body',
      sourceVideoIds: ['entry-1'],
    });

    expect(result).toEqual({ ok: true, message: 'Study saved.' });
  });

  it('maps bridge failures to error results', async () => {
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    expect(await saveStudy({ title: 'T', content: 'Body', sourceVideoIds: ['entry-1'] })).toEqual({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });

    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'REQUEST_FAILED', message: 'The settings request failed.' },
    });

    expect(await saveStudy({ title: 'T', content: 'Body', sourceVideoIds: ['entry-1'] })).toEqual({
      ok: false,
      kind: 'error',
      message: 'The settings request failed.',
    });
  });
});
