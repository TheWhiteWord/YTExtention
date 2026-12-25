export type LibraryWatchStatus = 'unwatched' | 'watching' | 'watched' | 'unknown';

export interface LibraryVideo {
  id: string;
  youtubeId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  durationSeconds: number | null;
  watchStatus: LibraryWatchStatus;
  collectionIds: readonly string[];
}

export interface LibraryListResponse {
  items: readonly LibraryVideo[];
  total: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Invalid Library list: ${field} must be a non-empty string.`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeWatchStatus(value: unknown): LibraryWatchStatus {
  return value === 'watching' || value === 'watched' || value === 'unwatched' || value === 'unknown'
    ? value
    : 'unknown';
}

export function normalizeLibraryList(payload: unknown): LibraryListResponse {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error('Invalid Library list response: expected an items array.');
  }

  const items = payload.items.map((item) => {
    if (!isRecord(item)) {
      throw new Error('Invalid Library video entry: expected an object.');
    }

    return {
      id: requireString(item.videoEntryId ?? item.id, 'videoEntryId/id'),
      youtubeId: requireString(item.youtubeId, 'youtubeId'),
      title: requireString(item.title, 'title'),
      channelName: optionalString(item.channelTitle ?? item.channelName) ?? 'Unknown channel',
      thumbnailUrl: optionalString(item.thumbnailUrl),
      publishedAt: optionalString(item.publishedAt),
      durationSeconds: optionalNumber(item.durationSeconds),
      watchStatus: normalizeWatchStatus(item.watchStatus),
      collectionIds: Array.isArray(item.collections)
        ? item.collections.filter((entry): entry is string => typeof entry === 'string')
        : [],
    };
  });

  const total =
    typeof payload.total === 'number' && Number.isFinite(payload.total)
      ? payload.total
      : items.length;

  return { items, total };
}
