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
 * - update(studyId, { content, sourceVideoIds, category, tags, metadata }) → Study
 * - getByCategory(category) → Study[]
 * - getByTag(tag) → Study[]
 * - search(query, options) → Study[]
 * - getAll() → Study[] (sorted by lastModified DESC)
 * - get(studyId) → Study
 * - delete(studyId) → void
 */

import { BaseRepository } from './BaseRepository.js';
import { validateStudy, isValidUUID } from './validators.js';

/**
 * Repository for managing study documents
 *
 * @class StudyRepository
 * @extends BaseRepository
 */
export class StudyRepository extends BaseRepository {
  constructor() {
    super('YouTubeCollections', 9);
  }

  /**
   * Setup database schema for studies store
   *
   * @private
   * @param {IDBDatabase} db - Database instance
   * @param {number} oldVersion - Previous schema version
   * @param {number} newVersion - New schema version
   */
  _setupStores(db, oldVersion, newVersion) {
    if (!db.objectStoreNames.contains('studies')) {
      const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
      studyStore.createIndex('title', 'title', { unique: false });
      studyStore.createIndex('createdDate', 'createdDate', { unique: false });
      studyStore.createIndex('lastModified', 'lastModified', { unique: false });
      console.log('✅ Studies store created with indexes');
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
   * invalidated (set to null) — Task 3 will regenerate it.
   *
   * @param {string} studyId - Study UUID
   * @param {Object} updates - Fields to update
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
   * // Replace content (invalidates embedding)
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

      // Invalidate embedding if content changed — Task 3 regenerates
      if (contentChanged) {
        study.embedding = null;
        study.embeddingModel = null;
        study.embeddingDim = null;
      }

      study.lastModified = now;
      study.version++;
      study.changeHistory.push({
        timestamp: now,
        operation: 'update',
        contentLength: study.content.length,
        videosAdded: updates.sourceVideoIds || []
      });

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
   * Search studies
   *
   * @param {string} query - Search query
   * @param {Object} [options]
   * @param {boolean} [options.semantic=false] — Use embedding-based scoring (falls back to text for now)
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

      // 1. Get candidates (optionally filtered by category/tag)
      let candidates = await this.getAll();
      if (category) {
        candidates = candidates.filter(s =>
          s.category && s.category.toLowerCase() === category.toLowerCase()
        );
      }
      if (tag) {
        candidates = candidates.filter(s =>
          Array.isArray(s.tags) && s.tags.some(t => t.toLowerCase() === tag.toLowerCase())
        );
      }

      // 2. Semantic search not yet wired — fall back to text
      if (semantic) {
        console.warn('[StudyRepository] semantic search not yet implemented — falling back to text');
      }

      // 3. Text match on title + content (case-insensitive substring)
      const lowerQuery = query.toLowerCase();
      const results = candidates
        .map(study => {
          const titleMatch = study.title.toLowerCase().includes(lowerQuery);
          const contentMatch = study.content.toLowerCase().includes(lowerQuery);
          if (!titleMatch && !contentMatch) return null;
          // Score: title match weighted higher
          const score = (titleMatch ? 2 : 0) + (contentMatch ? 1 : 0);
          return { study, score };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score);

      this._log('search', `Found ${results.length} results for "${query}"`);
      return results;
    } catch (error) {
      this._handleError('search', error, { query, semantic, category, tag });
    }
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
