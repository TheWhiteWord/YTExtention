import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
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

vi.mock('../video/api/newVideo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../video/api/newVideo')>();
  return {
    ...actual,
    // Default (set in beforeEach): never resolves, keeping the save preview on
    // its loading overlay so the tab-switch assertions below are deterministic.
    generateVideoInsights: vi.fn(),
  };
});

vi.mock('../settings/api/preferences', () => ({
  loadPreferences: vi.fn(),
  savePreferences: vi.fn(),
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
import { createCollection, loadCollections } from '../video/api/collections';
import { generateVideoInsights, type NewVideoInsights } from '../video/api/newVideo';
import { loadPreferences, savePreferences } from '../settings/api/preferences';
import { bridge } from '../../shared/bridge/bridge';
import { loadStudyDraft } from '../../shared/studyDraft';
import { loadVideoDraft } from '../../shared/videoDraft';
import type { AppEvent } from '../../shared/bridge/protocol';
import type { VideoDetail } from '../video/model';
import { CONTEXT_MIME, serializeContextItem, type ContextItem } from './contextSession';

const loadMock = vi.mocked(loadSavableVideo);
const loadDetailMock = vi.mocked(loadVideoDetail);
const loadCollectionsMock = vi.mocked(loadCollections);
const createCollectionMock = vi.mocked(createCollection);
const generateMock = vi.mocked(generateVideoInsights);
const loadPreferencesMock = vi.mocked(loadPreferences);
const savePreferencesMock = vi.mocked(savePreferences);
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

const contextVideo: ContextItem = { type: 'video', id: 'entry-1', title: 'How transformers work' };
const contextVideo2: ContextItem = { type: 'video', id: 'entry-2', title: 'Attention explained' };

const insights: NewVideoInsights = {
  summary: 'A generated summary.',
  category: 'News & Politics',
  tags: ['ai', 'sam-altman'],
  sections: null,
};

function contextDataTransfer(item: ContextItem) {
  return {
    types: [CONTEXT_MIME],
    getData: (type: string) => (type === CONTEXT_MIME ? serializeContextItem(item) : ''),
    setData: vi.fn(),
    dropEffect: 'copy',
  };
}

async function dropContextItem(item: ContextItem): Promise<void> {
  await fireEvent.drop(screen.getByRole('group', { name: 'Chat context' }), {
    dataTransfer: contextDataTransfer(item),
  });
}

// A fake extension environment with a working chrome.storage.session area and
// onChanged dispatch, so the shared study draft (src/shared/studyDraft.ts)
// behaves like it does between the side panel and the preview page.
function stubChromeSession() {
  const store = new Map<string, unknown>();
  const listeners = new Set<(changes: Record<string, unknown>, area: string) => void>();
  const tabsCreate = vi.fn();
  const emit = (changes: Record<string, unknown>) => {
    for (const listener of listeners) listener(changes, 'session');
  };
  const area = {
    get: async (keys: string | string[] | null) => {
      if (keys === null) return Object.fromEntries(store);
      const list = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const key of list) if (store.has(key)) out[key] = store.get(key);
      return out;
    },
    set: async (items: Record<string, unknown>) => {
      const changes: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: store.get(key), newValue: value };
        store.set(key, value);
      }
      emit(changes);
    },
    remove: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, unknown> = {};
      for (const key of list) {
        changes[key] = { oldValue: store.get(key) };
        store.delete(key);
      }
      emit(changes);
    },
  };
  vi.stubGlobal('chrome', {
    runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
    tabs: { create: tabsCreate },
    storage: {
      session: area,
      onChanged: {
        addListener: (listener: (changes: Record<string, unknown>, area: string) => void) => {
          listeners.add(listener);
        },
        removeListener: (listener: (changes: Record<string, unknown>, area: string) => void) => {
          listeners.delete(listener);
        },
      },
    },
  });
  return { tabsCreate, area, store };
}

// Runs the Analyze quick action against a mocked backend and lands on the
// result card. The save-study bridge answers with study-7 unless overridden.
async function runAnalyzeToCard(
  agentResult: Record<string, unknown>,
  saveStudyData: unknown = { studyId: 'study-7', message: 'Study created.' },
): Promise<void> {
  loadMock.mockResolvedValue({ ok: true, video });
  requestMock.mockImplementation((command: string) => {
    if (command === 'save-study') {
      return Promise.resolve({ ok: true, data: saveStudyData }) as unknown as ReturnType<
        typeof bridge.request
      >;
    }
    return Promise.resolve({
      ok: true,
      data: { result: { status: 'completed', result: agentResult } },
    }) as unknown as ReturnType<typeof bridge.request>;
  });

  render(SidePanel);

  await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
  await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
  await dropContextItem(contextVideo);
  const nav = screen.getByRole('navigation', { name: 'Context actions' });
  fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));
}

const cardAgentResult = {
  title: 'Analysis: transformers',
  content: 'Generated analysis content',
  items: ['First line'],
  // AnalysisPipeline._executeAnalyze shape: the pipeline's own tags/category.
  tags: ['ai', 'attention'],
  category: 'Machine learning',
  cards: [{ title: 'Src', entryId: 'entry-9', youtubeId: 'abc12345678' }],
};

function draftKeyFromUrl(url: string): string {
  const match = /[?&]draft=([^&]+)/.exec(url);
  if (!match?.[1]) throw new Error(`no draft key in ${url}`);
  return decodeURIComponent(match[1]);
}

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
  createCollectionMock.mockReset();
  generateMock.mockReset();
  // Never resolves by default: keeps the save preview on its loading overlay
  // so the tab-switch assertions are deterministic. Draft-flow tests override.
  generateMock.mockReturnValue(new Promise<never>(() => {}));
  requestMock.mockReset();
  subscribeEventsMock.mockReset();
  subscribeEventsMock.mockReturnValue(() => {});
  loadPreferencesMock.mockReset();
  loadPreferencesMock.mockResolvedValue({
    ok: false,
    kind: 'not-connected',
    message: 'The settings bridge is not connected yet.',
  });
  savePreferencesMock.mockReset();
  savePreferencesMock.mockResolvedValue({
    ok: false,
    kind: 'not-connected',
    message: 'The settings bridge is not connected yet.',
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SidePanel', () => {
  it('lands on the Save tab with the detect view and no chat', async () => {
    render(SidePanel);

    // Default mock: the active tab is not a YouTube watch page.
    expect(screen.getByText('No YouTube video detected on this page')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('Open a YouTube video page'),
    );
    expect(screen.queryByLabelText('Message')).toBeNull();

    const saveTab = screen.getByRole('button', { name: 'Save' });
    const chatTab = screen.getByRole('button', { name: 'Chat' });
    expect(saveTab.getAttribute('aria-pressed')).toBe('true');
    expect(chatTab.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Library' })).toBeTruthy();

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByText('My shelf')).toBeNull();
    expect(screen.queryByText('Videos')).toBeNull();
    expect(screen.queryByText('Studies')).toBeNull();
  });

  it('switches between the Save and Chat tabs', async () => {
    loadMock.mockResolvedValue({ ok: true, video });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    expect(screen.queryByLabelText('Message')).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    expect(screen.getByLabelText('Message')).toBeTruthy();
    expect(screen.queryByText(video.title)).toBeNull();
    expect(screen.getByRole('button', { name: 'Chat' }).getAttribute('aria-pressed')).toBe('true');

    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText(video.title)).toBeTruthy();
    expect(screen.queryByLabelText('Message')).toBeNull();
  });

  it('opens the library from the shell header icon', async () => {
    const tabsCreate = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
      tabs: { create: tabsCreate },
    });

    render(SidePanel);

    fireEvent.click(screen.getByRole('button', { name: 'Library' }));

    await waitFor(() =>
      expect(tabsCreate).toHaveBeenCalledWith({
        url: 'chrome-extension://test/dist/library.html',
      }),
    );
  });

  it('keeps the save preview host open over the active tab', async () => {
    loadMock.mockResolvedValue({ ok: true, video });

    render(SidePanel);

    // The Save button enables once the default collection has loaded.
    await waitFor(() => {
      const saveButton = screen.getByRole('button', { name: 'Save video' }) as HTMLButtonElement;
      expect(saveButton.disabled).toBe(false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save video' }));

    // The new-video host shows its progress overlay while insights load.
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeTruthy());

    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    expect(screen.getByLabelText('Message')).toBeTruthy();
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
  });

  it('keeps the update preview host open over the active tab', async () => {
    loadMock.mockResolvedValue({
      ok: true,
      video: { ...video, saved: true, videoEntryId: 'entry-1' },
    });
    loadDetailMock.mockResolvedValue({ ok: true, video: detail });

    render(SidePanel);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Update video' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Update video' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());

    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    expect(screen.getByLabelText('Message')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('renders a clean chat for a savable video without the sample catalogue', async () => {
    loadMock.mockResolvedValue({ ok: true, video });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());

    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    expect(screen.queryByText('What do my videos say about attention?')).toBeNull();
    expect(screen.queryByText('Comparing 3 videos')).toBeNull();
    expect(screen.queryByText('Review before saving')).toBeNull();
    expect(screen.getByPlaceholderText(/Ask, type/)).toBeTruthy();
    // The D&D context box replaces the old chips row and action bar.
    expect(screen.getByText('Drag videos or studies here, or type @')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Actions' })).toBeNull();
  });

  it('shows a live saved video as already saved without a save action', async () => {
    loadMock.mockResolvedValue({ ok: true, video: { ...video, saved: true } });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText('Fox News Clips · 3:27')).toBeTruthy());
    expect(screen.getByText('Already in your library')).toBeTruthy();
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
    // Collections load once at mount for the pre-save defaults; the failed
    // update does not reload them.
    expect(loadCollectionsMock).toHaveBeenCalledTimes(1);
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

    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    const message = screen.getByLabelText('Message');
    fireEvent.input(message, { target: { value: 'What is attention?' } });
    fireEvent.keyDown(message, { key: 'Enter' });

    // The user block appears; context is explicit only, so the detected page
    // video is NOT auto-added to the payload.
    await waitFor(() => expect(screen.getByText('What is attention?')).toBeTruthy());
    expect(requestMock).toHaveBeenCalledWith('execute-chat', {
      message: 'What is attention?',
      context: {
        items: [],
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

  it('flows dropped context items into the chat payload (not the live video)', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { type: 'conversation', message: 'Hi' } },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);
    expect(screen.getByText('How transformers work')).toBeTruthy();

    const message = screen.getByLabelText('Message');
    fireEvent.input(message, { target: { value: 'Summarize this' } });
    fireEvent.keyDown(message, { key: 'Enter' });

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-chat', {
        message: 'Summarize this',
        context: {
          items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
          messages: [],
        },
      }),
    );
  });

  it('shows an error state block when the chat bridge is not connected', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());

    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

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

    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    fireEvent.input(screen.getByLabelText('Message'), {
      target: { value: 'Save this as a study' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(screen.getByText('Study saved: study-1')).toBeTruthy());
  });

  it('runs an analyze quick action end-to-end with the context items', async () => {
    loadMock.mockResolvedValue({ ok: true, video });

    const eventHandlers: Array<(event: AppEvent) => void> = [];
    subscribeEventsMock.mockImplementation((handler) => {
      eventHandlers.push(handler);
      return () => {};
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
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    // No context yet: no quick actions at all.
    expect(screen.queryByRole('navigation', { name: 'Context actions' })).toBeNull();

    await dropContextItem(contextVideo);

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    // The progress block appears and the request carries the command built
    // from the context item plus the context payload (not the live video).
    await waitFor(() => expect(screen.getByText('Analyze — standard depth')).toBeTruthy());
    expect(requestMock).toHaveBeenCalledWith('execute-agent-command', {
      command: '/analyze entry-1 "How transformers work" --depth=standard',
      context: {
        items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
        messages: [],
      },
    });

    // Progress events update the steps in place.
    for (const handler of eventHandlers) {
      handler({ type: 'stage', id: 'agent', label: 'Broad Retrieval' });
      handler({ type: 'stage', id: 'agent', label: 'Synthesis' });
    }
    await waitFor(() => expect(screen.getByText('Broad Retrieval')).toBeTruthy());
    expect(screen.getByText('Synthesis')).toBeTruthy();

    // The final result replaces the progress block with the compact study
    // card (design §4): title + meta + actions, no verbose items list.
    for (const resolve of requestResolvers) {
      resolve({
        ok: true,
        data: {
          result: {
            type: 'analysis',
            status: 'completed',
            result: {
              title: 'Analysis: transformers',
              content: 'First line\nSecond line',
              tags: ['ai'],
            },
          },
        },
      });
    }

    await waitFor(() => expect(screen.getByText('Analysis: transformers')).toBeTruthy());
    expect(screen.queryByText('Analyze — standard depth')).toBeNull();
    // The generated content moved into the shared draft, not the card.
    expect(screen.queryByText('First line')).toBeNull();
    expect(screen.getByText('Analyze · standard depth')).toBeTruthy();
    const thread = screen.getByRole('log', { name: 'Conversation' });
    expect(within(thread).getByRole('button', { name: 'Open preview' })).toBeTruthy();
    expect(within(thread).getByRole('button', { name: 'Save to study' })).toBeTruthy();
    expect(within(thread).getByRole('button', { name: 'Dismiss' })).toBeTruthy();
    expect(within(thread).queryByRole('button', { name: 'Copy' })).toBeNull();
  });

  it('routes composer messages starting with / to the agent endpoint', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: { status: 'completed', result: { title: 'Gaps result', items: ['Gap A'] } },
      },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    const message = screen.getByLabelText('Message');
    fireEvent.input(message, { target: { value: '/gaps "attention domain"' } });
    fireEvent.keyDown(message, { key: 'Enter' });

    // Hidden power shortcut: execute-agent-command, never execute-chat.
    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-agent-command', {
        command: '/gaps "attention domain"',
        context: { items: [], messages: [] },
      }),
    );
    expect(requestMock).not.toHaveBeenCalledWith('execute-chat', expect.anything());

    await waitFor(() => expect(screen.getByText('Gaps result')).toBeTruthy());
    // The card shows the meta line; the items live in the shared draft.
    expect(screen.queryByText('Gap A')).toBeNull();
    expect(screen.getByText('Find gaps · standard depth')).toBeTruthy();
    // The slash message itself stays visible in the thread.
    expect(screen.getByText('/gaps "attention domain"')).toBeTruthy();
  });

  it('shows an error state block when the agent bridge is not connected', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockResolvedValue({
      ok: false,
      error: { code: 'BRIDGE_NOT_CONNECTED', message: 'The bridge is not connected yet.' },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    await waitFor(() => expect(screen.getByText('AI is not reachable')).toBeTruthy());
    expect(screen.getByText('The bridge is not connected yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('applies the persisted insight depth to quick-action commands', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: { insightDepth: 'quick', directions: [], activeDirections: [] },
    });
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { status: 'completed', result: { title: 'Done' } } },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    // Depth lives in Settings only; the persisted value reaches the command.
    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-agent-command', {
        command: '/analyze entry-1 "How transformers work" --depth=quick',
        context: {
          items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
          messages: [],
        },
      }),
    );
  });

  it('initializes the Generation block from preferences (active list + default direction)', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: {
        insightDepth: 'deep',
        directions: ['technical', 'research', 'business'],
        activeDirections: ['technical', 'research'],
        defaultDirection: 'research',
      },
    });
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { status: 'completed', result: { title: 'Done' } } },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    // The Generation block starts collapsed...
    const toggle = screen.getByRole('button', { name: 'Generation' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await fireEvent.click(toggle);

    // ...the depth selector starts on the Settings default...
    await waitFor(() =>
      expect((screen.getByLabelText('Depth') as HTMLSelectElement).value).toBe('deep'),
    );

    // ...the available list is the active set from Settings (non-empty), not
    // every configured direction ('business' stays out)...
    const direction = (await screen.findByLabelText('Direction')) as HTMLSelectElement;
    expect(
      within(direction)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['No direction', 'Technical', 'Research']);

    // ...and the initial direction is the Settings defaultDirection.
    await waitFor(() => expect(direction.value).toBe('research'));

    // The default direction rides in the payloads until changed.
    await dropContextItem(contextVideo);
    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-agent-command', {
        command: '/analyze entry-1 "How transformers work" --depth=deep',
        context: {
          items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
          messages: [],
          directions: ['research'],
        },
        directions: ['research'],
      }),
    );
  });

  it('changes the agent command string with the chat-local depth, without persisting', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: { insightDepth: 'standard', directions: ['technical'], activeDirections: [] },
    });
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { status: 'completed', result: { title: 'Done' } } },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    // Session-local override: quick instead of the Settings default.
    await fireEvent.click(screen.getByRole('button', { name: 'Generation' }));
    await fireEvent.change(screen.getByLabelText('Depth'), { target: { value: 'quick' } });

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-agent-command', {
        command: '/analyze entry-1 "How transformers work" --depth=quick',
        context: {
          items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
          messages: [],
        },
      }),
    );
    // The override is session-local: nothing writes back to Settings.
    expect(savePreferencesMock).not.toHaveBeenCalled();
  });

  it('adds the selected direction to the agent payload and the chat context', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: {
        insightDepth: 'standard',
        directions: ['technical', 'research'],
        activeDirections: [],
      },
    });
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { status: 'completed', result: { title: 'Done' } } },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    // No active set in Settings: the available list falls back to every
    // configured direction. The block starts collapsed with no direction.
    await fireEvent.click(screen.getByRole('button', { name: 'Generation' }));
    const direction = (await screen.findByLabelText('Direction')) as HTMLSelectElement;
    expect(direction.value).toBe('');
    expect(
      within(direction)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['No direction', 'Technical', 'Research']);

    // Single-select: one direction at a time.
    await fireEvent.change(direction, { target: { value: 'technical' } });

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    // The single direction rides top-level and inside the context payload.
    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-agent-command', {
        command: '/analyze entry-1 "How transformers work" --depth=standard',
        context: {
          items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
          messages: [],
          directions: ['technical'],
        },
        directions: ['technical'],
      }),
    );
    // The selection is session-local: nothing writes back to Settings.
    expect(savePreferencesMock).not.toHaveBeenCalled();
  });

  it('includes the selected direction in the execute-chat context, dropping it when cleared', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: { insightDepth: 'standard', directions: ['technical'], activeDirections: [] },
    });
    requestMock.mockResolvedValue({
      ok: true,
      data: { result: { type: 'conversation', message: 'Hi' } },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    await fireEvent.click(screen.getByRole('button', { name: 'Generation' }));
    const direction = (await screen.findByLabelText('Direction')) as HTMLSelectElement;
    await fireEvent.change(direction, { target: { value: 'technical' } });

    const message = screen.getByLabelText('Message');
    fireEvent.input(message, { target: { value: 'Summarize this' } });
    fireEvent.keyDown(message, { key: 'Enter' });

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-chat', {
        message: 'Summarize this',
        context: {
          items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
          messages: [],
          directions: ['technical'],
        },
      }),
    );

    // 'No direction' clears the selection: the next payload keeps the legacy
    // shape.
    await fireEvent.change(direction, { target: { value: '' } });

    fireEvent.input(message, { target: { value: 'Again' } });
    fireEvent.keyDown(message, { key: 'Enter' });

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-chat', {
        message: 'Again',
        context: {
          items: [{ id: 'entry-1', type: 'video', title: 'How transformers work' }],
          messages: [
            { role: 'user', content: 'Summarize this' },
            { role: 'assistant', content: 'Hi' },
          ],
        },
      }),
    );
  });

  it('passes the selected direction through slash routing', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: { insightDepth: 'standard', directions: ['technical'], activeDirections: [] },
    });
    requestMock.mockResolvedValue({
      ok: true,
      data: {
        result: { status: 'completed', result: { title: 'Gaps result', items: ['Gap A'] } },
      },
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await fireEvent.click(screen.getByRole('button', { name: 'Generation' }));
    const direction = (await screen.findByLabelText('Direction')) as HTMLSelectElement;
    await fireEvent.change(direction, { target: { value: 'technical' } });

    const message = screen.getByLabelText('Message');
    fireEvent.input(message, { target: { value: '/gaps "attention domain"' } });
    fireEvent.keyDown(message, { key: 'Enter' });

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('execute-agent-command', {
        command: '/gaps "attention domain"',
        context: { items: [], messages: [], directions: ['technical'] },
        directions: ['technical'],
      }),
    );
    expect(requestMock).not.toHaveBeenCalledWith('execute-chat', expect.anything());
  });

  it('offers no Save as study quick action on raw context (design §4)', async () => {
    loadMock.mockResolvedValue({ ok: true, video });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);
    await dropContextItem(contextVideo2);

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    expect(within(nav).getByRole('button', { name: 'Compare' })).toBeTruthy();
    expect(within(nav).getByRole('button', { name: 'Find gaps' })).toBeTruthy();
    expect(within(nav).queryByRole('button', { name: 'Save as study' })).toBeNull();
  });

  it('wires the result card Save to study action, preferring entryId over youtubeId', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockImplementation((command: string) => {
      if (command === 'save-study') {
        return Promise.resolve({
          ok: true,
          data: { studyId: 'study-7', message: 'Study created.' },
        }) as unknown as ReturnType<typeof bridge.request>;
      }
      return Promise.resolve({
        ok: true,
        data: {
          result: {
            status: 'completed',
            result: {
              title: 'Analysis: transformers',
              content: 'Generated analysis content',
              items: ['First line'],
              cards: [{ title: 'Src', entryId: 'entry-9', youtubeId: 'abc12345678' }],
            },
          },
        },
      }) as unknown as ReturnType<typeof bridge.request>;
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    await waitFor(() => expect(screen.getByText('Analysis: transformers')).toBeTruthy());

    // The result block carries the generated content and the answer's source
    // cards; its Save to study action sends those, not the context items. The
    // entry uuid wins over the raw youtubeId.
    const thread = screen.getByRole('log', { name: 'Conversation' });
    fireEvent.click(within(thread).getByRole('button', { name: 'Save to study' }));

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('save-study', {
        title: 'Analysis: transformers',
        content: 'Generated analysis content',
        sourceVideoIds: ['entry-9'],
      }),
    );
    await waitFor(() => expect(screen.getByText('Study saved: study-7')).toBeTruthy());
  });

  it('saves a study from a pipeline result whose sources are entry-id strings', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockImplementation((command: string) => {
      if (command === 'save-study') {
        return Promise.resolve({
          ok: true,
          data: { studyId: 'study-8', message: 'Study created.' },
        }) as unknown as ReturnType<typeof bridge.request>;
      }
      return Promise.resolve({
        ok: true,
        data: {
          result: {
            status: 'completed',
            result: {
              title: 'Analysis: transformers',
              content: 'Generated analysis content',
              items: ['First line'],
              // AnalysisPipeline._executeAnalyze shape: bare entry-uuid strings.
              sources: ['entry-1', 'entry-2'],
            },
          },
        },
      }) as unknown as ReturnType<typeof bridge.request>;
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    await waitFor(() => expect(screen.getByText('Analysis: transformers')).toBeTruthy());

    const thread = screen.getByRole('log', { name: 'Conversation' });
    fireEvent.click(within(thread).getByRole('button', { name: 'Save to study' }));

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('save-study', {
        title: 'Analysis: transformers',
        content: 'Generated analysis content',
        sourceVideoIds: ['entry-1', 'entry-2'],
      }),
    );
    await waitFor(() => expect(screen.getByText('Study saved: study-8')).toBeTruthy());
  });

  it('saves a study with an empty source list when the result has content', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockImplementation((command: string) => {
      if (command === 'save-study') {
        return Promise.resolve({
          ok: true,
          data: { studyId: 'study-9', message: 'Study created.' },
        }) as unknown as ReturnType<typeof bridge.request>;
      }
      return Promise.resolve({
        ok: true,
        data: {
          result: {
            status: 'completed',
            result: {
              title: 'Manual study',
              content: 'Generated content',
              items: ['First line'],
            },
          },
        },
      }) as unknown as ReturnType<typeof bridge.request>;
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    await waitFor(() => expect(screen.getByText('Manual study')).toBeTruthy());

    const thread = screen.getByRole('log', { name: 'Conversation' });
    fireEvent.click(within(thread).getByRole('button', { name: 'Save to study' }));

    await waitFor(() =>
      expect(requestMock).toHaveBeenCalledWith('save-study', {
        title: 'Manual study',
        content: 'Generated content',
        sourceVideoIds: [],
      }),
    );
    await waitFor(() => expect(screen.getByText('Study saved: study-9')).toBeTruthy());
  });

  it('shows an honest notice instead of saving when the result has no content', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    requestMock.mockImplementation((command: string) => {
      if (command === 'save-study') {
        return Promise.resolve({
          ok: true,
          data: { studyId: 'study-7', message: 'Study created.' },
        }) as unknown as ReturnType<typeof bridge.request>;
      }
      return Promise.resolve({
        ok: true,
        data: {
          result: {
            status: 'completed',
            result: {
              title: 'Sparse analysis',
              cards: [{ title: 'Src', youtubeId: 'abc12345678' }],
            },
          },
        },
      }) as unknown as ReturnType<typeof bridge.request>;
    });

    render(SidePanel);

    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    await dropContextItem(contextVideo);

    const nav = screen.getByRole('navigation', { name: 'Context actions' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Analyze' }));

    await waitFor(() => expect(screen.getByText('Sparse analysis')).toBeTruthy());

    const thread = screen.getByRole('log', { name: 'Conversation' });
    fireEvent.click(within(thread).getByRole('button', { name: 'Save to study' }));

    // No generated content: an honest notice, and no save-study bridge call.
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Nothing to save yet — run an analysis first',
      ),
    );
    expect(requestMock).not.toHaveBeenCalledWith('save-study', expect.anything());
  });

  it('open preview writes the shared study draft and opens dist/study.html?draft=<key>', async () => {
    const chrome = stubChromeSession();
    await runAnalyzeToCard(cardAgentResult);
    await waitFor(() => expect(screen.getByText('Analysis: transformers')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Open preview' }));

    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(1));
    const url = (chrome.tabsCreate.mock.calls[0]?.[0] as { url: string }).url;
    expect(url).toMatch(/^chrome-extension:\/\/test\/dist\/study\.html\?draft=/);
    const key = draftKeyFromUrl(url);

    // The draft carries the block's content, source ids, run metadata, and
    // the pipeline's tags/category.
    expect(await loadStudyDraft(key)).toMatchObject({
      key,
      title: 'Analysis: transformers',
      content: 'Generated analysis content',
      sourceIds: ['entry-9'],
      tags: ['ai', 'attention'],
      category: 'Machine learning',
      mode: 'analyze',
      depth: 'standard',
      command: '/analyze entry-1 "How transformers work" --depth=standard',
      state: 'open',
    });

    // Reopening reuses the same draft key instead of minting a new draft.
    fireEvent.click(screen.getByRole('button', { name: 'Open preview' }));
    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(2));
    expect((chrome.tabsCreate.mock.calls[1]?.[0] as { url: string }).url).toBe(url);
  });

  it('save to study marks the card saved and updates the shared draft', async () => {
    const chrome = stubChromeSession();
    await runAnalyzeToCard(cardAgentResult);
    await waitFor(() => expect(screen.getByText('Analysis: transformers')).toBeTruthy());

    // Open preview first so the block owns a draft key.
    fireEvent.click(screen.getByRole('button', { name: 'Open preview' }));
    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(1));
    const key = draftKeyFromUrl((chrome.tabsCreate.mock.calls[0]?.[0] as { url: string }).url);

    fireEvent.click(screen.getByRole('button', { name: 'Save to study' }));

    // The save-study request carries the pipeline's tags/category through.
    expect(requestMock).toHaveBeenCalledWith('save-study', {
      title: 'Analysis: transformers',
      content: 'Generated analysis content',
      sourceVideoIds: ['entry-9'],
      tags: ['ai', 'attention'],
      category: 'Machine learning',
    });

    // The card turns green; chat does NOT auto-navigate.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy());
    const saved = screen.getByRole('button', { name: 'Saved' });
    expect((saved as HTMLButtonElement).disabled).toBe(true);
    expect(saved.className).toContain('study-state-saved');
    expect(screen.queryByRole('button', { name: 'Save to study' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Study saved: study-7');
    expect(chrome.tabsCreate).toHaveBeenCalledTimes(1);

    // The shared draft follows, so the preview page shows the same state.
    await waitFor(async () => {
      expect(await loadStudyDraft(key)).toMatchObject({ state: 'saved', studyId: 'study-7' });
    });

    // The Open link opens the persisted study page.
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() =>
      expect(chrome.tabsCreate).toHaveBeenCalledWith({
        url: 'chrome-extension://test/dist/study.html?study=study-7',
      }),
    );
  });

  it('dismiss marks the card dismissed and updates the shared draft', async () => {
    const chrome = stubChromeSession();
    await runAnalyzeToCard(cardAgentResult);
    await waitFor(() => expect(screen.getByText('Analysis: transformers')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Open preview' }));
    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(1));
    const key = draftKeyFromUrl((chrome.tabsCreate.mock.calls[0]?.[0] as { url: string }).url);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Dismissed' })).toBeTruthy());
    const dismissed = screen.getByRole('button', { name: 'Dismissed' });
    expect((dismissed as HTMLButtonElement).disabled).toBe(true);
    expect(dismissed.className).toContain('study-state-dismissed');
    expect(screen.queryByRole('button', { name: 'Open preview' })).toBeNull();
    // The notice lands after the async draft update resolves.
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('Study dismissed.'),
    );
    await waitFor(async () => {
      expect(await loadStudyDraft(key)).toMatchObject({ state: 'dismissed' });
    });
  });

  it('dismiss without a draft still marks the card dismissed', async () => {
    stubChromeSession();
    await runAnalyzeToCard(cardAgentResult);
    await waitFor(() => expect(screen.getByText('Analysis: transformers')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Dismissed' })).toBeTruthy());
    expect(screen.getByRole('status').textContent).toContain('Study dismissed.');
  });

  it('mirrors draft changes from the preview page onto the card', async () => {
    const chrome = stubChromeSession();
    await runAnalyzeToCard(cardAgentResult);
    await waitFor(() => expect(screen.getByText('Analysis: transformers')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Open preview' }));
    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(1));
    const key = draftKeyFromUrl((chrome.tabsCreate.mock.calls[0]?.[0] as { url: string }).url);
    const draft = (await loadStudyDraft(key))!;

    // The preview page saves the study: the card turns green on its own.
    await chrome.area.set({
      [`studyDraft:${key}`]: { ...draft, state: 'saved', studyId: 'study-42' },
    });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy());

    // The preview page regenerates: title/content replace the card's and the
    // state reopens (the stale studyId is cleared).
    await chrome.area.set({
      [`studyDraft:${key}`]: {
        ...draft,
        title: 'Regenerated analysis',
        content: 'Regenerated content',
        state: 'open',
      },
    });
    await waitFor(() => expect(screen.getByText('Regenerated analysis')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Open preview' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Saved' })).toBeNull();

    // A draft no result block owns is ignored robustly.
    await chrome.area.set({
      'studyDraft:draft-unknown': { ...draft, key: 'draft-unknown', state: 'dismissed' },
    });
    expect(screen.getByText('Regenerated analysis')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open preview' })).toBeTruthy();
  });
});

describe('SidePanel pre-save fields and video drafts', () => {
  it('defaults the pre-save fields from preferences and the watch-later collection', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: {
        insightDepth: 'deep',
        directions: ['technical', 'research'],
        activeDirections: [],
        defaultDirection: 'research',
      },
    });
    loadCollectionsMock.mockResolvedValue({
      ok: true,
      collections: [
        { id: 'collection-1', name: 'Research' },
        { id: 'watch-later', name: 'Watch Later' },
      ],
    });

    render(SidePanel);

    await waitFor(() =>
      expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('watch-later'),
    );
    expect((screen.getByLabelText('Depth') as HTMLSelectElement).value).toBe('deep');
    expect((screen.getByLabelText('Direction') as HTMLSelectElement).value).toBe('research');
    expect((screen.getByLabelText('Instructions') as HTMLTextAreaElement).value).toBe('');
  });

  it('falls back to the first collection when watch-later is absent', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadCollectionsMock.mockResolvedValue({
      ok: true,
      collections: [
        { id: 'collection-1', name: 'Research' },
        { id: 'collection-2', name: 'Reading' },
      ],
    });

    render(SidePanel);

    await waitFor(() =>
      expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('collection-1'),
    );
    expect((screen.getByRole('button', { name: 'Save video' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('disables Save with a hint when no collection exists', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    loadCollectionsMock.mockResolvedValue({ ok: true, collections: [] });

    render(SidePanel);

    // The detected card renders only after the mount-time loads settle.
    await waitFor(() => expect(screen.getByText(video.title)).toBeTruthy());
    expect((screen.getByRole('button', { name: 'Save video' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByText('Choose a collection to save into')).toBeTruthy();
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('');
  });

  it('creates a collection inline from the Save card and selects it', async () => {
    loadMock.mockResolvedValue({ ok: true, video });
    createCollectionMock.mockResolvedValue({
      ok: true,
      collection: { id: 'new-collection', name: 'Fresh' },
    });

    render(SidePanel);

    await waitFor(() =>
      expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('collection-1'),
    );

    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: '__new__' } });
    const input = await screen.findByLabelText('New collection name');
    fireEvent.input(input, { target: { value: 'Fresh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(createCollectionMock).toHaveBeenCalledWith('Fresh'));
    await waitFor(() =>
      expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe(
        'new-collection',
      ),
    );
    const select = screen.getByLabelText('Collection') as HTMLSelectElement;
    expect(within(select).getByRole('option', { name: 'Fresh' })).toBeTruthy();
  });

  it('saves with the pre-save options, opens the draft window, and offers Reopen preview', async () => {
    const chrome = stubChromeSession();
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: {
        insightDepth: 'deep',
        directions: ['technical', 'research'],
        activeDirections: [],
        defaultDirection: 'research',
      },
    });
    loadCollectionsMock.mockResolvedValue({
      ok: true,
      collections: [
        { id: 'collection-1', name: 'Research' },
        { id: 'watch-later', name: 'Watch Later' },
      ],
    });
    generateMock.mockResolvedValue({ ok: true, insights, transcript: video.transcript });

    render(SidePanel);

    await waitFor(() =>
      expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('watch-later'),
    );

    // Session-local override before saving.
    fireEvent.input(screen.getByLabelText('Instructions'), {
      target: { value: 'Focus on the bunker.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save video' }));

    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(1));
    const url = (chrome.tabsCreate.mock.calls[0]?.[0] as { url: string }).url;
    expect(url).toMatch(/^chrome-extension:\/\/test\/dist\/video\.html\?draft=/);
    const key = draftKeyFromUrl(url);

    // The generation received the pre-save options.
    expect(generateMock).toHaveBeenCalledWith(
      expect.objectContaining({ youtubeId: video.youtubeId }),
      { depth: 'deep', direction: 'research', instructions: 'Focus on the bunker.' },
    );

    // The shared draft carries the options and the seeded fields.
    const draft = (await loadVideoDraft(key))!;
    expect(draft).toMatchObject({
      key,
      state: 'open',
      metadata: expect.objectContaining({ youtubeId: video.youtubeId }),
      options: {
        collectionId: 'watch-later',
        depth: 'deep',
        direction: 'research',
        instructions: 'Focus on the bunker.',
      },
      draft: {
        title: video.title,
        watchStatus: 'unwatched',
        collectionIds: ['watch-later'],
        summary: 'A generated summary.',
        notes: null,
        category: 'News & Politics',
        tags: ['ai', 'sam-altman'],
      },
    });

    // While the draft is open the card offers Reopen preview.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Reopen preview' })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reopen preview' }));
    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(2));
    expect((chrome.tabsCreate.mock.calls[1]?.[0] as { url: string }).url).toBe(url);
  });

  it('marks the video saved when the draft window saves the draft', async () => {
    const chrome = stubChromeSession();
    loadMock.mockResolvedValue({ ok: true, video });
    generateMock.mockResolvedValue({ ok: true, insights, transcript: video.transcript });

    render(SidePanel);

    await waitFor(() => {
      const saveButton = screen.getByRole('button', { name: 'Save video' }) as HTMLButtonElement;
      expect(saveButton.disabled).toBe(false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save video' }));

    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(1));
    const key = draftKeyFromUrl((chrome.tabsCreate.mock.calls[0]?.[0] as { url: string }).url);
    const draft = (await loadVideoDraft(key))!;

    // The preview page saves the draft: the panel mirrors it via storage events.
    await chrome.area.set({
      [`videoDraft:${key}`]: { ...draft, state: 'saved', savedEntryId: 'entry-9' },
    });

    await waitFor(() => expect(screen.getByText('Already in your library')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Save video' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reopen preview' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open saved entry' })).toBeTruthy();
  });

  it('resets the pre-save fields to their defaults when the draft is dismissed', async () => {
    const chrome = stubChromeSession();
    loadMock.mockResolvedValue({ ok: true, video });
    loadPreferencesMock.mockResolvedValue({
      ok: true,
      preferences: {
        insightDepth: 'deep',
        directions: ['technical'],
        activeDirections: [],
        defaultDirection: 'technical',
      },
    });
    loadCollectionsMock.mockResolvedValue({
      ok: true,
      collections: [
        { id: 'watch-later', name: 'Watch Later' },
        { id: 'collection-1', name: 'Research' },
      ],
    });
    generateMock.mockResolvedValue({ ok: true, insights, transcript: video.transcript });

    render(SidePanel);

    await waitFor(() =>
      expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('watch-later'),
    );

    // Move every field away from its default, then save.
    fireEvent.change(screen.getByLabelText('Collection'), { target: { value: 'collection-1' } });
    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: 'quick' } });
    fireEvent.change(screen.getByLabelText('Direction'), { target: { value: '' } });
    fireEvent.input(screen.getByLabelText('Instructions'), { target: { value: 'Custom' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save video' }));

    await waitFor(() => expect(chrome.tabsCreate).toHaveBeenCalledTimes(1));
    const key = draftKeyFromUrl((chrome.tabsCreate.mock.calls[0]?.[0] as { url: string }).url);
    const draft = (await loadVideoDraft(key))!;
    expect(draft.options).toEqual({
      collectionId: 'collection-1',
      depth: 'quick',
      direction: null,
      instructions: 'Custom',
    });

    // The preview page dismisses the draft: back to savable, fields reset.
    await chrome.area.set({ [`videoDraft:${key}`]: { ...draft, state: 'dismissed' } });

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Reopen preview' })).toBeNull(),
    );
    await waitFor(() =>
      expect((screen.getByLabelText('Depth') as HTMLSelectElement).value).toBe('deep'),
    );
    expect((screen.getByLabelText('Collection') as HTMLSelectElement).value).toBe('watch-later');
    expect((screen.getByLabelText('Direction') as HTMLSelectElement).value).toBe('technical');
    expect((screen.getByLabelText('Instructions') as HTMLTextAreaElement).value).toBe('');
    expect(screen.getByRole('button', { name: 'Save video' })).toBeTruthy();
    expect(screen.queryByText('Already in your library')).toBeNull();
  });
});
