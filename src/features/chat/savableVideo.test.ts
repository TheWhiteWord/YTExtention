import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSavableVideo } from './savableVideo';

type Tab = { id: number; url: string };

function chromeApi(options: {
  tabs: Tab[];
  sendMessage: ReturnType<typeof vi.fn>;
  executeScript?: ReturnType<typeof vi.fn>;
}) {
  return {
    tabs: {
      query: vi.fn().mockResolvedValue(options.tabs),
      sendMessage: options.sendMessage,
    },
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

  it('falls back to the single YouTube watch tab when the active tab is the side panel', async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      success: true,
      data: {
        youtubeId: 'X5pKRuzYG_Y',
        title: 'Fallback YouTube video',
        channelTitle: 'Test Channel',
        publishedAt: '2026-01-01T00:00:00Z',
        durationSeconds: 60,
        transcript: [],
        chapters: [],
      },
    });
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ id: 9, url: 'chrome-extension://test/sidepanel.html' }])
      .mockResolvedValueOnce([
        { id: 7, url: 'https://www.youtube.com/watch?v=X5pKRuzYG_Y', active: false },
      ]);

    vi.stubGlobal('chrome', { tabs: { query, sendMessage } });

    await expect(loadSavableVideo()).resolves.toMatchObject({
      ok: true,
      video: { youtubeId: 'X5pKRuzYG_Y', title: 'Fallback YouTube video' },
    });
    expect(query).toHaveBeenNthCalledWith(2, { url: 'https://www.youtube.com/watch*' });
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
        transcript: [
          { start: 0, end: 5, text: 'Hello.' },
          { start: 5, end: 9, text: 'World.' },
        ],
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
        transcript: [
          { start: 0, end: 5, text: 'Hello.' },
          { start: 5, end: 9, text: 'World.' },
        ],
        chapters: [],
      },
    });
    expect(sendMessage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        kind: 'extract-video-metadata',
        payload: expect.objectContaining({ includeTranscript: true }),
      }),
    );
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
});
