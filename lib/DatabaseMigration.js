/**
 * DatabaseMigration.js - Handles migration from v2 to v3 schema
 * 
 * Migration Overview:
 * - Consolidates separate databases (YouTubeCollections, YouTubeCategories, YouTubeTags) into single YouTubeCollections database
 * - Upgrades schema version from 2 to 3
 * - Migrates existing tags from VideoEntry aiInsights to tags store with usage tracking
 * - Creates categories and tags stores with proper indexes
 * - Adds new fields to VideoEntry (errorMessage, directionalSummaries)
 * 
 * Backwards compatibility: NOT REQUIRED (per Task 006)
 */

import { IDBDatabaseWrapper } from './idb-compat.js';
import { Category } from '../models/Category.js';
import { Tag } from '../models/Tag.js';

export class DatabaseMigration {
  constructor() {
    this.dbName = 'YouTubeCollections';
    this.currentVersion = 3;
    this.legacyDatabases = ['YouTubeCategories', 'YouTubeTags'];
  }

  /**
   * Execute full migration to v3
   * 
   * @returns {Promise<IDBDatabaseWrapper>} Migrated database connection
   */
  async migrate() {
    console.log('🔄 Starting database migration to v3...');
    
    try {
      // Step 1: Open v3 database (triggers onupgradeneeded)
      const db = await this._openDatabaseV3();
      
      console.log('✅ Database migration to v3 complete');
      return db;
    } catch (error) {
      console.error('❌ Migration failed:', error);
      throw new Error(`Database migration failed: ${error.message}`);
    }
  }

  /**
   * Open database with v3 schema
   * 
   * @private
   * @returns {Promise<IDBDatabaseWrapper>} Database connection
   */
  async _openDatabaseV3() {
    // Use mock for Node.js testing environment
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      const self = this;
      return await globalThis.mockIDB.openDB(this.dbName, this.currentVersion, {
        upgrade(db, oldVersion, newVersion, transaction) {
          self._upgradeToV3(db, transaction);
        }
      });
    }
    
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.currentVersion);
      
      request.onerror = () => reject(request.error);
      
      request.onsuccess = () => {
        console.log('✅ Database opened successfully');
        resolve(new IDBDatabaseWrapper(request.result));
      };
      
      request.onupgradeneeded = async (event) => {
        const db = event.target.result;
        const transaction = event.target.transaction;
        const oldVersion = event.oldVersion;
        
        console.log(`📊 Upgrading database from v${oldVersion} to v${this.currentVersion}`);
        
        try {
          // Handle upgrade from v2 to v3
          if (oldVersion < 3) {
            await this._upgradeToV3(db, transaction);
          }
        } catch (error) {
          console.error('❌ Upgrade failed:', error);
          transaction.abort();
          reject(error);
        }
      };
    });
  }

  /**
   * Upgrade from v2 to v3 schema
   * 
   * @private
   * @param {IDBDatabase} db - Database instance
   * @param {IDBTransaction} transaction - Upgrade transaction
   */
  async _upgradeToV3(db, transaction) {
    console.log('🔄 Upgrading to v3 schema...');
    
    // Step 0: Create videoEntries store if not exists (base schema)
    if (!db.objectStoreNames.contains('videoEntries')) {
      console.log('📊 Creating videoEntries object store...');
      const store = db.createObjectStore('videoEntries', { keyPath: 'videoEntryId' });
      
      store.createIndex('byYoutubeId', 'youtubeId', { unique: true });
      store.createIndex('byUpdatedAt', 'updatedAt');
      store.createIndex('byWatchStatus', 'watchStatus');
      store.createIndex('byCollection', 'collections', { multiEntry: true });
      store.createIndex('byProcessingStatus', 'aiInsights.processingStatus');
      store.createIndex('byBookmark', 'uiMetadata.bookmarked');
      store.createIndex('byLastViewed', 'uiMetadata.lastViewed');
      
      console.log('✅ VideoEntries store created');
    }
    
    // Create other stores (userQueries, knowledgeConnections, uiState)
    if (!db.objectStoreNames.contains('userQueries')) {
      const queryStore = db.createObjectStore('userQueries', { keyPath: 'queryId' });
      queryStore.createIndex('bySession', 'sessionId');
      queryStore.createIndex('byIntent', 'intent');
      queryStore.createIndex('byCreatedAt', 'createdAt');
    }
    
    if (!db.objectStoreNames.contains('knowledgeConnections')) {
      const connectionStore = db.createObjectStore('knowledgeConnections', { keyPath: 'connectionId' });
      connectionStore.createIndex('bySource', 'sourceVideoId');
      connectionStore.createIndex('byTarget', 'targetVideoId');
      connectionStore.createIndex('byStrength', 'relationship.strength');
      connectionStore.createIndex('byType', 'connectionType');
    }
    
    if (!db.objectStoreNames.contains('uiState')) {
      const uiStore = db.createObjectStore('uiState', { keyPath: 'userId' });
      uiStore.createIndex('byLastActive', 'lastActive');
    }
    
    // Step 1: Create categories store if not exists
    if (!db.objectStoreNames.contains('categories')) {
      console.log('📊 Creating categories object store...');
      const categoriesStore = db.createObjectStore('categories', { keyPath: 'categoryId' });
      
      categoriesStore.createIndex('byNormalizedName', 'normalizedName', { unique: true });
      categoriesStore.createIndex('byUsageCount', 'usageCount');
      categoriesStore.createIndex('byCreatedAt', 'createdAt');
      categoriesStore.createIndex('byCreatedBy', 'createdBy');
      
      console.log('✅ Categories store created');
    }
    
    // Step 2: Create tags store if not exists
    if (!db.objectStoreNames.contains('tags')) {
      console.log('📊 Creating tags object store...');
      const tagsStore = db.createObjectStore('tags', { keyPath: 'tagId' });
      
      tagsStore.createIndex('byNormalizedName', 'normalizedName', { unique: true });
      tagsStore.createIndex('byUsageCount', 'usageCount');
      tagsStore.createIndex('byLastUsed', 'lastUsed');
      tagsStore.createIndex('byCreatedBy', 'createdBy');
      
      console.log('✅ Tags store created');
    }
    
    // Step 3: Migrate existing VideoEntry data (only if entries exist)
    if (db.objectStoreNames.contains('videoEntries') && transaction) {
      console.log('🔄 Migrating existing video entries...');
      await this._migrateVideoEntries(transaction);
    }
    
    console.log('✅ v3 schema upgrade complete');
  }

  /**
   * Migrate existing video entries to v3 schema
   * 
   * @private
   * @param {IDBTransaction} transaction - Upgrade transaction
   */
  async _migrateVideoEntries(transaction) {
    const videoStore = transaction.objectStore('videoEntries');
    const tagsStore = transaction.objectStore('tags');
    const categoriesStore = transaction.objectStore('categories');
    
    // Collect all unique tags and categories from existing entries
    const tagUsageMap = new Map(); // normalizedName -> count
    const categoryUsageMap = new Map(); // normalizedName -> count
    const entriesNeedingUpdate = [];
    
    return new Promise((resolve, reject) => {
      const request = videoStore.openCursor();
      
      request.onsuccess = (event) => {
        const cursor = event.target.result;
        
        if (cursor) {
          const entry = cursor.value;
          let needsUpdate = false;
          
          // Step 1: Add new aiInsights fields if missing
          if (entry.aiInsights) {
            if (!entry.aiInsights.hasOwnProperty('errorMessage')) {
              entry.aiInsights.errorMessage = null;
              needsUpdate = true;
            }
            
            if (!entry.aiInsights.hasOwnProperty('directionalSummaries')) {
              entry.aiInsights.directionalSummaries = {
                technical: null,
                educational: null,
                business: null,
                research: null,
                personal: null,
                creative: null
              };
              needsUpdate = true;
            }
            
            // Step 2: Track category usage
            if (entry.aiInsights.suggestedCategory) {
              const normalizedCat = entry.aiInsights.suggestedCategory.trim().toLowerCase();
              categoryUsageMap.set(normalizedCat, (categoryUsageMap.get(normalizedCat) || 0) + 1);
            }
          }
          
          // Step 3: Track tag usage from user tags
          if (entry.tags && Array.isArray(entry.tags)) {
            entry.tags.forEach(tagName => {
              if (tagName && typeof tagName === 'string') {
                const normalized = tagName.trim().toLowerCase();
                if (normalized) {
                  tagUsageMap.set(normalized, (tagUsageMap.get(normalized) || 0) + 1);
                }
              }
            });
          }
          
          // Step 4: Track tag usage from AI-generated tags
          if (entry.aiInsights?.generatedTags && Array.isArray(entry.aiInsights.generatedTags)) {
            entry.aiInsights.generatedTags.forEach(tagName => {
              if (tagName && typeof tagName === 'string') {
                const normalized = tagName.trim().toLowerCase();
                if (normalized) {
                  tagUsageMap.set(normalized, (tagUsageMap.get(normalized) || 0) + 1);
                }
              }
            });
          }
          
          if (needsUpdate) {
            entriesNeedingUpdate.push(entry);
          }
          
          cursor.continue();
        } else {
          // All entries processed, now create tag and category entities
          console.log(`📊 Found ${tagUsageMap.size} unique tags, ${categoryUsageMap.size} unique categories`);
          
          try {
            // Create category entities
            let categoryCount = 0;
            categoryUsageMap.forEach((count, normalizedName) => {
              const category = new Category({
                name: normalizedName.charAt(0).toUpperCase() + normalizedName.slice(1),
                color: this._generateCategoryColor(normalizedName),
                usageCount: count,
                createdBy: 'platform'
              });
              
              const categoryData = category.toObject();
              categoriesStore.add(categoryData);
              categoryCount++;
            });
            console.log(`✅ Created ${categoryCount} category entities`);
            
            // Create tag entities
            let tagCount = 0;
            tagUsageMap.forEach((count, normalizedName) => {
              const tag = new Tag({
                name: normalizedName,
                usageCount: count,
                createdBy: 'platform',
                lastUsed: new Date().toISOString()
              });
              
              const tagData = tag.toObject();
              tagsStore.add(tagData);
              tagCount++;
            });
            console.log(`✅ Created ${tagCount} tag entities`);
            
            // Update video entries with new fields
            let updateCount = 0;
            entriesNeedingUpdate.forEach(entry => {
              videoStore.put(entry);
              updateCount++;
            });
            console.log(`✅ Updated ${updateCount} video entries`);
            
            resolve();
          } catch (error) {
            reject(error);
          }
        }
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Generate a deterministic color for a category based on its name
   * 
   * @private
   * @param {string} name - Category name
   * @returns {string} Hex color code
   */
  _generateCategoryColor(name) {
    // Predefined color palette for common categories
    const colorMap = {
      'programming': '#3B82F6',
      'tutorial': '#10B981',
      'education': '#8B5CF6',
      'entertainment': '#F59E0B',
      'music': '#EC4899',
      'gaming': '#EF4444',
      'science': '#06B6D4',
      'technology': '#6366F1',
      'business': '#14B8A6',
      'health': '#84CC16',
      'cooking': '#F97316',
      'travel': '#0EA5E9',
      'news': '#64748B',
      'sports': '#22C55E',
      'diy': '#A855F7'
    };
    
    const normalized = name.toLowerCase();
    if (colorMap[normalized]) {
      return colorMap[normalized];
    }
    
    // Generate color from hash of name
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    
    const hue = Math.abs(hash % 360);
    const saturation = 60 + (Math.abs(hash) % 20);
    const lightness = 50 + (Math.abs(hash >> 8) % 15);
    
    return this._hslToHex(hue, saturation, lightness);
  }

  /**
   * Convert HSL to hex color
   * 
   * @private
   * @param {number} h - Hue (0-360)
   * @param {number} s - Saturation (0-100)
   * @param {number} l - Lightness (0-100)
   * @returns {string} Hex color code
   */
  _hslToHex(h, s, l) {
    s /= 100;
    l /= 100;
    
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    
    let r = 0, g = 0, b = 0;
    
    if (0 <= h && h < 60) {
      r = c; g = x; b = 0;
    } else if (60 <= h && h < 120) {
      r = x; g = c; b = 0;
    } else if (120 <= h && h < 180) {
      r = 0; g = c; b = x;
    } else if (180 <= h && h < 240) {
      r = 0; g = x; b = c;
    } else if (240 <= h && h < 300) {
      r = x; g = 0; b = c;
    } else if (300 <= h && h < 360) {
      r = c; g = 0; b = x;
    }
    
    const toHex = (val) => {
      const hex = Math.round((val + m) * 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  /**
   * Clean up legacy databases (optional, for cleanup after successful migration)
   * 
   * @returns {Promise<void>}
   */
  async cleanupLegacyDatabases() {
    console.log('🧹 Cleaning up legacy databases...');
    
    const promises = this.legacyDatabases.map(dbName => {
      return new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(dbName);
        
        request.onsuccess = () => {
          console.log(`✅ Deleted legacy database: ${dbName}`);
          resolve();
        };
        
        request.onerror = () => {
          console.warn(`⚠️  Could not delete legacy database: ${dbName}`);
          resolve(); // Don't fail migration if cleanup fails
        };
        
        request.onblocked = () => {
          console.warn(`⚠️  Blocked from deleting legacy database: ${dbName}`);
          resolve(); // Don't fail migration if cleanup fails
        };
      });
    });
    
    await Promise.all(promises);
    console.log('✅ Legacy database cleanup complete');
  }

  /**
   * Check if migration is needed
   * 
   * @returns {Promise<boolean>} True if migration needed
   */
  async needsMigration() {
    // In test environment, always return true for fresh databases
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      const currentVersion = globalThis.mockIDB.versions.get(this.dbName) || 0;
      return currentVersion < this.currentVersion;
    }
    
    return new Promise((resolve) => {
      const request = indexedDB.open(this.dbName);
      
      request.onsuccess = () => {
        const db = request.result;
        const needsMigration = db.version < this.currentVersion;
        db.close();
        resolve(needsMigration);
      };
      
      request.onerror = () => {
        // If database doesn't exist, we need to create it
        resolve(true);
      };
    });
  }

  /**
   * Get current database version
   * 
   * @returns {Promise<number>} Current version
   */
  async getCurrentVersion() {
    // In test environment, get version from mock
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      return globalThis.mockIDB.versions.get(this.dbName) || 0;
    }
    
    return new Promise((resolve) => {
      const request = indexedDB.open(this.dbName);
      
      request.onsuccess = () => {
        const db = request.result;
        const version = db.version;
        db.close();
        resolve(version);
      };
      
      request.onerror = () => {
        resolve(0); // Database doesn't exist
      };
    });
  }
}

/**
 * Factory function to run migration
 * 
 * @returns {Promise<IDBDatabaseWrapper>} Migrated database
 */
export async function runDatabaseMigration() {
  const migration = new DatabaseMigration();
  
  const needsMigration = await migration.needsMigration();
  if (!needsMigration) {
    console.log('✅ Database already at v3, no migration needed');
    // Still need to return a database connection
    
    // Use mock for Node.js testing environment
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      return await globalThis.mockIDB.openDB(migration.dbName, migration.currentVersion, {});
    }
    
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(migration.dbName, migration.currentVersion);
      request.onsuccess = () => resolve(new IDBDatabaseWrapper(request.result));
      request.onerror = () => reject(request.error);
    });
  }
  
  const db = await migration.migrate();
  
  // Optional cleanup (can be removed if you want to keep legacy data)
  // await migration.cleanupLegacyDatabases();
  
  return db;
}
