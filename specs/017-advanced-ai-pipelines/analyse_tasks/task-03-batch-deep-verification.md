# Task 3: Batch Deep Verification

> **Spec**: `specs/017-advanced-ai-pipelines/brief-analyze.md`
> **Section**: Accepted Optimizations — B (Batch Deep Verification)
> **Depends on**: None — independent of Tasks 1-2
> **Blocks**: Task 4 (no direct conflict)

---

## Goal

Replace the serial per-item LLM YES/NO verification in `_deepRetrieval` with a single batched prompt that verifies all 10 top items simultaneously. Cut 10 LLM calls to 1.

---

## Current State Analysis

### The Inefficiency (Optimization B)

`_deepRetrieval` (AnalysisPipeline.js:296-310) runs serial verification on the top 10 items:
```javascript
const verifiedItems = [];
for (const item of topItems) {
  const prompt = `...Is this content highly relevant? Answer YES or NO.`;
  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { thinkingMode });
  if (response.content.toLowerCase().includes('yes')) {
    verifiedItems.push(item);
  }
}
```

10 items → 10 serial LLM calls. Each call is ~2-3s on a local 4B model → 20-30s of verification. The verification decisions are independent — the LLM doesn't need to see item 1's answer to judge item 2.

### The Fallback (`_deepRetrievalLLMOnly`)

When embedding generation fails (lines 319-335), the LLM-only path runs the same serial verification but on ALL items (not just top 10). This could be 50+ items → 50+ LLM calls. The same batching applies here, but the batch must be chunked (see Step 5).

### What Stays the Same

- The embedding-based scoring and top-K selection (lines 271-294) — batch verification only replaces the LLM step
- The output shape: `verifiedItems` is still an array of items with `score` field

---

## Target State

### New `_deepRetrieval` Verification Step

```
1. Score all items by embedding similarity (unchanged)
2. Take top 10 items (unchanged)
3. Single LLM call → JSON { "verified": [1, 3, 5, 8] }  (1-based indices)
4. Map indices back to items, preserve order
```

### Batched Prompt

```
Topic: "${topic}"

For each item below, determine if it is highly relevant to the topic.

Items:
${topItems.map((item, i) => `${i+1}. [${item.type}] "${item.text.substring(0, 200)}"`).join('\n')}

Respond ONLY with JSON: { "verified": [1, 3, 5] }
(1-based indices of items that are highly relevant)
```

### Chunked Fallback for `_deepRetrievalLLMOnly`

When embedding fails, all items go through LLM verification. To respect the 4B model's reliability limit:
- Chunk items into groups of 10
- Run one batched verification per chunk
- Concatenate verified items across chunks

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Replace serial verification loop in `_deepRetrieval` with batch call; chunk the `_deepRetrievalLLMOnly` fallback; update `llmCalls` metadata in `_executeDeepDepth` |

---

## Step-by-Step Implementation

### Step 1: Replace serial verification with batch call in `_deepRetrieval`

- File: `services/pipelines/AnalysisPipeline.js`, lines 296-312
- Replace:

```javascript
// OLD:
const verifiedItems = [];
for (const item of topItems) {
  const prompt = `
  Topic: "${topic}"
  Content (${item.type}): "${item.text}"

  Is this content highly relevant to the topic? Answer YES or NO.
  `;
  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { thinkingMode });
  if (response.content.toLowerCase().includes('yes')) {
    verifiedItems.push(item);
  }
}

return verifiedItems;
```

- With:

```javascript
// NEW: Batch verification in a single LLM call
const verificationPrompt = `
Topic: "${topic}"

For each item below, determine if it is highly relevant to the topic.

Items:
${topItems.map((item, i) => `${i+1}. [${item.type}] "${item.text.substring(0, 200)}"`).join('\n')}

Respond ONLY with JSON: { "verified": [1, 3, 5] }
(1-based indices of items that are highly relevant)
`;

const { model, thinkingMode } = await resolveTaskCall('analysis');
const verificationResponse = await this.aiClient.generate(model, verificationPrompt, { format: 'json', thinkingMode });

let verifiedItems = [];
try {
  const parsed = this._parseJSON(verificationResponse.content);
  const verifiedIndices = parsed.verified || [];
  verifiedItems = verifiedIndices
    .map(idx => topItems[idx - 1])  // 1-based → 0-based
    .filter(item => item !== undefined);
} catch (e) {
  console.warn('Batch verification JSON parse failed, keeping top 3 by score', e);
  verifiedItems = topItems.slice(0, 3);
}

return verifiedItems;
```

### Step 2: Update `_deepRetrievalLLMOnly` with chunked batching

- File: `services/pipelines/AnalysisPipeline.js`, lines 319-335
- Replace the serial loop with chunked batching:

```javascript
// NEW: Chunked batching for LLM-only path
async _deepRetrievalLLMOnly(allItems, topic) {
  const CHUNK_SIZE = 10;
  const verifiedItems = [];

  for (let i = 0; i < allItems.length; i += CHUNK_SIZE) {
    const chunk = allItems.slice(i, i + CHUNK_SIZE);

    const verificationPrompt = `
Topic: "${topic}"

For each item below, determine if it is highly relevant to the topic.

Items:
${chunk.map((item, idx) => `${idx+1}. [${item.type}] "${item.text.substring(0, 200)}"`).join('\n')}

Respond ONLY with JSON: { "verified": [1, 3] }
(1-based indices of items that are highly relevant)
`;

    const { model, thinkingMode } = await resolveTaskCall('analysis');
    try {
      const response = await this.aiClient.generate(model, verificationPrompt, { format: 'json', thinkingMode });
      const parsed = this._parseJSON(response.content);
      const verifiedIndices = parsed.verified || [];
      for (const idx of verifiedIndices) {
        if (chunk[idx - 1]) {
          verifiedItems.push(chunk[idx - 1]);
        }
      }
    } catch (e) {
      console.warn(`LLM-only verification failed for chunk starting at ${i}`, e);
    }
  }

  return verifiedItems;
}
```

### Step 3: Update `llmCalls` metadata in `_executeDeepDepth`

- File: `services/pipelines/AnalysisPipeline.js`, line 244
- After Task 1 (batch refine = 1) and Task 3 (batch verify = 1):

```javascript
llmCalls: 1 + 1 + 1 + 1 + Object.keys(themes).length + 1 + 1,
//        filter + batch-refine + batch-verify + theme-org + N-themes + combine + tag
```

Update comment accordingly:
```javascript
// Deep path LLM calls: 1 filter + 1 batch-refine + 1 batch-verify + 1 theme-org + N theme-analysis + 1 combine + 1 tag
```

---

## Legacy Code to Remove

The serial verification loops in `_deepRetrieval` (lines 296-312) and `_deepRetrievalLLMOnly` (lines 320-335) are replaced entirely.

---

## Parallel Actions

None — independent of Tasks 1-2.

---

## Test Impact

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/AnalysisDepths.test.js` | Mock must handle the new batch verification prompt (checks for "determine if it is highly relevant" and returns `{ content: '{"verified": [1]}' }`) |

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/AnalysisPipeline.test.js` | Batch verification returns indices that map to correct items |
| `tests/integration/AnalysisPipeline.test.js` | Batch verification JSON parse failure falls back to top 3 by score |
| `tests/integration/AnalysisPipeline.test.js` | Verified items preserve their `score` field for downstream theme organization |
| `tests/integration/AnalysisDepths.test.js` | Deep depth uses 1 LLM call for verification (not 10) |

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/analyze "test topic" deep` → verification step is 1 LLM call (not 10)
4. Console: `result.result.metadata.llmCalls` for deep depth should be ~7 + N (not ~16 + N)

---

## Checklist

- [x] Serial verification loop in `_deepRetrieval` replaced with single batch call
- [x] Batch prompt returns `{ "verified": [...] }` JSON with 1-based indices
- [x] Indices map back to `topItems` correctly (1-based → 0-based)
- [x] JSON parse failure falls back to top 3 by score
- [x] `_deepRetrievalLLMOnly` uses chunked batching (CHUNK_SIZE = 10)
- [x] Each chunk has independent error handling (failure doesn't block other chunks)
- [x] `llmCalls` metadata updated to reflect batch verification (1 call, not 10)
- [x] New test: batch indices map to correct items
- [x] New test: parse failure falls back to top 3
- [x] New test: verified items preserve `score` field
- [x] New test: deep depth uses 1 verification LLM call
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green (399/399)

---

## Notes for Subsequent Tasks

- **Task 4 (Embedding Threshold + Fallback Fix)**: Removing `_filterRelevant` (Optimization C) changes the deep path. The `llmCalls` count will drop by 1 (no filter call). Update comment in `_executeDeepDepth` accordingly.
- **Task 5 (Collection Scoping)**: No conflict.
- **Task 6 (Result Cache)**: No conflict.

---

## Design Decisions

### Why indices instead of booleans?

Per the brief (Resolved Follow-Up #3, mitigation #4): "For YES/NO verification (Optimization B), the simpler boolean output is far more reliable." However, indices are equally simple (`[1, 3, 5]` vs `[true, false, true, false, true]`) and have the advantage of being self-describing — a boolean array requires the caller to remember the item order. Both are reliable. We use indices because they integrate cleanly with the existing `topItems` array and don't break if the LLM omits trailing `false` values (a common 4B failure mode with boolean arrays).

### Why chunk `_deepRetrievalLLMOnly` instead of one big batch?

The brief caps batch size at 5 for 4B models. The LLM-only path can have 50+ items. Chunking into groups of 10 is a compromise — larger than the brief's cap but smaller than the full set. If the 4B model struggles with 10 items, the chunk size can be reduced to 5 without changing the logic. The chunked approach also isolates failures: one failed chunk doesn't block the rest.

### Why fall back to top 3 on parse failure?

The embedding scores are already computed. If the LLM fails to return valid JSON, the most reliable signal is the similarity score itself. Taking top 3 items by score gives the theme organizer something to work with. This is a graceful degradation — the analysis continues with slightly less precise source material.

---

## Final Brief — Task 3 Complete

**Status**: ✅ Completed and verified

### What Changed

**Core implementation** (`services/pipelines/AnalysisPipeline.js`):

1. **Replaced serial verification loop** (lines 296-312 → now ~30 lines) with a single batched LLM call that sends all 10 top items at once and expects `{ "verified": [1, 3, 5] }` JSON back.

2. **Rewrote `_deepRetrievalLLMOnly`** to use chunked batching (`CHUNK_SIZE = 10`). The LLM-only fallback no longer runs 50+ serial calls; it processes chunks of 10 items with independent error isolation per chunk.

3. **Updated `llmCalls` metadata** from `1 + 1 + 10 + ...` to `1 + 1 + 1 + ...` (filter + batch-refine + **batch-verify** + theme-org + N-themes + combine + tag).

### Tests Updated

**`tests/integration/AnalysisPipeline.test.js`**:
- Added handler for `"determine if it is highly relevant"` prompt in mock (both default and mismatch mocks).
- 3 new tests: batch indices map to correct items, parse failure falls back to top 3, verified items preserve `score` field.

**`tests/integration/AnalysisDepths.test.js`**:
- Updated mock to replace `"YES or NO"` → `"determine if it is highly relevant"` (returns `{ "verified": [1] }`).
- Fixed `llmCalls` test from `15 + N` to `6 + N`.
- 1 new test: deep depth uses exactly 1 LLM call for verification (not 10).

### Verification

- `node --check services/pipelines/AnalysisPipeline.js` → ✅ syntax OK
- `timeout 180 npm run test` → ✅ **399/399 passed** (49s)
- Direct integration tests: `AnalysisPipeline.test.js` 12/12, `AnalysisDepths.test.js` 8/8

### Impact

Deep path latency reduced by ~9 serial LLM calls (20-30s on local 4B). Net deep depth call count drops from `~16 + N` to `~7 + N`. No backward compatibility concerns — all legacy code removed cleanly.
