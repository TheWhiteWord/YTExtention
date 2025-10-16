# Data Model: Video Entry Management System Refinement

**Feature**: 003-update-the-video  
**Date**: 2025-10-16

## Overview

This document defines the data structures for enhanced video entry management with AI-powered insights, supporting basic manual entry creation (Tier 1), AI-enhanced processing (Tier 2), and advanced connection discovery (Tier 3). All entities stored in IndexedDB with vanilla JavaScript access patterns.

## Core Entities

### VideoEntry (Enhanced)

Primary entity representing a saved YouTube video with both immutable platform metadata and mutable AI insights.

```javascript
{
  // === PRIMARY KEY ===
  videoEntryId: string,  // UUID v4, generated on creation
  
  // === IMMUTABLE METADATA (from YouTube platform) ===
  youtubeId: string,         // YouTube video ID (unique index)
  canonicalUrl: string,      // Full YouTube URL
  url: string,              // Alias for canonicalUrl (backward compat)
  title: string,            // Original video title
  channelTitle: string,     // Channel name
  channel: string,          // Alias for channelTitle (backward compat)
  description: string,      // Full video description
  publishedAt: string,      // ISO 8601 timestamp from YouTube
  publishDate: string,      // Alias for publishedAt (backward compat)
  durationSeconds: number,  // Video length in seconds
  duration: number,         // Alias for durationSeconds (backward compat)
  thumbnailUrl: string,     // Thumbnail image URL
  thumbnail: string,        // Alias for thumbnailUrl (backward compat)
  
  // === USER-EDITABLE FIELDS ===
  collections: string[],    // Collection IDs (multi-entry index)
  tags: string[],          // User tags (normalized lowercase)
  notes: string,           // Personal notes (max 10,000 chars)
  
  // === WATCH STATUS (auto-computed from progress) ===
  watchStatus: 'unwatched' | 'in-progress' | 'watched',
  watchPercent: number,    // 0-100, updated by content script
  lastWatchedAt: string,   // ISO 8601 timestamp or null
  
  // === AI INSIGHTS (regenerable, Tier 2+) ===
  aiInsights: {
    // Summary text
    summary: string | null,
    
    // Suggested category (single selection)
    suggestedCategory: string | null,
    
    // AI-generated tags (array of tag names)
    generatedTags: string[],
    
    // Directional summaries for different contexts
    directionalSummaries: {
      technical: string | null,
      educational: string | null,
      business: string | null,
      research: string | null,
      personal: string | null,
      creative: string | null
    },
    
    // AI processing metadata
    confidence: number,      // 0.0-1.0 confidence score
    processingStatus: 'offline' | 'pending' | 'processing' | 'complete' | 'error',
    lastProcessed: string | null,  // ISO 8601 timestamp
    ollamaModel: string | null,    // Model used (e.g., 'qwen3:4B')
    promptVersion: string | null,   // Template version for auditability
    errorMessage: string | null     // Error details if status === 'error'
  },
  
  // === CONNECTIONS (Tier 3) ===
  connections: {
    // Related video IDs with similarity scores
    relatedVideos: Array<{
      videoEntryId: string,
      similarityScore: number,  // 0.0-1.0
      relationshipType: 'topical' | 'sequential' | 'conceptual'
    }>,
    
    // Similarity score cache (for fast lookup)
    similarityScores: {
      [videoEntryId: string]: number
    },
    
    // Learning path structure
    learningPath: {
      prerequisites: string[],  // Video IDs that should be watched first
      nextSteps: string[]      // Video IDs to watch next
    }
  },
  
  // === UI METADATA ===
  uiMetadata: {
    lastViewed: string | null,    // When user last opened detail view
    viewCount: number,            // How many times user viewed details
    searchKeywords: string[],     // Keywords for search optimization
    bookmarked: boolean,          // User favorite flag
    editHistory: Array<{
      timestamp: string,
      field: string,
      oldValue: any,
      newValue: any
    }>
  },
  
  // === SYSTEM FIELDS ===
  insightBundleId: string | null,  // Legacy field (nullable)
  syncState: 'clean' | 'dirty',    // For future sync features
  createdAt: string,               // ISO 8601 timestamp
  updatedAt: string                // ISO 8601 timestamp
}
```

**Indexes**:
- Primary: `videoEntryId` (keyPath)
- Unique: `byYoutubeId` on `youtubeId` (duplicate prevention)
- Multi-entry: `byCollection` on `collections` (filter by collection)
- Simple: `byUpdatedAt`, `byWatchStatus`, `byProcessingStatus`, `byBookmark`, `byLastViewed`

**Validation Rules**:
- `youtubeId`: Required, must match YouTube ID pattern (`^[a-zA-Z0-9_-]{11}$`)
- `title`: Required, max 200 chars
- `canonicalUrl`: Required, must start with `https://www.youtube.com/` or `https://youtu.be/`
- `collections`: Must contain at least one valid collection ID
- `tags`: Each tag max 50 chars, max 20 tags total
- `notes`: Max 10,000 chars
- `watchPercent`: 0-100 integer
- `aiInsights.confidence`: 0.0-1.0 float

**State Transitions**:
```
watchStatus:
  unwatched → in-progress (when watchPercent >= 20)
  in-progress → watched (when watchPercent >= 90)
  watched → in-progress (if user rewinds and watches more)

aiInsights.processingStatus:
  offline → pending (when AI processing requested)
  pending → processing (when Ollama request sent)
  processing → complete (on successful response)
  processing → error (on failure)
  error → pending (on user retry)
  complete → pending (on regenerate request)
```

### Category (New)

Classification labels for video entries, shared across all videos with deduplication.

```javascript
{
  // === PRIMARY KEY ===
  categoryId: string,  // UUID v4
  
  // === CATEGORY DATA ===
  name: string,        // Display name (unique, case-insensitive)
  normalizedName: string,  // Lowercase for matching (unique index)
  description: string,     // Optional description (max 500 chars)
  color: string,       // Hex color code for UI (#RRGGBB)
  icon: string,        // Optional emoji icon
  
  // === METADATA ===
  usageCount: number,  // Number of videos in this category
  createdAt: string,   // ISO 8601 timestamp
  createdBy: 'user' | 'ai' | 'platform',  // Source of category
  parentCategoryId: string | null  // For hierarchical categories (future)
}
```

**Indexes**:
- Primary: `categoryId` (keyPath)
- Unique: `byNormalizedName` on `normalizedName` (duplicate prevention)
- Simple: `byUsageCount` (for sorting popular categories)

**Validation Rules**:
- `name`: Required, max 100 chars, must be unique (case-insensitive)
- `normalizedName`: Auto-computed from `name` (trim + lowercase)
- `color`: Must match hex pattern `^#[0-9A-Fa-f]{6}$`, default `#3B82F6`
- `usageCount`: Non-negative integer, auto-maintained

**Operations**:
- `create(name, options)`: Check for duplicate via `normalizedName`, return existing if found
- `incrementUsage(categoryId)`: Atomic increment of `usageCount`
- `decrementUsage(categoryId)`: Atomic decrement, prevent negative
- `delete(categoryId)`: Only if `usageCount === 0`

### Tag (Enhanced)

Keywords for video entries, shared with deduplication and relationship tracking.

```javascript
{
  // === PRIMARY KEY ===
  tagId: string,  // UUID v4
  
  // === TAG DATA ===
  name: string,        // Display name (unique, case-insensitive)
  normalizedName: string,  // Lowercase for matching (unique index)
  
  // === RELATIONSHIPS ===
  relatedTags: string[],  // Tag names often used together
  synonyms: string[],     // Alternative names for this tag
  
  // === METADATA ===
  usageCount: number,  // Number of videos with this tag
  createdAt: string,   // ISO 8601 timestamp
  createdBy: 'user' | 'ai' | 'platform',  // Source of tag
  lastUsed: string | null  // ISO 8601 timestamp
}
```

**Indexes**:
- Primary: `tagId` (keyPath)
- Unique: `byNormalizedName` on `normalizedName`
- Simple: `byUsageCount`, `byLastUsed`

**Validation Rules**:
- `name`: Required, max 50 chars, unique (case-insensitive)
- `normalizedName`: Auto-computed (trim + lowercase)
- `usageCount`: Non-negative integer
- `relatedTags`: Max 10 related tags

### Collection (Existing, No Changes)

Organizational containers for video entries. Already implemented in CollectionRepository.js.

```javascript
{
  collectionId: string,     // UUID v4
  name: string,            // Display name
  description: string,     // Optional description
  icon: string,           // Optional emoji
  videoCount: number,     // Number of videos
  createdAt: string,
  updatedAt: string
}
```

### UserQuery (Existing, No Changes)

Chat queries for Tier 3 features. Already in v2 schema.

```javascript
{
  queryId: string,
  sessionId: string,
  queryText: string,
  intent: string,
  results: any[],
  createdAt: string
}
```

### KnowledgeConnection (Existing, No Changes)

Explicit connections between videos for knowledge graph. Already in v2 schema.

```javascript
{
  connectionId: string,
  sourceVideoId: string,
  targetVideoId: string,
  connectionType: string,
  relationship: {
    strength: number,
    type: string,
    metadata: object
  },
  createdAt: string
}
```

## Derived Data Structures

### PreviewState (UI Component State)

Ephemeral state object for preview modal, not persisted to IndexedDB.

```javascript
{
  // Original form inputs
  formData: {
    youtubeId: string,
    collections: string[],
    tags: string[],
    notes: string,
    guidance: string,  // AI guidance from advanced form
    enableConnections: boolean
  },
  
  // Extracted metadata
  videoMetadata: {
    title: string,
    author: string,
    publishedAt: string,
    duration: number,
    description: string,
    thumbnailUrl: string
  },
  
  // Generated AI insights (if Tier 2+)
  aiInsights: {
    summary: string | null,
    suggestedCategory: string | null,
    generatedTags: string[],
    confidence: number
  } | null,
  
  // User edits in preview
  previewEdits: {
    categories: string[],  // Modified from suggested
    tags: string[],        // Modified from generated + user tags
    notes: string,         // Modified notes
    aiFeedback: string     // Natural language feedback for regeneration
  },
  
  // Processing status
  isProcessing: boolean,
  processingStage: string,  // "extracting", "analyzing", "categorizing", etc.
  errors: string[]
}
```

### MultiSelectState (UI Component State)

State for multi-select dropdown component, not persisted.

```javascript
{
  selectedItems: Array<{
    id: string,
    name: string,
    display: string
  }>,
  searchQuery: string,
  filteredOptions: Array<{
    id: string,
    name: string,
    usageCount: number,
    isNew: boolean  // True for "Create new: {name}" option
  }>,
  isOpen: boolean,
  focusedIndex: number,
  maxSelections: number | null  // Null for unlimited
}
```

## Data Relationships

```
VideoEntry (1) ----< (N) Tag [via tags array]
VideoEntry (1) ----< (N) Collection [via collections array]
VideoEntry (1) ---- (1) Category [via aiInsights.suggestedCategory]

VideoEntry (1) ----< (N) VideoEntry [via connections.relatedVideos]
  └─ Self-referential many-to-many for knowledge graph

Category (1) ----< (N) VideoEntry [implicit via category name lookup]
Tag (1) ----< (N) VideoEntry [implicit via tag name lookup]
```

## Repository Interfaces

### VideoEntryRepository (Enhanced)

```javascript
// Existing methods (no changes)
create(input: VideoEntryInput): Promise<VideoEntry>
findById(videoEntryId: string): Promise<VideoEntry | null>
findByYoutubeId(youtubeId: string): Promise<VideoEntry | null>
update(videoEntryId: string, updates: Partial<VideoEntry>): Promise<VideoEntry>
delete(videoEntryId: string): Promise<boolean>
search(query: string, filters: SearchFilters): Promise<VideoEntry[]>
getAll(): Promise<VideoEntry[]>

// New methods for this feature
updateAIInsights(videoEntryId: string, insights: Partial<AIInsights>): Promise<VideoEntry>
regenerateAIInsights(videoEntryId: string, feedback?: string): Promise<VideoEntry>
updateConnections(videoEntryId: string, connections: Partial<Connections>): Promise<VideoEntry>
updateUIMetadata(videoEntryId: string, metadata: Partial<UIMetadata>): Promise<VideoEntry>
searchEnhanced(query: string, filters: EnhancedFilters): Promise<VideoEntry[]>
getVideosByProcessingStatus(status: ProcessingStatus): Promise<VideoEntry[]>
getBookmarkedVideos(): Promise<VideoEntry[]>
getRecentlyViewedVideos(limit: number): Promise<VideoEntry[]>
getVideosNeedingAIProcessing(): Promise<VideoEntry[]>
getEnhancedStats(): Promise<EnhancedStats>
```

### CategoryRepository (New)

```javascript
create(name: string, options?: CategoryOptions): Promise<Category>
findByName(name: string): Promise<Category | null>
findById(categoryId: string): Promise<Category | null>
getOrCreate(name: string, options?: CategoryOptions): Promise<Category>
getAll(): Promise<Category[]>
getMostUsed(limit: number): Promise<Category[]>
incrementUsage(categoryId: string): Promise<void>
decrementUsage(categoryId: string): Promise<void>
update(categoryId: string, updates: Partial<Category>): Promise<Category>
delete(categoryId: string): Promise<boolean>  // Only if usageCount === 0
```

### TagRepository (Enhanced - Extracted from VideoEntryRepository)

```javascript
// New dedicated repository for tag management
create(name: string): Promise<Tag>
findByName(name: string): Promise<Tag | null>
findById(tagId: string): Promise<Tag | null>
getOrCreate(name: string): Promise<Tag>
getAll(): Promise<Tag[]>
getMostUsed(limit: number): Promise<Tag[]>
getRelated(tagName: string): Promise<Tag[]>
incrementUsage(tagId: string): Promise<void>
decrementUsage(tagId: string): Promise<void>
update(tagId: string, updates: Partial<Tag>): Promise<Tag>
delete(tagId: string): Promise<boolean>  // Only if usageCount === 0
search(query: string): Promise<Tag[]>  // For multi-select search
```

## Data Migration

### From v2 Schema (Current) to Enhanced v2

No breaking changes - all enhancements are additive:

1. **VideoEntry changes**:
   - Add `aiInsights.errorMessage` field (nullable)
   - Add `aiInsights.directionalSummaries` object (all null by default)
   - Add `connections.relatedVideos[].relationshipType` field

2. **New entities**:
   - Create `categories` object store with indexes
   - Create `tags` object store with indexes (extract from existing tag data)

3. **Migration steps**:
   ```javascript
   // On first load after update
   if (dbVersion < 3) {
     // Initialize new aiInsights fields for existing entries
     for (entry of existingEntries) {
       entry.aiInsights.errorMessage = null;
       entry.aiInsights.directionalSummaries = {
         technical: null, educational: null, business: null,
         research: null, personal: null, creative: null
       };
       update(entry);
     }
     
     // Extract unique tags from all entries into new tags store
     const uniqueTags = new Set();
     for (entry of existingEntries) {
       entry.tags.forEach(tag => uniqueTags.add(tag.toLowerCase()));
     }
     for (tagName of uniqueTags) {
       const count = countEntriesWithTag(tagName);
       tagRepo.create(tagName, { usageCount: count });
     }
   }
   ```

## Data Access Patterns

### Common Queries

1. **Get video by YouTube ID** (deduplication check):
   ```javascript
   const existing = await videoRepo.findByYoutubeId(youtubeId);
   ```

2. **Get videos needing AI processing**:
   ```javascript
   const pending = await videoRepo.getVideosByProcessingStatus('offline');
   ```

3. **Search videos with filters**:
   ```javascript
   const results = await videoRepo.searchEnhanced('javascript', {
     collections: ['tutorials'],
     watchStatus: 'unwatched',
     minAIConfidence: 0.7,
     sortBy: 'aiConfidence'
   });
   ```

4. **Get popular tags for autocomplete**:
   ```javascript
   const popularTags = await tagRepo.getMostUsed(20);
   ```

5. **Get or create category** (deduplication):
   ```javascript
   const category = await categoryRepo.getOrCreate('Programming');
   ```

### Performance Optimizations

- **Batch operations**: Use IndexedDB transactions for multiple creates/updates
- **Cursor iteration**: For large result sets (>100 items), use cursors instead of `getAll()`
- **Index usage**: Always query via indexed fields for O(log n) lookups
- **Denormalization**: Store `usageCount` directly to avoid expensive joins
- **Lazy loading**: Load full descriptions only on detail view, not in list view

## Summary

The enhanced data model supports all three feature tiers while maintaining backward compatibility:

- **Tier 1**: Use `VideoEntry` with user-editable fields (collections, tags, notes)
- **Tier 2**: Add `aiInsights` with status tracking and regeneration capability
- **Tier 3**: Use `connections` for knowledge graph features

New `Category` and enhanced `Tag` entities enable proper deduplication and usage tracking. All data remains local in IndexedDB, preserving privacy. The model is extensible for future features (hierarchical categories, tag synonyms, learning paths) without breaking changes.
