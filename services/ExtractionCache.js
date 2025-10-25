/**
 * ExtractionCache.js
 * 
 * In-memory cache for YouTube metadata extraction results.
 * Implements Checkpoint 1 validation (video ID + age + options matching).
 * Prevents redundant extractions during single video view.
 * 
 * Based on data-model.md ExtractionCache entity:
 * - Cache key format: "{videoId}-transcript:{bool}-chapters:{bool}"
 * - Maximum cache age: 5 minutes
 * - Progressive extraction tracking (Priority 1/2/3 completion flags)
 * - Automatic invalidation on video ID change or age expiration
 * 
 * Usage:
 *   const cache = new ExtractionCache();
 *   
 *   // Store complete extraction
 *   cache.set('dQw4w9WgXcQ', metadata, { includeTranscript: false });
 *   
 *   // Retrieve with validation (Checkpoint 1)
 *   const cached = cache.get('dQw4w9WgXcQ', { includeTranscript: false });
 *   // Returns metadata if valid, null if stale/mismatch
 *   
 *   // Clear on navigation
 *   cache.clear();
 */

import {
  validateCachedVideoId,
  validateCacheAge,
  validateCacheOptions
} from './ValidationCheckpoints.js';

/**
 * ExtractionCache - In-memory metadata cache with validation
 */
class ExtractionCache {
  constructor() {
    /**
     * Cache storage: Map<cacheKey, cacheEntry>
     * 
     * cacheKey format: "{videoId}-transcript:{bool}-chapters:{bool}"
     * cacheEntry: {
     *   cacheKey: string,
     *   videoId: string,
     *   metadata: VideoMetadata,
     *   timestamp: number,
     *   extractionProgress: {
     *     visibleFieldsComplete: boolean,
     *     hiddenFieldsComplete: boolean,
     *     backgroundFieldsComplete: boolean
     *   },
     *   extractionOptions: {
     *     includeTranscript: boolean,
     *     includeChapters: boolean
     *   }
     * }
     */
    this.cache = new Map();
    
    // Statistics for debugging
    this.stats = {
      hits: 0,
      misses: 0,
      invalidations: 0
    };
  }

  /**
   * Build cache key from video ID and extraction options
   * 
   * @param {string} videoId - YouTube video ID (11 chars)
   * @param {Object} options - Extraction options
   * @param {boolean} options.includeTranscript - Include transcript data
   * @param {boolean} options.includeChapters - Include chapter timestamps
   * @returns {string} Cache key
   */
  buildCacheKey(videoId, options = {}) {
    const includeTranscript = options.includeTranscript || false;
    const includeChapters = options.includeChapters || false;
    
    return `${videoId}-transcript:${includeTranscript}-chapters:${includeChapters}`;
  }

  /**
   * Store metadata in cache with progress tracking
   * 
   * @param {string} videoId - YouTube video ID
   * @param {Object} metadata - Extracted VideoMetadata object
   * @param {Object} options - Extraction options used
   * @param {Object} progress - Extraction progress flags
   * @param {boolean} progress.visibleFieldsComplete - Priority 1 done
   * @param {boolean} progress.hiddenFieldsComplete - Priority 2 done
   * @param {boolean} progress.backgroundFieldsComplete - Priority 3 done
   */
  set(videoId, metadata, options = {}, progress = null) {
    const cacheKey = this.buildCacheKey(videoId, options);
    
    // Default progress: assume all priorities complete if not specified
    const extractionProgress = progress || {
      visibleFieldsComplete: true,
      hiddenFieldsComplete: true,
      backgroundFieldsComplete: true
    };
    
    const cacheEntry = {
      cacheKey,
      videoId,
      metadata,
      timestamp: Date.now(),
      extractionProgress,
      extractionOptions: {
        includeTranscript: options.includeTranscript || false,
        includeChapters: options.includeChapters || false
      }
    };
    
    this.cache.set(cacheKey, cacheEntry);
    
    console.log(
      `[ExtractionCache] Stored metadata for ${videoId}\n` +
      `  Cache key: ${cacheKey}\n` +
      `  Progress: P1=${extractionProgress.visibleFieldsComplete}, ` +
      `P2=${extractionProgress.hiddenFieldsComplete}, ` +
      `P3=${extractionProgress.backgroundFieldsComplete}`
    );
  }

  /**
   * Retrieve metadata from cache with Checkpoint 1 validation
   * 
   * Validates:
   * - Video ID matches current video (prevents wrong-video data)
   * - Cache age < 5 minutes (prevents stale data)
   * - Extraction options match request (prevents incomplete data)
   * 
   * @param {string} videoId - Current YouTube video ID
   * @param {Object} options - Current extraction options
   * @returns {Object|null} Cached metadata if valid, null if stale/invalid
   */
  get(videoId, options = {}) {
    const cacheKey = this.buildCacheKey(videoId, options);
    const cacheEntry = this.cache.get(cacheKey);
    
    // Cache miss
    if (!cacheEntry) {
      console.log(`[ExtractionCache] Cache miss for ${videoId}`);
      this.stats.misses++;
      return null;
    }
    
    // [CHECKPOINT 1: Post-Cache] Validate cached video ID
    const videoIdValid = validateCachedVideoId(cacheEntry, videoId);
    if (!videoIdValid) {
      console.warn(
        `[ExtractionCache] Video ID mismatch - invalidating cache\n` +
        `  Cached: ${cacheEntry.videoId}\n` +
        `  Current: ${videoId}`
      );
      this.cache.delete(cacheKey);
      this.stats.invalidations++;
      return null;
    }
    
    // Validate cache age
    const ageValid = validateCacheAge(cacheEntry);
    if (!ageValid) {
      console.warn(`[ExtractionCache] Cache expired - invalidating`);
      this.cache.delete(cacheKey);
      this.stats.invalidations++;
      return null;
    }
    
    // Validate extraction options match
    const optionsValid = validateCacheOptions(cacheEntry, options);
    if (!optionsValid) {
      console.log(
        `[ExtractionCache] Options mismatch - cache miss\n` +
        `  Requested different extraction options`
      );
      this.stats.misses++;
      return null;
    }
    
    // Cache hit - all validations passed
    console.log(
      `[ExtractionCache] ✓ Cache hit for ${videoId}\n` +
      `  Age: ${Math.floor((Date.now() - cacheEntry.timestamp) / 1000)}s\n` +
      `  Progress: P1=${cacheEntry.extractionProgress.visibleFieldsComplete}, ` +
      `P2=${cacheEntry.extractionProgress.hiddenFieldsComplete}, ` +
      `P3=${cacheEntry.extractionProgress.backgroundFieldsComplete}`
    );
    
    this.stats.hits++;
    return cacheEntry.metadata;
  }

  /**
   * Update extraction progress for cached entry
   * 
   * Used during progressive extraction to track which priorities are complete.
   * Allows UI to use partial cache while later priorities are still loading.
   * 
   * @param {string} videoId - YouTube video ID
   * @param {Object} options - Extraction options
   * @param {Object} progress - Updated progress flags
   */
  updateProgress(videoId, options = {}, progress = {}) {
    const cacheKey = this.buildCacheKey(videoId, options);
    const cacheEntry = this.cache.get(cacheKey);
    
    if (!cacheEntry) {
      console.warn(`[ExtractionCache] Cannot update progress - entry not found: ${cacheKey}`);
      return;
    }
    
    // Merge progress updates
    cacheEntry.extractionProgress = {
      ...cacheEntry.extractionProgress,
      ...progress
    };
    
    console.log(
      `[ExtractionCache] Updated progress for ${videoId}\n` +
      `  P1=${cacheEntry.extractionProgress.visibleFieldsComplete}, ` +
      `P2=${cacheEntry.extractionProgress.hiddenFieldsComplete}, ` +
      `P3=${cacheEntry.extractionProgress.backgroundFieldsComplete}`
    );
  }

  /**
   * Check if specific priority level is complete in cache
   * 
   * @param {string} videoId - YouTube video ID
   * @param {Object} options - Extraction options
   * @param {number} priority - Priority level (1, 2, or 3)
   * @returns {boolean} True if priority is complete
   */
  isPriorityComplete(videoId, options = {}, priority = 1) {
    const cacheKey = this.buildCacheKey(videoId, options);
    const cacheEntry = this.cache.get(cacheKey);
    
    if (!cacheEntry) return false;
    
    const progress = cacheEntry.extractionProgress;
    
    switch (priority) {
      case 1:
        return progress.visibleFieldsComplete;
      case 2:
        return progress.visibleFieldsComplete && progress.hiddenFieldsComplete;
      case 3:
        return progress.visibleFieldsComplete && 
               progress.hiddenFieldsComplete && 
               progress.backgroundFieldsComplete;
      default:
        return false;
    }
  }

  /**
   * Clear all cache entries
   * 
   * Called on:
   * - Video ID change (SPA navigation)
   * - Manual cache clear
   * - Extension shutdown
   */
  clear() {
    const size = this.cache.size;
    this.cache.clear();
    console.log(`[ExtractionCache] Cleared ${size} cache entries`);
  }

  /**
   * Clear cache for specific video ID (all option combinations)
   * 
   * @param {string} videoId - YouTube video ID to clear
   */
  clearVideo(videoId) {
    let cleared = 0;
    
    // Find all cache keys for this video ID
    for (const [cacheKey, cacheEntry] of this.cache.entries()) {
      if (cacheEntry.videoId === videoId) {
        this.cache.delete(cacheKey);
        cleared++;
      }
    }
    
    if (cleared > 0) {
      console.log(`[ExtractionCache] Cleared ${cleared} cache entries for video ${videoId}`);
    }
  }

  /**
   * Get cache statistics for debugging
   * 
   * @returns {Object} Cache stats (hits, misses, invalidations, size)
   */
  getStats() {
    return {
      ...this.stats,
      size: this.cache.size,
      hitRate: this.stats.hits + this.stats.misses > 0 
        ? (this.stats.hits / (this.stats.hits + this.stats.misses) * 100).toFixed(1) + '%'
        : '0%'
    };
  }

  /**
   * Log cache statistics to console
   */
  logStats() {
    const stats = this.getStats();
    console.log(
      `[ExtractionCache] Statistics:\n` +
      `  Hits: ${stats.hits}\n` +
      `  Misses: ${stats.misses}\n` +
      `  Invalidations: ${stats.invalidations}\n` +
      `  Size: ${stats.size} entries\n` +
      `  Hit Rate: ${stats.hitRate}`
    );
  }
}

// Export as default for class instantiation + named for testing
export default ExtractionCache;
export { ExtractionCache };
