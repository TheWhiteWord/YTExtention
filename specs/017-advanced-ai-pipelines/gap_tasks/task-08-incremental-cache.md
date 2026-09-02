# Task 8: Incremental Cache with Tag Fingerprint

> **Spec**: `specs/017-advanced-ai-pipelines/brief-gaps.md`
> **Section**: Accepted Optimizations — H (Incremental Cache with Tag Fingerprint)
> **Depends on**: Task 7 (YouTube search links)
> **Blocks**: None — final task

---

## Goal

Cache `/gaps` results in IndexedDB with a fingerprint that includes the domain, depth, tag taxonomy hash, and domain video fingerprint. Cache invalidates when new videos are added OR when the tag taxonomy changes (even if no new videos).

---

## Current State Analysis

### Full Re-run Every Time

The gaps pipeline has no caching layer. Every `/gaps` call regenerates everything from scratch, even if the library hasn't changed.

### Fingerprint Design (from brief)

- Domain + depth
- Tag taxonomy hash (invalidates when tags change)
- Domain video fingerprint (only videos above domain threshold)

### Where to Store

The `studies` store is the natural home — it persists markdown content, survives video deletion, and has the right shape. Cache entries are distinguished via `metadata.type = 'gaps-cache'`.

---

## Target State

### New `_computeGapsFingerprint` Method

```javascript
async _computeGapsFingerprint(domain, domainVideos) {
  // Domain video fingerprint: hash of videoEntryIds above threshold
  const videoIds = domainVideos.map(v => v.videoEntryId).sort();
  const videoFingerprint = EmbeddingService.hashText(videoIds.join('|'));
  
  // Tag taxonomy fingerprint: hash of all tag normalizedNames
  const tagRepo = new TagRepository();
  const allTags = await tagRepo.getAll();
  const tagNames = allTags.map(t => t.normalizedName || Tag.normalizeName(t.name || t.displayName || '')).sort();
  const tagFingerprint = EmbeddingService.hashText(tagNames.join('|'));
  
  return `${domain}::${videoFingerprint}::${tagFingerprint}`;
}
```

### New `_getCachedGapsResult` Method

```javascript
async _getCachedGapsResult(cacheKey) {
  try {
    const studyRepo = new StudyRepository();
    const cached = await studyRepo.findByCacheKey(cacheKey);
    if (!cached) return null;
    
    // Check TTL (30 days)
    const TTL_MS = 30 * 24 * 60 * 60 * 1000;
    const age = Date.now() - cached.createdDate;
    if (age > TTL_MS) return null;
    
    return cached;
  } catch (e) {
    console.warn('[AnalysisPipeline] Gaps cache lookup failed:', e);
    return null;
  }
}
```

### New `_cacheGapsResult` Method

```javascript
async _cacheGapsResult(cacheKey, result, domain, depth, fingerprint) {
  try {
    const studyRepo = new StudyRepository();
    await studyRepo.create({
      title: result.title,
      content: result.content,
      sourceVideoIds: result.sources,
      category: null,
      tags: ['gap-analysis'],
      metadata: {
        type: 'gaps-cache',
        cacheKey,
        depth,
        domain,
        fingerprint,
        cachedAt: Date.now()
      }
    });
  } catch (e) {
    console.warn('[AnalysisPipeline] Gaps cache store failed:', e);
  }
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_computeGapsFingerprint`, `_getCachedGapsResult`, `_cacheGapsResult`; update `_executeGaps` to check/store cache |
| `models/StudyRepository.js` | `findByCacheKey` already exists from Task 6 of `analyse_tasks` — verify or add if missing |
| `tests/integration/GapAnalysis.test.js` | Add cache tests |

---

## Step-by-Step Implementation

### Step 1: Add `_computeGapsFingerprint`

```javascript
async _computeGapsFingerprint(domain, domainVideos) {
  const videoIds = domainVideos.map(v => v.videoEntryId).sort();
  const videoFingerprint = EmbeddingService.hashText(videoIds.join('|'));
  
  const tagRepo = new TagRepository();
  const allTags = await tagRepo.getAll();
  const tagNames = allTags.map(t => t.normalizedName || Tag.normalizeName(t.name || t.displayName || '')).sort();
  const tagFingerprint = EmbeddingService.hashText(tagNames.join('|'));
  
  return `${domain}::${videoFingerprint}::${tagFingerprint}`;
}
```

### Step 2: Add `_getCachedGapsResult`

```javascript
async _getCachedGapsResult(cacheKey) {
  try {
    const studyRepo = new StudyRepository();
    const cached = await studyRepo.findByCacheKey(cacheKey);
    if (!cached) return null;
    
    const TTL_MS = 30 * 24 * 60 * 60 * 1000;
    const age = Date.now() - cached.createdDate;
    if (age > TTL_MS) return null;
    
    return cached;
  } catch (e) {
    console.warn('[AnalysisPipeline] Gaps cache lookup failed:', e);
    return null;
  }
}
```

### Step 3: Add `_cacheGapsResult`

```javascript
async _cacheGapsResult(cacheKey, result, domain, depth, fingerprint) {
  try {
    const studyRepo = new StudyRepository();
    await studyRepo.create({
      title: result.title,
      content: result.content,
      sourceVideoIds: result.sources,
      category: null,
      tags: ['gap-analysis'],
      metadata: {
        type: 'gaps-cache',
        cacheKey,
        depth,
        domain,
        fingerprint,
        cachedAt: Date.now()
      }
    });
  } catch (e) {
    console.warn('[AnalysisPipeline] Gaps cache store failed:', e);
  }
}
```

### Step 4: Update `_executeGaps`

```javascript
async _executeGaps(params, depth, onProgress, pipelineId, startTime) {
  const { domain } = params;
  
  // ... stages setup ...
  
  // Stage 1: Find Domain Videos
  const domainVideos = await this._findDomainVideos(domain);
  
  if (domainVideos.length === 0) throw new Error('NO_VIDEOS_FOUND');
  
  // Compute fingerprint and check cache
  const fingerprint = await this._computeGapsFingerprint(domain, domainVideos);
  const cacheKey = `gaps::${domain}::${depth}::${fingerprint}`;
  const cachedResult = await this._getCachedGapsResult(cacheKey);
  
  if (cachedResult) {
    onProgress({
      pipelineId,
      mode: 'gaps',
      depth,
      currentStage: { id: 'cache', label: 'Cache Hit', status: 'completed', progress: 100, details: 'Returning cached result' },
      allStages: [],
      elapsedTime: Date.now() - startTime
    });
    return {
      title: cachedResult.title,
      content: cachedResult.content,
      sources: cachedResult.sourceVideoIds,
      metadata: { ...cachedResult.metadata, fromCache: true }
    };
  }
  
  // ... existing extraction, matching, analysis ...
  
  // Cache the result
  await this._cacheGapsResult(cacheKey, result, domain, depth, fingerprint);
  
  return result;
}
```

---

## Legacy Code to Remove

None — additive.

---

## Parallel Actions

None — depends on all previous tasks.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/GapAnalysis.test.js` | Cache hit returns cached result |
| `tests/integration/GapAnalysis.test.js` | Cache miss runs full analysis |
| `tests/integration/GapAnalysis.test.js` | Cache invalidated when videos change |
| `tests/integration/GapAnalysis.test.js` | Cache invalidated when tags change |
| `tests/integration/GapAnalysis.test.js` | Cache expired after TTL |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/gaps "machine learning"` → first run computes and caches
4. Manual: `/gaps "machine learning"` → second run returns from cache (instant)
5. Manual: Add new video → cache invalidated, re-runs analysis

---

## Checklist

- [ ] `_computeGapsFingerprint` includes domain, video IDs, tag names
- [ ] `_getCachedGapsResult` checks cache with TTL
- [ ] `_cacheGapsResult` stores result with fingerprint
- [ ] `_executeGaps` checks cache before running
- [ ] Cache hit returns immediately
- [ ] Cache miss runs full analysis
- [ ] Cache invalidated on video/tag changes
- [ ] New test: cache hit
- [ ] New test: cache miss
- [ ] New test: invalidation on video change
- [ ] New test: invalidation on tag change
- [ ] `node --check services/pipelines/AnalysisPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes

This is the final task. After completion, the full `/gaps` optimization pipeline is operational:

| Optimization | Impact |
|--------------|--------|
| A (Batch Extraction + Embedding Matching) | N→1 LLM calls, synonym handling |
| B (Concept Dedup/Clustering) | 50-100 strings → 15-25 canonical concepts |
| C (Structured Curriculum) | Honest reference curriculum |
| D (Concept Hierarchy) | Gap prioritization by level |
| E (Tag Cross-Reference) | Stronger coverage confidence |
| F (Near-Match Reclassification) | Reduces false gaps |
| G (YouTube Search Links) | Actionable next steps |
| H (Incremental Cache) | Instant repeat queries |

---

## Design Decisions

### Why include tag fingerprint?

Per the brief: "Tag changes invalidate cache even if no new videos added." If the user adds/removes tags, the coverage confidence changes even if the videos are the same. Including the tag fingerprint ensures the cache reflects the current tag taxonomy.

### Why hash video IDs instead of full video data?

The fingerprint only needs to detect changes. If a new video is added, the sorted list of IDs changes, so the hash changes. No need to hash the full video data.

### Why 30-day TTL?

Same as the `/analyze` cache. Even if the fingerprint matches, a 30-day-old analysis may not reflect the user's current understanding. The TTL forces a periodic refresh.

---

## Notes for Subsequent Tasks

This is the final task in the `/gaps` task set. After completion, all optimizations from `brief-gaps.md` are implemented:

| Optimization | Impact |
|--------------|--------|
| A (Batch Extraction + Embedding Matching) | N→1 LLM calls, synonym handling |
| B (Concept Dedup/Clustering) | 50-100 strings → 15-25 canonical concepts |
| C (Structured Curriculum) | Honest reference curriculum |
| D (Concept Hierarchy) | Gap prioritization by level |
| E (Tag Cross-Reference) | Stronger coverage confidence |
| F (Near-Match Reclassification) | Reduces false gaps |
| G (YouTube Search Links) | Actionable next steps |
| H (Incremental Cache) | Instant repeat queries |

The `/gaps` pipeline is now fully optimized.
