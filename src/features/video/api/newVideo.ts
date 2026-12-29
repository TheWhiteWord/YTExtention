import { bridge } from '../../../shared/bridge/bridge';
import { normalizeVideoDetail, type VideoDetail } from '../model';
import type { VideoDraft } from '../../preview/session';
import type { SavableVideo, SavableVideoTranscriptSegment } from '../../chat/savableVideo';

export type NewVideoSavePayload = {
  metadata: {
    youtubeId: string;
    canonicalUrl: string;
    title: string;
    channelTitle: string;
    publishedAt: string;
    durationSeconds: number;
    thumbnailUrl: string;
    transcript: SavableVideoTranscriptSegment[] | null;
    chapters: readonly unknown[] | null;
  };
  userInputs: {
    collections: string[];
    tags: string[];
    notes: string;
  };
  aiInsights: {
    summary: string | null;
    sections: null;
    suggestedCategory: string | null;
    generatedTags: string[];
    directionalSummaries: Record<string, string | null>;
    confidence: number;
    processingStatus: 'complete' | 'offline';
    lastProcessed: string | null;
    ollamaModel: null;
    promptVersion: null;
    errorMessage: null;
  };
};

export type NewVideoSaveResult =
  | { ok: true; video: VideoDetail }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

const DIRECTIONAL_SUMMARIES = {
  technical: null,
  educational: null,
  business: null,
  research: null,
  personal: null,
  creative: null,
};

export function buildNewVideoSaveData(
  metadata: SavableVideo,
  draft: VideoDraft,
): NewVideoSavePayload {
  if (draft.collectionIds.length === 0) {
    throw new Error('Choose a collection before saving this video.');
  }

  return {
    metadata: {
      youtubeId: metadata.youtubeId,
      canonicalUrl: `https://www.youtube.com/watch?v=${metadata.youtubeId}`,
      title: draft.title,
      channelTitle: metadata.channelName,
      publishedAt: metadata.publishedAt || new Date().toISOString(),
      durationSeconds: metadata.durationSeconds,
      thumbnailUrl: metadata.thumbnailUrl,
      transcript: metadata.transcript,
      chapters: metadata.chapters,
    },
    userInputs: {
      collections: [...draft.collectionIds],
      tags: [...draft.tags],
      notes: draft.notes ?? '',
    },
    aiInsights: {
      summary: draft.summary,
      sections: null,
      suggestedCategory: draft.category,
      generatedTags: [...draft.tags],
      directionalSummaries: { ...DIRECTIONAL_SUMMARIES },
      confidence: 0,
      processingStatus: draft.summary ? 'complete' : 'offline',
      lastProcessed: draft.summary ? new Date().toISOString() : null,
      ollamaModel: null,
      promptVersion: null,
      errorMessage: null,
    },
  };
}

export async function saveNewVideo(payload: NewVideoSavePayload): Promise<NewVideoSaveResult> {
  const result = await bridge.request<{ entry?: unknown; success?: boolean }>(
    'save-video',
    payload,
  );

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const entry = result.data?.entry;
  if (!entry) {
    return {
      ok: false,
      kind: 'error',
      message: 'The save response did not include the new video.',
    };
  }

  try {
    return { ok: true, video: normalizeVideoDetail(entry) };
  } catch {
    return {
      ok: false,
      kind: 'error',
      message: 'The saved video was in an unexpected shape.',
    };
  }
}
