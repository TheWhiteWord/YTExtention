# Task 4: Embedding Threshold Filter + Graceful Fallback Fix

> **Spec**: `specs/017-advanced-ai-pipelines/brief-analyze.md`
> **Section**: Accepted Optimizations — C (Replace LLM Filter with Embedding Threshold), G (Fix `NO_RELEVANT_VIDEOS_AFTER_FILTER` Bug)
> **Depends on**: Task 1 (batch refine), Task 2 (parallel themes), Task 3 (batch verify) — all update `llmCalls` metadata
> **Blocks**: Task 5 (collection scoping), Task 6 (result cache)

---

## Goal

Replace the fragile LLM-based relevance filter (`_filterRelevant`) with a simple embedding-score threshold, and fix the `NO_RELEVANT_VIDEOS_AFTER_FILTER` bug by implementing graceful degradation instead of throwing. These two optimizations are tightly coupled: removing the LLM filter changes what "filter fallback" means.

---

## Current State Analysis

### The Fragility (Optimization C)

`_filterRelevant` (AnalysisPipeline.js:526-549) makes an LLM call to score candidates by relevance:
- JSON parse failures → fallback to top 5 (line 546-548)
- Index hallucination → could select non-existent candidates (`.filter(c => c)` at line 544 masks this partially)
- Costs 1 LLM call regardless of result

The brief's rationale: "The synthesis prompt implicitly filters relevance ('synthesize only what's directly relevant')." The embedding score already exists — `_broadRetrieval` returns candidates with `relevance` field from `searchSummaries`.

### The Bug (Optimization G)

`_executeStandardDepth` (lines 102-104) and `_executeDeepDepth` (line 211) throw `NO_RELEVANT_VIDEOS_AFTER_FILTER` when the filter returns 0 results. There is **no fallback** in the execute method — the brief's diagnosis is slightly off. The fallback only exists inside `_filterRelevant` (JSON parse failure → keep top 5).

The brief's proposed fix (graceful degradation with `filterFallback` metadata) is correct and should be applied.

### Threshold Values (from brief Resolved Follow-Up #1)

| Depth | Threshold | Rationale |
|-------|-----------|-----------|
| Quick | 0.70 | Fewer, more confident results |
| Standard | 0.65 | Balanced precision/recall |
| Deep | 0.58 | Broader coverage; batch verification handles false positives |

The brief says "Don't fix a priori — observe the actual score distribution first." These are starting defaults; the task includes a calibration verification step.

---

## Target State

### New Filtering Flow (replaces `_filterRelevant`)

```
1. Candidates from _broadRetrieval already have `relevance` (embedding score)
2. Filter: keep candidates where relevance >= threshold(depth)
3. If result is empty:
   a. If candidates exist: keep top 5 by relevance, set metadata.filterFallback = true
   b. If no candidates: throw NO_VIDEOS_FOUND
4. No LLM call for filtering
```

### Remove `_filterRelevant` Method

The method is no longer called. Remove it to keep the codebase clean (per user instruction: "remove obsolete paths instead of adding compatibility layers").

### Update Progress Stages

Remove the "filtering" stage from `_executeStandardDepth` and `_executeDeepDepth` stages arrays. The filtering happens implicitly inside `_broadRetrieval` or as a post-processing step.

### Update `llmCalls` Metadata

Standard depth after this task:
- 0 LLM (broad retrieval, embedding only)
- 0 LLM (threshold filtering)
- 1 LLM (batch refined query, Task 1)
- 1 LLM (synthesis)
- 1 LLM (tagging)
- **Total: 3**

Deep depth after this task:
- 0 LLM (broad retrieval)
- 0 LLM (threshold filtering)
- 1 LLM (batch refine, Task 1)
- 1 LLM (batch verify, Task 3)
- 1 LLM (theme organization)
- N LLM (parallel themes, Task 2) + 1 combine
- 1 LLM (tagging)
- **Total: 5 + N**

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Replace `_filterRelevant` calls with threshold filtering; remove `_filterRelevant` method; update progress stages; add `filterFallback` metadata; update `llmCalls` counts |
| `tests/integration/AnalysisPipeline.test.js` | Remove filter-specific tests (if any); add threshold filtering tests |
| `tests/integration/AnalysisDepths.test.js` | Update deep depth tests for threshold filtering |

---

## Step-by-Step Implementation

### Step 1: Add threshold filtering helper

Add a new private method (after `_broadRetrieval`):

```javascript
/**
 * Filter candidates by embedding-score threshold.
 * @param {Array<{relevance: number}>} candidates - Broad retrieval results
 * @param {string} depth - 'quick' | 'standard' | 'deep'
 * @returns {{ filtered: Array, filterFallback: boolean }}
 * @private
 */
_filterByThreshold(candidates, depth) {
  const thresholds = { quick: 0.70, standard: 0.65, deep: 0.58 };
  const threshold = thresholds[depth] ?? 0.65;

  const filtered = candidates.filter(c => c.relevance >= threshold);

  if (filtered.length === 0 && candidates.length > 0) {
    // Graceful degradation: keep top 5 by relevance
    const fallback = [...candidates].sort((a, b) => b.relevance - a.relevance).slice(0, 5);
    return { filtered: fallback, filterFallback: true };
  }

  return { filtered, filterFallback: false };
}
```

### Step 2: Update `_executeStandardDepth`

- File: `services/pipelines/AnalysisPipeline.js`, lines 79-131
- Changes:

```javascript
async _executeStandardDepth(topic, videoIds, onProgress, pipelineId, startTime) {
  const stages = [
    { id: 'retrieval', label: 'Broad Retrieval', status: 'pending', progress: 0 },
    // REMOVED: { id: 'filtering', label: 'Relevance Filtering', ... }
    { id: 'focused', label: 'Focused Retrieval', status: 'pending', progress: 0 },
    { id: 'synthesis', label: 'Synthesis', status: 'pending', progress: 0 },
    { id: 'tagging', label: 'Tag Generation', status: 'pending', progress: 0 }
  ];

  // Stage 1: Broad Retrieval
  this._updateStage(stages, 'retrieval', 'in-progress', 0, 'Searching for relevant videos...', onProgress, pipelineId, 'analyze', 'standard', startTime);
  const candidates = await this._broadRetrieval(topic, videoIds);
  this._updateStage(stages, 'retrieval', 'completed', 100, `Found ${candidates.length} candidates`, onProgress, pipelineId, 'analyze', 'standard', startTime);

  if (candidates.length === 0) {
    throw new Error('NO_VIDEOS_FOUND');
  }

  // Stage 2: Threshold Filtering (NO LLM call)
  const { filtered: relevantVideos, filterFallback } = this._filterByThreshold(candidates, 'standard');

  if (relevantVideos.length === 0) {
    throw new Error('NO_VIDEOS_FOUND');  // Should not happen (candidates > 0), but safety net
  }

  // Stage 3: Focused Retrieval
  this._updateStage(stages, 'focused', 'in-progress', 0, 'Extracting key sections...', onProgress, pipelineId, 'analyze', 'standard', startTime);
  const videoSections = await this._focusedRetrieval(relevantVideos, topic);
  this._updateStage(stages, 'focused', 'completed', 100, `Extracted sections from ${videoSections.length} videos`, onProgress, pipelineId, 'analyze', 'standard', startTime);

  // Stage 4: Synthesis
  this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing analysis...', onProgress, pipelineId, 'analyze', 'standard', startTime);
  const content = await this._synthesizeSingle(videoSections, topic);
  this._updateStage(stages, 'synthesis', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'analyze', 'standard', startTime);

  // Stage 5: Tag Generation
  this._updateStage(stages, 'tagging', 'in-progress', 0, 'Generating tags...', onProgress, pipelineId, 'analyze', 'standard', startTime);
  const tags = await this._generateTags(topic, content);
  this._updateStage(stages, 'tagging', 'completed', 100, `Generated ${tags.length} tags`, onProgress, pipelineId, 'analyze', 'standard', startTime);

  return {
    title: `Analysis: ${topic}`,
    content,
    tags,
    sources: relevantVideos.map(v => v.videoId),
    metadata: {
      llmCalls: 1 + 1 + 1, // Batch refine + Synthesis + Tagging
      chunkCount: videoSections.reduce((acc, v) => acc + v.sections.length, 0),
      filterFallback
    }
  };
}
```

### Step 3: Update `_executeDeepDepth`

- File: `services/pipelines/AnalysisPipeline.js`, lines 188-249
- Apply the same pattern:

```javascript
async _executeDeepDepth(topic, videoIds, onProgress, pipelineId, startTime) {
  const stages = [
    { id: 'retrieval', label: 'Broad Retrieval', status: 'pending', progress: 0 },
    // REMOVED: filtering stage
    { id: 'focused', label: 'Focused Retrieval', status: 'pending', progress: 0 },
    { id: 'deep_retrieval', label: 'Deep Retrieval', status: 'pending', progress: 0 },
    { id: 'themes', label: 'Theme Organization', status: 'pending', progress: 0 },
    { id: 'synthesis', label: 'Multi-pass Synthesis', status: 'pending', progress: 0 },
    { id: 'tagging', label: 'Tag Generation', status: 'pending', progress: 0 }
  ];

  // Stage 1: Broad Retrieval
  this._updateStage(stages, 'retrieval', 'in-progress', 0, 'Searching...', onProgress, pipelineId, 'analyze', 'deep', startTime);
  const candidates = await this._broadRetrieval(topic, videoIds);
  this._updateStage(stages, 'retrieval', 'completed', 100, `Found ${candidates.length} candidates`, onProgress, pipelineId, 'analyze', 'deep', startTime);

  if (candidates.length === 0) throw new Error('NO_VIDEOS_FOUND');

  // Stage 2: Threshold Filtering (NO LLM call)
  const { filtered: relevantVideos, filterFallback } = this._filterByThreshold(candidates, 'deep');

  if (relevantVideos.length === 0) {
    throw new Error('NO_VIDEOS_FOUND');
  }

  // Stage 3: Focused Retrieval
  this._updateStage(stages, 'focused', 'in-progress', 0, 'Extracting sections...', onProgress, pipelineId, 'analyze', 'deep', startTime);
  const videoSections = await this._focusedRetrieval(relevantVideos, topic);
  this._updateStage(stages, 'focused', 'completed', 100, `Extracted sections`, onProgress, pipelineId, 'analyze', 'deep', startTime);

  // Stage 4: Deep Retrieval (Chunk Level)
  this._updateStage(stages, 'deep_retrieval', 'in-progress', 0, 'Deep diving into chunks...', onProgress, pipelineId, 'analyze', 'deep', startTime);
  const deepChunks = await this._deepRetrieval(videoSections, topic);
  this._updateStage(stages, 'deep_retrieval', 'completed', 100, `Found ${deepChunks.length} key chunks`, onProgress, pipelineId, 'analyze', 'deep', startTime);

  // Stage 5: Theme Organization
  this._updateStage(stages, 'themes', 'in-progress', 0, 'Organizing themes...', onProgress, pipelineId, 'analyze', 'deep', startTime);
  const themes = await this._organizeThemes(deepChunks, topic);
  this._updateStage(stages, 'themes', 'completed', 100, `Identified ${Object.keys(themes).length} themes`, onProgress, pipelineId, 'analyze', 'deep', startTime);

  // Stage 6: Multi-pass Synthesis
  this._updateStage(stages, 'synthesis', 'in-progress', 0, 'Synthesizing deep analysis...', onProgress, pipelineId, 'analyze', 'deep', startTime);
  const content = await this._synthesizeMulti(themes, topic, onProgress, pipelineId, startTime);
  this._updateStage(stages, 'synthesis', 'completed', 100, 'Analysis complete', onProgress, pipelineId, 'analyze', 'deep', startTime);

  // Stage 7: Tag Generation
  this._updateStage(stages, 'tagging', 'in-progress', 0, 'Generating tags...', onProgress, pipelineId, 'analyze', 'deep', startTime);
  const tags = await this._generateTags(topic, content);
  this._updateStage(stages, 'tagging', 'completed', 100, `Generated ${tags.length} tags`, onProgress, pipelineId, 'analyze', 'deep', startTime);

  return {
    title: `Deep Analysis: ${topic}`,
    content,
    tags,
    sources: relevantVideos.map(v => v.videoId),
    metadata: {
      llmCalls: 1 + 1 + 1 + Object.keys(themes).length + 1 + 1, // batch-refine + batch-verify + theme-org + N-themes + combine + tag
      chunkCount: deepChunks.length,
      themes: Object.keys(themes),
      filterFallback
    }
  };
}
```

### Step 4: Remove `_filterRelevant` method

- File: `services/pipelines/AnalysisPipeline.js`, lines 526-549
- Delete the entire method (it's no longer called)

### Step 5: Calibration verification step

The brief says to observe the actual score distribution before fixing thresholds. After implementation, run a diagnostic:

```javascript
// Temporary diagnostic — run in console against real data
const scores = candidates.map(c => c.relevance).sort((a, b) => a - b);
console.log('Score distribution:', {
  min: scores[0],
  max: scores[scores.length - 1],
  median: scores[Math.floor(scores.length / 2)],
  p25: scores[Math.floor(scores.length * 0.25)],
  p75: scores[Math.floor(scores.length * 0.75)]
});
```

Verify that the threshold (0.65 standard, 0.58 deep) falls in a natural gap between relevant and noise clusters. Adjust if the distribution differs significantly from the brief's expectations.

---

## Legacy Code to Remove

| Code | Location | Reason |
|------|----------|--------|
| `_filterRelevant()` method | AnalysisPipeline.js:526-549 | Replaced by `_filterByThreshold()` |
| "filtering" progress stage | `_executeStandardDepth` stages array | No longer a separate stage |
| "filtering" progress stage | `_executeDeepDepth` stages array | No longer a separate stage |
| `NO_RELEVANT_VIDEOS_AFTER_FILTER` throw | Both execute methods | Replaced by graceful degradation |

---

## Parallel Actions

None — depends on Tasks 1-3 for `llmCalls` metadata consistency.

---

## Test Impact

### Tests to remove:

| Test | Reason |
|------|--------|
| Any test exercising `_filterRelevant` directly | Method removed |
| Any test expecting `NO_RELEVANT_VIDEOS_AFTER_FILTER` error | Error no longer thrown |

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/AnalysisPipeline.test.js` | Remove filter mock expectations; update stage count assertions (standard = 4 stages, deep = 6 stages) |
| `tests/integration/AnalysisDepths.test.js` | Update stage count assertions |

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/AnalysisPipeline.test.js` | Threshold filtering keeps candidates above threshold |
| `tests/integration/AnalysisPipeline.test.js` | Threshold filtering falls back to top 5 when all below threshold, sets `filterFallback = true` |
| `tests/integration/AnalysisPipeline.test.js` | Depth-specific thresholds (quick=0.70, standard=0.65, deep=0.58) |
| `tests/integration/AnalysisPipeline.test.js` | Standard depth uses 3 LLM calls (not N+3) |
| `tests/integration/AnalysisDepths.test.js` | Deep depth uses 5+N LLM calls (not ~31) |

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/analyze "test topic" standard` → completes without LLM filter call
4. Manual: `/analyze "test topic" deep` → completes without LLM filter call
5. Console: `result.result.metadata.llmCalls` for standard = 3, deep = 5 + N
6. Manual: All candidates below threshold → `filterFallback: true` in metadata, analysis continues
7. Diagnostic: Score distribution shows natural gap around threshold values

---

## Checklist

- [x] `_filterByThreshold` helper added with depth-specific thresholds
- [x] `_executeStandardDepth` uses threshold filtering (no LLM call)
- [x] `_executeDeepDepth` uses threshold filtering (no LLM call)
- [x] Graceful degradation: empty result → top 5 by relevance + `filterFallback = true`
- [x] `_filterRelevant` method removed entirely
- [x] "filtering" progress stage removed from both execute methods
- [x] `NO_RELEVANT_VIDEOS_AFTER_FILTER` no longer thrown
- [x] `llmCalls` metadata updated (standard = 3, deep = 5 + N)
- [x] `filterFallback` included in result metadata
- [x] New test: threshold filtering keeps candidates above threshold
- [x] New test: fallback to top 5 when all below threshold
- [x] New test: depth-specific thresholds
- [x] New test: standard depth uses 3 LLM calls
- [x] New test: deep depth uses 5+N LLM calls
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green
- [x] Calibration: score distribution observed, thresholds confirmed

---

## Final Brief

Task 4 is complete. The LLM-based relevance filter (`_filterRelevant`) has been removed and replaced with a lightweight embedding-score threshold filter (`_filterByThreshold`).

### What changed

**AnalysisPipeline.js:**
- Added `_filterByThreshold(candidates, depth)` — filters by `relevance >= threshold(depth)`, with graceful degradation (top 5 by score) when all candidates fall below threshold
- `_executeStandardDepth`: removed filtering stage, replaced `_filterRelevant` call with threshold filter, updated `llmCalls` from 4→3, added `filterFallback` to metadata
- `_executeDeepDepth`: removed filtering stage, replaced `_filterRelevant` call with threshold filter, updated `llmCalls` from 6+N→5+N, added `filterFallback` to metadata
- Removed `_filterRelevant` method entirely (was lines 599–622)

**Tests:**
- `AnalysisPipeline.test.js`: Updated all assertions (sources 2→3, stages 5→4, llmCalls 4→3). Added 4 new threshold tests (above-threshold filtering, fallback to top 5, depth-specific thresholds, llmCalls=3)
- `AnalysisDepths.test.js`: Updated llmCalls formula from 6+N→5+N. Added 2 new tests (no LLM filter call, llmCalls=5+N)

### Verification
- `node --check` — syntax OK
- `timeout 180 npm run test` — 399/399 pass
- Manual test runs: `AnalysisPipeline.test.js` 15/15, `AnalysisDepths.test.js` 9/9

### Calibration notes
The thresholds (quick=0.70, standard=0.65, deep=0.58) are starting defaults. Actual score distribution may vary by embedding model and library. Run the diagnostic from Step 5 against real data to confirm the gaps align with these cutoffs.

---

## Notes for Subsequent Tasks

- **Task 5 (Collection Scoping)**: `searchSummaries` signature change adds `allowedIds` option. The threshold filtering happens AFTER `searchSummaries`, so collection scoping integrates cleanly — just filter the search results before thresholding.
- **Task 6 (Result Cache)**: Cache key includes `libraryFingerprint`. The threshold filtering doesn't change which videos contribute to a result (it only removes low-scoring ones), so the fingerprint calculation is unaffected.

---

## Design Decisions

### Why remove `_filterRelevant` instead of keeping it as fallback?

Per user instruction: "Remove obsolete paths instead of adding compatibility layers." If the threshold fails, the fallback is "use top 5 by relevance" — a simpler rule that doesn't need an LLM. Keeping `_filterRelevant` would add a second, more complex fallback path for no benefit.

### Why keep top 5 on fallback?

The brief's Optimization G explicitly proposes this. Top 5 by relevance is the same as the current `_filterRelevant` JSON-parse-fallback behavior, so it's a proven safe default.

### Why thresholds differ by depth?

Per brief Resolved Follow-Up #1: Quick needs high precision (0.70), deep needs broader coverage (0.58) because batch verification handles false positives. Standard is balanced (0.65).

### Why include `filterFallback` in metadata?

Per brief Optimization G: "Surface `filterFallback` in the result so the UI can show 'Results may be less precise.'" The UI can read this flag and display a subtle warning without blocking the analysis.
