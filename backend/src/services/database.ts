/**
 * IndexedDB Data Access Layer
 * Implements CRUD operations for all entities with proper indexing
 */

import { openDB, DBSchema, IDBPDatabase } from 'idb';

// Entity Types based on data model specification
export interface VideoEntry {
  videoEntryId: string;
  youtubeId: string;
  canonicalUrl: string;
  title: string;
  channelTitle: string;
  description: string;
  publishedAt: string;
  durationSeconds: number;
  thumbnailUrl: string;
  tags: string[];
  collections: string[];
  notes: string;
  watchStatus: 'unwatched' | 'in-progress' | 'watched';
  watchPercent: number;
  lastWatchedAt: string | null;
  insightBundleId: string | null;
  createdAt: string;
  updatedAt: string;
  syncState: 'dirty' | 'clean';
}

export interface InsightBundle {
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
  latencyMs: number;
  streaming: boolean;
  regenCount: number;
}

export interface Collection {
  collectionId: string;
  name: string;
  description: string;
  color: string;
  sortOrder: 'manual' | 'recent' | 'title';
  createdAt: string;
  updatedAt: string;
  syncState: 'dirty' | 'clean';
}

export interface VideoCollectionLink {
  videoEntryId: string;
  collectionId: string;
  position: number;
  addedAt: string;
}

export interface SyncProfile {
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

export interface UserPreferences {
  preferencesId: string; // Singleton: "default"
  defaultCollectionId: string | null;
  aiInsightDepth: 'concise' | 'standard' | 'extended';
  notificationsEnabled: boolean;
  liveReloadHintDismissed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RefreshLedger {
  videoEntryId: string;
  windowStart: string; // ISO timestamp rounded to hour
  refreshCount: number;
  lastRefreshAt: string;
}

// IndexedDB Schema Definition
export interface ExtensionDBSchema extends DBSchema {
  videoEntries: {
    key: string; // videoEntryId
    value: VideoEntry;
    indexes: {
      byYoutubeId: string; // youtubeId
      byUpdatedAt: string; // updatedAt
      byWatchStatus: string; // watchStatus
    };
  };
  
  insightBundles: {
    key: string; // insightBundleId
    value: InsightBundle;
    indexes: {
      byVideoEntry: string; // videoEntryId
    };
  };
  
  collections: {
    key: string; // collectionId
    value: Collection;
    indexes: {
      byName: string; // name (lower-cased)
    };
  };
  
  videoCollectionLinks: {
    key: [string, string]; // [videoEntryId, collectionId]
    value: VideoCollectionLink;
    indexes: {
      byCollection: string; // collectionId
      byVideoEntry: string; // videoEntryId
    };
  };
  
  syncProfiles: {
    key: string; // syncProfileId
    value: SyncProfile;
    indexes: {
      byProvider: string; // provider
    };
  };
  
  userPreferences: {
    key: string; // preferencesId (singleton)
    value: UserPreferences;
  };
  
  refreshLedger: {
    key: [string, string]; // [videoEntryId, windowStart]
    value: RefreshLedger;
    indexes: {
      byVideoEntry: string; // videoEntryId
    };
  };
}

const DATABASE_NAME = 'YTExtensionDB';
const DATABASE_VERSION = 1;

/**
 * Initialize and open the IndexedDB database with schema
 */
export async function initializeDatabase(): Promise<IDBPDatabase<ExtensionDBSchema>> {
  return openDB<ExtensionDBSchema>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade(db) {
      // Video Entries Store
      if (!db.objectStoreNames.contains('videoEntries')) {
        const videoStore = db.createObjectStore('videoEntries', {
          keyPath: 'videoEntryId'
        });
        videoStore.createIndex('byYoutubeId', 'youtubeId', { unique: true });
        videoStore.createIndex('byUpdatedAt', 'updatedAt');
        videoStore.createIndex('byWatchStatus', 'watchStatus');
      }

      // Insight Bundles Store
      if (!db.objectStoreNames.contains('insightBundles')) {
        const insightStore = db.createObjectStore('insightBundles', {
          keyPath: 'insightBundleId'
        });
        insightStore.createIndex('byVideoEntry', 'videoEntryId');
      }

      // Collections Store
      if (!db.objectStoreNames.contains('collections')) {
        const collectionStore = db.createObjectStore('collections', {
          keyPath: 'collectionId'
        });
        collectionStore.createIndex('byName', 'name');
      }

      // Video Collection Links Store (many-to-many)
      if (!db.objectStoreNames.contains('videoCollectionLinks')) {
        const linkStore = db.createObjectStore('videoCollectionLinks', {
          keyPath: ['videoEntryId', 'collectionId']
        });
        linkStore.createIndex('byCollection', 'collectionId');
        linkStore.createIndex('byVideoEntry', 'videoEntryId');
      }

      // Sync Profiles Store
      if (!db.objectStoreNames.contains('syncProfiles')) {
        const syncStore = db.createObjectStore('syncProfiles', {
          keyPath: 'syncProfileId'
        });
        syncStore.createIndex('byProvider', 'provider');
      }

      // User Preferences Store (singleton)
      if (!db.objectStoreNames.contains('userPreferences')) {
        db.createObjectStore('userPreferences', {
          keyPath: 'preferencesId'
        });
      }

      // Refresh Ledger Store
      if (!db.objectStoreNames.contains('refreshLedger')) {
        const refreshStore = db.createObjectStore('refreshLedger', {
          keyPath: ['videoEntryId', 'windowStart']
        });
        refreshStore.createIndex('byVideoEntry', 'videoEntryId');
      }
    }
  });
}

// Singleton database instance
let dbInstance: IDBPDatabase<ExtensionDBSchema> | null = null;

/**
 * Get or create database instance
 */
export async function getDatabase(): Promise<IDBPDatabase<ExtensionDBSchema>> {
  if (!dbInstance) {
    dbInstance = await initializeDatabase();
  }
  return dbInstance;
}

/**
 * Close database connection (for testing cleanup)
 */
export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}