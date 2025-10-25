/**
 * ExtractionPriority.js
 * 
 * Defines priority levels and field groupings for progressive YouTube metadata extraction.
 * Implements three-tier priority queue to optimize UI responsiveness:
 * - Priority 1 (Visible): Fields needed for immediate UI rendering (< 100ms target)
 * - Priority 2 (Hidden Critical): Fields needed before save (< 500ms target)
 * - Priority 3 (Background): Nice-to-have fields that can load asynchronously (< 1000ms target)
 * 
 * Based on data-model.md Priority Queue Architecture
 */

/**
 * Priority 1: Visible Fields
 * These fields are displayed immediately in the Save Form Display header
 * Target extraction time: < 100ms (p95)
 */
const PRIORITY_1_FIELDS = [
  'youtubeId',      // Video identity (critical for checkpoint validation)
  'title',          // Shown in form header
  'channelTitle',   // Shown in Save Form Display
  'thumbnailUrl'    // Shown in preview image
];

/**
 * Priority 2: Hidden Critical Fields
 * These fields are needed for save functionality but not immediately visible
 * Target extraction time: < 500ms cumulative (p95)
 */
const PRIORITY_2_FIELDS = [
  'description',      // Full text (expandable section, must come from JSON not DOM)
  'durationSeconds',  // Video length metadata
  'publishedAt',      // Publication date
  'channelId'         // Channel reference (for future channel grouping)
];

/**
 * Priority 3: Background Non-Critical Fields
 * These fields enhance the experience but are not required for save
 * Can be extracted asynchronously without blocking the save button
 * Target extraction time: < 1000ms total (non-blocking)
 */
const PRIORITY_3_FIELDS = [
  'tags',       // Video keywords (AI can generate if missing)
  'category',   // Video category (AI can generate if missing)
  'viewCount'   // Statistics (optional)
];

/**
 * Performance targets (milliseconds, p95 latency)
 */
const PERFORMANCE_TARGETS = {
  PRIORITY_1: 100,    // Visible fields: form becomes interactive
  PRIORITY_2: 500,    // Hidden critical: save button enabled
  PRIORITY_3: 1000,   // Background: stats visible (non-blocking)
  MODAL_OPEN: 100,    // Final Review Modal open (using cached data)
  DB_WRITE: 100       // Database write operation
};

/**
 * All metadata fields in extraction order
 * Used for validation and completeness checks
 */
const ALL_METADATA_FIELDS = [
  ...PRIORITY_1_FIELDS,
  ...PRIORITY_2_FIELDS,
  ...PRIORITY_3_FIELDS,
  // Metadata fields (not extracted from video, added during extraction)
  'extractionMethod',
  'extractedAt',
  'canonicalUrl',
  'extractionPriority'
];

/**
 * Critical fields that MUST be present for a valid extraction
 * Extraction fails if any of these are missing or empty
 */
const CRITICAL_FIELDS = [
  'youtubeId',
  'title',
  'channelTitle',
  'thumbnailUrl'
];

/**
 * Check if a field belongs to a specific priority level
 * @param {string} fieldName - Field name to check
 * @param {number} priority - Priority level (1, 2, or 3)
 * @returns {boolean} True if field belongs to the priority level
 */
function isFieldInPriority(fieldName, priority) {
  switch (priority) {
    case 1:
      return PRIORITY_1_FIELDS.includes(fieldName);
    case 2:
      return PRIORITY_2_FIELDS.includes(fieldName);
    case 3:
      return PRIORITY_3_FIELDS.includes(fieldName);
    default:
      return false;
  }
}

/**
 * Get all fields for a specific priority level
 * @param {number} priority - Priority level (1, 2, or 3)
 * @returns {string[]} Array of field names
 */
function getFieldsForPriority(priority) {
  switch (priority) {
    case 1:
      return [...PRIORITY_1_FIELDS];
    case 2:
      return [...PRIORITY_2_FIELDS];
    case 3:
      return [...PRIORITY_3_FIELDS];
    default:
      return [];
  }
}

/**
 * Get fields up to and including a specific priority level
 * @param {number} maxPriority - Maximum priority level (1, 2, or 3)
 * @returns {string[]} Array of field names
 */
function getFieldsUpToPriority(maxPriority) {
  const fields = [...PRIORITY_1_FIELDS];
  
  if (maxPriority >= 2) {
    fields.push(...PRIORITY_2_FIELDS);
  }
  
  if (maxPriority >= 3) {
    fields.push(...PRIORITY_3_FIELDS);
  }
  
  return fields;
}

/**
 * Determine the priority level of a field
 * @param {string} fieldName - Field name to check
 * @returns {number} Priority level (1, 2, 3) or 0 if not a priority field
 */
function getFieldPriority(fieldName) {
  if (PRIORITY_1_FIELDS.includes(fieldName)) return 1;
  if (PRIORITY_2_FIELDS.includes(fieldName)) return 2;
  if (PRIORITY_3_FIELDS.includes(fieldName)) return 3;
  return 0;
}

/**
 * Check if a metadata object has all fields for a priority level
 * @param {Object} metadata - Metadata object to check
 * @param {number} priority - Priority level (1, 2, or 3)
 * @returns {boolean} True if all fields for the priority are present
 */
function hasCompletePriority(metadata, priority) {
  if (!metadata) return false;
  
  const fields = getFieldsForPriority(priority);
  return fields.every(field => {
    const value = metadata[field];
    // Allow null/undefined for non-critical Priority 3 fields
    if (priority === 3 && !CRITICAL_FIELDS.includes(field)) {
      return true;
    }
    // For critical fields, must be present and non-empty
    return value !== null && value !== undefined && value !== '';
  });
}

/**
 * Validate that critical fields are present and valid
 * @param {Object} metadata - Metadata object to validate
 * @returns {boolean} True if all critical fields are valid
 */
function hasValidCriticalFields(metadata) {
  if (!metadata) return false;
  
  return CRITICAL_FIELDS.every(field => {
    const value = metadata[field];
    
    // Must be present and non-empty
    if (value === null || value === undefined || value === '') {
      return false;
    }
    
    // Special validation for specific fields
    if (field === 'youtubeId') {
      // Must be 11 characters (YouTube video ID format)
      return typeof value === 'string' && /^[A-Za-z0-9_-]{11}$/.test(value);
    }
    
    if (field === 'thumbnailUrl') {
      // Must be a valid URL
      return typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://'));
    }
    
    return true;
  });
}

// Export constants and utilities (ES6 exports for Chrome Extension + Node.js test compatibility)
export {
  PRIORITY_1_FIELDS,
  PRIORITY_2_FIELDS,
  PRIORITY_3_FIELDS,
  PERFORMANCE_TARGETS,
  ALL_METADATA_FIELDS,
  CRITICAL_FIELDS,
  isFieldInPriority,
  getFieldsForPriority,
  getFieldsUpToPriority,
  getFieldPriority,
  hasCompletePriority,
  hasValidCriticalFields
};
