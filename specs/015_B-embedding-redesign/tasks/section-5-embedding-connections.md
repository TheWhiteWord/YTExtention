# Task File: Section 5 — Embedding-Augmented Connections (D6)

**Spec:** `specs/015_B-embedding-redesign/spec.md` Section 5
**Status:** Ready for implementation
**Goal:** Add L1-to-L1 embedding similarity as a new connection discovery strategy. Uses existing L1 embeddings (from Section 2) for near-zero extra cost.

---

## Deep Analysis

### Current state

#### `discoverConnections()` (lines 23-99)
- Runs 5 strategies sequentially (thematic, sequential, author, user-patterns, complementary)
- Each strategy iterates through all candidates
- **No embedding-based strategy exists**
- Results are transient (not persisted to `knowledgeConnections` store)

#### `findThematicConnections()` (lines 104-139)
- Uses `SimilarityMatcher.calculateThematicSimilarity()` (Jaccard on titles + entity overlap)
- Threshold: 0.7
- Returns `thematic-similarity` connection type

#### `_groupByType()` in `ConnectionsPipeline.js` (lines 139-172)
- Maps connection types to display categories
- `thematic-similarity` → `similar` category
- **No `thematic-embedding` mapping exists**

#### `knowledgeConnections` store
- Exists in IndexedDB (created by `VideoEntryRepository._setupStores()`)
- Populated by... (need to check if `discoverConnections()` persists or if it's transient)

### Key insight: L1 embeddings already exist
After Section 2, every video has `videoEntry.embedding` (L1). Pairwise L1-to-L1 similarity is just dot product — O(n) per video, no new embedding generation needed.

### Design decision: On-demand vs incremental

**Specialist suggests:** Compute incrementally at save time, store in `knowledgeConnections`.

**Current architecture:** `discoverConnections()` is on-demand (user clicks "Discover Connections").

**Decision:** Implement **on-demand** first:
- Add `findEmbeddingSimilarityConnections()` as a new strategy in `discoverConnections()`
- Call in parallel with other strategies
- Return transient results (like other strategies)
- **Future optimization:** If discovery is slow, add incremental computation at save time

This matches the existing architecture and gets the feature working immediately. The specialist's incremental approach can be added later if performance requires it.

---

## Implementation Steps

### Step 1: Add `findEmbeddingSimilarityConnections()` to `ConnectionDiscovery.js`
**File:** `services/ConnectionDiscovery.js`

**Add after `findThematicConnections()` (after line 139):**

```javascript
/**
 * Find connections via L1 embedding similarity (dot product).
 * Uses existing video-level embeddings — no new embedding generation needed.
 * This is a cheap pre-filter before expensive LLM-based analysis.
 * 
 * @param {Object} sourceVideo - Source video with `embedding` field
 * @param {Array<Object>} candidates - Candidate videos with `embedding` field
 * @param {number} [threshold=0.7] - Minimum similarity score
 * @returns {Promise<Array<Connection>>}
 */
async findEmbeddingSimilarityConnections(sourceVideo, candidates, threshold = 0.7) {
  const connections = [];

  // Source must have L1 embedding
  if (!sourceVideo.embedding || !(sourceVideo.embedding instanceof Float32Array)) {
    return connections;
  }

  for (const candidate of candidates) {
    try {
      // Candidate must have L1 embedding
      if (!candidate.embedding || !(candidate.embedding instanceof Float32Array)) {
        continue;
      }

      // Compute dot product (both vectors are normalized)
      let dotProduct = 0;
      const minLen = Math.min(sourceVideo.embedding.length, candidate.embedding.length);
      for (let i = 0; i < minLen; i++) {
        dotProduct += sourceVideo.embedding[i] * candidate.embedding[i];
      }

      if (dotProduct >= threshold) {
        connections.push({
          targetVideoId: candidate.videoEntryId,
          connectionType: 'thematic-embedding',
          strength: Math.round(dotProduct * 10),
          confidence: Math.min(0.95, dotProduct),  // Cap at 0.95
          rationale: `Embedding similarity: ${Math.round(dotProduct * 100)}%`,
          evidence: [`L1 embedding dot product: ${dotProduct.toFixed(3)}`],
          recommendedAction: 'view-next',
          metadata: {
            discoveryStrategy: 'embedding-similarity',
            discoveredAt: new Date().toISOString(),
            algorithmVersion: this.algorithmVersion,
            similarityScore: dotProduct,
            threshold
          }
        });
      }
    } catch (error) {
      console.error(`Error analyzing embedding connection with ${candidate.videoEntryId}:`, error);
    }
  }

  return connections;
}
```

### Step 2: Call embedding strategy in `discoverConnections()`
**File:** `services/ConnectionDiscovery.js` (lines 43-72)

**Add Strategy 6 (after Strategy 5, before filter/rank):**

```javascript
// Strategy 6: Embedding Similarity (L1-to-L1, cheap pre-filter)
const embeddingConnections = await this.findEmbeddingSimilarityConnections(sourceVideo, candidates);
allConnections.push(...embeddingConnections);
if (embeddingConnections.length > 0) strategiesUsed.push('embedding-similarity');
```

**Note:** This runs in parallel with other strategies (no `await` blocking). The `await` is inside the method call, but since `discoverConnections()` already awaits each strategy sequentially, this is fine. For true parallelism, we could use `Promise.all()` but that's an optimization for later.

### Step 3: Add `thematic-embedding` to `_groupByType()` in `ConnectionsPipeline.js`
**File:** `services/pipelines/ConnectionsPipeline.js` (lines 139-172)

**Add case:**

```javascript
case 'thematic-embedding':
  map.similar.push(conn);
  break;
```

This groups embedding-based connections with thematic similarity in the "Similar Themes" section.

### Step 4: Update `_formatMarkdown()` to show embedding connections (optional)
**File:** `services/pipelines/ConnectionsPipeline.js` (lines 175-198)

The existing `formatSection('Similar Themes', map.similar, ...)` already handles this. No changes needed — embedding connections will appear alongside Jaccard-based thematic connections.

### Step 5: Add threshold configuration (optional)
**File:** `services/ConnectionDiscovery.js` (constructor, line 12-18)

**Add configurable threshold:**

```javascript
constructor(options = {}) {
  this.algorithmVersion = '1.0.0';
  this.defaultMaxSuggestions = 10;
  this.defaultMinConfidence = 0.6;
  this.embeddingSimilarityThreshold = options.embeddingSimilarityThreshold || 0.7;  // NEW
  this.similarityMatcher = new SimilarityMatcher();
}
```

**Use in `findEmbeddingSimilarityConnections()`:**

```javascript
async findEmbeddingSimilarityConnections(sourceVideo, candidates, threshold = this.embeddingSimilarityThreshold) {
  // ...
}
```

---

## Verification Checklist

After all changes:

- [x] `findEmbeddingSimilarityConnections()` computes dot product between L1 embeddings
- [x] Returns connections with type `thematic-embedding`
- [x] Threshold defaults to 0.7 (configurable)
- [x] `discoverConnections()` calls embedding strategy
- [x] `_groupByType()` maps `thematic-embedding` → `similar`
- [x] Embedding connections appear in "Similar Themes" section
- [x] Videos without L1 embeddings are skipped gracefully
- [x] All tests pass: `timeout 180 npm run test` — 397/397 green

---

## Dependencies to Verify

1. **Section 2 (L1 embedding):** `videoEntry.embedding` must exist. After Section 2, this is guaranteed for new videos. Older videos may need `reindexEmbeddings()` to populate L1.

2. **`SimilarityMatcher`:** Not used by the new method (we compute dot product directly). No conflict.

3. **`knowledgeConnections` store:** Not used for persistence (results are transient). No schema changes needed.

4. **`discoverConnections()` callers:** `ConnectionsPipeline.execute()` and any UI callers. No API changes — same return shape.

---

## Test Impact

| Test File | Action | Reason |
|-----------|--------|--------|
| `tests/integration/ConnectionsPipeline.test.js` | **Update** — verify `thematic-embedding` connections appear | New strategy |
| `tests/integration/ComparisonPipeline.test.js` | **Keep** — no changes needed | Uses L2, not L1 |
| `tests/unit/services/embedding-service.test.js` | **Keep** — no changes needed | Tests service method |

---

## Gates

1. **Code complete:** Embedding strategy added and called
2. **Tests updated:** ConnectionsPipeline test verifies new connection type
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **No regressions:** Existing Jaccard/LLM connections still work

---

## Notes for Subsequent Sections

- **Section 4 (Content-hash):** Ensures L1 embeddings stay fresh. Important for this section — stale embeddings would produce stale connections.
- **Section 7 (Tag/Category dedup):** Separate concern; no conflict.

---

## Future Optimization (Not Now)

The specialist suggests **incremental computation at save time**:

> "I'd compute this incrementally — when a video is added, compare it against existing videos once and store the results as a `thematic-embedding` connection type alongside your existing Jaccard/LLM types — rather than recomputing the full O(n²) pass every time Connections Discovery runs."

**Implementation would require:**
1. New save-time hook in `saveVideo()` step 7 (after embeddings)
2. Compute L1 similarity against all existing videos
3. Persist to `knowledgeConnections` store
4. `discoverConnections()` reads from store instead of computing

**Why not now:**
- Current on-demand approach is O(n) per discovery (fast enough for typical libraries)
- Incremental approach requires persistence schema + save-time cost
- Can be added later if discovery becomes slow with large libraries

---

## Spot-Check Action (from specialist)

> "Pull the pairs your L1-similarity pre-filter surfaces at 0.7 against maybe 20-30 examples and eyeball false-positive rate before wiring it in as the production cutoff."

**After implementation:**
1. Run discovery on a few videos
2. Check `thematic-embedding` results at threshold 0.7
3. If too many false positives, increase threshold (e.g., 0.75, 0.8)
4. If too many false negatives, decrease threshold (e.g., 0.65)
5. Tune `embeddingSimilarityThreshold` accordingly

---

## Final Brief

**Section 5: Embedding-Augmented Connections** — complete.

**What was changed:**
- `ConnectionDiscovery.js`: Added `findEmbeddingSimilarityConnections()` method that computes L1 dot product between normalized embeddings, returns `thematic-embedding` connections above threshold (default 0.7). Added `embeddingSimilarityThreshold` to constructor.
- `ConnectionDiscovery.js` `discoverConnections()`: Calls embedding strategy as Strategy 6 (after complementary, before filter/rank).
- `ConnectionsPipeline.js` `execute()`: Added `findEmbeddingSimilarityConnections()` to the `Promise.all()` parallel strategy run.
- `ConnectionsPipeline.js` `_groupByType()`: Added `thematic-embedding` case mapping to `similar` category (alongside `thematic-similarity` and `user-pattern`).
- `ConnectionsPipeline.test.js`: Added mock for `findEmbeddingSimilarityConnections`, added embeddings to mock video data, added Test 2 verifying `thematic-embedding` connections appear in results.

**Verification:** Full test suite `timeout 180 npm run test` — 397/397 passing, all suites 100%. No regressions. Embedding connections appear in "Similar Themes" section alongside Jaccard-based thematic connections.

**Ready for Sections 6–7** (studies placeholder, tag/category dedup).
