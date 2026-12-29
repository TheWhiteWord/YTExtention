import { checkVideoSaved } from '../video/api/savedStatus';

export type SavableVideoTranscriptSegment = {
  start: number;
  end: number;
  text: string;
};

export type SavableVideo = {
  youtubeId: string;
  videoEntryId?: string | null;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  publishedAt: string;
  durationSeconds: number;
  transcript: SavableVideoTranscriptSegment[] | null;
  chapters: readonly unknown[] | null;
  saved?: boolean;
};

export type SavableVideoResult =
  | { ok: true; video: SavableVideo }
  | { ok: false; kind: 'not-youtube'; message: string }
  | { ok: false; kind: 'no-tab'; message: string }
  | { ok: false; kind: 'extract-failed'; message: string }
  | { ok: false; kind: 'unavailable'; message: string };

type ChromeTab = {
  id?: number;
  url?: string;
  active?: boolean;
  lastAccessed?: number;
};

type ChromeScripting = {
  executeScript: (options: { target: { tabId: number }; files: string[] }) => Promise<unknown>;
};

type ChromeApi = {
  tabs: {
    query: (query: TabsQueryOptions) => Promise<ChromeTab[]>;
    sendMessage: (tabId: number, message: unknown) => Promise<unknown>;
    onUpdated?: {
      addListener: (
        listener: (tabId: number, changeInfo: { url?: string; status?: string }) => void,
      ) => void;
      removeListener: (
        listener: (tabId: number, changeInfo: { url?: string; status?: string }) => void,
      ) => void;
    };
    onActivated?: {
      addListener: (listener: () => void) => void;
      removeListener: (listener: () => void) => void;
    };
  };
  scripting?: ChromeScripting;
};

type TabsQueryOptions = {
  active?: boolean;
  currentWindow?: boolean;
  lastFocusedWindow?: boolean;
  url?: string | string[];
};

function getChromeApi(): ChromeApi | null {
  const candidate = (globalThis as { chrome?: Partial<ChromeApi> }).chrome;
  if (!candidate?.tabs) return null;
  return candidate as ChromeApi;
}

function isYouTubeWatchUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      (parsed.hostname === 'www.youtube.com' || parsed.hostname === 'youtube.com') &&
      parsed.pathname === '/watch' &&
      parsed.searchParams.has('v')
    );
  } catch {
    return /youtube\.com\/watch\?.*[?&]v=/.test(url);
  }
}

function normalizeTranscript(value: unknown): SavableVideoTranscriptSegment[] | null {
  if (!Array.isArray(value)) return null;

  return value
    .map((segment) => {
      if (typeof segment !== 'object' || segment === null) return null;
      const candidate = segment as Record<string, unknown>;
      const start = Number(candidate.start);
      const end = Number(candidate.end);
      const text = typeof candidate.text === 'string' ? candidate.text : '';
      if (!Number.isFinite(start) || !Number.isFinite(end) || typeof text !== 'string') {
        return null;
      }
      return { start, end, text };
    })
    .filter((segment): segment is SavableVideoTranscriptSegment => segment !== null);
}

function normalizeChapters(value: unknown): readonly unknown[] | null {
  return Array.isArray(value) ? value : null;
}

function normalizeMetadata(data: Record<string, unknown>): SavableVideo {
  const youtubeId = typeof data.youtubeId === 'string' ? data.youtubeId : '';
  const title = typeof data.title === 'string' ? data.title : '';
  const channelName =
    typeof data.channelTitle === 'string' && data.channelTitle.trim()
      ? data.channelTitle
      : typeof data.channelName === 'string' && data.channelName.trim()
        ? data.channelName
        : 'Unknown channel';
  const thumbnailUrl =
    typeof data.thumbnailUrl === 'string' && data.thumbnailUrl
      ? data.thumbnailUrl
      : `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
  const publishedAt =
    typeof data.publishedAt === 'string' && data.publishedAt
      ? data.publishedAt
      : new Date().toISOString();
  const durationSeconds =
    typeof data.durationSeconds === 'number' && Number.isFinite(data.durationSeconds)
      ? data.durationSeconds
      : Number(data.durationSeconds) || 0;

  return {
    youtubeId,
    title,
    channelName,
    thumbnailUrl,
    publishedAt,
    durationSeconds,
    transcript: normalizeTranscript(data.transcript),
    chapters: normalizeChapters(data.chapters),
  };
}

async function extractFromTab(tabId: number): Promise<SavableVideoResult> {
  try {
    const response = await getChromeApi()!.tabs.sendMessage(tabId, {
      kind: 'extract-video-metadata',
      payload: {
        includeTranscript: false,
        includeChapters: false,
        timestamp: new Date().toISOString(),
      },
    });

    if (!response || typeof response !== 'object') {
      return { ok: false, kind: 'extract-failed', message: 'The video page did not respond.' };
    }

    const result = response as { success?: boolean; data?: unknown; error?: string };
    if (!result.success || !result.data || typeof result.data !== 'object') {
      return {
        ok: false,
        kind: 'extract-failed',
        message: result.error ?? 'Could not read the video information.',
      };
    }

    const video = normalizeMetadata(result.data as Record<string, unknown>);
    if (!video.youtubeId || !video.title) {
      return {
        ok: false,
        kind: 'extract-failed',
        message: 'The video page did not provide enough information.',
      };
    }

    return { ok: true, video };
  } catch (error) {
    return {
      ok: false,
      kind: 'extract-failed',
      message: error instanceof Error ? error.message : 'Could not read the video information.',
    };
  }
}

async function ensureContentScript(tabId: number): Promise<boolean> {
  const chromeApi = getChromeApi();
  if (!chromeApi?.scripting) return false;

  try {
    await chromeApi.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    return true;
  } catch {
    return false;
  }
}

async function getActiveTabs(chromeApi: ChromeApi): Promise<ChromeTab[] | null> {
  try {
    return await chromeApi.tabs.query({ active: true, currentWindow: true });
  } catch {
    return null;
  }
}

async function getSavableTab(chromeApi: ChromeApi): Promise<ChromeTab | null> {
  const tabs = await getActiveTabs(chromeApi);
  const active = tabs?.[0];

  // The active tab is the only source of truth. Never fall back to another
  // YouTube tab in the window: if the user switched away from a video, the
  // panel should show that the current tab isn't savable instead of silently
  // following the stale tab.
  return active ?? null;
}

export async function loadSavableVideo(): Promise<SavableVideoResult> {
  const chromeApi = getChromeApi();
  if (!chromeApi) {
    return {
      ok: false,
      kind: 'unavailable',
      message: 'The extension context is not available.',
    };
  }

  const tab = await getSavableTab(chromeApi);
  if (!tab?.id) {
    return { ok: false, kind: 'no-tab', message: 'No active tab was found.' };
  }

  if (!isYouTubeWatchUrl(tab.url)) {
    return {
      ok: false,
      kind: 'not-youtube',
      message: 'Open a YouTube video page to see its information and save it.',
    };
  }

  let result = await extractFromTab(tab.id);
  if (!result.ok && result.kind === 'extract-failed') {
    const injected = await ensureContentScript(tab.id);
    if (injected) {
      result = await extractFromTab(tab.id);
    }
  }

  if (result.ok) {
    const status = await checkVideoSaved(result.video.youtubeId);
    if (!status.ok) {
      return { ok: false, kind: 'unavailable', message: status.message };
    }
    result.video.saved = status.saved;
    if (status.entryId) {
      result.video.videoEntryId = status.entryId;
    }
  }

  return result;
}

export function subscribeActiveTab(callback: () => void): () => void {
  const chromeApi = getChromeApi();
  const onUpdated = chromeApi?.tabs?.onUpdated;
  const onActivated = chromeApi?.tabs?.onActivated;
  if (!onUpdated && !onActivated) return () => {};

  const refreshIfActive = async (tabId?: number) => {
    if (tabId === undefined) {
      callback();
      return;
    }

    try {
      const active = (await getActiveTabs(chromeApi!))?.[0];
      if (active?.id === tabId) callback();
    } catch {
      callback();
    }
  };

  const updatedListener = (tabId: number, changeInfo: { url?: string; status?: string }) => {
    if (changeInfo.url || changeInfo.status === 'complete') {
      void refreshIfActive(tabId);
    }
  };
  const activatedListener = () => callback();

  onUpdated?.addListener(updatedListener);
  onActivated?.addListener(activatedListener);

  return () => {
    onUpdated?.removeListener(updatedListener);
    onActivated?.removeListener(activatedListener);
  };
}

export async function fetchSavableTranscript(
  youtubeId: string,
): Promise<SavableVideoTranscriptSegment[] | null> {
  const chromeApi = getChromeApi();
  if (!chromeApi) return null;

  try {
    const [tab] = await chromeApi.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return null;

    const response = (await chromeApi.tabs.sendMessage(tab.id, {
      kind: 'fetch-transcript-inpage',
      payload: { videoId: youtubeId },
    })) as { success?: boolean; data?: { segments?: unknown } } | null;

    if (!response?.success || !response.data?.segments) return null;
    return normalizeTranscript(response.data.segments);
  } catch {
    return null;
  }
}
