export type StudyWatchStatus = 'unwatched' | 'watching' | 'watched' | 'unknown';

export interface StudySource {
  youtubeId: string;
  title: string | null;
  thumbnailUrl: string | null;
  channelName: string | null;
  durationSeconds: number | null;
  watchStatus: StudyWatchStatus;
  collectionIds: readonly string[];
}

export interface StudySummary {
  id: string;
  title: string;
  sourceVideoIds: readonly string[];
  sources: readonly StudySource[];
  sourceCount: number;
  tags: readonly string[];
  createdAt: string | null;
  updatedAt: string | null;
  version: number;
}

export interface StudyDetail extends StudySummary {
  content: string;
  category: string | null;
}

/**
 * Fields studies.update accepts; omitted fields stay untouched. A content
 * change bumps the study version backend-side (locked rule).
 */
export type StudyDetailPatch = Partial<
  Pick<StudyDetail, 'title' | 'category' | 'tags' | 'content'>
>;

export interface StudyListResponse {
  items: readonly StudySummary[];
  total: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Invalid studies data: ${field} must be a non-empty string.`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)
    : [];
}

function normalizeWatchStatus(value: unknown): StudyWatchStatus {
  return value === 'watching' || value === 'watched' || value === 'unwatched' || value === 'unknown'
    ? value
    : 'unknown';
}

function normalizeSource(value: unknown): StudySource | null {
  if (!isRecord(value)) {
    return null;
  }

  const youtubeId = optionalString(value.youtubeId ?? value.id);
  if (!youtubeId) {
    return null;
  }

  return {
    youtubeId,
    title: optionalString(value.title),
    thumbnailUrl: optionalString(value.thumbnailUrl),
    channelName: optionalString(value.channelName ?? value.channelTitle),
    durationSeconds: optionalNumber(value.durationSeconds ?? value.duration),
    watchStatus: normalizeWatchStatus(value.watchStatus),
    collectionIds: stringArray(value.collectionIds ?? value.collections),
  };
}

function normalizeSummary(value: unknown): StudySummary {
  if (!isRecord(value)) {
    throw new Error('Invalid studies data: expected each study to be an object.');
  }

  const sources = Array.isArray(value.sources)
    ? value.sources.map(normalizeSource).filter((source): source is StudySource => source !== null)
    : [];

  const sourceVideoIds = stringArray(value.sourceVideoIds);
  const ids =
    sourceVideoIds.length > 0 ? sourceVideoIds : sources.map((source) => source.youtubeId);

  return {
    id: requireString(value.studyId ?? value.id, 'studyId/id'),
    title: requireString(value.title, 'title'),
    sourceVideoIds: ids,
    sources,
    sourceCount:
      optionalNumber(value.sourceCount) ?? (sources.length > 0 ? sources.length : ids.length),
    tags: stringArray(value.tags),
    createdAt: optionalString(value.createdAt ?? value.createdDate),
    updatedAt: optionalString(value.updatedAt ?? value.lastModified),
    version: optionalNumber(value.version) ?? 1,
  };
}

export function normalizeStudyList(payload: unknown): StudyListResponse {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error('Invalid studies list response: expected an items array.');
  }

  return {
    items: payload.items.map(normalizeSummary),
    total: optionalNumber(payload.total) ?? payload.items.length,
  };
}

export function normalizeStudyDetail(payload: unknown): StudyDetail {
  if (!isRecord(payload)) {
    throw new Error('Invalid studies data: expected a study object.');
  }

  const summary = normalizeSummary(payload);

  return {
    ...summary,
    content: optionalString(payload.content) ?? '',
    category: optionalString(payload.category),
  };
}
