/**
 * Single source of truth for the IndexedDB schema version.
 *
 * Every opener (repositories, EmbeddingStore, ConnectionDiscovery,
 * initializeDatabase) imports from here. When you need to bump the
 * version, change this ONE number — nothing else.
 *
 * Current: v12 — baseline after v11 (byCategory index for category scoping).
 */

export const DB_NAME = 'YouTubeCollections';
export const DB_SCHEMA_VERSION = 12;
