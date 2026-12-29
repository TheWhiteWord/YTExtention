import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSavableVideo, subscribeActiveTab } from './savableVideo';

type Tab = { id: number; url: string; active?: boolean };

function chromeApi(options: {
  tabs: Tab[];
  sendMessage: ReturnType<typeof vi.fn>;
  runtimeSendMessage?: ReturnType<typeof vi.fn>;
  executeScript?: ReturnType<typeof vi.fn>;
}) {
  const runtimeSendMessage =
    options.runtimeSendMessage ??
    vi.fn().mockResolvedValue({ success: true, data: { saved: false, entryId: null } });
  return {
    tabs: {
      query: vi.fn().mockResolvedValue(options.tabs),
      sendMessage: options.sendMessage,
    },
    runtime: { sendMessage: runtimeSendMessage },
    scripting: options.executeScript ? { executeScript: options.executeScript } : undefined,
  };
}

describe('loadSavableVideo', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports a non-YouTube tab without extracting', async () => {
    const sendMessage = vi.fn();
    vi.stubGlobal(
      'chrome',
      chromeApi({ tabs: [{ id: 1, url: 'https://example.com' }], sendMessage }),
    );

    await expect(loadSavableVideo()).resolves.toEqual({
      ok: false,
      kind: 'not-youtube',
      message: 'Open a YouTube video page to see its information and save it.',
    });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('does not fall back to another YouTube tab when the active tab is not savable', async () => {
    const sendMessage = vi.fn();
    vi.stubGlobal(
      'chrome',
      chromeApi({
        tabs: [
          { id: 1, url: 'https://example.com', active: true },
          { id: 7, url: 'https://www.youtube.com/watch?v=X5pKRuzYG_Y', active: false },
        ],
        sendMessage,
      }),
    );

    await expect(loadSavableVideo()).resolves.toEqual({
      ok: false,
      kind: 'not-youtube',
      message: 'Open a YouTube video page to see its information and save it.',
    });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('extracts only the active YouTube tab when several are open', async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      success: true,
      data: {
        youtubeId: 'ACTIVE_YOUTUBE_ID',
        title: 'Active YouTube video',
        channelTitle: 'Active Channel',
        publishedAt: '2026-01-01T00:00:00Z',
        durationSeconds: 120,
      },
    });
    const query = vi.fn().mockResolvedValue([
      { id: 7, url: 'https://www.youtube.com/watch?v=ACTIVE_YOUTUBE_ID', active: true },
      { id: 8, url: 'https://www.youtube.com/watch?v=INACTIVE_YOUTUBE_ID', active: false },
    ]);
    vi.stubGlobal('chrome', {
      tabs: { query, sendMessage },
      runtime: {
        sendMessage: vi
          .fn()
          .mockResolvedValue({ success: true, data: { saved: false, entryId: null } }),
      },
    });

    await expect(loadSavableVideo()).resolves.toMatchObject({
      ok: true,
      video: { youtubeId: 'ACTIVE_YOUTUBE_ID', title: 'Active YouTube video' },
    });
    expect(sendMessage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ kind: 'extract-video-metadata' }),
    );
  });

  it('extracts metadata and transcript from the active YouTube tab', async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      success: true,
      data: {
        youtubeId: 'X5pKRuzYG_Y',
        title: "THIS ISN'T NORMAL: Sam Altman reportedly builds $30M doomsday bunker",
        channelTitle: 'Fox News Clips',
        thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
        publishedAt: '2026-12-23T00:00:00Z',
        durationSeconds: 207,
        chapters: [],
      },
    });
    vi.stubGlobal(
      'chrome',
      chromeApi({
        tabs: [{ id: 7, url: 'https://www.youtube.com/watch?v=X5pKRuzYG_Y' }],
        sendMessage,
      }),
    );

    await expect(loadSavableVideo()).resolves.toEqual({
      ok: true,
      video: {
        youtubeId: 'X5pKRuzYG_Y',
        title: "THIS ISN'T NORMAL: Sam Altman reportedly builds $30M doomsday bunker",
        channelName: 'Fox News Clips',
        thumbnailUrl: 'https://i.ytimg.com/vi/X5pKRuzYG_Y/hqdefault.jpg',
        publishedAt: '2026-12-23T00:00:00Z',
        durationSeconds: 207,
        transcript: null,
        chapters: [],
        saved: false,
      },
    });
    expect(sendMessage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        kind: 'extract-video-metadata',
        payload: expect.objectContaining({ includeTranscript: false }),
      }),
    );
  });

  it('marks a video already saved from the background check', async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      success: true,
      data: {
        youtubeId: 'SAVED_YOUTUBE_ID',
        title: 'Already saved video',
        channelTitle: 'Saved Channel',
        publishedAt: '2026-01-01T00:00:00Z',
        durationSeconds: 90,
      },
    });
    const runtimeSendMessage = vi.fn().mockResolvedValue({
      success: true,
      data: { saved: true, entryId: 'entry-1' },
    });
    vi.stubGlobal(
      'chrome',
      chromeApi({
        tabs: [{ id: 7, url: 'https://www.youtube.com/watch?v=SAVED_YOUTUBE_ID' }],
        sendMessage,
        runtimeSendMessage,
      }),
    );

    await expect(loadSavableVideo()).resolves.toMatchObject({
      ok: true,
      video: { youtubeId: 'SAVED_YOUTUBE_ID', saved: true, videoEntryId: 'entry-1' },
    });
    expect(runtimeSendMessage).toHaveBeenCalledWith({
      kind: 'check-video-saved',
      payload: { videoId: 'SAVED_YOUTUBE_ID' },
      source: 'sidepanel',
    });
  });

  it('injects the content script when extraction is not available and retries', async () => {
    const sendMessage = vi
      .fn()
      .mockRejectedValueOnce(new Error('Receiving end does not exist'))
      .mockResolvedValueOnce({
        success: true,
        data: {
          youtubeId: 'X5pKRuzYG_Y',
          title: 'Test video',
          channelTitle: 'Test Channel',
          publishedAt: '2026-01-01T00:00:00Z',
          durationSeconds: 60,
        },
      });
    const executeScript = vi.fn().mockResolvedValue([]);
    vi.stubGlobal(
      'chrome',
      chromeApi({
        tabs: [{ id: 3, url: 'https://www.youtube.com/watch?v=X5pKRuzYG_Y' }],
        sendMessage,
        executeScript,
      }),
    );

    const result = await loadSavableVideo();
    console.log('INJECT RESULT', result);
    expect(result).toMatchObject({
      ok: true,
      video: { youtubeId: 'X5pKRuzYG_Y', title: 'Test video' },
    });
    expect(executeScript).toHaveBeenCalledWith({
      target: { tabId: 3 },
      files: ['content.js'],
    });
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it('returns an extract-failed result when the page cannot provide metadata', async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      success: false,
      error: 'No video data available',
    });
    vi.stubGlobal(
      'chrome',
      chromeApi({
        tabs: [{ id: 4, url: 'https://www.youtube.com/watch?v=X5pKRuzYG_Y' }],
        sendMessage,
      }),
    );

    await expect(loadSavableVideo()).resolves.toEqual({
      ok: false,
      kind: 'extract-failed',
      message: 'No video data available',
    });
  });

  it('reacts when the active tab changes', () => {
    const activatedAdd = vi.fn();
    const activatedRemove = vi.fn();
    vi.stubGlobal('chrome', {
      tabs: {
        onActivated: { addListener: activatedAdd, removeListener: activatedRemove },
      },
    });

    const callback = vi.fn();
    const unsubscribe = subscribeActiveTab(callback);

    expect(activatedAdd).toHaveBeenCalledTimes(1);
    const listener = activatedAdd.mock.calls[0]?.[0] as () => void;
    listener();
    expect(callback).toHaveBeenCalledTimes(1);

    unsubscribe();
    expect(activatedRemove).toHaveBeenCalledWith(listener);
  });
});
