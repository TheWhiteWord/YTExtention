# Task 2: Parallel Theme Synthesis + Streaming Partial Results

> **Spec**: `specs/017-advanced-ai-pipelines/brief-analyze.md`
> **Section**: Accepted Optimizations — D (Map-Reduce + Parallel Theme Synthesis), F (Streaming Partial Results)
> **Depends on**: Task 1 (batch refined query — no conflict, different code path)
> **Blocks**: Task 3 (batch deep verification — independent, but both touch `_executeDeepDepth` metadata)

---

## Goal

Run per-theme LLM analysis in parallel with `Promise.allSettled` instead of serially, and emit each theme summary as it resolves via the progress callback. This drops wall-clock time for the synthesis stage from `N × latency` to `max(latency)` and gives the user progressive visibility into the analysis.

---

## Current State Analysis

### The Inefficiency (Optimization D)

`_synthesizeMulti` (AnalysisPipeline.js:362-392) runs per-theme analysis serially:
```javascript
for (const [theme, chunks] of Object.entries(themes)) {
  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { thinkingMode });
  themeAnalyses.push(`## ${theme}\n\n${response.content}`);
}
```

Each theme waits for the previous one to complete. With 4 themes at 3s each, that's 12s of LLM time. Themes are fully independent — no shared state, no ordering dependency.

### No Streaming (Optimization F)

`_executeDeepDepth` (lines 188-249) emits progress only at stage boundaries (7 stages). Stage 6 ("Multi-pass Synthesis") shows "in-progress" until ALL themes are analyzed and combined. The user sees nothing for 12s, then the entire result appears.

The progress infrastructure exists (`_updateStage` → `_emitProgress`, lines 820-838) but has no mechanism for sub-stage partial results.

### What Stays the Same

- The final combination LLM call (Pass 2, lines 379-391) still runs after all themes complete
- The output shape (single markdown string) is unchanged
- The `onProgress` callback signature is extended, not replaced

---

## Target State

### New `_synthesizeMulti` Flow

```
1. Kick off all theme analyses in parallel (Promise.allSettled)
2. On each resolution: emit progress event with partial theme summary
3. After all resolve: run final combination call (Pass 2)
4. Return combined markdown (same as before)
```

### New Progress Event Shape

Extend `_emitProgress` to carry partial results:
```javascript
{
  pipelineId,
  mode: 'analyze',
  depth: 'deep',
  currentStage: { id: 'synthesis', ... },
  allStages,
  elapsedTime,
  partialResults: {                    // NEW — only present during synthesis
    themeName: string,                 // e.g. "Historical Context"
    themeSummary: string,              // the LLM-generated section
    completed: number,                 // themes done so far
    total: number                      // total themes
  }
}
```

The `partialResults` field is optional. Existing consumers that don't read it are unaffected.

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Parallelize `_synthesizeMulti` with `Promise.allSettled`; emit per-theme progress; extend `_emitProgress` to carry `partialResults`; update `_executeDeepDepth` to pass `onProgress` + `pipelineId` to `_synthesizeMulti`; update `llmCalls` metadata |

---

## Step-by-Step Implementation

### Step 1: Extend `_emitProgress` to accept partial results

- File: `services/pipelines/AnalysisPipeline.js`, lines 828-838
- Add optional `partialResults` parameter:

```javascript
// OLD:
_emitProgress(onProgress, pipelineId, mode, depth, stage, allStages, startTime) {
  onProgress({
    pipelineId,
    mode,
    depth,
    currentStage: stage,
    allStages,
    elapsedTime: Date.now() - startTime
  });
}

// NEW:
_emitProgress(onProgress, pipelineId, mode, depth, stage, allStages, startTime, partialResults = null) {
  onProgress({
    pipelineId,
    mode,
    depth,
    currentStage: stage,
    allStages,
    elapsedTime: Date.now() - startTime,
    ...(partialResults && { partialResults })
  });
}
```

### Step 2: Update `_updateStage` to pass partial results through

- File: `services/pipelines/AnalysisPipeline.js`, lines 820-826
- Add optional `partialResults` parameter:

```javascript
// OLD:
_updateStage(stages, stageId, status, progress, details, onProgress, pipelineId, mode, depth, startTime) {
  const stageIndex = stages.findIndex(s => s.id === stageId);
  if (stageIndex !== -1) {
    stages[stageIndex] = { ...stages[stageIndex], status, progress, details };
    this._emitProgress(onProgress, pipelineId, mode, depth, stages[stageIndex], stages, startTime);
  }
}

// NEW:
_updateStage(stages, stageId, status, progress, details, onProgress, pipelineId, mode, depth, startTime, partialResults = null) {
  const stageIndex = stages.findIndex(s => s.id === stageId);
  if (stageIndex !== -1) {
    stages[stageIndex] = { ...stages[stageIndex], status, progress, details };
    this._emitProgress(onProgress, pipelineId, mode, depth, stages[stageIndex], stages, startTime, partialResults);
  }
}
```

### Step 3: Parallelize `_synthesizeMulti`

- File: `services/pipelines/AnalysisPipeline.js`, lines 362-392
- Replace serial loop with `Promise.allSettled` + per-resolution callback:

```javascript
async _synthesizeMulti(themes, topic, onProgress = null, pipelineId = null, startTime = null) {
  const themeEntries = Object.entries(themes);
  const totalThemes = themeEntries.length;
  let completedThemes = 0;

  // Pass 1: Analyze each theme in parallel
  const themePromises = themeEntries.map(async ([theme, chunks]) => {
    const prompt = `
    Topic: "${topic}"
    Theme: "${theme}"
    Content:
    ${chunks.map(c => `- ${c.text} (${c.videoTitle})`).join('\n')}

    Write a detailed section about this theme.
    `;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
    const summary = `## ${theme}\n\n${response.content}`;

    // Emit partial result on resolution
    completedThemes++;
    if (onProgress) {
      // Use a lightweight progress event — doesn't change stage status
      onProgress({
        pipelineId,
        mode: 'analyze',
        depth: 'deep',
        currentStage: { id: 'synthesis', label: 'Multi-pass Synthesis', status: 'in-progress', progress: Math.round((completedThemes / totalThemes) * 80), details: `Analyzed theme: ${theme}` },
        allStages: [],  // caller can reconstruct if needed
        elapsedTime: startTime ? Date.now() - startTime : 0,
        partialResults: {
          themeName: theme,
          themeSummary: summary,
          completed: completedThemes,
          total: totalThemes
        }
      });
    }

    return { theme, summary };
  });

  const results = await Promise.allSettled(themePromises);

  // Collect successful analyses (order doesn't matter for combination)
  const themeAnalyses = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      themeAnalyses.push(result.value.summary);
    } else {
      console.warn('Theme analysis failed:', result.reason);
    }
  }

  // If ALL themes failed, return a fallback
  if (themeAnalyses.length === 0) {
    return `## Analysis\n\nTheme analysis failed for all ${totalThemes} themes.`;
  }

  // Pass 2: Combine (same as before)
  const prompt = `
  Topic: "${topic}"
  Sections:
  ${themeAnalyses.join('\n\n')}

  Write a cohesive introduction and conclusion to wrap these sections into a complete deep analysis.
  Return the full markdown.
  `;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { thinkingMode });
  return response.content;
}
```

### Step 4: Update `_executeDeepDepth` to pass `onProgress` + `pipelineId` to `_synthesizeMulti`

- File: `services/pipelines/AnalysisPipeline.js`, line 230
- Change:

```javascript
// OLD:
const content = await this._synthesizeMulti(themes, topic);

// NEW:
const content = await this._synthesizeMulti(themes, topic, onProgress, pipelineId, startTime);
```

### Step 5: Update `llmCalls` metadata in `_executeDeepDepth`

- File: `services/pipelines/AnalysisPipeline.js`, line 244
- Change: `llmCalls: 31` → accurate count

Current deep path after Task 1 (batch refine = 1):
- 1 filter + 1 batch refine + 10 deep verify + 1 theme org + N theme analysis + 1 combine + 1 tag = 15 + N

```javascript
llmCalls: 1 + 1 + 10 + 1 + Object.keys(themes).length + 1 + 1,
```

Note: Task 3 will reduce deep verify from 10→1, making it `6 + N`. Update the comment accordingly when Task 3 lands.

---

## Legacy Code to Remove

The serial `for` loop in `_synthesizeMulti` (lines 365-377) is replaced entirely. No separate cleanup needed.

---

## Parallel Actions

None — Task 1 modifies `_focusedRetrieval`, Task 2 modifies `_synthesizeMulti`. Different methods, no conflict.

---

## Test Impact

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/AnalysisDepths.test.js` | Deep depth test should verify `partialResults` appears in progress updates (if the mock generates themes) |

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/AnalysisPipeline.test.js` | `_synthesizeMulti` runs themes in parallel (mock tracks concurrent calls) |
| `tests/integration/AnalysisPipeline.test.js` | `_synthesizeMulti` emits per-theme progress via `onProgress` |
| `tests/integration/AnalysisPipeline.test.js` | `_synthesizeMulti` handles all-theme failure gracefully (returns fallback) |
| `tests/integration/AnalysisPipeline.test.js` | `_synthesizeMulti` handles partial failure (some themes fail, others succeed) |
| `tests/integration/AnalysisDepths.test.js` | Deep analysis progress includes `partialResults` during synthesis stage |

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/analyze "test topic" deep` → progress updates show themes appearing one by one during synthesis
4. Manual: Check logs — theme analysis LLM calls should overlap (not sequential)
5. Console: `result.result.metadata.llmCalls` for deep depth should reflect actual count (15 + N)

---

## Checklist

- [x] `_emitProgress` extended with optional `partialResults` parameter
- [x] `_updateStage` passes `partialResults` through to `_emitProgress`
- [x] `_synthesizeMulti` runs theme analyses via `Promise.allSettled` (parallel)
- [x] Each theme resolution emits progress with `partialResults: { themeName, themeSummary, completed, total }`
- [x] All-theme failure returns fallback string (no crash)
- [x] Partial failure collects successful themes, warns about failures
- [x] Final combination call (Pass 2) still runs after all themes resolve
- [x] `_executeDeepDepth` passes `onProgress`, `pipelineId`, `startTime` to `_synthesizeMulti`
- [x] `llmCalls` metadata updated to accurate count
- [x] New test: themes run in parallel (concurrent mock calls)
- [x] New test: per-theme progress emitted
- [x] New test: all-theme failure handled
- [x] New test: partial failure handled
- [x] New test: deep analysis progress includes `partialResults`
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green
- [ ] Manual: deep analysis shows progressive theme results

---

## Final Brief

**Task 2: Parallel Theme Synthesis + Streaming Partial Results** — completed 2026-09-02.

### What Changed

1. **`_emitProgress`** — extended with optional `partialResults` parameter. When provided, it's spread into the progress payload. Existing consumers unaffected (field absent when not provided).

2. **`_updateStage`** — extended with optional `partialResults` parameter, passed through to `_emitProgress`.

3. **`_synthesizeMulti`** — replaced serial `for` loop with `Promise.allSettled`:
   - All theme analyses kick off in parallel
   - Each resolution increments `completedThemes` and emits a progress event with `partialResults: { themeName, themeSummary, completed, total }`
   - After all resolve, successful themes are collected (order-independent)
   - If ALL themes fail, returns fallback string instead of crashing
   - Final combination call (Pass 2) unchanged

4. **`_executeDeepDepth`** — now passes `onProgress`, `pipelineId`, `startTime` to `_synthesizeMulti`.

5. **`llmCalls` metadata** — replaced hardcoded `31` with accurate expression: `1 + 1 + 10 + 1 + Object.keys(themes).length + 1 + 1` (filter + batch-refine + deep-verify + theme-org + N-themes + combine + tag).

### Tests Added

| File | Test |
|------|------|
| `AnalysisPipeline.test.js` | Themes run in parallel (concurrent calls tracked via active counter) |
| `AnalysisPipeline.test.js` | Per-theme progress emitted with correct `partialResults` shape |
| `AnalysisPipeline.test.js` | All-theme failure returns fallback string |
| `AnalysisPipeline.test.js` | Partial failure collects successful themes |
| `AnalysisDepths.test.js` | Deep analysis progress includes `partialResults` during synthesis |
| `AnalysisDepths.test.js` | `llmCalls` metadata is accurate (15 + N) |

### Verification

- `node --check services/pipelines/AnalysisPipeline.js` — OK
- `timeout 180 npm run test` — 399/399 pass
- Manual verification of progressive theme rendering in UI: pending (requires live LLM endpoint)

### Notes for Subsequent Tasks

- **Task 3** will reduce deep verify from 10→1, changing `llmCalls` to `6 + N`. The expression `1 + 1 + 10 + 1 + ...` will need updating when Task 3 lands.
- **Task 4** removes `_filterRelevant`, dropping the count by 1.
- The `partialResults` emission mechanism is now reusable for other stages (e.g., Task 3's batched verification could emit per-item results the same way).

---

## Notes for Subsequent Tasks

- **Task 3 (Batch Deep Verification)**: Modifies `_deepRetrieval` and `llmCalls` in `_executeDeepDepth`. The `llmCalls` expression in Step 5 will be updated again when deep verify goes 10→1.
- **Task 4 (Embedding Threshold + Fallback Fix)**: Removing `_filterRelevant` changes the deep path. The `llmCalls` count will drop by 1 (no filter call).
- **Task 5 (Collection Scoping)**: No conflict with synthesis.
- **Task 6 (Result Cache)**: No conflict.

---

## Design Decisions

### Why `Promise.allSettled` instead of `Promise.all`?

If one theme's LLM call fails, `Promise.all` rejects immediately and loses all other results. `Promise.allSettled` lets us collect successful themes and warn about failures. The final combination call can proceed with whatever themes succeeded.

### Why emit partial results via `onProgress` instead of a new callback?

The `onProgress` callback is already threaded through every stage. Adding a `partialResults` field to its payload is backward-compatible — existing consumers that don't read the field are unaffected. A new callback would require plumbing a second function through the entire pipeline.

### Why not stream partial results to the UI in this task?

The brief says "Emit each theme summary as it resolves (via `Promise.allSettled` with per-resolution callbacks). The Agent Tab progress tree already exists — hook each completion to a progress event." This task focuses on emitting the data. Rendering partial results in the Agent Tab UI is a separate concern (the UI already receives `onProgress` updates — it just needs to read `partialResults`). If the UI doesn't render them yet, that's a UI enhancement, not a pipeline defect.

### Why keep the final combination call serial?

The combination call depends on ALL theme summaries. It cannot start until Pass 1 completes. This is inherent to the map-reduce pattern — the reduce step needs all map outputs.
