# Data Model: Connection Discovery Infrastructure

**Feature**: Phase 7 Connection Discovery Infrastructure  
**Date**: 2025-01-16  
**Input**: spec.md requirements + research.md decisions

## Overview
This document defines the data entities and relationships for the connection discovery system. The model supports three discovery strategies (Fast Keyword, Semantic, Cross-Domain) with IndexedDB persistence and session-only embedding cache.

---

## Entity Definitions

### 1. VideoConnection (Persisted Entity)

**Purpose**: Represents a discovered relationship between two videos

**Storage**: IndexedDB `knowledgeConnections` store (existing v3 schema)

**Schema**:
```javascript
{
  // Primary Key
  id: string,                    // UUID v4 (generated on creation)
  
  // Relationship
  sourceVideoId: string,         // Origin video ID (FK: videoEntries.id)
  targetVideoId: string,         // Related video ID (FK: videoEntries.id)
  connectionType: string,        // Enum: "thematic" | "sequential" | "complementary" | "same-creator"
  
  // Confidence and Evidence
  confidence: number,            // Float 0.0-1.0 (similarity score)
  reasoning: string,             // AI-generated explanation (1-2 sentences)
  evidence: string[],            // Source excerpts (max 3 quotes, 200 chars each)
  
  // Metadata
  strategy: string,              // Enum: "fast" | "semantic" | "cross-domain"
  discoveredAt: number,          // Unix timestamp (milliseconds)
  metadata: object,              // Extensible (e.g., { queryText: "...", strategyWeights: {...} })
  
  // Lifecycle
  validated: boolean,            // User confirmed connection (default: null)
  validatedAt: number | null     // Validation timestamp
}
```

**Indexes**:
- Primary: `id` (unique)
- Secondary: `sourceVideoId` (for "connections from this video" queries)
- Secondary: `targetVideoId` (for "connections to this video" queries)
- Compound: `[sourceVideoId, connectionType]` (for typed queries)

**Validation Rules**:
- `id`: Required, UUID format
- `sourceVideoId`, `targetVideoId`: Required, must exist in videoEntries store
- `sourceVideoId !== targetVideoId`: Self-loops not allowed
- `connectionType`: Must be one of four enum values
- `confidence`: Required, 0.0 ≤ confidence ≤ 1.0
- `reasoning`: Required, 10-500 characters
- `evidence`: Array, 0-3 items, each ≤200 characters
- `strategy`: Required, one of three enum values
- `discoveredAt`: Required, valid Unix timestamp

**Relationships**:
- `sourceVideoId` → videoEntries.id (many-to-one)
- `targetVideoId` → videoEntries.id (many-to-one)

**State Transitions**:
```
[Created] → validated=null
    ↓
[User Validates] → validated=true, validatedAt=timestamp
    ↓
[User Rejects] → validated=false, validatedAt=timestamp
```

---

### 2. DiscoverySession (Ephemeral Entity)

**Purpose**: Tracks a single discovery request and its results

**Storage**: In-memory only (service layer, not persisted)

**Schema**:
```javascript
{
  // Session Identity
  sessionId: string,             // UUID v4 (generated per request)
  
  // Request Context
  queryText: string,             // User query or video ID
  queryType: string,             // Enum: "text" | "video" | "expansion"
  strategy: string,              // Selected strategy: "fast" | "semantic" | "cross-domain"
  options: object,               // User options: { limit: 20, minConfidence: 0.5, connectionTypes: [...] }
  
  // Timing
  startedAt: number,             // Unix timestamp
  completedAt: number | null,    // Unix timestamp
  duration: number | null,       // Milliseconds (completedAt - startedAt)
  
  // Results
  connections: VideoConnection[],// Discovered connections (not saved yet)
  totalScored: number,           // Total videos scored
  cacheHits: number,             // Embedding cache hits
  cacheMisses: number,           // Embedding cache misses
  
  // Performance
  performanceMarks: object       // { embeddingTime: 150, scoringTime: 200, sortingTime: 10 }
}
```

**Lifecycle**:
```
[Request Received] → sessionId generated, startedAt set
    ↓
[Strategy Selected] → strategy field set
    ↓
[Connections Discovered] → connections populated
    ↓
[Session Complete] → completedAt set, duration computed
    ↓
[Results Returned] → session object discarded (not persisted)
```

**Usage**:
- Created by `ConnectionDiscovery.discoverConnections()`
- Used for performance tracking and debugging
- Logged to console in debug mode
- NOT persisted to IndexedDB (ephemeral)

---

### 3. SimilarityScore (Computed Value)

**Purpose**: Represents similarity between a query and a video across multiple signals

**Storage**: In-memory only (computed during discovery)

**Schema**:
```javascript
{
  // Target
  videoId: string,               // Video being scored
  
  // Signal Scores (0.0-1.0)
  overall: number,               // Weighted average of all signals
  tags: number | null,           // Jaccard similarity (Fast Keyword)
  categories: number | null,     // Jaccard similarity (Fast Keyword)
  title: number | null,          // TF-IDF similarity (Fast Keyword)
  summary: number | null,        // Cosine similarity (Semantic)
  notes: number | null,          // Cosine similarity (Semantic)
  
  // Metadata
  strategy: string,              // Strategy that computed this score
  weights: object,               // Signal weights used: { tags: 0.4, categories: 0.4, title: 0.2 }
  signalAvailability: object     // Which signals were available: { tags: true, notes: false }
}
```

**Computation Rules**:

#### Fast Keyword Strategy
```javascript
overall = (tags * 0.4) + (categories * 0.4) + (title * 0.2)
// Only computes: tags, categories, title
// Sets summary, notes to null
```

#### Semantic Strategy
```javascript
overall = (summary * 0.7) + (notes * 0.3)  // If notes exist
overall = summary * 1.0                     // If notes empty
// Only computes: summary, notes
// Sets tags, categories, title to null
```

#### Cross-Domain Strategy
```javascript
// Compute all signals
structuralScore = (tags * 0.4) + (categories * 0.4) + (title * 0.2)
semanticScore = (summary * 0.7) + (notes * 0.3)

// Adaptive weighting based on query
if (query.hasKeywords && !query.hasSemanticIntent) {
  overall = (structuralScore * 0.7) + (semanticScore * 0.3)
} else if (query.hasSemanticIntent && !query.hasKeywords) {
  overall = (structuralScore * 0.2) + (semanticScore * 0.8)
} else {
  overall = (structuralScore * 0.5) + (semanticScore * 0.5)
}
```

**Usage**:
- Created by strategy functions in `ConnectionDiscovery.js`
- Used to rank videos by relevance
- Top N scores converted to `VideoConnection` entities
- NOT persisted (recomputed on each discovery request)

---

### 4. EmbeddingCache (Session Entity)

**Purpose**: Cache embeddings to avoid redundant Ollama calls

**Storage**: Service Worker global variable (session-only)

**Schema**:
```javascript
// Map structure
embeddingCache = new Map([
  [cacheKey, embeddingData]
])

// Cache Key Format
cacheKey: string  // "${videoId}-${field}"  e.g., "abc123-summary"

// Embedding Data
embeddingData = {
  vector: Float32Array,          // 768-dimensional embedding
  generatedAt: number,           // Unix timestamp
  source: string                 // Field name: "summary" | "notes" | "title"
}
```

**Cache Operations**:

#### Cache Lookup
```javascript
async function getEmbedding(videoId, field) {
  const key = `${videoId}-${field}`;
  if (embeddingCache.has(key)) {
    return embeddingCache.get(key).vector;  // Cache hit
  }
  
  // Cache miss: generate embedding
  const text = await getVideoField(videoId, field);
  const vector = await generateEmbedding(text);
  
  embeddingCache.set(key, {
    vector,
    generatedAt: Date.now(),
    source: field
  });
  
  return vector;
}
```

#### Cache Invalidation
```javascript
// Clear on extension restart (automatic)
chrome.runtime.onStartup.addListener(() => {
  embeddingCache.clear();
});

// Manual clear (storage pressure)
function clearEmbeddingCache() {
  const size = embeddingCache.size;
  embeddingCache.clear();
  console.log(`Cleared ${size} embeddings from cache`);
}
```

**Cache Statistics**:
- **Size**: ~3KB per embedding (768 floats × 4 bytes)
- **Capacity**: ~30,000 embeddings per 100MB constraint (unreachable in practice)
- **Typical usage**: 1000 videos × 2 fields (summary, notes) = 2000 embeddings = 6MB
- **Eviction policy**: None (session-scoped, cleared on restart)

---

## Relationships

### Entity Relationship Diagram
```
┌─────────────────┐
│  VideoEntry     │ (Existing v3 schema)
│  (videoEntries) │
├─────────────────┤
│ id (PK)         │─┐
│ title           │ │
│ summary         │ │
│ notes           │ │
│ tags[]          │ │
│ categories[]    │ │
│ channel         │ │
└─────────────────┘ │
                    │ (many)
                    │
                    ↓
┌─────────────────────────┐
│  VideoConnection        │ (New entity)
│  (knowledgeConnections) │
├─────────────────────────┤
│ id (PK)                 │
│ sourceVideoId (FK) ─────┼→ VideoEntry.id
│ targetVideoId (FK) ─────┼→ VideoEntry.id
│ connectionType          │
│ confidence              │
│ reasoning               │
│ evidence[]              │
│ strategy                │
│ discoveredAt            │
│ metadata{}              │
└─────────────────────────┘
         ↑
         │ (computed from)
         │
┌─────────────────────┐
│  DiscoverySession   │ (Ephemeral)
│  (in-memory)        │
├─────────────────────┤
│ sessionId (PK)      │
│ queryText           │
│ strategy            │
│ connections[]       │─────→ VideoConnection (not saved)
│ performanceMarks{}  │
└─────────────────────┘
         ↑
         │ (uses)
         │
┌─────────────────────┐
│  EmbeddingCache     │ (Session-only)
│  (Map)              │
├─────────────────────┤
│ key: videoId-field  │
│ value: {            │
│   vector: Float32[] │
│   generatedAt       │
│   source            │
│ }                   │
└─────────────────────┘
```

### Relationship Cardinalities
- VideoEntry : VideoConnection = 1 : N (one video has many connections)
- VideoConnection : VideoEntry = N : 2 (each connection references 2 videos)
- DiscoverySession : VideoConnection = 1 : N (one session discovers many connections)
- EmbeddingCache : VideoEntry = N : N (cache may have 0-2 embeddings per video)

---

## IndexedDB Schema Updates

### Current Schema (v3)
```javascript
const db = await idb.openDB('YouTubeCollections', 3, {
  upgrade(db, oldVersion, newVersion, transaction) {
    // Existing stores
    db.createObjectStore('videoEntries', { keyPath: 'id' });
    db.createObjectStore('categories', { keyPath: 'id' });
    db.createObjectStore('tags', { keyPath: 'id' });
    
    // Connection store (already exists)
    const connectionStore = db.createObjectStore('knowledgeConnections', { keyPath: 'id' });
    connectionStore.createIndex('sourceVideoId', 'sourceVideoId', { unique: false });
    connectionStore.createIndex('targetVideoId', 'targetVideoId', { unique: false });
    connectionStore.createIndex('sourceType', ['sourceVideoId', 'connectionType'], { unique: false });
  }
});
```

### Phase 7 Changes
**No schema migration needed** - `knowledgeConnections` store already exists in v3.

**Reason**: The store was created in Phase 6 (Task 051) with the exact schema needed for Phase 7. No version bump required.

---

## Data Access Patterns

### Pattern 1: Discover Connections (Read-Heavy)
```javascript
// User queries: "python decorators"
// 1. Read all videos from videoEntries store (IDB)
// 2. Check embedding cache for each video (in-memory)
// 3. Generate missing embeddings (Ollama API)
// 4. Compute similarity scores (CPU)
// 5. Sort and filter top N (CPU)
// 6. Return VideoConnection[] (not saved)

// Performance: <500ms for 1000 videos
```

### Pattern 2: Get Existing Connections (Read-Only)
```javascript
// User views video details
// 1. Query knowledgeConnections by sourceVideoId index
// 2. Return VideoConnection[] (pre-computed)

// Performance: <50ms (indexed query)
```

### Pattern 3: Save Connection (Write)
```javascript
// User validates connection
// 1. Update VideoConnection.validated = true
// 2. Set VideoConnection.validatedAt = timestamp
// 3. Write to knowledgeConnections store

// Performance: <20ms (single document write)
```

### Pattern 4: Expand via Connections (Graph Traversal)
```javascript
// User explores connection graph
// 1. Get connections from video A (index query)
// 2. For each target video B, get its connections (index query × N)
// 3. Deduplicate and rank by confidence
// 4. Return expanded graph

// Performance: <200ms for depth=2, 20 initial connections
```

---

## Example Data

### Example VideoConnection (Thematic)
```javascript
{
  id: "conn-f7a3b2c1-4d5e-6f7a-8b9c-0d1e2f3a4b5c",
  sourceVideoId: "video-python-decorators-intro",
  targetVideoId: "video-advanced-decorators",
  connectionType: "thematic",
  confidence: 0.87,
  reasoning: "Both videos explain Python decorators with practical examples, covering core concepts like function wrapping and metaprogramming patterns.",
  evidence: [
    "Source: 'Decorators allow you to modify function behavior without changing their code...'",
    "Target: 'Advanced decorator patterns include class decorators and decorator factories...'"
  ],
  strategy: "semantic",
  discoveredAt: 1705420800000,
  metadata: {
    queryText: "python decorators",
    strategyWeights: { summary: 0.7, notes: 0.3 },
    signalScores: { summary: 0.89, notes: 0.82 }
  },
  validated: null,
  validatedAt: null
}
```

### Example VideoConnection (Sequential)
```javascript
{
  id: "conn-a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  sourceVideoId: "video-react-intro",
  targetVideoId: "video-react-hooks",
  connectionType: "sequential",
  confidence: 0.72,
  reasoning: "The target video builds on concepts introduced in the source, progressing from basic components to hooks-based patterns.",
  evidence: [
    "Source: 'Introduction to React components and props...'",
    "Target: 'Now that you understand components, let's explore hooks for state management...'"
  ],
  strategy: "cross-domain",
  discoveredAt: 1705424400000,
  metadata: {
    queryText: "video-react-intro",
    strategyWeights: { structural: 0.4, semantic: 0.6 },
    titlePatterns: ["introduction", "hooks"]
  },
  validated: true,
  validatedAt: 1705428000000
}
```

### Example EmbeddingCache Entry
```javascript
// Map entry
["video-python-decorators-intro-summary", {
  vector: Float32Array([0.023, -0.145, 0.089, ..., 0.234]),  // 768 dimensions
  generatedAt: 1705420800000,
  source: "summary"
}]
```

### Example DiscoverySession
```javascript
{
  sessionId: "session-12345678-90ab-cdef-1234-567890abcdef",
  queryText: "machine learning basics",
  queryType: "text",
  strategy: "semantic",
  options: {
    limit: 20,
    minConfidence: 0.5,
    connectionTypes: ["thematic", "sequential"]
  },
  startedAt: 1705420800000,
  completedAt: 1705421150000,
  duration: 350,
  connections: [/* 20 VideoConnection objects */],
  totalScored: 847,
  cacheHits: 1234,
  cacheMisses: 460,
  performanceMarks: {
    cacheCheckTime: 45,
    embeddingTime: 185,
    scoringTime: 98,
    sortingTime: 22
  }
}
```

---

## Migration and Compatibility

### Backward Compatibility
✅ **No breaking changes** - Phase 7 adds new functionality without modifying existing entities.

- `videoEntries` schema unchanged (still v3)
- `categories`, `tags` stores unchanged
- `knowledgeConnections` store already exists (created in Phase 6)

### Forward Compatibility
✅ **Extensible design** - `metadata` field supports future enhancements.

- Phase 8 can add `metadata.conversationId` for chat context
- Phase 9 can add `metadata.userNotes` for manual annotations
- New connection types can be added without schema changes

### Data Cleanup
⚠️ **Session cache cleared automatically** on extension restart.

- No user action required
- Embeddings regenerated on-demand (lazy generation)
- Performance impact: First discovery after restart slower (~500ms → ~800ms)

---

## Validation Summary

| Entity | Storage | Indexes | Validation Rules | State Transitions |
|--------|---------|---------|------------------|-------------------|
| VideoConnection | IndexedDB | 3 indexes | 9 rules | 2 states |
| DiscoverySession | In-memory | None | None (ephemeral) | 4 stages |
| SimilarityScore | In-memory | None | None (computed) | N/A |
| EmbeddingCache | In-memory | None | None (LRU-like) | 2 ops |

**Ready for contract generation** (Phase 1, next step).
