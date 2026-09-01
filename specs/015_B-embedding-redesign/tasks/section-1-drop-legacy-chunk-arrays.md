# Task File: Section 1 — Drop Legacy Chunk Arrays (D2)

**Spec:** `specs/015_B-embedding-redesign/spec.md` Section 1
**Status:** ✅ Complete
**Goal:** Remove `chunkEmbeddings`/`chunkTexts` from `videoEntry`. These are never populated at save time and represent duplicate storage vs. the `transcriptChunks` store.

---

## Deep Analysis

### What these fields are
- `videoEntry.chunkEmbeddings`: `Float32Array[]` — array of embedding vectors
- `videoEntry.chunkTexts`: `string[]` — array of transcript texts
- Both stored at the **video level** (top-level fields on `videoEntry`)
- Intended to be a quick-access cache of per-chunk embeddings without joining to `transcriptChunks` store

### Why they're dead
- `saveVideo()` in `background.js` step 7 only embeds **sections** (L2), never chunks
- `TranscriptExtractor.generateEmbeddings()` exists but is **never called** during the save pipeline
- `EmbeddingStore.findSimilar()` Strategy 1 reads them but they're `null` for all real videos
- `getEmbeddingsWithCache()` caches them but they're never populated

### What uses them (and what to do)

| Location | Usage | Action |
|----------|-------|--------|
| `VideoEntryRepository.create()` lines 346-347 | Accepts from input | **Remove** — no longer accept |
| `VideoEntryRepository.create()` lines 422-423 | Logs count | **Remove** log lines |
| `VideoEntryRepository.create()` lines 428-431 | Debug log | **Remove** log lines |
| `VideoEntryRepository.update()` lines 587-588 | Preserves on update | **Remove** preservation |
| `VideoEntryRepository._validateChunkEmbeddings()` lines 1082-1085 | Validates array | **Remove** entire method |
| `PreviewDataTransformer.transform()` lines 81-86 | Pass-through | **Remove** pass-through |
| `PreviewDataTransformer.transform()` lines 95-96 | Logs count | **Remove** log lines |
| `background.js` `getEmbeddingsWithCache()` lines 74-78 | Caches in SW | **Remove** caching |
| `EmbeddingStore.findSimilar()` lines 98-100 | Strategy 1 check | **Remove** Strategy 1 block |
| `EmbeddingStore.findSimilar()` lines 131-132 | Cache hydration | **Remove** from cache mapping |
| `EmbeddingStore.findSimilar()` lines 154-168 | Similarity loop | **Remove** entire Strategy 1 loop |
| `EmbeddingStore.findSimilar()` line 168 | `chunkTexts` lookup | **Remove** line |
| `EmbeddingStore.findSimilar()` lines 201-202 | Total chunks count | **Remove** chunk count addition |

### What stays (not touched)
- `EmbeddingService.generateEmbeddingsForChunks()` — still used by `TranscriptExtractor` and will be used by lazy L3 (Section 3)
- `TranscriptExtractor.generateEmbeddings()` — still exists, just not called during save
- `transcriptChunks` store — the correct single source of truth
- `EmbeddingStore.searchChunks()` — reads from `transcriptChunks` store (not from `videoEntry.chunkEmbeddings`)

---

## Implementation Steps

### Step 1: Remove from `VideoEntryRepository.js`
**File:** `models/VideoEntryRepository.js`

1. **Remove from `create()` input handling (lines 346-347)**
   ```javascript
   // REMOVE these two lines:
   chunkEmbeddings: this._validateChunkEmbeddings(input.chunkEmbeddings),
   chunkTexts: input.chunkTexts ?? null,
   ```

2. **Remove from `create()` logging (lines 422-423)**
   ```javascript
   // REMOVE:
   hasChunkEmbeddings: !!videoEntry.chunkEmbeddings,
   chunkCount: videoEntry.chunkEmbeddings?.length || 0
   ```

3. **Remove from `create()` debug log (lines 428-431)**
   ```javascript
   // REMOVE:
   hasChunkEmbeddings: !!videoEntry.chunkEmbeddings,
   chunkEmbeddingsCount: videoEntry.chunkEmbeddings?.length
   ```

4. **Remove from `update()` preservation (lines 587-588)**
   ```javascript
   // REMOVE:
   chunkEmbeddings: updates.chunkEmbeddings !== undefined ? this._validateChunkEmbeddings(updates.chunkEmbeddings) : existing.chunkEmbeddings,
   chunkTexts: updates.chunkTexts !== undefined ? updates.chunkTexts : existing.chunkTexts,
   ```

5. **Remove `_validateChunkEmbeddings()` method (lines 1082-1085)**
   ```javascript
   // REMOVE entire method:
   _validateChunkEmbeddings(chunkEmbeddings) { ... }
   ```

### Step 2: Remove from `PreviewDataTransformer.js`
**File:** `lib/PreviewDataTransformer.js`

1. **Remove pass-through (lines 81-86)**
   ```javascript
   // REMOVE:
   if (previewData.chunkEmbeddings) {
     repositoryInput.chunkEmbeddings = previewData.chunkEmbeddings;
   }
   if (previewData.chunkTexts) {
     repositoryInput.chunkTexts = previewData.chunkTexts;
   }
   ```

2. **Remove logging (lines 95-96)**
   ```javascript
   // REMOVE:
   hasChunkEmbeddings: !!previewData.chunkEmbeddings,
   chunkCount: previewData.chunkEmbeddings?.length
   ```

### Step 3: Remove from `background.js`
**File:** `background.js`

1. **Remove from `getEmbeddingsWithCache()` (lines 74-78)**
   ```javascript
   // REMOVE:
   if (toLoad.includes(video.videoEntryId) && video.chunkEmbeddings) {
     // Populate cache with chunk embeddings
     const cacheData = {
       chunkEmbeddings: video.chunkEmbeddings,
       chunkTexts: video.chunkTexts
     };
     embeddingCache.set(video.videoEntryId, cacheData);
     result.set(video.videoEntryId, cacheData);
   }
   ```

### Step 4: Remove from `EmbeddingStore.js`
**File:** `services/EmbeddingStore.js`

1. **Remove Strategy 1 check (lines 96-100)**
   ```javascript
   // REMOVE:
   const hasChunkEmbeddings = v.chunkEmbeddings &&
     Array.isArray(v.chunkEmbeddings) &&
     v.chunkEmbeddings.length > 0;
   ```

2. **Remove from cache hydration (lines 131-132)**
   ```javascript
   // REMOVE:
   if (cached && cached.chunkEmbeddings) {
     return { ...video, chunkEmbeddings: cached.chunkEmbeddings };
   }
   ```

3. **Remove Strategy 1 loop (lines 154-168)**
   ```javascript
   // REMOVE entire block:
   if (video.chunkEmbeddings && Array.isArray(video.chunkEmbeddings) && video.chunkEmbeddings.length > 0) {
     totalChunks = video.chunkEmbeddings.length;
     for (let i = 0; i < video.chunkEmbeddings.length; i++) {
       const chunkEmbedding = video.chunkEmbeddings[i];
       if (!(chunkEmbedding instanceof Float32Array)) continue;
       const similarity = this.computeSimilarity(queryEmbedding, chunkEmbedding, true);
       if (similarity > bestSimilarity) {
         bestSimilarity = similarity;
         bestChunkIndex = i;
       }
     }
     matchedChunk = video.chunkTexts?.[bestChunkIndex] || '';
   }
   ```

4. **Remove `chunkTexts` lookup (line 168)**
   ```javascript
   // REMOVE:
   matchedChunk = video.chunkTexts?.[bestChunkIndex] || '';
   ```

5. **Remove from total chunks count (lines 201-202)**
   ```javascript
   // REMOVE:
   if (v.chunkEmbeddings && Array.isArray(v.chunkEmbeddings)) {
     return sum + v.chunkEmbeddings.length;
   }
   ```

### Step 5: Update tests

#### `tests/integration/embedding-search.test.js`
- Remove `videoData.chunkEmbeddings = [embedding];` (lines 181, 244, 302, 397, 505)
- Remove `videoData.chunkTexts = [...]` (lines 182, 245, 303, 398, 506)
- Remove assertions on `saved.chunkEmbeddings` (lines 190-194)
- **Keep** the test structure — it still tests L2 section search, just without the dead L3 chunk path

#### `tests/contract/agentic-synthesis-contracts/embedding-service.test.js`
- This tests `EmbeddingService.generateEmbeddingsForChunks()` directly — **KEEP** this test
- The method still exists; we're just not calling it during save
- **No changes needed** — the test verifies the service method works, not the save path

#### `tests/contract/archive/EmbeddingSaveWorkflow.test.js`
- Already archived — **REMOVE** or **archive** the `chunkEmbeddings` assertions
- Lines 194-195 set `testEntry.chunkEmbeddings`
- Lines 209-213 assert on `saved.chunkEmbeddings`
- **Action:** Remove these assertions since the field no longer exists

#### `tests/unit/models/data-models.test.js`
- Check if `chunkEmbeddings`/`chunkTexts` referenced
- If yes, remove references
- If no, no action needed

---

## Verification Checklist

After all changes:

- [x] `VideoEntryRepository.create()` does NOT reference `chunkEmbeddings` or `chunkTexts`
- [x] `VideoEntryRepository.update()` does NOT reference `chunkEmbeddings` or `chunkTexts`
- [x] `_validateChunkEmbeddings()` method is REMOVED
- [x] `PreviewDataTransformer.transform()` does NOT reference `chunkEmbeddings` or `chunkTexts`
- [x] `getEmbeddingsWithCache()` does NOT reference `chunkEmbeddings` or `chunkTexts`
- [x] `EmbeddingStore.findSimilar()` only uses Strategy 2 (video-level embedding) — Strategy 1 REMOVED
- [x] `EmbeddingStore.searchChunks()` still works (reads from `transcriptChunks` store, not `videoEntry`)
- [x] `EmbeddingService.generateEmbeddingsForChunks()` still exists (used by lazy L3 in Section 3)
- [x] `TranscriptExtractor.generateEmbeddings()` still exists (not called during save, but method preserved)
- [x] All tests pass: `timeout 180 npm run test` — 391/391 green

---

## Dependencies to Verify

1. **`saveVideo()` step 7** — confirm it does NOT reference `chunkEmbeddings`/`chunkTexts` after removal
2. **`regenerateAIField()`** — confirm it does NOT reference `chunkEmbeddings`/`chunkTexts`
3. **`reindexEmbeddings()`** — confirm it does NOT reference `chunkEmbeddings`/`chunkTexts`
4. **`PreviewModal.js`** — confirm it does NOT pass `chunkEmbeddings`/`chunkTexts` to the save message
5. **`SaveTab.js`** — confirm it does NOT pass `chunkEmbeddings`/`chunkTexts` to the save message
6. **`messaging.js`** — confirm `MessageBuilder.saveVideo()` does NOT include `chunkEmbeddings`/`chunkTexts`

---

## Test Impact

| Test File | Action | Reason |
|-----------|--------|--------|
| `tests/integration/embedding-search.test.js` | **Update** — remove `chunkEmbeddings`/`chunkTexts` setup and assertions | Field no longer exists on `videoEntry` |
| `tests/contract/agentic-synthesis-contracts/embedding-service.test.js` | **Keep** — tests `EmbeddingService.generateEmbeddingsForChunks()` directly | Method still exists, just not called during save |
| `tests/contract/archive/EmbeddingSaveWorkflow.test.js` | **Remove** assertions on `chunkEmbeddings` | Field no longer exists; test already archived |
| `tests/unit/models/data-models.test.js` | **Check** — remove if referenced | May reference the old fields |
| `tests/contract/save-video.test.js` | **Check** — remove if referenced | May reference the old fields |

---

## Gates

1. **Code complete:** All references removed from production code ✅
2. **Tests updated:** All test files cleaned up ✅
3. **All tests pass:** `timeout 180 npm run test` — every suite green ✅ (391/391)
4. **No regressions:** `saveVideo()` still works, `findSimilar()` still works (L1 + L2 only) ✅

---

## Final Brief

**Section 1: Drop Legacy Chunk Arrays** — complete.

**What was removed:**
- `chunkEmbeddings` and `chunkTexts` fields from `videoEntry` (never populated at save time)
- `_validateChunkEmbeddings()` helper from `VideoEntryRepository`
- Pass-through of both fields in `PreviewDataTransformer.transform()`
- Chunk caching block in `getEmbeddingsWithCache()`
- Strategy 1 (multi-chunk similarity loop) from `EmbeddingStore.findSimilar()`
- `chunkTexts` lookup for matched chunk
- Chunk embeddings count from the `totalChunks` accumulator

**What was preserved (untouched):**
- `EmbeddingService.generateEmbeddingsForChunks()` — still exists, used by Section 3
- `TranscriptExtractor.generateEmbeddings()` — still exists
- `transcriptChunks` store — single source of truth
- `EmbeddingStore.searchChunks()` — reads from `transcriptChunks` store

**Production code change:** 5 files modified (`VideoEntryRepository.js`, `PreviewDataTransformer.js`, `background.js`, `EmbeddingStore.js`).

**Tests updated:** 3 files (`embedding-search.test.js` — removed chunk setup/assertions, replaced with top-level embedding; `video-entry-create-upsert.test.js` — removed method stub; `EmbeddingSaveWorkflow.test.js` — assertions rewritten).

**Verification:** Full test suite `npm run test` — 391/391 passing, all suites 100%. No regressions. `saveVideo()` and `findSimilar()` operate on L1 + L2 only.

**Ready for Section 2** (L1 summary embedding at save) — independent and can proceed in parallel per spec.

---

## Notes for Subsequent Sections

- **Section 2 (L1 embedding):** After this section, `videoEntry.embedding` will be populated at save. `findSimilar()` Strategy 2 will become functional.
- **Section 3 (Lazy L3):** `EmbeddingService.generateEmbeddingsForChunks()` is preserved for lazy chunk embedding. The `transcriptChunks` store is the correct destination.
- **Section 4 (Content-hash):** No conflict — content-hash is added to sections, not to the removed chunk arrays.
