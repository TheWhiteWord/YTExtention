// TagRepository.js - CRUD operations for tags with deduplication
// Manages tag entities in IndexedDB with case-insensitive uniqueness

import { BaseRepository } from './BaseRepository.js';
import { Tag } from './Tag.js';
import { EmbeddingService } from '../services/EmbeddingService.js';

// Cosine similarity threshold for tag/category dedup. High — only force-reuse
// for near-duplicates. Below this, a new entry is created.
// Tag threshold raised 0.85 -> 0.93 (user decision 2027-01-01): with 768-dim
// embedding models, short tag phrases over-merged at 0.85 (live save logs showed
// 'fireworks-ban' force-reused as 'fireworks-safety' at cosine 0.866). The category
// threshold stays 0.85 (see CategoryRepository.js).
const TAG_DEDUP_THRESHOLD = 0.93;
const CATEGORY_DEDUP_THRESHOLD = 0.85;

/**
 * Repository for managing tag entities in IndexedDB
 * 
 * @class TagRepository
 * @extends BaseRepository
 * @description
 * Handles all database operations for tags with automatic deduplication.
 * Tags are shared across all videos and identified by case-insensitive names.
 * 
 * Key features:
 * - Case-insensitive name deduplication
 * - Usage count tracking (auto-incremented/decremented)
 * - Related tags and synonym management
 * - Only allows deletion when usageCount === 0
 * - Automatic normalizedName index for fast lookups
 * 
 * @example
 * const repo = new TagRepository();
 * const tag = await repo.create('JavaScript');
 * await repo.incrementUsage(tag.tagId);
 * const related = await repo.getRelatedTags('JavaScript');
 */
export class TagRepository extends BaseRepository {
  constructor() {
    super(); // Phase 8: Added optimization indexes (v9) → v10 (studies migration)
  }

  /**
   * Setup tags object store with indexes
   * 
   * @private
   * @param {IDBDatabase} db - Database instance
   * @param {number} oldVersion - Previous schema version
   * @param {number} newVersion - New schema version
   */
  _setupStores(db, oldVersion, newVersion) {
    // Create tags store
    if (!db.objectStoreNames.contains('tags')) {
      const store = db.createObjectStore('tags', { keyPath: 'tagId' });
      
      // Unique index for deduplication (case-insensitive via normalizedName)
      store.createIndex('byNormalizedName', 'normalizedName', { unique: true });
      
      // Index for sorting by popularity
      store.createIndex('byUsageCount', 'usageCount');
      
      // Index for sorting by recent usage
      store.createIndex('byLastUsed', 'lastUsed');
      
      // Index for filtering by source
      store.createIndex('byCreatedBy', 'createdBy');
      
      this._log('_setupStores', '✅ Tags object store created with indexes');
    }
  }

  /**
   * Create a new tag with deduplication check
   * Returns existing tag if name already exists (case-insensitive) or if a
   * semantically similar tag exists (embedding cosine similarity > threshold).
   *
   * @param {string|Object} nameOrData - Tag name (string) or data object ({ name, ... })
   * @param {Object} [options] - Optional tag properties (used only if creating)
   * @param {string[]} [options.relatedTags] - Related tag names
   * @param {string[]} [options.synonyms] - Alternative names
   * @param {'user'|'ai'|'platform'} [options.createdBy] - Source of tag
   * @returns {Promise<Tag>} Created or existing tag
   * @throws {Error} If validation fails
   */
  async create({ name, ...opts } = {}) {
    return this._executeWithRetry('create', async () => {
      // 1. Exact normalized match (existing behavior)
      const existing = await this.findByName(name);
      if (existing) {
        console.log(`📌 Tag "${name}" already exists (exact match), returning existing`);
        return existing;
      }

      // 2. Compute embedding for proposed name (graceful degradation on failure)
      let proposedEmbedding;
      try {
        proposedEmbedding = await EmbeddingService.generateEmbedding(name);
      } catch (e) {
        console.warn(`⚠️ Embedding failed for tag "${name}": ${e.message}`);
        proposedEmbedding = null;
      }
      if (proposedEmbedding) {
        const normalizedProposed = EmbeddingService.normalize(proposedEmbedding);

        // 3. Check semantic similarity against existing vocabulary
        const tagsWithEmbeddings = await this.getAllWithEmbeddings();

        let bestMatch = null;
        let bestScore = 0;

        for (const tag of tagsWithEmbeddings) {
          const score = this._dotProduct(normalizedProposed, tag.embedding);
          if (score > bestScore) {
            bestScore = score;
            bestMatch = tag;
          }
        }

        // 4. If above threshold, force reuse
        if (bestMatch && bestScore >= TAG_DEDUP_THRESHOLD) {
          console.log(`📌 Tag "${name}" semantically matches "${bestMatch.name}" (score: ${bestScore.toFixed(3)}), reusing existing`);
          return bestMatch;
        }

        // 5. No match — create new tag with embedding
        const tag = Tag.create({
          name,
          relatedTags: opts.relatedTags,
          synonyms: opts.synonyms,
          createdBy: opts.createdBy,
          usageCount: 0,
          embedding: normalizedProposed,
          embeddingModel: EmbeddingService.resolvedModel
        });

        const db = await this.getDatabase();
        try {
          await db.add('tags', tag.toObject());
          console.log(`✅ Tag created: "${tag.name}" (${tag.tagId}) with embedding`);
          return tag;
        } catch (error) {
          // Handle unique constraint violation (race condition)
          if (error.name === 'ConstraintError') {
            console.log(`⚠️ Race condition detected, returning existing tag`);
            return await this.findByName(name);
          }
          throw error;
        }
      } else {
        // Embedding failed — create without embedding (graceful degradation)
        console.warn(`⚠️ Embedding failed for tag "${name}", creating without embedding`);
        const tag = Tag.create({
          name,
          relatedTags: opts.relatedTags,
          synonyms: opts.synonyms,
          createdBy: opts.createdBy,
          usageCount: 0
        });

        const db = await this.getDatabase();
        try {
          await db.add('tags', tag.toObject());
          return tag;
        } catch (error) {
          if (error.name === 'ConstraintError') {
            console.log(`⚠️ Race condition detected, returning existing tag`);
            return await this.findByName(name);
          }
          throw error;
        }
      }
    }, { name, opts });
  }

  /**
   * Compute dot product between two normalized vectors (cosine similarity).
   * @private
   */
  _dotProduct(a, b) {
    let sum = 0;
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }

  /**
   * Get all tags that have embeddings
   * @returns {Promise<Tag[]>}
   */
  async getAllWithEmbeddings() {
    const allTags = await this.getAll();
    return allTags.filter(t => t.embedding && t.embedding instanceof Float32Array);
  }

  /**
   * Find tag by ID
   * 
   * @param {string} tagId - Tag UUID
   * @returns {Promise<Tag|null>} Tag or null if not found
   */
  async findById(tagId) {
    const db = await this.getDatabase();
    try {
      const data = await db.get('tags', tagId);
      return data ? Tag.fromObject(data) : null;
    } catch (error) {
      console.error('Error finding tag by ID:', error);
      return null;
    }
  }

  /**
   * Find tag by name (case-insensitive)
   * 
   * @param {string} name - Tag name
   * @returns {Promise<Tag|null>} Tag or null if not found
   */
  async findByName(name) {
    const normalizedName = Tag.normalizeName(name);
    const db = await this.getDatabase();
    
    try {
      const data = await db.getFromIndex('tags', 'byNormalizedName', normalizedName);
      return data ? Tag.fromObject(data) : null;
    } catch (error) {
      console.error('Error finding tag by name:', error);
      return null;
    }
  }

  /**
   * Get or create tag (convenience method for atomic get-or-create)
   * 
   * @param {string} name - Tag name
   * @param {Object} [options] - Optional tag properties (used only if creating)
   * @returns {Promise<Tag>} Existing or newly created tag
   */
  async getOrCreate(name, options = {}) {
    const existing = await this.findByName(name);
    if (existing) {
      return existing;
    }
    return await this.create({ name, ...options });
  }

  /**
   * Get all tags
   * 
   * @returns {Promise<Tag[]>} Array of all tags
   */
  async getAll() {
    const db = await this.getDatabase();
    try {
      const data = await db.getAll('tags');
      return data.map(item => Tag.fromObject(item));
    } catch (error) {
      console.error('Error getting all tags:', error);
      return [];
    }
  }

  /**
   * Get most used tags sorted by usage count (descending)
   * 
   * @param {number} limit - Maximum number of tags to return
   * @returns {Promise<Tag[]>} Array of tags sorted by usage
   */
  async getMostUsed(limit = 20) {
    const tags = await this.getAll();
    return tags
      .sort((a, b) => b.usageCount - a.usageCount)
      .slice(0, limit);
  }

  /**
   * Get related tags for a given tag name
   * Returns tags that are frequently used together
   * 
   * @param {string} tagName - Tag name to find relations for
   * @returns {Promise<Tag[]>} Array of related tags
   */
  async getRelatedTags(tagName) {
    const tag = await this.findByName(tagName);
    if (!tag || !tag.relatedTags || tag.relatedTags.length === 0) {
      return [];
    }

    // Fetch all related tags
    const relatedTags = [];
    for (const relatedName of tag.relatedTags) {
      const relatedTag = await this.findByName(relatedName);
      if (relatedTag) {
        relatedTags.push(relatedTag);
      }
    }

    return relatedTags;
  }

  /**
   * Update tag properties
   * 
   * @param {string} tagId - Tag UUID
   * @param {Object} updates - Properties to update
   * @returns {Promise<Tag>} Updated tag
   * @throws {Error} If tag not found or validation fails
   */
  async update(tagId, updates) {
    return this._executeWithRetry('update', async () => {
      const db = await this.getDatabase();
      
      const existing = await this.findById(tagId);
      if (!existing) {
        throw new Error(`Tag ${tagId} not found`);
      }

      // Check name uniqueness if name is being updated
      if (updates.name && !Tag.areNamesEquivalent(updates.name, existing.name)) {
        const nameConflict = await this.findByName(updates.name);
        if (nameConflict && nameConflict.tagId !== tagId) {
          throw new Error(`Tag with name "${updates.name}" already exists`);
        }
      }

      // Validate updates
      const validated = Tag.validateUpdate(updates);

      // Merge updates with existing data
      const updated = Tag.fromObject({
        ...existing.toObject(),
        ...validated
      });

      await db.put('tags', updated.toObject());
      console.log(`✅ Tag updated: "${updated.name}"`);
      return updated;
    }, { tagId, updates });
  }

  /**
   * Delete tag (only if usageCount === 0)
   * 
   * @param {string} tagId - Tag UUID
   * @returns {Promise<boolean>} True if deleted, false if not found
   * @throws {Error} If tag is still in use
   */
  async delete(tagId) {
    return this._executeWithRetry('delete', async () => {
      const db = await this.getDatabase();
      
      const tag = await this.findById(tagId);
      if (!tag) {
        return false;
      }

      if (tag.usageCount > 0) {
        throw new Error(
          `Cannot delete tag "${tag.name}" - still used by ${tag.usageCount} video(s)`
        );
      }

      await db.delete('tags', tagId);
      console.log(`✅ Tag deleted: "${tag.name}"`);
      return true;
    }, { tagId });
  }

  /**
   * Increment usage count for a tag and update lastUsed timestamp
   * 
   * @param {string} tagId - Tag UUID
   * @returns {Promise<void>}
   * @throws {Error} If tag not found
   */
  async incrementUsage(tagId) {
    const tag = await this.findById(tagId);
    if (!tag) {
      throw new Error(`Tag ${tagId} not found`);
    }

    await this.update(tagId, {
      usageCount: tag.usageCount + 1,
      lastUsed: new Date().toISOString()
    });
    
    console.log(`📊 Tag "${tag.name}" usage: ${tag.usageCount} → ${tag.usageCount + 1}`);
  }

  /**
   * Decrement usage count for a tag (prevents negative values)
   * 
   * @param {string} tagId - Tag UUID
   * @returns {Promise<void>}
   * @throws {Error} If tag not found
   */
  async decrementUsage(tagId) {
    const tag = await this.findById(tagId);
    if (!tag) {
      throw new Error(`Tag ${tagId} not found`);
    }

    const newCount = Math.max(0, tag.usageCount - 1);
    await this.update(tagId, {
      usageCount: newCount
    });
    
    console.log(`📊 Tag "${tag.name}" usage: ${tag.usageCount} → ${newCount}`);
  }

  /**
   * Search tags by name (case-insensitive substring match)
   * 
   * @param {string} query - Search query
   * @returns {Promise<Tag[]>} Matching tags sorted by usage count
   */
  async search(query) {
    if (!query || typeof query !== 'string') {
      return [];
    }

    const tags = await this.getAll();
    const normalizedQuery = query.toLowerCase().trim();
    
    const matches = tags.filter(tag => 
      tag.normalizedName.includes(normalizedQuery) ||
      tag.synonyms.some(syn => syn.toLowerCase().includes(normalizedQuery))
    );

    // Sort by usage count (most used first)
    return matches.sort((a, b) => b.usageCount - a.usageCount);
  }

  /**
   * Merge two tags (move all videos from source to target, delete source)
   * Also transfers related tags and synonyms
   * 
   * @param {string} sourceId - Tag to merge from
   * @param {string} targetId - Tag to merge into
   * @returns {Promise<Tag>} Target tag with updated usage count
   * @throws {Error} If either tag not found
   */
  async mergeTags(sourceId, targetId) {
    const source = await this.findById(sourceId);
    const target = await this.findById(targetId);

    if (!source) {
      throw new Error(`Source tag ${sourceId} not found`);
    }
    if (!target) {
      throw new Error(`Target tag ${targetId} not found`);
    }

    // Merge related tags (avoid duplicates)
    const mergedRelatedTags = [...new Set([
      ...target.relatedTags,
      ...source.relatedTags
    ])].filter(name => 
      !Tag.areNamesEquivalent(name, target.name) && 
      !Tag.areNamesEquivalent(name, source.name)
    ).slice(0, 10); // Respect the 10 tag limit

    // Merge synonyms (avoid duplicates, add source name as synonym)
    const mergedSynonyms = [...new Set([
      ...target.synonyms,
      ...source.synonyms,
      source.name
    ])].filter(name => 
      !Tag.areNamesEquivalent(name, target.name)
    ).slice(0, 5); // Respect the 5 synonym limit

    // Update target tag
    await this.update(targetId, {
      usageCount: target.usageCount + source.usageCount,
      relatedTags: mergedRelatedTags,
      synonyms: mergedSynonyms,
      lastUsed: new Date().toISOString()
    });

    // Reset source usage count to allow deletion
    await this.update(sourceId, {
      usageCount: 0
    });

    // Delete source tag
    await this.delete(sourceId);

    console.log(`✅ Merged "${source.name}" into "${target.name}"`);
    return await this.findById(targetId);
  }

  /**
   * Delete all unused tags (usageCount === 0)
   * 
   * @returns {Promise<number>} Number of tags deleted
   */
  async deleteUnused() {
    const tags = await this.getAll();
    const unused = tags.filter(tag => tag.usageCount === 0);
    
    let deleted = 0;
    for (const tag of unused) {
      try {
        await this.delete(tag.tagId);
        deleted++;
      } catch (error) {
        console.error(`Error deleting unused tag ${tag.name}:`, error);
      }
    }

    console.log(`✅ Deleted ${deleted} unused tags`);
    return deleted;
  }

  /**
   * Bulk create tags from an array of names
   * Automatically deduplicates and returns both new and existing tags
   * 
   * @param {string[]} names - Array of tag names to create
   * @param {Object} [options] - Optional properties for new tags
   * @returns {Promise<{tags: Tag[], created: number, existing: number}>} Results
   */
  async bulkCreate(names, options = {}) {
    if (!Array.isArray(names)) {
      throw new Error('Names must be an array');
    }

    const results = {
      tags: [],
      created: 0,
      existing: 0
    };

    for (const name of names) {
      if (!name || typeof name !== 'string') {
        continue;
      }

      const existing = await this.findByName(name);
      if (existing) {
        results.tags.push(existing);
        results.existing++;
      } else {
        const newTag = await this.create({ name, ...options });
        results.tags.push(newTag);
        results.created++;
      }
    }

    console.log(`✅ Bulk create: ${results.created} new, ${results.existing} existing`);
    return results;
  }

  /**
   * Get all tags with usage counts
   * Convenience method that returns tags with explicit usage information
   * 
   * @returns {Promise<Array<{tag: Tag, usageCount: number, lastUsed: string|null}>>} Tags with usage
   */
  async getAllWithUsage() {
    const tags = await this.getAll();
    return tags.map(tag => ({
      tag,
      usageCount: tag.usageCount,
      lastUsed: tag.lastUsed
    }));
  }

  /**
   * Get tags by category (requires integration with CategoryRepository)
   * Note: This is a placeholder for future category-tag relationships
   * 
   * @param {string} categoryId - Category UUID
   * @returns {Promise<Tag[]>} Tags associated with category
   */
  async getByCategory(categoryId) {
    // TODO: Implement when category-tag relationships are added to schema
    // For now, return empty array
    console.warn('getByCategory not yet implemented - requires schema update');
    return [];
  }
}
