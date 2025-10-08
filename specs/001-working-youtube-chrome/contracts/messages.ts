/**
 * Contracts for runtime messaging between popup, background, and content scripts.
 */
export type ExtensionMessage =
  | { kind: 'popup.capture.request'; payload: CaptureVideoRequest }
  | { kind: 'background.capture.success'; payload: CaptureVideoResponse }
  | { kind: 'background.capture.error'; payload: CaptureError }
  | { kind: 'background.insight.progress'; payload: InsightProgress }
  | { kind: 'popup.insight.refresh'; payload: InsightRefreshRequest }
  | { kind: 'background.insight.refresh-status'; payload: InsightRefreshStatus }
  | { kind: 'popup.sync.request'; payload: SyncRequest }
  | { kind: 'background.sync.status'; payload: SyncStatusNotification }
  | { kind: 'content.watch-status'; payload: WatchStatusReport };

export interface CaptureVideoRequest {
  youtubeId: string;
  canonicalUrl: string;
  collectedAt: string; // ISO timestamp
  collections: string[];
  notes?: string;
  tags?: string[];
}

export interface CaptureVideoResponse {
  videoEntryId: string;
  youtubeId: string;
  createdAt: string; // ISO timestamp
  alreadyExisted: boolean;
}

export interface CaptureError {
  youtubeId: string;
  reason: 'invalid-url' | 'storage-failure' | 'already-saving' | 'unknown';
  message: string;
}

export interface InsightProgress {
  videoEntryId: string;
  stage: 'queued' | 'generating' | 'streaming' | 'completed' | 'failed';
  detail?: string;
  updatedAt: string; // ISO timestamp
}

export interface InsightRefreshRequest {
  videoEntryId: string;
  youtubeId: string;
  trigger: 'manual';
  requestedAt: string; // ISO timestamp
}

export interface InsightRefreshStatus {
  videoEntryId: string;
  allowed: boolean;
  reason?: 'quota-reached' | 'ollama-unavailable' | 'in-progress' | 'unknown';
  nextEligibleAt?: string; // ISO timestamp
}

export interface SyncRequest {
  mode: 'manual-now' | 'schedule-update';
  schedule?: {
    cadence: 'daily' | 'weekly';
    nextRunAt: string; // ISO timestamp
  };
}

export interface SyncStatusNotification {
  status: 'started' | 'success' | 'warning' | 'error';
  message?: string;
  completedAt?: string; // ISO timestamp
}

export interface WatchStatusReport {
  youtubeId: string;
  watchPercent: number; // 0-100
  status: 'unwatched' | 'in-progress' | 'watched';
  videoDurationSeconds: number;
  lastUpdatedAt: string; // ISO timestamp
}
