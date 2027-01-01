import type { SavableVideo } from '../features/chat/savableVideo';
import type { VideoDraft as VideoDraftFields } from '../features/preview/session';
import type { NewVideoSection } from '../features/video/api/newVideo';
import type { SummaryDepth } from '../features/settings/preferencesModel';
import { draftGet, draftGetPolled, draftRemove, draftSet, watchDrafts } from './draftStorage';

/**
 * Unsaved-video draft shared between the side panel (Save tab) and the video
 * preview page (dist/video.html?draft=<key>). The two live in different
 * documents, so the draft travels via chrome.storage.session (in-memory per
 * browser session, never persisted to disk) under `videoDraft:<key>` — routed
 * through the background when this context has no direct session access (see
 * draftStorage.ts). Falls back to a module-level Map when chrome.* is
 * unavailable (unit tests).
 */

export type VideoDraftState = 'open' | 'saved' | 'dismissed';

/**
 * The pre-save decisions made on the Save-tab autodetect card. `direction`
 * null means "no direction"; both depth and direction steer the initial
 * generation (threaded into the summarizer as a directive).
 */
export type VideoSaveOptions = {
  collectionId: string | null;
  depth: SummaryDepth;
  direction: string | null;
  instructions: string;
};

export type VideoDraft = {
  key: string;
  /** Extracted page metadata; the transcript is filled in by generation. */
  metadata: SavableVideo;
  transcript: SavableVideo['transcript'];
  /** RS sections artifact from the summary pipeline (L2 embeddings substrate). */
  sections: readonly NewVideoSection[] | null;
  /** Editable fields, same shape as the preview session draft. */
  draft: VideoDraftFields;
  /** The pre-save decisions that produced this draft. */
  options: VideoSaveOptions;
  state: VideoDraftState;
  /** Set when state === 'saved'. */
  savedEntryId?: string;
  updatedAt: number;
};

const SCOPE = 'videoDraft' as const;

function isDraft(value: unknown): value is VideoDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Record<string, unknown>;
  const options = draft.options as Record<string, unknown> | undefined;
  const fields = draft.draft as Record<string, unknown> | undefined;
  return (
    typeof draft.key === 'string' &&
    typeof draft.metadata === 'object' &&
    draft.metadata !== null &&
    typeof fields === 'object' &&
    fields !== null &&
    typeof options === 'object' &&
    options !== null &&
    (draft.state === 'open' || draft.state === 'saved' || draft.state === 'dismissed')
  );
}

export async function saveVideoDraft(draft: VideoDraft): Promise<void> {
  await draftSet(SCOPE, draft.key, { ...draft, updatedAt: Date.now() });
}

export async function loadVideoDraft(key: string): Promise<VideoDraft | null> {
  const value = await draftGet(SCOPE, key);
  if (!isDraft(value)) return null;
  // Sanitize at the storage boundary: sections must be an array or null, or
  // consumers spreading it would crash (e.g. [...draft.sections] on save).
  return { ...value, sections: Array.isArray(value.sections) ? value.sections : null };
}

/** Like loadVideoDraft, but retries briefly — the preview tab can open before the write lands. */
export async function loadVideoDraftPolled(key: string): Promise<VideoDraft | null> {
  const value = await draftGetPolled(SCOPE, key);
  return isDraft(value) ? value : null;
}

export async function updateVideoDraft(key: string, patch: Partial<VideoDraft>): Promise<void> {
  const current = await loadVideoDraft(key);
  if (!current) return;
  await saveVideoDraft({ ...current, ...patch, key, updatedAt: Date.now() });
}

export async function clearVideoDraft(key: string): Promise<void> {
  await draftRemove(SCOPE, key);
}

/** Subscribe to draft changes (any key). Returns an unsubscribe function. */
export function onVideoDraftsChanged(
  handler: (draft: VideoDraft | null, key: string) => void,
): () => void {
  return watchDrafts(SCOPE, (value, key) => {
    handler(value !== undefined && isDraft(value) ? value : null, key);
  });
}

export function newVideoDraftKey(): string {
  const cryptoRef = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return cryptoRef?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
