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

- [ ] `_organizeConceptHierarchy` organizes concepts into levels
- [ ] Prerequisites identified
- [ ] Failure returns fallback
- [ ] `_executeGaps` calls hierarchy organization
- [ ] New test: hierarchy organization
- [ ] New test: prerequisites identified
- [ ] `node --check services/pipelines/AnalysisPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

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
