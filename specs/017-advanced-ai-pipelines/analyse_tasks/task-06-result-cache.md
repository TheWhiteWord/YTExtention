# Task 6: Result Cache with Video-Set Fingerprinting

> **Spec**: `specs/017-advanced-ai-pipelines/brief-analyze.md`
> **Section**: Accepted Optimizations — H (Result Cache with Video-Set Fingerprinting)
> **Depends on**: Tasks 1-5 (all pipeline optimizations complete)
> **Blocks**: None — final task

---

## Goal

Cache `/analyze` results in IndexedDB so repeated queries return instantly. Cache key includes a library fingerprint that invalidates when new videos are added. Full re-run always (no delta) — the brief explicitly rejects delta complexity.

---

## Current State Analysis

### No Existing Cache

The analysis pipeline has no caching layer. Every `/analyze` call regenerates everything from scratch, even if the library hasn't changed since the last run.

### Where to Store

The brief says: "Store result in `studies` store with a `cacheKey` field." The `studies` store is the natural home:
- It already persists markdown content with metadata
- It has `createdDate`/`lastModified` for TTL enforcement
- It survives video deletion (stores YouTube IDs, not UUIDs)
- Distinguish cache entries from user studies via `metadata.type = 'analysis-cache'`

### Fingerprint Design (from brief Resolved Follow-Up #2)

- Hash only videos that scored above the retrieval threshold for this topic (not all IDs)
- Include each video's `contentHash` (catches transcript re-extraction)
- Add a TTL (30 days) to avoid stale analyses when the library evolves significantly

### Cache Key Format

```
analyze::${normalizedTopic}::${depth}::${libraryFingerprint}
```

Where `libraryFingerprint` = sorted hash of `videoEntryId:contentHash` pairs for videos that scored above threshold.

---

## Target State

### New Flow in `_executeAnalyze`

```
1. Compute library fingerprint (videos above threshold for this topic)
2. Build cache key
3. Check studies store for existing cache entry
4. If found and not expired (TTL 30 days):
   - Return cached result immediately (0 LLM calls)
5. If not found or expired:
   - Run full analysis
   - Store result in studies store with cacheKey + metadata.type = 'analysis-cache'
6. Return result
```

### Cache Entry Shape

```javascript
{
  studyId: crypto.randomUUID(),
  title: `Analysis: ${topic}`,  // or "Quick Analysis:" / "Deep Analysis:"
  content: result.content,
  sourceVideoIds: result.sources,  // YouTube IDs
  category: null,
  tags: result.tags,
  createdDate: Date.now(),
  lastModified: Date.now(),
  version: 1,
  changeHistory: [],
  embedding: null,  // analysis results don't need embeddings
  embeddingModel: null,
  embeddingDim: null,
  metadata: {
    type: 'analysis-cache',  // distinguishes from user studies
    cacheKey: 'analyze::backpropagation::standard::abc123',
    depth: 'standard',
    topic: 'backpropagation',
    libraryFingerprint: 'abc123',
    llmCalls: result.metadata.llmCalls,
    cachedAt: Date.now()
  }
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add cache lookup/store in `_executeAnalyze`; add fingerprint computation; add cache key builder |
| `models/StudyRepository.js` | Add `findByCacheKey()` method; add `deleteCacheEntries()` for cleanup |
| `tests/integration/AnalysisPipeline.test.js` | Add cache hit/miss/TTL tests |

---

## Step-by-Step Implementation

### Step 1: Add cache key builder

Add a new private method to `AnalysisPipeline`:

```javascript
/**
 * Build a cache key for an analysis result.
 * @param {string} topic - Normalized topic string
 * @param {string} depth - 'quick' | 'standard' | 'deep'
 * @param {string} libraryFingerprint - Hash of contributing video IDs
 * @returns {string} Cache key
 * @private
 */
_buildCacheKey(topic, depth, libraryFingerprint) {
  const normalizedTopic = topic.toLowerCase().trim().replace(/\s+/g, '-');
  return `analyze::${normalizedTopic}::${depth}::${libraryFingerprint}`;
}
```

### Step 2: Add library fingerprint computation

```javascript
/**
 * Compute a fingerprint for the library state that contributed to this result.
 * Hash only videos that scored above the retrieval threshold.
 * @param {Array<{videoId: string, relevance: number}>} candidates - Broad retrieval results
 * @param {string} depth - Determines the threshold
 * @returns {Promise<string>} Fingerprint hash
 * @private
 */
async _computeLibraryFingerprint(candidates, depth) {
  const thresholds = { quick: 0.70, standard: 0.65, deep: 0.58 };
  const threshold = thresholds[depth] ?? 0.65;

  // Filter to videos above threshold
  const contributingVideos = candidates.filter(c => c.relevance >= threshold);

  // Build fingerprint from videoId + contentHash pairs
  const fingerprintParts = [];
  for (const video of contributingVideos) {
    const contentHash = video.video?.aiInsights?.summary
      ? EmbeddingService.hashText(video.video.aiInsights.summary)
      : 'no-summary';
    fingerprintParts.push(`${video.videoId}:${contentHash}`);
  }

  // Sort for deterministic ordering
  fingerprintParts.sort();

  // Hash the concatenated parts
  const concatenated = fingerprintParts.join('|');
  return EmbeddingService.hashText(concatenated);
}
```

### Step 3: Add cache lookup

```javascript
/**
 * Check for cached analysis result.
 * @param {string} cacheKey - Cache key
 * @returns {Promise<Object|null> Cached result or null}
 * @private
 */
async _getCachedResult(cacheKey) {
  try {
    const studyRepo = new StudyRepository();
    const cached = await studyRepo.findByCacheKey(cacheKey);

    if (!cached) return null;

    // Check TTL (30 days)
    const TTL_MS = 30 * 24 * 60 * 60 * 1000;
    const age = Date.now() - cached.createdDate;
    if (age > TTL_MS) {
      console.log(`[AnalysisPipeline] Cache expired for key: ${cacheKey}`);
      return null;
    }

    return cached;
  } catch (e) {
    console.warn('[AnalysisPipeline] Cache lookup failed:', e);
    return null;
  }
}
```

### Step 4: Add cache store

```javascript
/**
 * Store analysis result in cache.
 * @param {string} cacheKey - Cache key
 * @param {Object} result - Analysis result
 * @param {string} topic - Original topic
 * @param {string} depth - Analysis depth
 * @param {string} libraryFingerprint - Library fingerprint
 * @private
 */
async _cacheResult(cacheKey, result, topic, depth, libraryFingerprint) {
  try {
    const studyRepo = new StudyRepository();
    await studyRepo.create({
      title: result.title,
      content: result.content,
      sourceVideoIds: result.sources,
      category: null,
      tags: result.tags,
      metadata: {
        type: 'analysis-cache',
        cacheKey,
        depth,
        topic,
        libraryFingerprint,
        llmCalls: result.metadata.llmCalls,
        cachedAt: Date.now()
      }
    });
    console.log(`[AnalysisPipeline] Cached result for key: ${cacheKey}`);
  } catch (e) {
    console.warn('[AnalysisPipeline] Cache store failed:', e);
  }
}
```

### Step 5: Update `_executeAnalyze` to use cache

```javascript
async _executeAnalyze(params, depth, onProgress, pipelineId, startTime) {
  const { topic, videoIds, collectionId } = params;

  // ... existing broad retrieval ...

  // Compute fingerprint from candidates (before threshold filtering)
  const libraryFingerprint = await this._computeLibraryFingerprint(candidates, depth);
  const cacheKey = this._buildCacheKey(topic, depth, libraryFingerprint);

  // Check cache
  const cachedResult = await this._getCachedResult(cacheKey);
  if (cachedResult) {
    console.log(`[AnalysisPipeline] Cache hit for key: ${cacheKey}`);
    onProgress({
      pipelineId,
      mode: 'analyze',
      depth,
      currentStage: { id: 'cache', label: 'Cache Hit', status: 'completed', progress: 100, details: 'Returning cached result' },
      allStages: [],
      elapsedTime: Date.now() - startTime
    });
    return {
      title: cachedResult.title,
      content: cachedResult.content,
      tags: cachedResult.tags,
      sources: cachedResult.sourceVideoIds,
      metadata: {
        ...cachedResult.metadata,
        fromCache: true,
        cachedAt: cachedResult.metadata.cachedAt
      }
    };
  }

  // ... existing analysis flow (threshold filter, focused retrieval, synthesis, tagging) ...

  // Cache the result
  await this._cacheResult(cacheKey, result, topic, depth, libraryFingerprint);

  return result;
}
```

### Step 6: Add `StudyRepository.findByCacheKey()`

- File: `models/StudyRepository.js`
- Add after `getByTag()`:

```javascript
/**
 * Find a cached analysis result by cache key.
 * @param {string} cacheKey - Cache key
 * @returns {Promise<Object|null>} Cached study or null
 */
async findByCacheKey(cacheKey) {
  const allStudies = await this.getAll();
  return allStudies.find(s => s.metadata?.cacheKey === cacheKey) || null;
}
```

### Step 7: Add cache cleanup (optional but recommended)

```javascript
/**
 * Delete all expired cache entries.
 * @param {number} [ttlDays=30] - TTL in days
 * @returns {Promise<number>} Number of deleted entries
 */
async deleteExpiredCacheEntries(ttlDays = 30) {
  const allStudies = await this.getAll();
  const TTL_MS = ttlDays * 24 * 60 * 60 * 1000;
  const now = Date.now();

  const expired = allStudies.filter(s =>
    s.metadata?.type === 'analysis-cache' &&
    (now - s.createdDate) > TTL_MS
  );

  const db = await this.getDatabase();
  for (const entry of expired) {
    await db.delete('studies', entry.studyId);
  }

  console.log(`[StudyRepository] Deleted ${expired.length} expired cache entries`);
  return expired.length;
}
```

---

## Legacy Code to Remove

None in this task — purely additive.

---

## Parallel Actions

None — depends on all previous tasks completing first.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/AnalysisPipeline.test.js` | Cache hit returns cached result without LLM calls |
| `tests/integration/AnalysisPipeline.test.js` | Cache miss runs full analysis and stores result |
| `tests/integration/AnalysisPipeline.test.js` | Cache invalidated when library changes (different fingerprint) |
| `tests/integration/AnalysisPipeline.test.js` | Cache expired after TTL (mock date) |
| `tests/integration/AnalysisPipeline.test.js` | Cache key includes normalized topic + depth + fingerprint |
| `tests/integration/StudyRepository.test.js` | `findByCacheKey` returns correct entry |
| `tests/integration/StudyRepository.test.js` | `deleteExpiredCacheEntries` removes only expired cache entries |

### Tests to update:

None — cache is transparent to existing tests (they don't set up cache entries).

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `node --check models/StudyRepository.js` — syntax OK
3. `timeout 180 npm run test` — all suites green
4. Manual: `/analyze "test topic" standard` → first run computes and caches
5. Manual: `/analyze "test topic" standard` → second run returns from cache (instant, 0 LLM calls)
6. Manual: Add a new video → fingerprint changes → cache miss → re-runs analysis
7. Manual: `result.result.metadata.fromCache = true` on cache hit

---

## Checklist

- [x] `_buildCacheKey` creates deterministic cache key
- [x] `_computeLibraryFingerprint` hashes contributing videos (above threshold)
- [x] `_getCachedResult` checks cache with TTL enforcement (30 days)
- [x] `_cacheResult` stores result in studies store with `metadata.type = 'analysis-cache'`
- [x] `_executeAnalyze` checks cache before running analysis
- [x] Cache hit returns immediately with `fromCache: true` metadata
- [x] Cache miss runs full analysis and stores result
- [x] `StudyRepository.findByCacheKey` finds cache entries
- [x] `StudyRepository.deleteExpiredCacheEntries` cleans up old entries
- [x] New test: cache hit returns cached result
- [x] New test: cache miss runs and stores
- [x] New test: cache invalidated on library change
- [x] New test: cache expired after TTL
- [x] New test: cache key format correct
- [x] New test: findByCacheKey works
- [x] New test: deleteExpiredCacheEntries works
- [x] `node --check` on all modified files passes
- [x] `timeout 180 npm run test` — all suites green

---

## Final Brief

### What Was Done

Implemented **Result Cache with Video-Set Fingerprinting** (Optimization H from the brief). The cache stores `/analyze` results in the `studies` store, keyed by a deterministic string that includes a library fingerprint. Repeated queries return instantly with 0 LLM calls.

### Files Modified

| File | Change |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Added `_buildCacheKey`, `_computeLibraryFingerprint`, `_getCachedResult`, `_cacheResult`, `_resultFromCache` methods. Refactored `_executeAnalyze` to perform broad retrieval once, compute fingerprint, check cache, then delegate to depth methods with pre-computed candidates. Added `studyRepo` to constructor. Added `EmbeddingService` import. |
| `models/StudyRepository.js` | Added `findByCacheKey(cacheKey)` and `deleteExpiredCacheEntries(ttlDays)` methods. |
| `services/PipelineOrchestrator.js` | Pass `studyRepo` to `AnalysisPipeline` constructor. |
| `tests/integration/AnalysisPipeline.test.js` | Added 6 cache tests: cache hit (0 LLM calls), cache miss (stores result), fingerprint invalidation, TTL expiry, key normalization, fingerprint threshold behavior. |
| `tests/integration/StudyRepository.test.js` | Added 2 tests: `findByCacheKey` returns correct entry, `deleteExpiredCacheEntries` removes only expired cache entries. |

### Key Design Decisions

1. **Dependency injection over dynamic import**: `studyRepo` is passed via constructor (consistent with existing pattern for `embeddingStore`, `videoEntryRepo`, etc.) rather than using dynamic `import()`. This keeps the pipeline testable and avoids ESM resolution issues.

2. **Broad retrieval hoisted to `_executeAnalyze`**: The fingerprint requires candidates before threshold filtering, so broad retrieval now happens once in `_executeAnalyze` and the results are passed to depth methods. This avoids double retrieval and keeps the cache layer transparent.

3. **Graceful degradation when `studyRepo` is null**: `_getCachedResult` and `_cacheResult` check for `this.studyRepo` existence, so the pipeline works without a study repo (e.g., in tests that don't provide one).

4. **Fingerprint uses `EmbeddingService.hashText()`**: Reuses the existing static method for deterministic hashing. Only videos above the retrieval threshold contribute to the fingerprint, and each video's `contentHash` is derived from its summary text.

### Test Results

```
📊 Overall Statistics:
   🧪 Total Tests: 412
   ✅ Total Passed: 412
   ❌ Total Failed: 0
   📈 Success Rate: 100%
```

### Full Optimization Pipeline (All 6 Tasks Complete)

| Depth | Before | After | Key Changes |
|-------|--------|-------|-------------|
| Quick | 2 | 0–1 | Embedding filter (no LLM filter) |
| Standard | N+3 | 3 | Batch query gen (N→1) + embedding filter |
| Deep | ~31 | 5+N | Batch verify (10→1) + parallel themes + batch query gen |

Deep depth: ~70–80% latency reduction, likely quality improvement (cleaner synthesis context).

---

## Notes

This is the final task. After completion, the full optimization pipeline is operational:

| Depth | Before | After | Key Changes |
|-------|--------|-------|-------------|
| Quick | 2 | 0–1 | Embedding filter (no LLM filter) |
| Standard | N+3 | 3 | Batch query gen (N→1) + embedding filter |
| Deep | ~31 | 5+N | Batch verify (10→1) + parallel themes + batch query gen |

Deep depth: ~70–80% latency reduction, likely quality improvement (cleaner synthesis context).

---

## Design Decisions

### Why store cache in `studies` store?

Per the brief: "Store result in `studies` store with a `cacheKey` field." The studies store is the natural home — it persists markdown content, survives video deletion, and has the right shape. Cache entries are distinguished from user studies via `metadata.type = 'analysis-cache'`.

### Why hash only contributing videos?

Per brief Resolved Follow-Up #2: "Hash only videos that scored above the retrieval threshold for this topic (not all IDs)." This ensures the cache invalidates when relevant new videos are added, but not when irrelevant videos are added (which wouldn't change the result).

### Why include `contentHash`?

Per brief Resolved Follow-Up #2: "Include each video's `contentHash` (catches transcript re-extraction)." If a video's transcript is re-extracted and re-summarized, the content changes even though the videoId is the same. Including `contentHash` invalidates the cache in this case.

### Why 30-day TTL?

Per brief Resolved Follow-Up #2: "Add a TTL (30 days) to avoid stale analyses when the library evolves significantly." Even if the fingerprint matches, a 30-day-old analysis may not reflect the user's current understanding. The TTL forces a periodic refresh.

### Why full re-run always?

Per brief Resolved Follow-Up #2: "Delta requires tracking which videos contributed to a prior result, diffing, re-retrieving only new material, and merging synthesis coherently — 3× the complexity for a personal project where deep analysis takes <30s optimized." The optimized pipeline is fast enough that delta caching isn't worth the complexity.

---

## Notes for Subsequent Tasks

This is the final task. After completion, the full optimization pipeline is operational:

| Depth | Before | After | Key Changes |
|-------|--------|-------|-------------|
| Quick | 2 | 0–1 | Embedding filter (no LLM filter) |
| Standard | N+3 | 3 | Batch query gen (N→1) + embedding filter |
| Deep | ~31 | 5+N | Batch verify (10→1) + parallel themes + batch query gen |

Deep depth: ~70–80% latency reduction, likely quality improvement (cleaner synthesis context).
