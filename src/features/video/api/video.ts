import { bridge } from '../../../shared/bridge/bridge';
import { normalizeVideoDetail, type VideoDetail, type VideoDetailPatch } from '../model';

export type VideoDetailLoadResult =
  | { ok: true; video: VideoDetail }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function loadVideoDetail(videoId: string): Promise<VideoDetailLoadResult> {
  const result = await bridge.request<unknown>('video.get', { videoId });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    return { ok: true, video: normalizeVideoDetail(result.data) };
  } catch {
    return { ok: false, kind: 'error', message: 'The video data was in an unexpected shape.' };
  }
}

export type VideoDetailUpdateResult =
  | { ok: true; video: VideoDetail }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function updateVideoDetail(
  videoId: string,
  patch: VideoDetailPatch,
): Promise<VideoDetailUpdateResult> {
  const result = await bridge.request<unknown>('video.update', { videoId, patch });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    return { ok: true, video: normalizeVideoDetail(result.data) };
  } catch {
    return {
      ok: false,
      kind: 'error',
      message: 'The updated video data was in an unexpected shape.',
    };
  }
}

export type RegenerateVideoFieldResult =
  | { ok: true; value: string | readonly string[] }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type VideoPreviewNewValues = Partial<
  Record<'summary' | 'category' | 'tags', string | string[]>
>;

export type RegenerateVideoAllCandidate = {
  values: VideoPreviewNewValues;
  errors: Partial<Record<'summary' | 'category' | 'tags', string>>;
};

export type RegenerateVideoAllResult =
  | {
      ok: true;
      newValues: VideoPreviewNewValues;
      errors: Partial<Record<'summary' | 'category' | 'tags', string>>;
    }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function regenerateVideoAllPreview(
  videoId: string,
  instruction: string,
): Promise<RegenerateVideoAllResult> {
  const result = await bridge.request<{
    newValues?: VideoPreviewNewValues;
    errors?: Partial<Record<'summary' | 'category' | 'tags', string>>;
  }>('preview-regenerate-all', {
    videoEntryId: videoId,
    feedback: instruction,
  });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  if (!result.data || typeof result.data !== 'object') {
    return {
      ok: false,
      kind: 'error',
      message: 'The preview regenerate-all response was missing a value.',
    };
  }

  return {
    ok: true,
    newValues: result.data.newValues ?? {},
    errors: result.data.errors ?? {},
  };
}

export async function regenerateVideoFieldPreview(
  videoId: string,
  field: 'summary' | 'category' | 'tags',
  instruction: string,
): Promise<RegenerateVideoFieldResult> {
  const result = await bridge.request<{ newValue?: unknown }>('preview-regenerate-ai-field', {
    videoEntryId: videoId,
    field,
    feedback: instruction,
  });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const value = result.data.newValue;
  if (typeof value === 'string' || Array.isArray(value)) {
    return { ok: true, value };
  }

  return {
    ok: false,
    kind: 'error',
    message: 'The preview regeneration response was missing a value.',
  };
}

export async function aiEditVideoFieldPreview(
  videoId: string,
  field: 'summary' | 'category' | 'tags',
  instruction: string,
): Promise<RegenerateVideoFieldResult> {
  const result = await bridge.request<{ newValue?: unknown }>('preview-ai-edit-field', {
    videoEntryId: videoId,
    field,
    instruction,
  });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const value = result.data.newValue;
  if (typeof value === 'string' || Array.isArray(value)) {
    return { ok: true, value };
  }

  return {
    ok: false,
    kind: 'error',
    message: 'The preview AI-edit response was missing a value.',
  };
}

export async function regenerateVideoField(
  videoId: string,
  field: 'category' | 'tags',
  instruction: string,
): Promise<RegenerateVideoFieldResult> {
  const result = await bridge.request<{ newValue?: unknown }>('regenerate-ai-field', {
    videoEntryId: videoId,
    field,
    feedback: instruction,
  });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const value = result.data.newValue;
  if (typeof value === 'string' || Array.isArray(value)) {
    return { ok: true, value };
  }

  return {
    ok: false,
    kind: 'error',
    message: 'The regeneration response was missing a value.',
  };
}

export type DeleteVideoResult =
  | { ok: true; videoId: string; deleted: boolean }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function deleteVideoDetail(videoId: string): Promise<DeleteVideoResult> {
  const result = await bridge.request<unknown>('video.delete', { videoId });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    const data = result.data;
    if (!isRecord(data) || data.videoId !== videoId || typeof data.deleted !== 'boolean') {
      throw new Error('Invalid delete response');
    }

    return { ok: true, videoId, deleted: data.deleted };
  } catch {
    return {
      ok: false,
      kind: 'error',
      message: 'The delete response was in an unexpected shape.',
    };
  }
}
