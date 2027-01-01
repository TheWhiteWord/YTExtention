import type { SummaryDepth } from '../features/settings/preferencesModel';
import { draftGet, draftGetPolled, draftRemove, draftSet, watchDrafts } from './draftStorage';

/**
 * Unsaved-study draft shared between the side panel (chat) and the study
 * preview page. The two live in different documents, so the draft travels via
 * chrome.storage.session (in-memory per browser session, never persisted to
 * disk) under `studyDraft:<key>` — routed through the background when this
 * context has no direct session access (see draftStorage.ts). Falls back to
 * a module-level Map when chrome.* is unavailable (unit tests, jsdom).
 */

export type StudyDraftState = 'open' | 'saved' | 'dismissed';

export type StudyDraft = {
  key: string;
  title: string;
  content: string;
  /** Entry UUIDs or youtubeIds of the sources the study was generated from. */
  sourceIds: string[];
  mode: 'analyze' | 'compare' | 'gaps';
  depth: SummaryDepth;
  /** Original agent command string, used verbatim by Regenerate. */
  command: string;
  state: StudyDraftState;
  /** Set when state === 'saved'. */
  studyId?: string;
  /** Last instructions the user gave to Regenerate. */
  instructions?: string;
  /** The agent result's own tags/category; the preview's save forwards them. */
  tags?: string[] | undefined;
  category?: string | null | undefined;
  updatedAt: number;
};

const SCOPE = 'studyDraft' as const;

function isDraft(value: unknown): value is StudyDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Record<string, unknown>;
  // tags/category are optional, but shape-checked when present so the guard
  // stays honest about the StudyDraft type.
  const tagsOk =
    draft.tags === undefined ||
    (Array.isArray(draft.tags) && draft.tags.every((tag) => typeof tag === 'string'));
  const categoryOk =
    draft.category === undefined || draft.category === null || typeof draft.category === 'string';
  return (
    typeof draft.key === 'string' &&
    typeof draft.title === 'string' &&
    typeof draft.content === 'string' &&
    Array.isArray(draft.sourceIds) &&
    typeof draft.command === 'string' &&
    (draft.state === 'open' || draft.state === 'saved' || draft.state === 'dismissed') &&
    tagsOk &&
    categoryOk
  );
}

export async function saveStudyDraft(draft: StudyDraft): Promise<void> {
  await draftSet(SCOPE, draft.key, { ...draft, updatedAt: Date.now() });
}

export async function loadStudyDraft(key: string): Promise<StudyDraft | null> {
  const value = await draftGet(SCOPE, key);
  return isDraft(value) ? value : null;
}

/** Like loadStudyDraft, but retries briefly — the preview tab can open before the write lands. */
export async function loadStudyDraftPolled(key: string): Promise<StudyDraft | null> {
  const value = await draftGetPolled(SCOPE, key);
  return isDraft(value) ? value : null;
}

export async function updateStudyDraft(key: string, patch: Partial<StudyDraft>): Promise<void> {
  const current = await loadStudyDraft(key);
  if (!current) return;
  await saveStudyDraft({ ...current, ...patch, key, updatedAt: Date.now() });
}

export async function clearStudyDraft(key: string): Promise<void> {
  await draftRemove(SCOPE, key);
}

/** Subscribe to draft changes (any key). Returns an unsubscribe function. */
export function onStudyDraftsChanged(
  handler: (draft: StudyDraft | null, key: string) => void,
): () => void {
  return watchDrafts(SCOPE, (value, key) => {
    handler(value !== undefined && isDraft(value) ? value : null, key);
  });
}

export function newStudyDraftKey(): string {
  const cryptoRef = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return cryptoRef?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
