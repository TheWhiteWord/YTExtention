// VideoEntryRepository.js - Converted from TypeScript backend
// All CRUD operations preserved, just vanilla JavaScript syntax

import { BaseRepository } from './BaseRepository.js';
import { CategoryRepository } from './CategoryRepository.js';
import { TagRepository } from './TagRepository.js';
import { TranscriptChunkRepository } from './TranscriptChunkRepository.js';
import { PromptTemplates } from '../services/PromptTemplates.js';

class VideoEntryRepository extends BaseRepository {
  constructor() {
    super(); // v11: added byCategory index for category scoping in /analyze
    this.categoryRepo = new CategoryRepository();
    this.tagRepo = new TagRepository();
    this.transcriptChunkRepo = new TranscriptChunkRepository();
    this.promptTemplates = new PromptTemplates();
  }

  /**
   * Setup database schema (extracted for reuse)
   * Handles v5 schema with conversations, messages, and transcriptChunks stores
   */
  _setupStores(db, oldVersion, newVersion, transaction) {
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

      // v11: Category scoping index (for /analyze --category=...)
      store.createIndex('byCategory', 'aiInsights.suggestedCategoryId');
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

    // ========== Phase 8: Optimization Indexes (v9) ==========
    if (oldVersion < 9) {
      console.log('🔄 Migrating to v9: Adding optimization indexes...');
      
      if (transaction) {
        const store = transaction.objectStore('videoEntries');
        
        if (!store.indexNames.contains('byTitle')) {
          store.createIndex('byTitle', 'title');
          console.log('✅ Created byTitle index');
        }
        
        if (!store.indexNames.contains('byCreatedAt')) {
          store.createIndex('byCreatedAt', 'createdAt');
          console.log('✅ Created byCreatedAt index');
        }
        
        if (!store.indexNames.contains('byTags')) {
          store.createIndex('byTags', 'tags', { multiEntry: true });
          console.log('✅ Created byTags index');
        }
      } else {
        console.warn('⚠️ Cannot add indexes: transaction missing');
      }
      
      console.log('✅ Migration to v9 complete!');
    }
  }

  /**
   * Resolve a category/tag reference to a stored ID, creating the record when the
   * reference is a name.
   *
   * Callers hand us either an existing ID or a display name (the AI generates names,
   * the UI hands back IDs). Deciding which by inspecting the string cannot work: IDs
   * are UUIDs, so a numeric-string test classifies every UUID as a name and
   * `getOrCreate()` then creates a junk record *named* after the UUID. So don't guess —
   * ask the store: if the value is a key it already holds, it is an ID.
   *
   * @private
   * @param {{findById: Function, getOrCreate: Function, incrementUsage: Function}} repo
   * @param {string|number|null|undefined} ref - existing ID or a display name
   * @param {string} idField - entity key holding the id ('categoryId' | 'tagId')
   * @param {Set<string|number>} [countedIds] - IDs already usage-counted in this
   *   save; when provided, incrementUsage is skipped for IDs already in the Set
   *   (shared across lists so one save counts each tag at most once)
   * @returns {Promise<string|number|null>} stored ID, or null when there is nothing to resolve
   */
  async _resolveRefToId(repo, ref, idField, countedIds = null) {
    if (ref === null || ref === undefined || ref === '') {
      return null;
    }

    // Already a stored record's key? Then it is an ID — use it as-is, create nothing.
    const existingById = await repo.findById(ref);
    if (existingById) {
      return existingById[idField];
    }

    // Not a known key. A non-string cannot be a name, so there is nothing to create;
    // returning it unchanged would write a dangling reference.
    if (typeof ref !== 'string') {
      return null;
    }

    // A name: get-or-create, and count the new usage — at most once per ID per
    // save when a `countedIds` Set is shared across the resolved lists.
    const record = await repo.getOrCreate(ref);
    if (!countedIds || !countedIds.has(record[idField])) {
      await repo.incrementUsage(record[idField]);
      if (countedIds) {
        countedIds.add(record[idField]);
      }
    }
    return record[idField];
  }

  /**
   * Resolve a list of category/tag references to stored IDs. Order is preserved,
   * duplicate refs (exact string) and duplicate resolved IDs are dropped, and
   * unresolvable entries are dropped rather than persisted as dangling references.
   * Usage is incremented at most once per ID per call — pass a shared `countedIds`
   * Set to count an ID only once across several lists of the same save.
   * @private
   */
  async _resolveRefsToIds(repo, refs, idField, countedIds = new Set()) {
    if (!Array.isArray(refs)) {
      return [];
    }
    const ids = [];
    const seenRefs = new Set();
    const seenIds = new Set();
    for (const ref of refs) {
      // Exact-string dedupe of the input refs, order preserved.
      if (seenRefs.has(ref)) {
        continue;
      }
      seenRefs.add(ref);
      const id = await this._resolveRefToId(repo, ref, idField, countedIds);
      // Dedupe the resolved IDs too — distinct names can resolve to one record
      // via semantic dedup, and the persisted list must not carry it twice.
      if (id !== null && !seenIds.has(id)) {
        seenIds.add(id);
        ids.push(id);
      }
    }
    return ids;
  }

  /**
   * Create new video entry (v8 schema with multi-level embeddings)
   * T030: Extended to support sections array and youtubeChapters
   */
  async create(input) {
    return this._executeWithRetry('create', async () => {
      const db = await this.getDatabase();
      
      // Check for existing entry with same YouTube ID (deduplication).
      // If an explicit videoEntryId is supplied, this is an INTENTIONAL update (Save-over-existing /
      // "Update Video") — skip the duplicate guard and let the upsert below overwrite that specific
      // entry. The guard still throws for accidental no-id duplicates (prevents silent dupes).
      const existingByYoutube = await this.findByYoutubeId(input.youtubeId);
      if (existingByYoutube && !input.videoEntryId) {
        throw new Error(`Video with YouTube ID ${input.youtubeId} already exists`);
      }
      // For an explicit update, load the target entry so immutable/aux fields are preserved on overwrite.
      const existingEntry = input.videoEntryId
        ? await this.findById(input.videoEntryId)
        : (existingByYoutube || null);

      const now = new Date().toISOString();
      
      // T030: Validate sections array (3-15 sections required for v8)
      if (input.sections) {
        this._validateSections(input.sections);
      }
      
      // T030: Validate youtubeChapters array if present
      if (input.youtubeChapters) {
        this._validateChapters(input.youtubeChapters);
      }
      
      // Process tags: resolve names/IDs to stored IDs, creating by name where needed.
      // One counted-ids Set is shared with the AI-generated-tag resolution below, so
      // a name appearing in both lists is created and usage-counted exactly once
      // per save (the new UI sends the same tag names in userInputs.tags and
      // aiInsights.generatedTags).
      const countedTagIds = new Set();
      const tagIds = await this._resolveRefsToIds(this.tagRepo, input.tags, 'tagId', countedTagIds);

      // Process AI-generated category: resolve name/ID to a stored ID
      const suggestedCategoryId = await this._resolveRefToId(
        this.categoryRepo, input.aiInsights?.suggestedCategory, 'categoryId'
      );

      // Process AI-generated tags: resolve names/IDs to stored IDs (same counted-ids
      // Set as the user tags above, so overlap between the two lists counts once)
      const generatedTagIds = await this._resolveRefsToIds(
        this.tagRepo, input.aiInsights?.generatedTags, 'tagId', countedTagIds
      );
      
      const videoEntry = {
        videoEntryId: input.videoEntryId || this.generateId(),
        youtubeId: input.youtubeId,
        canonicalUrl: input.canonicalUrl,
        title: input.title,
        channelTitle: input.channelTitle,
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
        transcript: input.transcript ?? null,
        transcriptLanguage: input.transcriptLanguage ?? null,
        transcriptAutoGenerated: input.transcriptAutoGenerated ?? null,
        transcriptExtractedAt: input.transcriptExtractedAt ?? null,
        chapters: input.chapters ?? null,
        
        // T030: Multi-level sections (v8 schema) - sections array with embeddings
        sections: input.sections ? this._normalizeSections(input.sections) : [],
        
        // T030: YouTube chapter metadata (v8 schema)
        youtubeChapters: input.youtubeChapters || [],

        // L1 summary embedding (v8 schema) — optional, populated at save time
        embedding: input.embedding ?? null,
        embeddingModel: input.embeddingModel ?? null,
        embeddingDim: input.embeddingDim ?? null,
        contentHash: input.contentHash ?? null,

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

      // Preserve immutable / user-owned fields when this is an update (explicit videoEntryId).
      // Without this, an upsert would wipe watch progress, edit history, and createdAt.
      if (existingEntry) {
        videoEntry.watchStatus = existingEntry.watchStatus ?? videoEntry.watchStatus;
        videoEntry.watchPercent = existingEntry.watchPercent ?? videoEntry.watchPercent;
        videoEntry.lastWatchedAt = existingEntry.lastWatchedAt ?? videoEntry.lastWatchedAt;
        videoEntry.createdAt = existingEntry.createdAt ?? videoEntry.createdAt;
        videoEntry.insightBundleId = existingEntry.insightBundleId ?? null;
        videoEntry.bookmarked = (input.bookmarked !== undefined)
          ? input.bookmarked
          : (existingEntry.bookmarked ?? videoEntry.bookmarked);
        videoEntry.uiMetadata = {
          ...(existingEntry.uiMetadata || {}),
          editHistory: existingEntry.uiMetadata?.editHistory || []
        };
      }
      try {
        await db.put('videoEntries', videoEntry);
        console.log('✅ Enhanced video entry created:', videoEntry.title);
        console.log('📊 AI Insights stored:', JSON.stringify({
          suggestedCategoryId: videoEntry.aiInsights.suggestedCategoryId,
          suggestedTagIds: videoEntry.aiInsights.suggestedTagIds,
          hasEmbedding: !!videoEntry.embedding,
          embeddingDimensions: videoEntry.embedding?.length || 0
        }, null, 2));
      } catch (error) {
        console.error('❌ Failed to save video entry to IndexedDB:', error);
        console.error('📊 VideoEntry structure:', {
          hasEmbedding: !!videoEntry.embedding,
          embeddingType: videoEntry.embedding?.constructor?.name,
          embeddingLength: videoEntry.embedding?.length
        });
        throw new Error(`IndexedDB write failed: ${error.message}`);
      }
      
      return videoEntry;
    }, input);
  }

  /**
   * Delete a video entry and clean up related data
   * @param {string} videoEntryId 
   */
  async delete(videoEntryId) {
    return this._executeWithRetry('delete', async () => {
      const db = await this.getDatabase();
      
      // Get video first to clean up tags/categories
      const video = await this.findById(videoEntryId);
      if (!video) {
        console.warn(`Video entry ${videoEntryId} not found, nothing to delete`);
        return false;
      }

      // Decrement tag usage
      if (video.tags && Array.isArray(video.tags)) {
        for (const tagId of video.tags) {
          await this.tagRepo.decrementUsage(tagId);
        }
      }

      // Decrement category usage
      if (video.aiInsights?.suggestedCategoryId) {
        await this.categoryRepo.decrementUsage(video.aiInsights.suggestedCategoryId);
      }

      // Delete transcript chunks
      if (this.transcriptChunkRepo) {
         await this.transcriptChunkRepo.deleteChunks(video.videoEntryId);
      }

      // Delete the video entry
      await db.delete('videoEntries', videoEntryId);
      
      console.log(`🗑️ Deleted video entry: ${video.title}`);
      return true;
    });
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
   * Get all video IDs in a category.
   * Scans videoEntries for aiInsights.suggestedCategoryId === categoryId.
   * @param {string} categoryId - Category UUID
   * @returns {Promise<string[]>} Array of videoEntryId UUIDs
   */
  async getVideoIdsByCategoryId(categoryId) {
    if (!categoryId) return [];
    const db = await this.getDatabase();
    try {
      const all = await db.getAll('videoEntries');
      return all
        .filter(v => v.aiInsights?.suggestedCategoryId === categoryId)
        .map(v => v.videoEntryId);
    } catch (error) {
      console.warn(`[VideoEntryRepository] Failed to get video IDs for category ${categoryId}:`, error);
      return [];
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
    return this._executeWithRetry('update', async () => {
      const db = await this.getDatabase();
      
      // Get raw video entry without joined data
      const existing = await db.get('videoEntries', videoEntryId);
      if (!existing) {
        throw new Error(`Video entry ${videoEntryId} not found`);
      }

      // Resolve category/tag references to stored IDs before persisting. The modal sends
      // `suggestedCategory`/`generatedTags` holding either IDs or names; writing them
      // through unresolved would leave a name sitting in an ID field.
      const updatedCategoryId = updates.aiInsights?.suggestedCategory !== undefined
        ? await this._resolveRefToId(this.categoryRepo, updates.aiInsights.suggestedCategory, 'categoryId')
        : existing.aiInsights?.suggestedCategoryId;
      const updatedTagIds = updates.aiInsights?.generatedTags !== undefined
        ? await this._resolveRefsToIds(this.tagRepo, updates.aiInsights.generatedTags, 'tagId')
        : existing.aiInsights?.suggestedTagIds;
      const existingUserInputs = existing.userInputs ?? {};
      const updateUserInputs = updates.userInputs ?? {};
      const userInputUpdates = Object.fromEntries(
        Object.entries(updateUserInputs).filter(([key]) => key !== 'notes'),
      );
      const notes =
        updateUserInputs.notes !== undefined
          ? updateUserInputs.notes || ''
          : updates.notes !== undefined
            ? updates.notes || ''
            : existing.notes ?? '';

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
        publishedAt: updates.metadata?.publishedAt ?? existing.publishedAt,
        durationSeconds: updates.metadata?.durationSeconds ?? existing.durationSeconds,
        thumbnailUrl: updates.metadata?.thumbnailUrl ?? existing.thumbnailUrl,
        canonicalUrl: updates.metadata?.canonicalUrl ?? existing.canonicalUrl,
        // watchStatus is a top-level field (indexed byWatchStatus). Accept it flat
        // or nested under userInputs, falling back to the existing value.
        watchStatus: updates.watchStatus ?? updates.userInputs?.watchStatus ?? existing.watchStatus ?? 'to-watch',
        // Update T053 fields
        transcript: updates.transcript ?? existing.transcript,
        transcriptLanguage: updates.transcriptLanguage ?? existing.transcriptLanguage,
        transcriptAutoGenerated: updates.transcriptAutoGenerated ?? existing.transcriptAutoGenerated,
        transcriptExtractedAt: updates.transcriptExtractedAt ?? existing.transcriptExtractedAt,
        chapters: updates.chapters ?? existing.chapters,
        // T008: Update multi-level sections (Phase 8 - Agentic Knowledge Synthesis)
        sections: updates.sections !== undefined ? this._normalizeSections(updates.sections) : (existing.sections || []),
        // L1 summary embedding preservation (Section 2)
        embedding: updates.embedding !== undefined ? updates.embedding : existing.embedding,
        embeddingModel: updates.embeddingModel !== undefined ? updates.embeddingModel : existing.embeddingModel,
        embeddingDim: updates.embeddingDim !== undefined ? updates.embeddingDim : existing.embeddingDim,
        contentHash: updates.contentHash !== undefined ? updates.contentHash : existing.contentHash,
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
          // Map field names: suggestedCategory (from modal) -> suggestedCategoryId (database),
          // resolved to a stored ID above.
          suggestedCategoryId: updatedCategoryId,
          // Map field names: generatedTags (from modal) -> suggestedTagIds (database)
          suggestedTagIds: updatedTagIds
        },
        // Update user inputs
        userInputs: {
          ...existingUserInputs,
          ...userInputUpdates,
          tags: updateUserInputs.tags ?? existingUserInputs.tags ?? [],
          // Accept watchStatus at the top level (callers often pass it flat) or nested.
          watchStatus: updates.watchStatus ?? updateUserInputs.watchStatus ?? existingUserInputs.watchStatus ?? 'to-watch'
        },
        // Update collections
        collections: updates.collections ?? updateUserInputs.collections ?? existing.collections ?? [],
        // Notes are stored at the top level of the entry, not nested in userInputs.
        notes,
        // Update timestamps
        updatedAt: new Date().toISOString(),
        syncState: 'dirty' // Mark for sync
      };
      
      // Remove joined data fields (not stored in database)
      delete updatedEntry.tagDetails;
      delete updatedEntry.aiInsights?.suggestedCategoryDetails;
      delete updatedEntry.aiInsights?.generatedTagDetails;
      // `generatedTags` is an input-layer name; the persisted field is `suggestedTagIds`.
      // Spreading a previously-written entry can carry it forward — drop it so no stale
      // name list survives beside the IDs.
      delete updatedEntry.aiInsights?.generatedTags;

      // Update watch status based on percentage (original logic)
      if (updates.watchPercent !== undefined) {
        updatedEntry.watchStatus = this.calculateWatchStatus(updates.watchPercent);
        if (updates.watchPercent > existing.watchPercent) {
          updatedEntry.lastWatchedAt = new Date().toISOString();
        }
      }

      await db.put('videoEntries', updatedEntry);
      return updatedEntry;
    }, { videoEntryId, updates });
  }

  /**
   * Hook for connection invalidation after video metadata change.
   * Called by background.js after update() to trigger re-discovery.
   *
   * @param {string} videoEntryId - Video that was updated
   */
  async onMetadataChanged(videoEntryId) {
    // No-op hook — see onInsightsChanged for rationale.
  }

  /**
   * Merge a partial AI-insights object into a stored video entry (Task 031 contract).
   * Used by the regenerate flow to persist a re-generated summary/category/tags without
   * overwriting the rest of aiInsights. Field-name mapping matches update(): suggestedCategory
   * -> suggestedCategoryId, generatedTags -> suggestedTagIds.
   * @param {string} videoEntryId
   * @param {Object} partial - aiInsights fields to merge (summary, suggestedCategory, generatedTags, confidence, processingStatus, errorMessage, ...)
   * @returns {Promise<Object>} updated entry
   */
  async updateAIInsights(videoEntryId, partial = {}) {
    return this._executeWithRetry('updateAIInsights', async () => {
      const db = await this.getDatabase();
      const existing = await db.get('videoEntries', videoEntryId);
      if (!existing) {
        throw new Error(`Video entry ${videoEntryId} not found`);
      }

      const prev = existing.aiInsights || {};

      // Resolve category/tag references to stored IDs. The regen path supplies NAMES
      // (PromptTemplates.parseCategoryResponse / parseTagsResponse), so persisting them
      // unresolved would put a name in an ID field and the UI could not resolve it.
      const mergedCategoryId = partial.suggestedCategory !== undefined
        ? await this._resolveRefToId(this.categoryRepo, partial.suggestedCategory, 'categoryId')
        : prev.suggestedCategoryId;
      const mergedTagIds = partial.generatedTags !== undefined
        ? await this._resolveRefsToIds(this.tagRepo, partial.generatedTags, 'tagId')
        : prev.suggestedTagIds;

      const merged = {
        ...prev,
        summary: partial.summary !== undefined ? partial.summary : prev.summary,
        summaryConfidence: partial.summaryConfidence !== undefined ? partial.summaryConfidence : prev.summaryConfidence,
        suggestedCategoryId: mergedCategoryId,
        suggestedTagIds: mergedTagIds,
        confidence: partial.confidence !== undefined ? partial.confidence : prev.confidence,
        processingStatus: partial.processingStatus !== undefined ? partial.processingStatus : prev.processingStatus,
        errorMessage: partial.errorMessage !== undefined ? partial.errorMessage : prev.errorMessage,
        directionalSummaries: partial.directionalSummaries !== undefined ? partial.directionalSummaries : prev.directionalSummaries,
        lastProcessed: partial.lastProcessed !== undefined ? partial.lastProcessed : new Date().toISOString(),
        ollamaModel: partial.ollamaModel !== undefined ? partial.ollamaModel : prev.ollamaModel,
        promptVersion: partial.promptVersion !== undefined ? partial.promptVersion : prev.promptVersion
      };

      const updatedEntry = {
        ...existing,
        aiInsights: merged,
        updatedAt: new Date().toISOString(),
        syncState: 'dirty'
      };

      delete updatedEntry.tagDetails;
      delete updatedEntry.aiInsights?.suggestedCategoryDetails;
      delete updatedEntry.aiInsights?.generatedTagDetails;
      // `generatedTags` is an input-layer name; the persisted field is `suggestedTagIds`.
      // Spreading a previously-written entry can carry it forward — drop it so no stale
      // name list survives beside the IDs.
      delete updatedEntry.aiInsights?.generatedTags;

      await db.put('videoEntries', updatedEntry);
      return updatedEntry;
    }, { videoEntryId });
  }

  /**
   * Hook for connection invalidation after AI insights change.
   * Called by background.js after updateAIInsights() to trigger re-discovery.
   *
   * @param {string} videoEntryId - Video that was updated
   */
  async onInsightsChanged(videoEntryId) {
    // No-op hook — see onInsightsChanged for rationale.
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
    
    // Create a clean object for saving (remove joined fields)
    const entryToSave = { ...existing };
    delete entryToSave.tagDetails;
    if (entryToSave.aiInsights) {
      delete entryToSave.aiInsights.suggestedCategoryDetails;
      delete entryToSave.aiInsights.generatedTagDetails;
    }

    entryToSave.tags = newTags;
    entryToSave.updatedAt = new Date().toISOString();
    entryToSave.syncState = 'dirty';
    
    // Sync userInputs.tags to match root tags
    if (!entryToSave.userInputs) {
      entryToSave.userInputs = {};
    }
    entryToSave.userInputs.tags = newTags;
    
    await db.put('videoEntries', entryToSave);
    return entryToSave;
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
    
    // Create a clean object for saving (remove joined fields)
    const entryToSave = { ...existing };
    delete entryToSave.tagDetails;
    if (entryToSave.aiInsights) {
      delete entryToSave.aiInsights.suggestedCategoryDetails;
      delete entryToSave.aiInsights.generatedTagDetails;
    }

    entryToSave.tags = newTags;
    entryToSave.updatedAt = new Date().toISOString();
    entryToSave.syncState = 'dirty';
    
    // Sync userInputs.tags to match root tags
    if (!entryToSave.userInputs) {
      entryToSave.userInputs = {};
    }
    entryToSave.userInputs.tags = newTags;
    
    await db.put('videoEntries', entryToSave);
    return entryToSave;
  }
  
  /**
   * Update notes for a video entry
   * @param {string} videoEntryId 
   * @param {string} notes 
   * @param {boolean} append - Whether to append to existing notes (default: true)
   */
  async updateNotes(videoEntryId, notes, append = true) {
    if (append) {
      const existing = await this.findById(videoEntryId);
      if (!existing) throw new Error(`Video entry ${videoEntryId} not found`);

      const currentNotes = existing.notes || '';
      const newNotes = currentNotes ? `${currentNotes}\n\n${notes}` : notes;

      return await this.update(videoEntryId, {
        notes: newNotes
      });
    }

    return await this.update(videoEntryId, {
      notes
    });
  }

  /**
   * Get all video entries
   */
  async getAll() {
    const db = await this.getDatabase();
    return await db.getAll('videoEntries');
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
   * Search videos with pagination using optimized indexes (v9)
   * T091: Implements cursor-based pagination and index usage
   * 
   * @param {Object} options - Search options
   * @param {string} options.query - Search query text
   * @param {string} options.sortBy - Sort field ('createdAt', 'title', 'updatedAt')
   * @param {string} options.sortOrder - Sort order ('asc', 'desc')
   * @param {number} options.limit - Max results per page
   * @param {any} options.cursor - Cursor for next page (last value from previous page)
   * @param {string[]} options.tags - Filter by tags
   * @returns {Promise<{items: Array, nextCursor: any, hasMore: boolean}>} Paginated results
   */
  async searchWithPagination(options = {}) {
    const {
      query = '',
      sortBy = 'createdAt',
      sortOrder = 'desc',
      limit = 20,
      cursor = null,
      tags = []
    } = options;

    const db = await this.getDatabase();
    const items = [];
    let nextCursor = null;
    let hasMore = false;

    // Determine which index to use
    let indexName = null;
    if (sortBy === 'title') indexName = 'byTitle';
    else if (sortBy === 'createdAt') indexName = 'byCreatedAt';
    else if (sortBy === 'updatedAt') indexName = 'byUpdatedAt';
    
    // If filtering by tags and no specific sort, use tag index for efficiency
    if (!indexName && tags.length > 0) {
      indexName = 'byTags';
    }

    // Use 'videoEntries' store
    const tx = db.transaction('videoEntries', 'readonly');
    const store = tx.objectStore('videoEntries');
    
    // Get index or store
    const source = indexName ? store.index(indexName) : store;
    
    // Determine direction
    const direction = sortOrder === 'desc' ? 'prev' : 'next';
    
    // Create range if cursor exists
    let range = null;
    if (cursor) {
      if (sortOrder === 'desc') {
        range = IDBKeyRange.upperBound(cursor, false); // < cursor
      } else {
        range = IDBKeyRange.lowerBound(cursor, false); // > cursor
      }
    }

    // Open cursor
    let request;
    if (tags.length > 0 && indexName === 'byTags') {
      // Special handling for tag index - iterate one tag at a time
      // Note: This is a simplification. For multiple tags, we'd need intersection logic.
      // Here we just use the first tag if multiple are provided.
      const tagToSearch = tags[0];
      range = IDBKeyRange.only(tagToSearch);
      request = source.openCursor(range, direction);
    } else {
      request = source.openCursor(range, direction);
    }

    return new Promise((resolve, reject) => {
      request.onsuccess = (event) => {
        const cursorObj = event.target.result;
        
        if (!cursorObj) {
          resolve({ items, nextCursor, hasMore });
          return;
        }

        const video = cursorObj.value;
        
        // Apply filters
        let matches = true;
        
        // Text search filter
        if (query && query.trim()) {
          const searchTerms = query.toLowerCase().split(' ').filter(term => term.length > 0);
          const searchableText = [
            video.title,
            video.channelTitle,
            ...(video.tags || []),
            video.notes || ''
          ].join(' ').toLowerCase();

          if (!searchTerms.every(term => searchableText.includes(term))) {
            matches = false;
          }
        }
        
        // Tag filter (if not using tag index)
        if (matches && tags.length > 0 && indexName !== 'byTags') {
          if (!tags.some(tag => video.tags && video.tags.includes(tag))) {
            matches = false;
          }
        }

        if (matches) {
          if (items.length < limit) {
            items.push(video);
            // Update next cursor based on sort field
            if (sortBy === 'title') nextCursor = video.title;
            else if (sortBy === 'createdAt') nextCursor = video.createdAt;
            else if (sortBy === 'updatedAt') nextCursor = video.updatedAt;
            else nextCursor = video.videoEntryId; // Default
          } else {
            hasMore = true;
            resolve({ items, nextCursor, hasMore });
            return; // Stop iterating
          }
        }

        cursorObj.continue();
      };

      request.onerror = (event) => {
        reject(event.target.error);
      };
    });
  }

  /**
   * Get multiple videos by ID in a single transaction (Batch Read)
   * T091: Optimization for retrieving related videos
   * 
   * @param {string[]} videoIds - Array of video IDs to retrieve
   * @returns {Promise<Array>} Array of found video entries
   */
  async getBatch(videoIds) {
    if (!videoIds || videoIds.length === 0) return [];
    
    const db = await this.getDatabase();
    const tx = db.transaction('videoEntries', 'readonly');
    const store = tx.objectStore('videoEntries');
    
    const results = [];
    
    // Execute all requests in parallel within the transaction
    const promises = videoIds.map(id => {
      return new Promise((resolve) => {
        const request = store.get(id);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null); // Ignore errors, just return null
      });
    });
    
    const videos = await Promise.all(promises);
    return videos.filter(v => v !== null && v !== undefined);
  }

  /**
   * Simple UUID v4 alternative
   */
  generateId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Validate embedding format (Float32Array or Array)
   * @private
   */
  _validateEmbedding(embedding) {
    if (!embedding) return null;
    
    if (embedding instanceof Float32Array) {
      return embedding;
    }
    
    if (Array.isArray(embedding)) {
      // Check if it's a valid number array
      if (embedding.length > 0 && typeof embedding[0] === 'number') {
        return new Float32Array(embedding);
      }
    }
    
    return null;
  }

  /**
   * Validate sections array
   * @private
   */
  _validateSections(sections) {
    if (!Array.isArray(sections)) {
      throw new Error('Sections must be an array');
    }
    // Basic validation, can be expanded
    return true;
  }

  /**
   * Validate chapters array
   * @private
   */
  _validateChapters(chapters) {
    if (!Array.isArray(chapters)) {
      throw new Error('Chapters must be an array');
    }
    return true;
  }

  /**
   * Normalize sections (ensure embeddings are valid)
   * @private
   */
  _normalizeSections(sections) {
    if (!Array.isArray(sections)) return [];
    
    return sections.map(section => ({
      ...section,
      embedding: this._validateEmbedding(section.embedding)
    }));
  }

  /**
   * Calculate watch status based on percentage
   * @param {number} percent 
   */
  calculateWatchStatus(percent) {
    if (percent <= 0) return 'unwatched';
    if (percent < 10) return 'to-watch';
    if (percent < 100) return 'watching';
    return 'watched';
  }
}

export { VideoEntryRepository };