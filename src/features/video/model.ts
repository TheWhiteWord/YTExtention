import type { LibraryVideo } from '../library/model';

export interface VideoStudy {
  id: string;
  title: string;
}

export interface VideoDetail extends LibraryVideo {
  summary: string | null;
  notes: string | null;
  studies: readonly VideoStudy[];
}

export type VideoDetailUpdate = Pick<VideoDetail, 'title' | 'watchStatus' | 'summary' | 'notes'>;

export type VideoDetailPatch = Partial<VideoDetailUpdate>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Invalid video detail: ${field} must be a non-empty string.`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeWatchStatus(value: unknown): VideoDetail['watchStatus'] {
  return value === 'watching' || value === 'watched' || value === 'unwatched' || value === 'unknown'
    ? value
    : 'unknown';
}

function normalizeStudies(value: unknown): readonly VideoStudy[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((study) => {
    if (!isRecord(study)) {
      throw new Error('Invalid video detail: expected each study to be an object.');
    }

    return {
      id: requireString(study.id, 'study id'),
      title: requireString(study.title, 'study title'),
    };
  });
}

export function normalizeVideoDetail(payload: unknown): VideoDetail {
  const source = isRecord(payload) && isRecord(payload.video) ? payload.video : payload;

  if (!isRecord(source)) {
    throw new Error('Invalid video detail response: expected a video object.');
  }

  return {
    id: requireString(source.videoEntryId ?? source.id, 'videoEntryId/id'),
    youtubeId: requireString(source.youtubeId, 'youtubeId'),
    title: requireString(source.title, 'title'),
    channelName: optionalString(source.channelTitle ?? source.channelName) ?? 'Unknown channel',
    thumbnailUrl: optionalString(source.thumbnailUrl),
    publishedAt: optionalString(source.publishedAt),
    durationSeconds: optionalNumber(source.durationSeconds),
    watchStatus: normalizeWatchStatus(source.watchStatus),
    collectionIds: Array.isArray(source.collections)
      ? source.collections.filter((entry): entry is string => typeof entry === 'string')
      : Array.isArray(source.collectionIds)
        ? source.collectionIds.filter((entry): entry is string => typeof entry === 'string')
        : [],
    summary: optionalString(source.summary),
    notes: optionalString(source.notes),
    studies: normalizeStudies(source.studies ?? source.usedInStudies),
  };
}
