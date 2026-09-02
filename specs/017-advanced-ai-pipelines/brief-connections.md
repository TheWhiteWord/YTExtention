# Brief: `/connections` Command

> **Spec**: 017-advanced-ai-pipelines  
> **Command**: `/connections [video-id]`  
> **Pipeline**: `services/pipelines/ConnectionsPipeline.js`  
> **Entry point**: `PipelineOrchestrator.executeAgent()` → `ConnectionsPipeline.execute(videoId)`  
> **Last verified**: 2026-09-02

---

## What It Does

Generates a connection map for a specific video, showing prerequisites, follow-ups,
similar themes, same-author videos, and complementary perspectives from the user's library.

### User-Visible Behavior

1. User types `/connections abc123`.
2. Progress tree: Load Source Video → Get Candidates → Run Discovery → Filter & Rank → Format Results.
3. Renders a Markdown connection map grouped by type.
4. "Save as Study" or "Clear".

---

## How It Works Right Now

### Stage Flow

```
Load Source Video → Get Candidates → Run Discovery (5 strategies in parallel) → Filter & Rank → Format Results
```

#### Load Source Video
- `VideoEntryRepo.findById(videoId)` — throws `VIDEO_NOT_FOUND` if missing.

#### Get Candidates
- `VideoEntryRepo.getAll()` — filters out the source video.

#### Run Discovery (5 strategies in parallel via `Promise.all`)
1. **Embedding Similarity**: `findEmbeddingSimilarityConnections()` — compares L1 video embeddings, threshold 0.7.
2. **Sequential**: `findSequentialConnections()` — LLM-identified prerequisite/follow-up relationships.
3. **Author**: `findAuthorConnections()` — same `channelTitle`.
4. **Complementary**: `findComplementaryConnections()` — LLM-identified different-perspective videos.
5. **Thematic**: `findThematicConnections()` — LLM-identified thematic similarity.

#### Filter & Rank
- Filter: `confidence > 0.6`.
- Rank: `confidence * strength` (descending).

#### Format Results
- Group by type: prerequisites, follow-ups, similar, sameAuthor, complementary.
- Markdown with top 5 per group.

### Data Flow

```
Video ID
    │
    ▼
VideoEntryRepo.findById(id) → sourceVideo
    │
    ▼
VideoEntryRepo.getAll() → candidates (exclude source)
    │
    ▼
Promise.all([
  findEmbeddingSimilarityConnections,   // L1 embedding comparison
  findSequentialConnections,            // LLM (only on embedding-filtered subset)
  findAuthorConnections,                // Same channel (cheap)
  findComplementaryConnections,         // LLM (only on embedding-filtered subset)
  findThematicConnections               // LLM (on ALL candidates)
])
    │
    ▼
Filter: confidence > 0.6
    │
    ▼
Rank: confidence * strength
    │
    ▼
Group by type → Format Markdown
```

### Error Conditions

| Error | Cause |
|-------|-------|
| `VIDEO_NOT_FOUND` | Source video not in library |

---

## Available Data (What the Pipeline Can Use)

### Already-Embedded
- L1 summary embeddings (used by embedding similarity strategy).

### Retrieved On-Demand
- Full video metadata (title, channelTitle, tags, category, summary).

### NOT Currently Used
- **L2 section embeddings**: Could find connections at the concept level, not just video level.
- **L3 chunk embeddings**: Could find specific shared quotes or concepts.
- **Watch status**: Could prioritize unwatched connections.
- **User notes**: Could surface user's own observations about relationships.
- **Transcript text**: Could identify shared terminology or quoted sources.

---

## Current Inefficiencies (Optimization Targets)

1. **Thematic strategy runs on ALL candidates**: Thematic gets a huge, noisy candidate list and the LLM does filtering work that embedding similarity already does better.

2. **No caching of discovery results**: Running `/connections` on the same video re-runs all 5 strategies.

3. **Connection types are fixed**: Users can't request "only prerequisites" or "only same-author".

4. **No explanation depth**: Each connection has a one-sentence rationale. No option for detailed explanation.

5. **No transitivity**: If A→B and B→C exist, the pipeline doesn't infer A→C or suggest a path.

6. **Same-author is purely lexical**: Matches on `channelTitle` string. Could use channel ID for robustness.

7. **No external connections**: Connections are limited to the user's library. No "find on YouTube" for missing connections.

---

## Accepted Optimizations

### A. Adaptive Concurrency for Local Inference

**Current**: 3 LLM strategies run in parallel via `Promise.all`. On constrained GPU (8GB VRAM, 4B model), concurrent requests queue at the inference server and may OOM.  
**Proposed**: Semaphore-based concurrency limit. `concurrencyLimit = 1` for local, `3` for cloud. Non-LLM strategies (embedding similarity, author) still run in parallel.

```javascript
const concurrencyLimit = inferenceBackend === "local" ? 1 : 3;
const semaphore = new Semaphore(concurrencyLimit);

const results = await Promise.all(
  llmStrategies.map(strategy => 
    semaphore.acquire().then(async release => {
      try { return await strategy(); }
      finally { release(); }
    })
  )
);
```

Detect backend from active provider profile (`aiInsights.ollamaModel` present → local). Configurable in preferences.

**Impact**: Prevents OOM on constrained setups. Most operationally urgent fix.

### B. Thematic Strategy Scoping (Medium Similarity Band)

**Current**: Thematic runs on ALL candidates — gets a huge, noisy list, does filtering work embedding similarity does better.  
**Proposed**: Run thematic on a *differently-filtered* subset — the medium similarity band (0.50–0.70). This is exactly where thematic connections live: videos that share a theme without sharing a topic.

```javascript
// Embedding similarity: threshold 0.70 → "obviously related"
const highSimilarity = candidates.filter(c => c.l1Score >= 0.70);

// Medium similarity band: 0.50–0.70 → "possibly thematically connected"
const mediumSimilarity = candidates.filter(c => c.l1Score >= 0.50 && c.l1Score < 0.70);

// Strategy routing
sequential:    highSimilarity   // Prerequisites need strong similarity
complementary: highSimilarity   // Complementary = same topic, different angle
thematic:      mediumSimilarity // Thematic = loose connection, explore middle band
author:        all              // Author matching is cheap, don't filter
```

**Impact**: Reduces thematic candidate list significantly, focuses LLM attention where it matters. No added cost.

### C. L2 Section Embedding Connections (Concept Bridges)

**Current**: L1-only approach finds videos that are *overall* similar. Misses concept-level connections: Video A covers "attention mechanisms" in one section, Video B's entire focus is attention.  
**Proposed**: After L1 embedding similarity, add one pass comparing L2 section embeddings for videos that scored below threshold at L1.

```javascript
const sourceSections = sourceVideo.sections;

const sectionConnections = candidates
  .filter(c => c.l1Score < 0.70)  // Only check videos L1 missed
  .flatMap(candidate =>
    sourceSections.flatMap(srcSection =>
      candidate.sections.map(candSection => ({
        videoId: candidate.videoEntryId,
        sourceSection: srcSection.title,
        candidateSection: candSection.title,
        score: dotProduct(srcSection.embedding, candSection.embedding),
        srcStart: srcSection.repStart,
        candStart: candSection.repStart
      }))
    )
  )
  .filter(s => s.score > 0.78)  // Higher threshold for concept-level match
  .sort((a, b) => b.score - a.score);
```

Higher threshold (0.78 vs 0.70) because section embeddings are narrower — high score means genuine conceptual overlap.

**Impact**: Catches concept-level connections L1 misses. Produces new connection type: **concept bridge**. Uses existing L2 embeddings. Zero LLM calls.

### D. Connection Type Filter (UI Chips)

**Current**: 5 strategies hardcoded.  
**Proposed**: Quick-filter chips on the connection map UI. Skips strategies the user doesn't need.

```javascript
const activeStrategies = {
  embedding:     !type || type === "similar",
  sequential:    !type || type === "prerequisites" || type === "followups",
  author:        !type || type === "author",
  complementary: !type || type === "complementary",
  thematic:      !type || type === "thematic"
};
```

**Impact**: VRAM benefit — `--type=prerequisites` skips thematic and complementary LLM calls. Common single-type query is also the most LLM-expensive.

### E. Caching with Back-References

**Current**: No caching.  
**Proposed**: Cache result on source video with fingerprint `connections::${videoId}::${sourceVideo.contentHash}::${librarySize}`. Optional: write shallow back-references on connected videos (when B is updated, A's cache invalidates).

**Impact**: Eliminates redundant re-runs. `librarySize` is a cheap proxy; max `updatedAt` is tighter.

### F. Learning Path Inference (Limited Transitivity)

**Current**: No transitivity.  
**Proposed**: Single-hop transitivity for prerequisite chains. After discovery, for each prerequisite connection A→B, check if B has cached prerequisites. Confidence decay (×0.8 per hop) naturally limits chain length.

```javascript
const prerequisiteChains = connections
  .filter(c => c.type === "prerequisite")
  .map(async prereq => {
    const cached = await getCachedConnections(prereq.videoId);
    if (!cached) return null;
    return cached.connections
      .filter(c => c.type === "prerequisite")
      .map(c => ({
        ...c,
        type: "extended_prerequisite",
        chain: [sourceVideo.title, prereq.title, c.title],
        confidence: prereq.confidence * c.confidence * 0.8
      }));
  });
```

Surface as **Suggested Learning Path** section. Only runs when prerequisite connections exist AND those videos have cached results — no additional LLM calls, just cache reads. If cache is cold, skip silently.

**Impact**: Highest user-visible value feature. "What order should I watch these in?"

### G. Unresolved Prerequisites → YouTube Search

**Current**: No external connections.  
**Proposed**: Scope to missing prerequisites only. In sequential strategy, emit "unresolved prerequisites" — concepts the LLM identifies as prerequisites that don't match anything in the library. Surface YouTube search links.

```javascript
result.unresolvedPrerequisites = unresolvedPrerequisites.map(p => ({
  concept: p.concept,
  searchUrl: `https://youtube.com/results?search_query=${encodeURIComponent(p.concept + " explained")}`
}));
```

**Impact**: Actionable for the most useful connection type. Zero implementation cost.

---

## Revised Call Counts and Strategy

| Strategy | Before | After | Change |
|----------|--------|-------|--------|
| Embedding similarity (L1) | 0 LLM, all candidates | 0 LLM, all candidates | Unchanged |
| Section similarity (L2) | Not run | 0 LLM, L1-miss candidates | New — free |
| Sequential | 1 LLM, embedding subset | 1 LLM, high-similarity subset | Refined filter |
| Complementary | 1 LLM, embedding subset | 1 LLM, high-similarity subset | Refined filter |
| Thematic | 1 LLM, **all candidates** | 1 LLM, medium-similarity band | Scoped correctly |
| Author | 0 LLM, string match | 0 LLM, string match | Unchanged |
| Transitivity | Not run | 0 LLM, cache reads only | New — free when cached |
| **Total LLM calls** | **3** | **3** | Same count, better targeting |

LLM call count stays at 3, but each call operates on a better-filtered, smaller candidate list. Quality improves; VRAM pressure stays constant.

---

## Implementation Priority

1. **Adaptive concurrency for local inference** — 2 hours, prevents OOM on constrained setups, most operationally urgent.
2. **Thematic strategy scoping** (medium similarity band) — 1 hour, improves quality with no added cost.
3. **L2 section embedding connections** — 3 hours, catches concept-level connections L1 misses, uses existing data.
4. **Connection type chips** — 2 hours, VRAM benefit + UX improvement.
5. **Caching with back-references** — 2 hours, eliminates redundant re-runs.
6. **Learning path inference** (limited transitivity) — 2 hours, highest user-visible value feature.
7. **Unresolved prerequisites → YouTube search** — 1 hour.
8. **Remove `knowledgeConnections` store** — 1 hour, reduces maintenance surface.

---

## Constraints

- **Library size**: All candidates are loaded into memory. For large libraries, this is a bottleneck.
- **LLM costs**: 3 LLM strategies run in parallel. For a local endpoint, adaptive concurrency (Optimization A) prevents VRAM overload.
- **No partial results**: All 5 strategies must complete before filtering. If one fails, the whole pipeline fails.

---

## Rejected Optimizations

### Full Transitivity Inference

**Reason**: Computationally expensive to do correctly. Naive full transitivity produces low-confidence noise that degrades results. The limited single-hop version (Optimization F) handles the genuinely useful case (learning paths) with automatic confidence decay that terminates chains naturally.

### Reviving `knowledgeConnections` Store for Caching

**Reason**: The legacy store is dead code and actively misleading. Use the `studies` store with `type: "connections"` for cached results, consistent with how other pipeline results are stored.
