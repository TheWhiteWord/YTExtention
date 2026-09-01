/**
 * StudyRepository.js - Phase 8 Agentic Knowledge Synthesis
 * =========================================================
 * 
 * CRUD operations for study documents created by the tool-calling agent.
 * Studies are markdown-formatted knowledge synthesis documents that:
 * - Combine insights from multiple videos
 * - Track source videos with traceability
 * - Support iterative content building (append mode)
 * - Maintain version history for transparency
 * 
 * Database: YouTubeCollections v8
 * Store: studies (keyPath: studyId)
 * 
 * Key Methods:
 * - create({ title, content, sourceVideoIds, tags }) → studyId
 * - append(studyId, additionalContent, newVideoIds) → updatedStudy
 * - export(studyId) → void (triggers markdown download)
 * - getAll() → Study[] (sorted by lastModified DESC)
 * - get(studyId) → Study
 * - delete(studyId) → void
 * 
 * Version: 1.0.0 - Phase 8 Implementation (T026-T027)
 * Target: Chrome Extension MV3, Vanilla JavaScript, IndexedDB v8
 */

import { BaseRepository } from './BaseRepository.js';
import { validateStudy, isValidUUID } from './validators.js';

/**
 * Repository for managing study documents
 * 
 * @class StudyRepository
 * @extends BaseRepository
 * @description
 * Handles all database operations for study documents in the agentic
 * knowledge synthesis system. Studies are created by the tool-calling
 * agent or by users, and represent synthesized knowledge from multiple
 * video sources.
 * 
 * Features:
 * - UUID-based primary keys for studies
 * - Version tracking with change history
 * - Markdown content with source traceability
 * - Tag-based organization
 * - Export to .md files
 * 
 * @example
 * const repo = new StudyRepository();
 * const studyId = await repo.create({
 *   title: 'Power Dynamics Synthesis',
 *   content: '# Analysis\n\nPower flows through...',
 *   sourceVideoIds: ['abc123', 'def456'],
 *   tags: ['philosophy', 'power']
 * });
 */
export class StudyRepository extends BaseRepository {
  constructor() {
    super('YouTubeCollections', 9); // Phase 8: Added optimization indexes (v9)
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
    // Create studies store if it doesn't exist
    if (!db.objectStoreNames.contains('studies')) {
      const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
      
      // Indexes for efficient queries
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
   * @param {string} params.content - Markdown content (0-100KB)
   * @param {string[]} params.sourceVideoIds - Referenced video IDs (min 1)
   * @param {string[]} params.tags - Category tags (max 10, each ≤30 chars)
   * @returns {Promise<string>} Created study UUID
   * @throws {Error} If validation fails or database operation fails
   * 
   * @example
   * const studyId = await repo.create({
   *   title: 'Power Dynamics Synthesis',
   *   content: '# Analysis\n\nPower flows...',
   *   sourceVideoIds: ['abc123', 'def456'],
   *   tags: ['philosophy', 'power']
   * });
   * console.log('Created study:', studyId);
   */
  async create({ title, content, sourceVideoIds, tags }) {
    this._log('create', 'Creating new study', { title, sourceCount: sourceVideoIds.length });

    return this._executeWithRetry('create', async () => {
      // Validate input parameters
      this._validateCreateParams({ title, content, sourceVideoIds, tags });

      // Generate UUID for study
      const studyId = crypto.randomUUID();
      const now = Date.now();

      // Construct study object
      const study = {
        studyId,
        title,
        content,
        sourceVideoIds: [...new Set(sourceVideoIds)], // Deduplicate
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
        embeddingDim: null
      };

      // Validate full study object
      const validation = validateStudy(study);
      if (!validation.valid) {
        throw new Error(`Study validation failed: ${validation.errors.join(', ')}`);
      }

      // Save to database
      console.log('[StudyRepository] Saving study to database...', study);
      const db = await this.getDatabase();
      console.log('[StudyRepository] Database connection obtained');
      await db.add('studies', study);
      console.log('[StudyRepository] Study added to database');

      this._log('create', `Study created successfully: ${studyId}`);
      return studyId;
    }, { title, content, sourceVideoIds, tags });
  }

  /**
   * Append content to existing study
   * 
   * @param {string} studyId - UUID of study to update
   * @param {string} additionalContent - Markdown content to append
   * @param {string[]} newVideoIds - New video IDs referenced (optional)
   * @returns {Promise<Object>} Updated study object
   * @throws {Error} If study not found or validation fails
   * 
   * @example
   * const updated = await repo.append(
   *   studyId,
   *   '## New Section\n\nAdditional insights...',
   *   ['ghi789']
   * );
   * console.log('Study now at version:', updated.version);
   */
  async append(studyId, additionalContent, newVideoIds = []) {
    this._log('append', 'Appending content to study', { studyId, newVideos: newVideoIds.length });

    return this._executeWithRetry('append', async () => {
      // Validate parameters
      if (!studyId || !isValidUUID(studyId)) {
        throw new Error('Invalid studyId (must be UUID v4)');
      }
      if (!additionalContent || typeof additionalContent !== 'string') {
        throw new Error('additionalContent is required and must be string');
      }
      if (additionalContent.trim().length === 0) {
        throw new Error('additionalContent cannot be empty');
      }

      // Get existing study
      const db = await this.getDatabase();
      const study = await db.get('studies', studyId);
      if (!study) {
        throw new Error(`Study not found: ${studyId}`);
      }

      // Update study
      const now = Date.now();
      study.content += '\n\n' + additionalContent;
      study.sourceVideoIds = [...new Set([...study.sourceVideoIds, ...newVideoIds])];
      study.lastModified = now;
      study.version++;
      study.changeHistory.push({
        timestamp: now,
        operation: 'append',
        contentLength: additionalContent.length,
        videosAdded: newVideoIds
      });

      // Validate updated study
      const validation = validateStudy(study);
      if (!validation.valid) {
        throw new Error(`Updated study validation failed: ${validation.errors.join(', ')}`);
      }

      // Save updates
      await db.put('studies', study);

      this._log('append', `Study updated to version ${study.version}`);
      return study;
    }, { studyId, additionalContent, newVideoIds });
  }

  /**
   * Get all studies sorted by last modified (newest first)
   * 
   * @returns {Promise<Object[]>} Array of study objects
   * 
   * @example
   * const studies = await repo.getAll();
   * studies.forEach(s => console.log(s.title, s.version));
   */
  async getAll() {
    this._log('getAll', 'Retrieving all studies');

    try {
      const db = await this.getDatabase();
      const allStudies = await db.getAll('studies');
      
      // Sort by lastModified descending (newest first)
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
   * 
   * @example
   * const study = await repo.get(studyId);
   * if (study) {
   *   console.log(study.title, study.content);
   * }
   */
  async get(studyId) {
    this._log('get', 'Retrieving study', { studyId });

    try {
      if (!studyId || !isValidUUID(studyId)) {
        throw new Error('Invalid studyId (must be UUID v4)');
      }

      const db = await this.getDatabase();
      const study = await db.get('studies', studyId);

      if (study) {
        this._log('get', 'Study found');
      } else {
        this._log('get', 'Study not found');
      }

      return study || null;

    } catch (error) {
      this._handleError('get', error, { studyId });
    }
  }

  /**
   * Delete study by ID
   * 
   * @param {string} studyId - Study UUID
   * @returns {Promise<void>}
   * @throws {Error} If study not found
   * 
   * @example
   * await repo.delete(studyId);
   * console.log('Study deleted');
   */
  async delete(studyId) {
    this._log('delete', 'Deleting study', { studyId });

    return this._executeWithRetry('delete', async () => {
      if (!studyId || !isValidUUID(studyId)) {
        throw new Error('Invalid studyId (must be UUID v4)');
      }

      const db = await this.getDatabase();
      
      // Check if study exists
      const existing = await db.get('studies', studyId);
      if (!existing) {
        throw new Error(`Study not found: ${studyId}`);
      }

      await db.delete('studies', studyId);

      this._log('delete', 'Study deleted successfully');
    }, { studyId });
  }

  /**
   * Update study metadata (e.g., tags)
   * 
   * @param {string} studyId - Study UUID
   * @param {Object} updates - Fields to update (currently only tags supported)
   * @returns {Promise<void>}
   */
  async update(studyId, updates) {
    this._log('update', 'Updating study', { studyId, updates });

    return this._executeWithRetry('update', async () => {
      if (!studyId || !isValidUUID(studyId)) {
        throw new Error('Invalid studyId (must be UUID v4)');
      }

      const db = await this.getDatabase();
      const study = await db.get('studies', studyId);
      
      if (!study) {
        throw new Error(`Study not found: ${studyId}`);
      }

      // Apply updates
      if (updates.tags) {
        if (!Array.isArray(updates.tags)) {
          throw new Error('tags must be array');
        }
        study.tags = updates.tags;
      }
      
      // Update modification time
      study.lastModified = Date.now();
      study.version++;
      
      // Save
      await db.put('studies', study);
      
      this._log('update', `Study updated successfully: ${studyId}`);
    }, { studyId, updates });
  }

  /**
   * Export study as markdown file (triggers browser download)
   * 
   * @param {string} studyId - Study UUID
   * @returns {Promise<void>}
   * @throws {Error} If study not found or browser download fails
   * 
   * @example
   * await repo.export(studyId);
   * // Browser download initiated for "Study-Title.md"
   */
  async export(studyId) {
    this._log('export', 'Exporting study as markdown', { studyId });

    try {
      // Get study
      const study = await this.get(studyId);
      if (!study) {
        throw new Error(`Study not found: ${studyId}`);
      }

      // Format markdown with metadata header
      const markdown = await this._formatForExport(study);

      // Create blob and trigger download
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      
      // Slugify title for filename
      const filename = this._slugify(study.title) + '.md';
      
      // Create download link and trigger
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      
      // Cleanup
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
  async _formatForExport(study) {
    const createdDate = new Date(study.createdDate).toLocaleDateString();
    const modifiedDate = new Date(study.lastModified).toLocaleDateString();

    // Get video titles and YouTube IDs for sources
    const videoEntryRepo = new (await import('./VideoEntryRepository.js')).VideoEntryRepository();
    const sourceLinks = await Promise.all(
      study.sourceVideoIds.map(async (uuid) => {
        try {
          const video = await videoEntryRepo.findById(uuid);
          if (video && video.youtubeId) {
            return `- [${video.title}](https://youtube.com/watch?v=${video.youtubeId})`;
          }
          return `- Video (ID not found)`;
        } catch (err) {
          console.warn(`Failed to fetch video ${uuid}:`, err);
          return `- Video (ID not found)`;
        }
      })
    );

    const header = `# ${study.title}

*Created*: ${createdDate}  
*Last Modified*: ${modifiedDate}  
*Version*: ${study.version}

## Sources

${sourceLinks.join('\n')}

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
  _validateCreateParams({ title, content, sourceVideoIds, tags }) {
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
      errors.push('Study must reference at least one video');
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

    if (errors.length > 0) {
      throw new Error(`Validation failed: ${errors.join(', ')}`);
    }
  }
}
