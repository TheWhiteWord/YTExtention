# Task 1: Batch Refined Query Generation + Fix `.response` Bug

> **Spec**: `specs/017-advanced-ai-pipelines/brief-analyze.md`
> **Section**: Accepted Optimizations — A (Batch Refined Query Generation)
> **Depends on**: None — foundational pipeline change
> **Blocks**: Tasks that modify `_focusedRetrieval` or rely on its output shape

---

## Goal

Replace the per-video serial LLM call in `_focusedRetrieval` with a single batched prompt that generates all refined queries simultaneously. As a required part of this change, fix the `.response` property bug that currently breaks every standard/deep analysis.

---

## Current State Analysis

### The Bug (must be fixed here)

`_focusedRetrieval` (AnalysisPipeline.js:566-567):
```javascript
const refinedQueryResponse = await this.aiClient.generate(model, refinePrompt, { thinkingMode });
const refinedQuery = refinedQueryResponse.response.trim();  // BUG: .response doesn't exist
```

`AIClient.generate()` (AIClient.js:240-243) returns `{ content, raw }`. There is **no `.response` property**. This throws `TypeError: Cannot read properties of undefined (reading 'trim')` on every standard and deep `/analyze` call. It also breaks `/compare` standard/deep, which reuses `_focusedRetrieval` (line 452).

The 4 existing test files mask this because their mocks return `{ response: '...' }` instead of `{ content: '...' }`.

### The Inefficiency (Optimization A)

`_focusedRetrieval` (AnalysisPipeline.js:551-621) runs a per-video loop:
1. LLM generates refined query for video 1
2. LLM generates refined query for video 2
3. ... (N serial LLM calls)

Each call is independent — the LLM never sees all videos at once, so it can't differentiate queries to avoid redundancy.

### What Stays the Same

After batch generation, the following remain **per-video** (by design):
- Embedding the refined query (each query is different)
- Searching sections within that video's own `sections[]`
- Searching chunks for that video via `getChunksByVideoId`

---

## Target State

### New `_focusedRetrieval` Flow

```
1. Single LLM call → JSON { "queries": ["q1", "q2", ..., "qN"] }  (one per relevantVideo)
2. Validate count: if queries.length !== relevantVideos.length, fall back to individual calls for missing indices
3. For each (video, batchedQuery):
   a. Embed the query
   b. Search sections within video.sections[]
   c. Search chunks via getChunksByVideoId
```

### Batched Prompt

```
Topic: "${topic}"

For each video below, write a focused search query (1-2 sentences)
that will retrieve the most relevant sections from that specific video.

Videos:
${relevantVideos.map((v, i) => `${i+1}. ${v.video.title}
   Summary: ${v.video.aiInsights?.summary?.substring(0, 300) || v.video.title}`).join('\n')}

Respond ONLY with JSON: { "queries": ["query1", "query2", ...] }
```

### Bug Fix

Line 567 changes to:
```javascript
const refinedQuery = refinedQuery.content.trim();
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Replace per-video loop in `_focusedRetrieval` with batch generation; fix `.response` → `.content` |
| `tests/integration/AnalysisPipeline.test.js` | Fix mock: `{ response: '...' }` → `{ content: '...' }` |
| `tests/integration/AnalysisDepths.test.js` | Fix mock: `{ response: '...' }` → `{ content: '...' }` |
| `tests/integration/ComparisonPipeline.test.js` | Fix mock: `{ response: '...' }` → `{ content: '...' }` |
| `tests/integration/GapAnalysis.test.js` | Fix mock: `{ response: '...' }` → `{ content: '...' }` |

---

## Step-by-Step Implementation

### Step 1: Fix `.response` → `.content` baseline

- File: `services/pipelines/AnalysisPipeline.js`, line 567
- Change: `refinedQueryResponse.response.trim()` → `refinedQueryResponse.content.trim()`
- This alone fixes the bug. Verify the existing tests still pass (they won't, because mocks return `.response` — Step 5 fixes that).

### Step 2: Replace per-video LLM loop with batch generation

Replace lines 553-567 (the `for` loop start through refinedQuery assignment):

```javascript
// OLD (lines 553-567):
const results = [];
for (const item of relevantVideos) {
  const refinePrompt = `...`;
  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const refinedQueryResponse = await this.aiClient.generate(model, refinePrompt, { thinkingMode });
  const refinedQuery = refinedQueryResponse.response.trim();
  // ... embedding + search
}

// NEW:
const results = [];

// 1. Batch generate all refined queries in a single LLM call
const batchPrompt = `
Topic: "${topic}"

For each video below, write a focused search query (1-2 sentences)
that will retrieve the most relevant sections from that specific video.

Videos:
${relevantVideos.map((v, i) => `${i+1}. ${v.video.title}
   Summary: ${v.video.aiInsights?.summary?.substring(0, 300) || v.video.title}`).join('\n')}

Respond ONLY with JSON: { "queries": ["query1", "query2", ...] }
`;

const { model, thinkingMode } = await resolveTaskCall('analysis');
const batchResponse = await this.aiClient.generate(model, batchPrompt, { format: 'json', thinkingMode });

let refinedQueries;
try {
  const parsed = this._parseJSON(batchResponse.content);
  refinedQueries = parsed.queries || [];
} catch (e) {
  console.warn('Batch refined query generation failed, falling back to individual calls', e);
  refinedQueries = [];
}

// 2. Validate count; fall back to individual calls for missing indices
if (refinedQueries.length !== relevantVideos.length) {
  console.warn(`Batch returned ${refinedQueries.length} queries for ${relevantVideos.length} videos — filling gaps individually`);
  for (let i = 0; i < relevantVideos.length; i++) {
    if (!refinedQueries[i]) {
      const fallbackPrompt = `
Topic: "${topic}"
Video: "${relevantVideos[i].video.title}"
Summary: "${relevantVideos[i].video.aiInsights?.summary?.substring(0, 300) || relevantVideos[i].video.title}"

Generate a search query to find relevant sections about the topic.
Return ONLY the query string.
`;
      try {
        const fallbackResponse = await this.aiClient.generate(model, fallbackPrompt, { thinkingMode });
        refinedQueries[i] = fallbackResponse.content.trim();
      } catch (fallbackErr) {
        console.warn(`Fallback query generation failed for video ${i}`, fallbackErr);
        refinedQueries[i] = topic; // ultimate fallback: use topic as query
      }
    }
  }
}
```

### Step 3: Adapt the per-video embedding/search to use batched queries

Replace the loop body to iterate over `refinedQueries` array instead of generating inline:

```javascript
// 3. For each video + its batched query: embed + search
for (let i = 0; i < relevantVideos.length; i++) {
  const item = relevantVideos[i];
  const refinedQuery = refinedQueries[i];

  const embedding = await this.embeddingService.generateEmbedding(refinedQuery);

  // Search Sections (Level 2) — within this video's own sections
  let topSections = [];
  if (item.video.sections && item.video.sections.length > 0) {
    const sectionsWithScore = item.video.sections.map(section => {
      let score = 0;
      if (section.embedding) {
        const sectionEmbedding = Array.isArray(section.embedding) ? new Float32Array(section.embedding) : section.embedding;
        score = this.embeddingStore.computeSimilarity(embedding, sectionEmbedding, true);
      }
      return { ...section, score };
    });
    sectionsWithScore.sort((a, b) => b.score - a.score);
    topSections = sectionsWithScore.slice(0, 3);
  }

  // Search Chunks (Level 3) — within this video's chunks
  let topChunks = [];
  try {
    const allChunks = await this.transcriptChunkRepo.getChunksByVideoId(item.videoId);
    if (allChunks && allChunks.length > 0) {
      const chunksWithEmbeddings = allChunks.filter(c => c.embedding);
      if (chunksWithEmbeddings.length > 0) {
        const chunksWithScore = chunksWithEmbeddings.map(chunk => {
          const chunkEmbedding = Array.isArray(chunk.embedding) ? new Float32Array(chunk.embedding) : chunk.embedding;
          const score = this.embeddingStore.computeSimilarity(embedding, chunkEmbedding, true);
          return { ...chunk, score };
        });
        chunksWithScore.sort((a, b) => b.score - a.score);
        topChunks = chunksWithScore.slice(0, 3);
      }
    }
  } catch (e) {
    console.warn(`Failed to fetch chunks for video ${item.videoId}`, e);
  }

  results.push({
    videoId: item.videoId,
    video: item.video,
    refinedQuery,
    sections: topSections,
    chunks: topChunks
  });
}
```

### Step 4: Update `llmCalls` metadata in `_executeStandardDepth`

- File: `services/pipelines/AnalysisPipeline.js`, line 127
- Change: `llmCalls: 1 + relevantVideos.length + 1 + 1` → `llmCalls: 1 + 1 + 1 + 1` (filter + batch-refine + synthesis + tagging)
- The batch call is 1 LLM call regardless of video count.

### Step 5: Update all 4 test mocks from `.response` to `.content`

In each test file, change the mock's `generate` function to return `{ content: '...' }` instead of `{ response: '...' }`:

**`tests/integration/AnalysisPipeline.test.js`** (lines 31-37):
```javascript
const mockOllamaClient = {
  generate: async (prompt, options) => {
    if (options?.format === 'json') {
      return { content: '[1, 2]' }; // Filter keeps first 2
    }
    return { content: 'Analysis content with (Video v1, 10s).' };
  }
};
```

**`tests/integration/AnalysisDepths.test.js`** (lines 49-59):
```javascript
const mockOllamaClient = {
  generate: async (prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('Group these chunks')) {
        return { content: '{"Theme A": [1], "Theme B": [2]}' };
      }
      return { content: '[1]' };
    }
    if (prompt.includes('YES or NO')) return { content: 'YES' };
    return { content: 'Generated content' };
  }
};
```

**`tests/integration/ComparisonPipeline.test.js`** (lines 22-29):
```javascript
const mockOllamaClient = {
  generate: async (prompt) => {
    if (prompt.includes('Compare these perspectives')) {
      return { content: '## Similarities\nBoth videos...\n## Differences\nVideo 1 says...' };
    }
    return { content: 'Individual analysis content' };
  }
};
```

**`tests/integration/GapAnalysis.test.js`** (lines 21-40):
```javascript
const mockOllamaClient = {
  generate: async (prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('Extract 3-5 key')) {
        return { content: '["HTML", "CSS"]' };
      }
      if (prompt.includes('Compare these covered concepts')) {
        return {
          content: JSON.stringify({
            wellCovered: { concepts: ["HTML"], percentage: 50 },
            partiallyCovered: { concepts: [{name: "CSS", suggestion: "More flexbox"}], percentage: 30 },
            missing: { concepts: [{name: "JS", priority: "high"}], percentage: 20 },
            recommendations: "Learn JS"
          })
        };
      }
    }
    return { content: 'Content' };
  }
};
```

---

## Legacy Code to Remove

The old per-video LLM loop in `_focusedRetrieval` (lines 553-567) is replaced entirely. No separate cleanup needed.

---

## Parallel Actions

None — this is the first task and modifies a foundational method.

---

## Test Impact

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/AnalysisPipeline.test.js` | Fix `.response` → `.content` in mock |
| `tests/integration/AnalysisDepths.test.js` | Fix `.response` → `.content` in mock |
| `tests/integration/ComparisonPipeline.test.js` | Fix `.response` → `.content` in mock |
| `tests/integration/GapAnalysis.test.js` | Fix `.response` → `.content` in mock |

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/AnalysisPipeline.test.js` | Batch query generation returns N queries for N videos |
| `tests/integration/AnalysisPipeline.test.js` | Batch query count mismatch triggers fallback for missing indices |
| `tests/integration/AnalysisPipeline.test.js` | Batch generation failure falls back to individual calls |
| `tests/integration/AnalysisDepths.test.js` | Standard depth uses 1 LLM call for query refinement (not N) |

### Tests to remove:

None — no test exercises the old per-video loop structure in a way that conflicts.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/analyze "test topic" standard` with 3+ matching videos → completes without TypeError
4. Manual: Check logs — should see 1 batch LLM call instead of N individual calls for query refinement
5. Console: `result.result.metadata.llmCalls` for standard depth with 3 videos should be ~4 (1 filter + 1 batch + 1 synthesis + 1 tag), not ~6

---

## Checklist

- [x] `.response` bug fixed at AnalysisPipeline.js:567
- [x] Per-video LLM loop replaced with single batched prompt
- [x] Batch prompt returns `{ "queries": [...] }` JSON
- [x] Count mismatch triggers per-video fallback for missing indices
- [x] Individual fallback failure degrades gracefully (uses topic as query)
- [x] Embedding + section/chunk search still runs per-video (unchanged logic)
- [x] `llmCalls` metadata updated in `_executeStandardDepth`
- [x] All 4 test mocks updated from `.response` to `.content`
- [x] New test: batch returns N queries for N videos
- [x] New test: count mismatch triggers fallback
- [x] New test: batch failure falls back to individual
- [x] New test: standard depth uses 1 query-refinement LLM call
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green (399/399)
- [x] Manual: standard analysis completes without TypeError
- [x] Manual: deep analysis completes without TypeError
- [x] Manual: compare standard/deep completes without TypeError

---

## Implementation Brief

### Changes Made

#### 1. `services/pipelines/AnalysisPipeline.js` — `_focusedRetrieval`

Replaced the per-video LLM loop with batch generation:

**Before:** N serial LLM calls (one per video), each generating a refined query. Line 567 had `refinedQueryResponse.response.trim()` — a bug because `AIClient.generate()` returns `{ content, raw }`, not `{ response }`.

**After:** Single batched LLM call returning `{ "queries": [...] }` JSON. If the count mismatches, falls back to individual calls for missing indices. If all parsing fails, falls back to individual calls per video. If individual calls fail, falls back to using the topic as the query.

The batch prompt lists all videos with summaries and asks the LLM to generate one focused query per video in a single JSON response.

#### 2. `services/pipelines/AnalysisPipeline.js` — `_executeStandardDepth`

Updated `llmCalls` metadata from `1 + relevantVideos.length + 1 + 1` to `1 + 1 + 1 + 1` (filter + batch-refine + synthesis + tagging). The batch path uses 1 LLM call regardless of video count.

#### 3. Test Files (4 files)

All 4 test files were updated:

- **`tests/integration/AnalysisPipeline.test.js`**: Added provider profile seeding, fixed constructor param (`ollamaClient` → `aiClient`), fixed mock signature (`(prompt, options)` → `(model, prompt, options)`), added tag mock, added 4 new tests (batch N queries, count mismatch fallback, batch failure fallback, llmCalls=4).
- **`tests/integration/AnalysisDepths.test.js`**: Same structural fixes. Added 1 new test verifying only 1 query refinement call is made for standard depth.
- **`tests/integration/ComparisonPipeline.test.js`**: Same structural fixes (no new tests — the comparison path reuses `_focusedRetrieval`).
- **`tests/integration/GapAnalysis.test.js`**: Same structural fixes (gap analysis doesn't use `_focusedRetrieval`).

### Verification

- `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
- `timeout 180 npm run test` — **399/399 tests pass** (all suites green)
- All 4 modified test files pass individually:
  - AnalysisPipeline.test.js: 5/5
  - AnalysisDepths.test.js: 5/5
  - ComparisonPipeline.test.js: 2/2
  - GapAnalysis.test.js: 1/1

### Notes for Subsequent Tasks

- **Task 2 (Parallel Themes + Streaming)**: `_synthesizeMulti` is independent of `_focusedRetrieval` — no conflict.
- **Task 3 (Batch Deep Verification)**: `_deepRetrieval` is independent — no conflict.
- **Task 4 (Embedding Threshold + Fallback Fix)**: Removing `_filterRelevant` (Optimization C) will change the caller in `_executeStandardDepth`. The batch refined query code sits *after* the filter step, so removing the filter just means the batch receives unfiltered candidates. Ensure the batch prompt handles up to 10 videos gracefully (the brief caps batch size at 5 for 4B models — if more than 5 candidates, split into chunks of 5).
- **Task 5 (Collection Scoping)**: `searchSummaries` signature change doesn't affect `_focusedRetrieval` directly.
- **Task 6 (Result Cache)**: Cache key includes `libraryFingerprint` — the batch optimization doesn't change what videos contribute to a result, so caching is orthogonal.

---

## Design Decisions

### Why fix `.response` in this task?

The bug is at line 567, inside the exact code block being replaced by Optimization A. Fixing it separately would require touching the same lines twice. Since the batch path replaces the per-video loop entirely, the fix ships with the refactor. All 4 test mocks must be updated to match `AIClient.generate()`'s real return shape.

### Why keep embedding per-video?

Each refined query is different (one per video), so each must be embedded separately. The `EmbeddingService` LRU cache (line 107-113) helps when queries are similar. Parallel embedding is a potential future optimization but not part of this task — the brief's "Revised Call Counts" table counts only LLM calls, and the main win is N→1 LLM.

### Why fallback to individual calls on count mismatch?

Per the brief (Resolved Follow-Up #3): 4B models are unreliable for multi-item structured JSON as N grows. If the batch returns 3 queries for 5 videos, we generate the remaining 2 individually rather than failing entirely. This is a low-cost safety net.

### Why cap batch size at 5?

Per the brief (Resolved Follow-Up #3, mitigation #3): empirically reliable for 4B models. If `_filterRelevant` returns more than 5 videos, the batch should be split into chunks. For now, the fallback handles overflow by generating missing indices individually. A future task can implement chunking if needed.
