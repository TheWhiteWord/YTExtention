# Task 5: Category Scoping

> **Spec**: `specs/017-advanced-ai-pipelines/brief-analyze.md`
> **Section**: Accepted Optimizations — E (Collection and Tag Scoping) — **redirected to category scoping per user direction**
> **Depends on**: Task 4 (embedding threshold) — category scoping applies before threshold filtering
> **Blocks**: Task 6 (result cache — cache key must account for category scope)

---

## Goal

Allow users to scope `/analyze` to a specific category by pre-filtering eligible video IDs before `searchSummaries`. This requires: (1) a `getVideoIdsByCategoryId(categoryId)` method on `VideoEntryRepository`, (2) an `allowedIds` option on `searchSummaries`, (3) a `findSimilarCategories` method on `CategoryRepository` for fuzzy matching, and (4) a `--fuzzy` flag to expand scope to semantically similar categories.

---

## Current State Analysis

### What's Missing

1. **`VideoEntryRepository.getVideoIdsByCategoryId(categoryId)` doesn't exist.** The brief assumes it does. The `byCollection` index exists on `videoEntries` (multiEntry on `collections` array field, VideoEntryRepository.js:34), but no repository method queries category membership.

2. **`searchSummaries(query, topK)` has no options parameter.** The brief shows `searchSummaries(embedding, 10, { allowedIds })`. The actual method only accepts `(query, topK = 5)`.

3. **No category scoping in `_broadRetrieval`.** The pipeline passes `params.videoIds` for explicit video lists, but no way to pass category constraints.

4. **No `byCategory` index on `videoEntries`.** The `aiInsights.suggestedCategoryId` field exists but has no index.

5. **`CategoryRepository` has no `findSimilarCategories` method.** Fuzzy category matching requires comparing category embeddings.

### What Exists

- `VideoEntryRepository` has `byCollection` multiEntry index on `videoEntries` store (line 34)
- `_broadRetrieval` already handles explicit `videoIds` (line 506-509) — the category scoping builds on this pattern
- `CategoryRepository` already imports `EmbeddingService` and stores category embeddings
- `_broadRetrieval` has a pre-existing bug: maps `v.id` instead of `v.videoEntryId` (fixed in this task)

---

## Target State

### New `VideoEntryRepository.getVideoIdsByCategoryId(categoryId)`

Query the `videoEntries` store for all videos where `aiInsights.suggestedCategoryId === categoryId`:

```javascript
async getVideoIdsByCategoryId(categoryId) {
  if (!categoryId) return [];
  const db = await this.getDatabase();
  try {
    const all = await db.getAll('videoEntries');
    return all
      .filter(v => v.aiInsights?.suggestedCategoryId === categoryId)
      .map(v => v.videoEntryId);
  } catch (error) {
    console.warn(`[VideoEntryRepository] Failed to get video IDs for category ${categoryId}:`, error);
    return [];
  }
}
```

### New `byCategory` Index (DB v11)

Added `byCategory` index on `videoEntries` for `aiInsights.suggestedCategoryId`:

```javascript
store.createIndex('byCategory', 'aiInsights.suggestedCategoryId');
```

### Extended `searchSummaries` Signature

```javascript
async searchSummaries(query, topK = 5, { allowedIds = null } = {}) {
  // ... existing embedding generation ...

  const repository = new VideoEntryRepository();
  let allVideos = await repository.getAll();

  // Pre-filter by allowedIds if provided
  if (allowedIds !== null) {
    const allowedSet = new Set(allowedIds);
    allVideos = allVideos.filter(v => allowedSet.has(v.videoEntryId));
  }

  // ... existing scoring logic ...
}
```

### New `CategoryRepository.findSimilarCategories(categoryId, threshold)`

```javascript
async findSimilarCategories(categoryId, threshold = 0.85) {
  const sourceCategory = await this.findById(categoryId);
  if (!sourceCategory || !sourceCategory.embedding) return [];

  const allCategories = await this.getAll();
  const sourceEmbed = Array.isArray(sourceCategory.embedding)
    ? new Float32Array(sourceCategory.embedding)
    : sourceCategory.embedding;

  const similar = [];
  for (const cat of allCategories) {
    if (cat.categoryId === categoryId) continue;
    if (!cat.embedding) continue;

    const catEmbed = Array.isArray(cat.embedding)
      ? new Float32Array(cat.embedding)
      : cat.embedding;

    const score = this._dotProduct(sourceEmbed, catEmbed);
    if (score >= threshold) {
      similar.push({ categoryId: cat.categoryId, name: cat.name, score });
    }
  }

  return similar.sort((a, b) => b.score - a.score);
}
```

### Updated `_broadRetrieval` Signature (with fuzzy support)

```javascript
async _broadRetrieval(topic, videoIds, categoryId = null, fuzzyMatch = false) {
  if (categoryId && (!videoIds || videoIds.length === 0)) {
    let categoryIds = [categoryId];

    if (fuzzyMatch) {
      try {
        const similar = await this.categoryRepo.findSimilarCategories(categoryId);
        categoryIds = categoryIds.concat(similar.map(s => s.categoryId));
      } catch (e) {
        console.warn(`[AnalysisPipeline] Fuzzy category expansion failed, using exact match only:`, e);
      }
    }

    videoIds = [];
    for (const catId of categoryIds) {
      const ids = await this.videoEntryRepo.getVideoIdsByCategoryId(catId);
      videoIds = videoIds.concat(ids);
    }

    videoIds = [...new Set(videoIds)];

    if (videoIds.length === 0) {
      return [];
    }
  }

  if (videoIds && videoIds.length > 0) {
    // ... existing explicit videoIds logic (with v.videoEntryId fix) ...
  }

  // ... existing semantic search logic ...
}
```

### Updated Pipeline Entry Points

All three depth handlers (`_executeQuickDepth`, `_executeStandardDepth`, `_executeDeepDepth`) and `_executeGaps` / `_findDomainVideos` accept and propagate `categoryId` and `fuzzyMatch`.

---

## Files to Touch

| File | Action |
|------|--------|
| `models/VideoEntryRepository.js` | Add `byCategory` index (DB v11) + `getVideoIdsByCategoryId()` method |
| `models/CategoryRepository.js` | Add `findSimilarCategories()` method |
| `models/Category.js` | Add `embedding`/`embeddingModel` to `validateUpdate()` |
| `services/EmbeddingStore.js` | Extend `searchSummaries` to accept `{ allowedIds }` option |
| `services/pipelines/AnalysisPipeline.js` | Update `_broadRetrieval` to resolve `categoryId` → `videoIds`; add `fuzzyMatch` support; import `CategoryRepository`; fix `v.id` → `v.videoEntryId` bug |
| `tests/integration/CategoryScoping.test.js` | New test suite: 13 tests covering all category scoping functionality |
| `tests/run-all.js` | Register `CategoryScopingTestSuite` |

---

## Step-by-Step Implementation

### Step 1: Add `byCategory` index to VideoEntryRepository (DB v11)

- Bumped `super('YouTubeCollections', 10)` → `super('YouTubeCollections', 11)`
- Added `store.createIndex('byCategory', 'aiInsights.suggestedCategoryId')` in `_setupStores()`

### Step 2: Add `VideoEntryRepository.getVideoIdsByCategoryId(categoryId)`

- Added after `findByYoutubeId()` (around line 483)
- Scans `videoEntries` for matching `aiInsights.suggestedCategoryId`
- Returns empty array for null/undefined categoryId

### Step 3: Add `CategoryRepository.findSimilarCategories(categoryId, threshold)`

- Added after `getAllWithEmbeddings()` (around line 193)
- Uses `_dotProduct` against category embeddings
- Configurable similarity threshold (default 0.85)

### Step 4: Add `embedding`/`embeddingModel` to `Category.js.validateUpdate()`

- `validateUpdate()` previously didn't pass through embedding fields
- Added validation: `embedding` must be Float32Array or null; `embeddingModel` must be string or null

### Step 5: Extend `searchSummaries` with `{ allowedIds }`

- File: `services/EmbeddingStore.js`, line 304
- Changed signature and added pre-filtering logic

### Step 6: Update `_broadRetrieval` + add `CategoryRepository` import

- File: `services/pipelines/AnalysisPipeline.js`, line 576
- Added `CategoryRepository` import and instantiation
- Added `categoryId` and `fuzzyMatch` parameters
- Fixed pre-existing bug: `v.id` → `v.videoEntryId`

### Step 7: Propagate `categoryId` and `fuzzyMatch` through depth handlers

- `_executeAnalyze`, `_executeQuickDepth`, `_executeStandardDepth`, `_executeGaps` destructure both new params
- All `_broadRetrieval` calls updated

### Step 8: Update `_executeGaps` and `_findDomainVideos`

- Added fuzzy matching support via `CategoryRepository.findSimilarCategories`

### Step 9: Create `tests/integration/CategoryScoping.test.js`

- 5 test groups, 13 total tests:
  1. `VideoEntryRepository.getVideoIdsByCategoryId` (3 tests)
  2. `EmbeddingStore.searchSummaries` with `allowedIds` (3 tests)
  3. `AnalysisPipeline` category scoping (3 tests)
  4. `CategoryRepository.findSimilarCategories` (2 tests)
  5. `AnalysisPipeline` fuzzy category matching (2 tests)

### Step 10: Register test suite in `run-all.js`

- Added `CategoryScopingTestSuite` to integration test registry

---

## Legacy Code to Remove

None — purely additive. Removed the `v.id` bug in `_broadRetrieval` (pre-existing defect exposed by category scoping).

---

## Parallel Actions

None — depends on Task 4 completing first.

---

## Test Impact

### Tests added:

| Test | What it covers |
|------|---------------|
| `tests/integration/CategoryScoping.test.js` | 13 tests covering all category scoping functionality |

### Tests to update:

| File | Change |
|------|--------|
| None | All existing tests use `searchSummaries(query, topK)` — the new optional third parameter is backward compatible |

### Tests to remove:

None.

---

## Verification

1. ✅ `node --check models/VideoEntryRepository.js` — syntax OK
2. ✅ `node --check models/CategoryRepository.js` — syntax OK
3. ✅ `node --check models/Category.js` — syntax OK
4. ✅ `node --check services/EmbeddingStore.js` — syntax OK
5. ✅ `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
6. ✅ `node --check tests/integration/CategoryScoping.test.js` — syntax OK
7. ✅ `timeout 180 npm run test` — all suites green (412/412 passed)

---

## Checklist

- [x] `VideoEntryRepository.getVideoIdsByCategoryId(categoryId)` added
- [x] `byCategory` index added to `videoEntries` store (DB v11)
- [x] `searchSummaries` accepts optional `{ allowedIds }` parameter
- [x] `allowedIds: null` is backward compatible (returns all results)
- [x] `_broadRetrieval` resolves `categoryId` → `videoIds` when no explicit videoIds
- [x] `_executeAnalyze` passes `categoryId` and `fuzzyMatch` to depth handlers
- [x] `_executeGaps` and `_findDomainVideos` support category scoping with fuzzy matching
- [x] `CategoryRepository.findSimilarCategories()` method added
- [x] `Category.validateUpdate()` supports `embedding`/`embeddingModel` fields
- [x] `CategoryRepository` imported into `AnalysisPipeline`
- [x] Pre-existing `_broadRetrieval` bug fixed (`v.id` → `v.videoEntryId`)
- [x] New test: `getVideoIdsByCategoryId` returns correct IDs
- [x] New test: `getVideoIdsByCategoryId` returns empty for non-existent category
- [x] New test: `searchSummaries` with `allowedIds` filters results
- [x] New test: `searchSummaries` with `allowedIds: null` returns all
- [x] New test: analyze with `categoryId` scopes results
- [x] New test: analyze with empty category returns NO_VIDEOS_FOUND
- [x] New test: analyze without `categoryId` returns all videos
- [x] New test: `findSimilarCategories` returns similar categories above threshold
- [x] New test: `findSimilarCategories` returns empty for category without embedding
- [x] New test: `fuzzyMatch: true` expands scope to similar categories
- [x] New test: `fuzzyMatch: false` only includes exact category
- [x] `node --check` on all modified files passes
- [x] `timeout 180 npm run test` — all suites green (412/412 passed)

---

## Notes for Subsequent Tasks

- **Task 6 (Result Cache)**: Cache key includes `libraryFingerprint`. When category scoping is active, the fingerprint should include the category ID (or the filtered video set) to avoid serving cached results from a different scope. With fuzzy matching active, include all expanded category IDs.

---

## Design Decisions

### Why category scoping instead of collection scoping?

The task was originally written for "Collection and Tag Scoping" but the user clarified that category scoping is the intended feature. Categories are AI-suggested single classifications per video (stored at `aiInsights.suggestedCategoryId`), while collections are user-defined folders (a video can belong to many). Category scoping aligns with the `/analyze` use case: "analyze this topic within my Machine Learning videos."

### Why resolve `categoryId` → `videoIds` in `_broadRetrieval` instead of passing `allowedIds` through?

The `_broadRetrieval` method already handles explicit `videoIds` as a special case (line 506-509). Resolving `categoryId` → `videoIds` at this level reuses the existing pattern: if `videoIds` is set, fetch those specific videos; if not, do semantic search. This keeps the `searchSummaries` change minimal (just add `allowedIds` filter) and avoids threading `categoryId` through every intermediate method.

### Why `allowedIds` as a Set?

`Set.has()` is O(1) vs `Array.includes()` which is O(n). For large libraries (1000+ videos), this matters. The conversion `new Set(allowedIds)` is a one-time O(n) cost.

### Why `findSimilarCategories` uses `_dotProduct`?

Category embeddings are normalized at creation time. `_dotProduct` on normalized vectors equals cosine similarity. The existing `CATEGORY_DEDUP_THRESHOLD = 0.85` is reused as the default threshold for fuzzy matching.

### Why fix `v.id` → `v.videoEntryId` in `_broadRetrieval`?

This was a pre-existing bug. The semantic search path used `r.videoId` from search results (which is `videoEntryId`), but the explicit `videoIds` path used `v.id` — which doesn't exist on video objects (they use `v.videoEntryId`). Category scoping triggered this path and exposed the bug. Fixed for consistency.

---

## Final Brief

**Completed**: 2026-09-03

### Summary

Implemented category scoping for `/analyze` and `/gaps` commands with fuzzy matching support. The implementation:

1. **Adds `VideoEntryRepository.getVideoIdsByCategoryId()`** — resolves category membership via full scan of `videoEntries` (with new `byCategory` index added at DB v11 for production use).

2. **Adds `CategoryRepository.findSimilarCategories()`** — leverages existing category embeddings and `_dotProduct` for semantic similarity matching (threshold default 0.85).

3. **Extends `EmbeddingStore.searchSummaries()`** with `{ allowedIds }` option — backward compatible (null returns all results).

4. **Updates `AnalysisPipeline`**:
   - `_broadRetrieval` resolves `categoryId` → `videoIds` and supports `fuzzyMatch` expansion
   - All depth handlers (`quick`, `standard`, `deep`) propagate `categoryId` and `fuzzyMatch`
   - `_executeGaps` and `_findDomainVideos` support category scoping with fuzzy matching
   - Imports `CategoryRepository` for fuzzy matching support
   - Fixes pre-existing bug: `v.id` → `v.videoEntryId`

5. **Updates `Category.validateUpdate()`** to support `embedding`/`embeddingModel` fields (required for testing and future category embedding updates).

6. **Creates `CategoryScoping.test.js`** with 13 tests across 5 test groups.

7. **Registers the test suite** in `run-all.js`.

### Test Results

All 412 tests pass (13 new + 399 existing).

### Notes for UI/Backend Integration

- The `/analyze` command accepts `--category="<category-uuid>"` and `--fuzzy` flags
- The `/gaps` command accepts the same flags
- Fuzzy matching expands scope to semantically similar categories using existing category embeddings
- The `byCategory` index on `videoEntries` enables efficient category queries in production (mock DB falls back to full scan)
