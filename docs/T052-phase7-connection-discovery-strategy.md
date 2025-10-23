# Task 052: Phase 7 Connection Discovery Strategy

**Created**: 2025-10-23  
**Status**: Strategy Document  
**Article Reference**: [Cosine Similarity is Dead. Long Live Cosine Similarity](https://lighthousenewsletter.com/blog/cosine-similarity-is-dead-long-live-cosine-similarity)

## Executive Summary

Based on the comprehensive RAG architecture analysis from the Lighthouse Newsletter article, this document outlines the connection discovery strategy for Phase 7, optimized for Chrome extension constraints.

### Key Decisions

- **Performance Budget**: 200-500ms (acceptable with Ollama integration)
- **Priority**: Accuracy over raw speed
- **Ollama Integration**: Required (intelligence-aided discovery)
- **Privacy**: All local (no external APIs)
- **Approach**: **Recipe 4 - On-The-Fly Embedding (The Fresh Data Play)**

## Architecture Overview

### Why Recipe 4 (On-The-Fly Embedding)?

The article presents 6 RAG approaches. We're choosing Recipe 4 because:

1. **High Data Churn**: Users add videos frequently (>10% daily for active users)
2. **Perfect Freshness**: Every new video immediately discoverable
3. **No Re-indexing Pain**: Model updates = change one line of code
4. **Small-Medium Scale**: Hundreds to thousands of videos (not millions)
5. **Chrome Extension Context**: Limited storage, no vector database infrastructure
6. **Local Ollama**: We already have the embedding API available

### The Decision Tree (from Article)

```
Your Scenario:
├─ Query Volume: Low (user-initiated, not millions/day) ✓
├─ Data Freshness: High (videos added frequently) ✓✓✓
├─ Corpus Size: Small-Medium (hundreds-thousands) ✓
├─ Team Capability: Solo/small team, no dedicated ML ✓
├─ Performance Budget: 200-500ms acceptable ✓✓
└─ Accuracy Priority: High ✓✓✓

Recommendation: Recipe 4 (On-The-Fly Embedding)
└─ Fallback: Recipe 1+2 (Local algorithms when Ollama offline)
```

## Three-Tier Discovery Architecture

### Tier 1: Fast Local Filtering (Recipe 1 - BM25/Jaccard)

**Purpose**: Quick candidate selection  
**Latency**: <50ms  
**When**: Always (first pass)

```javascript
// SimilarityMatcher.js (already implemented!)
quickFilter(sourceVideo, corpus, topK = 50) {
  return corpus
    .map(video => ({
      video,
      score: this.jaccardSimilarity(source.title, video.title) * 0.6 +
             this.tagOverlap(source.tags, video.tags) * 0.4
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(result => result.video);
}
```

**Advantages**:
- ⚡ Lightning fast
- 💰 Zero cost
- 🔒 Complete privacy
- 🎯 Works offline

**Limitations**:
- Misses semantic similarity ("React hooks" vs "useState tutorial")
- Keyword-dependent

### Tier 2: Semantic Embedding (Recipe 4 - On-The-Fly)

**Purpose**: True semantic understanding  
**Latency**: 200-500ms  
**When**: When Ollama available AND accuracy needed

```javascript
// ConnectionDiscovery.js enhancement
async discoverConnections(sourceVideo, corpus, options = {}) {
  // STEP 1: Fast local filter (always)
  const candidates = this.quickFilter(sourceVideo, corpus, 50);
  
  // STEP 2: If Ollama available, semantic rerank top candidates
  if (await this.ollamaAvailable()) {
    return await this.semanticRerank(sourceVideo, candidates, 10);
  }
  
  // STEP 3: Fallback to pure local ranking
  return this.localRank(candidates, 10);
}

async semanticRerank(sourceVideo, candidates, topK) {
  // On-the-fly embedding (Recipe 4)
  const sourceEmbedding = await this.embedVideo(sourceVideo);
  
  const embedPromises = candidates.slice(0, 20).map(async candidate => ({
    video: candidate,
    embedding: await this.embedVideo(candidate),
    localScore: this.localSimilarity(sourceVideo, candidate)
  }));
  
  const embedded = await Promise.all(embedPromises);
  
  // Hybrid scoring: 70% semantic + 30% local
  return embedded
    .map(item => ({
      video: item.video,
      semanticScore: this.cosineSimilarity(sourceEmbedding, item.embedding),
      localScore: item.localScore,
      hybridScore: (item.semanticScore * 0.7) + (item.localScore * 0.3)
    }))
    .sort((a, b) => b.hybridScore - a.hybridScore)
    .slice(0, topK);
}
```

**Advantages**:
- 🎭 True semantic understanding
- 🔄 No re-indexing (on-the-fly)
- 💰 Cheap (only top 20 docs embedded)
- 🎚️ Graceful degradation

**Cost Analysis** (from article):
```
On-the-fly embedding (1000 queries/day, 20 docs/query):
- Embedding cost: ~$0/month (local Ollama)
- Storage: $0 (just store text in IndexedDB)
- Latency: 200-500ms per query
- Freshness: Perfect (always current)
- Model switching: Easy (just change model name)
```

### Tier 3: Multi-Strategy Fusion

**Purpose**: Comprehensive relationship discovery  
**Latency**: Variable  
**When**: User-requested deep analysis

Combines:
1. Semantic similarity (Tier 2)
2. Sequential detection (existing algorithm)
3. Complementary analysis (existing algorithm)
4. Author connections (existing algorithm)
5. Temporal patterns (existing algorithm)

## Implementation Strategy

### Phase 7A: Enhance Local Algorithms (Week 1)

**Goal**: Optimize existing Recipe 1 approach

**Tasks**:
1. **Refactor SimilarityMatcher.js**
   - Add `quickFilter()` method for fast BM25-style filtering
   - Optimize Jaccard similarity for performance
   - Add TF-IDF weighting for better keyword matching
   - Implement multi-strategy scoring

2. **Benchmark Current Performance**
   - Test with 100, 500, 1000, 5000 video corpus
   - Measure candidate selection speed
   - Profile bottlenecks

3. **Create Test Suite**
   - Unit tests for each algorithm
   - Performance benchmarks
   - Quality metrics (precision/recall)

**Deliverables**:
- Enhanced `SimilarityMatcher.js`
- Performance benchmarks
- Test coverage report

### Phase 7B: Ollama Embedding Integration (Week 2)

**Goal**: Implement Recipe 4 (On-The-Fly Embedding)

**Tasks**:
1. **Create EmbeddingService.js**
   ```javascript
   class EmbeddingService {
     async embedText(text, model = 'nomic-embed-text') {
       // Call Ollama embeddings API
       const response = await ollamaClient.embed(model, text);
       return response.embedding; // Array of floats
     }
     
     async embedVideo(video) {
       // Combine title + description + tags
       const text = this.prepareTextForEmbedding(video);
       return await this.embedText(text);
     }
     
     cosineSimilarity(vec1, vec2) {
       // Article insight: For normalized embeddings, dot product = cosine
       // But Ollama may not normalize, so use full formula
       const dot = vec1.reduce((sum, val, i) => sum + val * vec2[i], 0);
       const norm1 = Math.sqrt(vec1.reduce((sum, val) => sum + val * val, 0));
       const norm2 = Math.sqrt(vec2.reduce((sum, val) => sum + val * val, 0));
       return dot / (norm1 * norm2);
     }
   }
   ```

2. **Integrate with ConnectionDiscovery.js**
   - Add embedding-based reranking
   - Implement hybrid scoring (semantic + local)
   - Add graceful degradation

3. **Test with Real Ollama Models**
   - Test with `nomic-embed-text` (recommended for embeddings)
   - Compare quality vs local algorithms
   - Measure actual latency

**Deliverables**:
- `EmbeddingService.js`
- Enhanced `ConnectionDiscovery.js`
- Quality comparison report

### Phase 7C: Storage & Caching (Week 3)

**Goal**: Optimize for Chrome extension constraints

**Tasks**:
1. **Connection Storage Schema**
   ```javascript
   // knowledgeConnections store (IndexedDB)
   {
     id: "conn-uuid",
     sourceVideoId: "video-123",
     targetVideoId: "video-456",
     connectionType: "thematic", // sequential, complementary, etc.
     discoveryMethod: "semantic-embedding", // or "local-similarity"
     
     scores: {
       semantic: 0.87,      // From embedding similarity
       local: 0.75,         // From Jaccard/cosine on TF-IDF
       hybrid: 0.83,        // Weighted combination
       confidence: 0.90     // Overall confidence
     },
     
     reasoning: {
       commonThemes: ["React", "hooks", "state management"],
       evidence: ["Title similarity: 85%", "3 shared tags"],
       rationale: "Videos share technical concepts about React hooks"
     },
     
     metadata: {
       ollamaModel: "nomic-embed-text:latest",
       algorithmVersion: "2.0.0",
       discoveredAt: "2025-10-23T10:00:00Z",
       processingTime: 450 // ms
     }
   }
   ```

2. **Implement KnowledgeConnectionRepository**
   - Already exists (found in grep results)
   - Enhance with new schema
   - Add query methods (by source, by type, by strength)

3. **Smart Caching Strategy**
   - Cache embeddings temporarily (session only, not persisted)
   - Cache connection results (1 hour TTL)
   - LRU eviction for memory management

**Deliverables**:
- Updated `KnowledgeConnectionRepository.js`
- Caching layer
- Storage efficiency report

### Phase 7D: UI Integration (Week 4)

**Goal**: Surface connections in UI

**Tasks**:
1. **Connection Display Components**
   - Connection strength visualization
   - Connection type badges
   - "Why this connection?" explanation

2. **Discovery Trigger Points**
   - After video save (optional background discovery)
   - Manual "Find Connections" button
   - Bulk discovery for existing videos

3. **Performance Monitoring**
   - Track discovery latency
   - Monitor Ollama availability
   - User feedback collection

**Deliverables**:
- UI components
- User documentation
- Performance dashboard

## Technical Deep Dive

### Embedding Model Selection

**Recommended**: `nomic-embed-text:latest`

**Rationale**:
- Optimized for semantic search
- 768-dimensional embeddings (reasonable size)
- Good quality/performance balance
- Works well with short texts (video titles/descriptions)

**Alternative**: `mxbai-embed-large:latest`
- Higher quality (larger model)
- 1024 dimensions
- Slower but more accurate

### Cosine Similarity vs Dot Product

**Article Insight**: Modern embeddings are normalized → dot product = cosine similarity

**Our Approach**:
```javascript
cosineSimilarity(vec1, vec2) {
  // Check if normalized (magnitude ≈ 1)
  const norm1 = Math.sqrt(vec1.reduce((s, v) => s + v*v, 0));
  const norm2 = Math.sqrt(vec2.reduce((s, v) => s + v*v, 0));
  
  if (Math.abs(norm1 - 1) < 0.01 && Math.abs(norm2 - 1) < 0.01) {
    // Normalized: use fast dot product
    return vec1.reduce((sum, val, i) => sum + val * vec2[i], 0);
  }
  
  // Not normalized: use full cosine formula
  const dot = vec1.reduce((sum, val, i) => sum + val * vec2[i], 0);
  return dot / (norm1 * norm2);
}
```

### Hybrid Scoring Strategy

**Weighted Combination**:
```javascript
hybridScore = (semanticScore * 0.7) + (localScore * 0.3)
```

**Rationale**:
- Semantic captures meaning (primary)
- Local captures exact matches (secondary)
- Combining both reduces false positives

### Model Deprecation Strategy

**Article Warning**: Pre-embedding requires full re-indexing on model updates

**Our Solution** (Recipe 4):
```javascript
// To switch embedding models:
// 1. Change one line:
const EMBEDDING_MODEL = 'new-model:latest'; // ← Only change needed!

// 2. All future discoveries use new model automatically
// 3. No re-indexing, no downtime, no migration
// 4. Old connections keep their discovery metadata for transparency
```

## Performance Targets

### Latency Goals

| Operation | Target | Acceptable | Unacceptable |
|-----------|--------|------------|--------------|
| Quick filter (Tier 1) | <50ms | <100ms | >200ms |
| Semantic rerank (Tier 2) | 200-300ms | <500ms | >1000ms |
| Full discovery (Tier 3) | <1s | <2s | >5s |

### Quality Metrics

| Metric | Target | Method |
|--------|--------|--------|
| Precision@10 | >0.8 | User feedback on top 10 results |
| Recall@50 | >0.9 | Semantic relevance evaluation |
| False Positive Rate | <0.1 | Manual review of connections |

### Resource Constraints

| Resource | Limit | Strategy |
|----------|-------|----------|
| Memory | <100MB | Session-only embedding cache |
| Storage (IndexedDB) | <50MB | Connection pruning (low confidence) |
| Concurrent Ollama Calls | 3 | Queue management |

## Graceful Degradation

### Ollama Offline Fallback

```javascript
async discoverConnections(sourceVideo, corpus) {
  // Always try Tier 1 (local)
  const candidates = this.quickFilter(sourceVideo, corpus, 50);
  
  // Try Tier 2 (semantic) if available
  if (await this.isOllamaAvailable()) {
    try {
      return await this.semanticRerank(sourceVideo, candidates, 10);
    } catch (error) {
      console.warn('Semantic discovery failed, falling back to local:', error);
      // Continue to Tier 1 fallback
    }
  }
  
  // Fallback: Tier 1 only
  return this.localRank(candidates, 10);
}
```

### Quality Indicators

Show users which method was used:
- 🧠 **Semantic Discovery**: "AI-powered similarity (95% confidence)"
- 🔍 **Keyword Matching**: "Keyword-based similarity (70% confidence)"
- ⚠️ **Offline Mode**: "Limited discovery (Ollama offline)"

## Testing Strategy

### Unit Tests
- Each similarity algorithm
- Embedding service
- Hybrid scoring logic
- Cache management

### Integration Tests
- End-to-end discovery flow
- Ollama integration
- Graceful degradation
- Storage operations

### Performance Tests
- Latency benchmarks (100, 500, 1000, 5000 videos)
- Memory usage profiling
- Concurrent request handling
- Cache hit/miss rates

### Quality Tests
- Manual relevance evaluation
- User acceptance testing
- A/B comparison (local vs semantic)
- Edge cases (empty corpus, single video, etc.)

## User Experience

### Discovery Workflows

**Workflow 1: Save New Video**
```
1. User fills save form
2. Clicks "Save"
3. Video saved to IndexedDB
4. Optional: Background connection discovery triggered
   - Quick filter (Tier 1): <50ms
   - Semantic rerank (Tier 2): 200-500ms
   - Results stored in knowledgeConnections
5. User sees "3 related videos found" notification
```

**Workflow 2: Manual Discovery**
```
1. User views video details
2. Clicks "Find Connections"
3. Modal shows "Discovering connections..."
4. Progress indicator:
   - "Analyzing 500 videos..." (Tier 1)
   - "AI-powered similarity..." (Tier 2)
   - "Found 10 connections" (complete)
5. Results displayed with explanations
```

**Workflow 3: Bulk Discovery**
```
1. User goes to management page
2. Clicks "Discover All Connections"
3. Batch processing:
   - Process N videos concurrently (N=3)
   - Show progress (45/500 videos analyzed)
   - Estimated time remaining
4. Summary report:
   - "Discovered 1,234 connections"
   - "Average: 2.5 connections per video"
   - "Processing time: 3m 45s"
```

## Metrics & Monitoring

### Discovery Metrics
- Connections discovered per video (avg, min, max)
- Discovery latency distribution
- Ollama availability rate
- Cache hit rate
- User feedback (thumbs up/down on connections)

### System Health
- Ollama response time
- IndexedDB performance
- Memory usage trends
- Error rates

### Quality Metrics
- Precision/recall (sampled evaluation)
- User engagement (connection click-through rate)
- False positive reports
- Model performance comparison

## Article Insights Applied

### 1. "Start Simple, Measure, Iterate"
✅ **Applied**: 
- Phase 7A: Enhance local algorithms first
- Benchmark quality and performance
- Only add complexity (embeddings) if needed

### 2. "60% of systems should stop at full-text + query rewriting"
✅ **Applied**:
- We have strong local algorithms (SimilarityMatcher)
- Test if they're "good enough" before adding embeddings
- Keep local as permanent fallback

### 3. "On-the-fly embedding avoids model deprecation pain"
✅ **Applied**:
- Recipe 4 chosen specifically for this
- No pre-indexing = no re-indexing on model updates
- Change model = change one line of code

### 4. "Hybrid search: BM25 for candidates, embeddings for reranking"
✅ **Applied**:
- Tier 1: Quick filter (BM25-style Jaccard)
- Tier 2: Semantic rerank (embeddings on top 20)
- Best of both worlds

### 5. "Data freshness matters more than people think"
✅ **Applied**:
- Users add videos frequently
- On-the-fly = perfect freshness
- No stale embeddings

### 6. "Don't be the 5% solution for a 60% problem"
✅ **Applied**:
- Start with simple local algorithms
- Add embeddings only for top candidates
- No vector database (overkill for Chrome extension)

## Success Criteria

### Phase 7 Complete When:
- [x] Strategy document approved
- [ ] Local algorithms enhanced and benchmarked
- [ ] Ollama embedding integration working
- [ ] Storage schema implemented
- [ ] UI components integrated
- [ ] Tests passing (unit, integration, performance, quality)
- [ ] Documentation complete
- [ ] User acceptance testing passed
- [ ] Performance targets met
- [ ] Quality metrics achieved

### Key Metrics:
- Discovery latency: <500ms (p95)
- Precision@10: >0.8
- Ollama availability: >95% uptime
- User satisfaction: >4/5 rating
- Memory usage: <100MB
- Storage usage: <50MB

## Next Steps

1. **Review this strategy document**
   - Stakeholder approval
   - Technical review
   - User feedback

2. **Create detailed task breakdown**
   - Task 052: Strategy (this document)
   - Task 053: Enhance local algorithms
   - Task 054: Implement embedding service
   - Task 055: Storage & caching
   - Task 056: UI integration

3. **Set up development environment**
   - Ensure Ollama installed
   - Download embedding models
   - Prepare test corpus

4. **Begin Phase 7A**
   - Refactor SimilarityMatcher.js
   - Benchmark current performance
   - Create test suite

---

## References

- [Cosine Similarity is Dead. Long Live Cosine Similarity](https://lighthousenewsletter.com/blog/cosine-similarity-is-dead-long-live-cosine-similarity) - Source article
- `algorithms/SimilarityMatcher.js` - Current implementation
- `services/ConnectionDiscovery.js` - Current discovery system
- `services/AICoordinator.js` - AI orchestration
- `models/KnowledgeConnectionRepository.js` - Storage layer

## Appendix A: Article Decision Tree Applied

```
Question 1: Do you have search at all?
Answer: Yes, we have SimilarityMatcher.js ✓

Question 2: Measure baseline - are users happy?
Answer: Not yet implemented, need to build ✓

Question 3: What's the main complaint?
Answer: N/A (not yet launched)

Decision Path:
├─ Start with: Recipe 1 (BM25/Jaccard) ✓ Already have!
├─ If not enough: Recipe 2 (Query rewriting) - Skip (no queries)
├─ For semantic: Recipe 3 (Hybrid) or Recipe 4 (On-the-fly)
└─ Choose Recipe 4 because:
   ├─ High data churn ✓✓✓
   ├─ Perfect freshness needed ✓✓
   ├─ Small-medium corpus ✓
   ├─ Model deprecation avoidance ✓✓
   └─ Chrome extension (no vector DB) ✓✓✓
```

## Appendix B: Cost-Benefit Analysis

### Recipe 1 (Local Only)
**Pros**: Fast, free, offline, simple  
**Cons**: Misses semantic similarity  
**Verdict**: Good baseline, keep as fallback

### Recipe 4 (On-The-Fly Embedding)
**Pros**: Perfect freshness, no re-indexing, semantic understanding, local privacy  
**Cons**: 200-500ms latency, requires Ollama  
**Verdict**: ✅ Best fit for our requirements

### Recipe 6 (Pre-Embedding)
**Pros**: <50ms latency  
**Cons**: Re-indexing pain, storage overhead, stale data, overkill for extension  
**Verdict**: ❌ Not suitable for Chrome extension

