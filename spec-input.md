# Feature Specification: Semantic Search Foundation for Conversational Chat

**Feature ID**: 005-implement-phase-7  
**Branch**: `005-implement-phase-7`  
**Purpose**: Enable Phase 8 conversational RAG chat by building query-time semantic search infrastructure

---

## Feature Overview

Build a semantic search system that enables users to query their video collection through natural language in Phase 8 chat. The system generates embeddings at save time and performs cosine similarity search when users ask questions. This follows modern RAG architecture (LangChain, LlamaIndex) where user questions dynamically determine relevant content at query time, rather than pre-computing connections.

**Key Principle**: Embeddings are generated once (reusable), connections are discovered per query (fresh relevance).

---

## User Stories

### Story 1: Automatic Embedding Generation
**As a** user saving a video  
**I want** embeddings generated automatically from the summary  
**So that** my videos become semantically searchable for Phase 8 chat

**Acceptance Criteria**:
- When I save a video with AI-generated summary, embedding is created automatically
- Embedding is 768-dimensional vector from Ollama embeddinggemma:latest  model
- Embedding stored in `videoEntries.embedding` field (IndexedDB)
- Process takes <200ms per video (non-blocking)
- Works offline (fails gracefully if Ollama unavailable)

### Story 2: Query-Time Semantic Search
**As a** Phase 8 chat user (future)  
**I want** to ask questions and find relevant videos  
**So that** I can get answers synthesized from my collection

**Acceptance Criteria**:
- Given user query "explain Python decorators", system finds top-5 most relevant videos
- Relevance determined by cosine similarity between query embedding and video embeddings
- Search completes in <100ms for 1000 videos
- Results ranked by similarity score (0.0-1.0)
- Returns video metadata + similarity score for RAG context building

### Story 3: Backfill Existing Videos
**As a** user upgrading to Phase 7  
**I want** embeddings generated for my existing videos  
**So that** all videos are searchable, not just new ones

**Acceptance Criteria**:
- Script processes all videos without embeddings
- Only generates embeddings for videos with summaries (skips videos without AI insights)
- Progress logged to console (e.g., "Processing 15/100...")
- Handles errors gracefully (continues processing remaining videos)
- Can be run via npm script or UI button

---

## Functional Requirements

### FR1: Embedding Generation Service
**Priority**: P0 (Core)  
**Description**: Service to generate 768-dimensional embeddings via Ollama embeddinggemma:latest 

**Requirements**:
- `EmbeddingService.generateEmbedding(text)` method
- Calls Ollama API at http://127.0.0.1:11434/api/embeddings
- Truncates long text to fit 8192 token limit (safe: 8000 chars)
- Returns Float32Array of 768 dimensions
- Verifies embeddinggemma:latest  returns normalized vectors (magnitude ≈ 1.0 ± 0.01)
- Documents whether cosine similarity or dot product should be used
- Throws descriptive errors for invalid responses

### FR2: Query-Time Similarity Search
**Priority**: P0 (Core)  
**Description**: Find top-K most similar videos for a given query embedding

**Requirements**:
- `EmbeddingStore.findSimilar(queryEmbedding, topK)` method
- Computes similarity using:
  - **Dot product** if embeddings are normalized (faster, ~20-30% speed boost)
  - **Cosine similarity** if embeddings are not normalized (fallback)
- Returns top-K videos sorted by similarity (highest first)
- Optional `minSimilarity` threshold (default: 0.3)
- Returns video objects with added `similarityScore` field
- Performance: <50ms for 1000 videos (dot product path), <100ms (cosine path)

### FR3: AICoordinator Integration
**Priority**: P0 (Core)  
**Description**: Auto-generate embeddings during video save workflow

**Requirements**:
- Embeddings generated after summary in `AICoordinator.processVideo()` pipeline
- Stored in `results.aiInsights.embedding` field
- Non-critical: embedding failure doesn't stop video save
- Progress callback emits 'generating-embedding' stage
- Persisted to IndexedDB when video saved

### FR4: Service Worker Cache
**Priority**: P1 (Performance)  
**Description**: Session-only cache to avoid redundant database reads

**Requirements**:
- Embeddings cached in Service Worker memory (Map structure)
- Keyed by videoId (no field-level granularity needed)
- Cleared on Service Worker restart (no persistence)
- Cache checked before database in `EmbeddingStore.findSimilar()`
- Performance: cached queries <10ms vs <100ms uncached

### FR5: Backfill Script
**Priority**: P1 (Migration)  
**Description**: One-time script to generate embeddings for existing videos

**Requirements**:
- Finds all videos with summaries but no embeddings
- Generates embeddings sequentially (avoid overwhelming Ollama)
- Logs progress and errors to console
- Saves embeddings back to videoEntries store
- Runnable via `npm run backfill-embeddings`

### FR6: Integration Tests
**Priority**: P0 (Quality)  
**Description**: Validate end-to-end embedding generation and search flow

**Requirements**:
- Test: Save video → embedding generated (768 dimensions)
- Test: Query search → finds semantically similar videos
- Test: Performance <100ms for 100 videos (scales to 1000)
- Test: Handles edge cases (no embeddings, empty query)
- Uses Node.js test format (not HTML files)

### FR7: Documentation
**Priority**: P2 (Onboarding)  
**Description**: Document Phase 7 architecture and chat-first philosophy

**Requirements**:
- Update README.md with Phase 7 section
- Update .github/copilot-instructions.md with architectural changes
- Add code comments explaining query-time retrieval rationale
- Document performance characteristics (<100ms queries, <50MB storage)

---

## Technical Architecture

### System Components

**Services Layer**:
- `EmbeddingService` (NEW) - Generate embeddings via Ollama
- `EmbeddingStore` (NEW) - Query-time similarity search
- `AICoordinator` (MODIFY) - Add embedding generation after summary step

**Background Layer**:
- `background.js` (MODIFY) - Add Service Worker embedding cache

**Data Layer**:
- IndexedDB `videoEntries` store (MODIFY) - Add `embedding` field (Float32Array, 768 dimensions)
- Service Worker global Map (NEW) - Session-only cache

**Testing Layer**:
- `tests/integration/embedding-search.test.js` (NEW) - End-to-end validation

### Data Flow

```
┌─────────────────────┐
│  User Saves Video   │
└──────────┬──────────┘
           │
           ↓
┌─────────────────────────────┐
│  AICoordinator.processVideo │
│  1. Generate summary        │
│  2. Generate embedding  ←───┼─── EmbeddingService (Ollama API)
│  3. Return results          │
└──────────┬──────────────────┘
           │
           ↓
┌─────────────────────────────┐
│  VideoEntryRepository.save  │
│  Store embedding in IDB     │
└─────────────────────────────┘

┌──────────────────────────┐
│  Phase 8 Chat Query      │  (Future)
└──────────┬───────────────┘
           │
           ↓
┌─────────────────────────────────┐
│  EmbeddingService               │
│  1. Generate query embedding    │
└──────────┬──────────────────────┘
           │
           ↓
┌─────────────────────────────────┐
│  EmbeddingStore.findSimilar     │
│  1. Load all video embeddings   │ ← Check Service Worker cache first
│  2. Compute cosine similarity   │
│  3. Sort by score               │
│  4. Return top-K videos         │
└──────────┬──────────────────────┘
           │
           ↓
┌──────────────────────────────────┐
│  ChatRAG (Phase 8)               │
│  Build context from videos       │
│  Send to Ollama for answer       │
└──────────────────────────────────┘
```

### Storage Schema

**VideoEntry (Extended)**:
```typescript
{
  id: string,
  title: string,
  summary: string,  // Required for embedding generation
  embedding: Float32Array | null,  // NEW: 768-dimensional vector
  // ... existing fields unchanged
}
```

**Service Worker Cache**:
```typescript
// In-memory Map, cleared on restart
embeddingCache = new Map<string, Float32Array>([
  ["videoId-abc123", Float32Array(768)],
  ["videoId-def456", Float32Array(768)]
])
```

### Algorithms

**Similarity Computation** (choose based on normalization check):

**Option 1: Dot Product** (if vectors normalized):
```
similarity(A, B) = dot(A, B) = Σ(Ai × Bi)

Faster because:
- No square root computation
- No division
- Identical to cosine similarity when ||A|| = ||B|| = 1
```

**Option 2: Cosine Similarity** (if vectors not normalized):
```
similarity(A, B) = dot(A, B) / (||A|| × ||B||)

Where:
- dot(A, B) = Σ(Ai × Bi)
- ||A|| = sqrt(Σ(Ai²))
```

**Performance**: O(n) for n videos, acceptable for 500-1000 scale.  
**Expected**: Dot product ~35-50ms, cosine similarity ~50-100ms for 1000 videos.

---

## Non-Functional Requirements

### Performance
- **Embedding generation**: <200ms per video
- **Query-time search**: <50ms for 1000 videos (dot product path), <100ms (cosine path)
- **Cached queries**: <10ms
- **Memory footprint**: <100MB total (including cache)
- **Storage overhead**: <50MB for 1000 videos (50KB per embedding)
- **Optimization**: Dot product 20-30% faster than cosine similarity for normalized vectors

### Scalability
- Graceful degradation: 1000 videos → 2000 videos should be <2x slower
- No HNSW optimization needed (premature at current scale)
- Pagination possible in Phase 8 if needed

### Reliability
- Embedding failure doesn't block video save
- Graceful Ollama unavailability (skip embeddings, continue save)
- Cache cleared safely on Service Worker restart
- No data loss if embedding generation fails

### Maintainability
- Vanilla JavaScript (no build tools)
- Clear separation: EmbeddingService (generation) vs EmbeddingStore (search)
- Well-documented: code comments explain why query-time retrieval
- Test coverage: integration tests validate end-to-end flow

---

## Technology Stack

**Language**: Vanilla JavaScript ES6+ (no build tools, no TypeScript)  
**AI Model**: Ollama embeddinggemma:latest  (768 dimensions, local)  
**Storage**: IndexedDB v3 (existing schema, add embedding field)  
**Cache**: Service Worker global Map (session-only)  
**Testing**: Node.js test runner (import assert from 'node:assert/strict')  
**Platform**: Chrome Extension Manifest V3

**No new dependencies** - uses existing infrastructure (Ollama, IndexedDB, idb-compat.js).

---

## Success Criteria

Phase 7 is complete when:

1. ✅ Embeddings automatically generated when saving videos
2. ✅ `EmbeddingStore.findSimilar()` returns top-K semantically similar videos
3. ✅ Normalization verified: embeddinggemma:latest  returns normalized vectors (magnitude ≈ 1.0)
4. ✅ Performance: <50ms query time for 1000 videos (dot product optimization)
5. ✅ Integration tests pass (save→embed, query→search, normalization check)
6. ✅ Backfill script works for existing videos
7. ✅ Documentation updated (README, copilot-instructions, dot product rationale)
8. ✅ Phase 8 ready: ChatRAG can call `EmbeddingStore.findSimilar()` to build context

---

## Future Enhancements (Phase 8+)

**Not in scope for Phase 7**, but enabled by this foundation:

- **Phase 8**: Conversational chat interface using semantic search
- **Phase 9**: Multi-modal embeddings (thumbnails, video metadata)
- **Phase 10**: User feedback on relevance (improve similarity thresholds)
- **Future**: HNSW optimization if scale exceeds 2000 videos

---

## Constitutional Alignment

**P1 - Zero Build Complexity**: ✅ Vanilla JavaScript, edit-reload workflow preserved  
**P2 - Progressive Enhancement**: ✅ Works without embeddings (search by tags/title still available)  
**P3 - Local-First AI**: ✅ All embedding generation via local Ollama  
**P4 - Knowledge Transformation**: ✅ Transforms video collection into queryable semantic space  
**P5 - Simplicity First**: ✅ 7 tasks (~8 hours) vs original 37 tasks (~40 hours)

---

## Implementation Effort

**Total**: 7 tasks, ~8 hours

| Task | Component | Effort |
|------|-----------|--------|
| 001 | EmbeddingService | 1.5h |
| 002 | EmbeddingStore | 1.5h |
| 003 | AICoordinator Integration | 0.5h |
| 004 | Service Worker Cache | 1h |
| 005 | Backfill Script | 1.5h |
| 006 | Integration Tests | 1.5h |
| 007 | Documentation | 0.5h |

---

## Appendix: Why Query-Time Retrieval?

**Modern RAG systems (LangChain, LlamaIndex, production systems) use query-time retrieval because**:

1. **User's question determines relevance** - Pre-computed connections can't predict what user will ask
2. **Always fresh** - No stale cached connections, no refresh jobs needed
3. **Simpler architecture** - No connection persistence layer, no batch discovery
4. **Flexible criteria** - Different queries can use different similarity strategies
5. **Proven approach** - Industry standard for RAG (Retrieval-Augmented Generation)

**Pre-computed connections would be useful for**: Browseable knowledge graph UI, force-directed visualization, "Videos Related to X" feature (separate from chat).

**For chat RAG**: Query-time retrieval is the correct choice.

---

## Appendix: Dot Product vs Cosine Similarity

**Key Insight**: Most modern embedding models (including embeddinggemma:latest ) return **normalized vectors** (magnitude = 1.0).

**Mathematical Equivalence**:
```
Cosine similarity: cos(θ) = dot(A, B) / (||A|| × ||B||)

When ||A|| = ||B|| = 1 (normalized):
cos(θ) = dot(A, B) / (1 × 1) = dot(A, B)

Result: Dot product = Cosine similarity (when normalized)
```

**Performance Advantage**:
- Dot product: Just multiply and sum (O(d) where d = 768)
- Cosine similarity: Multiply, sum, PLUS compute 2 magnitudes (2 × O(d) square roots + division)
- Speed gain: ~20-30% faster (50ms → 35ms for 1000 videos)

**Implementation Strategy**:
1. Check embeddinggemma:latest  vector magnitude on first embedding (Task 001)
2. If magnitude ≈ 1.0 (± 0.01), use dot product (faster)
3. If magnitude varies, use cosine similarity (safer)
4. Document choice in code comments

**Reference**: Based on "Cosine Similarity is Dead. Long Live Cosine Similarity" (Lighthouse Newsletter, 2025)

---

## References

- Ollama API: https://github.com/ollama/ollama/blob/main/docs/api.md
- embeddinggemma:latest  model: https://ollama.com/library/embeddinggemma:latest 
- LangChain RAG: https://python.langchain.com/docs/tutorials/rag/
- LlamaIndex concepts: https://docs.llamaindex.ai/en/stable/understanding/
- Cosine similarity: https://en.wikipedia.org/wiki/Cosine_similarity
- Dot product optimization: https://lighthousenewsletter.com/blog/cosine-similarity-is-dead-long-live-cosine-similarity

---

**End of Specification**

This document is input to GitHub Speckit `specify` command to auto-generate plan.md, research.md, quickstart.md, data-model.md, and contracts/.
