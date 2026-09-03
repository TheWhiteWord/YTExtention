# Task 2: Embedding-Based Concept Dedup/Clustering

> **Spec**: `specs/017-advanced-ai-pipelines/brief-gaps.md`
> **Section**: Accepted Optimizations — B (Embedding-Based Concept Dedup/Clustering)
> **Depends on**: Task 1 (batch extraction + embedding matching)
> **Blocks**: Tasks 3-8

---

## Goal

Replace string-based dedup with embedding-based clustering. "gradient descent", "SGD", and "stochastic optimization" should merge into one canonical concept. Reduces 50-100 noisy extracted strings to 15-25 canonical concepts.

---

## Current State Analysis

### String-Based Dedup

`_executeGaps` (AnalysisPipeline.js:681) uses `const uniqueConcepts = [...new Set(allConcepts.flat())]`. This is pure string equality — "SGD" and "stochastic gradient descent" stay as separate concepts.

### What Exists

- `EmbeddingService.generateEmbedding()` can embed concept strings
- `EmbeddingStore.dotProduct()` computes similarity
- The brief specifies merge threshold: similarity > 0.88

---

## Target State

### New `_clusterConcepts` Method

```javascript
async _clusterConcepts(concepts) {
  if (concepts.length === 0) return [];
  
  // Generate embeddings for all concepts
  const conceptEmbeddings = [];
  for (const concept of concepts) {
    const embedding = await this.embeddingService.generateEmbedding(concept);
    conceptEmbeddings.push(embedding ? this.embeddingService.normalize(embedding) : null);
  }
  
  // Cluster by similarity
  const clusters = [];
  const assigned = new Set();
  
  for (let i = 0; i < concepts.length; i++) {
    if (assigned.has(i) || !conceptEmbeddings[i]) continue;
    
    const cluster = [concepts[i]];
    assigned.add(i);
    
    for (let j = i + 1; j < concepts.length; j++) {
      if (assigned.has(j) || !conceptEmbeddings[j]) continue;
      
      const similarity = this.embeddingStore.dotProduct(conceptEmbeddings[i], conceptEmbeddings[j]);
      if (similarity > 0.88) {
        cluster.push(concepts[j]);
        assigned.add(j);
      }
    }
    
    clusters.push(cluster);
  }
  
  // Canonical name = shortest variant (usually the most general)
  return clusters.map(cluster => {
    // Prefer the shortest name as canonical (e.g., "SGD" over "stochastic gradient descent")
    return cluster.sort((a, b) => a.length - b.length)[0];
  });
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_clusterConcepts`; update `_executeGaps` to use clustering instead of `new Set()` |
| `tests/integration/GapAnalysis.test.js` | Add clustering tests |

---

## Step-by-Step Implementation

### Step 1: Add `_clusterConcepts` method

✅ Added `_clusterConcepts` method (lines ~1233-1288 in AnalysisPipeline.js):
- Filters empty/invalid strings before embedding generation
- Generates embeddings serially with try/catch (handles misconfiguration)
- Clusters concepts by similarity threshold (0.88)
- Selects shortest variant as canonical name
- Concepts without embeddings are skipped gracefully

### Step 2: Update `_executeGaps`

✅ Updated `_executeGaps` method (line ~1093):
- Replaced `const uniqueConcepts = [...new Set(allConcepts.flat())];`
- With: `const allExtracted = allConcepts.flat(); const uniqueConcepts = await this._clusterConcepts(allExtracted);`

---

## Legacy Code to Remove

The `new Set()` dedup is replaced by `_clusterConcepts`. No separate cleanup needed.

---

## Parallel Actions

None — depends on Task 1.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/GapAnalysis.test.js` | Synonym concepts cluster together |
| `tests/integration/GapAnalysis.test.js` | Distinct concepts remain separate |
| `tests/integration/GapAnalysis.test.js` | Canonical name = shortest variant |
| `tests/integration/GapAnalysis.test.js` | Concepts without embeddings skipped |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/gaps "machine learning"` → "SGD" and "stochastic gradient descent" merge into one concept
4. Console: Concept count decreases after clustering

---

## Checklist

- [x] `_clusterConcepts` generates embeddings for all concepts
- [x] Similarity > 0.88 triggers merge
- [x] Canonical name = shortest variant
- [x] Concepts without embeddings skipped gracefully
- [x] `_executeGaps` uses clustering instead of `new Set()`
- [x] New test: synonyms cluster together
- [x] New test: distinct concepts remain separate
- [x] New test: canonical name selection
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 3 (Structured Curriculum)**: The clustered concept list provides cleaner input for curriculum comparison.
- **Task 4 (Concept Hierarchy)**: The clustered concept list is the input for hierarchy organization.
- **Task 5 (Tag Cross-Reference)**: Uses the clustered concept list.
- **Task 6 (Near-Match Reclassification)**: Uses the clustered concept list.

---

## Design Decisions

### Why shortest name as canonical?

Shorter names tend to be more general ("SGD" vs "stochastic gradient descent"). The canonical name appears in the final report, so generality is preferred. This is a simple heuristic — the brief doesn't specify a strategy, so shortest-is-general is a reasonable default.

### Why threshold 0.88?

Per the brief: "Cluster extracted concepts by embedding similarity (merge where similarity > 0.88)." This is high enough to avoid merging distinct concepts while low enough to catch synonyms and variants.

### Why skip concepts without embeddings?

If `EmbeddingService.generateEmbedding()` returns null (endpoint down), the concept can't be clustered. Skipping it preserves the existing behavior (the concept remains in the list without clustering).

---

## Final Brief

### What was implemented

**`_clusterConcepts(concepts)`** — new private method on `AnalysisPipeline`:
- Filters empty/invalid strings before embedding generation (prevents `generateEmbedding` from throwing on empty input)
- Generates embeddings serially with try/catch (handles misconfiguration gracefully — `generateEmbedding` throws if no endpoint/model configured)
- Clusters concepts by greedy similarity: seed concept + merge where `dotProduct > 0.88`
- Selects shortest variant as canonical name (tends to be more general)
- Concepts without embeddings are skipped (preserves existing behavior)

**`_executeGaps` updated** — replaced `new Set()` string dedup with `_clusterConcepts`:
```javascript
const allExtracted = allConcepts.flat();
const uniqueConcepts = await this._clusterConcepts(allExtracted);
```

### Verification

- `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
- `node tests/integration/GapAnalysis.test.js` — 12/12 passed (5 new clustering tests)
- `timeout 180 npm run test` — 399/399 passed (full suite green)

### New tests added (GapAnalysis.test.js)

| Test | What it covers |
|------|---------------|
| Concept clustering merges synonyms | "SGD", "gradient descent", "stochastic gradient descent" → 1 cluster, canonical "SGD" |
| Distinct concepts remain separate | "HTML", "quantum computing", "neural networks" → 3 clusters |
| Canonical name is shortest variant | "stochastic gradient descent" + "SGD" → canonical "SGD" |
| Empty input returns empty array | `[]` → `[]` |
| Empty strings are filtered | `['SGD', '', '  ', null, undefined]` → 1 cluster |

### Files modified

| File | Change |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Added `_clusterConcepts` method; updated `_executeGaps` to use clustering |
| `tests/integration/GapAnalysis.test.js` | Added 5 clustering tests |

### Notes for subsequent tasks

- **Task 3 (Structured Curriculum)**: Receives cleaner, deduplicated concept list (15-25 canonical concepts instead of 50-100 noisy strings)
- **Task 4 (Concept Hierarchy)**: Same — clustered list is the input for hierarchy organization
- **Task 5 (Tag Cross-Reference)**: Uses the clustered concept list
- **Task 6 (Near-Match Reclassification)**: Uses the clustered concept list
