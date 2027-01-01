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
import { buildChatContext, sendChatMessage } from './chat';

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
