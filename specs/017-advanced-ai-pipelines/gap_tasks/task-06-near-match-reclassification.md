# Task 6: Near-Match Reclassification for "Missing" Concepts

> **Spec**: `specs/017-advanced-ai-pipelines/brief-gaps.md`
> **Section**: Accepted Optimizations — F (Near-Match Reclassification)
> **Depends on**: Task 5 (tag taxonomy cross-ref)
> **Blocks**: Tasks 7-8

---

## Goal

For each concept classified as "missing", check ALL library videos (not just domain videos) by section embedding similarity. Reclassify as "covered_elsewhere" if near-matches found. Reduces false gaps and surfaces coverage under different names.

---

## Current State Analysis

### Domain Search May Miss Tangential Coverage

`_findDomainVideos` (AnalysisPipeline.js:722-731) only searches videos above 0.6 threshold for the domain. But a video might cover "backpropagation" tangentially without being primarily about "neural networks". The concept shows up as "missing" even though it's covered somewhere in the library.

### The Brief's Approach

For each "missing" concept, check all library videos by section embedding similarity. Reclassify as "covered_elsewhere" if near-matches found (threshold 0.70).

---

## Target State

### New `_reclassifyMissingConcepts` Method

```javascript
async _reclassifyMissingConcepts(missingConcepts, domainVideos) {
  if (missingConcepts.length === 0) return [];
  
  // Get all library videos (not just domain)
  const allVideos = await this.videoEntryRepo.getAll();
  const reclassified = [];
  
  for (const concept of missingConcepts) {
    const conceptName = typeof concept === 'string' ? concept : concept.concept || concept.name;
    const conceptEmbedding = await this.embeddingService.generateEmbedding(conceptName);
    
    if (!conceptEmbedding) {
      reclassified.push(concept);
      continue;
    }
    
    const normalizedConcept = this.embeddingService.normalize(conceptEmbedding);
    
    // Search all library sections
    const nearMatches = [];
    for (const video of allVideos) {
      for (const section of (video.sections || [])) {
        if (section.embedding) {
          const sectionEmbedding = Array.isArray(section.embedding)
            ? new Float32Array(section.embedding)
            : section.embedding;
          const score = this.embeddingStore.dotProduct(normalizedConcept, sectionEmbedding);
          if (score > 0.70) {
            nearMatches.push({
              videoId: video.videoEntryId,
              videoTitle: video.title,
              sectionTitle: section.title,
              score,
              repStart: section.repStart
            });
          }
        }
      }
    }
    
    nearMatches.sort((a, b) => b.score - a.score);
    const topMatches = nearMatches.slice(0, 3);
    
    if (topMatches.length > 0) {
      // Reclassify as covered_elsewhere
      reclassified.push({
        ...(typeof concept === 'string' ? { concept: concept, name: concept } : concept),
        coverage: 'covered_elsewhere',
        originalCoverage: typeof concept === 'string' ? 'absent' : concept.coverage,
        nearMatches: topMatches
      });
    } else {
      reclassified.push(concept);
    }
  }
  
  return reclassified;
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_reclassifyMissingConcepts`; update `_executeGaps` to reclassify missing concepts |
| `tests/integration/GapAnalysis.test.js` | Add reclassification tests |

---

## Step-by-Step Implementation

### Step 1: Add `_reclassifyMissingConcepts`

```javascript
async _reclassifyMissingConcepts(missingConcepts, domainVideos) {
  if (missingConcepts.length === 0) return [];
  
  const allVideos = await this.videoEntryRepo.getAll();
  const reclassified = [];
  
  for (const concept of missingConcepts) {
    const conceptName = typeof concept === 'string' ? concept : concept.concept || concept.name;
    const conceptEmbedding = await this.embeddingService.generateEmbedding(conceptName);
    
    if (!conceptEmbedding) {
      reclassified.push(concept);
      continue;
    }
    
    const normalizedConcept = this.embeddingService.normalize(conceptEmbedding);
    
    const nearMatches = [];
    for (const video of allVideos) {
      for (const section of (video.sections || [])) {
        if (section.embedding) {
          const sectionEmbedding = Array.isArray(section.embedding)
            ? new Float32Array(section.embedding)
            : section.embedding;
          const score = this.embeddingStore.dotProduct(normalizedConcept, sectionEmbedding);
          if (score > 0.70) {
            nearMatches.push({
              videoId: video.videoEntryId,
              videoTitle: video.title,
              sectionTitle: section.title,
              score,
              repStart: section.repStart
            });
          }
        }
      }
    }
    
    nearMatches.sort((a, b) => b.score - a.score);
    const topMatches = nearMatches.slice(0, 3);
    
    if (topMatches.length > 0) {
      reclassified.push({
        ...(typeof concept === 'string' ? { concept: concept, name: concept } : concept),
        coverage: 'covered_elsewhere',
        originalCoverage: typeof concept === 'string' ? 'absent' : concept.coverage,
        nearMatches: topMatches
      });
    } else {
      reclassified.push(concept);
    }
  }
  
  return reclassified;
}
```

### Step 2: Update `_executeGaps`

```javascript
// After coverage analysis:
const missingConcepts = coverage.missing?.concepts || [];
const reclassifiedMissing = await this._reclassifyMissingConcepts(missingConcepts, domainVideos);
```

---

## Legacy Code to Remove

None — additive.

---

## Parallel Actions

None — depends on Task 5.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/GapAnalysis.test.js` | Missing concepts reclassified when found elsewhere |
| `tests/integration/GapAnalysis.test.js` | Concepts stay missing when no near-matches |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/gaps "machine learning"` → missing concepts checked against all library

---

## Checklist

- [ ] `_reclassifyMissingConcepts` checks all library videos
- [ ] Near-match threshold 0.70
- [ ] Reclassified as "covered_elsewhere" with evidence
- [ ] `_executeGaps` calls reclassification
- [ ] New test: reclassification
- [ ] `node --check services/pipelines/AnalysisPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 7 (YouTube Search Links)**: Genuinely missing concepts (after reclassification) get YouTube search links.
- **Task 8 (Incremental Cache)**: Cache the reclassified results.

---

## Design Decisions

### Why check ALL library videos, not just domain?

The domain search at 0.6 threshold may miss videos covering a concept tangentially. A video about "Python optimization techniques" might cover "gradient descent" without being primarily about "machine learning". Checking all library videos catches this tangential coverage.

### Why threshold 0.70 for near-match?

Per the brief: "Reclassify as 'covered_elsewhere' if near-matches found (threshold 0.70)." This is slightly higher than the section matching threshold (0.65) to ensure only genuine near-matches trigger reclassification.
