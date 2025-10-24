# Feature Specification: Semantic Search Foundation for Conversational Chat

**Feature Branch**: `005-semantic-search-foundation`  
**Created**: 2025-10-24  
**Status**: Draft  
**Input**: User description: "Semantic Search Foundation for Conversational Chat"

## Execution Flow (main)
```
1. Parse user description from Input
   → Feature: Build semantic search infrastructure for Phase 8 conversational chat
2. Extract key concepts from description
   → Actors: Users saving videos, future chat users
   → Actions: Generate embeddings, search by meaning, backfill existing videos
   → Data: Video summaries, 768-dimensional embeddings, similarity scores
   → Constraints: <100ms search time, local Ollama only, no build tools
3. For each unclear aspect:
   → All aspects clearly defined in input specification
4. Fill User Scenarios & Testing section
   → Three clear flows: save-with-embedding, query-search, backfill
5. Generate Functional Requirements
   → 7 requirements identified: embedding generation, similarity search, integration, cache, backfill, tests, docs
6. Identify Key Entities
   → VideoEntry (extended), EmbeddingCache, SimilarityResult
7. Run Review Checklist
   → No implementation details leaked
   → All requirements testable
8. Return: SUCCESS (spec ready for planning)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

---

## User Scenarios & Testing

### Primary User Story
Users want to find relevant videos by asking natural language questions instead of browsing tags or titles. When a user saves a video with an AI-generated summary, the system automatically makes that video semantically searchable. Later, when users ask questions like "explain Python decorators" in Phase 8 chat, the system finds the most relevant videos from their collection based on meaning, not just keywords.

### Acceptance Scenarios

#### Scenario 1: Automatic Semantic Indexing
1. **Given** a user has installed the extension with Ollama running locally  
   **When** they save a YouTube video with an AI-generated summary  
   **Then** the system generates a 768-dimensional semantic embedding automatically  
   **And** the embedding is stored with the video for future searches  
   **And** the process completes in under 200ms without blocking the save

#### Scenario 2: Semantic Question Answering (Phase 8 Preparation)
1. **Given** a user has 100 videos with embeddings in their collection  
   **When** a chat query "explain Python decorators" is processed  
   **Then** the system finds the top-5 most semantically similar videos  
   **And** results are ranked by relevance score (0.0 to 1.0)  
   **And** the search completes in under 100ms  
   **And** results include video metadata needed for context building

#### Scenario 3: Migrating Existing Collection
1. **Given** a user has 50 existing videos with summaries but no embeddings  
   **When** they run the backfill process  
   **Then** embeddings are generated for all videos with summaries  
   **And** videos without summaries are skipped  
   **And** progress is logged to console (e.g., "Processing 15/50...")  
   **And** errors don't stop processing of remaining videos

### Edge Cases
- **What happens when Ollama is unavailable during video save?**  
  → System gracefully skips embedding generation, video still saves successfully
  
- **What happens when searching with no embeddings?**  
  → System returns empty results, user can still search by tags/titles
  
- **What happens when embedding generation fails mid-save?**  
  → Video save continues, embedding field remains null, user can retry later via backfill
  
- **What happens with very long video summaries (>8000 characters)?**  
  → System truncates to 8000 characters before sending to embedding model
  
- **What happens with cache on Service Worker restart?**  
  → Cache is cleared (session-only), next search rebuilds cache from database

---

## Requirements

### Functional Requirements

- **FR-001**: System MUST automatically generate 768-dimensional semantic embeddings when users save videos with AI-generated summaries

- **FR-002**: System MUST enable semantic search by computing similarity between a query and all stored video embeddings, returning top-K most relevant results

- **FR-003**: System MUST complete semantic searches in under 100ms for collections of up to 1000 videos

- **FR-004**: System MUST gracefully handle Ollama unavailability by skipping embedding generation while allowing video save to complete successfully

- **FR-005**: System MUST provide a backfill mechanism to generate embeddings for existing videos that have summaries but no embeddings

- **FR-006**: System MUST cache embeddings in session memory to avoid redundant database reads during repeated searches

- **FR-007**: System MUST truncate long text inputs to 8000 characters before embedding generation to stay within model token limits

- **FR-008**: System MUST return similarity scores (0.0 to 1.0) with each search result, enabling relevance-based filtering

- **FR-009**: System MUST use the optimal similarity computation method (dot product for normalized vectors, cosine similarity otherwise) to maximize search performance

- **FR-010**: System MUST log backfill progress to console (processed count, errors) without interrupting on individual failures

### Non-Functional Requirements

- **NFR-001**: Embedding generation MUST complete in under 200ms per video to avoid blocking user workflows

- **NFR-002**: Semantic search MUST achieve <50ms response time for 1000 videos when using dot product optimization

- **NFR-003**: System MUST use less than 100MB total memory including embedding cache

- **NFR-004**: Storage overhead MUST remain under 50MB for 1000 videos (approximately 50KB per embedding)

- **NFR-005**: System MUST work entirely offline using local Ollama instance (no external API calls)

- **NFR-006**: Cache MUST clear automatically on Service Worker restart to prevent stale data

### Key Entities

- **VideoEntry (Extended)**: Represents a saved YouTube video with metadata and semantic embedding
  - Core attributes: id, title, summary, embedding (768-dimensional vector)
  - Embedding field is nullable (null when no summary or generation failed)
  - Relationships: One-to-many with future chat contexts (Phase 8)

- **EmbeddingCache**: Session-only memory cache for performance optimization
  - Attributes: videoId (key), embedding vector (value)
  - Lifespan: Cleared on Service Worker restart
  - Purpose: Avoid redundant database reads during repeated searches

- **SimilarityResult**: Output of semantic search representing relevant video match
  - Attributes: video object (full VideoEntry), similarityScore (0.0-1.0)
  - Sorted by score descending (most relevant first)
  - Used for building Phase 8 chat context

---

## Success Criteria

This feature is complete when:

1. ✅ Users can save videos and embeddings are automatically generated from summaries
2. ✅ System can perform semantic search and return top-K similar videos in under 100ms
3. ✅ Backfill script successfully processes all existing videos with summaries
4. ✅ Embedding generation failures don't prevent video saves
5. ✅ Integration tests validate end-to-end flow: save→embed→search
6. ✅ Performance targets met: <200ms generation, <100ms search for 1000 videos
7. ✅ Documentation updated explaining semantic search architecture and Phase 8 readiness

---

## Scope Boundaries

### In Scope
- Automatic embedding generation during video save workflow
- Query-time semantic similarity search (top-K retrieval)
- Backfill script for existing videos
- Session-only performance cache
- Integration with existing AICoordinator save pipeline
- Performance optimization (dot product vs cosine similarity)

### Out of Scope (Future Phases)
- **Phase 8**: Conversational chat interface using semantic search
- **Phase 9**: Multi-modal embeddings (thumbnails, metadata)
- **Phase 10**: User feedback on search relevance
- **Future**: Advanced indexing (HNSW, Faiss) for >2000 videos
- Pre-computed connection graphs (separate feature from chat)
- Browseable knowledge graph UI
- Real-time embedding updates on summary edits

---

## Dependencies & Assumptions

### Dependencies
- Ollama running locally at http://127.0.0.1:11434
- embeddinggemma:latest  model installed in Ollama
- Existing IndexedDB v3 schema with videoEntries store
- Existing AICoordinator for video processing pipeline
- Chrome Extension Manifest V3 Service Worker environment

### Assumptions
- Videos have AI-generated summaries before embedding generation
- Users have Ollama installed for offline AI capabilities
- Collection size remains under 2000 videos (current scale)
- Embeddings are generated once and reused (not regenerated on edits)
- embeddinggemma:latest  returns normalized vectors (magnitude ≈ 1.0)
- Query-time retrieval is acceptable (<100ms for current scale)

---

## Review & Acceptance Checklist

### Content Quality
- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

### Requirement Completeness
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous  
- [x] Success criteria are measurable
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

---

## Execution Status

- [x] User description parsed
- [x] Key concepts extracted
- [x] Ambiguities marked (none found)
- [x] User scenarios defined
- [x] Requirements generated
- [x] Entities identified
- [x] Review checklist passed

---

## Appendix: Design Rationale

### Why Query-Time Retrieval?

Modern RAG systems (Retrieval-Augmented Generation) use query-time retrieval because the user's question determines relevance. Pre-computed connections cannot predict what users will ask. This approach provides:

- **Always fresh results**: No stale cached connections
- **Flexible criteria**: Different queries can use different strategies
- **Simpler architecture**: No connection persistence layer needed
- **Industry standard**: Matches LangChain, LlamaIndex patterns

Pre-computed connections would be useful for browseable knowledge graphs or "Related Videos" features, but for conversational chat, query-time retrieval is the correct architectural choice.

### Performance Optimization Strategy

Most modern embedding models return normalized vectors (magnitude = 1.0). When vectors are normalized, dot product equals cosine similarity mathematically:

```
Cosine similarity: cos(θ) = dot(A, B) / (||A|| × ||B||)
When ||A|| = ||B|| = 1: cos(θ) = dot(A, B)
```

Dot product is 20-30% faster because it avoids computing magnitudes and division. The system verifies normalization at runtime and chooses the optimal method.

### Storage Efficiency

At 768 dimensions × 4 bytes per float32 = ~3KB per embedding, 1000 videos requires ~30MB storage (well under 50MB target). This enables semantic search without external services or complex indexing infrastructure.

---

**End of Specification**
