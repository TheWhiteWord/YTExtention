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

export type NewVideoInsights = {
  summary: string | null;
  category: string | null;
  tags: string[];
};

export type NewVideoInsightsResult =
  | {
      ok: true;
      insights: NewVideoInsights;
      transcript: SavableVideo['transcript'];
    }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type NewVideoRegenerateResult =
  | { ok: true; value: string | string[] }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type NewVideoRegenerateAllResult =
  | {
      ok: true;
      newValues: Partial<Record<'summary' | 'category' | 'tags', string | string[]>>;
      errors: Partial<Record<'summary' | 'category' | 'tags', string>>;
    }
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
  const result = await bridge.request<{
    entry?: unknown;
    video?: unknown;
    success?: boolean;
  }>('save-video', payload);

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const entry = result.data?.entry ?? result.data?.video;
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

export async function generateVideoInsights(
  metadata: SavableVideo,
): Promise<NewVideoInsightsResult> {
  const result = await bridge.request<{
    insights?: {
      summary?: string | null;
      suggestedCategoryName?: string | null;
      suggestedTagNames?: string[] | null;
    };
    transcript?: SavableVideo['transcript'];
    error?: string;
  }>('generate-preview-insights', { videoMetadata: metadata });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const insights = result.data?.insights;
  if (!insights) {
    return {
      ok: false,
      kind: 'error',
      message: result.data?.error ?? 'Insight generation failed.',
    };
  }
  return {
    ok: true,
    insights: {
      summary:
        typeof insights.summary === 'string' && insights.summary.trim() ? insights.summary : null,
      category:
        typeof insights.suggestedCategoryName === 'string' && insights.suggestedCategoryName.trim()
          ? insights.suggestedCategoryName
          : null,
      tags: Array.isArray(insights.suggestedTagNames)
        ? insights.suggestedTagNames.filter(
            (tag): tag is string => typeof tag === 'string' && tag.trim().length > 0,
          )
        : [],
    },
    transcript: result.data?.transcript ?? null,
  };
}

export async function fetchNewVideoTranscript(
  youtubeId: string,
): Promise<SavableVideo['transcript']> {
  const result = await bridge.request<{ transcript?: SavableVideo['transcript'] }>(
    'get-transcript',
    { youtubeId },
  );

  if (!result.ok) return null;
  return Array.isArray(result.data?.transcript) ? result.data.transcript : null;
}

export async function regenerateNewVideoFieldPreview(
  metadata: SavableVideo,
  field: 'summary' | 'category' | 'tags',
  instruction: string,
): Promise<NewVideoRegenerateResult> {
  const result = await bridge.request<{
    success?: boolean;
    newValue?: string | string[] | null;
    error?: string;
  }>('preview-regenerate-new-field', { metadata, field, feedback: instruction });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const value = result.data?.newValue;
  if (value == null) {
    return {
      ok: false,
      kind: 'error',
      message: 'New-entry regeneration returned no value.',
    };
  }

  return { ok: true, value };
}

export async function regenerateNewVideoAllPreview(
  metadata: SavableVideo,
  instruction: string,
): Promise<NewVideoRegenerateAllResult> {
  const result = await bridge.request<{
    success?: boolean;
    newValues?: Record<string, string | string[] | null>;
    errors?: Record<string, string>;
    error?: string;
  }>('preview-regenerate-new-all', { metadata, feedback: instruction });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  return {
    ok: true,
    newValues: (result.data?.newValues ?? {}) as Partial<
      Record<'summary' | 'category' | 'tags', string | string[]>
    >,
    errors: (result.data?.errors ?? {}) as Partial<Record<'summary' | 'category' | 'tags', string>>,
  };
}
