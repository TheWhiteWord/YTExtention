/**
 * Shared storage backend for unsaved drafts (studyDraft / videoDraft records).
 *
 * Drafts are session-scoped by design — they must never hit disk — so the
 * preferred area is chrome.storage.session. Some extension contexts (notably
 * the side panel on certain Chrome builds) have no direct access to the
 * session area; there, reads and writes are routed through the background
 * service worker ('draft.write' / 'draft.read'), which always has session
 * access and is therefore visible to every other extension context (extension
 * tabs included). Without chrome.* at all (unit tests) an in-memory area is
 * used, which is per-context and never shared.
 */

export type DraftScope = 'studyDraft' | 'videoDraft';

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

type ChromeLike = {
  storage?: StorageLike;
  runtime?: {
    sendMessage?: (message: unknown) => Promise<unknown>;
  };
};

function chromeRef(): ChromeLike | null {
  return (globalThis as { chrome?: ChromeLike }).chrome ?? null;
}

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

/**
 * The area this context can use directly. Session is preferred (never hits
 * disk); local is only a fallback for contexts without session access — and
 * in that case the background bridge below is tried FIRST, so the local write
 * is a last resort, not the primary store.
 */
function directArea(): { area: StorageArea; areaName: string } {
  const store = chromeRef()?.storage;
  if (store?.session) return { area: store.session, areaName: 'session' };
  if (store?.local) return { area: store.local, areaName: 'local' };
  return { area: memoryArea, areaName: 'memory' };
}

function storageKey(scope: DraftScope, key: string): string {
  return `${scope}:${key}`;
}

function bridgeAvailable(): boolean {
  return typeof chromeRef()?.runtime?.sendMessage === 'function';
}

async function bridgeRequest(
  kind: 'draft.write' | 'draft.read',
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; value?: unknown } | null> {
  const send = chromeRef()?.runtime?.sendMessage;
  if (typeof send !== 'function') return null;
  try {
    const response = (await send({ kind, payload })) as
      { success?: boolean; data?: { value?: unknown } } | undefined;
    if (!response?.success) return { ok: false };
    return { ok: true, value: response.data?.value };
  } catch {
    return null;
  }
}

/**
 * Drafts are plain JSON by design. Values coming from Svelte $state are proxies,
 * which chrome.storage / runtime.sendMessage cannot structured-clone, so
 * writes are normalized through a JSON round-trip first (reads through a
 * proxy stringify normally). Anything non-serializable falls back to raw.
 */
function toPlain(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

export async function draftSet(scope: DraftScope, key: string, value: unknown): Promise<void> {
  const fullKey = storageKey(scope, key);
  const plain = toPlain(value);
  const { area, areaName } = directArea();
  if (areaName === 'session') {
    await area.set({ [fullKey]: plain });
    return;
  }
  // Contexts without session access (e.g. some side-panel builds) route the
  // write through the background, which shares the session area with tabs.
  if (bridgeAvailable()) {
    const viaBridge = await bridgeRequest('draft.write', { scope, key, value: plain });
    if (viaBridge?.ok) return;
  }
  await area.set({ [fullKey]: plain });
}

export async function draftGet(scope: DraftScope, key: string): Promise<unknown> {
  const fullKey = storageKey(scope, key);
  const { area, areaName } = directArea();
  if (areaName === 'session') {
    return (await area.get(fullKey))[fullKey];
  }
  if (bridgeAvailable()) {
    const viaBridge = await bridgeRequest('draft.read', { scope, key });
    if (viaBridge) return viaBridge.value ?? null;
  }
  return (await area.get(fullKey))[fullKey];
}

export async function draftRemove(scope: DraftScope, key: string): Promise<void> {
  const fullKey = storageKey(scope, key);
  const { area, areaName } = directArea();
  if (areaName === 'session') {
    await area.remove(fullKey);
    return;
  }
  await area.remove(fullKey);
}

/**
 * Subscribe to draft changes for a scope. Matches the key prefix in ANY
 * storage area: the background bridge writes land in 'session' even for
 * contexts whose own direct area is 'local', so filtering by area name would
 * silently drop those events.
 */
export function watchDrafts(
  scope: DraftScope,
  handler: (value: unknown, key: string) => void,
): () => void {
  const onChanged = chromeRef()?.storage?.onChanged;
  if (!onChanged) return () => {};
  const prefix = `${scope}:`;
  const listener = (changes: Record<string, unknown>) => {
    for (const [rawKey, change] of Object.entries(changes)) {
      if (!rawKey.startsWith(prefix)) continue;
      const key = rawKey.slice(prefix.length);
      const next = (change as { newValue?: unknown })?.newValue;
      handler(next, key);
    }
  };
  onChanged.addListener(listener);
  return () => onChanged.removeListener(listener);
}

/**
 * Load a draft, retrying briefly. The preview page opens in a new tab right
 * after the panel writes the draft; on builds where that write lands via the
 * background bridge, a single immediate read can race the write, so poll a
 * few times before giving up.
 */
export async function draftGetPolled(
  scope: DraftScope,
  key: string,
  attempts = 8,
  intervalMs = 250,
): Promise<unknown> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const value = await draftGet(scope, key);
    if (value !== undefined && value !== null) return value;
    if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return null;
}
