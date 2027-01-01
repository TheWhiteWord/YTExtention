/**
 * StudyRepository.js - Study Knowledge Store
 * ==========================================
 *
 * CRUD operations for study documents. Studies are markdown-formatted
 * knowledge synthesis documents that combine insights from multiple videos,
 * track sources via YouTube IDs, and maintain version history.
 *
 * Database: YouTubeCollections
 * Store: studies (keyPath: studyId)
 *
 * Key Methods:
 * - create({ title, content, sourceVideoIds, category, tags, metadata }) → studyId
 * - update(studyId, { title, content, sourceVideoIds, category, tags, metadata }) → Study
 * - getByCategory(category) → Study[]
 * - getByTag(tag) → Study[]
 * - search(query, options) → Study[]
 * - getAll() → Study[] (sorted by lastModified DESC)
 * - get(studyId) → Study
 * - delete(studyId) → void
 * - backfillEmbeddings() → void
 */

import { BaseRepository } from './BaseRepository.js';
import { validateStudy, isValidUUID } from './validators.js';
import { EmbeddingService } from '../services/EmbeddingService.js';

/**
 * Repository for managing study documents
 *
 * @class StudyRepository
 * @extends BaseRepository
 */
export class StudyRepository extends BaseRepository {
  constructor() {
    super();
    this._backfillPromise = null;
  }

  /**
   * Setup database schema for studies store
   *
   * @private
   * @param {IDBDatabase} db - Database instance
   * @param {number} oldVersion - Previous schema version
   * @param {number} newVersion - New schema version
   * @param {IDBTransaction} [transaction] - Upgrade transaction
   */
  async _setupStores(db, oldVersion, newVersion, transaction) {
    if (!db.objectStoreNames.contains('studies')) {
      const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
      studyStore.createIndex('title', 'title', { unique: false });
      studyStore.createIndex('createdDate', 'createdDate', { unique: false });
      studyStore.createIndex('lastModified', 'lastModified', { unique: false });
      console.log('✅ Studies store created with indexes');
    }

    // ========== v9 → v10: Schema migration placeholder =========
    // No data migration needed (app not published, no existing studies).
    // This block exists for future migrations when schema changes require
    // transforming existing data. Currently just logs the version bump.
    if (oldVersion < 10) {
      console.log(`🔄 Database upgraded to v10 (from v${oldVersion}) — no data migration needed`);
    }
  }

  /**
   * Create new study document
   *
   * @param {Object} params - Study creation parameters
   * @param {string} params.title - Study title (1-200 chars)
   * @param {string} params.content - Markdown content (1-100KB)
   * @param {string[]} params.sourceVideoIds - Referenced YouTube IDs (min 1)
   * @param {string} [params.category] - Domain classification (≤50 chars, optional)
   * @param {string[]} params.tags - Category tags (max 10, each ≤30 chars)
   * @param {Object} [params.metadata] - Pipeline context (optional)
   * @returns {Promise<string>} Created study UUID
   * @throws {Error} If validation fails or database operation fails
   *
   * @example
   * const studyId = await repo.create({
   *   title: 'Power Dynamics Synthesis',
   *   content: '# Analysis\n\nPower flows...',
   *   sourceVideoIds: ['abc123', 'def456'],
   *   category: 'philosophy',
   *   tags: ['philosophy', 'power'],
   *   metadata: { pipelineType: 'analysis', depth: 'deep' }
   * });
   */
  async create({ title, content, sourceVideoIds, category, tags, metadata }) {
    console.log('[StudyRepository.create] called — title:', title, 'sourceCount:', sourceVideoIds?.length, 'type:', metadata?.type || 'manual');
    this._log('create', 'Creating new study', { title, sourceCount: sourceVideoIds?.length });

    return this._executeWithRetry('create', async () => {
      this._validateCreateParams({ title, content, sourceVideoIds, category, tags, metadata });

      const studyId = crypto.randomUUID();
      const now = Date.now();

      const study = {
        studyId,
        title,
        content,
        sourceVideoIds: [...new Set(sourceVideoIds)],
        category: category || null,
        tags: tags || [],
        createdDate: now,
        lastModified: now,
        version: 1,
        changeHistory: [
          {
            timestamp: now,
            operation: 'create',
            contentLength: content.length,
            videosAdded: sourceVideoIds
          }
        ],
        embedding: null,
        embeddingModel: null,
        embeddingDim: null,
        metadata: metadata || null
      };

      // Generate embedding for content
      try {
        const embedding = await EmbeddingService.generateEmbedding(content);
        if (embedding) {
          study.embedding = EmbeddingService.normalize(embedding);
          study.embeddingModel = EmbeddingService.resolvedModel;
          study.embeddingDim = EmbeddingService.resolvedDim;
        }
      } catch (err) {
        console.warn(`[StudyRepository] Embedding generation failed (${err.message}) — saving with null embedding`);
      }

      const validation = validateStudy(study);
      if (!validation.valid) {
        throw new Error(`Study validation failed: ${validation.errors.join(', ')}`);
      }

      const db = await this.getDatabase();
      await db.add('studies', study);

      this._log('create', `Study created successfully: ${studyId}`);
      return studyId;
    }, { title, content, sourceVideoIds, category, tags, metadata });
  }

  /**
   * Get all studies sorted by last modified (newest first)
   *
   * @returns {Promise<Object[]>} Array of study objects
   */
  async getAll() {
    this._log('getAll', 'Retrieving all studies');

    try {
      const db = await this.getDatabase();
      const allStudies = await db.getAll('studies');
      allStudies.sort((a, b) => b.lastModified - a.lastModified);
      this._log('getAll', `Retrieved ${allStudies.length} studies`);
      return allStudies;
    } catch (error) {
      this._handleError('getAll', error);
    }
  }

  /**
   * Get single study by ID
   *
   * @param {string} studyId - Study UUID
   * @returns {Promise<Object|null>} Study object or null if not found
   */
  async get(studyId) {
    this._log('get', 'Retrieving study', { studyId });

    try {
      if (!studyId || !isValidUUID(studyId)) {
        throw new Error('Invalid studyId (must be UUID v4)');
      }
      const db = await this.getDatabase();
      const study = await db.get('studies', studyId);
      return study || null;
    } catch (error) {
      this._handleError('get', error, { studyId });
    }
  }

  /**
   * Update study — generic replace-append for any field
   *
   * Only overwrites fields that are explicitly provided in `updates`.
   * Preserves all other fields. If `content` changes, the embedding is
   * regenerated and the version bumps; metadata-only updates refresh
   * `lastModified` without touching version or change history.
   *
   * @param {string} studyId - Study UUID
   * @param {Object} updates - Fields to update
   * @param {string} [updates.title] - New title
   * @param {string} [updates.content] - New content (replaces existing)
   * @param {string[]} [updates.sourceVideoIds] - New source video IDs (replaces existing)
   * @param {string} [updates.category] - New category
   * @param {string[]} [updates.tags] - New tags
   * @param {Object} [updates.metadata] - New metadata
   * @returns {Promise<Object>} Updated study object
   * @throws {Error} If study not found or validation fails
   *
   * @example
   * // Update tags only
   * await repo.update(studyId, { tags: ['new-tag'] });
   *
   * // Replace content (regenerates embedding)
   * await repo.update(studyId, { content: '# Updated\n\nNew content...' });
   *
   * // Update multiple fields
   * await repo.update(studyId, { category: 'science', tags: ['physics'] });
   */
  async update(studyId, updates) {
    this._log('update', 'Updating study', { studyId, fields: Object.keys(updates || {}) });

    return this._executeWithRetry('update', async () => {
      if (!studyId || !isValidUUID(studyId)) {
        throw new Error('Invalid studyId (must be UUID v4)');
      }
      if (!updates || typeof updates !== 'object') {
        throw new Error('updates must be a non-null object');
      }

      const db = await this.getDatabase();
      const study = await db.get('studies', studyId);
      if (!study) {
        throw new Error(`Study not found: ${studyId}`);
      }

      const now = Date.now();
      let contentChanged = false;

      // Apply each field only if explicitly provided (not undefined)
      if (updates.title !== undefined) {
        study.title = updates.title;
      }
      if (updates.content !== undefined) {
        study.content = updates.content;
        contentChanged = true;
      }
      if (updates.sourceVideoIds !== undefined) {
        study.sourceVideoIds = [...new Set(updates.sourceVideoIds)];
      }
      if (updates.category !== undefined) {
        study.category = updates.category;
      }
      if (updates.tags !== undefined) {
        study.tags = updates.tags;
      }
      if (updates.metadata !== undefined) {
        study.metadata = updates.metadata;
      }

      // Regenerate embedding if content changed
      if (contentChanged) {
        try {
          const embedding = await EmbeddingService.generateEmbedding(updates.content);
          if (embedding) {
            study.embedding = EmbeddingService.normalize(embedding);
            study.embeddingModel = EmbeddingService.resolvedModel;
            study.embeddingDim = EmbeddingService.resolvedDim;
          } else {
            study.embedding = null;
            study.embeddingModel = null;
            study.embeddingDim = null;
          }
        } catch (err) {
          console.warn(`[StudyRepository] Embedding regeneration failed (${err.message}) — setting null embedding`);
          study.embedding = null;
          study.embeddingModel = null;
          study.embeddingDim = null;
        }
      }

      study.lastModified = now;
      // Locked versioning rule: only content changes bump the version and append
      // history. Metadata-only updates (title/category/tags/sources/metadata)
      // still apply above and touch lastModified, but leave version and
      // changeHistory untouched so version === changeHistory.length holds.
      if (contentChanged) {
        study.version++;
        study.changeHistory.push({
          timestamp: now,
          operation: 'update',
          contentLength: study.content.length,
          videosAdded: updates.sourceVideoIds || []
        });
      }

      const validation = validateStudy(study);
      if (!validation.valid) {
        throw new Error(`Updated study validation failed: ${validation.errors.join(', ')}`);
      }

      await db.put('studies', study);

      this._log('update', `Study updated to version ${study.version}`);
      return study;
    }, { studyId, updates });
  }

  /**
   * Get studies by category
   *
   * @param {string} category - Category to filter by
   * @returns {Promise<Object[]>} Studies in category, sorted by lastModified DESC
   */
  async getByCategory(category) {
    this._log('getByCategory', 'Filtering by category', { category });

    try {
      const all = await this.getAll();
      const filtered = all.filter(s =>
        s.category && s.category.toLowerCase() === category.toLowerCase()
      );
      this._log('getByCategory', `Found ${filtered.length} studies in category "${category}"`);
      return filtered;
    } catch (error) {
      this._handleError('getByCategory', error, { category });
    }
  }

  /**
   * Get studies by tag
   *
   * @param {string} tag - Tag to filter by (case-insensitive)
   * @returns {Promise<Object[]>} Studies with matching tag, sorted by lastModified DESC
   */
  async getByTag(tag) {
    this._log('getByTag', 'Filtering by tag', { tag });

    try {
      const all = await this.getAll();
      const filtered = all.filter(s =>
        Array.isArray(s.tags) && s.tags.some(t => t.toLowerCase() === tag.toLowerCase())
      );
      this._log('getByTag', `Found ${filtered.length} studies with tag "${tag}"`);
      return filtered;
    } catch (error) {
      this._handleError('getByTag', error, { tag });
    }
  }

  /**
   * Find a cached analysis result by cache key.
   * @param {string} cacheKey - Cache key
   * @returns {Promise<Object|null>} Cached study or null
   */
  async findByCacheKey(cacheKey) {
    this._log('findByCacheKey', 'Finding by cache key', { cacheKey });

    try {
      const allStudies = await this.getAll();
      const found = allStudies.find(s => s.metadata?.cacheKey === cacheKey) || null;
      this._log('findByCacheKey', found ? 'Found cache entry' : 'No cache entry found');
      return found;
    } catch (error) {
      this._handleError('findByCacheKey', error, { cacheKey });
    }
  }

  /**
   * Delete all expired cache entries.
   * @param {number} [ttlDays=30] - TTL in days
   * @returns {Promise<number>} Number of deleted entries
   */
  async deleteExpiredCacheEntries(ttlDays = 30) {
    this._log('deleteExpiredCacheEntries', 'Cleaning up expired cache entries', { ttlDays });

    try {
      const allStudies = await this.getAll();
      const TTL_MS = ttlDays * 24 * 60 * 60 * 1000;
      const now = Date.now();

      const expired = allStudies.filter(s =>
        s.metadata?.type === 'analysis-cache' &&
        (now - s.createdDate) > TTL_MS
      );

      const db = await this.getDatabase();
      for (const entry of expired) {
        await db.delete('studies', entry.studyId);
      }

      this._log('deleteExpiredCacheEntries', `Deleted ${expired.length} expired cache entries`);
      return expired.length;
    } catch (error) {
      this._handleError('deleteExpiredCacheEntries', error);
    }
  }

  /**
   * Search studies
   *
   * @param {string} query - Search query
   * @param {Object} [options]
   * @param {boolean} [options.semantic=false] — Use embedding-based scoring (falls back to text)
   * @param {string} [options.category] — Filter by category
   * @param {string} [options.tag] — Filter by tag
   * @returns {Promise<Object[]>} Studies with { study, score }, sorted by score DESC
   */
  async search(query, { semantic = false, category = null, tag = null } = {}) {
    this._log('search', 'Searching studies', { query, semantic, category, tag });

    try {
      if (!query || typeof query !== 'string') {
        throw new Error('query is required and must be string');
      }

      // 1. Get candidate studies (optionally filtered by category/tag)
      const candidates = await this._getFilteredStudies({ category, tag });

      // 2. Text search (always available)
      const textResults = this._textSearch(candidates, query);

      // 3. If semantic: generate query embedding, score by similarity
      if (semantic) {
        // Lazy backfill: if any studies have null embedding, kick off a backfill
        // in the background (non-blocking, de-duplicated via _backfillPromise)
        this._triggerBackfillIfneeded(candidates);

        try {
          const queryEmbedding = await EmbeddingService.generateEmbedding(query);
          if (queryEmbedding) {
            const normalizedQuery = EmbeddingService.normalize(queryEmbedding);
            const semanticResults = this._semanticSearch(candidates, normalizedQuery);
            // Merge: prefer semantic score when available, fall back to text
            return this._mergeResults(textResults, semanticResults);
          }
        } catch (err) {
          console.warn(`[StudyRepository] Embedding generation failed (${err.message}) — falling back to text search`);
        }
        // If embedding generation fails, fall back to text-only
        console.warn('[StudyRepository] Embedding generation failed, falling back to text search');
      }

      return textResults;
    } catch (error) {
      this._handleError('search', error, { query, semantic, category, tag });
    }
  }

  /**
   * Backfill embeddings for all studies that currently have `embedding: null`.
   * Non-blocking — safe to call repeatedly; concurrent calls share one promise.
   *
   * @returns {Promise<void>}
   */
  async backfillEmbeddings() {
    if (this._backfillPromise) return this._backfillPromise;

    this._backfillPromise = (async () => {
      const allStudies = await this.getAll();
      const needEmbedding = allStudies.filter(s => !s.embedding);

      console.log(`[StudyRepository] Backfilling embeddings for ${needEmbedding.length} studies...`);

      let successCount = 0;
      let failCount = 0;

      for (const study of needEmbedding) {
        try {
          const embedding = await EmbeddingService.generateEmbedding(study.content);
          if (embedding) {
            study.embedding = EmbeddingService.normalize(embedding);
            study.embeddingModel = EmbeddingService.resolvedModel;
            study.embeddingDim = EmbeddingService.resolvedDim;

            const db = await this.getDatabase();
            await db.put('studies', study);
            successCount++;
            console.log(`  ✅ Backfilled: ${study.title}`);
          }
        } catch (e) {
          failCount++;
          console.warn(`  ❌ Failed to backfill ${study.studyId}: ${e.message}`);
        }
      }

      console.log(`[StudyRepository] Backfill complete: ${successCount} succeeded, ${failCount} failed`);
    })();

    try {
      await this._backfillPromise;
    } finally {
      this._backfillPromise = null;
    }
  }

  /**
   * Get filtered studies by category, tag, or all
   *
   * @private
   * @param {Object} options
   * @param {string} [options.category]
   * @param {string} [options.tag]
   * @returns {Promise<Object[]>} Filtered studies
   */
  async _getFilteredStudies({ category, tag }) {
    if (category) {
      return this.getByCategory(category);
    } else if (tag) {
      return this.getByTag(tag);
    }
    return this.getAll();
  }

  /**
   * Kick off a background backfill if any study has null embedding.
   * Non-blocking — errors are swallowed. Concurrent calls are de-duplicated.
   *
   * @private
   * @param {Object[]} studies - Studies to check
   */
  _triggerBackfillIfneeded(studies) {
    if (studies.some(s => !s.embedding)) {
      // Fire and forget — don't block the search
      this.backfillEmbeddings().catch(err => {
        console.warn(`[StudyRepository] Background backfill failed: ${err.message}`);
      });
    }
  }

  /**
   * Text search over title, content, and tags
   *
   * @private
   * @param {Object[]} studies - Studies to search
   * @param {string} query - Search query
   * @returns {Object[]} { study, score } sorted by score DESC
   */
  _textSearch(studies, query) {
    const lowerQuery = query.toLowerCase();
    const results = [];

    for (const study of studies) {
      let score = 0;
      const titleMatch = study.title.toLowerCase().includes(lowerQuery);
      const contentMatch = study.content.toLowerCase().includes(lowerQuery);
      const tagMatch = study.tags.some(t => t.toLowerCase().includes(lowerQuery));

      if (titleMatch) score += 1.0;
      if (contentMatch) score += 0.5;
      if (tagMatch) score += 0.3;

      if (score > 0) {
        results.push({ study, score });
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }

  /**
   * Semantic search using embedding similarity
   *
   * @private
   * @param {Object[]} studies - Studies to search
   * @param {Float32Array} queryEmbedding - Normalized query embedding
   * @returns {Object[]} { study, score } sorted by score DESC
   */
  _semanticSearch(studies, queryEmbedding) {
    return studies
      .filter(s => s.embedding !== null)
      .map(s => {
        const studyEmbedding = Array.isArray(s.embedding)
          ? new Float32Array(s.embedding)
          : s.embedding;
        const score = this._dotProduct(queryEmbedding, studyEmbedding);
        return { study: s, score };
      })
      .sort((a, b) => b.score - a.score);
  }

  /**
   * Dot product between two vectors (assumed normalized)
   *
   * @private
   * @param {Float32Array} a
   * @param {Float32Array} b
   * @returns {number} Dot product (cosine similarity for normalized vectors)
   */
  _dotProduct(a, b) {
    if (a.length !== b.length) return 0;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }

  /**
   * Merge text and semantic results with weighted scoring
   *
   * @private
   * @param {Object[]} textResults - { study, score } from text search
   * @param {Object[]} semanticResults - { study, score } from semantic search
   * @returns {Object[]} Merged { study, score } sorted by combined score DESC
   */
  _mergeResults(textResults, semanticResults) {
    const scoreMap = new Map();

    // Text results get a base score
    for (const { study, score } of textResults) {
      scoreMap.set(study.studyId, { study, score: score * 0.3 });
    }

    // Semantic results get higher weight
    for (const { study, score } of semanticResults) {
      const existing = scoreMap.get(study.studyId);
      if (existing) {
        existing.score += score * 0.7;
      } else {
        scoreMap.set(study.studyId, { study, score: score * 0.7 });
      }
    }

    // Sort by combined score descending
    return Array.from(scoreMap.values())
      .sort((a, b) => b.score - a.score)
      .map(({ study, score }) => ({ study, score }));
  }

  /**
   * Delete study by ID
   *
   * @param {string} studyId - Study UUID
   * @returns {Promise<void>}
   * @throws {Error} If study not found
   */
  async delete(studyId) {
    this._log('delete', 'Deleting study', { studyId });

    return this._executeWithRetry('delete', async () => {
      if (!studyId || !isValidUUID(studyId)) {
        throw new Error('Invalid studyId (must be UUID v4)');
      }
      const db = await this.getDatabase();
      const existing = await db.get('studies', studyId);
      if (!existing) {
        throw new Error(`Study not found: ${studyId}`);
      }
      await db.delete('studies', studyId);
      this._log('delete', 'Study deleted successfully');
    }, { studyId });
  }

  /**
   * Export study as markdown file (triggers browser download)
   *
   * @param {string} studyId - Study UUID
   * @returns {Promise<void>}
   */
  async export(studyId) {
    this._log('export', 'Exporting study as markdown', { studyId });

    try {
      const study = await this.get(studyId);
      if (!study) throw new Error(`Study not found: ${studyId}`);

      const markdown = await this._formatForExport(study);
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const filename = this._slugify(study.title) + '.md';

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();

      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 100);

      this._log('export', `Study exported as ${filename}`);
    } catch (error) {
      this._handleError('export', error, { studyId });
    }
  }

  /**
   * Format study for markdown export
   *
   * @private
   * @param {Object} study - Study object
   * @returns {string} Formatted markdown string
   */
  _formatForExport(study) {
    const createdDate = new Date(study.createdDate).toLocaleDateString();
    const modifiedDate = new Date(study.lastModified).toLocaleDateString();

    // Source video links (YouTube IDs, not entry UUIDs — per audit D7)
    const sourceLinks = study.sourceVideoIds.map(id =>
      `- https://youtube.com/watch?v=${id}`
    ).join('\n');

    const header = `# ${study.title}

*Created*: ${createdDate}
*Last Modified*: ${modifiedDate}
*Version*: ${study.version}
*Category*: ${study.category || 'Uncategorized'}

## Sources

${sourceLinks}

${study.tags.length > 0 ? `## Tags\n\n${study.tags.map(tag => `\`${tag}\``).join(', ')}\n` : ''}
---

`;

    return header + study.content;
  }

  /**
   * Convert title to filename-safe slug
   *
   * @private
   * @param {string} title - Study title
   * @returns {string} Slugified filename
   */
  _slugify(title) {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 50) || 'study';
  }

  /**
   * Validate create() parameters
   *
   * @private
   * @param {Object} params - Creation parameters
   * @throws {Error} If validation fails
   */
  _validateCreateParams({ title, content, sourceVideoIds, category, tags, metadata }) {
    const errors = [];

    if (!title || typeof title !== 'string') {
      errors.push('title is required and must be string');
    } else if (title.length === 0 || title.length > 200) {
      errors.push('title must be 1-200 characters');
    }

    if (typeof content !== 'string') {
      errors.push('content must be string');
    } else if (content.length > 100000) {
      errors.push('content cannot exceed 100KB');
    }

    if (!Array.isArray(sourceVideoIds)) {
      errors.push('sourceVideoIds must be array');
    } else if (sourceVideoIds.length === 0) {
      errors.push('sourceVideoIds must have at least 1 entry');
    }

    // category is optional — only validate if provided
    if (category !== undefined && category !== null) {
      if (typeof category !== 'string' || category.length > 50) {
        errors.push('category must be string ≤50 chars');
      }
    }

    if (tags !== undefined && tags !== null) {
      if (!Array.isArray(tags)) {
        errors.push('tags must be array');
      } else if (tags.length > 10) {
        errors.push('Too many tags (max 10)');
      } else {
        tags.forEach((tag, i) => {
          if (typeof tag !== 'string' || tag.length > 30) {
            errors.push(`tags[${i}] must be string ≤30 chars`);
          }
        });
      }
    }

    // metadata is optional — only validate if provided
    if (metadata !== undefined && metadata !== null) {
      if (typeof metadata !== 'object' || Array.isArray(metadata)) {
        errors.push('metadata must be object or null');
      }
    }

    if (errors.length > 0) {
      throw new Error(`Validation failed: ${errors.join(', ')}`);
    }
  }
}
