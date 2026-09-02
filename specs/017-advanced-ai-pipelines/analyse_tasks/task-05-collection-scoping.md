# Task 5: Collection and Tag Scoping

> **Spec**: `specs/017-advanced-ai-pipelines/brief-analyze.md`
> **Section**: Accepted Optimizations — E (Collection and Tag Scoping)
> **Depends on**: Task 4 (embedding threshold) — collection scoping applies before threshold filtering
> **Blocks**: Task 6 (result cache — cache key must account for collection scope)

---

## Goal

Allow users to scope `/analyze` to a specific collection or tag by pre-filtering eligible video IDs before `searchSummaries`. This requires two new capabilities: (1) a `getVideoIds(collectionId)` method on `CollectionRepository`, and (2) an `allowedIds` option on `searchSummaries`.

---

## Current State Analysis

### What's Missing

1. **`CollectionRepository.getVideoIds(collectionId)` doesn't exist.** The brief assumes it does. The `byCollection` index exists on `videoEntries` (multiEntry on `collections` array field, VideoEntryRepository.js:34), but no repository method queries it.

2. **`searchSummaries(query, topK)` has no options parameter.** The brief shows `searchSummaries(embedding, 10, { allowedIds })`. The actual method only accepts `(query, topK = 5)`.

3. **No collection/tag scoping in `_broadRetrieval`.** The pipeline passes `params.videoIds` for explicit video lists, but no way to pass collection/tag constraints.

### What Exists

- `VideoEntryRepository` has `byCollection` multiEntry index on `videoEntries` store (line 34)
- `CollectionRepository.getStats()` uses `db.getAllFromIndex('videoCollectionLinks', 'byCollection', collectionId)` (line 302) — but the `videoCollectionLinks` store doesn't exist in the schema (the `byCollection` index is on `videoEntries` directly)
- `_broadRetrieval` already handles explicit `videoIds` (line 506-509) — the collection scoping builds on this pattern

---

## Target State

### New `CollectionRepository.getVideoIds(collectionId)`

Query the `byCollection` index on `videoEntries` to find all videos in a collection:

```javascript
async getVideoIds(collectionId) {
  const db = await this.getDatabase();
  const videoIds = await db.getAllFromIndex('videoEntries', 'byCollection', collectionId);
  return videoIds.map(v => v.videoEntryId);
}
```

### Extended `searchSummaries` Signature

```javascript
async searchSummaries(query, topK = 5, { allowedIds = null } = {}) {
  // ... existing embedding generation ...

  // Load all videos from database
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

### Updated `_broadRetrieval` Signature

```javascript
async _broadRetrieval(topic, videoIds, collectionId = null) {
  // If collectionId provided, resolve to videoIds
  if (collectionId && (!videoIds || videoIds.length === 0)) {
    const collectionRepo = new CollectionRepository();
    videoIds = await collectionRepo.getVideoIds(collectionId);
  }

  // ... existing logic (handles videoIds as before) ...
}
```

### Updated `_executeAnalyze` Signature

Pass `collectionId` through to `_broadRetrieval`:

```javascript
async _executeAnalyze(params, depth, onProgress, pipelineId, startTime) {
  const { topic, videoIds, collectionId } = params;
  // ...
  const candidates = await this._broadRetrieval(topic, videoIds, collectionId);
  // ...
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `models/CollectionRepository.js` | Add `getVideoIds(collectionId)` method |
| `services/EmbeddingStore.js` | Extend `searchSummaries` to accept `{ allowedIds }` option |
| `services/pipelines/AnalysisPipeline.js` | Update `_broadRetrieval` to resolve collectionId → videoIds; update `_executeAnalyze` to pass collectionId |
| `tests/integration/AnalysisPipeline.test.js` | Add collection scoping tests |

---

## Step-by-Step Implementation

### Step 1: Add `CollectionRepository.getVideoIds(collectionId)`

- File: `models/CollectionRepository.js`
- Add after `getStats()` (around line 316):

```javascript
/**
 * Get all video IDs in a collection.
 * Uses the byCollection multiEntry index on videoEntries.
 * @param {string} collectionId - Collection UUID
 * @returns {Promise<string[]>} Array of videoEntryId UUIDs
 */
async getVideoIds(collectionId) {
  const db = await this.getDatabase();
  try {
    const videos = await db.getAllFromIndex('videoEntries', 'byCollection', collectionId);
    return videos.map(v => v.videoEntryId);
  } catch (error) {
    console.warn(`[CollectionRepository] Failed to get video IDs for collection ${collectionId}:`, error);
    return [];
  }
}
```

### Step 2: Extend `searchSummaries` with `allowedIds` option

- File: `services/EmbeddingStore.js`, lines 304-369
- Change signature and add pre-filtering:

```javascript
// OLD:
async searchSummaries(query, topK = 5) {
  // ... embedding generation ...

  const repository = new VideoEntryRepository();
  const allVideos = await repository.getAll();

  // ... filter by embedding dim, score, sort, return ...
}

// NEW:
async searchSummaries(query, topK = 5, { allowedIds = null } = {}) {
  // ... embedding generation (unchanged) ...

  const repository = new VideoEntryRepository();
  let allVideos = await repository.getAll();

  // Pre-filter by allowedIds if provided
  if (allowedIds !== null) {
    const allowedSet = new Set(allowedIds);
    allVideos = allVideos.filter(v => allowedSet.has(v.videoEntryId));
  }

  // ... filter by embedding dim, score, sort, return ...
}
```

### Step 3: Update `_broadRetrieval` to resolve collectionId

- File: `services/pipelines/AnalysisPipeline.js`, lines 505-524
- Add collection resolution at the top:

```javascript
async _broadRetrieval(topic, videoIds, collectionId = null) {
  // Resolve collectionId to videoIds if no explicit videoIds provided
  if (collectionId && (!videoIds || videoIds.length === 0)) {
    const collectionRepo = new CollectionRepository();
    videoIds = await collectionRepo.getVideoIds(collectionId);
  }

  if (videoIds && videoIds.length > 0) {
    // ... existing explicit videoIds logic ...
  }

  // ... existing semantic search logic ...
}
```

### Step 4: Update `_executeAnalyze` to pass `collectionId`

- File: `services/pipelines/AnalysisPipeline.js`, line 68
- Change:

```javascript
// OLD:
const { topic, videoIds } = params;

// NEW:
const { topic, videoIds, collectionId } = params;
```

- Update the call at line 90:
```javascript
// OLD:
const candidates = await this._broadRetrieval(topic, videoIds);

// NEW:
const candidates = await this._broadRetrieval(topic, videoIds, collectionId);
```

### Step 5: Update `_executeGaps` (same pattern)

- File: `services/pipelines/AnalysisPipeline.js`, line 724
- The gaps pipeline also calls `searchSummaries` (line 724) for domain discovery. If a collection is specified, the same scoping applies:

```javascript
// In _findDomainVideos:
const results = await this.embeddingStore.searchSummaries(embedding, 50, { allowedIds: collectionId ? await new CollectionRepository().getVideoIds(collectionId) : null });
```

### Step 6: Update `llmCalls` metadata

No change — collection scoping adds 0 LLM calls (only IndexedDB queries).

---

## Legacy Code to Remove

None in this task — purely additive.

---

## Parallel Actions

None — depends on Task 4 completing first (embedding threshold is the filtering step; collection scoping is a pre-filter).

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/CollectionRepository.test.js` | `getVideoIds(collectionId)` returns correct video IDs |
| `tests/integration/CollectionRepository.test.js` | `getVideoIds` returns empty array for non-existent collection |
| `tests/integration/EmbeddingStore.test.js` | `searchSummaries` with `allowedIds` filters results to allowed set |
| `tests/integration/EmbeddingStore.test.js` | `searchSummaries` with `allowedIds: null` returns all results (backward compatible) |
| `tests/integration/AnalysisPipeline.test.js` | `/analyze` with `collectionId` scopes results to collection videos |
| `tests/integration/AnalysisPipeline.test.js` | `/analyze` with `collectionId` and no videos in collection returns `NO_VIDEOS_FOUND` |

### Tests to update:

| File | Change |
|------|--------|
| None | All existing tests use `searchSummaries(query, topK)` — the new optional third parameter is backward compatible |

### Tests to remove:

None.

---

## Verification

1. `node --check models/CollectionRepository.js` — syntax OK
2. `node --check services/EmbeddingStore.js` — syntax OK
3. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
4. `timeout 180 npm run test` — all suites green
5. Manual: `/analyze "test topic" --collection="Favorites"` → results only from Favorites collection
6. Manual: `/analyze "test topic"` (no collection) → results from entire library (unchanged behavior)
7. Manual: `/analyze "test topic" --collection="Empty Collection"` → `NO_VIDEOS_FOUND`

---

## Checklist

- [ ] `CollectionRepository.getVideoIds(collectionId)` added
- [ ] `searchSummaries` accepts optional `{ allowedIds }` parameter
- [ ] `allowedIds: null` is backward compatible (returns all results)
- [ ] `_broadRetrieval` resolves `collectionId` → `videoIds` when no explicit videoIds
- [ ] `_executeAnalyze` passes `collectionId` to `_broadRetrieval`
- [ ] `_executeGaps` supports collection scoping
- [ ] New test: `getVideoIds` returns correct IDs
- [ ] New test: `getVideoIds` returns empty for non-existent collection
- [ ] New test: `searchSummaries` with `allowedIds` filters results
- [ ] New test: `searchSummaries` with `allowedIds: null` returns all
- [ ] New test: analyze with collectionId scopes results
- [ ] New test: analyze with empty collection returns NO_VIDEOS_FOUND
- [ ] `node --check` on all modified files passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 6 (Result Cache)**: Cache key includes `libraryFingerprint`. When collection scoping is active, the fingerprint should include the collection ID (or the filtered video set) to avoid serving cached results from a different scope.

---

## Design Decisions

### Why resolve collectionId → videoIds in `_broadRetrieval` instead of passing `allowedIds` through?

The `_broadRetrieval` method already handles explicit `videoIds` as a special case (line 506-509). Resolving collectionId → videoIds at this level reuses the existing pattern: if `videoIds` is set, fetch those specific videos; if not, do semantic search. This keeps the `searchSummaries` change minimal (just add `allowedIds` filter) and avoids threading collectionId through every intermediate method.

### Why `allowedIds` as a Set?

`Set.has()` is O(1) vs `Array.includes()` which is O(n). For large libraries (1000+ videos), this matters. The conversion `new Set(allowedIds)` is a one-time O(n) cost.

### Why not add tag scoping in this task?

The brief mentions "Collection and Tag Scoping" but only provides the collection implementation pattern. Tag scoping would require querying the `byTags` multiEntry index (which exists on `videoEntries`). The implementation is symmetric to collection scoping — add a `VideoEntryRepository.getVideoIdsByTag(tagId)` method and resolve it the same way. If tag scoping is desired, it can be added as a follow-up or folded into this task during implementation.
