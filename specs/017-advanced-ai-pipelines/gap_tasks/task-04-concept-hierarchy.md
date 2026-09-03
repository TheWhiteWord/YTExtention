# Task 4: Concept Hierarchy (Two-Level + Prerequisites)

> **Spec**: `specs/017-advanced-ai-pipelines/brief-gaps.md`
> **Section**: Accepted Optimizations — D (Concept Hierarchy)
> **Depends on**: Task 3 (structured curriculum)
> **Blocks**: Tasks 5-8

---

## Goal

Organize extracted concepts into foundations/intermediate/advanced levels and identify prerequisite relationships. This enables gap prioritization — missing foundations matter more than missing advanced topics.

---

## Current State Analysis

### Flat Concept List

After Task 2, concepts are a flat list of strings. No hierarchy, no levels, no prerequisites. All gaps are treated equally.

### The Brief's Approach

One LLM call organizes concepts into levels and identifies prerequisites:
- Foundations, intermediate, advanced
- Prerequisite relationships (A must come before B)

---

## Target State

### New `_organizeConceptHierarchy` Method

```javascript
async _organizeConceptHierarchy(concepts, domain) {
  const prompt = `
Given these concepts from a ${domain} library:
${concepts.map(c => c.concept || c).join(', ')}

Organize them into: core foundations, intermediate topics, advanced topics.
Also identify 3-5 prerequisite relationships (A must come before B).

Return JSON:
{
  "foundations": ["c1", "c2"],
  "intermediate": ["c3", "c4"],
  "advanced": ["c5", "c6"],
  "prerequisites": [{ "before": "c1", "after": "c3" }]
}
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });

  try {
    return this._parseJSON(response.content);
  } catch (e) {
    console.warn('Concept hierarchy organization failed', e);
    return { foundations: [], intermediate: concepts.map(c => c.concept || c), advanced: [], prerequisites: [] };
  }
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_organizeConceptHierarchy`; update `_executeGaps` to organize hierarchy |
| `tests/integration/GapAnalysis.test.js` | Add hierarchy tests |

---

## Step-by-Step Implementation

### Step 1: Add `_organizeConceptHierarchy`

```javascript
async _organizeConceptHierarchy(concepts, domain) {
  const prompt = `
Given these concepts from a ${domain} library:
${concepts.map(c => c.concept || c).join(', ')}

Organize them into: core foundations, intermediate topics, advanced topics.
Also identify 3-5 prerequisite relationships (A must come before B).

Return JSON:
{
  "foundations": ["c1", "c2"],
  "intermediate": ["c3", "c4"],
  "advanced": ["c5", "c6"],
  "prerequisites": [{ "before": "c1", "after": "c3" }]
}
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });

  try {
    return this._parseJSON(response.content);
  } catch (e) {
    console.warn('Concept hierarchy organization failed', e);
    return { foundations: [], intermediate: concepts.map(c => c.concept || c), advanced: [], prerequisites: [] };
  }
}
```

### Step 2: Update `_executeGaps`

```javascript
// After coverage analysis:
const hierarchy = await this._organizeConceptHierarchy(verifiedConcepts, domain);
```

---

## Legacy Code to Remove

None — additive.

---

## Parallel Actions

None — depends on Task 3.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/GapAnalysis.test.js` | Hierarchy organization returns levels |
| `tests/integration/GapAnalysis.test.js` | Prerequisites identified |
| `tests/integration/GapAnalysis.test.js` | Failure returns fallback |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/gaps "machine learning"` → concepts organized into levels

---

## Checklist

- [x] `_organizeConceptHierarchy` organizes concepts into levels
- [x] Prerequisites identified
- [x] Failure returns fallback
- [x] `_executeGaps` calls hierarchy organization
- [x] New test: hierarchy organization
- [x] New test: prerequisites identified
- [x] New test: failure returns fallback
- [x] New test: gaps pipeline includes hierarchy in output
- [x] New test: gaps pipeline llmCalls = 4
- [x] New test: hierarchy handles plain string concepts
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 5 (Tag Cross-Reference)**: No direct conflict.
- **Task 6 (Near-Match Reclassification)**: No direct conflict.
- **Task 7 (YouTube Search Links)**: No direct conflict.
- **Task 8 (Incremental Cache)**: Cache the hierarchy alongside the result.

---

## Design Decisions

### Why three levels (foundations/intermediate/advanced)?

Per the brief: "One LLM call organizes concepts into foundations/intermediate/advanced + identifies prerequisite relationships." Three levels provide enough granularity for gap prioritization without overwhelming the LLM.

### Why prerequisite relationships?

Prerequisites enable structural gap detection — covering "attention mechanisms" without "RNNs" is an orphaned advanced coverage. Identifying prerequisites surfaces these structural issues.

---

## Implementation Brief — Task 4 Complete

### What was done

**Code Analysis Findings:**

1. **`_organizeConceptHierarchy` try/catch scope was too narrow** — The original brief only wrapped `_parseJSON` in try/catch, but if `aiClient.generate` itself fails (network error, model overload), the error propagates uncaught. **Fix:** Wrapped both `generate()` AND `_parseJSON()` in the same try block — consistent with the pattern used in `_generateCurriculum`.

2. **`verifiedConcepts` is array of objects** `{ concept, coverage, maxScore, sections }` — The brief's `concepts.map(c => c.concept || c)` correctly handles both object and plain string inputs. Verified that `_executeGaps` passes `verifiedConcepts` (objects from `_matchConceptsEmbeddings`).

3. **`llmCalls` metadata was 3** — Didn't account for the new hierarchy call. **Fix:** Updated to 4 (batch extraction + curriculum + coverage + hierarchy).

**Implementation:**

- Added `_organizeConceptHierarchy(concepts, domain)` method after `_analyzeCoverage` in `AnalysisPipeline.js`
- Prompt asks for foundations/intermediate/advanced JSON + prerequisites array
- Failure returns `{ foundations: [], intermediate: [...all concepts], advanced: [], prerequisites: [] }` (graceful fallback)
- `_executeGaps` now calls hierarchy after coverage analysis
- Markdown output includes new "## Concept Hierarchy" section with foundations/intermediate/advanced/prerequisites subsections
- Hierarchy stored in metadata for downstream tasks
- `llmCalls` changed from 3 → 4

**Tests Added (5 new):**

| Test | What it covers |
|------|---------------|
| `Concept hierarchy organizes concepts into levels` | Verifies foundations/intermediate/advanced arrays + prerequisites from mock |
| `Concept hierarchy failure returns fallback` | `generate()` throws → caught → returns all concepts in intermediate |
| `Gaps pipeline includes hierarchy in output` | Full pipeline renders Concept Hierarchy section with prerequisites |
| `Gaps pipeline uses 4 LLM calls` | Confirms metadata reflects new call count |
| `Hierarchy handles plain string concepts` | Array of strings works (c.concept \|\| c fallback) |

**Mock Updates:**
- Added hierarchy generation response handler (`prompt.includes('Organize them into: core foundations')`)

### Verification

```
node --check services/pipelines/AnalysisPipeline.js → OK
node tests/integration/GapAnalysis.test.js → 20/20 passed
timeout 180 npm run test → All suites green
```

### Files Modified

- `services/pipelines/AnalysisPipeline.js` — Added `_organizeConceptHierarchy`, updated `_executeGaps`, updated `llmCalls`, added hierarchy rendering
- `tests/integration/GapAnalysis.test.js` — Added hierarchy mock handler, added 5 new tests, updated existing Test 6 (llmCalls 3→4)
