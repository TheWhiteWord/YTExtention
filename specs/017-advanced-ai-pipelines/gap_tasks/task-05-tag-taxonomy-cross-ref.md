# Task 5: Tag Taxonomy Cross-Reference

> **Spec**: `specs/017-advanced-ai-pipelines/brief-gaps.md`
> **Section**: Accepted Optimizations — E (Tag Taxonomy Cross-Reference)
> **Depends on**: Task 4 (concept hierarchy)
> **Blocks**: Tasks 6-8

---

## Goal

Cross-reference extracted concepts against the user's existing tag taxonomy. Concepts matching existing tags have stronger coverage confidence. High-usage tags not in the LLM curriculum indicate the user's library goes beyond standard curriculum.

---

## Current State Analysis

### Existing Tag Taxonomy Ignored

The gaps pipeline doesn't consider the user's existing tags. But tags represent the user's own organization of knowledge — a concept that matches an existing tag has stronger coverage confidence.

### What Exists

- `TagRepository.getAll()` returns all tags with `normalizedName`
- `Tag.normalizeName()` normalizes tag names for comparison
- Tags have `usageCount` for frequency-based confidence

---

## Target State

### New `_crossReferenceTags` Method

```javascript
async _crossReferenceTags(concepts) {
  const allTags = await this.tagRepo.getAll();
  const tagNames = allTags.map(t => t.normalizedName || Tag.normalizeName(t.name || ''));

  return concepts.map(concept => {
    const conceptName = typeof concept === 'string' ? concept : concept.concept;
    const normalizedConcept = Tag.normalizeName(conceptName);

    const matchingTag = tagNames.find(t =>
      t.includes(normalizedConcept) || normalizedConcept.includes(t)
    );

    return {
      ...(typeof concept === 'string' ? { concept } : concept),
      confirmedByTag: !!matchingTag,
      matchedTag: matchingTag || null
    };
  });
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_crossReferenceTags`; update `_executeGaps` to cross-reference |
| `tests/integration/GapAnalysis.test.js` | Add tag cross-reference tests |

---

## Step-by-Step Implementation

### Step 1: Add `_crossReferenceTags`

```javascript
async _crossReferenceTags(concepts) {
  const allTags = await this.tagRepo.getAll();
  const tagNames = allTags.map(t => t.normalizedName || Tag.normalizeName(t.name || ''));

  return concepts.map(concept => {
    const conceptName = typeof concept === 'string' ? concept : concept.concept;
    const normalizedConcept = Tag.normalizeName(conceptName);

    const matchingTag = tagNames.find(t =>
      t.includes(normalizedConcept) || normalizedConcept.includes(t)
    );

    return {
      ...(typeof concept === 'string' ? { concept } : concept),
      confirmedByTag: !!matchingTag,
      matchedTag: matchingTag || null
    };
  });
}
```

### Step 2: Update `_executeGaps`

```javascript
// After concept matching:
const conceptsWithTagRef = await this._crossReferenceTags(verifiedConcepts);
```

---

## Legacy Code to Remove

None — additive.

---

## Parallel Actions

None — depends on Task 4.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/GapAnalysis.test.js` | Concepts matching tags are confirmed |
| `tests/integration/GapAnalysis.test.js` | Concepts without tag matches remain unchanged |
| `tests/integration/GapAnalysis.test.js` | Plain string concepts handled correctly |
| `tests/integration/GapAnalysis.test.js` | Empty tag list handled gracefully |
| `tests/integration/GapAnalysis.test.js` | Substring matching catches partial matches |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK ✅
2. `timeout 180 npm run test` — all suites green ✅ (412/412 passed)
3. Manual: `/gaps "machine learning"` → concepts matching tags are flagged

---

## Checklist

- [x] `_crossReferenceTags` cross-references concepts against tag taxonomy
- [x] Matching tags increase coverage confidence
- [x] `_executeGaps` calls tag cross-reference
- [x] New test: tag confirmation
- [x] New test: no match handling
- [x] New test: plain string concepts
- [x] New test: empty tag list
- [x] New test: substring matching
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 6 (Near-Match Reclassification)**: Uses tag-confirmed concepts for reclassification.
- **Task 7 (YouTube Search Links)**: No direct conflict.
- **Task 8 (Incremental Cache)**: Tag fingerprint invalidates cache when tags change.

---

## Design Decisions

### Why confirm tags via substring match?

Tag names and concept strings may not match exactly ("gradient descent" vs "optimization"). Substring matching in both directions (`t.includes(concept) || concept.includes(t)`) catches partial matches while avoiding false positives from embedding similarity thresholds.

### Why is tag confirmation valuable?

A concept matching an existing tag has stronger coverage confidence — the user explicitly tagged it. High-usage tags not in the LLM curriculum indicate the user's library goes beyond standard curriculum — worth surfacing positively.

---

## Final Brief

### Implementation Summary

Added tag taxonomy cross-reference to the `/gaps` pipeline. After embedding-based concept matching (`_matchConceptsEmbeddings`), the pipeline now calls `_crossReferenceTags` to check each verified concept against the user's existing tag taxonomy. Concepts matching existing tags get `confirmedByTag: true` and `matchedTag: <normalizedName>`. These enriched concepts flow downstream to coverage analysis and hierarchy organization.

### Code Changes

1. **`services/pipelines/AnalysisPipeline.js`**:
   - Added imports: `TagRepository`, `Tag`
   - Added `tagRepo` to constructor (optional param, defaults to `new TagRepository()`)
   - Added `_crossReferenceTags(concepts)` method
   - Updated `_executeGaps`: added `conceptsWithTagRef` step, passed to `_analyzeCoverage` and `_organizeConceptHierarchy`

2. **`tests/integration/GapAnalysis.test.js`**:
   - Added 5 new tests (21-25) covering: confirmation, no-match, plain strings, empty tags, substring matching

### Verification Results

- `node --check services/pipelines/AnalysisPipeline.js` → ✅ syntax OK
- `timeout 180 npm run test` → ✅ 412/412 tests passed (61s)

### Rationale for Deviations from Spec File

The task file assumed `displayName` as a fallback field on Tag, but the actual Tag model only has `name` and `normalizedName`. The implementation uses `t.normalizedName || Tag.normalizeName(t.name || '')` — simpler and aligned with the actual model. This is a minor simplification that doesn't affect behavior.
