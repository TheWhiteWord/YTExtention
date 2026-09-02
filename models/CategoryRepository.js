// CategoryRepository.js - CRUD operations for categories with deduplication
// Manages category entities in IndexedDB with case-insensitive uniqueness

import { BaseRepository } from './BaseRepository.js';
import { Category } from './Category.js';
import { EmbeddingService } from '../services/EmbeddingService.js';

// Cosine similarity threshold for tag/category dedup. High — only force-reuse
// for near-duplicates. Below this, a new entry is created.
const TAG_DEDUP_THRESHOLD = 0.85;
const CATEGORY_DEDUP_THRESHOLD = 0.85;

/**
 * Repository for managing category entities in IndexedDB
 * 
 * @class CategoryRepository
 * @extends BaseRepository
 * @description
 * Handles all database operations for categories with automatic deduplication.
 * Categories are shared across all videos and identified by case-insensitive names.
 * 
 * Key features:
 * - Case-insensitive name deduplication
 * - Usage count tracking (auto-incremented/decremented)
 * - Only allows deletion when usageCount === 0
 * - Automatic normalizedName index for fast lookups
 * 
 * @example
 * const repo = new CategoryRepository();
 * const category = await repo.create('Programming', { color: '#FF5733', icon: '💻' });
 * await repo.incrementUsage(category.categoryId);
 */
export class CategoryRepository extends BaseRepository {
  constructor() {
    super('YouTubeCollections', 10); // Phase 8: Added optimization indexes (v9) → v10 (studies migration)
  }

  /**
   * Setup categories object store with indexes
   * 
   * @private
   * @param {IDBDatabase} db - Database instance
   * @param {number} oldVersion - Previous schema version
   * @param {number} newVersion - New schema version
   */
  _setupStores(db, oldVersion, newVersion) {
    // Create categories store
    if (!db.objectStoreNames.contains('categories')) {
      const store = db.createObjectStore('categories', { keyPath: 'categoryId' });
      
      // Unique index for deduplication (case-insensitive via normalizedName)
      store.createIndex('byNormalizedName', 'normalizedName', { unique: true });
      
      // Index for sorting by popularity
      store.createIndex('byUsageCount', 'usageCount');
      
      // Index for sorting by creation time
      store.createIndex('byCreatedAt', 'createdAt');
      
      // Index for filtering by source
      store.createIndex('byCreatedBy', 'createdBy');
      
      this._log('_setupStores', '✅ Categories object store created with indexes');
    }
  }

  /**
   * Create a new category with deduplication check
   * Returns existing category if name already exists (case-insensitive) or if a
   * semantically similar category exists (embedding cosine similarity > threshold).
   *
   * @param {string|Object} nameOrData - Category name (string) or data object ({ name, ... })
   * @param {Object} [options] - Optional category properties (used only if creating)
   * @param {string} [options.description] - Category description
   * @param {string} [options.color] - Hex color code
   * @param {string} [options.icon] - Emoji icon
   * @param {'user'|'ai'|'platform'} [options.createdBy] - Source of category
   * @returns {Promise<Category>} Created or existing category
   * @throws {Error} If validation fails
   */
  async create({ name, ...opts } = {}) {

    return this._executeWithRetry('create', async () => {
      // 1. Exact normalized match (existing behavior)
      const existing = await this.findByName(name);
      if (existing) {
        console.log(`📌 Category "${name}" already exists (exact match), returning existing`);
        return existing;
      }

      // 2. Compute embedding for proposed name (graceful degradation on failure)
      let proposedEmbedding;
      try {
        proposedEmbedding = await EmbeddingService.generateEmbedding(name);
      } catch (e) {
        console.warn(`⚠️ Embedding failed for category "${name}": ${e.message}`);
        proposedEmbedding = null;
      }
      if (proposedEmbedding) {
        const normalizedProposed = EmbeddingService.normalize(proposedEmbedding);

        // 3. Check semantic similarity against existing vocabulary
        const categoriesWithEmbeddings = await this.getAllWithEmbeddings();

        let bestMatch = null;
        let bestScore = 0;

        for (const category of categoriesWithEmbeddings) {
          const score = this._dotProduct(normalizedProposed, category.embedding);
          if (score > bestScore) {
            bestScore = score;
            bestMatch = category;
          }
        }

        // 4. If above threshold, force reuse
        if (bestMatch && bestScore >= CATEGORY_DEDUP_THRESHOLD) {
          console.log(`📌 Category "${name}" semantically matches "${bestMatch.name}" (score: ${bestScore.toFixed(3)}), reusing existing`);
          return bestMatch;
        }

        // 5. No match — create new category with embedding
        const category = Category.create({
          name,
          description: opts.description,
          color: opts.color,
          icon: opts.icon,
          createdBy: opts.createdBy,
          usageCount: 0,
          embedding: normalizedProposed,
          embeddingModel: EmbeddingService.resolvedModel
        });

        const db = await this.getDatabase();
        try {
          await db.add('categories', category.toObject());
          console.log(`✅ Category created: "${category.name}" (${category.categoryId}) with embedding`);
          return category;
        } catch (error) {
          if (error.name === 'ConstraintError') {
            console.log(`⚠️ Race condition detected, returning existing category`);
            return await this.findByName(name);
          }
          throw error;
        }
      } else {
        // Embedding failed — create without embedding (graceful degradation)
        console.warn(`⚠️ Embedding failed for category "${name}", creating without embedding`);
        const category = Category.create({
          name,
          description: opts.description,
          color: opts.color,
          icon: opts.icon,
          createdBy: opts.createdBy,
          usageCount: 0
        });

        const db = await this.getDatabase();
        try {
          await db.add('categories', category.toObject());
          return category;
        } catch (error) {
          if (error.name === 'ConstraintError') {
            console.log(`⚠️ Race condition detected, returning existing category`);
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
   * Get all categories that have embeddings
   * @returns {Promise<Category[]>}
   */
  async getAllWithEmbeddings() {
    const allCategories = await this.getAll();
    return allCategories.filter(c => c.embedding && c.embedding instanceof Float32Array);
  }

  /**
   * Find categories semantically similar to the input category.
   * Uses embedding cosine similarity against all categories with embeddings.
   * @param {string} categoryId - Source category UUID
   * @param {number} [threshold=0.85] - Minimum similarity score (0-1)
   * @returns {Promise<Array<{categoryId: string, name: string, score: number}>>}
   */
  async findSimilarCategories(categoryId, threshold = 0.85) {
    const sourceCategory = await this.findById(categoryId);
    if (!sourceCategory || !sourceCategory.embedding) return [];

    try {
      const allCategories = await this.getAll();
      const sourceEmbed = Array.isArray(sourceCategory.embedding)
        ? new Float32Array(sourceCategory.embedding)
        : sourceCategory.embedding;

      const similar = [];
      for (const cat of allCategories) {
        if (cat.categoryId === categoryId) continue;
        if (!cat.embedding) continue;

        const catEmbed = Array.isArray(cat.embedding)
          ? new Float32Array(cat.embedding)
          : cat.embedding;

        const score = this._dotProduct(sourceEmbed, catEmbed);
        if (score >= threshold) {
          similar.push({ categoryId: cat.categoryId, name: cat.name, score });
        }
      }

      return similar.sort((a, b) => b.score - a.score);
    } catch (error) {
      console.warn(`[CategoryRepository] Failed to find similar categories for ${categoryId}:`, error);
      return [];
    }
  }

  /**
   * Find category by ID
   * 
   * @param {string} categoryId - Category UUID
   * @returns {Promise<Category|null>} Category or null if not found
   */
  async findById(categoryId) {
    const db = await this.getDatabase();
    try {
      const data = await db.get('categories', categoryId);
      return data ? Category.fromObject(data) : null;
    } catch (error) {
      console.error('Error finding category by ID:', error);
      return null;
    }
  }

  /**
   * Find category by name (case-insensitive)
   * 
   * @param {string} name - Category name
   * @returns {Promise<Category|null>} Category or null if not found
   */
  async findByName(name) {
    const normalizedName = Category.normalizeName(name);
    const db = await this.getDatabase();
    
    try {
      const data = await db.getFromIndex('categories', 'byNormalizedName', normalizedName);
      return data ? Category.fromObject(data) : null;
    } catch (error) {
      console.error('Error finding category by name:', error);
      return null;
    }
  }

  /**
   * Get or create category (convenience method for atomic get-or-create)
   * 
   * @param {string} name - Category name
   * @param {Object} [options] - Optional category properties (used only if creating)
   * @returns {Promise<Category>} Existing or newly created category
   */
  async getOrCreate(name, options = {}) {
    const existing = await this.findByName(name);
    if (existing) {
      return existing;
    }
    return await this.create({ name, ...options });
  }

  /**
   * Get all categories
   * 
   * @returns {Promise<Category[]>} Array of all categories
   */
  async getAll() {
    const db = await this.getDatabase();
    try {
      const data = await db.getAll('categories');
      return data.map(item => Category.fromObject(item));
    } catch (error) {
      console.error('Error getting all categories:', error);
      return [];
    }
  }

  /**
   * Get most used categories sorted by usage count (descending)
   * 
   * @param {number} limit - Maximum number of categories to return
   * @returns {Promise<Category[]>} Array of categories sorted by usage
   */
  async getMostUsed(limit = 10) {
    const categories = await this.getAll();
    return categories
      .sort((a, b) => b.usageCount - a.usageCount)
      .slice(0, limit);
  }

  /**
   * Update category properties
   * 
   * @param {string} categoryId - Category UUID
   * @param {Object} updates - Properties to update
   * @returns {Promise<Category>} Updated category
   * @throws {Error} If category not found or validation fails
   */
  async update(categoryId, updates) {
    return this._executeWithRetry('update', async () => {
      const db = await this.getDatabase();
      
      const existing = await this.findById(categoryId);
      if (!existing) {
        throw new Error(`Category ${categoryId} not found`);
      }

      // Check name uniqueness if name is being updated
      if (updates.name && !Category.areNamesEquivalent(updates.name, existing.name)) {
        const nameConflict = await this.findByName(updates.name);
        if (nameConflict && nameConflict.categoryId !== categoryId) {
          throw new Error(`Category with name "${updates.name}" already exists`);
        }
      }

      // Validate updates
      const validated = Category.validateUpdate(updates);

      // Merge updates with existing data
      const updated = Category.fromObject({
        ...existing.toObject(),
        ...validated
      });

      await db.put('categories', updated.toObject());
      console.log(`✅ Category updated: "${updated.name}"`);
      return updated;
    }, { categoryId, updates });
  }

  /**
   * Delete category (only if usageCount === 0)
   * 
   * @param {string} categoryId - Category UUID
   * @returns {Promise<boolean>} True if deleted, false if not found
   * @throws {Error} If category is still in use
   */
  async delete(categoryId) {
    return this._executeWithRetry('delete', async () => {
      const db = await this.getDatabase();
      
      const category = await this.findById(categoryId);
      if (!category) {
        return false;
      }

      if (category.usageCount > 0) {
        throw new Error(
          `Cannot delete category "${category.name}" - still used by ${category.usageCount} video(s)`
        );
      }

      await db.delete('categories', categoryId);
      console.log(`✅ Category deleted: "${category.name}"`);
      return true;
    }, { categoryId });
  }

  /**
   * Increment usage count for a category
   * 
   * @param {string} categoryId - Category UUID
   * @returns {Promise<void>}
   * @throws {Error} If category not found
   */
  async incrementUsage(categoryId) {
    const category = await this.findById(categoryId);
    if (!category) {
      throw new Error(`Category ${categoryId} not found`);
    }

    await this.update(categoryId, {
      usageCount: category.usageCount + 1
    });
    
    console.log(`📊 Category "${category.name}" usage: ${category.usageCount} → ${category.usageCount + 1}`);
  }

  /**
   * Decrement usage count for a category (prevents negative values)
   * 
   * @param {string} categoryId - Category UUID
   * @returns {Promise<void>}
   * @throws {Error} If category not found
   */
  async decrementUsage(categoryId) {
    const category = await this.findById(categoryId);
    if (!category) {
      throw new Error(`Category ${categoryId} not found`);
    }

    const newCount = Math.max(0, category.usageCount - 1);
    await this.update(categoryId, {
      usageCount: newCount
    });
    
    console.log(`📊 Category "${category.name}" usage: ${category.usageCount} → ${newCount}`);
  }

  /**
   * Search categories by name (case-insensitive substring match)
   * 
   * @param {string} query - Search query
   * @returns {Promise<Category[]>} Matching categories
   */
  async search(query) {
    if (!query || typeof query !== 'string') {
      return [];
    }

    const categories = await this.getAll();
    const normalizedQuery = query.toLowerCase().trim();
    
    return categories.filter(category => 
      category.normalizedName.includes(normalizedQuery) ||
      category.description.toLowerCase().includes(normalizedQuery)
    );
  }

  /**
   * Merge two categories (move all videos from source to target, delete source)
   * 
   * @param {string} sourceId - Category to merge from
   * @param {string} targetId - Category to merge into
   * @returns {Promise<Category>} Target category with updated usage count
   * @throws {Error} If either category not found
   */
  async mergeCategories(sourceId, targetId) {
    const source = await this.findById(sourceId);
    const target = await this.findById(targetId);

    if (!source) {
      throw new Error(`Source category ${sourceId} not found`);
    }
    if (!target) {
      throw new Error(`Target category ${targetId} not found`);
    }

    // Transfer usage count
    await this.update(targetId, {
      usageCount: target.usageCount + source.usageCount
    });

    // Reset source usage count to allow deletion
    await this.update(sourceId, {
      usageCount: 0
    });

    // Delete source category
    await this.delete(sourceId);

    console.log(`✅ Merged "${source.name}" into "${target.name}"`);
    return await this.findById(targetId);
  }

  /**
   * Get usage count for a category
   * 
   * @param {string} categoryId - Category UUID
   * @returns {Promise<number>} Usage count
   * @throws {Error} If category not found
   */
  async getCategoryUsageCount(categoryId) {
    const category = await this.findById(categoryId);
    if (!category) {
      throw new Error(`Category ${categoryId} not found`);
    }
    return category.usageCount;
  }

  /**
   * Delete all unused categories (usageCount === 0)
   * 
   * @returns {Promise<number>} Number of categories deleted
   */
  async deleteUnused() {
    const categories = await this.getAll();
    const unused = categories.filter(cat => cat.usageCount === 0);
    
    let deleted = 0;
    for (const category of unused) {
      try {
        await this.delete(category.categoryId);
        deleted++;
      } catch (error) {
        console.error(`Error deleting unused category ${category.name}:`, error);
      }
    }

    console.log(`✅ Deleted ${deleted} unused categories`);
    return deleted;
  }

  /**
   * Get all categories with usage counts
   * Convenience method that returns categories with explicit usage information
   * 
   * @returns {Promise<Array<{category: Category, usageCount: number}>>} Categories with usage
   */
  async getAllWithUsage() {
    const categories = await this.getAll();
    return categories.map(category => ({
      category,
      usageCount: category.usageCount
    }));
  }
}
