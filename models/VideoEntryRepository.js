// VideoEntryRepository.js - Converted from TypeScript backend
// All CRUD operations preserved, just vanilla JavaScript syntax

import { IDBDatabaseWrapper } from '../lib/idb-compat.js';
import { CategoryRepository } from './CategoryRepository.js';
import { TagRepository } from './TagRepository.js';
import { AICoordinator } from '../services/archive/AICoordinator.js';
import { PromptTemplates } from '../services/PromptTemplates.js';

class VideoEntryRepository {
  constructor() {
    this.dbName = 'YouTubeCollections';
    this.version = 8; // Phase 8: Added studies store, fixed collections store creation
    this.categoryRepo = new CategoryRepository();
    this.tagRepo = new TagRepository();
    this.aiCoordinator = new AICoordinator();
    this.promptTemplates = new PromptTemplates();
  }

  /**
   * Initialize repository (compatibility method for tests)
   */
  async initialize() {
    await this.getDatabase();
  }

  /**
   * Get database connection (v3 enhanced schema with categories and tags)
   * Uses native IndexedDB for Service Worker compatibility
   */
  async getDatabase() {
    // Use mock for Node.js testing environment
    if (typeof window === 'undefined' && typeof globalThis !== 'undefined' && globalThis.mockIDB) {
      const self = this;
      return await globalThis.mockIDB.openDB(this.dbName, this.version, {
        upgrade(db, oldVersion, newVersion) {
          self._setupDatabase(db, oldVersion, newVersion);
        }
      });
    }
    
    // Use native IndexedDB for Service Worker (no dynamic import)
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        // Wrap in compatibility layer for idb-like API
        resolve(new IDBDatabaseWrapper(request.result));
      };
      
      request.onupgradeneeded = (event) => {
        console.log('🔧 VideoEntryRepository.onupgradeneeded - initializing database schema');
        const db = event.target.result;
        this._setupDatabase(db, event.oldVersion, event.newVersion);
      };
    });
  }

  /**
   * Setup database schema (extracted for reuse)
   * Handles v5 schema with conversations, messages, and transcriptChunks stores
   */
  _setupDatabase(db, oldVersion, newVersion) {
    console.log(`📊 Setting up VideoEntry database v${newVersion} (from v${oldVersion})`);
    
    // Create videoEntries store with enhanced v3 schema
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
    
    // Create categories store (v3)
    if (!db.objectStoreNames.contains('categories')) {
      const categoriesStore = db.createObjectStore('categories', { keyPath: 'categoryId' });
      categoriesStore.createIndex('byNormalizedName', 'normalizedName', { unique: true });
      categoriesStore.createIndex('byUsageCount', 'usageCount');
      categoriesStore.createIndex('byCreatedAt', 'createdAt');
      categoriesStore.createIndex('byCreatedBy', 'createdBy');
      console.log('✅ Categories store created');
    }
    
    // Create tags store (v3)
    if (!db.objectStoreNames.contains('tags')) {
      const tagsStore = db.createObjectStore('tags', { keyPath: 'tagId' });
      tagsStore.createIndex('byNormalizedName', 'normalizedName', { unique: true });
      tagsStore.createIndex('byUsageCount', 'usageCount');
      tagsStore.createIndex('byLastUsed', 'lastUsed');
      tagsStore.createIndex('byCreatedBy', 'createdBy');
      console.log('✅ Tags store created');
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
    
    // Create preferences store
    if (!db.objectStoreNames.contains('preferences')) {
      db.createObjectStore('preferences', { keyPath: 'id' });
      console.log('✅ Preferences store created');
    }
    
    // ========== Phase 8: Conversational Chat Stores (v5) ==========
    // Migration from v4 to v5: Add conversations, messages, transcriptChunks
    
    if (oldVersion < 5) {
      console.log('🔄 Migrating to v5: Adding conversational chat stores...');
      
      // Create conversations store
      if (!db.objectStoreNames.contains('conversations')) {
        const conversationsStore = db.createObjectStore('conversations', {
          keyPath: 'sessionId'
        });
        conversationsStore.createIndex('createdAt', 'createdAt', { unique: false });
        conversationsStore.createIndex('status', 'status', { unique: false });
        conversationsStore.createIndex('lastMessageAt', 'lastMessageAt', { unique: false });
        console.log('✅ Conversations store created');
      }
      
      // Create messages store
      if (!db.objectStoreNames.contains('messages')) {
        const messagesStore = db.createObjectStore('messages', {
          keyPath: 'messageId'
        });
        messagesStore.createIndex('sessionId', 'sessionId', { unique: false });
        messagesStore.createIndex('timestamp', 'timestamp', { unique: false });
        messagesStore.createIndex('senderType', 'senderType', { unique: false });
        console.log('✅ Messages store created');
      }
      
      // Create transcriptChunks store with composite key
      if (!db.objectStoreNames.contains('transcriptChunks')) {
        const transcriptStore = db.createObjectStore('transcriptChunks', {
          keyPath: ['videoId', 'chunkNumber']
        });
        transcriptStore.createIndex('videoId', 'videoId', { unique: false });
        transcriptStore.createIndex('extractionDate', 'extractionDate', { unique: false });
        console.log('✅ TranscriptChunks store created');
      }
      
      console.log('✅ Migration to v5 complete!');
    }
    
    // ========== Phase 8 Fix: Correct conversation store schema (v6-v7) ==========
    // Migration from v5/v6 to v7: Fix conversations store keyPath
    
    if (oldVersion < 7 && oldVersion >= 5) {
      console.log(`🔄 Migrating to v7: Fixing conversation store schema (from v${oldVersion})...`);
      
      // Delete old conversations store with wrong keyPath
      if (db.objectStoreNames.contains('conversations')) {
        db.deleteObjectStore('conversations');
        console.log('🗑️ Deleted old conversations store');
      }
      
      // Recreate with correct keyPath
      const conversationsStore = db.createObjectStore('conversations', {
        keyPath: 'sessionId'
      });
      conversationsStore.createIndex('createdAt', 'createdAt', { unique: false });
      conversationsStore.createIndex('status', 'status', { unique: false });
      conversationsStore.createIndex('lastMessageAt', 'lastMessageAt', { unique: false });
      console.log('✅ Conversations store recreated with sessionId keyPath');
      
      // Fix messages store indexes
      if (db.objectStoreNames.contains('messages')) {
        db.deleteObjectStore('messages');
        console.log('🗑️ Deleted old messages store');
      }
      
      const messagesStore = db.createObjectStore('messages', {
        keyPath: 'messageId'
      });
      messagesStore.createIndex('sessionId', 'sessionId', { unique: false });
      messagesStore.createIndex('timestamp', 'timestamp', { unique: false });
      messagesStore.createIndex('senderType', 'senderType', { unique: false });
      console.log('✅ Messages store recreated with correct indexes');
      
      // Fix transcriptChunks store
      if (db.objectStoreNames.contains('transcriptChunks')) {
        db.deleteObjectStore('transcriptChunks');
        console.log('🗑️ Deleted old transcriptChunks store');
      }
      
      const transcriptStore = db.createObjectStore('transcriptChunks', {
        keyPath: ['videoId', 'chunkNumber']
      });
      transcriptStore.createIndex('videoId', 'videoId', { unique: false });
      transcriptStore.createIndex('extractionDate', 'extractionDate', { unique: false });
      console.log('✅ TranscriptChunks store recreated with composite keyPath');
      
      console.log('✅ Migration to v7 complete!');
    }
  }

  /**
   * Create new video entry (v8 schema with multi-level embeddings)
   * T030: Extended to support sections array and youtubeChapters
   */
  async create(input) {
    const db = await this.getDatabase();
    
    // Check for existing entry with same YouTube ID (deduplication)
    const existing = await this.findByYoutubeId(input.youtubeId);
    if (existing) {
      throw new Error(`Video with YouTube ID ${input.youtubeId} already exists`);
    }

    const now = new Date().toISOString();
    
    // T030: Validate sections array (3-15 sections required for v8)
    if (input.sections) {
      this._validateSections(input.sections);
    }
    
    // T030: Validate youtubeChapters array if present
    if (input.youtubeChapters) {
      this._validateChapters(input.youtubeChapters);
    }
    
    // Process tags: convert names to IDs, create if needed
    const tagIds = [];
    if (input.tags && Array.isArray(input.tags)) {
      for (const tagName of input.tags) {
        const tag = await this.tagRepo.getOrCreate(tagName);
        tagIds.push(tag.tagId);
        await this.tagRepo.incrementUsage(tag.tagId);
      }
    }
    
    // Process AI-generated category: convert name to ID, create if needed
    let suggestedCategoryId = null;
    if (input.aiInsights?.suggestedCategory) {
      if (typeof input.aiInsights.suggestedCategory === 'number') {
        // Already a numeric ID
        suggestedCategoryId = input.aiInsights.suggestedCategory;
      } else if (typeof input.aiInsights.suggestedCategory === 'string' && !isNaN(input.aiInsights.suggestedCategory)) {
        // Numeric string ID, convert to number
        suggestedCategoryId = Number(input.aiInsights.suggestedCategory);
      } else if (typeof input.aiInsights.suggestedCategory === 'string') {
        // It's a name, convert to ID
        const category = await this.categoryRepo.getOrCreate(input.aiInsights.suggestedCategory);
        suggestedCategoryId = category.categoryId;
        await this.categoryRepo.incrementUsage(category.categoryId);
      }
    }
    
    // Process AI-generated tags: convert names to IDs, create if needed
    const generatedTagIds = [];
    if (input.aiInsights?.generatedTags && Array.isArray(input.aiInsights.generatedTags)) {
      for (const tagNameOrId of input.aiInsights.generatedTags) {
        if (typeof tagNameOrId === 'number') {
          // Already a numeric ID
          generatedTagIds.push(tagNameOrId);
        } else if (typeof tagNameOrId === 'string' && !isNaN(tagNameOrId)) {
          // Numeric string ID, convert to number
          generatedTagIds.push(Number(tagNameOrId));
        } else {
          // It's a name, convert to ID
          const tag = await this.tagRepo.getOrCreate(tagNameOrId);
          generatedTagIds.push(tag.tagId);
          await this.tagRepo.incrementUsage(tag.tagId);
        }
      }
    }
    
    const videoEntry = {
      videoEntryId: this.generateId(),
      youtubeId: input.youtubeId,
      canonicalUrl: input.canonicalUrl,
      title: input.title,
      channelTitle: input.channelTitle,
      description: input.description || '',
      publishedAt: input.publishedAt,
      durationSeconds: input.durationSeconds,
      thumbnailUrl: input.thumbnailUrl,
      tags: tagIds, // Store tag IDs instead of names
      collections: input.collections || [],
      notes: input.notes || '',
      watchStatus: 'unwatched',
      watchPercent: 0,
      lastWatchedAt: null,
      insightBundleId: null,
      syncState: 'dirty',
      
      // T053 fields (Phase 7 preparation)
      filteredDescription: input.filteredDescription ?? null,
      descriptionFilteredAt: input.descriptionFilteredAt ?? null,
      transcript: input.transcript ?? null,
      transcriptLanguage: input.transcriptLanguage ?? null,
      transcriptAutoGenerated: input.transcriptAutoGenerated ?? null,
      transcriptExtractedAt: input.transcriptExtractedAt ?? null,
      chapters: input.chapters ?? null,
      
      // T007: Basic video-level embedding for semantic search (Phase 8 chat requirement)
      embedding: this._validateEmbedding(input.aiInsights?.embedding),
      
      // T030: Multi-level embeddings (v8 schema) - sections array with embeddings
      sections: input.sections ? this._normalizeSections(input.sections) : [],
      
      // T030: YouTube chapter metadata (v8 schema)
      youtubeChapters: input.youtubeChapters || [],
      
      // T006: Advanced multi-chunk embedding fields for transcript search (Phase 7 - Google RAG pattern)
      chunkEmbeddings: this._validateChunkEmbeddings(input.chunkEmbeddings),
      chunkTexts: input.chunkTexts ?? null,
      
      // Enhanced v3 fields
      aiInsights: {
        summary: input.aiInsights?.summary || null,
        summaryConfidence: input.aiInsights?.summaryConfidence || null,
        summarySources: input.aiInsights?.summarySources || [],
        summaryGeneratedAt: input.aiInsights?.summaryGeneratedAt || null,
        chapterSummaries: input.aiInsights?.chapterSummaries || null,
        suggestedCategoryId: suggestedCategoryId, // Category ID (converted from name)
        suggestedTagIds: generatedTagIds, // Tag IDs (converted from names)
        directionalSummaries: {
          technical: null,
          educational: null,
          business: null,
          research: null,
          personal: null,
          creative: null,
          ...(input.aiInsights?.directionalSummaries || {})
        },
        confidence: input.aiInsights?.confidence || 0,
        processingStatus: input.aiInsights?.processingStatus || (input.aiInsights?.summary ? 'complete' : 'offline'),
        lastProcessed: input.aiInsights?.lastProcessed || (input.aiInsights?.summary ? new Date().toISOString() : null),
        ollamaModel: input.aiInsights?.ollamaModel || null,
        promptVersion: input.aiInsights?.promptVersion || null,
        errorMessage: input.aiInsights?.errorMessage || null
      },
      
      connections: {
        relatedVideos: input.connections?.relatedVideos || [],
        similarityScores: input.connections?.similarityScores || {},
        learningPath: {
          prerequisites: input.connections?.learningPath?.prerequisites || [],
          nextSteps: input.connections?.learningPath?.nextSteps || []
        }
      },
      
      uiMetadata: {
        lastViewed: null,
        viewCount: 0,
        searchKeywords: input.uiMetadata?.searchKeywords || [],
        bookmarked: input.bookmarked || input.uiMetadata?.bookmarked || false,
        editHistory: []
      },
      
      // Timestamps
      createdAt: now,
      updatedAt: now
    };

    try {
      await db.put('videoEntries', videoEntry);
      console.log('✅ Enhanced video entry created:', videoEntry.title);
      console.log('📊 AI Insights stored:', JSON.stringify({
        suggestedCategoryId: videoEntry.aiInsights.suggestedCategoryId,
        suggestedTagIds: videoEntry.aiInsights.suggestedTagIds,
        hasEmbedding: !!videoEntry.embedding,
        embeddingDimensions: videoEntry.embedding?.length || 0,
        hasChunkEmbeddings: !!videoEntry.chunkEmbeddings,
        chunkCount: videoEntry.chunkEmbeddings?.length || 0
      }, null, 2));
    } catch (error) {
      console.error('❌ Failed to save video entry to IndexedDB:', error);
      console.error('📊 VideoEntry structure:', {
        hasEmbedding: !!videoEntry.embedding,
        embeddingType: videoEntry.embedding?.constructor?.name,
        embeddingLength: videoEntry.embedding?.length,
        hasChunkEmbeddings: !!videoEntry.chunkEmbeddings,
        chunkEmbeddingsCount: videoEntry.chunkEmbeddings?.length
      });
      throw new Error(`IndexedDB write failed: ${error.message}`);
    }
    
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
   * Get video by ID (joins with categories and tags for v3)
   */
  async findById(videoEntryId) {
    const db = await this.getDatabase();
    const video = await db.get('videoEntries', videoEntryId);
    
    if (!video) {
      return null;
    }
    
    // Populate category details if present
    if (video.aiInsights?.suggestedCategoryId) {
      const category = await this.categoryRepo.findById(video.aiInsights.suggestedCategoryId);
      if (category) {
        video.aiInsights.suggestedCategoryDetails = category.toObject();
      }
    }
    
    // Populate tag details for user tags
    if (video.tags && Array.isArray(video.tags) && video.tags.length > 0) {
      const tagDetails = [];
      for (const tagId of video.tags) {
        const tag = await this.tagRepo.findById(tagId);
        if (tag) {
          tagDetails.push(tag.toObject());
        }
      }
      video.tagDetails = tagDetails;
    }
    
    // Populate AI-generated tag details
    if (video.aiInsights?.suggestedTagIds && Array.isArray(video.aiInsights.suggestedTagIds) && video.aiInsights.suggestedTagIds.length > 0) {
      const generatedTagDetails = [];
      for (const tagId of video.aiInsights.suggestedTagIds) {
        const tag = await this.tagRepo.findById(tagId);
        if (tag) {
          generatedTagDetails.push(tag.toObject());
        }
      }
      video.aiInsights.generatedTagDetails = generatedTagDetails;
    }
    
    return video;
  }

  /**
   * Update video entry (v3 with joined data cleanup)
   */
  async update(videoEntryId, updates) {
    const db = await this.getDatabase();
    
    // Get raw video entry without joined data
    const existing = await db.get('videoEntries', videoEntryId);
    if (!existing) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    // Build updated entry carefully - preserve key fields that shouldn't change
    const updatedEntry = {
      ...existing,
      // Preserve primary key and unique fields
      videoEntryId: existing.videoEntryId,
      youtubeId: existing.youtubeId,
      // Update metadata fields (excluding youtubeId which shouldn't change)
      title: updates.metadata?.title ?? existing.title,
      channelTitle: updates.metadata?.channelTitle ?? existing.channelTitle,
      channelId: updates.metadata?.channelId ?? existing.channelId,
      description: updates.metadata?.description ?? existing.description,
      publishedAt: updates.metadata?.publishedAt ?? existing.publishedAt,
      durationSeconds: updates.metadata?.durationSeconds ?? existing.durationSeconds,
      thumbnailUrl: updates.metadata?.thumbnailUrl ?? existing.thumbnailUrl,
      canonicalUrl: updates.metadata?.canonicalUrl ?? existing.canonicalUrl,
      // Update T053 fields
      filteredDescription: updates.filteredDescription ?? existing.filteredDescription,
      descriptionFilteredAt: updates.descriptionFilteredAt ?? existing.descriptionFilteredAt,
      transcript: updates.transcript ?? existing.transcript,
      transcriptLanguage: updates.transcriptLanguage ?? existing.transcriptLanguage,
      transcriptAutoGenerated: updates.transcriptAutoGenerated ?? existing.transcriptAutoGenerated,
      transcriptExtractedAt: updates.transcriptExtractedAt ?? existing.transcriptExtractedAt,
      chapters: updates.chapters ?? existing.chapters,
      // T007: Update video-level embedding field (Phase 8 chat requirement)
      embedding: updates.aiInsights?.embedding !== undefined ? this._validateEmbedding(updates.aiInsights.embedding) : existing.embedding,
      // T006: Update multi-chunk embedding fields (Phase 7 - Google RAG pattern)
      chunkEmbeddings: updates.chunkEmbeddings !== undefined ? this._validateChunkEmbeddings(updates.chunkEmbeddings) : existing.chunkEmbeddings,
      chunkTexts: updates.chunkTexts !== undefined ? updates.chunkTexts : existing.chunkTexts,
      // T008: Update multi-level sections (Phase 8 - Agentic Knowledge Synthesis)
      sections: updates.sections !== undefined ? this._normalizeSections(updates.sections) : (existing.sections || []),
      // Update AI insights
      aiInsights: {
        ...existing.aiInsights,
        summary: updates.aiInsights?.summary ?? existing.aiInsights?.summary,
        summaryConfidence: updates.aiInsights?.summaryConfidence ?? existing.aiInsights?.summaryConfidence,
        summarySources: updates.aiInsights?.summarySources ?? existing.aiInsights?.summarySources,
        summaryGeneratedAt: updates.aiInsights?.summaryGeneratedAt ?? existing.aiInsights?.summaryGeneratedAt,
        chapterSummaries: updates.aiInsights?.chapterSummaries ?? existing.aiInsights?.chapterSummaries,
        confidence: updates.aiInsights?.confidence ?? existing.aiInsights?.confidence,
        processingStatus: updates.aiInsights?.processingStatus ?? existing.aiInsights?.processingStatus,
        ollamaModel: updates.aiInsights?.ollamaModel ?? existing.aiInsights?.ollamaModel,
        lastProcessed: updates.aiInsights?.lastProcessed ?? existing.aiInsights?.lastProcessed,
        promptVersion: updates.aiInsights?.promptVersion ?? existing.aiInsights?.promptVersion,
        // Map field names: suggestedCategory (from modal) -> suggestedCategoryId (database)
        suggestedCategoryId: updates.aiInsights?.suggestedCategory ?? existing.aiInsights?.suggestedCategoryId,
        // Map field names: generatedTags (from modal) -> suggestedTagIds (database)
        suggestedTagIds: updates.aiInsights?.generatedTags ?? existing.aiInsights?.suggestedTagIds
      },
      // Update user inputs
      userInputs: {
        ...existing.userInputs,
        ...updates.userInputs,
        tags: updates.userInputs?.tags ?? existing.userInputs?.tags ?? [],
        notes: updates.userInputs?.notes ?? existing.userInputs?.notes ?? '',
        watchStatus: updates.userInputs?.watchStatus ?? existing.userInputs?.watchStatus ?? 'to-watch'
      },
      // Update collections
      collections: updates.collections ?? updates.userInputs?.collections ?? existing.collections ?? [],
      // Update timestamps
      updatedAt: new Date().toISOString(),
      syncState: 'dirty' // Mark for sync
    };
    
    // Remove joined data fields (not stored in database)
    delete updatedEntry.tagDetails;
    delete updatedEntry.aiInsights?.suggestedCategoryDetails;
    delete updatedEntry.aiInsights?.generatedTagDetails;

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
   * Add a tag to a video entry
   * @param {string} videoEntryId 
   * @param {string} tagName 
   */
  async addTag(videoEntryId, tagName) {
    const existing = await this.findById(videoEntryId);
    if (!existing) throw new Error(`Video entry ${videoEntryId} not found`);

    // Get or create tag
    const tag = await this.tagRepo.getOrCreate(tagName);
    const tagId = tag.tagId;

    // Check if already tagged
    if (existing.tags && existing.tags.includes(tagId)) {
      return existing; // Already tagged
    }

    // Add tag ID
    const newTags = [...(existing.tags || []), tagId];
    
    // Increment usage
    await this.tagRepo.incrementUsage(tagId);

    // Update video directly to ensure top-level tags are updated
    const db = await this.getDatabase();
    existing.tags = newTags;
    existing.updatedAt = new Date().toISOString();
    existing.syncState = 'dirty';
    
    await db.put('videoEntries', existing);
    return existing;
  }

  /**
   * Remove a tag from a video entry
   * @param {string} videoEntryId 
   * @param {string} tagName 
   */
  async removeTag(videoEntryId, tagName) {
    const existing = await this.findById(videoEntryId);
    if (!existing) throw new Error(`Video entry ${videoEntryId} not found`);

    // Find tag ID
    const tag = await this.tagRepo.findByName(tagName);
    if (!tag) return existing; // Tag doesn't exist, so it's not on video
    
    const tagId = tag.tagId;
    
    if (!existing.tags || !existing.tags.includes(tagId)) {
      return existing;
    }
    
    const newTags = existing.tags.filter(t => t !== tagId);
    
    // Decrement usage
    await this.tagRepo.decrementUsage(tagId);
    
    const db = await this.getDatabase();
    existing.tags = newTags;
    existing.updatedAt = new Date().toISOString();
    existing.syncState = 'dirty';
    
    await db.put('videoEntries', existing);
    return existing;
  }
  
  /**
   * Update notes for a video entry
   * @param {string} videoEntryId 
   * @param {string} notes 
   */
  async updateNotes(videoEntryId, notes) {
     return await this.update(videoEntryId, {
       userInputs: { notes }
     });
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
   * Delete video entry (v3 with category/tag cleanup)
   */
  async delete(videoEntryId) {
    const db = await this.getDatabase();
    
    // Get video entry to clean up references
    const video = await db.get('videoEntries', videoEntryId);
    if (video) {
      // Decrement category usage
      if (video.aiInsights?.suggestedCategory) {
        try {
          await this.categoryRepo.decrementUsage(video.aiInsights.suggestedCategory);
        } catch (error) {
          console.warn('Failed to decrement category usage on delete:', error.message);
        }
      }
      
      // Decrement user tag usage
      if (video.tags && Array.isArray(video.tags)) {
        for (const tagId of video.tags) {
          try {
            await this.tagRepo.decrementUsage(tagId);
          } catch (error) {
            console.warn('Failed to decrement tag usage on delete:', error.message);
          }
        }
      }
      
      // Decrement AI-generated tag usage
      if (video.aiInsights?.generatedTags && Array.isArray(video.aiInsights.generatedTags)) {
        for (const tagId of video.aiInsights.generatedTags) {
          try {
            await this.tagRepo.decrementUsage(tagId);
          } catch (error) {
            console.warn('Failed to decrement generated tag usage on delete:', error.message);
          }
        }
      }
    }
    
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
   * Update AI insights for a video entry (v3 with category/tag handling)
   */
  async updateAIInsights(videoEntryId, aiInsights) {
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    // Handle category change (decrement old, increment new)
    if (aiInsights.suggestedCategory !== undefined) {
      const oldCategory = existing.aiInsights?.suggestedCategory;
      const newCategory = aiInsights.suggestedCategory;
      
      if (oldCategory && oldCategory !== newCategory) {
        try {
          await this.categoryRepo.decrementUsage(oldCategory);
        } catch (error) {
          console.warn('Failed to decrement old category usage:', error.message);
        }
      }
      
      if (newCategory && newCategory !== oldCategory) {
        try {
          await this.categoryRepo.incrementUsage(newCategory);
        } catch (error) {
          console.warn('Failed to increment new category usage:', error.message);
        }
      }
    }
    
    // Handle generatedTags change (decrement old, increment new)
    if (aiInsights.generatedTags !== undefined) {
      const oldTags = existing.aiInsights?.generatedTags || [];
      const newTags = aiInsights.generatedTags || [];
      
      // Decrement removed tags
      for (const oldTagId of oldTags) {
        if (!newTags.includes(oldTagId)) {
          try {
            await this.tagRepo.decrementUsage(oldTagId);
          } catch (error) {
            console.warn('Failed to decrement tag usage:', error.message);
          }
        }
      }
      
      // Increment new tags
      for (const newTagId of newTags) {
        if (!oldTags.includes(newTagId)) {
          try {
            await this.tagRepo.incrementUsage(newTagId);
          } catch (error) {
            console.warn('Failed to increment tag usage:', error.message);
          }
        }
      }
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
   * Regenerate AI insights with optional field-specific feedback (v3)
   * Calls AICoordinator to regenerate specific fields based on natural language feedback
   * 
   * @param {string} videoEntryId - Video entry ID
   * @param {string} fieldName - Field to regenerate: 'summary', 'category', 'tags', or 'all'
   * @param {string} feedbackText - Natural language feedback from user
   * @returns {Promise<VideoEntry>} Updated video entry with regenerated AI insights
   */
  async regenerateAIInsights(videoEntryId, fieldName = 'all', feedbackText = null) {
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    // Validate fieldName
    const validFields = ['summary', 'category', 'tags', 'all'];
    if (!validFields.includes(fieldName)) {
      throw new Error(`Invalid field name: ${fieldName}. Must be one of: ${validFields.join(', ')}`);
    }
    
    // Mark as processing
    await this.updateAIInsights(videoEntryId, {
      processingStatus: 'processing',
      errorMessage: null
    });
    
    console.log(`🔄 Regenerating AI insights for video ${videoEntryId}`);
    console.log(`   📝 Field: ${fieldName}`);
    if (feedbackText) {
      console.log(`   💬 Feedback: ${feedbackText}`);
    }

    try {
      // Check AI availability
      const aiAvailable = await this.aiCoordinator.isAIAvailable();
      if (!aiAvailable) {
        await this.updateAIInsights(videoEntryId, {
          processingStatus: 'offline',
          errorMessage: 'Ollama not available - regeneration failed'
        });
        throw new Error('Ollama not available for AI processing');
      }

      let updatedInsights = {};

      // Regenerate specific field or all fields
      if (fieldName === 'all') {
        // Regenerate all AI insights
        const result = await this.aiCoordinator.processVideo({
          youtubeId: existing.youtubeId,
          title: existing.title,
          channelTitle: existing.channelTitle || existing.channel,
          description: existing.description,
          durationSeconds: existing.durationSeconds || existing.duration
        }, {
          generateSummary: true,
          generateCategory: true,
          generateTags: true,
          discoverConnections: false,
          guidance: feedbackText,
          existingCategories: await this._getExistingCategoryNames(),
          existingTags: await this._getExistingTagNames()
        });

        updatedInsights = {
          summary: result.aiInsights.summary,
          suggestedCategory: result.aiInsights.suggestedCategory,
          generatedTags: result.aiInsights.generatedTags,
          confidence: result.aiInsights.confidence,
          processingStatus: result.aiInsights.processingStatus,
          lastProcessed: result.aiInsights.lastProcessed,
          ollamaModel: result.aiInsights.ollamaModel,
          promptVersion: result.aiInsights.promptVersion,
          errorMessage: result.aiInsights.errorMessage
        };
      } else {
        // Regenerate specific field with feedback
        const regenerationContext = {
          videoData: {
            title: existing.title,
            channelTitle: existing.channelTitle || existing.channel,
            description: existing.description,
            durationSeconds: existing.durationSeconds || existing.duration
          },
          currentValue: existing.aiInsights?.[fieldName],
          feedback: feedbackText,
          existingCategories: await this._getExistingCategoryNames(),
          existingTags: await this._getExistingTagNames(),
          maxTags: 10
        };

        // Generate field-specific regeneration prompt
        const prompt = this.promptTemplates.generateRegenerationPrompt(
          fieldName,
          regenerationContext.videoData,
          regenerationContext.currentValue,
          feedbackText,
          regenerationContext
        );

        // Call Ollama directly with refinement prompt
        const model = this.aiCoordinator.services.modelSelector.selectModel(
          fieldName === 'summary' ? 'summary' : 
          fieldName === 'category' ? 'category' : 'tags'
        );

        const response = await fetch('http://127.0.0.1:11434/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            prompt,
            stream: false,
            options: {
              temperature: 0.3,
              num_ctx: 4096
            }
          })
        });

        if (!response.ok) {
          throw new Error(`Ollama API error: ${response.statusText}`);
        }

        const data = await response.json();
        const aiResponse = data.response;

        // Parse field-specific response
        if (fieldName === 'summary') {
          updatedInsights.summary = aiResponse.trim();
        } else if (fieldName === 'category') {
          updatedInsights.suggestedCategory = this.promptTemplates.parseCategoryResponse(aiResponse);
        } else if (fieldName === 'tags') {
          updatedInsights.generatedTags = this.promptTemplates.parseTagsResponse(aiResponse);
        }

        updatedInsights.processingStatus = 'complete';
        updatedInsights.lastProcessed = new Date().toISOString();
        updatedInsights.ollamaModel = model;
        updatedInsights.promptVersion = this.promptTemplates.getVersion();

        // Track regeneration in edit history
        const historyEntry = {
          timestamp: new Date().toISOString(),
          action: 'ai-regeneration',
          field: fieldName,
          feedback: feedbackText,
          oldValue: existing.aiInsights?.[fieldName],
          newValue: updatedInsights[fieldName]
        };

        await this.updateUIMetadata(videoEntryId, {
          editHistory: [...(existing.uiMetadata?.editHistory || []), historyEntry]
        });
      }

      // Update AI insights with regenerated data
      await this.updateAIInsights(videoEntryId, updatedInsights);

      console.log(`✅ AI insights regenerated successfully`);
      console.log(`   Field: ${fieldName}`);
      console.log(`   Status: ${updatedInsights.processingStatus}`);

      return await this.findById(videoEntryId);

    } catch (error) {
      console.error('❌ AI regeneration failed:', error.message);
      
      await this.updateAIInsights(videoEntryId, {
        processingStatus: 'error',
        errorMessage: `Regeneration failed: ${error.message}`
      });

      throw error;
    }
  }

  /**
   * Get existing category names for AI context (helper method)
   * @private
   */
  async _getExistingCategoryNames() {
    try {
      const categories = await this.categoryRepo.getAll();
      return categories.map(cat => cat.displayName).slice(0, 50);
    } catch (error) {
      console.warn('Failed to fetch existing categories:', error.message);
      return [];
    }
  }

  /**
   * Get existing tag names for AI context (helper method)
   * @private
   */
  async _getExistingTagNames() {
    try {
      const tags = await this.tagRepo.getAll();
      return tags.map(tag => tag.displayName).slice(0, 100);
    } catch (error) {
      console.warn('Failed to fetch existing tags:', error.message);
      return [];
    }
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
   * Filter description for a video entry (T053 Phase 7 preparation)
   * Async method to filter video description via DescriptionFilter service
   * 
   * @param {string} videoEntryId - Video entry ID
   * @param {string} rawDescription - Raw video description to filter
   * @returns {Promise<Object>} Filtered description result with metadata
   */
  async filterDescription(videoEntryId, rawDescription) {
    const existing = await this.findById(videoEntryId);
    if (!existing) {
      throw new Error(`Video entry ${videoEntryId} not found`);
    }

    // Import DescriptionFilter dynamically (to avoid circular dependencies)
    const { DescriptionFilter } = await import('../services/DescriptionFilter.js');
    const descriptionFilter = new DescriptionFilter();

    try {
      // Filter description via LLM
      const result = await descriptionFilter.filterDescription(rawDescription, {
        title: existing.title,
        channelTitle: existing.channelTitle || existing.channel,
        durationSeconds: existing.durationSeconds || existing.duration
      });

      // Update video entry with filtered description
      await this.update(videoEntryId, {
        filteredDescription: result.filteredText,
        descriptionFilteredAt: Date.now()
      });

      console.log(`✅ Description filtered for video ${videoEntryId}`);
      return result;

    } catch (error) {
      console.error('❌ Description filtering failed:', error.message);
      throw error;
    }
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

  /**
   * Validate video-level embedding (T007 Phase 7 - basic semantic search)
   * Ensures embedding is a valid 768-dimensional Float32Array
   * 
   * @param {Float32Array | Array | null | undefined} embedding - Single embedding to validate
   * @returns {Float32Array | null} Validated embedding or null
   * @throws {Error} If embedding is invalid
   * @private
   */
  _validateEmbedding(embedding) {
    // Allow null or undefined (videos without embeddings)
    if (embedding === null || embedding === undefined) {
      return null;
    }
    
    // Convert Array to Float32Array (Chrome message passing deserializes TypedArrays as Arrays)
    if (Array.isArray(embedding)) {
      embedding = new Float32Array(embedding);
    }
    
    // Validate type
    if (!(embedding instanceof Float32Array)) {
      throw new Error('embedding must be Float32Array or null');
    }
    
    // Validate dimensions
    if (embedding.length !== 768) {
      throw new Error(`embedding must be 768 dimensions, got ${embedding.length}`);
    }
    
    // Validate values (no NaN or Infinity)
    for (let i = 0; i < embedding.length; i++) {
      if (!isFinite(embedding[i])) {
        throw new Error(`Invalid value in embedding at index ${i}: ${embedding[i]}`);
      }
    }
    
    return embedding;
  }

  /**
   * Validate chunk embeddings array (T006 Phase 7 - Google RAG pattern)
   * Ensures each embedding is a valid 768-dimensional Float32Array
   * 
   * @param {Float32Array[] | null | undefined} chunkEmbeddings - Array of embeddings to validate
   * @returns {Float32Array[] | null} Validated embeddings array or null
   * @throws {Error} If any embedding is invalid
   * @private
   */
  _validateChunkEmbeddings(chunkEmbeddings) {
    // Allow null or undefined (videos without embeddings)
    if (chunkEmbeddings === null || chunkEmbeddings === undefined) {
      return null;
    }
    
    // Validate type
    if (!Array.isArray(chunkEmbeddings)) {
      throw new Error('chunkEmbeddings must be array or null');
    }
    
    if (chunkEmbeddings.length === 0) {
      return null; // Empty array treated as null
    }
    
    // Validate each embedding (convert Arrays to Float32Array for Chrome message passing)
    const validatedEmbeddings = [];
    for (let i = 0; i < chunkEmbeddings.length; i++) {
      let embedding = chunkEmbeddings[i];
      
      // Convert Array to Float32Array (Chrome message passing deserializes TypedArrays as Arrays)
      if (Array.isArray(embedding)) {
        embedding = new Float32Array(embedding);
      }
      
      if (!(embedding instanceof Float32Array)) {
        throw new Error(`Chunk embedding ${i} must be Float32Array or Array, got ${typeof embedding} (${embedding?.constructor?.name})`);
      }
      
      if (embedding.length !== 768) {
        throw new Error(`Chunk embedding ${i} must be 768 dimensions, got ${embedding.length}`);
      }
      
      // Validate values (no NaN or Infinity)
      for (let j = 0; j < embedding.length; j++) {
        if (!isFinite(embedding[j])) {
          throw new Error(`Invalid value in chunk ${i} at index ${j}: ${embedding[j]}`);
        }
      }
      
      validatedEmbeddings.push(embedding);
    }
    
    return validatedEmbeddings;
  }

  /**
   * T030: Validate sections array structure and count
   * Ensures 3-15 sections per video with valid structure
   * 
   * @param {Array} sections - Sections array to validate
   * @throws {Error} If validation fails
   * @private
   */
  _validateSections(sections) {
    if (!Array.isArray(sections)) {
      throw new Error('sections must be an array');
    }
    
    if (sections.length < 3 || sections.length > 15) {
      throw new Error(`sections array must have 3-15 elements, got ${sections.length}`);
    }
    
    for (let i = 0; i < sections.length; i++) {
      const section = sections[i];
      
      // Validate required fields
      if (typeof section.sectionNumber !== 'number' || section.sectionNumber < 0) {
        throw new Error(`Section ${i} must have non-negative sectionNumber`);
      }
      
      if (!section.sectionTitle || typeof section.sectionTitle !== 'string') {
        throw new Error(`Section ${i} must have sectionTitle string`);
      }
      
      if (!section.text || typeof section.text !== 'string') {
        throw new Error(`Section ${i} must have text string`);
      }
      
      // T030: Validate text length (500-3000 chars flexible around 2000 target)
      if (section.text.length < 500 || section.text.length > 3000) {
        throw new Error(`Section ${i} text must be 500-3000 chars, got ${section.text.length}`);
      }
      
      // Validate character offsets
      if (typeof section.startChar !== 'number' || typeof section.endChar !== 'number') {
        throw new Error(`Section ${i} must have startChar and endChar numbers`);
      }
      
      if (section.startChar >= section.endChar) {
        throw new Error(`Section ${i} startChar must be < endChar`);
      }
      
      // T030: Validate embedding if present (must be Float32Array[768])
      if (section.embedding !== null && section.embedding !== undefined) {
        if (!(section.embedding instanceof Float32Array) || section.embedding.length !== 768) {
          throw new Error(`Section ${i} embedding must be Float32Array[768] or null`);
        }
        
        // Validate normalized (unit vector)
        const norm = this._calculateNorm(section.embedding);
        if (Math.abs(norm - 1.0) > 0.01) {
          throw new Error(`Section ${i} embedding not normalized (||v|| = ${norm.toFixed(4)}, expected 1.0)`);
        }
      }
    }
  }

  /**
   * T030: Normalize sections array (convert Array embeddings to Float32Array)
   * Chrome message passing deserializes TypedArrays as Arrays
   * 
   * @param {Array} sections - Sections array to normalize
   * @returns {Array} Normalized sections with Float32Array embeddings
   * @private
   */
  _normalizeSections(sections) {
    return sections.map(section => ({
      ...section,
      embedding: section.embedding && Array.isArray(section.embedding)
        ? new Float32Array(section.embedding)
        : section.embedding
    }));
  }

  /**
   * T030: Validate YouTube chapters array
   * Ensures ascending timestamps and valid structure
   * 
   * @param {Array} chapters - Chapters array to validate
   * @throws {Error} If validation fails
   * @private
   */
  _validateChapters(chapters) {
    if (!Array.isArray(chapters)) {
      throw new Error('youtubeChapters must be an array');
    }
    
    let lastTimestamp = -1;
    for (let i = 0; i < chapters.length; i++) {
      const chapter = chapters[i];
      
      if (!chapter.title || typeof chapter.title !== 'string') {
        throw new Error(`Chapter ${i} must have title string`);
      }
      
      if (typeof chapter.startSeconds !== 'number' || chapter.startSeconds < 0) {
        throw new Error(`Chapter ${i} must have non-negative startSeconds`);
      }
      
      // Ensure ascending order
      if (chapter.startSeconds <= lastTimestamp) {
        throw new Error(`Chapter ${i} timestamps must be ascending (got ${chapter.startSeconds} after ${lastTimestamp})`);
      }
      
      lastTimestamp = chapter.startSeconds;
    }
  }

  /**
   * T030: Calculate vector norm (for embedding normalization validation)
   * 
   * @param {Float32Array} vector - Vector to calculate norm for
   * @returns {number} Euclidean norm
   * @private
   */
  _calculateNorm(vector) {
    let sumSquares = 0;
    for (let i = 0; i < vector.length; i++) {
      sumSquares += vector[i] * vector[i];
    }
    return Math.sqrt(sumSquares);
  }

  /**
   * Add a video to a collection
   * @param {string} videoEntryId 
   * @param {string} collectionId 
   */
  async addToCollection(videoEntryId, collectionId) {
    const existing = await this.findById(videoEntryId);
    if (!existing) throw new Error(`Video entry ${videoEntryId} not found`);

    // Check if already in collection
    if (existing.collections && existing.collections.includes(collectionId)) {
      return existing; // Already in collection
    }

    // Add collection ID
    const newCollections = [...(existing.collections || []), collectionId];
    
    // Update video directly
    const db = await this.getDatabase();
    existing.collections = newCollections;
    existing.updatedAt = new Date().toISOString();
    existing.syncState = 'dirty';
    
    await db.put('videoEntries', existing);
    return existing;
  }

  /**
   * Remove a video from a collection
   * @param {string} videoEntryId 
   * @param {string} collectionId 
   */
  async removeFromCollection(videoEntryId, collectionId) {
    const existing = await this.findById(videoEntryId);
    if (!existing) throw new Error(`Video entry ${videoEntryId} not found`);

    if (!existing.collections || !existing.collections.includes(collectionId)) {
      return existing;
    }
    
    const newCollections = existing.collections.filter(c => c !== collectionId);
    
    const db = await this.getDatabase();
    existing.collections = newCollections;
    existing.updatedAt = new Date().toISOString();
    existing.syncState = 'dirty';
    
    await db.put('videoEntries', existing);
    return existing;
  }
}

export { VideoEntryRepository };