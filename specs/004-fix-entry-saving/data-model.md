# Data Model: Save Workflow Data Transformation

**Feature**: 004-fix-entry-saving  
**Date**: 2025-10-21

## Overview

This document defines the data structures and transformations needed to fix the save workflow. The core issue is that `background.js` creates VideoEntry objects directly instead of using `VideoEntryRepository.create()`, resulting in schema mismatches. The fix introduces a transformation layer that maps preview modal output to repository input format.

## Data Flow

```
┌─────────────────┐
│  PreviewModal   │ ← User fills form, AI generates insights
│    .getData()   │
└────────┬────────┘
         │ PreviewData (field names: id, channel, collection)
         ↓
┌─────────────────┐
│  Transformer    │ ← Maps field names, structures nested objects
│   .transform()  │
└────────┬────────┘
         │ RepositoryInput (field names: youtubeId, channelTitle, collections[])
         ↓
┌─────────────────┐
│   Validator     │ ← Checks all required v3 fields present
│  .validate()    │
└────────┬────────┘
         │ Validated input (ready for repository)
         ↓
┌─────────────────┐
│ VideoEntryRepo  │ ← Converts category/tag names → IDs
│    .create()    │
└────────┬────────┘
         │ VideoEntry (v3 schema with IDs)
         ↓
┌─────────────────┐
│   IndexedDB     │ ← Persisted with all fields correctly
│  videoEntries   │
└─────────────────┘
```

## Entity: PreviewData (Input from PreviewModal)

Data structure returned by `PreviewModal.getData()` - this is what sidepanel.js sends to background.js.

```javascript
{
  // Metadata section (from YouTube extraction)
  metadata: {
    youtubeId: string,           // ✅ Correct field name
    title: string,
    channelTitle: string,        // ✅ Correct field name
    description: string,
    publishedAt: string,         // ISO 8601
    duration: number,            // ❌ Should be durationSeconds
    thumbnailUrl: string,        // ✅ Correct field name
    canonicalUrl: string,        // ✅ Correct field name
    viewCount: number | null
  },
  
  // AI-generated insights
  aiInsights: {
    summary: string | null,
    suggestedCategory: string | null,    // Category NAME (not ID)
    generatedTags: string[],             // Tag NAMES (not IDs)
    confidence: number,
    processingStatus: string,
    generatedAt: string | null
  } | null,
  
  // User inputs from form
  userInputs: {
    collections: string[],       // ✅ Already array of collection IDs
    tags: string[],              // Tag NAMES (not IDs)
    notes: string,
    naturalLanguageInput: string,
    findConnections: boolean
  },
  
  // Validation state
  validation: {
    isValid: boolean,
    errors: Array<{field: string, message: string}>,
    isDuplicate: boolean
  },
  
  // Optional: for editing existing entries
  videoEntryId?: string
}
```

**Current Issues**:
- ❌ `metadata.duration` should be `durationSeconds` for v3 schema
- ⚠️ AI insights can be null (Ollama offline), need to handle gracefully
- ⚠️ Category and tags are NAMES, need conversion to IDs

**Validation Rules**:
- `metadata.youtubeId` must match pattern `^[a-zA-Z0-9_-]{11}$`
- `userInputs.collections` must have at least 1 element
- `userInputs.tags` each tag max 50 chars, max 20 tags total
- `userInputs.notes` max 10,000 chars

## Entity: RepositoryInput (Transformed for VideoEntryRepository.create())

Data structure that VideoEntryRepository.create() expects. This is the output of the transformation layer.

```javascript
{
  // === CORE IDENTIFIERS ===
  youtubeId: string,              // From metadata.youtubeId
  canonicalUrl: string,           // From metadata.canonicalUrl
  
  // === METADATA (with correct field names) ===
  title: string,                  // From metadata.title
  channelTitle: string,           // From metadata.channelTitle
  description: string,            // From metadata.description
  publishedAt: string,            // From metadata.publishedAt
  durationSeconds: number,        // From metadata.duration (RENAMED)
  thumbnailUrl: string,           // From metadata.thumbnailUrl
  
  // === USER INPUTS ===
  collections: string[],          // From userInputs.collections
  tags: string[],                 // Tag NAMES from userInputs.tags
  notes: string,                  // From userInputs.notes
  
  // === AI INSIGHTS (if available) ===
  aiInsights: {
    summary: string | null,               // From aiInsights.summary
    suggestedCategory: string | null,     // Category NAME from aiInsights.suggestedCategory
    generatedTags: string[],              // Tag NAMES from aiInsights.generatedTags
    directionalSummaries: {               // Initialize all to null
      technical: null,
      educational: null,
      business: null,
      research: null,
      personal: null,
      creative: null
    },
    confidence: number,                   // From aiInsights.confidence
    processingStatus: string,             // From aiInsights.processingStatus
    lastProcessed: string | null,         // From aiInsights.generatedAt
    ollamaModel: string | null,           // Not in preview, will be null
    promptVersion: string | null,         // Not in preview, will be null
    errorMessage: string | null           // Initialize to null
  } | {
    // If AI insights not available (Ollama offline)
    summary: null,
    suggestedCategory: null,
    generatedTags: [],
    directionalSummaries: {
      technical: null,
      educational: null,
      business: null,
      research: null,
      personal: null,
      creative: null
    },
    confidence: 0,
    processingStatus: 'offline',
    lastProcessed: null,
    ollamaModel: null,
    promptVersion: null,
    errorMessage: null
  },
  
  // === OPTIONAL (for editing existing entries) ===
  bookmarked: boolean              // From preview if editing
}
```

**Key Transformations**:
1. **Field Renaming**: `duration` → `durationSeconds`
2. **AI Insights Structure**: Add directionalSummaries{}, errorMessage, ollamaModel, promptVersion
3. **Null Handling**: If aiInsights is null in preview, create offline structure
4. **Pass-Through**: Collections, notes, canonicalUrl unchanged
5. **Name Preservation**: Category and tags stay as NAMES (repository converts to IDs)

**Validation After Transformation**:
- All required v3 fields must be present (no undefined)
- Field types must match schema (strings, numbers, arrays)
- Nested objects properly structured
- Arrays have correct element types

## Entity: VideoEntry (Final Persisted Structure - v3 Schema)

This is what gets stored in IndexedDB after VideoEntryRepository.create() processes the input.

```javascript
{
  // === PRIMARY KEY ===
  videoEntryId: string,           // UUID v4, generated by repository
  
  // === IMMUTABLE METADATA ===
  youtubeId: string,              // Unique index
  canonicalUrl: string,
  url: string,                    // Alias = canonicalUrl
  title: string,
  channelTitle: string,
  channel: string,                // Alias = channelTitle
  description: string,
  publishedAt: string,
  publishDate: string,            // Alias = publishedAt
  durationSeconds: number,
  duration: number,               // Alias = durationSeconds
  thumbnailUrl: string,
  thumbnail: string,              // Alias = thumbnailUrl
  
  // === USER DATA ===
  collections: string[],          // Collection IDs (multi-entry index)
  tags: string[],                 // Tag IDs (repository converted names → IDs)
  notes: string,
  
  // === WATCH TRACKING ===
  watchStatus: 'unwatched' | 'in-progress' | 'watched',
  watchPercent: number,           // 0-100
  lastWatchedAt: string | null,
  
  // === AI INSIGHTS ===
  aiInsights: {
    summary: string | null,
    suggestedCategory: string | null,     // Category ID (repository converted name → ID)
    generatedTags: string[],              // Tag IDs (repository converted names → IDs)
    directionalSummaries: {
      technical: string | null,
      educational: string | null,
      business: string | null,
      research: string | null,
      personal: string | null,
      creative: string | null
    },
    confidence: number,                   // 0.0-1.0
    processingStatus: 'offline' | 'pending' | 'processing' | 'complete' | 'error',
    lastProcessed: string | null,
    ollamaModel: string | null,
    promptVersion: string | null,
    errorMessage: string | null
  },
  
  // === CONNECTIONS ===
  connections: {
    relatedVideos: Array<{
      videoEntryId: string,
      similarityScore: number,
      relationshipType: string
    }>,
    similarityScores: { [videoEntryId: string]: number },
    learningPath: {
      prerequisites: string[],
      nextSteps: string[]
    }
  },
  
  // === UI METADATA ===
  uiMetadata: {
    lastViewed: string | null,
    viewCount: number,
    searchKeywords: string[],
    bookmarked: boolean,
    editHistory: Array<{
      timestamp: string,
      field: string,
      oldValue: any,
      newValue: any
    }>
  },
  
  // === SYSTEM FIELDS ===
  insightBundleId: string | null,
  syncState: 'clean' | 'dirty',
  createdAt: string,              // ISO 8601
  updatedAt: string               // ISO 8601
}
```

**Key Repository Actions**:
1. Generates `videoEntryId` (UUID v4)
2. Converts user tag NAMES → tag IDs via TagRepository.getOrCreate()
3. Converts AI tag NAMES → tag IDs via TagRepository.getOrCreate()
4. Converts category NAME → category ID via CategoryRepository.getOrCreate()
5. Increments usage counts for all tags and category
6. Initializes watch status to 'unwatched'
7. Populates field aliases (url, channel, publishDate, duration, thumbnail)
8. Sets timestamps (createdAt, updatedAt)
9. Initializes empty structures (connections, uiMetadata, editHistory)

## Transformation Logic: PreviewDataTransformer

```javascript
class PreviewDataTransformer {
  /**
   * Transform PreviewModal data to VideoEntryRepository input format
   * @param {PreviewData} previewData - Data from PreviewModal.getData()
   * @returns {RepositoryInput} - Input for VideoEntryRepository.create()
   */
  transform(previewData) {
    // 1. Validate input
    if (!previewData?.metadata?.youtubeId) {
      throw new Error('Missing required field: youtubeId');
    }
    
    if (!previewData?.userInputs?.collections?.length) {
      throw new Error('Missing required field: collections');
    }
    
    // 2. Map metadata fields (rename duration → durationSeconds)
    const metadata = {
      youtubeId: previewData.metadata.youtubeId,
      canonicalUrl: previewData.metadata.canonicalUrl,
      title: previewData.metadata.title,
      channelTitle: previewData.metadata.channelTitle,
      description: previewData.metadata.description || '',
      publishedAt: previewData.metadata.publishedAt,
      durationSeconds: previewData.metadata.duration,  // RENAME
      thumbnailUrl: previewData.metadata.thumbnailUrl
    };
    
    // 3. Map user inputs (collections, tags, notes)
    const userInputs = {
      collections: previewData.userInputs.collections,
      tags: previewData.userInputs.tags || [],        // Tag NAMES
      notes: previewData.userInputs.notes || ''
    };
    
    // 4. Map AI insights (add missing v3 fields)
    let aiInsights;
    if (previewData.aiInsights && previewData.aiInsights.summary) {
      // AI insights available
      aiInsights = {
        summary: previewData.aiInsights.summary,
        suggestedCategory: previewData.aiInsights.suggestedCategory,  // NAME
        generatedTags: previewData.aiInsights.generatedTags || [],    // NAMES
        directionalSummaries: {
          technical: null,
          educational: null,
          business: null,
          research: null,
          personal: null,
          creative: null
        },
        confidence: previewData.aiInsights.confidence || 0,
        processingStatus: previewData.aiInsights.processingStatus || 'complete',
        lastProcessed: previewData.aiInsights.generatedAt || new Date().toISOString(),
        ollamaModel: null,      // Not in preview data
        promptVersion: null,    // Not in preview data
        errorMessage: null
      };
    } else {
      // AI insights not available (Ollama offline)
      aiInsights = {
        summary: null,
        suggestedCategory: null,
        generatedTags: [],
        directionalSummaries: {
          technical: null,
          educational: null,
          business: null,
          research: null,
          personal: null,
          creative: null
        },
        confidence: 0,
        processingStatus: 'offline',
        lastProcessed: null,
        ollamaModel: null,
        promptVersion: null,
        errorMessage: null
      };
    }
    
    // 5. Combine into repository input format
    return {
      ...metadata,
      ...userInputs,
      aiInsights
    };
  }
  
  /**
   * Validate transformed data against v3 schema requirements
   * @param {RepositoryInput} input - Transformed data
   * @returns {{isValid: boolean, errors: string[]}}
   */
  validate(input) {
    const errors = [];
    
    // Required fields check
    const required = [
      'youtubeId', 'canonicalUrl', 'title', 'channelTitle',
      'description', 'publishedAt', 'durationSeconds', 'thumbnailUrl',
      'collections', 'tags', 'notes', 'aiInsights'
    ];
    
    for (const field of required) {
      if (input[field] === undefined) {
        errors.push(`Missing required field: ${field}`);
      }
    }
    
    // Type checks
    if (typeof input.youtubeId !== 'string') {
      errors.push('youtubeId must be string');
    }
    
    if (!Array.isArray(input.collections) || input.collections.length === 0) {
      errors.push('collections must be non-empty array');
    }
    
    if (!Array.isArray(input.tags)) {
      errors.push('tags must be array');
    }
    
    if (typeof input.durationSeconds !== 'number') {
      errors.push('durationSeconds must be number');
    }
    
    // AI insights structure check
    if (input.aiInsights) {
      const aiRequired = [
        'summary', 'suggestedCategory', 'generatedTags',
        'directionalSummaries', 'confidence', 'processingStatus',
        'lastProcessed', 'ollamaModel', 'promptVersion', 'errorMessage'
      ];
      
      for (const field of aiRequired) {
        if (!(field in input.aiInsights)) {
          errors.push(`Missing aiInsights field: ${field}`);
        }
      }
      
      if (input.aiInsights.directionalSummaries) {
        const directions = ['technical', 'educational', 'business', 'research', 'personal', 'creative'];
        for (const dir of directions) {
          if (!(dir in input.aiInsights.directionalSummaries)) {
            errors.push(`Missing directionalSummaries.${dir}`);
          }
        }
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }
}
```

## Validation: SaveDataValidator

```javascript
class SaveDataValidator {
  /**
   * Validate PreviewModal output before transformation
   * @param {PreviewData} data - Preview modal data
   * @returns {{isValid: boolean, errors: string[]}}
   */
  validatePreviewData(data) {
    const errors = [];
    
    // Metadata validation
    if (!data?.metadata) {
      errors.push('Missing metadata object');
    } else {
      if (!data.metadata.youtubeId) {
        errors.push('Missing metadata.youtubeId');
      } else if (!/^[a-zA-Z0-9_-]{11}$/.test(data.metadata.youtubeId)) {
        errors.push('Invalid youtubeId format');
      }
      
      if (!data.metadata.title) {
        errors.push('Missing metadata.title');
      }
      
      if (!data.metadata.canonicalUrl) {
        errors.push('Missing metadata.canonicalUrl');
      }
    }
    
    // User inputs validation
    if (!data?.userInputs) {
      errors.push('Missing userInputs object');
    } else {
      if (!Array.isArray(data.userInputs.collections) || data.userInputs.collections.length === 0) {
        errors.push('collections must be non-empty array');
      }
      
      if (data.userInputs.tags && Array.isArray(data.userInputs.tags)) {
        if (data.userInputs.tags.length > 20) {
          errors.push('Too many tags (max 20)');
        }
        
        for (const tag of data.userInputs.tags) {
          if (tag.length > 50) {
            errors.push(`Tag too long (max 50 chars): "${tag}"`);
          }
        }
      }
      
      if (data.userInputs.notes && data.userInputs.notes.length > 10000) {
        errors.push('Notes too long (max 10,000 chars)');
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }
  
  /**
   * Validate saved entry matches expectations
   * @param {VideoEntry} entry - Saved entry from database
   * @param {PreviewData} originalData - Original preview data
   * @returns {{isValid: boolean, issues: string[]}}
   */
  async validateSavedEntry(entry, originalData) {
    const issues = [];
    
    // Check v3 schema field names
    if (!entry.videoEntryId) issues.push('Missing videoEntryId');
    if (!entry.youtubeId) issues.push('Missing youtubeId');
    if (!entry.durationSeconds) issues.push('Missing durationSeconds');
    if (!entry.channelTitle) issues.push('Missing channelTitle');
    
    // Check field aliases populated
    if (entry.url !== entry.canonicalUrl) issues.push('url alias not set correctly');
    if (entry.channel !== entry.channelTitle) issues.push('channel alias not set correctly');
    if (entry.duration !== entry.durationSeconds) issues.push('duration alias not set correctly');
    
    // Check category is ID not name
    if (entry.aiInsights?.suggestedCategory) {
      if (!entry.aiInsights.suggestedCategory.startsWith('cat_')) {
        issues.push('suggestedCategory should be ID (cat_xxx) not name');
      }
    }
    
    // Check tags are IDs not names
    if (entry.tags && entry.tags.length > 0) {
      for (const tag of entry.tags) {
        if (!tag.startsWith('tag_')) {
          issues.push(`Tag should be ID (tag_xxx) not name: "${tag}"`);
        }
      }
    }
    
    // Check collections array
    if (!Array.isArray(entry.collections)) {
      issues.push('collections should be array');
    } else if (entry.collections.length === 0) {
      issues.push('collections array is empty');
    }
    
    // Check required structures initialized
    if (!entry.connections) issues.push('Missing connections object');
    if (!entry.uiMetadata) issues.push('Missing uiMetadata object');
    if (!entry.aiInsights) issues.push('Missing aiInsights object');
    
    return {
      isValid: issues.length === 0,
      issues
    };
  }
}
```

## Summary

The data model defines three key structures:

1. **PreviewData**: What PreviewModal provides (has field naming issues)
2. **RepositoryInput**: What VideoEntryRepository.create() expects (v3 schema format)
3. **VideoEntry**: What gets stored in IndexedDB (v3 schema with IDs, aliases, full structure)

The transformation layer bridges #1 and #2, while validation ensures correctness at each stage. The repository handles #2 → #3 conversion (names to IDs, usage counts, initialization).
