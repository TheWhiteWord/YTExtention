# Task File: Phase 2 — Cascade Discovery Architecture

**Spec:** `specs/016-connections-pipeline/spec.md`
**Status:** Ready for implementation
**Goal:** Restructure `discoverConnections()` so L1 embedding is a cheap pre-filter, and expensive LLM strategies only run on candidates above threshold.

---

## Deep Analysis

### Current Architecture (Problem)

`discoverConnections()` (lines 44-78) runs ALL 6 strategies on ALL candidates:

```
All 6 strategies × N candidates = O(n) cheap + O(n) expensive LLM
```

For each video with N candidates:
- `findSequentialConnections()` — LLM call per candidate → **O(n) expensive**
- `findComplementaryConnections()` — LLM call per candidate → **O(n) expensive**

With 100 videos, that's 99 LLM calls for sequential alone. Unacceptable.

### Target Architecture (Cascade)

```
Stage 1: L1 embedding similarity (cheap, O(n))
  └─ findEmbeddingSimilarityConnections(ALL candidates)
  └─ Returns candidates above threshold (~10-20)

Stage 2: Expensive LLM strategies on CANDIDATES ONLY
  ├─ findSequentialConnections(embeddingCandidates)
  └─ findComplementaryConnections(embeddingCandidates)
  └─ LLM calls: ~10-20 instead of ~99

Stage 3: Cheap strategies on ALL candidates
  ├─ findThematicConnections(ALL)  ← category bonus added here
  ├─ findAuthorConnections(ALL)
  └─ findUserPatternConnections(ALL)

Stage 4: Combine → Filter → Rank
```

**Net effect:** LLM strategies run on ~10-20 candidates instead of N. Same results for the expensive strategies (they only care about embedding-similar pairs).

### Critical Detail: Strategy Independence

`TimelinePipeline.js` line 130 calls `findSequentialConnections(source, candidates)` directly — NOT through `discoverConnections()`. This is fine: the cascade only applies to `discoverConnections()`. Individual strategies remain callable with explicit candidate lists.

### Bug Found: `rankConnections()` Type Scores Incomplete

`ConnectionDiscovery.js` lines 410-417:
```javascript
const typeScores = {
  'thematic-similarity': 10,
  'follows-from': 9,
  'leads-to': 8,
  'same-author': 7,
  'complementary': 6,
  'user-pattern': 5
};
```

**Missing:** `thematic-embedding` (from Strategy 6). This type is never prioritized in ranking. Add:
```javascript
'thematic-embedding': 9,  // High priority — backed by embedding similarity
```

### Threshold Config

Currently `embeddingSimilarityThreshold = 0.7` in constructor (line 17). Keep as constructor option for tunability:

```javascript
constructor(options = {}) {
  this.embeddingSimilarityThreshold = options.embeddingSimilarityThreshold || 0.7;
  // ...
}
```

---

## Implementation Steps

### Step 1: Restructure `discoverConnections()` — Cascade Pattern
**File:** `services/ConnectionDiscovery.js` (lines 44-78)

**Replace the strategy execution block with:**

```javascript
// Stage 1: L1 embedding similarity (cheap pre-filter)
const embeddingConnections = await this.findEmbeddingSimilarityConnections(sourceVideo, candidates);
allConnections.push(...embeddingConnections);
if (embeddingConnections.length > 0) strategiesUsed.push('embedding-similarity');

// Get candidate IDs that passed embedding threshold for expensive LLM strategies
const embeddingCandidateIds = new Set(
  embeddingConnections.map(c => c.targetVideoId)
);
const embeddingCandidates = candidates.filter(c => embeddingCandidateIds.has(c.videoEntryId));

// Stage 2: Expensive LLM strategies on embedding-filtered candidates only
const sequentialConnections = await this.findSequentialConnections(sourceVideo, embeddingCandidates);
allConnections.push(...sequentialConnections);
if (sequentialConnections.length > 0) strategiesUsed.push('sequential');

const complementaryConnections = await this.findComplementaryConnections(sourceVideo, embeddingCandidates);
allConnections.push(...complementaryConnections);
if (complementaryConnections.length > 0) strategiesUsed.push('complementary');

// Stage 3: Cheap strategies on ALL candidates
const thematicConnections = await this.findThematicConnections(sourceVideo, candidates);
allConnections.push(...thematicConnections);
if (thematicConnections.length > 0) strategiesUsed.push('thematic');

const authorConnections = await this.findAuthorConnections(sourceVideo, candidates);
allConnections.push(...authorConnections);
if (authorConnections.length > 0) strategiesUsed.push('author');

if (request.includeUserPatterns !== false) {
  const patternConnections = await this.findUserPatternConnections(sourceVideo, candidates);
  allConnections.push(...patternConnections);
  if (patternConnections.length > 0) strategiesUsed.push('user-patterns');
}
```

**Why this order:** L1 first to identify candidates, LLM second on filtered set, cheap third on full set. Results combine identically to before for cheap strategies; expensive strategies now only run on embedding-relevant pairs.

---

### Step 2: Fix `rankConnections()` Type Scores
**File:** `services/ConnectionDiscovery.js` (lines 410-417)

**Add `thematic-embedding` to the type scores map:**

```javascript
const typeScores = {
  'thematic-embedding': 9,   // NEW — backed by embedding similarity
  'thematic-similarity': 10,
  'follows-from': 9,
  'leads-to': 8,
  'same-author': 7,
  'complementary': 6,
  'user-pattern': 5
};
```

**Note:** `thematic-embedding` at 9 ties with `follows-from` — both are high-confidence signals.

---

### Step 3: Add Constructor Option for Threshold
**File:** `services/ConnectionDiscovery.js` (lines 12-18)

**Replace constructor:**

```javascript
constructor(options = {}) {
  this.algorithmVersion = '1.0.0';
  this.defaultMaxSuggestions = 10;
  this.defaultMinConfidence = 0.6;
  this.embeddingSimilarityThreshold = options.embeddingSimilarityThreshold || 0.7;
  this.similarityMatcher = new SimilarityMatcher();
}
```

**Update `background.js` instantiation (line 395) if needed:**
```javascript
this.connectionDiscovery = new ConnectionDiscovery();
// No change needed — default 0.7 applies
```

**Future tuning:** After spot-checking false-positive rate, create with:
```javascript
new ConnectionDiscovery({ embeddingSimilarityThreshold: 0.75 })
```

---

### Step 4: Add Category Bonus to `findThematicConnections()`
**File:** `services/ConnectionDiscovery.js` (lines 110-145)

**Add category bonus inside the thematic similarity loop:**

```javascript
async findThematicConnections(sourceVideo, candidates) {
  const connections = [];

  for (const candidate of candidates) {
    try {
      const similarity = await this.similarityMatcher.calculateThematicSimilarity(
        sourceVideo, 
        candidate
      );

      // Category bonus: small additive boost for same-category pairs
      const sameCategory = sourceVideo.categoryId && 
                           sourceVideo.categoryId === candidate.categoryId;
      const categoryBonus = sameCategory ? 0.1 : 0;

      const finalScore = Math.min(1.0, similarity.score + categoryBonus);

      if (finalScore > 0.7) {
        connections.push({
          targetVideoId: candidate.videoEntryId,
          connectionType: 'thematic-similarity',
          strength: Math.round(finalScore * 10),
          confidence: similarity.confidence,
          rationale: sameCategory 
            ? `Same category: ${sourceVideo.categoryId}. Similar themes: ${similarity.commonThemes.join(', ')}`
            : `Similar themes: ${similarity.commonThemes.join(', ')}`,
          evidence: similarity.evidence,
          recommendedAction: 'view-next',
          metadata: {
            discoveryStrategy: 'thematic-similarity',
            discoveredAt: new Date().toISOString(),
            algorithmVersion: this.algorithmVersion,
            similarityScore: finalScore,
            commonThemes: similarity.commonThemes,
            sameCategory  // NEW: flag for UI/debugging
          }
        });
      }
    } catch (error) {
      console.error(`Error analyzing thematic connection with ${candidate.videoEntryId}:`, error);
    }
  }

  return connections;
}
```

**Why this works:**
- Same loop, minimal change — just a small additive bonus
- Same-category pairs get a slight edge in the "Similar Themes" tier
- The cascade still surfaces nuanced links (sequential, complementary) above them
- Rationale includes category info when applicable (useful for UI)

**Note:** `categoryId` is the field on `videoEntry` that holds the category reference. Verify the exact field name in your schema (may be `suggestedCategoryId` or similar).

---

### Step 5: Update `ConnectionsPipeline.js` if Necessary
**File:** `services/pipelines/ConnectionsPipeline.js` (lines 45-52)

**No change required.** `ConnectionsPipeline` calls individual strategy methods directly via `Promise.all`. It does NOT use `discoverConnections()`. The cascade is internal to `discoverConnections()`.

**However:** If `ConnectionsPipeline` is ever refactored to call `discoverConnections()`, it benefits from the cascade automatically.

---

### Step 6: Verify `TimelinePipeline.js` Still Works
**File:** `services/pipelines/TimelinePipeline.js` (line 130)

**No change required.** `TimelinePipeline` calls `findSequentialConnections(source, candidates)` directly with its own candidate list. The cascade doesn't affect direct strategy calls.

---

### Step 7: Add Spot-Check Utility (Optional)
**File:** `services/ConnectionDiscovery.js` (add new method)

**Add after `findEmbeddingSimilarityConnections()`:**

```javascript
/**
 * Spot-check utility: returns embedding candidates above threshold for manual review.
 * Use this to eyeball false-positive rate before committing to a threshold.
 * 
 * @param {Object} sourceVideo - Source video with embedding
 * @param {Array<Object>} candidates - All candidate videos
 * @param {number} [threshold] - Override default threshold
 * @returns {Promise<Array<{targetVideoId: string, score: number, title: string}>>}
 */
async spotCheckEmbeddingCandidates(sourceVideo, candidates, threshold = this.embeddingSimilarityThreshold) {
  if (!sourceVideo.embedding || !(sourceVideo.embedding instanceof Float32Array)) {
    return [];
  }

  const results = [];
  for (const candidate of candidates) {
    if (!candidate.embedding || !(candidate.embedding instanceof Float32Array)) {
      continue;
    }

    let dotProduct = 0;
    const minLen = Math.min(sourceVideo.embedding.length, candidate.embedding.length);
    for (let i = 0; i < minLen; i++) {
      dotProduct += sourceVideo.embedding[i] * candidate.embedding[i];
    }

    if (dotProduct >= threshold) {
      results.push({
        targetVideoId: candidate.videoEntryId,
        score: dotProduct,
        title: candidate.title
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
```

**Usage for tuning:**
```javascript
const discovery = new ConnectionDiscovery();
const spotCheck = await discovery.spotCheckEmbeddingCandidates(sourceVideo, candidates);
console.log('Candidates above 0.7:', spotCheck);
```

---

## Test Impact

### Tests That Must Be Updated

| Test File | Test | Change |
|-----------|------|--------|
| `tests/integration/ConnectionsPipeline.test.js` | All tests | No change — tests mock `discoverConnections` indirectly |
| `tests/integration/TimelinePipeline.test.js` | Sequential | No change — calls `findSequentialConnections` directly |
| `tests/unit/services/ai-services.test.js` | `discoverConnections` | Verify cascade order if test inspects call order |

### Tests That Must Be Added

| Test File | Test | Verifies |
|-----------|------|----------|
| `tests/integration/ConnectionsPipeline.test.js` | "Cascade: LLM on candidates only" | `findSequentialConnections` called with filtered list |
| `tests/integration/ConnectionsPipeline.test.js` | "Threshold configurable" | Constructor option respected |
| `tests/integration/ConnectionsPipeline.test.js` | "Spot-check utility" | Returns scored candidates |
| `tests/integration/ConnectionsPipeline.test.js` | "Category bonus" | Same-category pairs get score boost |

---

## Verification Checklist

After all changes:

- [ ] `discoverConnections()` runs cascade: L1 → LLM on candidates → cheap on all
- [ ] `findSequentialConnections()` receives filtered candidates
- [ ] `findComplementaryConnections()` receives filtered candidates
- [ ] `findThematicConnections()` still receives ALL candidates
- [ ] `findThematicConnections()` includes category bonus
- [ ] `findAuthorConnections()` still receives ALL candidates
- [ ] `findUserPatternConnections()` still receives ALL candidates
- [ ] `rankConnections()` includes `thematic-embedding` in type scores
- [ ] Constructor accepts `embeddingSimilarityThreshold` option
- [ ] `TimelinePipeline` still works (direct strategy calls unaffected)
- [ ] `ConnectionsPipeline` still works (direct strategy calls unaffected)
- [ ] Spot-check utility available for threshold tuning
- [ ] All tests pass: `timeout 180 npm run test`

---

## Dependencies to Verify

1. **Phase 1 complete:** `discoverConnections()` is called by `_runConnectionsDiscovery()` in background.js
2. **L1 embeddings exist:** `videoEntry.embedding` must be populated (spec 015 Section 2)
3. **`SimilarityMatcher`:** Not used by cascade (dot-product computed directly). No conflict.

---

## Gates

1. **Code complete:** Cascade implemented, type scores fixed, threshold configurable
2. **Tests updated:** New tests verify cascade behavior
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **Performance verified:** Discovery on 50-video library completes in <2s (vs >30s pre-cascade)
5. **Spot-check done:** 5-10 videos eyeballed at 0.7 threshold

---

## Notes for Subsequent Phases

- **Phase 3 (UI):** No impact — UI reads from store, discovery architecture is internal
- **Phase 4 (Staleness):** No impact — invalidation calls `discoverConnections()`, cascade applies
- **Phase 5 (Deprecate):** No impact — cascade is internal to `discoverConnections()`

---

## Performance Expectation

| Library Size | Pre-Cascade (LLM on all) | Post-Cascade (LLM on ~15) |
|--------------|--------------------------|---------------------------|
| 10 videos | ~90 LLM calls | ~15 LLM calls |
| 50 videos | ~490 LLM calls | ~15 LLM calls |
| 100 videos | ~990 LLM calls | ~15 LLM calls |

**Note:** LLM calls are per-strategy per-candidate. With 2 expensive strategies:
- Pre-cascade: 2 × (N-1) LLM calls
- Post-cascade: 2 × ~15 LLM calls (constant, independent of N)
