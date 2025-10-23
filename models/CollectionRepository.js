// CollectionRepository.js - Converted from TypeScript (260 lines preserved)
// CRUD operations for collections with name uniqueness enforcement

import { IDBDatabaseWrapper } from '../lib/idb-compat.js';

class CollectionRepository {
  constructor() {
    this.dbName = 'YouTubeCollections';
    this.version = 3;
  }

  /**
   * Initialize repository (compatibility method for tests)
   */
  async initialize() {
    await this.getDatabase();
  }

  /**
   * Get database connection (v2 enhanced schema with hierarchy support)
   * Uses native IndexedDB for Service Worker compatibility
   * NOTE: Schema is initialized by background.js, not here
   */
  async getDatabase() {
    // Use mock for Node.js testing environment
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      const self = this;
      return await globalThis.mockIDB.openDB(this.dbName, this.version, {
        upgrade(db, oldVersion, newVersion) {
          // Only setup schema in test environment
          self._setupDatabase(db, oldVersion, newVersion);
        }
      });
    }
    
    // Use native IndexedDB for Service Worker (no dynamic import)
    // background.js handles schema initialization, we just connect
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        // Wrap in compatibility layer for idb-like API
        resolve(new IDBDatabaseWrapper(request.result));
      };
      
      // Setup schema if database is being created or upgraded
      request.onupgradeneeded = (event) => {
        console.log('🔧 CollectionRepository.onupgradeneeded - initializing database schema');
        const db = event.target.result;
        this._setupDatabase(db, event.oldVersion, event.newVersion);
      };
    });
  }

  /**
   * Setup database schema (extracted for reuse)
   * IMPORTANT: This must create ALL stores since CollectionRepository and VideoEntryRepository
   * share the same database name and version
   */
  _setupDatabase(db, oldVersion, newVersion) {
    console.log(`📊 Setting up complete YouTubeCollections database schema v${newVersion}`);
    
    // Create collections store with enhanced v2 schema
    if (!db.objectStoreNames.contains('collections')) {
      const store = db.createObjectStore('collections', { keyPath: 'collectionId' });
      
      // Original indexes
      store.createIndex('byName', 'name', { unique: true });
      store.createIndex('byUpdatedAt', 'updatedAt');
      
      // Enhanced v2 indexes for hierarchy
      store.createIndex('byParentId', 'hierarchy.parentId');
      store.createIndex('byLevel', 'hierarchy.level');
      console.log('✅ Collections store created');
    }
    
    // Create videoEntries store (shared with VideoEntryRepository)
    if (!db.objectStoreNames.contains('videoEntries')) {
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
    
    // Create categories store
    if (!db.objectStoreNames.contains('categories')) {
      const categoriesStore = db.createObjectStore('categories', { keyPath: 'categoryId' });
      categoriesStore.createIndex('byNormalizedName', 'normalizedName', { unique: true });
      categoriesStore.createIndex('byUsageCount', 'usageCount');
      categoriesStore.createIndex('byCreatedAt', 'createdAt');
      categoriesStore.createIndex('byCreatedBy', 'createdBy');
      console.log('✅ Categories store created');
    }
    
    // Create tags store
    if (!db.objectStoreNames.contains('tags')) {
      const tagsStore = db.createObjectStore('tags', { keyPath: 'tagId' });
      tagsStore.createIndex('byNormalizedName', 'normalizedName', { unique: true });
      tagsStore.createIndex('byUsageCount', 'usageCount');
      tagsStore.createIndex('byLastUsed', 'lastUsed');
      tagsStore.createIndex('byCreatedBy', 'createdBy');
      console.log('✅ Tags store created');
    }
    
    // Create other stores
    if (!db.objectStoreNames.contains('userQueries')) {
      const queryStore = db.createObjectStore('userQueries', { keyPath: 'queryId' });
      queryStore.createIndex('bySession', 'sessionId');
      queryStore.createIndex('byIntent', 'intent');
      queryStore.createIndex('byCreatedAt', 'createdAt');
      console.log('✅ UserQueries store created');
    }
    
    if (!db.objectStoreNames.contains('knowledgeConnections')) {
      const connectionStore = db.createObjectStore('knowledgeConnections', { keyPath: 'connectionId' });
      connectionStore.createIndex('bySource', 'sourceVideoId');
      connectionStore.createIndex('byTarget', 'targetVideoId');
      connectionStore.createIndex('byStrength', 'relationship.strength');
      connectionStore.createIndex('byType', 'connectionType');
      console.log('✅ KnowledgeConnections store created');
    }
    
    if (!db.objectStoreNames.contains('uiState')) {
      const uiStore = db.createObjectStore('uiState', { keyPath: 'userId' });
      uiStore.createIndex('byLastActive', 'lastActive');
      console.log('✅ UIState store created');
    }
    
    // Create preferences store
    if (!db.objectStoreNames.contains('preferences')) {
      db.createObjectStore('preferences', { keyPath: 'id' });
      console.log('✅ Preferences store created');
    }
  }

  /**
   * Create new collection (enhanced with v2 schema support)
   */
  async create(input) {
    const db = await this.getDatabase();
    
    // Check for existing collection with same name (case-insensitive)
    const existing = await this.findByName(input.name);
    if (existing) {
      throw new Error(`Collection with name "${input.name}" already exists`);
    }

    // Validate parent collection if specified
    if (input.parentId) {
      const parent = await this.findById(input.parentId);
      if (!parent) {
        throw new Error(`Parent collection ${input.parentId} not found`);
      }
    }

    const now = new Date().toISOString();
    const collection = {
      // Original v1 fields (preserved)
      collectionId: this.generateId(),
      name: input.name.trim(),
      description: input.description?.trim() || '',
      color: input.color || '#3B82F6',
      sortOrder: input.sortOrder || 'recent',
      syncState: 'dirty',
      
      // Enhanced v2 fields (included by default)
      hierarchy: {
        parentId: input.parentId || null,
        childIds: [],
        path: input.parentId ? '' : input.name.trim(), // Will be calculated
        level: 0 // Will be calculated
      },
      
      aiMetadata: {
        suggestedTags: input.suggestedTags || [],
        topicSummary: null,
        learningOutcomes: [],
        difficulty: null,
        estimatedDuration: 0,
        completionRate: 0
      },
      
      analytics: {
        accessCount: 0,
        lastAccessed: null,
        averageRating: 0,
        completionMetrics: {
          videosWatched: 0,
          totalVideos: 0,
          progressPercentage: 0
        }
      },
      
      // Timestamps
      createdAt: now,
      updatedAt: now
    };

    // Calculate hierarchy path and level
    if (input.parentId) {
      const parent = await this.findById(input.parentId);
      collection.hierarchy.level = (parent.hierarchy?.level || 0) + 1;
      collection.hierarchy.path = `${parent.hierarchy?.path || parent.name}/${collection.name}`;
    }

    await db.add('collections', collection);
    
    // Update parent's childIds if this is a subcollection
    if (input.parentId) {
      await this.addChildCollection(input.parentId, collection.collectionId);
    }
    
    console.log('Enhanced collection created:', collection.name, 
                collection.hierarchy.level > 0 ? `(level ${collection.hierarchy.level})` : '(root)');
    return collection;
  }

  /**
   * Find collection by name (case-insensitive)
   */
  async findByName(name) {
    const db = await this.getDatabase();
    
    try {
      // Get all collections and find case-insensitive match
      const collections = await db.getAll('collections');
      return collections.find(collection => 
        collection.name.toLowerCase() === name.toLowerCase()
      );
    } catch (error) {
      console.error('Error finding collection by name:', error);
      return null;
    }
  }

  /**
   * Get collection by ID
   */
  async findById(collectionId) {
    const db = await this.getDatabase();
    return await db.get('collections', collectionId);
  }

  /**
   * Update collection
   */
  async update(collectionId, updates) {
    const db = await this.getDatabase();
    
    const existing = await this.findById(collectionId);
    if (!existing) {
      throw new Error(`Collection ${collectionId} not found`);
    }

    // Check name uniqueness if name is being updated
    if (updates.name && updates.name !== existing.name) {
      const nameConflict = await this.findByName(updates.name);
      if (nameConflict && nameConflict.collectionId !== collectionId) {
        throw new Error(`Collection with name "${updates.name}" already exists`);
      }
    }

    const updatedCollection = {
      ...existing,
      ...updates,
      name: updates.name?.trim() || existing.name,
      description: updates.description?.trim() ?? existing.description,
      updatedAt: new Date().toISOString(),
      syncState: 'dirty'
    };

    await db.put('collections', updatedCollection);
    return updatedCollection;
  }

  /**
   * Delete collection
   */
  async delete(collectionId) {
    const db = await this.getDatabase();
    
    const collection = await this.findById(collectionId);
    if (!collection) {
      throw new Error(`Collection ${collectionId} not found`);
    }

    // TODO: Handle cascade deletion of VideoCollectionLinks
    await db.delete('collections', collectionId);
    console.log('Collection deleted:', collection.name);
    return true;
  }

  /**
   * Get all collections
   */
  async getAll() {
    const db = await this.getDatabase();
    const collections = await db.getAll('collections');
    
    // Sort by updatedAt (most recent first)
    return collections.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  }

  /**
   * Search collections
   */
  async search(query) {
    const collections = await this.getAll();
    
    if (!query || !query.trim()) {
      return collections;
    }

    const searchTerms = query.toLowerCase().split(' ').filter(term => term.length > 0);
    
    return collections.filter(collection => {
      const searchableText = [
        collection.name,
        collection.description
      ].join(' ').toLowerCase();

      return searchTerms.every(term => searchableText.includes(term));
    });
  }

  /**
   * Get collection statistics
   */
  async getStats(collectionId) {
    const db = await this.getDatabase();
    
    // Get video count from VideoCollectionLinks
    // This is a simplified version - full implementation would use VideoCollectionLinkRepository
    try {
      const links = await db.getAllFromIndex('videoCollectionLinks', 'byCollection', collectionId);
      const videoCount = links ? links.length : 0;

      return {
        videoCount,
        lastUpdated: new Date().toISOString()
      };
    } catch (error) {
      // Table might not exist yet
      return {
        videoCount: 0,
        lastUpdated: new Date().toISOString()
      };
    }
  }

  /**
   * Get collections needing sync
   */
  async findDirtyCollections() {
    const db = await this.getDatabase();
    const collections = await db.getAll('collections');
    return collections.filter(collection => collection.syncState === 'dirty');
  }

  /**
   * Mark collections as synced
   */
  async markAsSynced(collectionIds) {
    const db = await this.getDatabase();
    
    for (const id of collectionIds) {
      const collection = await this.findById(id);
      if (collection) {
        await this.update(id, { syncState: 'clean' });
      }
    }
  }

  /**
   * Get default collections (create if they don't exist)
   */
  async ensureDefaultCollections() {
    const defaults = [
      { name: '📺 Watch Later', color: '#3B82F6', description: 'Videos to watch later' },
      { name: '🎓 Learning', color: '#10B981', description: 'Educational content' },
      { name: '⭐ Favorites', color: '#F59E0B', description: 'Your favorite videos' }
    ];

    const createdCollections = [];
    
    for (const defaultCollection of defaults) {
      const existing = await this.findByName(defaultCollection.name);
      if (!existing) {
        try {
          const created = await this.create(defaultCollection);
          createdCollections.push(created);
        } catch (error) {
          console.error(`Error creating default collection ${defaultCollection.name}:`, error);
          console.error('Error details:', {
            name: error.name,
            message: error.message,
            code: error.code,
            stack: error.stack
          });
        }
      }
    }

    return createdCollections;
  }

  // Helper methods

  generateId() {
    // Simple UUID v4 alternative
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Validate collection name
   */
  isValidName(name) {
    return name && 
           typeof name === 'string' && 
           name.trim().length > 0 && 
           name.trim().length <= 100;
  }

  /**
   * Validate collection color (hex format)
   */
  isValidColor(color) {
    return /^#[0-9A-F]{6}$/i.test(color);
  }

  /**
   * Get collection with video count
   */
  async getCollectionWithStats(collectionId) {
    const collection = await this.findById(collectionId);
    if (!collection) return null;

    const stats = await this.getStats(collectionId);
    
    return {
      ...collection,
      videoCount: stats.videoCount
    };
  }

  /**
   * Add child collection to parent's childIds (hierarchy management)
   */
  async addChildCollection(parentId, childId) {
    const parent = await this.findById(parentId);
    if (!parent) {
      throw new Error(`Parent collection ${parentId} not found`);
    }

    const updatedChildIds = [...(parent.hierarchy?.childIds || []), childId];
    
    return await this.update(parentId, {
      hierarchy: {
        ...parent.hierarchy,
        childIds: updatedChildIds
      }
    });
  }

  /**
   * Remove child collection from parent's childIds
   */
  async removeChildCollection(parentId, childId) {
    const parent = await this.findById(parentId);
    if (!parent) return;

    const updatedChildIds = (parent.hierarchy?.childIds || []).filter(id => id !== childId);
    
    return await this.update(parentId, {
      hierarchy: {
        ...parent.hierarchy,
        childIds: updatedChildIds
      }
    });
  }

  /**
   * Get child collections (immediate children only)
   */
  async getChildCollections(collectionId) {
    const parent = await this.findById(collectionId);
    if (!parent || !parent.hierarchy?.childIds?.length) {
      return [];
    }

    const children = [];
    for (const childId of parent.hierarchy.childIds) {
      const child = await this.findById(childId);
      if (child) {
        children.push(child);
      }
    }
    
    return children;
  }

  /**
   * Get all descendant collections (recursive)
   */
  async getDescendantCollections(collectionId) {
    const descendants = [];
    const children = await this.getChildCollections(collectionId);
    
    for (const child of children) {
      descendants.push(child);
      const grandchildren = await this.getDescendantCollections(child.collectionId);
      descendants.push(...grandchildren);
    }
    
    return descendants;
  }

  /**
   * Get parent collection
   */
  async getParentCollection(collectionId) {
    const collection = await this.findById(collectionId);
    if (!collection?.hierarchy?.parentId) {
      return null;
    }
    
    return await this.findById(collection.hierarchy.parentId);
  }

  /**
   * Get root collections (no parent)
   */
  async getRootCollections() {
    const db = await this.getDatabase();
    
    try {
      return await db.getAllFromIndex('collections', 'byParentId', null);
    } catch (error) {
      // Fallback for v1 databases
      const allCollections = await db.getAll('collections');
      return allCollections.filter(collection => 
        !collection.hierarchy?.parentId
      );
    }
  }

  /**
   * Get collections by hierarchy level
   */
  async getCollectionsByLevel(level) {
    const db = await this.getDatabase();
    
    try {
      return await db.getAllFromIndex('collections', 'byLevel', level);
    } catch (error) {
      // Fallback for v1 databases
      const allCollections = await db.getAll('collections');
      return allCollections.filter(collection => 
        (collection.hierarchy?.level || 0) === level
      );
    }
  }

  /**
   * Move collection to different parent (reorganization)
   */
  async moveCollection(collectionId, newParentId) {
    const collection = await this.findById(collectionId);
    if (!collection) {
      throw new Error(`Collection ${collectionId} not found`);
    }

    // Validate new parent exists (if specified)
    if (newParentId) {
      const newParent = await this.findById(newParentId);
      if (!newParent) {
        throw new Error(`New parent collection ${newParentId} not found`);
      }
      
      // Prevent circular references
      if (await this.wouldCreateCircularReference(collectionId, newParentId)) {
        throw new Error('Cannot move collection: would create circular reference');
      }
    }

    const oldParentId = collection.hierarchy?.parentId;
    
    // Remove from old parent
    if (oldParentId) {
      await this.removeChildCollection(oldParentId, collectionId);
    }
    
    // Calculate new hierarchy properties
    let newLevel = 0;
    let newPath = collection.name;
    
    if (newParentId) {
      const newParent = await this.findById(newParentId);
      newLevel = (newParent.hierarchy?.level || 0) + 1;
      newPath = `${newParent.hierarchy?.path || newParent.name}/${collection.name}`;
      
      // Add to new parent
      await this.addChildCollection(newParentId, collectionId);
    }
    
    // Update collection hierarchy
    const updatedCollection = await this.update(collectionId, {
      hierarchy: {
        ...collection.hierarchy,
        parentId: newParentId,
        level: newLevel,
        path: newPath
      }
    });
    
    // Update all descendant paths and levels
    await this.updateDescendantHierarchy(collectionId);
    
    return updatedCollection;
  }

  /**
   * Check if moving would create circular reference
   */
  async wouldCreateCircularReference(collectionId, newParentId) {
    if (!newParentId) return false;
    
    const descendants = await this.getDescendantCollections(collectionId);
    return descendants.some(desc => desc.collectionId === newParentId);
  }

  /**
   * Update hierarchy for all descendants after a move
   */
  async updateDescendantHierarchy(collectionId) {
    const collection = await this.findById(collectionId);
    const children = await this.getChildCollections(collectionId);
    
    for (const child of children) {
      const newLevel = (collection.hierarchy?.level || 0) + 1;
      const newPath = `${collection.hierarchy?.path || collection.name}/${child.name}`;
      
      await this.update(child.collectionId, {
        hierarchy: {
          ...child.hierarchy,
          level: newLevel,
          path: newPath
        }
      });
      
      // Recursively update grandchildren
      await this.updateDescendantHierarchy(child.collectionId);
    }
  }

  /**
   * Update AI metadata for a collection (Tier 2/3)
   */
  async updateAIMetadata(collectionId, aiMetadata) {
    const existing = await this.findById(collectionId);
    if (!existing) {
      throw new Error(`Collection ${collectionId} not found`);
    }

    const updatedAIMetadata = {
      ...existing.aiMetadata,
      ...aiMetadata
    };

    return await this.update(collectionId, {
      aiMetadata: updatedAIMetadata
    });
  }

  /**
   * Update analytics for a collection
   */
  async updateAnalytics(collectionId, analytics) {
    const existing = await this.findById(collectionId);
    if (!existing) {
      throw new Error(`Collection ${collectionId} not found`);
    }

    const updatedAnalytics = {
      ...existing.analytics,
      ...analytics,
      lastAccessed: new Date().toISOString()
    };

    // Increment access count if requested
    if (analytics.incrementAccess) {
      updatedAnalytics.accessCount = (existing.analytics?.accessCount || 0) + 1;
    }

    return await this.update(collectionId, {
      analytics: updatedAnalytics
    });
  }

  /**
   * Get collection hierarchy tree (nested structure)
   */
  async getHierarchyTree() {
    const rootCollections = await this.getRootCollections();
    const tree = [];
    
    for (const root of rootCollections) {
      const treeNode = await this.buildHierarchyNode(root);
      tree.push(treeNode);
    }
    
    return tree;
  }

  /**
   * Build hierarchy node with children (recursive)
   */
  async buildHierarchyNode(collection) {
    const children = await this.getChildCollections(collection.collectionId);
    const childNodes = [];
    
    for (const child of children) {
      const childNode = await this.buildHierarchyNode(child);
      childNodes.push(childNode);
    }
    
    return {
      ...collection,
      children: childNodes
    };
  }

  /**
   * Get enhanced collection statistics with hierarchy and analytics
   */
  async getEnhancedStats(collectionId) {
    const collection = await this.findById(collectionId);
    if (!collection) return null;

    const basicStats = await this.getStats(collectionId);
    const children = await this.getChildCollections(collectionId);
    const descendants = await this.getDescendantCollections(collectionId);
    
    return {
      ...basicStats,
      hierarchy: {
        level: collection.hierarchy?.level || 0,
        childCount: children.length,
        descendantCount: descendants.length,
        parentId: collection.hierarchy?.parentId,
        path: collection.hierarchy?.path || collection.name
      },
      analytics: collection.analytics || {
        accessCount: 0,
        lastAccessed: null,
        averageRating: 0,
        completionMetrics: { videosWatched: 0, totalVideos: 0, progressPercentage: 0 }
      },
      aiMetadata: collection.aiMetadata || {
        suggestedTags: [],
        topicSummary: null,
        learningOutcomes: [],
        difficulty: null,
        estimatedDuration: 0,
        completionRate: 0
      }
    };
  }

  /**
   * Bulk operations for better performance
   */
  async createBulk(collections) {
    const results = [];
    
    for (const collectionData of collections) {
      try {
        const collection = await this.create(collectionData);
        results.push({ success: true, collection });
      } catch (error) {
        results.push({ success: false, error: error.message, data: collectionData });
      }
    }
    
    return results;
  }
}

export { CollectionRepository };