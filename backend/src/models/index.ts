/**
 * Repository Index
 * Exports all data access repositories
 */

// Repository exports
export { VideoEntryRepository, videoEntryRepository } from './VideoEntryRepository.js';
export { CollectionRepository, collectionRepository } from './CollectionRepository.js';
export { VideoCollectionLinkRepository, videoCollectionLinkRepository } from './VideoCollectionLinkRepository.js';
export { InsightBundleRepository, insightBundleRepository } from './InsightBundleRepository.js';
export { UserPreferencesRepository, userPreferencesRepository } from './UserPreferencesRepository.js';
export { RefreshLedgerRepository, refreshLedgerRepository } from './RefreshLedgerRepository.js';
export { SyncProfileRepository, syncProfileRepository } from './SyncProfileRepository.js';

// Type exports for inputs
export type { CreateVideoEntryInput, UpdateVideoEntryInput } from './VideoEntryRepository.js';
export type { CreateCollectionInput, UpdateCollectionInput } from './CollectionRepository.js';
export type { CreateVideoCollectionLinkInput } from './VideoCollectionLinkRepository.js';
export type { CreateInsightBundleInput, UpdateInsightBundleInput } from './InsightBundleRepository.js';
export type { UpdateUserPreferencesInput } from './UserPreferencesRepository.js';
export type { CreateSyncProfileInput, UpdateSyncProfileInput } from './SyncProfileRepository.js';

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
} from '../services/database.js';