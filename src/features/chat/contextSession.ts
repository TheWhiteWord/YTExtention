import type { ChatSource } from './chatModel';
import type { SummaryDepth } from '../settings/preferencesModel';

// Thin context refs, per the locked design: the backend resolves full material
// by id, so cards only carry what a drop or mention needs to identify them.
export type ContextItemType = 'video' | 'study';

export type ContextItem = {
  type: ContextItemType;
  id: string;
  title: string;
  thumbnail?: string;
};

// Native same-document DnD payload type for context refs. Cross-document drags
// (library page -> side panel) need the storage.session bridge (phase 4).
export const CONTEXT_MIME = 'application/x-shelf-context';

// Structural drag shapes: the eslint globals for .svelte files do not include
// the DOM DragEvent/DataTransfer names, so components type what they read here.
export type ContextDataTransfer = {
  types: readonly string[];
  getData: (type: string) => string;
  setData: (type: string, data: string) => void;
  dropEffect?: string;
  effectAllowed?: string;
};

export type ContextDragEvent = Event & { dataTransfer?: ContextDataTransfer | null };

export function serializeContextItem(item: ContextItem): string {
  return JSON.stringify({
    type: item.type,
    id: item.id,
    title: item.title,
    ...(item.thumbnail ? { thumbnail: item.thumbnail } : {}),
  });
}

// Drag payloads are untrusted (any document can set them); validate defensively
// and drop anything that is not a usable thin ref.
export function parseContextPayload(raw: string | null | undefined): ContextItem | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as Record<string, unknown>;
  if (record.type !== 'video' && record.type !== 'study') return null;
  if (typeof record.id !== 'string' || record.id.trim().length === 0) return null;
  const item: ContextItem = {
    type: record.type,
    id: record.id,
    title:
      typeof record.title === 'string' && record.title.trim().length > 0 ? record.title : record.id,
  };
  if (typeof record.thumbnail === 'string' && record.thumbnail.length > 0) {
    item.thumbnail = record.thumbnail;
  }
  return item;
}

// Dedupe by type+id: dropping or mentioning the same ref twice keeps one card.
export function addContextItem(items: readonly ContextItem[], item: ContextItem): ContextItem[] {
  if (items.some((existing) => existing.type === item.type && existing.id === item.id)) {
    return [...items];
  }
  return [...items, item];
}

export function removeContextItem(items: readonly ContextItem[], item: ContextItem): ContextItem[] {
  return items.filter((existing) => !(existing.type === item.type && existing.id === item.id));
}

// Answer source cards can be pinned into the context box; only sources with a
// resolvable id (videos with a youtubeId) become refs.
export function contextItemFromSource(source: ChatSource): ContextItem | null {
  if (source.kind !== 'video' || !source.youtubeId) return null;
  return { type: 'video', id: source.youtubeId, title: source.title };
}

export type QuickAction = 'analyze' | 'compare' | 'gaps';

export const quickActionLabels: Record<QuickAction, string> = {
  analyze: 'Analyze',
  compare: 'Compare',
  gaps: 'Find gaps',
};

// Contextual quick actions: they appear only when the context can support them.
// 'Save as study' is deliberately absent — it is the END of the agent pipeline
// and belongs to result blocks, never to raw context (design §4).
export function quickActionsFor(items: readonly ContextItem[]): QuickAction[] {
  const videoCount = items.filter((item) => item.type === 'video').length;
  const actions: QuickAction[] = [];
  if (videoCount === 1) actions.push('analyze');
  if (videoCount >= 2) actions.push('compare');
  if (items.length >= 1) actions.push('gaps');
  return actions;
}

// Composer '@' mention: the query is the run of non-space text after the last
// '@', and the mention only counts while it is still being typed (at the end).
export type Mention = { query: string; start: number; end: number };

export function parseMention(text: string): Mention | null {
  const at = text.lastIndexOf('@');
  if (at === -1) return null;
  if (at > 0 && !/\s/.test(text[at - 1]!)) return null;
  const query = text.slice(at + 1);
  if (/[\s@]/.test(query)) return null;
  return { query, start: at, end: text.length };
}

export function filterContextItems(items: readonly ContextItem[], query: string): ContextItem[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...items];
  return items.filter((item) => item.title.toLowerCase().includes(needle));
}

// Settings row state (design 2027-01-01, single-select direction 2027-01-02):
// the depth override and the one active direction are session-local to the
// chat. Settings stays the source of the defaults (insightDepth /
// defaultDirection); nothing here writes back.
export type DepthRowState = {
  depth: SummaryDepth;
  direction: string | null;
};

// Fallback when Settings cannot be read (not connected / load error).
export const DEFAULT_CHAT_DEPTH: SummaryDepth = 'standard';

// Single-select for the session-local direction (design 2027-01-02): one
// direction at a time, like depth. null/'' clears; anything else sets the
// single value (re-selecting the current one keeps it — no toggle-off).
// Pure, never mutates.
export function selectDirection(current: string | null, next: string | null): string | null {
  const value = next?.trim() ?? '';
  if (value.length === 0) return null;
  return value === current ? current : value;
}
