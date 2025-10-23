# Research: Connection Discovery Infrastructure

**Feature**: Phase 7 Connection Discovery Infrastructure  
**Date**: 2025-01-16  
**Status**: Complete

## Overview
This document consolidates research decisions for building a semantic connection discovery system that supports Phase 8's conversational RAG chat. All technical unknowns from the Technical Context have been resolved through analysis of existing codebase patterns and proven algorithms.

---

## 1. Embedding Model Selection

**Decision**: Use Ollama's `nomic-embed-text` model for semantic embeddings

**Rationale**:
- **Local-first architecture**: Runs entirely on user's machine via http://127.0.0.1:11434
- **Proven performance**: 768-dimensional embeddings optimized for semantic search
- **Existing integration**: Project already uses Ollama for AI services (see existing AICoordinator.js)
- **Privacy preservation**: No external API calls, all data stays local
- **Resource efficiency**: Embedding generation <500ms per video on typical hardware
- **Graceful degradation**: System works without embeddings via Fast Keyword Strategy

**Alternatives Considered**:
- **OpenAI embeddings (text-embedding-3-small)**: ❌ Rejected - requires external API, violates P3 local-first privacy
- **Sentence-BERT (local Python)**: ❌ Rejected - adds Python dependency, violates P1 vanilla JavaScript architecture
- **TF-IDF only (no embeddings)**: ❌ Rejected - insufficient for semantic similarity, though kept as Fast Keyword fallback

**Implementation Notes**:
- Embedding cache: Session-only (clears on extension restart) to avoid storage bloat
- Batch processing: Generate embeddings on-demand per discovery request
- Error handling: Fall back to Fast Keyword Strategy if Ollama unavailable

---

## 2. Similarity Algorithm Selection

**Decision**: Three-strategy approach with distinct algorithms per strategy

### Fast Keyword Strategy (<100ms)
**Algorithm**: TF-IDF with BM25 weighting + Jaccard similarity for tags/categories

**Rationale**:
- **Speed**: Pure JavaScript computation, no async calls
- **Effectiveness**: Good baseline for tag/category/title matching
- **Existing patterns**: Project already uses Jaccard for tag similarity (see SimilarityMatcher.js)
- **Weighting**: Tags (40%), Categories (40%), Title (20%) based on clarification Q3

**Implementation**:
```javascript
// algorithms/SimilarityMatcher.js - add quickFilter()
function quickFilter(query, videos) {
  // 1. Tokenize query
  // 2. Compute TF-IDF scores for titles
  // 3. Compute Jaccard similarity for tags/categories
  // 4. Weighted sum: tags*0.4 + categories*0.4 + title*0.2
  // 5. Return top N matches
}
```

### Semantic Strategy (<500ms)
**Algorithm**: Cosine similarity on nomic-embed-text embeddings

**Rationale**:
- **Semantic depth**: Captures meaning beyond keywords (summaries + notes)
- **Proven approach**: Cosine similarity standard for vector embeddings
- **Weighting**: Summaries (70%), Notes (30% adaptive) based on clarification Q1
- **Adaptive notes**: Empty notes don't drag scores down (handled in preprocessing)

**Implementation**:
```javascript
// services/ConnectionDiscovery.js - add semanticStrategy()
async function semanticStrategy(query, videos) {
  // 1. Generate query embedding via Ollama
  // 2. Retrieve/generate video embeddings (summaries + notes)
  // 3. Compute cosine similarity per video
  // 4. Weighted average: summary*0.7 + notes*0.3 (if notes exist)
  // 5. Return top N matches with scores
}
```

### Cross-Domain Strategy (<2s)
**Algorithm**: Multi-signal fusion with adaptive weighting

**Rationale**:
- **Exploration**: Finds non-obvious connections across signals
- **Flexibility**: Adapts weights based on query patterns (clarification Q2)
- **Signals**: Structural patterns (tags/categories), semantic patterns (summaries/notes), temporal patterns (deferred to Phase 8)
- **Baseline weighting**: 33/33/33 → adaptive based on signal strength

**Implementation**:
```javascript
// services/ConnectionDiscovery.js - add crossDomainStrategy()
async function crossDomainStrategy(query, videos) {
  // 1. Compute structural score (Fast Keyword Strategy)
  // 2. Compute semantic score (Semantic Strategy)
  // 3. Detect query type (keywords vs semantic)
  // 4. Adaptive weighting: keyword-heavy → 70/20/10, semantic-heavy → 20/70/10
  // 5. Fusion: weighted average of normalized scores
  // 6. Return top N matches
}
```

**Alternatives Considered**:
- **Single algorithm for all strategies**: ❌ Rejected - cannot meet <100ms for Fast Keyword
- **LSH (Locality-Sensitive Hashing)**: ❌ Rejected - overkill for 500-1000 video scale
- **Graph-based algorithms (PageRank)**: ⏳ Deferred - Phase 8 enhancement for connection traversal

---

## 3. Storage Architecture

**Decision**: IndexedDB v3 schema with `knowledgeConnections` store + session-only embedding cache

**Rationale**:
- **Existing infrastructure**: Project uses IndexedDB v3 (YouTubeCollections database)
- **Persistence**: Connections stored permanently, embeddings cached per session
- **Performance**: IndexedDB indexed queries fast for typical scale (500-1000 videos)
- **Storage efficiency**: Connections ~1KB each, embeddings 3KB each (768 floats)
- **Constraint compliance**: <50MB storage (typical: 1000 videos × 4KB = 4MB)

**Schema Design**:
```javascript
// knowledgeConnections store (existing)
{
  id: "uuid",                    // Connection identifier
  sourceVideoId: "string",       // Origin video
  targetVideoId: "string",       // Related video
  connectionType: "thematic|sequential|complementary|same-creator",
  confidence: 0.0-1.0,           // Similarity score
  reasoning: "string",           // AI-generated explanation
  evidence: ["quote1", "quote2"],// Source excerpts
  discoveredAt: timestamp,       // Creation time
  strategy: "fast|semantic|cross-domain", // Discovery method
  metadata: {}                   // Extensible
}

// Session cache (in-memory Map)
embeddingCache = new Map([
  ["videoId-summary", Float32Array(768)],
  ["videoId-notes", Float32Array(768)]
])
```

**Alternatives Considered**:
- **Separate embeddings store**: ❌ Rejected - storage bloat (1000 videos × 3KB = 3MB), session-only sufficient
- **SQLite**: ❌ Rejected - not natively supported in Chrome Extensions
- **LocalStorage**: ❌ Rejected - 5MB limit insufficient, synchronous API blocks UI

**Migration Plan**:
- ✅ knowledgeConnections store already exists in v3 schema
- ✅ No migration needed (new feature, no schema changes)
- Session cache: Implement as service worker global variable

---

## 4. Testing Strategy

**Decision**: Three-tier testing matching project conventions

### Unit Tests (Algorithm Validation)
**Approach**: Test HTML files with embedded QUnit-style tests

**Rationale**:
- **Existing pattern**: Project uses test HTML files (see test-*.html in workspace root)
- **Fast feedback**: Open in browser, instant results
- **No build tools**: Aligns with P1 vanilla JavaScript architecture
- **Coverage targets**:
  - `SimilarityMatcher.quickFilter()`: TF-IDF correctness, Jaccard edge cases
  - Cosine similarity: Vector math validation
  - Adaptive weighting: Weight adjustment logic

**Implementation**:
```html
<!-- tests/test-similarity-algorithms.html -->
<script type="module">
import { SimilarityMatcher } from '../algorithms/SimilarityMatcher.js';

// Test Fast Keyword Strategy
function testQuickFilter() {
  const videos = [
    { title: "Python tutorial", tags: ["python", "coding"], categories: ["Education"] },
    { title: "JavaScript basics", tags: ["javascript", "web"], categories: ["Education"] }
  ];
  const results = SimilarityMatcher.quickFilter("python programming", videos);
  assert(results[0].videoId === videos[0].id, "TF-IDF ranks Python video first");
}
</script>
```

### Integration Tests (API Contracts)
**Approach**: Contract tests validating public API schemas

**Rationale**:
- **Phase 8 dependency**: Chat interface relies on stable programmatic API
- **Test-driven design**: Write tests before implementation (Phase 1)
- **Schema validation**: Request/response format correctness
- **Coverage targets**:
  - `ConnectionDiscovery.getConnections(videoId)` → returns ConnectionList
  - `ConnectionDiscovery.discoverConnections(query, options)` → returns ScoredConnections
  - `ConnectionDiscovery.expandViaConnections(videoId, depth)` → returns ConnectionGraph

**Implementation**:
```javascript
// tests/contract/test-connection-discovery-api.js
async function testGetConnections() {
  const result = await ConnectionDiscovery.getConnections("video123");
  
  // Schema validation
  assert(Array.isArray(result.connections), "Returns connection array");
  assert(result.connections[0].hasOwnProperty("sourceVideoId"), "Has sourceVideoId field");
  assert(result.connections[0].hasOwnProperty("targetVideoId"), "Has targetVideoId field");
  assert(result.connections[0].hasOwnProperty("connectionType"), "Has connectionType field");
  assert(result.connections[0].hasOwnProperty("confidence"), "Has confidence field");
}
```

### Manual Tests (Browser Extension)
**Approach**: Quickstart scenarios executed in live extension

**Rationale**:
- **End-to-end validation**: Tests full stack (UI → Service Worker → IndexedDB)
- **Performance validation**: Measure actual latency (<500ms target)
- **User experience**: Catch UI issues, strategy selection correctness
- **Coverage targets**: Quickstart.md scenarios (defined in Phase 1)

---

## 5. AI Orchestration Strategy

**Decision**: AICoordinator service handles strategy selection based on query complexity

**Rationale**:
- **Existing service**: Project has AICoordinator.js for AI coordination
- **Dynamic selection**: Choose strategy based on query analysis
- **User control**: Allow manual override in settings
- **Performance optimization**: Avoid expensive strategies for simple queries

**Selection Logic**:
```javascript
// services/AICoordinator.js - add selectDiscoveryStrategy()
function selectDiscoveryStrategy(query, userPreferences) {
  // 1. Analyze query complexity
  const hasSemanticIntent = detectSemanticQuery(query); // "explain", "similar to", "related"
  const hasKeywords = detectKeywords(query); // specific tags/categories
  
  // 2. Check user preferences
  if (userPreferences.forceStrategy) return userPreferences.forceStrategy;
  
  // 3. Select strategy
  if (hasKeywords && !hasSemanticIntent) return "fast"; // <100ms
  if (hasSemanticIntent && !hasKeywords) return "semantic"; // <500ms
  return "cross-domain"; // <2s, exploration mode
}
```

**Alternatives Considered**:
- **Always use Cross-Domain**: ❌ Rejected - unnecessary latency for simple queries
- **User manual selection only**: ❌ Rejected - poor UX, requires technical knowledge
- **ML-based selection**: ⏳ Deferred - Phase 8 enhancement based on usage patterns

---

## 6. Performance Optimization

**Decision**: Multi-level caching + lazy embedding generation

**Rationale**:
- **Memory constraint**: <100MB total footprint
- **Storage constraint**: <50MB IndexedDB
- **Latency targets**: <500ms p95 for discovery

**Optimization Strategies**:

### 6.1 Embedding Cache (Session-Only)
- **Why**: Avoid redundant Ollama calls (each call ~200-300ms)
- **How**: Service Worker global Map, keyed by `${videoId}-${field}`
- **Eviction**: Cleared on extension restart (no persistence)
- **Size**: ~3KB per embedding × 1000 videos = 3MB max

### 6.2 Lazy Embedding Generation
- **Why**: Don't embed all videos upfront
- **How**: Generate embeddings on first discovery request per video
- **Fallback**: Use Fast Keyword Strategy while embeddings generate

### 6.3 Result Pagination
- **Why**: Don't compute scores for all videos
- **How**: Top-K algorithm (heap-based), return first 20-50 results
- **User experience**: "Load more" button for deeper results

### 6.4 Debounced Discovery
- **Why**: Avoid redundant searches during typing
- **How**: 300ms debounce on query input (Phase 8 chat UI)

**Measurement Plan**:
- Use `performance.mark()` / `performance.measure()` for latency tracking
- Log strategy selection decisions for analysis
- Add metrics to Phase 8 chat UI (search time, result count)

---

## 7. Connection Type Classification

**Decision**: Four connection types with strategy-specific detection

**Rationale**:
- **User value**: Different connection types serve different exploration goals
- **Classification logic**: Based on similarity scores + video metadata
- **Types defined in spec**: Thematic, Sequential, Complementary, Same-Creator

**Classification Rules**:

### Thematic Connections (Concept Overlap)
- **Detection**: High tag/category Jaccard similarity (>0.6) OR high semantic similarity (>0.7)
- **Strategy**: Any strategy can detect
- **Evidence**: Shared tags, categories, or similar summary concepts

### Sequential Connections (Learning Path)
- **Detection**: Keywords like "introduction", "advanced", "part 2" in titles OR lower complexity → higher complexity
- **Strategy**: Cross-Domain Strategy (analyzes structural patterns)
- **Evidence**: Title patterns, notes mentioning prerequisites

### Complementary Connections (Different Perspectives)
- **Detection**: Moderate semantic similarity (0.4-0.6) + different tags/categories
- **Strategy**: Cross-Domain Strategy (fusion detects this pattern)
- **Evidence**: Similar topics, different approaches

### Same-Creator Connections (Channel Grouping)
- **Detection**: Matching channel metadata + any similarity score >0.3
- **Strategy**: Fast Keyword Strategy (channel metadata available)
- **Evidence**: Same channel, related content

**Implementation**:
```javascript
// services/ConnectionDiscovery.js - add classifyConnectionType()
function classifyConnectionType(sourceVideo, targetVideo, scores) {
  // Check Same-Creator first (explicit metadata)
  if (sourceVideo.channel === targetVideo.channel && scores.overall > 0.3) {
    return "same-creator";
  }
  
  // Check Sequential patterns
  if (detectSequentialPattern(sourceVideo, targetVideo)) {
    return "sequential";
  }
  
  // Check Thematic (high similarity)
  if (scores.overall > 0.7 || scores.tags > 0.6) {
    return "thematic";
  }
  
  // Check Complementary (moderate semantic, different tags)
  if (scores.semantic > 0.4 && scores.semantic < 0.6 && scores.tags < 0.3) {
    return "complementary";
  }
  
  // Default to thematic
  return "thematic";
}
```

---

## 8. Graceful Degradation

**Decision**: Three-tier fallback strategy aligning with Constitution P2

**Rationale**:
- **Ollama unavailable**: User hasn't installed or started Ollama
- **Slow embeddings**: Ollama under heavy load
- **Storage limits**: User approaching IndexedDB quota

**Degradation Tiers**:

### Tier 1: Full AI Enhancement (Ideal State)
- ✅ All three strategies available
- ✅ Semantic and Cross-Domain use embeddings
- ✅ Connections persisted to IndexedDB

### Tier 2: AI Enhanced (Ollama Unavailable)
- ⚠️ Semantic and Cross-Domain disabled
- ✅ Fast Keyword Strategy still works (no embeddings needed)
- ✅ Connections persisted to IndexedDB

### Tier 3: Basic (Storage Full)
- ⚠️ No connection persistence
- ✅ All strategies compute ephemeral connections
- ✅ Results still displayed (not saved)

**User Messaging**:
- Display banner: "Install Ollama for semantic search" (Tier 2)
- Display banner: "Clear storage to save connections" (Tier 3)
- Log warnings to console (debug mode)

---

## 9. Evidence and Reasoning Generation

**Decision**: AI-generated reasoning for Semantic and Cross-Domain strategies only

**Rationale**:
- **User trust**: Explain why connections exist (not black-box scores)
- **Debugging**: Validate connection quality during development
- **Phase 8 integration**: Reasoning displayed in chat responses

**Implementation Approach**:

### Fast Keyword Strategy (No AI Reasoning)
- **Reasoning**: Template-based (e.g., "Shares tags: python, coding")
- **Evidence**: List of matching tags/categories
- **Performance**: <1ms generation (no LLM calls)

### Semantic Strategy (AI Reasoning)
- **Reasoning**: Use Ollama to generate 1-2 sentence explanation
- **Evidence**: Extract relevant quotes from summaries/notes
- **Performance**: +100-200ms per connection (acceptable within <500ms budget)
- **Prompt**: "Explain why these videos are related: [summary1] vs [summary2]"

### Cross-Domain Strategy (AI Reasoning)
- **Reasoning**: Fusion explanation (e.g., "Semantic match + same creator")
- **Evidence**: Combine structural and semantic evidence
- **Performance**: +100-200ms (same as Semantic)

**Example Output**:
```javascript
{
  connectionType: "thematic",
  confidence: 0.85,
  reasoning: "Both videos explain Python decorators with practical examples, sharing core concepts like function wrapping and metaprogramming.",
  evidence: [
    "Video A summary: '...decorators allow you to modify function behavior...'",
    "Video B summary: '...wrap functions to add functionality without changing their code...'"
  ],
  strategy: "semantic"
}
```

---

## 10. Scale and Performance Validation

**Decision**: Target 500-1000 video collections, validate at 1000-video scale

**Rationale**:
- **Typical usage**: Most users have <500 saved videos (based on user scenarios)
- **Stress testing**: Validate at 2× typical to ensure headroom
- **Performance degradation**: Acceptable if gradual (e.g., 500ms → 800ms at 2000 videos)

**Performance Targets by Scale**:

| Collection Size | Fast Keyword | Semantic | Cross-Domain |
|----------------|-------------|----------|--------------|
| 100 videos     | <50ms       | <200ms   | <500ms       |
| 500 videos     | <80ms       | <400ms   | <1.5s        |
| 1000 videos    | <100ms      | <500ms   | <2s          |
| 2000 videos    | <150ms      | <800ms   | <3s          |

**Bottleneck Analysis**:
- **Fast Keyword**: O(n) tag/category matching → linear scaling
- **Semantic**: O(n) cosine similarity → linear scaling, bottleneck is embedding generation
- **Cross-Domain**: O(2n) fusion → linear scaling, bottleneck is dual strategy computation

**Optimization Thresholds**:
- If >1000 videos: Enable pagination (compute top 100, load more on demand)
- If >2000 videos: Add index pre-filtering (filter by date/category before similarity)

---

## Summary of Research Findings

All technical unknowns have been resolved. Key decisions:

1. **Embedding Model**: nomic-embed-text via Ollama (local, 768-dim)
2. **Algorithms**: TF-IDF+Jaccard (Fast), Cosine (Semantic), Multi-signal fusion (Cross-Domain)
3. **Storage**: IndexedDB knowledgeConnections + session embedding cache
4. **Testing**: Unit (test HTML), Integration (contract tests), Manual (quickstart)
5. **Orchestration**: AICoordinator strategy selection based on query complexity
6. **Performance**: Multi-level caching, lazy embeddings, result pagination
7. **Connection Types**: Four types with strategy-specific classification logic
8. **Degradation**: Three-tier fallback (Full AI → AI Enhanced → Basic)
9. **Reasoning**: AI-generated for Semantic/Cross-Domain, template for Fast Keyword
10. **Scale**: Validated at 1000 videos, graceful degradation to 2000

**No NEEDS CLARIFICATION remain** - Ready for Phase 1 design.
