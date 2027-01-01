import type { SavableVideo } from '../features/chat/savableVideo';
import type { VideoDraft as VideoDraftFields } from '../features/preview/session';
import type { NewVideoSection } from '../features/video/api/newVideo';
import type { SummaryDepth } from '../features/settings/preferencesModel';

/**
 * Unsaved-video draft shared between the side panel (Save tab) and the video
 * preview page (dist/video.html?draft=<key>). The two live in different
 * documents, so the draft travels via chrome.storage.session (in-memory per
 * browser session, never persisted to disk) under `videoDraft:<key>`. Falls
 * back to a module-level Map when chrome.storage is unavailable (unit tests).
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

const DRAFT_PREFIX = 'videoDraft:';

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
  const { area: a } = area();
  await a.set({ [draftKey(draft.key)]: { ...draft, updatedAt: Date.now() } });
}

export async function loadVideoDraft(key: string): Promise<VideoDraft | null> {
  const { area: a } = area();
  const result = await a.get(draftKey(key));
  const value = result[draftKey(key)];
  return isDraft(value) ? value : null;
}

export async function updateVideoDraft(key: string, patch: Partial<VideoDraft>): Promise<void> {
  const current = await loadVideoDraft(key);
  if (!current) return;
  await saveVideoDraft({ ...current, ...patch, key, updatedAt: Date.now() });
}

export async function clearVideoDraft(key: string): Promise<void> {
  const { area: a } = area();
  await a.remove(draftKey(key));
}

/** Subscribe to draft changes (any key). Returns an unsubscribe function. */
export function onVideoDraftsChanged(
  handler: (draft: VideoDraft | null, key: string) => void,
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

export function newVideoDraftKey(): string {
  const cryptoRef = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return cryptoRef?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
