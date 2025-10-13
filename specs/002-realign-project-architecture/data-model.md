# Data Model: YouTube Knowledge Shelf Architecture

**Feature**: Project Architecture Realignment  
**Date**: 2025-10-13  
**Prerequisites**: research.md complete

## Enhanced Entity Definitions

### VideoEntry (Enhanced Existing)
**Purpose**: Complete video record for knowledge management with AI-enhanced metadata
**Storage**: IndexedDB (existing table structure preserved)
**Enhancements**: Additional fields for three-tier functionality

```javascript
VideoEntry {
  // Existing Core Fields (preserved)
  videoEntryId: string,           // Primary key
  youtubeId: string,              // YouTube video identifier
  url: string,                    // Full YouTube URL
  
  // Existing Metadata (preserved)  
  title: string,                  // Video title
  description: string,            // Video description
  channel: string,                // Channel name
  duration: number,               // Duration in seconds
  thumbnail: string,              // Thumbnail URL
  publishDate: Date,              // Video publication date
  
  // Existing User Content (preserved)
  notes: string,                  // User notes
  customTags: string[],           // User-defined tags
  collections: string[],          // Collection assignments
  personalRating: number,         // 1-5 star rating
  watchStatus: enum,              // unwatched, in-progress, watched
  
  // Existing AI Generated (preserved)
  autoTags: string[],             // AI-generated tags
  summary: string,                // AI summary
  categories: string[],           // AI categories
  keyTopics: string[],            // Important topics
  
  // NEW: Enhanced AI Insights (Tier 2/3)
  aiInsights: {
    directionalSummaries: {       // Multiple AI perspectives
      technical: string,
      educational: string,
      business: string,
      research: string,
      personal: string,
      creative: string
    },
    confidence: number,           // AI confidence score
    processingStatus: enum,       // pending, processing, complete, offline, error
    lastProcessed: Date,          // When AI analysis completed
    ollamaModel: string,          // Model used for analysis
    promptVersion: string         // Prompt template version
  },
  
  // NEW: Knowledge Connections (Tier 3)
  connections: {
    relatedVideos: string[],      // VideoEntry IDs of related content
    similarityScores: Object,     // Similarity mappings with scores
    learningPath: {               // Sequential learning relationships
      prerequisites: string[],     // Videos to watch first
      nextSteps: string[]         // Suggested follow-up videos
    }
  },
  
  // NEW: Enhanced UI State (All Tiers)
  uiMetadata: {
    lastViewed: Date,             // When user last viewed in UI
    viewCount: number,            // How many times accessed
    searchKeywords: string[],     // Keywords that found this video
    bookmarked: boolean,          // Quick access bookmark
    editHistory: Date[]           // When user modified entry
  },
  
  // Existing Timestamps (preserved)
  createdAt: Date,
  updatedAt: Date
}
```

### Collection (Enhanced Existing)
**Purpose**: User-created groupings with enhanced organization capabilities
**Storage**: IndexedDB (existing table preserved)
**Enhancements**: Hierarchy support and AI-generated metadata

```javascript
Collection {
  // Existing Fields (preserved)
  collectionId: string,           // Primary key  
  name: string,                   // Collection name
  description: string,            // User description
  videoCount: number,             // Number of videos
  
  // NEW: Enhanced Organization (All Tiers)
  hierarchy: {
    parentId: string,             // Parent collection (null for root)
    childIds: string[],           // Child collection IDs
    path: string,                 // Full hierarchy path
    level: number                 // Nesting level (0 = root)
  },
  
  // NEW: AI-Enhanced Metadata (Tier 2/3)
  aiMetadata: {
    suggestedTags: string[],      // AI-suggested collection tags
    topicSummary: string,         // AI analysis of collection content
    learningOutcomes: string[],   // What users can learn
    difficulty: enum,             // beginner, intermediate, advanced
    estimatedDuration: number,    // Total watch time
    completionRate: number        // How much user has watched
  },
  
  // NEW: Usage Analytics (All Tiers)
  analytics: {
    accessCount: number,          // How often accessed
    lastAccessed: Date,           // Most recent access
    averageRating: number,        // Average video ratings
    completionMetrics: {          // Learning progress
      videosWatched: number,
      totalVideos: number,
      progressPercentage: number
    }
  },
  
  // Existing Timestamps (preserved)
  createdAt: Date,
  updatedAt: Date
}
```

### UserQuery (New - Tier 3)
**Purpose**: Conversational AI interaction history and context
**Storage**: IndexedDB (new table)
**Usage**: Natural language knowledge queries and learning analytics

```javascript
UserQuery {
  queryId: string,                // Primary key
  sessionId: string,              // Conversation session identifier
  
  // Query Details
  userInput: string,              // Natural language query
  intent: enum,                   // search, learn, explore, analyze, connect
  context: {
    currentVideo: string,         // VideoEntry ID if query from video context
    activeCollection: string,     // Collection ID if query from collection
    recentVideos: string[],       // Recently viewed videos for context
    searchHistory: string[]       // Recent search terms
  },
  
  // AI Response
  response: {
    answer: string,               // AI-generated response
    relevantVideos: string[],     // VideoEntry IDs referenced
    suggestedQueries: string[],   // Follow-up question suggestions
    confidence: number,           // Response confidence score
    processingTime: number        // Response generation time
  },
  
  // Learning Analytics
  outcome: {
    userSatisfaction: enum,       // helpful, neutral, unhelpful (optional user feedback)
    followupAction: enum,         // watched_video, saved_video, new_query, none
    learningGoal: string,         // Extracted learning objective
    knowledgeGap: string[]        // Identified areas for further learning
  },
  
  // Timestamps
  createdAt: Date,
  respondedAt: Date
}
```

### KnowledgeConnection (Enhanced from existing ConnectionDiscovery)
**Purpose**: Discovered relationships between videos with enhanced metadata
**Storage**: IndexedDB (enhance existing or new table)
**Usage**: Cross-video learning paths and content recommendations

```javascript
KnowledgeConnection {
  connectionId: string,           // Primary key
  sourceVideoId: string,          // Source VideoEntry ID
  targetVideoId: string,          // Target VideoEntry ID
  
  // Connection Analysis (from existing SimilarityMatcher)
  connectionType: enum,           // topical, sequential, complementary, contrasting
  similarityScore: number,        // 0-1 confidence in connection
  matchingStrategy: enum,         // title, content, tags, transcript, metadata
  
  // Enhanced Relationship Metadata
  relationship: {
    strength: enum,               // weak, moderate, strong
    direction: enum,              // bidirectional, source_to_target, target_to_source
    learningSequence: enum,       // prerequisite, parallel, follow_up
    topicOverlap: string[],       // Shared topics/concepts
    conceptProgression: {         // How concepts build on each other
      sharedConcepts: string[],
      advancedConcepts: string[],
      prerequisiteConcepts: string[]
    }
  },
  
  // User Validation
  userFeedback: {
    validated: boolean,           // User confirmed relationship
    rating: number,               // 1-5 usefulness rating
    notes: string,                // User notes about connection
    lastReviewed: Date           // When user last evaluated
  },
  
  // AI Analysis Metadata
  analysis: {
    confidence: number,           // AI confidence in connection
    reasoning: string,            // Why connection was made
    ollamaModel: string,          // Model used for analysis
    promptVersion: string,        // Analysis prompt version
    alternativeConnections: string[] // Other potential connections considered
  },
  
  // Timestamps
  discoveredAt: Date,
  lastAnalyzed: Date
}
```

### UIState (New - All Tiers)
**Purpose**: Persistent UI state and user preferences across interfaces
**Storage**: Chrome extension storage (lightweight) + IndexedDB (detailed)
**Usage**: Maintain user experience across sessions and interfaces

```javascript
UIState {
  userId: string,                 // Always 'default' for single-user extension
  
  // Interface Preferences
  activeInterface: enum,          // popup, sidepanel, dashboard
  popupMode: enum,                // youtube_capture, library_access
  sidePanel: {
    isOpen: boolean,
    width: number,                // User-adjusted width
    activeTab: enum,              // search, collections, chat
    chatHistory: boolean          // Show/hide chat history
  },
  dashboard: {
    viewMode: enum,               // grid, list, cards
    sortBy: enum,                 // date, title, rating, relevance
    filterState: Object,          // Active filters
    bulkSelection: string[]       // Selected video IDs
  },
  
  // Three-Tier Configuration
  tierPreferences: {
    autoEnableAI: boolean,        // Auto-enable Tier 2 when available
    aiInsightTypes: string[],     // Which AI insights to show
    chatPersonality: enum,        // formal, casual, technical, educational
    learningStyle: enum          // visual, textual, structured, exploratory
  },
  
  // Search and Discovery
  searchHistory: string[],        // Recent searches (last 50)
  frequentCollections: string[],  // Most accessed collections
  recentVideos: string[],         // Recently viewed videos (last 20)
  bookmarks: string[],            // Bookmarked video IDs
  
  // Keyboard Shortcuts
  shortcuts: {
    openSidePanel: string,        // Default: Ctrl+Shift+Y
    quickSearch: string,          // Default: Ctrl+K
    saveVideo: string,            // Default: Ctrl+S
    chatToggle: string           // Default: Ctrl+/
  },
  
  // Analytics and Usage
  usage: {
    totalVideos: number,
    totalSessions: number,
    averageSessionTime: number,
    mostUsedFeatures: string[],
    learningProgress: {
      videosWatched: number,
      knowledgeAreasExplored: string[],
      learningGoalsAchieved: number
    }
  },
  
  // Timestamps
  lastActive: Date,
  createdAt: Date,
  updatedAt: Date
}
```

## Entity Relationships

### Primary Relationships (Existing - Preserved)
- **VideoEntry → Collection**: Many-to-many via collections array
- **Collection → VideoEntry**: One-to-many via collection queries

### Enhanced Relationships (New)
- **VideoEntry → KnowledgeConnection**: One-to-many (source and target)  
- **UserQuery → VideoEntry**: Many-to-many via relevantVideos
- **Collection → Collection**: Self-referential hierarchy via parentId/childIds
- **UIState → All Entities**: References for state persistence

### Derived Relationships (Computed)
- **Learning Paths**: Computed from KnowledgeConnection sequential relationships
- **Topic Clusters**: Computed from VideoEntry topic analysis and connections
- **User Expertise**: Computed from UserQuery patterns and video completion

## Migration Strategy

### Backward Compatibility
**Approach**: Additive schema changes only, all existing fields preserved
**Implementation**: 
1. Existing tables remain unchanged
2. New fields added with default values
3. Enhanced tables created alongside existing ones
4. Gradual migration utilities in repository classes

### Schema Versioning
**Current Version**: Existing IndexedDB schema (version 1)
**Target Version**: Enhanced schema (version 2)
**Migration Path**: Automatic upgrade with data preservation

```javascript
// Enhanced database upgrade logic
const db = await openDB('YouTubeCollections', 2, {
  upgrade(db, oldVersion, newVersion, transaction) {
    if (oldVersion < 2) {
      // Add new fields to existing VideoEntry table
      const videoStore = transaction.objectStore('videoEntries');
      // Add indexes for new query patterns
      videoStore.createIndex('byProcessingStatus', 'aiInsights.processingStatus');
      videoStore.createIndex('byBookmark', 'uiMetadata.bookmarked');
      
      // Create new tables
      if (!db.objectStoreNames.contains('userQueries')) {
        const queryStore = db.createObjectStore('userQueries', { keyPath: 'queryId' });
        queryStore.createIndex('bySession', 'sessionId');
        queryStore.createIndex('byIntent', 'intent');
      }
      
      if (!db.objectStoreNames.contains('knowledgeConnections')) {
        const connectionStore = db.createObjectStore('knowledgeConnections', { keyPath: 'connectionId' });
        connectionStore.createIndex('bySource', 'sourceVideoId');
        connectionStore.createIndex('byTarget', 'targetVideoId');
        connectionStore.createIndex('byStrength', 'relationship.strength');
      }
    }
  }
});
```

## Validation Rules

### VideoEntry Validation (Enhanced)
- All existing validations preserved
- `aiInsights.processingStatus` must be valid enum value
- `connections.relatedVideos` must reference valid VideoEntry IDs
- `uiMetadata.viewCount` must be non-negative integer

### Collection Validation (Enhanced)
- All existing validations preserved  
- `hierarchy.parentId` must reference valid Collection or be null
- `hierarchy.level` must match actual nesting depth
- `analytics.completionRate` must be 0-100 percentage

### UserQuery Validation
- `userInput` must be non-empty string
- `intent` must be valid enum value
- `response.relevantVideos` must reference valid VideoEntry IDs
- `outcome.userSatisfaction` must be valid enum or null

### KnowledgeConnection Validation
- `sourceVideoId` and `targetVideoId` must reference valid VideoEntry IDs
- `sourceVideoId` must not equal `targetVideoId` (no self-references)
- `similarityScore` must be between 0 and 1
- `relationship.strength` must be valid enum value

## Performance Considerations

### Indexing Strategy
- **Primary Indexes**: Existing indexes preserved
- **New Indexes**: Added for AI processing status, bookmarks, connections
- **Compound Indexes**: For complex queries (collection + status, user + session)

### Query Optimization
- **Pagination**: For large video collections (1000+ videos)
- **Lazy Loading**: AI insights loaded on demand
- **Caching**: Frequent queries cached in memory
- **Background Processing**: Heavy AI analysis in background worker

### Storage Limits
- **IndexedDB**: No hard limit, but monitor usage
- **Chrome Storage**: Keep UIState under 5MB limit
- **Memory**: Efficient cleanup of unused objects
- **AI Model**: Local Ollama manages its own storage

This enhanced data model preserves all existing functionality while enabling the three-tier progressive enhancement strategy outlined in the YouTube Knowledge Shelf vision.