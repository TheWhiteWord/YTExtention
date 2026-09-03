# Task 2: Embedding Similarity Pre-Comparison

> **Spec**: `specs/017-advanced-ai-pipelines/brief-compare.md`
> **Section**: Accepted Optimizations — C (Embedding Similarity Pre-Comparison)
> **Depends on**: Task 1 (ID resolution — needs resolved video entries with embeddings)
> **Blocks**: Task 6 (topic-free divergence uses similarity data)

---

## Goal

Compute pairwise L1 embedding similarities between all comparison videos before LLM analysis. Use the results to: (1) focus synthesis prompt on divergent pairs, (2) warn about near-duplicate videos, and (3) provide a consensus/tension prior for the synthesis. Zero additional LLM cost — pure dot product in JavaScript.

---

## Current State Analysis

### No Pre-Comparison

`_executeCompare` (AnalysisPipeline.js:394-434) jumps straight from content extraction to individual analysis. It has no idea how similar the source videos are. Two nearly-identical videos get the same analysis effort as two completely different ones.

### Embeddings Available

After Task 1's ID resolution, `_extractVideoContent` returns `videoContent` array where each entry has `video` (full VideoEntry with `.embedding` field). The L1 summary embedding is stored at `video.embedding` (Float32Array, normalized).

### What's Missing

- Pairwise similarity computation
- Near-duplicate detection (threshold 0.92)
- Synthesis prompt focus on divergent pairs

---

## Target State

### New `_computePairwiseSimilarities` Method

```javascript
async _computePairwiseSimilarities(videos) {
  const similarities = [];
  for (let i = 0; i < videos.length; i++) {
    for (let j = i + 1; j < videos.length; j++) {
      let sim = 0;
      const embA = videos[i].video?.embedding;
      const embB = videos[j].video?.embedding;
      if (embA && embB && embA.length === embB.length) {
        const a = Array.isArray(embA) ? new Float32Array(embA) : embA;
        const b = Array.isArray(embB) ? new Float32Array(embB) : embB;
        sim = this.embeddingStore.dotProduct(a, b);
      }
      similarities.push({ i, j, similarity: sim });
    }
  }
  similarities.sort((a, b) => a.similarity - b.similarity); // most different first
  return similarities;
}
```

### Near-Duplicate Detection

```javascript
_findNearDuplicates(similarities, threshold = 0.92) {
  return similarities.filter(s => s.similarity >= threshold);
}
```

### Synthesis Focus Injection

The most different pair becomes part of the synthesis prompt:

```javascript
const mostDifferent = similarities[0]; // lowest similarity
const focusNote = `Video ${mostDifferent.i + 1} and Video ${mostDifferent.j + 1} are most different (similarity: ${mostDifferent.similarity.toFixed(2)}). Pay particular attention to their differences.`;
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_computePairwiseSimilarities`, `_findNearDuplicates`; update `_executeCompare` to compute similarities and inject focus note into synthesis; emit near-duplicate warning via `onProgress` |
| `tests/integration/ComparisonPipeline.test.js` | Add similarity computation tests |

---

## Step-by-Step Implementation

### Step 1: Add `_computePairwiseSimilarities`

```javascript
async _computePairwiseSimilarities(videos) {
  const similarities = [];
  for (let i = 0; i < videos.length; i++) {
    for (let j = i + 1; j < videos.length; j++) {
      let sim = 0;
      const embA = videos[i].video?.embedding;
      const embB = videos[j].video?.embedding;
      if (embA && embB && embA.length === embB.length) {
        const a = Array.isArray(embA) ? new Float32Array(embA) : embA;
        const b = Array.isArray(embB) ? new Float32Array(embB) : embB;
        sim = this.embeddingStore.dotProduct(a, b);
      }
      similarities.push({ i, j, similarity: sim });
    }
  }
  similarities.sort((a, b) => a.similarity - b.similarity);
  return similarities;
}
```

### Step 2: Add `_findNearDuplicates`

```javascript
_findNearDuplicates(similarities, threshold = 0.92) {
  return similarities.filter(s => s.similarity >= threshold);
}
```

### Step 3: Update `_executeCompare`

- File: `services/pipelines/AnalysisPipeline.js`, after `_extractVideoContent` call (line 409)

```javascript
// After content extraction, before individual analysis:
const videos = videoContent; // alias for clarity

// Compute pairwise similarities
const similarities = await this._computePairwiseSimilarities(videos);
const nearDuplicates = this._findNearDuplicates(similarities);

// Emit near-duplicate warning
if (nearDuplicates.length > 0) {
  onProgress({
    pipelineId,
    mode: 'compare',
    depth,
    currentStage: { id: 'similarity', label: 'Similarity Check', status: 'completed', progress: 100, details: `${nearDuplicates.length} near-duplicate pair(s) detected` },
    allStages: [],
    elapsedTime: Date.now() - startTime,
    warning: `Near-duplicate videos detected (similarity ≥ 0.92). The comparison may not be informative.`
  });
}

// Focus synthesis on divergent pairs
const mostDifferent = similarities[0];
const synthesisFocus = mostDifferent
  ? `Video ${mostDifferent.i + 1} and Video ${mostDifferent.j + 1} are most different (similarity: ${mostDifferent.similarity.toFixed(2)}). Pay particular attention to their differences.`
  : null;

// ... existing individual analysis ...
// Then pass synthesisFocus to _comparePerspectives (Task 4 will use this)
```

---

## Legacy Code to Remove

None — this is additive.

---

## Parallel Actions

None — depends on Task 1 completing first (ID resolution).

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/ComparisonPipeline.test.js` | Pairwise similarities computed correctly for 3 videos |
| `tests/integration/ComparisonPipeline.test.js` | Most different pair identified correctly |
| `tests/integration/ComparisonPipeline.test.js` | Near-duplicate detection (similarity ≥ 0.92) |
| `tests/integration/ComparisonPipeline.test.js` | Videos without embeddings produce 0 similarity |
| `tests/integration/ComparisonPipeline.test.js` | Warning emitted when near-duplicates detected |

### Tests to update:

None — existing tests don't check similarity.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/compare <id1>,<id2> "topic"` with very different videos → similarities low, no warning
4. Manual: `/compare <id1>,<id2> "topic"` with near-identical videos → near-duplicate warning
5. Console: Similarity scores logged for debugging

---

## Checklist

- [x] `_computePairwiseSimilarities` computes all pairs
- [x] `_findNearDuplicates` filters by threshold 0.92
- [x] Similarities sorted most-different-first
- [x] Near-duplicate warning emitted via `onProgress`
- [x] Missing embeddings handled gracefully (sim = 0)
- [x] Most different pair identified for synthesis focus
- [x] New test: pairwise similarities for 3 videos
- [x] New test: most different pair identified
- [x] New test: near-duplicate detection
- [x] New test: missing embeddings → 0 similarity
- [x] New test: near-duplicate warning emitted
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 3 (Batch Individual Analysis)**: The similarity data can be used to weight individual analysis focus, but this is optional. The primary use is synthesis focus.
- **Task 4 (Structured Dimensions)**: The synthesis focus note (most different pair) will be injected into the structured synthesis prompt.
- **Task 5 (Section-Anchored Evidence)**: No direct conflict.
- **Task 6 (Topic-Free Divergence)**: Uses similarity data to infer comparison axes when no topic is given. This task builds directly on the similarity computation implemented here.

---

## Design Decisions

### Why dot product instead of cosine similarity?

The embeddings are normalized (||v|| = 1.0), so dot product = cosine similarity. `EmbeddingStore.dotProduct` is the fastest path. The existing `computeSimilarity` with `useNormalized=false` would give the same result but slower.

### Why threshold 0.92 for near-duplicates?

Per the brief: "If two videos score above 0.92, warn the user before running." This is an empirical value — above 0.92, videos are nearly identical in embedding space and the comparison is unlikely to surface meaningful differences.

### Why sort most-different-first?

The synthesis prompt should focus on where videos differ most — that's where the comparison is most informative. The most different pair (lowest similarity) gets explicit attention in the synthesis prompt.

### Why emit near-duplicate warning via `onProgress` instead of throwing?

Near-duplicates don't break the comparison — they just make it less informative. A warning lets the user decide whether to proceed. Throwing would be overly aggressive.

---

## Final Brief (Completed)

### Summary
Task 2 implemented successfully. Embedding similarity pre-comparison is now part of the `/compare` pipeline, providing pairwise similarity scores, near-duplicate detection, and synthesis focus injection — all at zero additional LLM cost.

### Changes Made
1. **`AnalysisPipeline.js`**:
   - Added `_computePairwiseSimilarities(videos)` — computes all N*(N-1)/2 pairs via `embeddingStore.dotProduct`, sorted most-different-first.
   - Added `_findNearDuplicates(similarities, threshold = 0.92)` — filters pairs above threshold.
   - Updated `_executeCompare` to add a "Similarity Check" stage between extraction and individual analysis, emitting near-duplicate warnings via `onProgress`.
   - Updated `_comparePerspectives(analyses, topic, synthesisFocus)` to accept optional focus note for the synthesis prompt.

2. **`ComparisonPipeline.test.js`**:
   - Updated mock `embeddingStore` to include `dotProduct` method.
   - Added `makeVideo()` helper to optionally attach embeddings.
   - Added 5 new tests: pairwise computation, most-different pair, near-duplicate detection, missing embeddings → 0, and warning emission.

### Verification
- `node --check services/pipelines/AnalysisPipeline.js`: PASS
- `timeout 180 npm run test`: 412/412 suites green (all 22 suites)
- `node tests/integration/ComparisonPipeline.test.js`: 12/12 tests pass (7 existing + 5 new)

### Notes for Subsequent Tasks
- **Task 4 (Structured Dimensions)**: The `synthesisFocus` parameter is already wired into `_comparePerspectives`. Task 4 can build on this to add the focus note alongside the new structured dimensions.
- **Task 6 (Topic-Free Divergence)**: The `_computePairwiseSimilarities` result is available for Task 6 to infer comparison axes when no topic is given. The similarity array can be stored on the pipeline instance or passed through metadata.
- **Task 3 (Batch Individual Analysis)**: No conflict — similarity computation runs before individual analysis.
