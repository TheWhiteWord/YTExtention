/**
 * Contracts for JSON export/import payloads used in cloud sync.
 */
export interface SyncExportDocument {
  metadata: ExportMetadata;
  collections: CollectionExport[];
  videos: VideoExport[];
  insights: InsightExport[];
  preferences: PreferencesExport | null;
  syncProfile: SyncProfileExport | null;
}

export interface ExportMetadata {
  version: '1.0';
  exportedAt: string; // ISO timestamp
}

export interface CollectionExport {
  collectionId: string;
  name: string;
  description?: string;
  color?: string;
  sortOrder: 'manual' | 'recent' | 'title';
  position?: number;
  createdAt: string;
  updatedAt: string;
}

export interface VideoExport {
  videoEntryId: string;
  youtubeId: string;
  canonicalUrl: string;
  title: string;
  channelTitle: string;
  description: string;
  publishedAt: string; // ISO date
  durationSeconds: number;
  thumbnailUrl: string;
  tags: string[];
  collections: string[];
  notes?: string;
  watchStatus: 'unwatched' | 'in-progress' | 'watched';
  watchPercent: number;
  lastWatchedAt: string | null;
  insightBundleId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InsightExport {
  insightBundleId: string;
  videoEntryId: string;
  summary: string;
  takeaways: string[];
  relatedTopics: string[];
  relatedVideos: Array<{
    title: string;
    url: string;
    rationale: string;
  }>;
  qaPairs: Array<{
    question: string;
    answer: string;
  }>;
  model: string;
  promptVersion: string;
  generatedAt: string;
  latencyMs?: number;
  streaming: boolean;
  regenCount: number;
}

export interface PreferencesExport {
  preferencesId: string;
  defaultCollectionId: string | null;
  aiInsightDepth: 'concise' | 'standard' | 'extended';
  notificationsEnabled: boolean;
  liveReloadHintDismissed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SyncProfileExport {
  syncProfileId: string;
  provider: 'google-drive' | 'dropbox';
  status: 'disabled' | 'manual-only' | 'scheduled';
  schedule: {
    cadence: 'daily' | 'weekly';
    nextRunAt: string;
  } | null;
  lastSyncAt: string | null;
  lastSyncResult: 'success' | 'warning' | 'error' | null;
  scopesGranted: string[];
  remoteFileId: string | null;
  createdAt: string;
  updatedAt: string;
}
