# Brief: `/analyze` Command

> **Spec**: 017-advanced-ai-pipelines  
> **Command**: `/analyze [video-ids] [topic] [--depth=quick|standard|deep]`  
> **Pipeline**: `services/pipelines/AnalysisPipeline.js` (mode `analyze`)  
> **Entry point**: `PipelineOrchestrator.executeAgent()` → `AnalysisPipeline.execute('analyze', ...)`  
> **Last verified**: 2026-09-02

---

## What It Does

Analyzes a topic across the user's video library (or a specific set of videos) and produces
a cited Markdown study document. The analysis retrieves relevant videos, filters them for
topic relevance, extracts focused sections and transcript quotes, then synthesizes everything
into a coherent report with source citations and auto-generated tags.

### User-Visible Behavior

1. User types `/analyze "backpropagation"` (optionally with video IDs and/or depth flag).
2. Agent Tab shows a progress tree with stage-by-stage updates.
3. On completion, renders a Markdown result with title, content, source count, and duration.
4. User can "Save as Study" (persists to `studies` store) or "Clear".

---

## How It Works Right Now

### Stage Flow by Depth

#### Quick Depth (2 LLM calls)
```
Broad Retrieval → Synthesis (from summaries) → Tag Generation
```
- **Broad Retrieval**: `EmbeddingStore.searchSummaries(topic, 10)` → hydrate with video data.
- **Synthesis**: Build context from top-5 video summaries (500 chars each), single LLM call.
- **Tag Generation**: LLM generates 3-5 tags from content.

#### Standard Depth (~N+3 LLM calls)
```
Broad Retrieval → LLM Filtering → Focused Retrieval → Synthesis → Tag Generation
```
- **Broad Retrieval**: Same as quick.
- **LLM Filtering**: Single LLM call scores all candidates by relevance (JSON array of indices).
- **Focused Retrieval**: For each relevant video:
  1. LLM generates a refined search query.
  2. Embed the refined query.
  3. Search sections (top 3 by similarity).
  4. Search chunks (top 3 by similarity).
- **Synthesis**: Single LLM call with all sections + chunks as context.
- **Tag Generation**: Same as quick.

#### Deep Depth (~31 LLM calls)
```
Broad Retrieval → LLM Filtering → Focused Retrieval → Deep Retrieval → Theme Organization → Multi-pass Synthesis → Tag Generation
```
- **Deep Retrieval**: Flatten all sections + chunks, embed topic, score all items, take top 10, LLM-verifies each (YES/NO).
- **Theme Organization**: LLM groups verified chunks into 3-5 themes (JSON).
- **Multi-pass Synthesis**: Per-theme LLM analysis → combine with intro/conclusion LLM call.
- **Tag Generation**: Same as quick.

### Data Flow

```
Topic string
    │
    ▼
EmbeddingService.generateEmbedding(topic) → Float32Array (normalized)
    │
    ▼
EmbeddingStore.searchSummaries(embedding, 10) → [{videoId, score, videoTitle, summary}]
    │
    ▼
Hydrate: VideoEntryRepo.findById(videoId) → full video objects
    │
    ▼
LLM Filter: "Which of these N videos are relevant?" → JSON [1, 3, 5]
    │
    ▼
For each relevant video:
  ├─ LLM: "Generate a search query for this video on the topic"
  ├─ Embed refined query
  ├─ Search sections (video.sections[].embedding) → top 3
  └─ Search chunks (TranscriptChunkRepo.getChunksByVideoId) → top 3
    │
    ▼
LLM Synthesis: "Write a comprehensive analysis based ONLY on this source material"
    │
    ▼
LLM Tag Generation: "Generate 3-5 tags"
    │
    ▼
Return { title, content, tags, sources, metadata }
```

### Error Conditions

| Error | Cause | Recovery |
|-------|-------|----------|
| `NO_VIDEOS_FOUND` | No embeddings match topic above threshold | User adds more videos / different topic |
| `NO_RELEVANT_VIDEOS_AFTER_FILTER` | LLM filter rejects all candidates | Fallback: keep top 5 (but error still thrown — bug) |
| Embedding generation fails | Endpoint down / model misconfigured | Returns null → `NO_VIDEOS_FOUND` |
| LLM filter JSON parse fails | Malformed LLM response | Fallback: keep top 5 candidates |

---

## Available Data (What the Pipeline Can Use)

### Already-Embedded (No Additional Cost)
- **L1 summary embeddings**: One per video, stored at `videoEntry.embedding`.
- **L2 section embeddings**: One per section, stored at `videoEntry.sections[].embedding`.
- **L3 chunk embeddings**: One per transcript chunk, stored in `transcriptChunks` store.

### Retrieved On-Demand
- **Video metadata**: title, channelTitle, publishedAt, durationSeconds, watchStatus, tags, collections, notes.
- **Full transcript text**: Available via `TranscriptChunkRepo.getChunksByVideoId()` (concatenated).
- **Chapter boundaries**: `videoEntry.chapters` or `videoEntry.youtubeChapters`.
- **AI-generated metadata**: summary, category, tags, confidence.

### NOT Currently Used (Available but Untapped)
- **Watch status / view count**: Could prioritize well-watched or unwatched videos.
- **User notes**: Could incorporate user's own annotations.
- **Category membership**: Could scope analysis to a specific domain.

---

## Current Inefficiencies (Optimization Targets)

1. **Redundant LLM calls in Focused Retrieval**: Each video triggers a separate "refined query" LLM call. For 5 relevant videos, that's 5 calls before any synthesis. Batch refinement (all videos in one prompt) would cut this to 1.

2. **Deep Retrieval LLM verification is serial**: Top-10 items each get their own LLM call (YES/NO). Batch verification (all 10 in one prompt) would cut 10 calls to 1.

3. **Embedding generation per video per stage**: The refined query is embedded separately for each video, even though many queries are similar. Caching at the `EmbeddingService` level helps, but the cache is global and may not hit for slightly different phrasings.

4. **No re-ranking after initial filter**: The LLM filter returns indices but doesn't re-rank by confidence. A second pass with a re-ranker (e.g., cross-encoder) could improve precision.

5. **Synthesis context window waste**: All sections + chunks are dumped into a single prompt. For deep analysis, this can exceed context limits. A map-reduce or iterative refinement approach would scale better.

6. **No incremental/differential analysis**: Re-running `/analyze` on the same topic regenerates everything from scratch. No caching of prior results or detection of new videos since last run.

7. **Tag generation is disconnected**: Tags are generated from the final content, not from the source material. They may not align with existing tags in the library (no dedup against existing tags).

8. **No category scoping**: The user can't say `/analyze "topic" --category="Machine Learning"`. The search is always global.

---

## Accepted Optimizations

These are validated improvements to be implemented. Each includes the rationale and expected impact.

### A. Batch Refined Query Generation (Standard/Deep)

**Current**: One LLM call per relevant video to generate a refined search query.  
**Proposed**: Single batched prompt with all videos, returning JSON `{ "queries": [...] }`.

```
Given topic: "backpropagation"

For each video below, write a focused search query (1-2 sentences)
that will retrieve the most relevant sections from that specific video.

Videos:
1. [title, summary excerpt]
2. [title, summary excerpt]
...

Respond ONLY with JSON: { "queries": ["query1", "query2", ...] }
```

**Impact**: N calls → 1. The LLM sees all videos simultaneously and can differentiate queries to avoid redundancy.

### B. Batch Deep Verification (Deep)

**Current**: Top-10 candidate chunks each get a separate LLM YES/NO call.  
**Proposed**: Single batched prompt with all 10 items, returning a JSON array of booleans or indices.

**Impact**: 10 calls → 1.

### C. Replace LLM Filter with Embedding Threshold (Standard/Deep)

**Current**: LLM filter ("which videos are relevant?") is expensive and fragile (JSON parse failures, index hallucination).  
**Proposed**: Use the embedding scores already computed by `searchSummaries` as a hard gate (e.g., threshold 0.65). The synthesis prompt implicitly filters relevance ("synthesize only what's directly relevant").

**Impact**: Eliminates the LLM filter call entirely. Needs threshold calibration on real data.

### D. Map-Reduce + Parallel Theme Synthesis (Deep)

**Current**: Per-theme LLM calls in `_synthesizeMulti` run serially.  
**Proposed**: Run per-theme analysis in parallel with `Promise.all()`. Emit each theme summary as it completes for progressive UX.

```
Per-theme:  [sections + chunks for theme] → theme_summary (N calls, parallel)
            ↓
Final:      [theme_summaries + intro/conclusion prompt] → final_content (1 call)
```

**Impact**: Wall-clock time drops from `N × latency` to `max(latency)`. Enables streaming partial results.

### E. Category and Tag Scoping

**Current**: Search is always global.  
**Proposed**: Pre-filter eligible videoIds by category/tag before `searchSummaries`. The `suggestedCategoryId` index exists.

```javascript
const eligibleIds = categoryId 
  ? await VideoEntryRepo.findByCategoryId(categoryId)
  : null;
EmbeddingStore.searchSummaries(embedding, 10, { allowedIds: eligibleIds })
```

**Impact**: Low effort, high value. `--category="Machine Learning"` scopes the analysis to a domain, which is more analytically useful than collection scoping (collections are organizational folders, categories are semantic domains aligned with topic analysis).

### F. Streaming Partial Results (Deep)

**Current**: No output until the entire analysis is complete.  
**Proposed**: Emit each theme summary as it resolves (via `Promise.allSettled` with per-resolution callbacks). The Agent Tab progress tree already exists — hook each completion to a progress event.

**Impact**: User sees themes populating one by one. No changes to LLM calls themselves.

### G. Fix `NO_RELEVANT_VIDEOS_AFTER_FILTER` Bug

**Current**: Fallback keeps top-5 candidates but the error is still thrown.  
**Proposed**: Graceful degradation — continue with degraded confidence, flag in metadata.

```javascript
if (relevantVideos.length === 0) {
  if (candidates.length > 0) {
    relevantVideos = candidates.slice(0, 5);
    metadata.filterFallback = true;
  } else {
    throw new PipelineError('NO_VIDEOS_FOUND');
  }
}
```

**Impact**: Surface `filterFallback` in the result so the UI can show "Results may be less precise."

### H. Result Cache with Video-Set Fingerprinting

**Current**: Re-running `/analyze` on the same topic regenerates everything.  
**Proposed**: Lightweight cache in IndexedDB. Cache key = `analyze::${normalizedTopic}::${depth}::${libraryFingerprint}`. Fingerprint = hash of videoEntryIds that have embeddings. Store result in `studies` store with a `cacheKey` field.

**Impact**: Instant return for repeated queries. Invalidate when new videos are added.

---

## Revised Call Counts

| Depth | Before | After | Key Changes |
|-------|--------|-------|-------------|
| Quick | 2 | 1–2 | Embedding filter (no LLM filter) |
| Standard | N+3 | 2–3 | Batch query gen (N→1) + embedding filter |
| Deep | ~31 | ~6–8 | Batch verify (10→1) + parallel themes + batch query gen |

Deep depth: ~70–80% latency reduction, likely quality improvement (cleaner synthesis context).

---

## Suggested Implementation Order

1. **Parallel `Promise.all()` for theme synthesis** — 30 min, biggest latency win.
2. **Batch refined query generation** — 1 hour, eliminates most serial LLM calls.
3. **Replace LLM filter with embedding threshold** — 1 hour, removes fragile component.
4. **Fix the filter fallback bug** — 15 min.
5. **Category/tag scoping** — 2–3 hours, useful feature.
6. **Streaming progress** — half day, UX polish.
7. **Result cache** — half day, nice-to-have.

---

## Constraints

- **IndexedDB transaction lifetime**: All DB reads must complete within a single transaction or use the idb-compat wrapper's auto-retry.
- **Service Worker idle**: Long-running pipelines may be killed by Chrome's SW idle timeout. Progress should be checkpointed.
- **LLM context window**: The synthesis prompt includes all sections + chunks. For deep analysis with many videos, this can exceed 8K tokens.
- **No streaming**: The synthesis is a single blocking call. Users see no output until the entire analysis is complete.

---

## Rejected Optimizations

### Use `chapterSummaries` for Focused Retrieval

**Reason**: `chapterSummaries` (`aiInsights.chapterSummaries`) is generated but flagged as **redundant** with `sections[]` per spec 014 NOTE: *"chapterSummaries is a mislabeled per-leaf re-projection of the same data... remove chapterSummaries + its 2 schema-test assertions"*. `sections[]` already carries `chapterIndex`, `chapterTitle`, `keyPoints` (from `buildSectionsArtifact`). Building a new dependency on a field marked for removal is not viable. The optimization (chapter-level retrieval) can be done equivalently by filtering `sections[]` where `chapterIndex === X`.

---

## Resolved Follow-Up

These questions were asked; the specialist's answers are recorded here and folded into the relevant optimizations above.

### 1. Embedding Threshold Calibration

**Decision**: Don't fix a priori — observe the actual score distribution first, then set cutoff empirically. Run a diagnostic across representative topics, look for a natural gap between relevant and noise clusters. For normalized embeddings with dot product, expect:
- Quick: 0.70+ (fewer, more confident)
- Standard: 0.65
- Deep: 0.58 (broader coverage, batched verification handles false positives)

This directly shapes **Optimization C** (replace LLM filter): the threshold does coarse filtering, downstream steps handle precision.

### 2. Cache Invalidation Strategy

**Decision**: Full re-run, always. Delta requires tracking which videos contributed to a prior result, diffing, re-retrieving only new material, and merging synthesis coherently — 3× the complexity for a personal project where deep analysis takes <30s optimized.

Fingerprint design (for **Optimization H**):
- Hash only videos that scored above the retrieval threshold for this topic (not all IDs)
- Include each video's `contentHash` (catches transcript re-extraction)
- Add a TTL (30 days) to avoid stale analyses when the library evolves significantly

### 3. Batch Prompt Reliability with Qwen-4B Local

**Decision**: 4B models are unreliable for multi-item structured JSON as N grows. Mitigations for **Optimization A** (batch refined query):
1. Use `response_format` grammar enforcement if the serving stack supports it (Ollama/llama.cpp do)
2. Validate count explicitly; on mismatch, fall back to individual calls only for missing indices
3. Cap batch size at 5 (empirically reliable for 4B models)
4. For YES/NO verification (Optimization B), the simpler boolean output is far more reliable
