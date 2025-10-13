// VideoEntryRepository.js - Converted from TypeScript backend
// All CRUD operations preserved, just vanilla JavaScript syntax

import { IDBDatabaseWrapper } from '../lib/idb-compat.js';

class VideoEntryRepository {
  constructor() {
    this.dbName = 'YouTubeCollections';
    this.version = 1;
  }

  /**
   * Initialize repository (compatibility method for tests)
   */
  async initialize() {
    await this.getDatabase();
  }

  /**
   * Get database connection (v2 enhanced schema)
   * Uses native IndexedDB for Service Worker compatibility
   */
  async getDatabase() {
    // Use mock for Node.js testing environment
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      const self = this;
      return await globalThis.mockIDB.openDB(this.dbName, 2, {
        upgrade(db, oldVersion, newVersion) {
          self._setupDatabase(db, oldVersion, newVersion);
        }
      });
    }
    
    // Use native IndexedDB for Service Worker (no dynamic import)
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, 2);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        // Wrap in compatibility layer for idb-like API
        resolve(new IDBDatabaseWrapper(request.result));
      };
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        this._setupDatabase(db, event.oldVersion, event.newVersion);
      };
    });
  }

  /**
   * Setup database schema (extracted for reuse)
   */
  _setupDatabase(db, oldVersion, newVersion) {
    console.log(`📊 Setting up VideoEntry database v${newVersion}`);
    
    // Create videoEntries store with enhanced v2 schema
    if (!db.objectStoreNames.contains('videoEntries')) {
      const store = db.createObjectStore('videoEntries', { keyPath: 'videoEntryId' });
      
      // Original indexes
      store.createIndex('byYoutubeId', 'youtubeId', { unique: true });
      store.createIndex('byUpdatedAt', 'updatedAt');
      store.createIndex('byWatchStatus', 'watchStatus');
      store.createIndex('byCollection', 'collections', { multiEntry: true });
      
      // Enhanced v2 indexes
      store.createIndex('byProcessingStatus', 'aiInsights.processingStatus');
      store.createIndex('byBookmark', 'uiMetadata.bookmarked');
      store.createIndex('byLastViewed', 'uiMetadata.lastViewed');
    }
        
        // Create other v2 tables if they don't exist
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
  }

  /**
   * Create new video entry (enhanced v2 schema with all fields)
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
      // Original v1 fields (preserved)
      videoEntryId: this.generateId(),
      youtubeId: input.youtubeId,
      canonicalUrl: input.canonicalUrl || input.url,
      url: input.url || input.canonicalUrl,
      title: input.title,
      channelTitle: input.channelTitle || input.channel,
      channel: input.channel || input.channelTitle,
      description: input.description,
      publishedAt: input.publishedAt || input.publishDate,
      publishDate: input.publishDate || input.publishedAt,
      durationSeconds: input.durationSeconds || input.duration,
      duration: input.duration || input.durationSeconds,
      thumbnailUrl: input.thumbnailUrl || input.thumbnail,
      thumbnail: input.thumbnail || input.thumbnailUrl,
      tags: input.tags || [],
      collections: input.collections || [],
      notes: input.notes || '',
      watchStatus: 'unwatched',
      watchPercent: 0,
      lastWatchedAt: null,
      insightBundleId: null,
      syncState: 'dirty',
      
      // Enhanced v2 fields (included by default)
      aiInsights: {
        directionalSummaries: {
          technical: null,
          educational: null,
          business: null,
          research: null,
          personal: null,
          creative: null
        },
        confidence: 0,
        processingStatus: 'offline',
        lastProcessed: null,
        ollamaModel: null,
        promptVersion: null
      },
      
      connections: {
        relatedVideos: [],
        similarityScores: {},
        learningPath: {
          prerequisites: [],
          nextSteps: []
        }
      },
      
      uiMetadata: {
        lastViewed: null,
        viewCount: 0,
        searchKeywords: [],
        bookmarked: input.bookmarked || false,
        editHistory: []
      },
      
      // Timestamps
      createdAt: now,
      updatedAt: now
    };

    await db.put('videoEntries', videoEntry);
    console.log('Enhanced video entry created:', videoEntry.title);
    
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
    return true;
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
   * Update AI insights for a video entry (Tier 2/3)
   */
  async updateAIInsights(videoEntryId, aiInsights) {
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    const updatedInsights = {
      ...existing.aiInsights,
      ...aiInsights,
      lastProcessed: new Date().toISOString()
    };

    return await this.update(videoEntryId, {
      aiInsights: updatedInsights
    });
  }

  /**
   * Update knowledge connections for a video entry (Tier 3)
   */
  async updateConnections(videoEntryId, connections) {
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    const updatedConnections = {
      ...existing.connections,
      ...connections
    };

    return await this.update(videoEntryId, {
      connections: updatedConnections
    });
  }

  /**
   * Update UI metadata for enhanced user experience
   */
  async updateUIMetadata(videoEntryId, uiMetadata) {
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    const updatedUIMetadata = {
      ...existing.uiMetadata,
      ...uiMetadata,
      viewCount: (existing.uiMetadata?.viewCount || 0) + (uiMetadata.incrementView ? 1 : 0)
    };

    // Track view
    if (uiMetadata.incrementView) {
      updatedUIMetadata.lastViewed = new Date().toISOString();
    }

    return await this.update(videoEntryId, {
      uiMetadata: updatedUIMetadata
    });
  }

  /**
   * Search videos with enhanced AI-powered capabilities (Tier 2/3)
   */
  async searchEnhanced(query, filters = {}) {
    const basicResults = await this.search(query, filters);
    
    // Apply enhanced filters for v2 schema
    let enhancedResults = basicResults;
    
    // Filter by AI processing status
    if (filters.aiProcessingStatus) {
      enhancedResults = enhancedResults.filter(video => 
        video.aiInsights?.processingStatus === filters.aiProcessingStatus
      );
    }
    
    // Filter by bookmarks
    if (filters.bookmarked !== undefined) {
      enhancedResults = enhancedResults.filter(video => 
        video.uiMetadata?.bookmarked === filters.bookmarked
      );
    }
    
    // Filter by AI confidence threshold
    if (filters.minAIConfidence) {
      enhancedResults = enhancedResults.filter(video => 
        (video.aiInsights?.confidence || 0) >= filters.minAIConfidence
      );
    }
    
    // Enhanced sorting options
    if (filters.sortBy === 'aiConfidence') {
      enhancedResults.sort((a, b) => 
        (b.aiInsights?.confidence || 0) - (a.aiInsights?.confidence || 0)
      );
    } else if (filters.sortBy === 'viewCount') {
      enhancedResults.sort((a, b) => 
        (b.uiMetadata?.viewCount || 0) - (a.uiMetadata?.viewCount || 0)
      );
    } else if (filters.sortBy === 'lastViewed') {
      enhancedResults.sort((a, b) => {
        const aViewed = a.uiMetadata?.lastViewed;
        const bViewed = b.uiMetadata?.lastViewed;
        if (!aViewed && !bViewed) return 0;
        if (!aViewed) return 1;
        if (!bViewed) return -1;
        return new Date(bViewed) - new Date(aViewed);
      });
    }
    
    return enhancedResults;
  }

  /**
   * Get videos by AI processing status (Tier 2/3)
   */
  async getVideosByProcessingStatus(status) {
    const db = await this.getDatabase();
    
    try {
      return await db.getAllFromIndex('videoEntries', 'byProcessingStatus', status);
    } catch (error) {
      // Fallback for v1 databases without the index
      const allVideos = await db.getAll('videoEntries');
      return allVideos.filter(video => 
        video.aiInsights?.processingStatus === status
      );
    }
  }

  /**
   * Get bookmarked videos (All Tiers)
   */
  async getBookmarkedVideos() {
    const db = await this.getDatabase();
    
    try {
      return await db.getAllFromIndex('videoEntries', 'byBookmark', true);
    } catch (error) {
      // Fallback for v1 databases without the index
      const allVideos = await db.getAll('videoEntries');
      return allVideos.filter(video => video.uiMetadata?.bookmarked);
    }
  }

  /**
   * Get recently viewed videos (All Tiers)
   */
  async getRecentlyViewedVideos(limit = 20) {
    const db = await this.getDatabase();
    
    try {
      // Get all videos sorted by last viewed
      const allVideos = await db.getAll('videoEntries');
      const viewedVideos = allVideos
        .filter(video => video.uiMetadata?.lastViewed)
        .sort((a, b) => new Date(b.uiMetadata.lastViewed) - new Date(a.uiMetadata.lastViewed))
        .slice(0, limit);
      
      return viewedVideos;
    } catch (error) {
      console.error('Error getting recently viewed videos:', error);
      return [];
    }
  }

  /**
   * Get videos needing AI processing (Tier 2/3)
   */
  async getVideosNeedingAIProcessing() {
    const allVideos = await this.getAll();
    
    return allVideos.filter(video => 
      !video.aiInsights?.processingStatus || 
      video.aiInsights.processingStatus === 'offline' ||
      video.aiInsights.processingStatus === 'error'
    );
  }

  /**
   * Get enhanced statistics with v2 schema data
   */
  async getEnhancedStats() {
    const videos = await this.getAll();
    const basicStats = await this.getStats();
    
    // Enhanced statistics with v2 fields
    const enhancedStats = {
      ...basicStats,
      
      // AI Processing Statistics
      aiProcessing: {
        total: videos.length,
        processed: videos.filter(v => v.aiInsights?.processingStatus === 'complete').length,
        pending: videos.filter(v => v.aiInsights?.processingStatus === 'pending').length,
        processing: videos.filter(v => v.aiInsights?.processingStatus === 'processing').length,
        offline: videos.filter(v => !v.aiInsights?.processingStatus || v.aiInsights.processingStatus === 'offline').length,
        error: videos.filter(v => v.aiInsights?.processingStatus === 'error').length
      },
      
      // UI Engagement Statistics
      engagement: {
        bookmarked: videos.filter(v => v.uiMetadata?.bookmarked).length,
        totalViews: videos.reduce((sum, v) => sum + (v.uiMetadata?.viewCount || 0), 0),
        averageViews: videos.length > 0 ? 
          videos.reduce((sum, v) => sum + (v.uiMetadata?.viewCount || 0), 0) / videos.length : 0,
        recentlyViewed: videos.filter(v => {
          const lastViewed = v.uiMetadata?.lastViewed;
          if (!lastViewed) return false;
          const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
          return new Date(lastViewed) > dayAgo;
        }).length
      },
      
      // Knowledge Connections Statistics
      connections: {
        videosWithConnections: videos.filter(v => 
          v.connections?.relatedVideos?.length > 0
        ).length,
        totalConnections: videos.reduce((sum, v) => 
          sum + (v.connections?.relatedVideos?.length || 0), 0
        ),
        videosWithLearningPaths: videos.filter(v => 
          (v.connections?.learningPath?.prerequisites?.length || 0) > 0 ||
          (v.connections?.learningPath?.nextSteps?.length || 0) > 0
        ).length
      }
    };
    
    return enhancedStats;
  }

  /**
   * Get statistics (enhanced for backward compatibility)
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