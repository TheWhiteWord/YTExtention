# Task 3: Batch Individual Analysis

> **Spec**: `specs/017-advanced-ai-pipelines/brief-compare.md`
> **Section**: Accepted Optimizations — A (Batch Individual Analysis)
> **Depends on**: Task 1 (ID resolution), Task 2 (embedding pre-comparison — independent)
> **Blocks**: Task 4 (structured dimensions — synthesis prompt changes)

---

## Goal

Replace the per-video serial LLM loop in `_executeCompare` with a single batched prompt that analyzes all videos simultaneously. Cut N serial calls → 1, with per-item fallback for missing indices.

---

## Current State Analysis

### The Inefficiency

`_executeCompare` (AnalysisPipeline.js:414-418) runs a serial loop:
```javascript
const analyses = [];
for (const vc of videoContent) {
  analyses.push(await this._analyzeIndividual(vc, topic));
}
```

For 5 videos, that's 5 serial LLM calls at ~3s each = 15s. Each call is independent — the LLM never sees all videos at once.

### The Brief's Instruction

The brief's batched prompt includes a load-bearing instruction: "Analyze each video INDEPENDENTLY — do not compare them to each other yet." Without this, small models collapse individual analysis and synthesis into one pass.

### Output Shape Change

Current `_analyzeIndividual` returns `{ videoTitle, analysis }`. The brief's batched JSON uses `{ videoId, analysis }`. The synthesis prompt (`_comparePerspectives`) uses `a.videoTitle` for section headers. The batch output must include both `videoId` and `videoTitle` for backward compatibility.

---

## Target State

### New `_analyzeIndividualBatch` Method

```javascript
async _analyzeIndividualBatch(videoContent, topic) {
  const batchPrompt = `
Topic: "${topic}"

For each video below, write a self-contained analysis of how it approaches the topic.
Analyze each video INDEPENDENTLY — do not compare them to each other yet.

${videoContent.map((vc, i) => `VIDEO ${i + 1}: "${vc.video.title}"
Summary: ${vc.video.aiInsights?.summary?.substring(0, 300) || vc.video.title}
Key sections:
${vc.sections?.slice(0, 3).map(s => `  - ${s.text?.substring(0, 150) || s.title || 'Section'}`).join('\n') || '  (no sections available)'}
`).join('\n')}

Respond ONLY with JSON:
{
  "analyses": [
    { "videoId": "video-1", "analysis": "..." },
    { "videoId": "video-2", "analysis": "..." }
  ]
}
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, batchPrompt, { format: 'json', thinkingMode });

  try {
    const parsed = this._parseJSON(response.content);
    const analyses = parsed.analyses || [];
    
    // Validate count; fall back to individual calls for missing indices
    if (analyses.length !== videoContent.length) {
      console.warn(`Batch returned ${analyses.length} analyses for ${videoContent.length} videos — filling gaps individually`);
      for (let i = 0; i < videoContent.length; i++) {
        if (!analyses[i]) {
          const fallback = await this._analyzeIndividual(videoContent[i], topic);
          analyses[i] = { videoId: `video-${i + 1}`, analysis: fallback.analysis };
        }
      }
    }
    
    return analyses;
  } catch (e) {
    console.warn('Batch individual analysis failed, falling back to serial calls', e);
    const analyses = [];
    for (const vc of videoContent) {
      const result = await this._analyzeIndividual(vc, topic);
      analyses.push({ videoId: vc.video.title, analysis: result.analysis });
    }
    return analyses;
  }
}
```

### Updated `_executeCompare`

```javascript
// Stage 2: Individual Analysis (batched)
this._updateStage(stages, 'individual', 'in-progress', 0, 'Analyzing videos...', onProgress, pipelineId, 'compare', depth, startTime);
const analyses = await this._analyzeIndividualBatch(videoContent, topic);
this._updateStage(stages, 'individual', 'completed', 100, `Analyzed ${analyses.length} videos`, onProgress, pipelineId, 'compare', depth, startTime);
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_analyzeIndividualBatch`; update `_executeCompare` to use batch method; keep `_analyzeIndividual` for fallback |
| `tests/integration/ComparisonPipeline.test.js` | Add batch analysis tests |

---

## Step-by-Step Implementation

### Step 1: Add `_analyzeIndividualBatch` method

- File: `services/pipelines/AnalysisPipeline.js`
- Add after `_analyzeIndividual` (after line 481):

```javascript
async _analyzeIndividualBatch(videoContent, topic) {
  const batchPrompt = `
Topic: "${topic}"

For each video below, write a self-contained analysis of how it approaches the topic.
Analyze each video INDEPENDENTLY — do not compare them to each other yet.

${videoContent.map((vc, i) => `VIDEO ${i + 1}: "${vc.video.title}"
Summary: ${vc.video.aiInsights?.summary?.substring(0, 300) || vc.video.title}
Key sections:
${vc.sections?.slice(0, 3).map(s => `  - ${s.text?.substring(0, 150) || s.title || 'Section'}`).join('\n') || '  (no sections available)'}
`).join('\n')}

Respond ONLY with JSON:
{
  "analyses": [
    { "videoId": "video-1", "analysis": "..." },
    { "videoId": "video-2", "analysis": "..." }
  ]
}
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, batchPrompt, { format: 'json', thinkingMode });

  try {
    const parsed = this._parseJSON(response.content);
    const analyses = parsed.analyses || [];

    if (analyses.length !== videoContent.length) {
      console.warn(`Batch returned ${analyses.length} analyses for ${videoContent.length} videos — filling gaps individually`);
      for (let i = 0; i < videoContent.length; i++) {
        if (!analyses[i]) {
          const fallback = await this._analyzeIndividual(videoContent[i], topic);
          analyses[i] = { videoId: `video-${i + 1}`, analysis: fallback.analysis };
        }
      }
    }

    return analyses;
  } catch (e) {
    console.warn('Batch individual analysis failed, falling back to serial calls', e);
    const analyses = [];
    for (const vc of videoContent) {
      const result = await this._analyzeIndividual(vc, topic);
      analyses.push({ videoId: vc.video.title, analysis: result.analysis });
    }
    return analyses;
  }
}
```

### Step 2: Update `_executeCompare` to use batch method

- File: `services/pipelines/AnalysisPipeline.js`, lines 413-418
- Replace:

```javascript
// OLD:
const analyses = [];
for (const vc of videoContent) {
  analyses.push(await this._analyzeIndividual(vc, topic));
}

// NEW:
const analyses = await this._analyzeIndividualBatch(videoContent, topic);
```

### Step 3: Update `llmCalls` metadata

- File: `services/pipelines/AnalysisPipeline.js`, line 430
- Change: `llmCalls: videoIds.length + 1` → `llmCalls: 1 + 1` (batch analysis + synthesis)

---

## Legacy Code to Remove

`_analyzeIndividual` is kept as a fallback for batch failures and for the per-item gap-filling. No separate cleanup needed.

---

## Parallel Actions

None — depends on Tasks 1-2 completing first.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/ComparisonPipeline.test.js` | Batch analysis returns N analyses for N videos |
| `tests/integration/ComparisonPipeline.test.js` | Batch count mismatch triggers fallback for missing indices |
| `tests/integration/ComparisonPipeline.test.js` | Batch failure falls back to serial calls |
| `tests/integration/ComparisonPipeline.test.js` | Standard depth uses 1 LLM call for individual analysis (not N) |

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/ComparisonPipeline.test.js` | Mock must handle the batch prompt (checks for "Analyze each video INDEPENDENTLY" and returns `{ content: '{"analyses": [...]}' }`) |

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/compare id1,id2,id3 "topic"` → 1 LLM call for individual analysis (not 3)
4. Console: `result.result.metadata.llmCalls` for 3 videos = 2 (1 batch + 1 synthesis)

---

## Checklist

- [x] `_analyzeIndividualBatch` added with batched prompt
- [x] Prompt includes "Analyze each video INDEPENDENTLY" instruction
- [x] Batch returns `{ "analyses": [...] }` JSON
- [x] Count mismatch triggers per-item fallback
- [x] JSON parse failure falls back to serial calls
- [x] `_executeCompare` uses batch method
- [x] `llmCalls` metadata updated (1 + 1)
- [x] New test: batch returns N analyses for N videos
- [x] New test: count mismatch triggers fallback
- [x] New test: batch failure falls back to serial
- [x] New test: standard depth uses 1 analysis LLM call
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 4 (Structured Dimensions)**: The synthesis prompt (`_comparePerspectives`) will be updated to use structured dimensions. The batch analysis output shape (`{ videoId, analysis }`) is compatible — the synthesis prompt can map `videoId` back to `videoTitle` if needed.
- **Task 5 (Section-Anchored Evidence)**: Uses section text from `_focusedRetrieval`. No conflict.
- **Task 6 (Topic-Free Divergence)**: Uses embedding similarity from Task 2. No conflict.

---

## Design Decisions

### Why keep `_analyzeIndividual` as fallback?

Per the brief (Resolved Follow-Up #3): 4B models are unreliable for multi-item structured JSON as N grows. If the batch returns 2 analyses for 3 videos, we generate the 3rd individually rather than failing entirely. This is a low-cost safety net.

### Why include sections in the batch prompt?

The brief's batched prompt includes "Key sections" for each video. This gives the LLM ground-truth evidence to base its analysis on, reducing hallucination. The sections come from `_focusedRetrieval` (already computed in `_extractVideoContent`).

### Why cap batch size at 5?

Per the brief (Resolved Follow-Up #3, mitigation #3): empirically reliable for 4B models. Task 1 enforces a hard cap of 7 videos, but the batch prompt should ideally be limited to 5. If more than 5 videos are provided, the batch should be split into chunks of 5. For now, the fallback handles overflow by generating missing indices individually.

---

## Implementation Brief — Task 3 Complete

### What was done

**Code Analysis Findings:**

1. **`_extractVideoContent` discards sections/chunks** — The method flattened focused sections into `.content` string but dropped `sections` and `chunks` arrays. The batch prompt needs `vc.sections` to provide ground-truth evidence. **Fix:** Extended the return object to include both `content` (string) and `sections`/`chunks` arrays.

2. **Output shape mismatch** — `_comparePerspectives` reads `a.videoTitle` for section headers. Original `_analyzeIndividual` returned `{ videoTitle, analysis }` but the batch output was specified as `{ videoId, analysis }` (missing `videoTitle`). **Fix:** Both `_analyzeIndividual` and `_analyzeIndividualBatch` now return `{ videoId, videoTitle, analysis }` — consistent shape that satisfies synthesis prompt requirements.

3. **`try/catch` scope too narrow** — The original batch method only wrapped the JSON parse in `try/catch`, but if `aiClient.generate` itself fails (network error, model overload), the error propagates uncaught. **Fix:** Wrapped both `generate` AND `_parseJSON` in the same `try` block.

**Implementation:**

- Added `_analyzeIndividualBatch(videoContent, topic)` method after `_analyzeIndividual` in `AnalysisPipeline.js`
- Batch prompt includes all videos with summaries and key sections (load-bearing "Analyze each video INDEPENDENTLY" instruction)
- Count mismatch → per-item fallback via existing `_analyzeIndividual`
- Parse failure OR generate failure → serial fallback (all videos analyzed individually)
- `_executeCompare` now calls `_analyzeIndividualBatch` instead of serial loop
- `llmCalls` metadata changed from `N + 1` to `2` (1 batch + 1 synthesis)

**Tests Added (4 new):**

| Test | What it covers |
|------|---------------|
| `Batch: Returns N analyses for N videos` | Standard depth produces analyses for all 3 videos |
| `Batch: llmCalls = 2 (1 batch + 1 synthesis)` | Confirms metadata reflects single batch call |
| `Batch: Count mismatch triggers fallback` | Returns N-1 analyses → 3rd generated individually |
| `Batch: Failure falls back to serial` | `generate()` throws → caught → serial fallback succeeds |

**Mock Updates:**
- Added detection of batch prompt (`prompt.includes('Analyze each video INDEPENDENTLY')`)
- Returns JSON `{ analyses: [...] }` with correct count based on `VIDEO N:` pattern matching
- `SIMULATE_MISMATCH` topic → returns 1 fewer analysis
- `SIMULATE_BATCH_FAILURE` topic → throws to test catch path

### Verification

```
node --check services/pipelines/AnalysisPipeline.js → OK
timeout 180 npm run test → 412/412 passed (100% success rate)
```

### Files Modified

- `services/pipelines/AnalysisPipeline.js` — Added `_analyzeIndividualBatch`, updated `_analyzeIndividual` return shape, updated `_executeCompare`, fixed `llmCalls`
- `tests/integration/ComparisonPipeline.test.js` — Updated mock for batch prompt, added 4 new tests
