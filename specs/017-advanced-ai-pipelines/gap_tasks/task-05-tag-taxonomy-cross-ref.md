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
  const tagRepo = new TagRepository();
  const allTags = await tagRepo.getAll();
  const tagNames = allTags.map(t => t.normalizedName || Tag.normalizeName(t.name || t.displayName || ''));
  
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
  const tagRepo = new TagRepository();
  const allTags = await tagRepo.getAll();
  const tagNames = allTags.map(t => t.normalizedName || Tag.normalizeName(t.name || t.displayName || ''));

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

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/gaps "machine learning"` → concepts matching tags are flagged

---

## Checklist

- [ ] `_crossReferenceTags` cross-references concepts against tag taxonomy
- [ ] Matching tags increase coverage confidence
- [ ] `_executeGaps` calls tag cross-reference
- [ ] New test: tag confirmation
- [ ] `node --check services/pipelines/AnalysisPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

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
