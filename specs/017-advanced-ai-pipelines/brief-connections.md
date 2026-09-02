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
- **KnowledgeConnections store**: Legacy pre-computed connections exist but are unused (query-time discovery replaced them).
- **Transcript text**: Could identify shared terminology or quoted sources.

---

## Current Inefficiencies (Optimization Targets)

1. **Two-pass LLM on embedding candidates**: Sequential and complementary strategies only run on the embedding-similar subset, but thematic runs on ALL candidates. This asymmetry may miss thematic connections from dissimilar videos.

2. **No caching of discovery results**: Running `/connections` on the same video re-runs all 5 strategies. Results could be cached until new videos are added.

3. **Connection types are fixed**: The 5 strategies are hardcoded. Users can't request "only prerequisites" or "only same-author".

4. **No explanation depth**: Each connection has a one-sentence rationale. No option for detailed explanation.

5. **No transitivity**: If A→B and B→C exist, the pipeline doesn't infer A→C or suggest a path.

6. **Same-author is purely lexical**: Matches on `channelTitle` string. Could use channel ID for robustness.

7. **No external connections**: Connections are limited to the user's library. No "find on YouTube" for missing connections.

8. **`knowledgeConnections` store is dead**: The legacy store exists but is never written to or read from. Should be removed or repurposed.

---

## Constraints

- **Library size**: All candidates are loaded into memory. For large libraries, this is a bottleneck.
- **LLM costs**: 3 LLM strategies run in parallel. For a local endpoint, this may overload VRAM (see "Adaptive concurrency for local vs cloud" in MV3 skill).
- **No partial results**: All 5 strategies must complete before filtering. If one fails, the whole pipeline fails.

---

## Questions for the Specialist

1. Can we cache discovery results per video and invalidate when new videos are added?
2. Should we allow filtering by connection type (e.g., `/connections abc123 --type=prerequisites`)?
3. Can we use L2 section embeddings for concept-level connections?
4. Should we infer transitive connections (A→B + B→C ⇒ A→C)?
5. Is the `knowledgeConnections` store worth keeping, or should it be removed?
6. Can we add "find on YouTube" for connections outside the library?
