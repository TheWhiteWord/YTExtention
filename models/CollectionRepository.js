// CollectionRepository.js - Converted from TypeScript (260 lines preserved)
// CRUD operations for collections with name uniqueness enforcement

class CollectionRepository {
  constructor() {
    this.dbName = 'YouTubeCollections';
    this.version = 1;
  }

  /**
   * Get database connection
   */
  async getDatabase() {
    const { openDB } = await import('https://cdn.skypack.dev/idb');
    
    return await openDB(this.dbName, this.version, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('collections')) {
          const store = db.createObjectStore('collections', { keyPath: 'collectionId' });
          store.createIndex('byName', 'name', { unique: true });
          store.createIndex('byUpdatedAt', 'updatedAt');
        }
      }
    });
  }

  /**
   * Create new collection (all original logic from TypeScript)
   */
  async create(input) {
    const db = await this.getDatabase();
    
    // Check for existing collection with same name (case-insensitive)
    const existing = await this.findByName(input.name);
    if (existing) {
      throw new Error(`Collection with name "${input.name}" already exists`);
    }

    const now = new Date().toISOString();
    const collection = {
      collectionId: this.generateId(),
      name: input.name.trim(),
      description: input.description?.trim() || '',
      color: input.color || '#3B82F6', // Default blue
      sortOrder: input.sortOrder || 'recent',
      createdAt: now,
      updatedAt: now,
      syncState: 'dirty'
    };

    await db.add('collections', collection);
    console.log('Collection created:', collection.name);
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