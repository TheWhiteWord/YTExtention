// CategoryRepository.js - CRUD operations for categories with deduplication
// Manages category entities in IndexedDB with case-insensitive uniqueness

import { BaseRepository } from './BaseRepository.js';
import { Category } from './Category.js';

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
    super('YouTubeCollections', 8); // Phase 8: Added studies store, fixed collections store creation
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
   * Returns existing category if name already exists (case-insensitive)
   * 
   * @param {string} name - Category name (required)
   * @param {Object} [options] - Optional category properties
   * @param {string} [options.description] - Category description
   * @param {string} [options.color] - Hex color code
   * @param {string} [options.icon] - Emoji icon
   * @param {'user'|'ai'|'platform'} [options.createdBy] - Source of category
   * @returns {Promise<Category>} Created or existing category
   * @throws {Error} If validation fails
   */
  async create(name, options = {}) {
    return this._executeWithRetry('create', async () => {
      // Check for existing category (deduplication)
      const existing = await this.findByName(name);
      if (existing) {
        console.log(`📌 Category "${name}" already exists, returning existing`);
        return existing;
      }

      // Create and validate category entity
      const category = Category.create({
        name,
        description: options.description,
        color: options.color,
        icon: options.icon,
        createdBy: options.createdBy,
        usageCount: 0
      });

      // Store in database
      const db = await this.getDatabase();
      try {
        await db.add('categories', category.toObject());
        console.log(`✅ Category created: "${category.name}" (${category.categoryId})`);
        return category;
      } catch (error) {
        // Handle unique constraint violation (race condition)
        if (error.name === 'ConstraintError') {
          console.log(`⚠️ Race condition detected, returning existing category`);
          return await this.findByName(name);
        }
        throw error;
      }
    }, { name, options });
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
    return await this.create(name, options);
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
