import { bridge } from '../../../shared/bridge/bridge';
import {
  normalizeStudyDetail,
  normalizeStudyList,
  type StudyDetail,
  type StudyDetailPatch,
  type StudyListResponse,
} from '../model';

export type StudiesLoadResult =
  | { ok: true; response: StudyListResponse }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function loadStudies(): Promise<StudiesLoadResult> {
  const result = await bridge.request<unknown>('studies.list');

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    return { ok: true, response: normalizeStudyList(result.data) };
  } catch {
    return { ok: false, kind: 'error', message: 'The studies data was in an unexpected shape.' };
  }
}

export type StudyDetailLoadResult =
  | { ok: true; study: StudyDetail }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function loadStudyDetail(studyId: string): Promise<StudyDetailLoadResult> {
  const result = await bridge.request<unknown>('studies.get', { studyId });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    return { ok: true, study: normalizeStudyDetail(result.data) };
  } catch {
    return { ok: false, kind: 'error', message: 'The study data was in an unexpected shape.' };
  }
}

export type StudyUpdateResult =
  | { ok: true; study: StudyDetail }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export async function updateStudy(
  studyId: string,
  patch: StudyDetailPatch,
): Promise<StudyUpdateResult> {
  const result = await bridge.request<unknown>('studies.update', { studyId, updates: patch });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  try {
    // The handler answers { study: {...} }; tolerate a bare study payload too.
    const data = result.data as { study?: unknown } | null;
    return { ok: true, study: normalizeStudyDetail(data?.study ?? data) };
  } catch {
    return { ok: false, kind: 'error', message: 'The study data was in an unexpected shape.' };
  }
}

export type StudyAiEditResult =
  | { ok: true; content: string }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

/**
 * Non-persisting AI revision of a draft's content: the background returns the
 * revised text only; the caller decides whether to patch the draft with it.
 */
export async function previewStudyAiEdit(
  content: string,
  instruction: string,
): Promise<StudyAiEditResult> {
  const result = await bridge.request<unknown>('preview-study-ai-edit', {
    content,
    instruction,
  });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const data = result.data as { content?: unknown } | null;
  if (typeof data?.content === 'string') {
    return { ok: true, content: data.content };
  }

  return {
    ok: false,
    kind: 'error',
    message: 'The AI-edit response was in an unexpected shape.',
  };
}
