export type DataStats = {
  videos: number;
  collections: number;
  insights: number;
  connections: number;
};

export type DataStatsResult =
  | { ok: true; stats: DataStats }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type DataExportMetadata = {
  version: string;
  exportedAt: string;
  totalVideos: number;
  totalCollections: number;
};

export type DataExportBundle = {
  metadata: DataExportMetadata;
  videos: Record<string, unknown>[];
  collections: Record<string, unknown>[];
  insights: Record<string, unknown>[];
  preferences: Record<string, unknown>;
};

export type DataExportResult =
  | { ok: true; bundle: DataExportBundle }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type DataImportCounts = {
  videos: number;
  collections: number;
};

export type DataImportResult =
  | { ok: true; imported: DataImportCounts }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

export type DataClearCounts = {
  videos: number;
  collections: number;
  insights: number;
  connections: number;
  studies: number;
};

export type DataClearResult =
  | { ok: true; counts: DataClearCounts }
  | { ok: false; kind: 'not-connected'; message: string }
  | { ok: false; kind: 'error'; message: string };

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function nonNegativeInteger(value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    Number.isInteger(value)
    ? value
    : null;
}

function recordObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function recordArray(value: unknown): Record<string, unknown>[] | null {
  if (!Array.isArray(value)) return null;
  return value.every((item) => recordObject(item) !== null)
    ? (value as Record<string, unknown>[])
    : null;
}

export function normalizeDataStats(raw: unknown): DataStats | null {
  const record = recordObject(raw);
  if (!record) return null;

  const videos = nonNegativeInteger(record.videos);
  const collections = nonNegativeInteger(record.collections);
  const insights = nonNegativeInteger(record.insights);
  const connections = nonNegativeInteger(record.connections);

  if (videos === null || collections === null || insights === null || connections === null) {
    return null;
  }

  return { videos, collections, insights, connections };
}

export function normalizeDataExport(raw: unknown): DataExportBundle | null {
  const record = recordObject(raw);
  if (!record) return null;

  const metadata = recordObject(record.metadata);
  if (!metadata) return null;

  const version = stringValue(metadata.version);
  const exportedAt = stringValue(metadata.exportedAt);
  const totalVideos = nonNegativeInteger(metadata.totalVideos);
  const totalCollections = nonNegativeInteger(metadata.totalCollections);
  const videos = recordArray(record.videos);
  const collections = recordArray(record.collections);
  const insights = recordArray(record.insights);
  const preferences = recordObject(record.preferences);

  if (
    !version ||
    !exportedAt ||
    totalVideos === null ||
    totalCollections === null ||
    videos === null ||
    collections === null ||
    insights === null ||
    preferences === null
  ) {
    return null;
  }

  return {
    metadata: { version, exportedAt, totalVideos, totalCollections },
    videos,
    collections,
    insights,
    preferences,
  };
}

export function normalizeImportCounts(raw: unknown): DataImportCounts | null {
  const record = recordObject(raw);
  if (!record) return null;

  const videos = nonNegativeInteger(record.videos);
  const collections = nonNegativeInteger(record.collections);
  if (videos === null || collections === null) return null;

  return { videos, collections };
}

export function normalizeDataClearCounts(raw: unknown): DataClearCounts | null {
  const record = recordObject(raw);
  if (!record) return null;

  const counts = {
    videos: nonNegativeInteger(record.videos),
    collections: nonNegativeInteger(record.collections),
    insights: nonNegativeInteger(record.insights),
    connections: nonNegativeInteger(record.connections),
    studies: nonNegativeInteger(record.studies),
  };

  if (Object.values(counts).some((value) => value === null)) return null;

  return counts as DataClearCounts;
}
