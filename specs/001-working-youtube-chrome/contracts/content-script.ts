/**
 * Contracts emitted by the YouTube content script into the background service worker.
 */
export interface WatchStatusSnapshot {
  youtubeId: string;
  canonicalUrl: string;
  watchPercent: number; // 0-100
  status: 'unwatched' | 'in-progress' | 'watched';
  currentTimeSeconds: number;
  durationSeconds: number;
  playerState: 'playing' | 'paused' | 'ended' | 'buffering';
  lastUpdatedAt: string; // ISO timestamp
}

export interface PlayerContextSnapshot {
  youtubeId: string;
  channelId: string;
  channelTitle: string;
  title: string;
  description: string;
  publishedAt: string; // ISO date
  keywords: string[];
  languages: string[];
  collectedAt: string; // ISO timestamp
}

export interface ContentScriptEvent {
  type: 'watch-status' | 'player-context';
  payload: WatchStatusSnapshot | PlayerContextSnapshot;
}
