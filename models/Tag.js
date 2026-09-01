// Tag.js - Tag entity with validation
// Keywords for video entries with deduplication support

/**
 * Tag entity representing a keyword/label for videos
 * 
 * @class Tag
 * @description
 * Tags are shared across all videos with automatic deduplication.
 * Name matching is case-insensitive to prevent duplicates like "JavaScript" and "javascript".
 * Tags can have relationships (related tags, synonyms) for enhanced organization.
 * 
 * @example
 * const tag = Tag.create({
 *   name: 'JavaScript',
 *   relatedTags: ['TypeScript', 'Node.js'],
 *   createdBy: 'user'
 * });
 */
export class Tag {
  /**
   * Create and validate a new Tag instance
   * 
   * @param {Object} data - Tag data
   * @param {string} data.name - Display name (1-50 chars, required)
   * @param {string[]} [data.relatedTags] - Names of related tags (max 10)
   * @param {string[]} [data.synonyms] - Alternative names (max 5)
   * @param {string} [data.tagId] - UUID v4 (auto-generated if not provided)
   * @param {number} [data.usageCount] - Number of videos (default: 0)
   * @param {'user'|'ai'|'platform'} [data.createdBy] - Source (default: 'user')
   * @param {string} [data.createdAt] - ISO timestamp (auto-generated if not provided)
   * @param {string} [data.lastUsed] - ISO timestamp of last use
   * @param {Float32Array} [data.embedding] - Embedding vector for dedup (set at creation)
   * @param {string} [data.embeddingModel] - Model that produced the embedding
   * @returns {Tag} Validated tag instance
   * @throws {Error} If validation fails
   */
  static create(data) {
    // Validate required fields
    if (!data || typeof data !== 'object') {
      throw new Error('Tag data must be an object');
    }

    if (data.name === undefined || data.name === null) {
      throw new Error('Tag name is required and must be a string');
    }

    if (typeof data.name !== 'string') {
      throw new Error('Tag name must be a string');
    }

    const trimmedName = data.name.trim();
    if (trimmedName.length < 1) {
      throw new Error('Tag name cannot be empty');
    }

    if (trimmedName.length > 50) {
      throw new Error('Tag name cannot exceed 50 characters');
    }

    // Validate relatedTags array
    let relatedTags = data.relatedTags || [];
    if (!Array.isArray(relatedTags)) {
      throw new Error('Tag relatedTags must be an array');
    }
    
    if (relatedTags.length > 10) {
      throw new Error('Tag cannot have more than 10 related tags');
    }

    // Validate each related tag name
    relatedTags = relatedTags.filter(tag => {
      if (typeof tag !== 'string') {
        return false;
      }
      const trimmed = tag.trim();
      return trimmed.length > 0 && trimmed.length <= 50;
    });

    // Validate synonyms array
    let synonyms = data.synonyms || [];
    if (!Array.isArray(synonyms)) {
      throw new Error('Tag synonyms must be an array');
    }

    if (synonyms.length > 5) {
      throw new Error('Tag cannot have more than 5 synonyms');
    }

    // Validate each synonym
    synonyms = synonyms.filter(syn => {
      if (typeof syn !== 'string') {
        return false;
      }
      const trimmed = syn.trim();
      return trimmed.length > 0 && trimmed.length <= 50;
    });

    // Validate usageCount
    let usageCount = data.usageCount ?? 0;
    if (typeof usageCount !== 'number' || usageCount < 0 || !Number.isInteger(usageCount)) {
      throw new Error('Tag usageCount must be a non-negative integer');
    }

    // Validate createdBy
    const validCreatedBy = ['user', 'ai', 'platform'];
    const createdBy = data.createdBy || 'user';
    if (!validCreatedBy.includes(createdBy)) {
      throw new Error('Tag createdBy must be one of: user, ai, platform');
    }

    // Validate lastUsed timestamp (optional)
    if (data.lastUsed !== undefined && data.lastUsed !== null) {
      if (typeof data.lastUsed !== 'string') {
        throw new Error('Tag lastUsed must be an ISO timestamp string');
      }
      // Basic ISO 8601 validation
      if (isNaN(Date.parse(data.lastUsed))) {
        throw new Error('Tag lastUsed must be a valid ISO timestamp');
      }
    }

    // Validate embedding (optional — set at creation time for dedup)
    if (data.embedding !== undefined && data.embedding !== null) {
      if (!(data.embedding instanceof Float32Array)) {
        throw new Error('Tag embedding must be a Float32Array');
      }
    }

    if (data.embeddingModel !== undefined && data.embeddingModel !== null) {
      if (typeof data.embeddingModel !== 'string') {
        throw new Error('Tag embeddingModel must be a string');
      }
    }

    // Create validated tag instance
    const tag = new Tag();
    tag.tagId = data.tagId || Tag.generateId();
    tag.name = trimmedName;
    tag.normalizedName = Tag.normalizeName(trimmedName);
    tag.relatedTags = relatedTags;
    tag.synonyms = synonyms;
    tag.usageCount = usageCount;
    tag.createdBy = createdBy;
    tag.createdAt = data.createdAt || new Date().toISOString();
    tag.lastUsed = data.lastUsed || null;
    tag.embedding = data.embedding || null;
    tag.embeddingModel = data.embeddingModel || null;

    return tag;
  }

  /**
   * Normalize a tag name for case-insensitive matching
   * 
   * @param {string} name - Tag name to normalize
   * @returns {string} Lowercase trimmed name
   */
  static normalizeName(name) {
    if (!name || typeof name !== 'string') {
      return '';
    }
    return name.trim().toLowerCase();
  }

  /**
   * Generate a UUID v4 for tag ID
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
   * Check if two tag names are equivalent (case-insensitive)
   * 
   * @param {string} name1 - First tag name
   * @param {string} name2 - Second tag name
   * @returns {boolean} True if names are equivalent
   */
  static areNamesEquivalent(name1, name2) {
    return Tag.normalizeName(name1) === Tag.normalizeName(name2);
  }

  /**
   * Validate a partial tag update
   * 
   * @param {Object} updates - Partial tag data to validate
   * @returns {Object} Validated updates
   * @throws {Error} If validation fails
   */
  static validateUpdate(updates) {
    const validated = {};

    if (updates.name !== undefined) {
      if (typeof updates.name !== 'string') {
        throw new Error('Tag name must be a string');
      }
      const trimmedName = updates.name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 50) {
        throw new Error('Tag name must be 1-50 characters');
      }
      validated.name = trimmedName;
      validated.normalizedName = Tag.normalizeName(trimmedName);
    }

    if (updates.relatedTags !== undefined) {
      if (!Array.isArray(updates.relatedTags)) {
        throw new Error('Tag relatedTags must be an array');
      }
      if (updates.relatedTags.length > 10) {
        throw new Error('Tag cannot have more than 10 related tags');
      }
      validated.relatedTags = updates.relatedTags.filter(tag => 
        typeof tag === 'string' && tag.trim().length > 0 && tag.trim().length <= 50
      );
    }

    if (updates.synonyms !== undefined) {
      if (!Array.isArray(updates.synonyms)) {
        throw new Error('Tag synonyms must be an array');
      }
      if (updates.synonyms.length > 5) {
        throw new Error('Tag cannot have more than 5 synonyms');
      }
      validated.synonyms = updates.synonyms.filter(syn => 
        typeof syn === 'string' && syn.trim().length > 0 && syn.trim().length <= 50
      );
    }

    if (updates.usageCount !== undefined) {
      if (typeof updates.usageCount !== 'number' || updates.usageCount < 0 || !Number.isInteger(updates.usageCount)) {
        throw new Error('Tag usageCount must be a non-negative integer');
      }
      validated.usageCount = updates.usageCount;
    }

    if (updates.lastUsed !== undefined) {
      if (updates.lastUsed !== null && typeof updates.lastUsed !== 'string') {
        throw new Error('Tag lastUsed must be an ISO timestamp string or null');
      }
      if (updates.lastUsed && isNaN(Date.parse(updates.lastUsed))) {
        throw new Error('Tag lastUsed must be a valid ISO timestamp');
      }
      validated.lastUsed = updates.lastUsed;
    }

    return validated;
  }

  /**
   * Convert tag to plain object for storage
   * 
   * @returns {Object} Plain object representation
   */
  toObject() {
    return {
      tagId: this.tagId,
      name: this.name,
      normalizedName: this.normalizedName,
      relatedTags: this.relatedTags,
      synonyms: this.synonyms,
      usageCount: this.usageCount,
      createdBy: this.createdBy,
      createdAt: this.createdAt,
      lastUsed: this.lastUsed,
      embedding: this.embedding,
      embeddingModel: this.embeddingModel
    };
  }

  /**
   * Create tag from plain object (e.g., from database)
   * 
   * @param {Object} obj - Plain object with tag data
   * @returns {Tag} Tag instance
   */
  static fromObject(obj) {
    return Tag.create(obj);
  }
}
