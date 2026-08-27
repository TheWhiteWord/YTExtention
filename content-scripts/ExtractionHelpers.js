/**
 * ExtractionHelpers.js - Utility functions for YouTubeExtractor
 * 
 * Purpose: Centralize common extraction patterns to reduce code duplication
 * Created for: T044 - Remove code duplication and refactor
 */

'use strict';

/**
 * Common extraction method markers
 */
export const ExtractionMethods = {
  PLAYER_RESPONSE: 'ytInitialPlayerResponse',
  META_TAGS: 'metaTags',
  DOM: 'DOM'
};

/**
 * Generate current timestamp for extraction metadata
 * @returns {string} ISO 8601 timestamp
 */
export function getCurrentTimestamp() {
  return new Date().toISOString();
}

/**
 * Create extraction metadata object
 * @param {string} method - Extraction method used
 * @param {number} priority - Extraction priority level (1-3)
 * @returns {Object} Metadata object
 */
export function createExtractionMetadata(method, priority = null) {
  const metadata = {
    extractionMethod: method,
    extractedAt: getCurrentTimestamp()
  };
  
  if (priority !== null) {
    metadata.extractionPriority = priority;
  }
  
  return metadata;
}

/**
 * Validate player response data structure
 * @param {Object} data - Player response object
 * @returns {boolean} True if valid
 */
export function hasValidPlayerResponse(data) {
  return !!(data && data.videoDetails);
}

/**
 * Extract meta tag content by property or name
 * @param {string} property - Meta tag property or name
 * @returns {string|null} Meta tag content or null
 */
export function getMetaContent(property) {
  const meta = document.querySelector(`meta[property="${property}"]`) ||
               document.querySelector(`meta[name="${property}"]`);
  return meta?.getAttribute('content');
}

/**
 * Safe JSON path access with fallback
 * @param {Object} obj - Object to traverse
 * @param {string} path - Dot-separated path (e.g., 'a.b.c')
 * @param {*} defaultValue - Default value if path not found
 * @returns {*} Value at path or default
 */
export function safePath(obj, path, defaultValue = null) {
  const keys = path.split('.');
  let current = obj;
  
  for (const key of keys) {
    if (current == null || typeof current !== 'object') {
      return defaultValue;
    }
    current = current[key];
  }
  
  return current !== undefined ? current : defaultValue;
}

/**
 * Create Priority 1 field subset
 * @param {Object} metadata - Full metadata object
 * @returns {Object} Priority 1 fields only
 */
export function extractPriority1Fields(metadata) {
  return {
    youtubeId: metadata.youtubeId,
    title: metadata.title,
    channelTitle: metadata.channelTitle,
    thumbnailUrl: metadata.thumbnailUrl,
    extractionMethod: metadata.extractionMethod
  };
}

/**
 * Create Priority 2 field subset (includes Priority 1)
 * @param {Object} metadata - Full metadata object
 * @returns {Object} Priority 1 + Priority 2 fields
 */
export function extractPriority2Fields(metadata) {
  return {
    youtubeId: metadata.youtubeId,
    title: metadata.title,
    channelTitle: metadata.channelTitle,
    thumbnailUrl: metadata.thumbnailUrl,
    description: metadata.description,
    durationSeconds: metadata.durationSeconds,
    publishedAt: metadata.publishedAt,
    channelId: metadata.channelId,
    extractionMethod: metadata.extractionMethod
  };
}

/**
 * Log extraction method with consistent formatting
 * @param {string} method - Extraction method name
 * @param {boolean} success - Whether extraction succeeded
 */
export function logExtractionMethod(method, success = true) {
  const icon = success ? '✅' : '⚠️';
  console.log(`[YTExtension] ${icon} Extracted via ${method}`);
}

/**
 * Log priority extraction with consistent formatting
 * @param {number} priority - Priority level (1-3)
 * @param {boolean} success - Whether extraction succeeded
 * @param {string} message - Optional additional message
 */
export function logPriorityExtraction(priority, success = true, message = '') {
  const icon = success ? '✅' : '⚠️';
  const fullMessage = message ? `: ${message}` : '';
  console.log(`[Priority ${priority}] ${icon} ${fullMessage || (success ? 'Complete' : 'Failed')}`);
}

/**
 * Canonical, always-valid YouTube still URL for a video id.
 * Uses hqdefault, which exists for EVERY uploaded video (maxresdefault 404s on
 * non-HD uploads and renders as YouTube's gray placeholder). The thumbnail is a
 * deterministic function of the video ID — derive it rather than scrape it.
 * @param {string} videoId - 11-char YouTube video id
 * @returns {string} `https://i.ytimg.com/vi/<id>/hqdefault.jpg`
 */
export function buildThumbnailUrl(videoId) {
  // hqdefault exists for EVERY uploaded video — unlike maxresdefault, which 404s
  // for non-HD uploads and renders as YouTube's gray placeholder. The thumbnail
  // is a deterministic function of the video ID, so we derive it rather than
  // scrape it (og:image/video.poster lag on SPA nav; playerResponse thumbs 404).
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

/**
 * Normalize a thumbnail URL to a usable still, or return null if it cannot be
 * trusted. Replaces the brittle `url.includes(videoId)` gate that rejected valid
 * CDN URLs (e.g. yt3.ggpht.com, vi.webp hosts) whose URL form does not contain
 * the raw 11-char id.
 *
 * - Null/empty -> null (let caller fall back to buildThumbnailUrl).
 * - Known YouTube thumbnail hosts -> returned as-is (most-specific size wins).
 * - Anything else (unknown/3rd-party host) -> null (caller builds canonical URL).
 *
 * @param {string|null|undefined} url
 * @param {string} [videoId] - optional, unused for validation (host-based)
 * @returns {string|null}
 */
export function normalizeThumbnailUrl(url) {
  if (!url || typeof url !== 'string') return null;
  // Accept the canonical i.ytimg.com/vi/<id>/ form and any *.ggpht.com host
  // (yt3.ggpht.com, etc.) — both are YouTube-owned still CDNs.
  if (/^https:\/\/i\.ytimg\.com\/vi\//.test(url)) return url;
  if (/^https:\/\/.+\.ggpht\.com\//.test(url)) return url;
  return null;
}
