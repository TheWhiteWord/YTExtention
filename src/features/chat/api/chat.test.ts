import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/bridge/bridge', () => ({
  bridge: {
    request: vi.fn(),
    subscribeEvents: vi.fn(),
  },
}));

import { bridge } from '../../../shared/bridge/bridge';
import type { AppEvent } from '../../../shared/bridge/protocol';
import type { SavableVideo } from '../savableVideo';
import { buildAgentCommand, buildChatContext, sendAgentCommand, sendChatMessage } from './chat';

const requestMock = vi.mocked(bridge.request);
const subscribeEventsMock = vi.mocked(bridge.subscribeEvents);

const video: SavableVideo = {
  youtubeId: 'X5pKRuzYG_Y',
  videoEntryId: 'entry-1',
  title: 'How transformers work',
  channelName: 'Example Channel',
  thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
  publishedAt: '2026-12-23T00:00:00Z',
  durationSeconds: 207,
  transcript: null,
  chapters: [],
};

const context = buildChatContext(video, [{ role: 'user', text: 'Earlier question' }]);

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
  it('includes the live video as a context item and maps history to role/content', () => {
    expect(context).toEqual({
      items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
      messages: [{ role: 'user', content: 'Earlier question' }],
    });
  });

  it('falls back to the youtubeId when no entry id exists and omits items without a video', () => {
    const withoutEntry = buildChatContext({ ...video, videoEntryId: null }, []);
    expect(withoutEntry.items).toEqual([
      { id: 'X5pKRuzYG_Y', type: 'video', title: 'How transformers work' },
    ]);

    expect(buildChatContext(null, [])).toEqual({ items: [], messages: [] });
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
    expect(buildAgentCommand('analyze', video, 'standard')).toBe(
      '/analyze entry-1 "How transformers work" --depth=standard',
    );
    expect(buildAgentCommand('compare', video, 'deep')).toBe(
      '/compare entry-1 "How transformers work" --depth=deep',
    );
  });

  it('falls back to the youtubeId when no entry id exists', () => {
    expect(buildAgentCommand('analyze', { ...video, videoEntryId: null }, 'quick')).toBe(
      '/analyze X5pKRuzYG_Y "How transformers work" --depth=quick',
    );
  });

  it('strips quote characters from the title so the parser quote regex cannot break', () => {
    const quoted: SavableVideo = { ...video, title: `It's a "quoted", title` };

    expect(buildAgentCommand('analyze', quoted, 'standard')).toBe(
      '/analyze entry-1 "Its a quoted, title" --depth=standard',
    );
  });

  it('sends only the quoted title for gaps, which ignores video ids', () => {
    expect(buildAgentCommand('gaps', video, 'standard')).toBe(
      '/gaps "How transformers work" --depth=standard',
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
        raw,
      },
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
