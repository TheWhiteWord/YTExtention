# Data Model: Semantic Search Foundation

**Feature**: 005-semantic-search-foundation  
**Date**: 2025-10-24

## Entity Definitions

### VideoEntry (Extended)

**Purpose**: Represents a saved YouTube video with metadata and optional semantic embedding for searchability

**Fields**:
| Field | Type | Nullable | Description | Validation |
|-------|------|----------|-------------|------------|
| id | string | No | Unique video identifier (YouTube video ID) | Non-empty, matches YouTube ID format |
| title | string | No | Video title from YouTube | Non-empty |
| url | string | No | Full YouTube video URL | Valid URL format |
| channelName | string | Yes | Channel that published the video | - |
| duration | string | Yes | Video duration (e.g., "10:45") | - |
| thumbnail | string | Yes | Thumbnail image URL | Valid URL format |
| summary | string | Yes | AI-generated summary from Ollama | Required for embedding generation |
| **embedding** | **Float32Array** | **Yes** | **768-dimensional semantic vector** | **Must be Float32Array of length 768 or null** |
| categories | Array<string> | Yes | AI-suggested or user-assigned categories | - |
| tags | Array<string> | Yes | AI-suggested or user-assigned tags | - |
| savedAt | Date | No | Timestamp when video was saved | Valid date |
| lastModified | Date | No | Timestamp of last update | Valid date |

**State Transitions**:
```
[New Video] → [Saving] → [Summary Generated] → [Embedding Generated] → [Fully Indexed]
                                                     ↓
                                              [Embedding Failed]
                                                     ↓
                                              [Available for Backfill]
```

**Relationships**:
- One-to-many with future ChatContext entities (Phase 8)
- Many-to-many with future Connection entities (if connection graph implemented)

**Indexing**:
- Primary key: `id` (YouTube video ID)
- Indexed fields: `savedAt`, `lastModified` (for sorting/filtering)
- No index on `embedding` (query-time scan intentional for freshness)

---

### EmbeddingCache (In-Memory Only)

**Purpose**: Session-only cache in Service Worker to avoid redundant database reads during search

**Structure**: JavaScript Map
```javascript
const embeddingCache = new Map<string, Float32Array>();
```

**Fields**:
| Key | Value Type | Description |
|-----|------------|-------------|
| videoId | string | YouTube video ID (maps to VideoEntry.id) |
| embedding | Float32Array | Cached 768-dimensional vector |

**Lifecycle**:
- **Created**: On first search query (cache miss)
- **Updated**: When new videos saved or embeddings backfilled
- **Cleared**: On Service Worker restart (session-only, no persistence)

**Constraints**:
- Max size: ~3MB for 1000 videos (acceptable for memory)
- No expiration policy (cleared on restart)
- No LRU eviction (unnecessary at current scale)

---

### SimilarityResult (Transient)

**Purpose**: Output of semantic search query, not persisted to database

**Fields**:
| Field | Type | Description | Validation |
|-------|------|-------------|------------|
| video | VideoEntry | Full video object from database | Must have valid embedding |
| similarityScore | number | Cosine similarity or dot product score | Range: -1.0 to 1.0 (typically 0.0 to 1.0) |

**Sorting**:
- Sorted descending by `similarityScore` (highest first = most relevant)
- Top-K results returned (typically K=5 for chat context)

**Usage**:
```javascript
const results = await EmbeddingStore.findSimilar(queryEmbedding, topK=5);
// results: Array<SimilarityResult>
// [
//   { video: {...}, similarityScore: 0.92 },
//   { video: {...}, similarityScore: 0.87 },
//   { video: {...}, similarityScore: 0.81 },
//   ...
// ]
```

---

## Schema Changes

### IndexedDB Migration (v3 → v3.1)

**Database**: YouTubeCollections  
**Version**: 3 → 3.1 (minor, backward compatible)

**Changes**:
```javascript
// No new stores needed, just extend videoEntries
db.version(3.1).stores({
  videoEntries: 'id, savedAt, lastModified', // Unchanged indexes
  // embedding field added dynamically (no index needed)
});
```

**Migration Logic**:
```javascript
async function migrateToV3_1(db, oldVersion, transaction) {
  if (oldVersion < 3.1) {
    console.log('Adding embedding support to videoEntries');
    // No schema changes needed - IndexedDB allows dynamic fields
    // Existing videos will have embedding=undefined, treated as null
  }
}
```

**Backward Compatibility**:
- Old code ignores `embedding` field (undefined treated as absent)
- New code checks for `null` or `undefined` before using embedding
- No data loss: Existing videos continue working without embeddings

---

## Validation Rules

### Embedding Generation

**Input Validation**:
```javascript
function validateTextForEmbedding(text) {
  if (!text || typeof text !== 'string') {
    throw new Error('Text must be non-empty string');
  }
  
  if (text.length > 8000) {
    console.warn(`Text truncated from ${text.length} to 8000 chars`);
    return text.slice(0, 8000);
  }
  
  return text;
}
```

**Output Validation**:
```javascript
function validateEmbedding(embedding) {
  if (!(embedding instanceof Float32Array)) {
    throw new Error('Embedding must be Float32Array');
  }
  
  if (embedding.length !== 768) {
    throw new Error(`Expected 768 dimensions, got ${embedding.length}`);
  }
  
  // Check for NaN or Infinity
  for (let i = 0; i < embedding.length; i++) {
    if (!isFinite(embedding[i])) {
      throw new Error(`Invalid value at index ${i}: ${embedding[i]}`);
    }
  }
  
  return true;
}
```

**Normalization Check** (first embedding only):
```javascript
function checkNormalization(embedding) {
  let sumSquares = 0;
  for (let i = 0; i < embedding.length; i++) {
    sumSquares += embedding[i] * embedding[i];
  }
  const magnitude = Math.sqrt(sumSquares);
  
  const isNormalized = Math.abs(magnitude - 1.0) < 0.01;
  console.log(`Embedding magnitude: ${magnitude} (normalized: ${isNormalized})`);
  
  return isNormalized;
}
```

---

### Similarity Search

**Query Validation**:
```javascript
function validateSearchQuery(queryEmbedding, topK, minSimilarity) {
  validateEmbedding(queryEmbedding); // Reuse embedding validation
  
  if (!Number.isInteger(topK) || topK < 1) {
    throw new Error('topK must be positive integer');
  }
  
  if (topK > 100) {
    console.warn('topK > 100 may impact performance');
  }
  
  if (minSimilarity !== undefined) {
    if (typeof minSimilarity !== 'number' || minSimilarity < -1 || minSimilarity > 1) {
      throw new Error('minSimilarity must be number between -1 and 1');
    }
  }
}
```

---

## Storage Calculations

### Per-Video Storage

**Embedding Field**:
- 768 floats × 4 bytes/float = 3,072 bytes (3 KB)
- IndexedDB overhead: ~20% = 3,686 bytes
- **Total per video**: ~3.6 KB

**Existing Fields** (unchanged):
- Metadata: ~2 KB (title, URL, channel, etc.)
- Summary: ~1 KB (average AI-generated summary)
- Categories/Tags: ~0.5 KB
- **Total existing**: ~3.5 KB

**Combined**:
- With embedding: 3.6 KB + 3.5 KB = **7.1 KB per video**
- Without embedding: **3.5 KB per video**

### Collection Storage

| Videos | With Embeddings | Without Embeddings | Increase |
|--------|-----------------|-------------------|----------|
| 100 | 710 KB | 350 KB | +360 KB |
| 500 | 3.5 MB | 1.8 MB | +1.7 MB |
| 1000 | 7.1 MB | 3.5 MB | +3.6 MB |
| 2000 | 14.2 MB | 7.0 MB | +7.2 MB |

**Quota Impact**:
- Chrome extension quota: ~50-100 MB (varies by available disk space)
- 1000 videos with embeddings: 7.1 MB (✅ well under quota)
- 2000 videos with embeddings: 14.2 MB (✅ still acceptable)

---

## Performance Characteristics

### Database Operations

**Write Performance** (embedding save):
```
IndexedDB put(): 5-10ms per video
Batch write (100 videos): ~500ms
```

**Read Performance** (embedding load):
```
Single video: 2-5ms
Batch load (100 videos): ~50ms
Full scan (1000 videos): ~100ms (acceptable for query-time search)
```

### Memory Usage

**Service Worker Cache**:
```
1000 videos × 3 KB = 3 MB
Map overhead: ~1 MB
Total: ~4 MB (acceptable)
```

**Temporary Buffers** (during search):
```
Query embedding: 3 KB
Result array (top-100): ~700 KB (100 videos × 7 KB)
Total: <1 MB (acceptable)
```

---

## API Contracts Reference

See `contracts/` directory for detailed API specifications:
- `EmbeddingService.contract.json` - Embedding generation API
- `EmbeddingStore.contract.json` - Similarity search API
- `AICoordinator.contract.json` - Integration points (partial update)

---

## Future Extensions (Out of Scope)

**Not implemented in Phase 7**, but enabled by this data model:

1. **Multi-Modal Embeddings** (Phase 9):
   - Add `thumbnailEmbedding` field (separate 512-dim vector)
   - Add `metadataEmbedding` field (tags/categories combined)
   - Weighted similarity: 0.7×summary + 0.2×thumbnail + 0.1×metadata

2. **Pre-Computed Connections** (separate feature):
   - New `Connection` entity: `{ fromVideoId, toVideoId, similarityScore, type }`
   - Enables "Related Videos" UI without query-time computation
   - Complements (not replaces) query-time search for chat

3. **User Feedback** (Phase 10):
   - Add `relevanceFeedback` field: `{ queryId, wasRelevant: boolean }`
   - Use feedback to tune similarity thresholds
   - Train lightweight re-ranking model

4. **Incremental Updates**:
   - Regenerate embeddings when summaries edited
   - Trigger via `VideoEntry.lastModified` change
   - Background job or manual trigger

---

**End of Data Model**
