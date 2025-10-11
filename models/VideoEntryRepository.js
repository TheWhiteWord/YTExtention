// VideoEntryRepository.js - Converted from TypeScript backend
// All CRUD operations preserved, just vanilla JavaScript syntax

class VideoEntryRepository {
  constructor() {
    this.dbName = 'YouTubeCollections';
    this.version = 1;
  }

  /**
   * Get database connection (converted from backend/src/services/database.ts)
   */
  async getDatabase() {
    const { openDB } = await import('https://cdn.skypack.dev/idb');
    
    return await openDB(this.dbName, this.version, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('videoEntries')) {
          const store = db.createObjectStore('videoEntries', { keyPath: 'videoEntryId' });
          store.createIndex('byYoutubeId', 'youtubeId', { unique: true });
          store.createIndex('byUpdatedAt', 'updatedAt');
          store.createIndex('byWatchStatus', 'watchStatus');
          store.createIndex('byCollection', 'collections', { multiEntry: true });
        }
      }
    });
  }

  /**
   * Create new video entry (all original logic from TypeScript)
   */
  async create(input) {
    const db = await this.getDatabase();
    
    // Check for existing entry with same YouTube ID (deduplication)
    const existing = await this.findByYoutubeId(input.youtubeId);
    if (existing) {
      throw new Error(`Video with YouTube ID ${input.youtubeId} already exists`);
    }

    const now = new Date().toISOString();
    const videoEntry = {
      videoEntryId: this.generateId(),
      youtubeId: input.youtubeId,
      canonicalUrl: input.canonicalUrl,
      title: input.title,
      channelTitle: input.channelTitle,
      description: input.description,
      publishedAt: input.publishedAt,
      durationSeconds: input.durationSeconds,
      thumbnailUrl: input.thumbnailUrl,
      tags: input.tags || [],
      collections: [], // Will be populated by VideoCollectionLink
      notes: input.notes || '',
      watchStatus: 'unwatched',
      watchPercent: 0,
      lastWatchedAt: null,
      insightBundleId: null,
      createdAt: now,
      updatedAt: now,
      syncState: 'dirty'
    };

    await db.put('videoEntries', videoEntry);
    console.log('Video entry created:', videoEntry.title);
    
    return videoEntry;
  }

  /**
   * Find video by YouTube ID (for deduplication)
   */
  async findByYoutubeId(youtubeId) {
    const db = await this.getDatabase();
    
    try {
      return await db.getFromIndex('videoEntries', 'byYoutubeId', youtubeId);
    } catch (error) {
      return null; // Not found
    }
  }

  /**
   * Get video by ID
   */
  async findById(videoEntryId) {
    const db = await this.getDatabase();
    return await db.get('videoEntries', videoEntryId);
  }

  /**
   * Update video entry (preserve all update logic)
   */
  async update(videoEntryId, updates) {
    const db = await this.getDatabase();
    
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    const updatedEntry = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
      syncState: 'dirty' // Mark for sync
    };

    // Update watch status based on percentage (original logic)
    if (updates.watchPercent !== undefined) {
      updatedEntry.watchStatus = this.calculateWatchStatus(updates.watchPercent);
      if (updates.watchPercent > existing.watchPercent) {
        updatedEntry.lastWatchedAt = new Date().toISOString();
      }
    }

    await db.put('videoEntries', updatedEntry);
    return updatedEntry;
  }

  /**
   * Search videos (full text search from original)
   */
  async search(query, filters = {}) {
    const db = await this.getDatabase();
    let videos = await db.getAll('videoEntries');

    // Apply text search (same algorithm as TypeScript)
    if (query && query.trim()) {
      const searchTerms = query.toLowerCase().split(' ').filter(term => term.length > 0);
      
      videos = videos.filter(video => {
        const searchableText = [
          video.title,
          video.channelTitle,
          video.description,
          ...video.tags,
          video.notes
        ].join(' ').toLowerCase();

        return searchTerms.every(term => searchableText.includes(term));
      });
    }

    // Apply filters (original filter logic)
    if (filters.watchStatus) {
      videos = videos.filter(video => video.watchStatus === filters.watchStatus);
    }

    if (filters.collection) {
      videos = videos.filter(video => video.collections.includes(filters.collection));
    }

    if (filters.tags && filters.tags.length > 0) {
      videos = videos.filter(video => 
        filters.tags.some(tag => video.tags.includes(tag))
      );
    }

    // Sort by updated date (most recent first)
    videos.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    return videos;
  }

  /**
   * Get videos by collection
   */
  async findByCollection(collectionId) {
    const db = await this.getDatabase();
    return await db.getAllFromIndex('videoEntries', 'byCollection', collectionId);
  }

  /**
   * Update watch progress (from content script)
   */
  async updateWatchProgress(youtubeId, progress) {
    const video = await this.findByYoutubeId(youtubeId);
    if (!video) return null;

    return await this.update(video.videoEntryId, {
      watchPercent: Math.round(progress),
      lastWatchedAt: new Date().toISOString()
    });
  }

  /**
   * Delete video entry
   */
  async delete(videoEntryId) {
    const db = await this.getDatabase();
    await db.delete('videoEntries', videoEntryId);
  }

  /**
   * Get all videos
   */
  async getAll() {
    const db = await this.getDatabase();
    return await db.getAll('videoEntries');
  }

  /**
   * Get videos needing sync
   */
  async findDirtyVideos() {
    const db = await this.getDatabase();
    const videos = await db.getAll('videoEntries');
    return videos.filter(video => video.syncState === 'dirty');
  }

  /**
   * Mark videos as synced
   */
  async markAsSynced(videoEntryIds) {
    const db = await this.getDatabase();
    
    for (const id of videoEntryIds) {
      const video = await this.findById(id);
      if (video) {
        await this.update(id, { syncState: 'clean' });
      }
    }
  }

  // Helper methods (all original logic preserved)
  
  calculateWatchStatus(percentage) {
    if (percentage < 20) return 'unwatched';
    if (percentage >= 90) return 'watched';
    return 'in-progress';
  }

  generateId() {
    // Simple UUID v4 alternative (or use crypto.randomUUID in modern browsers)
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Get statistics (new helper method)
   */
  async getStats() {
    const videos = await this.getAll();
    
    return {
      total: videos.length,
      watched: videos.filter(v => v.watchStatus === 'watched').length,
      inProgress: videos.filter(v => v.watchStatus === 'in-progress').length,
      unwatched: videos.filter(v => v.watchStatus === 'unwatched').length,
      totalWatchTime: videos.reduce((sum, v) => sum + (v.durationSeconds || 0), 0)
    };
  }
}

export { VideoEntryRepository };