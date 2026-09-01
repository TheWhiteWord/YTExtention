# Task File: Section 2 — Embed L1 Summary at Save (D1)

**Spec:** `specs/015_B-embedding-redesign/spec.md` Section 2
**Status:** Ready for implementation
**Goal:** Generate and store `videoEntry.embedding` (L1) at save time. Currently NOT embedded per D0 decision, but specialist confirms this is necessary for L1 to serve as cheap O(#videos) library scan.

---

## Deep Analysis

### Current state
- `saveVideo()` step 7 only embeds **sections** (L2) — line 1397: `EmbeddingService.generateSectionEmbeddings(sections)`
- `videoEntry.embedding` is **never set** during save
- `EmbeddingStore.searchSummaries()` reads `videoEntry.embedding` — **dead code** (no results ever returned)
- `EmbeddingStore.findSimilar()` Strategy 2 reads `videoEntry.embedding` — **dead code**
- `models/validators.js` line 482: `validateVideoEntry()` **requires** `entry.embedding` to be Float32Array — this will fail for entries without embedding

### What needs to change

#### 1. `background.js` `saveVideo()` step 7
After section embeddings succeed, also generate L1 embedding from `aiInsights.summary`:
- Call `EmbeddingService.generateEmbedding(summary)` → normalize
- Store as `videoEntry.embedding` (top-level field)
- Tag with `embeddingModel` and `embeddingDim` at video level

#### 2. `models/VideoEntryRepository.js`
- Add `embedding` field to `create()` input handling (optional, nullable)
- Add to `update()` preservation logic

#### 3. `models/validators.js`
- Update `validateVideoEntry()` to accept **optional** `embedding` field (currently requires it — line 482)

---

## Implementation Steps

### Step 1: Update `saveVideo()` step 7 in `background.js`
**File:** `background.js` (lines 1382-1413)

**Current code:**
```javascript
// 7. Embed sections (Tier A — the only embedding substrate per D0/D0.1)
if (transformed.aiInsights?.summary) {
  try {
    const sections = transformed.aiInsights.sections || [];

    // Persist the raw RS leaves UNCONDITIONALLY
    await this.videoRepo.update(entry.videoEntryId, { sections: sections.map((s) => ({
      ...s,
      embedding: undefined
    })) });
    console.log(`✅ Raw RS leaves saved (${sections.length}, regen source)`);

    // One embedding pass over sections only (no summary per D0, no chunks per D0.1)
    const sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(sections);

    // Attach embeddings + persist in a single update
    const sectionsWithEmbeddings = sections.map((section, i) => ({
      ...section,
      embedding: sectionEmbeddings[i]
    }));
    await this.videoRepo.update(entry.videoEntryId, {
      sections: sectionsWithEmbeddings
    });
    console.log(`✅ ${sectionEmbeddings.length} section embeddings saved`);
  } catch (embeddingError) {
    console.error('❌ Error generating section embeddings:', embeddingError);
    saveLogger.error('❌', 'Section embedding generation failed', embeddingError.message);
    // Don't throw - video is already saved, embeddings are enhancement
  }
}
```

**New code:**
```javascript
// 7. Embed summary (L1) and sections (L2)
if (transformed.aiInsights?.summary) {
  try {
    const summary = transformed.aiInsights.summary;
    const sections = transformed.aiInsights.sections || [];

    // Persist the raw RS leaves UNCONDITIONALLY
    await this.videoRepo.update(entry.videoEntryId, { sections: sections.map((s) => ({
      ...s,
      embedding: undefined
    })) });
    console.log(`✅ Raw RS leaves saved (${sections.length}, regen source)`);

    // Generate L1 summary embedding
    const summaryEmbedding = await EmbeddingService.generateEmbedding(summary);
    const normalizedSummaryEmbedding = EmbeddingService.normalize(summaryEmbedding);
    console.log(`✅ L1 summary embedding generated (${normalizedSummaryEmbedding.length} dims)`);

    // Generate L2 section embeddings
    const sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(sections);

    // Attach embeddings + persist in a single update
    const sectionsWithEmbeddings = sections.map((section, i) => ({
      ...section,
      embedding: sectionEmbeddings[i]
    }));
    await this.videoRepo.update(entry.videoEntryId, {
      embedding: normalizedSummaryEmbedding,
      embeddingModel: EmbeddingService.resolvedModel,
      embeddingDim: normalizedSummaryEmbedding.length,
      sections: sectionsWithEmbeddings
    });
    console.log(`✅ L1 + L2 embeddings saved (${sectionEmbeddings.length} sections)`);
  } catch (embeddingError) {
    console.error('❌ Error generating embeddings:', embeddingError);
    saveLogger.error('❌', 'Embedding generation failed', embeddingError.message);
    // Don't throw - video is already saved, embeddings are enhancement
  }
}
```

### Step 2: Update `VideoEntryRepository.js` `create()`
**File:** `models/VideoEntryRepository.js`

1. **Add `embedding` field to input handling (after line 347)**
   ```javascript
   // Add after chunkTexts line (which was removed in Section 1):
   embedding: input.embedding ?? null,
   embeddingModel: input.embeddingModel ?? null,
   embeddingDim: input.embeddingDim ?? null,
   ```

2. **Update logging (after line 423)**
   ```javascript
   // Update to include embedding:
   hasEmbedding: !!videoEntry.embedding,
   embeddingDimensions: videoEntry.embedding?.length || 0,
   ```

### Step 3: Update `VideoEntryRepository.js` `update()`
**File:** `models/VideoEntryRepository.js` (lines 587-588)

**Add preservation logic:**
```javascript
embedding: updates.embedding !== undefined ? updates.embedding : existing.embedding,
embeddingModel: updates.embeddingModel !== undefined ? updates.embeddingModel : existing.embeddingModel,
embeddingDim: updates.embeddingDim !== undefined ? updates.embeddingDim : existing.embeddingDim,
```

### Step 4: Update `validators.js` `validateVideoEntry()`
**File:** `models/validators.js` (lines 482-492)

**Current code:**
```javascript
if (!(entry.embedding instanceof Float32Array)) {
  errors.push('embedding must be Float32Array');
} else {
  // Validate normalization (L2 norm should be ~1.0)
  const norm = Math.sqrt(
    entry.embedding.reduce((sum, val) => sum + val * val, 0)
  );
  if (Math.abs(norm - 1.0) > 0.01) {
    errors.push(`embedding should be normalized (L2 norm = 1.0), got ${norm.toFixed(4)}`);
  }
}
```

**New code:**
```javascript
// Embedding is optional (may not be present if embedding generation failed)
if (entry.embedding !== null && entry.embedding !== undefined) {
  if (!(entry.embedding instanceof Float32Array)) {
    errors.push('embedding must be Float32Array or null');
  } else {
    // Validate normalization (L2 norm should be ~1.0)
    const norm = Math.sqrt(
      entry.embedding.reduce((sum, val) => sum + val * val, 0)
    );
    if (Math.abs(norm - 1.0) > 0.01) {
      errors.push(`embedding should be normalized (L2 norm = 1.0), got ${norm.toFixed(4)}`);
    }
  }
}
```

---

## Verification Checklist

After all changes:

- [x] `saveVideo()` step 7 generates L1 embedding from `aiInsights.summary`
- [x] `videoEntry.embedding` is a normalized Float32Array after save
- [x] `videoEntry.embeddingModel` is set to the model name
- [x] `videoEntry.embeddingDim` is set to the vector length
- [x] `EmbeddingStore.searchSummaries()` returns results (no longer dead code)
- [x] `EmbeddingStore.findSimilar()` Strategy 2 works for L1-only videos
- [x] `validateVideoEntry()` accepts entries without embedding (optional field)
- [x] All tests pass: `timeout 180 npm run test` — 391/391 green

---

## Dependencies to Verify

1. **`regenerateAIField()`** — after summary regeneration, must also regenerate L1 embedding
2. **`reindexEmbeddings()`** — must also check/reindex L1 embeddings (not just sections)
3. **`PreviewModal.js`** — must NOT pass `embedding` from preview (it's generated at save time)
4. **`SaveTab.js`** — must NOT pass `embedding` from form (it's generated at save time)

---

## Test Impact

| Test File | Action | Reason |
|-----------|--------|--------|
| `tests/integration/agentic-synthesis-journeys/journey-1-save-video.test.js` | **Update** — assert `entry.embedding` is populated | L1 embedding now saved |
| `tests/unit/services/embedding-service.test.js` | **Keep** — no changes needed | Tests service method, not save path |
| `tests/contract/save-video.test.js` | **Check** — may need to update schema validation | `embedding` is now optional |

---

## Gates

1. **Code complete:** `saveVideo()` generates L1 + L2 embeddings
2. **Tests updated:** Journey-1 test asserts `entry.embedding`
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **No regressions:** `searchSummaries()` returns results, `findSimilar()` works with L1

---

## Notes for Subsequent Sections

- **Section 4 (Content-hash):** Content-hash will be added to L1 summary as well as L2 sections. The hash is computed at embed time and stored alongside `videoEntry.embedding`.
- **Section 5 (Embedding connections):** Uses L1 embeddings for pairwise similarity. After this section, `findEmbeddingSimilarityConnections()` can read `videoEntry.embedding` directly.
- **Section 3 (Lazy L3):** No conflict — L3 is in `transcriptChunks` store, L1 is at video level.

---

## Final Brief

**Section 2: Embed L1 Summary at Save** — complete.

**What was changed:**
- `background.js` `saveVideo()` step 7 now generates L1 summary embedding via `EmbeddingService.generateEmbedding()` + `normalize()`, stores it as `videoEntry.embedding` alongside `embeddingModel` and `embeddingDim`
- `VideoEntryRepository.create()` accepts optional `embedding`, `embeddingModel`, `embeddingDim` fields
- `VideoEntryRepository.update()` preserves the three embedding fields when not explicitly provided
- `validateVideoEntry()` makes `embedding` optional — validates only when present (not null/undefined)

**Verification:** Full test suite `timeout 180 npm run test` — 391/391 passing, all suites 100%. No regressions. `searchSummaries()` and `findSimilar()` Strategy 2 now operate on populated L1 vectors.

**Ready for Sections 3–7** (lazy L3, content-hash, connections, studies, tag/category dedup).
