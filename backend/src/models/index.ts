/**
 * Repository Index
 * Exports all data access repositories
 */

// Repository exports
export { VideoEntryRepository, videoEntryRepository } from './VideoEntryRepository';
export { CollectionRepository, collectionRepository } from './CollectionRepository';
export { VideoCollectionLinkRepository, videoCollectionLinkRepository } from './VideoCollectionLinkRepository';
export { InsightBundleRepository, insightBundleRepository } from './InsightBundleRepository';
export { UserPreferencesRepository, userPreferencesRepository } from './UserPreferencesRepository';
export { RefreshLedgerRepository, refreshLedgerRepository } from './RefreshLedgerRepository';
export { SyncProfileRepository, syncProfileRepository } from './SyncProfileRepository';

// Type exports for inputs
export type { CreateVideoEntryInput, UpdateVideoEntryInput } from './VideoEntryRepository';
export type { CreateCollectionInput, UpdateCollectionInput } from './CollectionRepository';
export type { CreateVideoCollectionLinkInput } from './VideoCollectionLinkRepository';
export type { CreateInsightBundleInput, UpdateInsightBundleInput } from './InsightBundleRepository';
export type { UpdateUserPreferencesInput } from './UserPreferencesRepository';
export type { CreateSyncProfileInput, UpdateSyncProfileInput } from './SyncProfileRepository';

// Database types
export type {
  VideoEntry,
  Collection,
  VideoCollectionLink,
  InsightBundle,
  UserPreferences,
  RefreshLedger,
  SyncProfile,
  ExtensionDBSchema
} from '../services/database';