/**
 * ValidationCheckpoints.js
 * 
 * Video ID validation utilities for two-point checkpoint system.
 * Implements Checkpoint 1 (cache validation) and Checkpoint 2 (mid-extraction validation)
 * to prevent wrong-video data from being saved during SPA navigation.
 * 
 * Based on data-model.md Two-Point Verification Architecture:
 * - Checkpoint 1: Validate cached video ID matches current video ID (post-cache lookup)
 * - Checkpoint 2: Validate extracted video ID matches expected ID (post-Priority 1 extraction)
 * 
 * Usage:
 *   // Checkpoint 1: After cache lookup
 *   if (!validateCachedVideoId(cache, currentVideoId)) {
 *     cache.clear(); // Invalidate stale cache
 *     // Trigger fresh extraction
 *   }
 * 
 *   // Checkpoint 2: After Priority 1 extraction
 *   if (!validateExtractedVideoId(extracted, expectedVideoId)) {
 *     // Abort extraction, clear cache, trigger retry after debounce
 *   }
 */

/**
 * Checkpoint 1: Validate cached video ID matches current video ID
 * 
 * Prevents using stale cached data when user navigates to a different video.
 * Called after cache lookup but before using cached metadata.
 * 
 * @param {Object} cache - Cache entry object with videoId field
 * @param {string} currentVideoId - Current video ID from URL
 * @returns {boolean} True if cache is valid, false if stale (triggers cache invalidation)
 */
function validateCachedVideoId(cache, currentVideoId) {
  // Cache entry must exist
  if (!cache || typeof cache !== 'object') {
    console.log('[Checkpoint 1] No cache entry - fresh extraction required');
    return false;
  }
  
  // Cache must have videoId field
  if (!cache.videoId) {
    console.warn('[Checkpoint 1] Cache entry missing videoId field - invalidating cache');
    return false;
  }
  
  // Current video ID must be valid
  if (!currentVideoId || typeof currentVideoId !== 'string') {
    console.warn('[Checkpoint 1] Invalid current video ID:', currentVideoId);
    return false;
  }
  
  // Video IDs must match exactly
  const isValid = cache.videoId === currentVideoId;
  
  if (!isValid) {
    console.warn(
      `[Checkpoint 1] Video ID mismatch detected - invalidating cache\n` +
      `  Cached: ${cache.videoId}\n` +
      `  Current: ${currentVideoId}`
    );
  } else {
    console.log(`[Checkpoint 1] ✓ Cache valid for video ${currentVideoId}`);
  }
  
  return isValid;
}

/**
 * Checkpoint 2: Validate extracted video ID matches expected ID
 * 
 * Prevents saving wrong-video data when user navigates during extraction.
 * Called after Priority 1 extraction (which includes videoId) but before continuing with Priority 2+3.
 * 
 * @param {Object} extracted - Extracted metadata object (at least Priority 1 fields)
 * @param {string} expectedVideoId - Expected video ID from URL when extraction started
 * @returns {boolean} True if extraction is valid, false if stale (triggers extraction abort)
 */
function validateExtractedVideoId(extracted, expectedVideoId) {
  // Extracted metadata must exist
  if (!extracted || typeof extracted !== 'object') {
    console.warn('[Checkpoint 2] No extracted metadata - extraction failed');
    return false;
  }
  
  // Extracted metadata must have youtubeId field (Priority 1 field)
  if (!extracted.youtubeId) {
    console.warn('[Checkpoint 2] Extracted metadata missing youtubeId field - extraction incomplete');
    return false;
  }
  
  // Expected video ID must be valid
  if (!expectedVideoId || typeof expectedVideoId !== 'string') {
    console.warn('[Checkpoint 2] Invalid expected video ID:', expectedVideoId);
    return false;
  }
  
  // Video IDs must match exactly
  const isValid = extracted.youtubeId === expectedVideoId;
  
  if (!isValid) {
    console.warn(
      `[Checkpoint 2] Video ID mismatch during extraction - aborting stale extraction\n` +
      `  Extracted: ${extracted.youtubeId}\n` +
      `  Expected: ${expectedVideoId}\n` +
      `  Likely cause: User navigated to different video during Priority 1 extraction`
    );
  } else {
    console.log(`[Checkpoint 2] ✓ Extraction valid for video ${expectedVideoId}`);
  }
  
  return isValid;
}

/**
 * Validate cache age to detect stale entries
 * 
 * Cache entries older than 5 minutes are considered stale and should be invalidated.
 * This prevents using outdated metadata if YouTube updates the video (e.g., title change, view count).
 * 
 * @param {Object} cache - Cache entry object with timestamp field
 * @param {number} maxAgeMs - Maximum cache age in milliseconds (default: 5 minutes)
 * @returns {boolean} True if cache is fresh, false if stale
 */
function validateCacheAge(cache, maxAgeMs = 5 * 60 * 1000) {
  // Cache entry must exist
  if (!cache || typeof cache !== 'object') {
    return false;
  }
  
  // Cache must have timestamp field
  if (!cache.timestamp || typeof cache.timestamp !== 'number') {
    console.warn('[Cache Age] Cache entry missing timestamp field - invalidating cache');
    return false;
  }
  
  // Calculate age
  const ageMs = Date.now() - cache.timestamp;
  const isValid = ageMs <= maxAgeMs;
  
  if (!isValid) {
    const ageMinutes = Math.floor(ageMs / 60000);
    console.warn(
      `[Cache Age] Cache expired - age ${ageMinutes} minutes exceeds maximum ${Math.floor(maxAgeMs / 60000)} minutes`
    );
  }
  
  return isValid;
}

/**
 * Validate cache options match current extraction request
 * 
 * Cache key includes extraction options (transcript, chapters).
 * This ensures we don't use cached data that was extracted with different options.
 * 
 * @param {Object} cache - Cache entry with extractionOptions field
 * @param {Object} requestedOptions - Current extraction options
 * @returns {boolean} True if options match, false otherwise
 */
function validateCacheOptions(cache, requestedOptions = {}) {
  // Cache entry must exist
  if (!cache || typeof cache !== 'object') {
    return false;
  }
  
  // Cache must have extractionOptions field
  if (!cache.extractionOptions || typeof cache.extractionOptions !== 'object') {
    console.warn('[Cache Options] Cache entry missing extractionOptions field');
    return false;
  }
  
  const cachedOptions = cache.extractionOptions;
  
  // Compare relevant options
  const includeTranscript = requestedOptions.includeTranscript || false;
  const includeChapters = requestedOptions.includeChapters || false;
  
  const transcriptMatches = cachedOptions.includeTranscript === includeTranscript;
  const chaptersMatch = cachedOptions.includeChapters === includeChapters;
  
  const isValid = transcriptMatches && chaptersMatch;
  
  if (!isValid) {
    console.log(
      `[Cache Options] Cache options mismatch\n` +
      `  Cached: transcript=${cachedOptions.includeTranscript}, chapters=${cachedOptions.includeChapters}\n` +
      `  Requested: transcript=${includeTranscript}, chapters=${includeChapters}`
    );
  }
  
  return isValid;
}

/**
 * Complete cache validation (combines video ID, age, and options checks)
 * 
 * @param {Object} cache - Cache entry to validate
 * @param {string} currentVideoId - Current video ID from URL
 * @param {Object} requestedOptions - Current extraction options
 * @returns {boolean} True if cache is completely valid, false otherwise
 */
function validateCache(cache, currentVideoId, requestedOptions = {}) {
  // Check all validation criteria
  const videoIdValid = validateCachedVideoId(cache, currentVideoId);
  const ageValid = validateCacheAge(cache);
  const optionsValid = validateCacheOptions(cache, requestedOptions);
  
  return videoIdValid && ageValid && optionsValid;
}

// Export validation functions (ES6 exports for Chrome Extension + Node.js test compatibility)
export {
  validateCachedVideoId,
  validateExtractedVideoId,
  validateCacheAge,
  validateCacheOptions,
  validateCache
};
