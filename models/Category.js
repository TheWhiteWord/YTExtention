// Category.js - Category entity with validation
// Classification labels for video entries with deduplication support

/**
 * Category entity representing a classification label for videos
 * 
 * @class Category
 * @description
 * Categories are shared across all videos with automatic deduplication.
 * Name matching is case-insensitive to prevent duplicates like "Programming" and "programming".
 * 
 * @example
 * const category = Category.create({
 *   name: 'Programming',
 *   description: 'Videos about software development',
 *   color: '#3B82F6',
 *   icon: '💻'
 * });
 */
export class Category {
  /**
   * Create and validate a new Category instance
   * 
   * @param {Object} data - Category data
   * @param {string} data.name - Display name (1-100 chars, required)
   * @param {string} [data.description] - Optional description (max 500 chars)
   * @param {string} [data.color] - Hex color code (default: #3B82F6)
   * @param {string} [data.icon] - Optional emoji icon
   * @param {string} [data.categoryId] - UUID v4 (auto-generated if not provided)
   * @param {number} [data.usageCount] - Number of videos (default: 0)
   * @param {'user'|'ai'|'platform'} [data.createdBy] - Source (default: 'user')
   * @param {string} [data.createdAt] - ISO timestamp (auto-generated if not provided)
   * @param {string} [data.parentCategoryId] - For hierarchical categories (future feature)
   * @param {Float32Array} [data.embedding] - Embedding vector for dedup (set at creation)
   * @param {string} [data.embeddingModel] - Model that produced the embedding
   * @returns {Category} Validated category instance
   * @throws {Error} If validation fails
   */
  static create(data) {
    // Validate required fields
    if (!data || typeof data !== 'object') {
      throw new Error('Category data must be an object');
    }

    if (data.name === undefined || data.name === null) {
      throw new Error('Category name is required and must be a string');
    }

    if (typeof data.name !== 'string') {
      throw new Error('Category name must be a string');
    }

    const trimmedName = data.name.trim();
    if (trimmedName.length < 1) {
      throw new Error('Category name cannot be empty');
    }

    if (trimmedName.length > 100) {
      throw new Error('Category name cannot exceed 100 characters');
    }

    // Validate optional description
    if (data.description !== undefined && data.description !== null) {
      if (typeof data.description !== 'string') {
        throw new Error('Category description must be a string');
      }
      if (data.description.length > 500) {
        throw new Error('Category description cannot exceed 500 characters');
      }
    }

    // Validate color format
    let color = data.color || '#3B82F6'; // Default blue
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      throw new Error('Category color must be a valid hex code (e.g., #3B82F6)');
    }

    // Validate icon (optional)
    if (data.icon !== undefined && data.icon !== null) {
      if (typeof data.icon !== 'string') {
        throw new Error('Category icon must be a string');
      }
      // Simple emoji validation (1-10 characters, typically 1-2 for emoji)
      if (data.icon.length > 10) {
        throw new Error('Category icon cannot exceed 10 characters');
      }
    }

    // Validate usageCount (must be non-negative)
    let usageCount = data.usageCount ?? 0;
    if (typeof usageCount !== 'number' || usageCount < 0 || !Number.isInteger(usageCount)) {
      throw new Error('Category usageCount must be a non-negative integer');
    }

    // Validate createdBy
    const validCreatedBy = ['user', 'ai', 'platform'];
    const createdBy = data.createdBy || 'user';
    if (!validCreatedBy.includes(createdBy)) {
      throw new Error('Category createdBy must be one of: user, ai, platform');
    }

    // Validate embedding (optional — set at creation time for dedup)
    if (data.embedding !== undefined && data.embedding !== null) {
      if (!(data.embedding instanceof Float32Array)) {
        throw new Error('Category embedding must be a Float32Array');
      }
    }

    if (data.embeddingModel !== undefined && data.embeddingModel !== null) {
      if (typeof data.embeddingModel !== 'string') {
        throw new Error('Category embeddingModel must be a string');
      }
    }

    // Create validated category instance
    const category = new Category();
    category.categoryId = data.categoryId || Category.generateId();
    category.name = trimmedName;
    category.normalizedName = Category.normalizeName(trimmedName);
    category.description = data.description?.trim() || '';
    category.color = color;
    category.icon = data.icon || '';
    category.usageCount = usageCount;
    category.createdBy = createdBy;
    category.createdAt = data.createdAt || new Date().toISOString();
    category.parentCategoryId = data.parentCategoryId || null;
    category.embedding = data.embedding || null;
    category.embeddingModel = data.embeddingModel || null;

    return category;
  }

  /**
   * Normalize a category name for case-insensitive matching
   * 
   * @param {string} name - Category name to normalize
   * @returns {string} Lowercase trimmed name
   */
  static normalizeName(name) {
    if (!name || typeof name !== 'string') {
      return '';
    }
    return name.trim().toLowerCase();
  }

  /**
   * Generate a UUID v4 for category ID
   * 
   * @returns {string} UUID v4 string
   */
  static generateId() {
    // UUID v4 generation (compatible with browser and Node.js)
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    
    // Fallback for older environments
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Check if two category names are equivalent (case-insensitive)
   * 
   * @param {string} name1 - First category name
   * @param {string} name2 - Second category name
   * @returns {boolean} True if names are equivalent
   */
  static areNamesEquivalent(name1, name2) {
    return Category.normalizeName(name1) === Category.normalizeName(name2);
  }

  /**
   * Validate a partial category update
   * 
   * @param {Object} updates - Partial category data to validate
   * @returns {Object} Validated updates
   * @throws {Error} If validation fails
   */
  static validateUpdate(updates) {
    const validated = {};

    if (updates.name !== undefined) {
      if (typeof updates.name !== 'string') {
        throw new Error('Category name must be a string');
      }
      const trimmedName = updates.name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 100) {
        throw new Error('Category name must be 1-100 characters');
      }
      validated.name = trimmedName;
      validated.normalizedName = Category.normalizeName(trimmedName);
    }

    if (updates.description !== undefined) {
      if (updates.description !== null && typeof updates.description !== 'string') {
        throw new Error('Category description must be a string or null');
      }
      if (updates.description && updates.description.length > 500) {
        throw new Error('Category description cannot exceed 500 characters');
      }
      validated.description = updates.description?.trim() || '';
    }

    if (updates.color !== undefined) {
      if (!/^#[0-9A-Fa-f]{6}$/.test(updates.color)) {
        throw new Error('Category color must be a valid hex code');
      }
      validated.color = updates.color;
    }

    if (updates.icon !== undefined) {
      if (updates.icon !== null && typeof updates.icon !== 'string') {
        throw new Error('Category icon must be a string or null');
      }
      if (updates.icon && updates.icon.length > 10) {
        throw new Error('Category icon cannot exceed 10 characters');
      }
      validated.icon = updates.icon || '';
    }

    if (updates.usageCount !== undefined) {
      if (typeof updates.usageCount !== 'number' || updates.usageCount < 0 || !Number.isInteger(updates.usageCount)) {
        throw new Error('Category usageCount must be a non-negative integer');
      }
      validated.usageCount = updates.usageCount;
    }

    if (updates.embedding !== undefined) {
      if (updates.embedding !== null && !(updates.embedding instanceof Float32Array)) {
        throw new Error('Category embedding must be a Float32Array or null');
      }
      validated.embedding = updates.embedding;
    }

    if (updates.embeddingModel !== undefined) {
      if (updates.embeddingModel !== null && typeof updates.embeddingModel !== 'string') {
        throw new Error('Category embeddingModel must be a string or null');
      }
      validated.embeddingModel = updates.embeddingModel;
    }

    return validated;
  }

  /**
   * Convert category to plain object for storage
   * 
   * @returns {Object} Plain object representation
   */
  toObject() {
    return {
      categoryId: this.categoryId,
      name: this.name,
      normalizedName: this.normalizedName,
      description: this.description,
      color: this.color,
      icon: this.icon,
      usageCount: this.usageCount,
      createdBy: this.createdBy,
      createdAt: this.createdAt,
      parentCategoryId: this.parentCategoryId,
      embedding: this.embedding,
      embeddingModel: this.embeddingModel
    };
  }

  /**
   * Create category from plain object (e.g., from database)
   * 
   * @param {Object} obj - Plain object with category data
   * @returns {Category} Category instance
   */
  static fromObject(obj) {
    return Category.create(obj);
  }
}
