import type { SummaryDepth } from '../features/settings/preferencesModel';

/**
 * Unsaved-study draft shared between the side panel (chat) and the study
 * preview page. The two live in different documents, so the draft travels via
 * chrome.storage.session (in-memory per browser session, never persisted to
 * disk) under `studyDraft:<key>`. Falls back to a module-level Map when
 * chrome.storage is unavailable (unit tests, jsdom).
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

type StorageArea = {
  get: (keys: string | string[] | null) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (keys: string | string[]) => Promise<void>;
};

type StorageLike = {
  session?: StorageArea;
  local?: StorageArea;
  onChanged?: {
    addListener: (listener: (changes: Record<string, unknown>, area: string) => void) => void;
    removeListener: (listener: (changes: Record<string, unknown>, area: string) => void) => void;
  };
};

const DRAFT_PREFIX = 'studyDraft:';

// In-memory fallback for environments without chrome.storage (tests).
const memoryArea: StorageArea = (() => {
  const map = new Map<string, unknown>();
  return {
    get: async (keys) => {
      if (keys === null) return Object.fromEntries(map);
      const list = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const key of list) if (map.has(key)) out[key] = map.get(key);
      return out;
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) map.set(key, value);
    },
    remove: async (keys) => {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const key of list) map.delete(key);
    },
  };
})();

function storage(): StorageLike | null {
  const candidate = (globalThis as { chrome?: { storage?: StorageLike } }).chrome?.storage;
  if (!candidate) return null;
  // session is preferred (never hits disk); local is the fallback in contexts
  // where session is unavailable.
  return candidate;
}

function area(): { area: StorageArea; areaName: string } {
  const store = storage();
  if (store?.session) return { area: store.session, areaName: 'session' };
  if (store?.local) return { area: store.local, areaName: 'local' };
  return { area: memoryArea, areaName: 'memory' };
}

function draftKey(key: string): string {
  return `${DRAFT_PREFIX}${key}`;
}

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
  const { area: a } = area();
  await a.set({ [draftKey(draft.key)]: { ...draft, updatedAt: Date.now() } });
}

export async function loadStudyDraft(key: string): Promise<StudyDraft | null> {
  const { area: a } = area();
  const result = await a.get(draftKey(key));
  const value = result[draftKey(key)];
  return isDraft(value) ? value : null;
}

export async function updateStudyDraft(key: string, patch: Partial<StudyDraft>): Promise<void> {
  const current = await loadStudyDraft(key);
  if (!current) return;
  await saveStudyDraft({ ...current, ...patch, key, updatedAt: Date.now() });
}

export async function clearStudyDraft(key: string): Promise<void> {
  const { area: a } = area();
  await a.remove(draftKey(key));
}

/** Subscribe to draft changes (any key). Returns an unsubscribe function. */
export function onStudyDraftsChanged(
  handler: (draft: StudyDraft | null, key: string) => void,
): () => void {
  const store = storage();
  if (!store?.onChanged) {
    return () => {};
  }
  const listener = (changes: Record<string, unknown>, areaName: string) => {
    const { areaName: expected } = area();
    if (areaName !== expected) return;
    for (const [rawKey, change] of Object.entries(changes)) {
      if (!rawKey.startsWith(DRAFT_PREFIX)) continue;
      const key = rawKey.slice(DRAFT_PREFIX.length);
      const next = (change as { newValue?: unknown })?.newValue;
      handler(next !== undefined && isDraft(next) ? next : null, key);
    }
  };
  store.onChanged.addListener(listener);
  return () => store.onChanged?.removeListener(listener);
}

export function newStudyDraftKey(): string {
  const cryptoRef = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return cryptoRef?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
