import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./savableVideo', () => ({
  loadSavableVideo: vi.fn(),
  subscribeActiveTab: vi.fn(() => () => {}),
}));

vi.mock('../video/api/video', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../video/api/video')>();
  return {
    ...actual,
    loadVideoDetail: vi.fn(),
  };
});

vi.mock('../video/api/collections', () => ({
  loadCollections: vi.fn(),
  createCollection: vi.fn(),
}));

vi.mock('../../shared/bridge/bridge', () => ({
  bridge: {
    request: vi.fn(),
    subscribeEvents: vi.fn(),
  },
}));

import SidePanel from './SidePanel.svelte';
import { loadSavableVideo, type SavableVideo } from './savableVideo';
import { loadVideoDetail } from '../video/api/video';
import { loadCollections } from '../video/api/collections';
import { bridge } from '../../shared/bridge/bridge';
import type { AppEvent } from '../../shared/bridge/protocol';
import type { VideoDetail } from '../video/model';

const loadMock = vi.mocked(loadSavableVideo);
const loadDetailMock = vi.mocked(loadVideoDetail);
const loadCollectionsMock = vi.mocked(loadCollections);
const requestMock = vi.mocked(bridge.request);
const subscribeEventsMock = vi.mocked(bridge.subscribeEvents);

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

const detail: VideoDetail = {
  id: 'entry-1',
  youtubeId: video.youtubeId,
  title: 'Loaded entry title',
  channelName: video.channelName,
  thumbnailUrl: video.thumbnailUrl,
  publishedAt: video.publishedAt,
  durationSeconds: video.durationSeconds,
  watchStatus: 'unwatched',
  collectionIds: ['collection-1'],
  summary: 'A loaded summary.',
  notes: null,
  studies: [],
  category: 'News & Politics',
  tags: ['ai'],
};

beforeEach(() => {
  loadMock.mockReset();
  loadMock.mockResolvedValue({
    ok: false,
    kind: 'not-youtube',
    message: 'Open a YouTube video page to see its information and save it.',
  });
  loadDetailMock.mockReset();
  loadCollectionsMock.mockReset();
  loadCollectionsMock.mockResolvedValue({
    ok: true,
    collections: [{ id: 'collection-1', name: 'Research' }],
  });
  requestMock.mockReset();
  subscribeEventsMock.mockReset();
  subscribeEventsMock.mockReturnValue(() => {});
});

afterEach(() => {
  cleanup();
});

describe('SidePanel', () => {
  it('renders the chat shell with the external context and no library navigation', () => {
    render(SidePanel);

    expect(screen.getByRole('heading', { name: 'Chat' })).toBeTruthy();
    expect(screen.getByText('Nothing to see here')).toBeTruthy();
    expect(screen.queryByText('Chat is not built yet')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByText('My shelf')).toBeNull();
    expect(screen.queryByText('Videos')).toBeNull();
    expect(screen.queryByText('Studies')).toBeNull();
  });

  it('renders a clean chat for a savable video without the sample catalogue', async () => {
    loadMock.mockResolvedValue({ ok: true, video });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    expect(screen.queryByText('What do my videos say about attention?')).toBeNull();
    expect(screen.queryByText('Comparing 3 videos')).toBeNull();
    expect(screen.queryByText('Review before saving')).toBeNull();
    expect(screen.getByPlaceholderText(/Ask, type/)).toBeTruthy();
  });

  it('shows a live saved video as already saved without a save action', async () => {
    loadMock.mockResolvedValue({ ok: true, video: { ...video, saved: true } });

    render(SidePanel);

    await waitFor(() =>
      expect(screen.getByText('Fox News Clips · 3:27 · Already in your library')).toBeTruthy(),
    );
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open saved entry' })).toBeTruthy();
  });

  it('opens the saved entry page instead of a preview', async () => {
    loadMock.mockResolvedValue({
      ok: true,
      video: { ...video, saved: true, videoEntryId: 'entry-1' },
    });
    const tabsCreate = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
      tabs: { create: tabsCreate },
    });

    render(SidePanel);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Open saved entry' })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open saved entry' }));

    await waitFor(() =>
      expect(tabsCreate).toHaveBeenCalledWith({
        url: 'chrome-extension://test/dist/video.html?video=entry-1',
      }),
    );
  });

  it('opens the saved-full preview with the loaded entry for Update video', async () => {
    loadMock.mockResolvedValue({
      ok: true,
      video: { ...video, saved: true, videoEntryId: 'entry-1' },
    });
    loadDetailMock.mockResolvedValue({ ok: true, video: detail });

    render(SidePanel);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Update video' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Update video' }));

    await waitFor(() => expect(loadDetailMock).toHaveBeenCalledWith('entry-1'));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Loaded entry title');
    expect(loadCollectionsMock).toHaveBeenCalled();
  });

  it('shows a pending state on Update video while the entry loads', async () => {
    loadMock.mockResolvedValue({ ok: true, video: { ...video, saved: true } });
    loadDetailMock.mockReturnValue(new Promise<never>(() => {}));

    render(SidePanel);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Update video' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Update video' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Loading…' })).toBeTruthy());
    expect((screen.getByRole('button', { name: 'Loading…' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the honest load failure and does not open the preview', async () => {
    loadMock.mockResolvedValue({
      ok: true,
      video: { ...video, saved: true, videoEntryId: 'entry-1' },
    });
    loadDetailMock.mockResolvedValue({
      ok: false,
      kind: 'not-connected',
      message: 'The bridge is not connected yet.',
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Update video' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Update video' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'The bridge is not connected yet.',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(loadCollectionsMock).not.toHaveBeenCalled();
  });

  it('sends a chat message end-to-end and renders the streamed answer', async () => {
    loadMock.mockResolvedValue({ ok: true, video });

    const eventHandlers: Array<(event: AppEvent) => void> = [];
    const unsubscribe = vi.fn();
    subscribeEventsMock.mockImplementation((handler) => {
      eventHandlers.push(handler);
      return unsubscribe;
    });
    const requestResolvers: Array<(value: unknown) => void> = [];
    requestMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          requestResolvers.push(resolve);
        }) as unknown as ReturnType<typeof bridge.request>,
    );

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());

    const message = screen.getByLabelText('Message');
    fireEvent.input(message, { target: { value: 'What is attention?' } });
    fireEvent.keyDown(message, { key: 'Enter' });

    // The user block appears and the request carries the live video context.
    await waitFor(() => expect(screen.getByText('What is attention?')).toBeTruthy());
    expect(requestMock).toHaveBeenCalledWith('execute-chat', {
      message: 'What is attention?',
      context: {
        items: [{ id: 'X5pKRuzYG_Y', type: 'video', title: video.title }],
        messages: [],
      },
    });

    // Streamed chunks render into the pending answer block.
    for (const handler of eventHandlers) {
      handler({ type: 'partial', id: 'chat', payload: 'Attention ' });
      handler({ type: 'partial', id: 'chat', payload: 'weighs words.' });
    }
    await waitFor(() => expect(screen.getByText('Attention weighs words.')).toBeTruthy());

    // The final result keeps the streamed text (not the message fallback) and
    // maps cards to sources with a Copy action.
    for (const resolve of requestResolvers) {
      resolve({
        ok: true,
        data: {
          result: {
            type: 'conversation',
            message: 'Fallback text that must not win.',
            cards: [{ title: 'Src', youtubeId: 'abc12345678' }],
          },
        },
      });
    }

    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy());
    expect(screen.getByText('Attention weighs words.')).toBeTruthy();
    expect(screen.queryByText('Fallback text that must not win.')).toBeNull();
    expect(screen.getByText('Src')).toBeTruthy();
    expect(unsubscribe).toHaveBeenCalled();
    expect((message as HTMLTextAreaElement).value).toBe('');
  });

  it('shows an error state block when the chat bridge is not connected', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());

    fireEvent.input(screen.getByLabelText('Message'), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(screen.getByText('AI is not reachable')).toBeTruthy());
    expect(screen.getByText('The bridge is not connected yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    // The user message stays in the thread above the honest error state.
    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('shows a notice after a save-study result', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: { type: 'save-study', message: 'Study saved.', studyId: 'study-1' },
      },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());

    fireEvent.input(screen.getByLabelText('Message'), {
      target: { value: 'Save this as a study' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(screen.getByText('Study saved: study-1')).toBeTruthy());
  });
});
