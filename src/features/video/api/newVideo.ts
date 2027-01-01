import { bridge } from '../../../shared/bridge/bridge';
import { normalizeVideoDetail, type VideoDetail } from '../model';
import type { VideoDraft } from '../../preview/session';
import type { SavableVideo, SavableVideoTranscriptSegment } from '../../chat/savableVideo';

/**
 * One RS leaf from the summarizer (buildSectionsArtifact shape), normalized to
 * the field names PreviewDataTransformer reads on the save path. `text` is the
 * embedding substrate, so leaves without it are dropped during normalization.
 */
export type NewVideoSection = {
  chapterTitle: string | null;
  chapterIndex: number | null;
  title: string | null;
  text: string;
  entities: string[];
  keyPoints: string[];
  segStart?: number;
  segEnd?: number;
};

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
    sections: NewVideoSection[] | null;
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
  sections: readonly NewVideoSection[] | null;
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

export type NewVideoAiEditResult =
  | { ok: true; content: string }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

/**
 * The pre-save decisions from the Save-tab autodetect card. Each field is
 * optional on the wire: blank values are dropped so the backend falls back to
 * its own defaults.
 */
export type NewVideoGenerationOptions = {
  depth?: string;
  direction?: string | null;
  instructions?: string;
};

const DIRECTIONAL_SUMMARIES = {
  technical: null,
  educational: null,
  business: null,
  research: null,
  personal: null,
  creative: null,
};

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Drop blank option fields so the backend applies its own defaults for
 * anything the Save-tab card left unset. Returns undefined when nothing is
 * left, so the payload omits the key entirely.
 */
function normalizeGenerationOptions(
  options?: NewVideoGenerationOptions,
): Record<string, string> | undefined {
  if (!options) return undefined;
  const normalized: Record<string, string> = {};
  if (options.depth?.trim()) normalized.depth = options.depth.trim();
  if (options.direction?.trim()) normalized.direction = options.direction.trim();
  if (options.instructions?.trim()) normalized.instructions = options.instructions.trim();
  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

/**
 * Coerce the raw bridge sections into NewVideoSection leaves. Null when the
 * backend sent no array; leaves without non-empty text are dropped because the
 * L2 embedding pass keys off section.text.
 */
function normalizeSections(raw: unknown): readonly NewVideoSection[] | null {
  if (!Array.isArray(raw)) return null;

  const sections: NewVideoSection[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    const text = typeof record.text === 'string' ? record.text : '';
    if (!text.trim()) continue;

    const section: NewVideoSection = {
      chapterTitle: asStringOrNull(record.chapterTitle),
      chapterIndex: typeof record.chapterIndex === 'number' ? record.chapterIndex : null,
      title: asStringOrNull(record.title),
      text,
      entities: asStringArray(record.entities),
      keyPoints: asStringArray(record.keyPoints),
    };
    const segStart = asFiniteNumber(record.segStart);
    const segEnd = asFiniteNumber(record.segEnd);
    if (segStart !== undefined) section.segStart = segStart;
    if (segEnd !== undefined) section.segEnd = segEnd;
    sections.push(section);
  }
  return sections;
}

export function buildNewVideoSaveData(
  metadata: SavableVideo,
  draft: VideoDraft,
  sections: readonly NewVideoSection[] | null = null,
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
      sections: Array.isArray(sections) ? [...sections] : null,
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
  options?: NewVideoGenerationOptions,
): Promise<NewVideoInsightsResult> {
  const normalizedOptions = normalizeGenerationOptions(options);
  const result = await bridge.request<{
    insights?: {
      summary?: string | null;
      suggestedCategoryName?: string | null;
      suggestedTagNames?: string[] | null;
      sections?: unknown;
    };
    transcript?: SavableVideo['transcript'];
    error?: string;
  }>('generate-preview-insights', {
    videoMetadata: metadata,
    ...(normalizedOptions ? { options: normalizedOptions } : {}),
  });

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
      sections: normalizeSections(insights.sections),
    },
    transcript: result.data?.transcript ?? null,
  };
}

/**
 * AI edit of an arbitrary content block (the draft page's per-field AI edit).
 * Same result union as saveNewVideo; the edited text rides on data.content.
 */
export async function previewVideoAiEdit(
  content: string,
  instruction: string,
): Promise<NewVideoAiEditResult> {
  const result = await bridge.request<{ content?: unknown; error?: string }>(
    'preview-video-ai-edit',
    { content, instruction },
  );

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const edited = result.data?.content;
  if (typeof edited !== 'string' || !edited.trim()) {
    return {
      ok: false,
      kind: 'error',
      message: result.data?.error ?? 'The AI edit response did not include content.',
    };
  }
  return { ok: true, content: edited };
}

/**
 * AI progress for the new-entry preview streams in as bridge stage events
 * while generate-preview-insights runs; forward only the 'ai' stream's labels
 * so the loading overlay can show each stage as it happens.
 */
export function subscribeAiProgress(handler: (label: string) => void): () => void {
  return bridge.subscribeEvents((event) => {
    if (event.type === 'stage' && event.id === 'ai') {
      handler(event.label);
    }
  });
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
  options?: NewVideoGenerationOptions,
): Promise<NewVideoRegenerateAllResult> {
  const normalizedOptions = normalizeGenerationOptions(options);
  const result = await bridge.request<{
    success?: boolean;
    newValues?: Record<string, string | string[] | null>;
    errors?: Record<string, string>;
    error?: string;
  }>('preview-regenerate-new-all', {
    metadata,
    feedback: instruction,
    ...(normalizedOptions ? { options: normalizedOptions } : {}),
  });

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
