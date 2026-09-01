# Spec 015-B: Embedding Redesign
## Specialist Recommendations → Implementation Contract

**Source:** `specs/015_B-embedding-redesign/Brief_specialist.md`
**Status:** Draft — pending review
**Goal:** Restructure embedding generation/storage to match specialist recommendations without over-engineering.

---

## Decisions (from specialist)

| # | Decision | Rationale |
|---|----------|-----------|
| D1 | Embed L1 (summary) + L2 (sections) eagerly at save; L3 (chunks) lazily on first deep-mode access | L2 is the workhorse; L1 is cheap O(#videos) filter; L3 grows fastest (~20/hr) and is least used |
| D2 | Drop `chunkEmbeddings`/`chunkTexts` arrays from `videoEntry` — `transcriptChunks` is the single source of truth | Eliminates duplicate storage; legacy debt from earlier schema |
| D3 | Single embedding model for all levels | Unified vector space enables cross-level pooling; MV3 memory constraints |
| D4 | Keep separate storage locations per level; explicit per-feature routing (no auto-inference) | Feature intent is more predictable than query classification |
| D5 | Content-hash each embeddable unit for fine-grained staleness detection | Avoids all-or-nothing regeneration; sections can be re-embedded independently |
| D6 | Augment Connections Discovery with L1-to-L1 embedding similarity as pre-filter | Near-zero extra cost (vectors already exist); same cascade pattern as Analysis |
| D7 | Add `embedding` field to studies schema as placeholder (no pipeline work yet) | Prevents future migration; studies remain text-searchable for now |
| D8 | Embed each unique tag/category once at creation; use for dedup only (not search) | Combats fragmentation from LLM proposing near-duplicate names; cheap (vocabulary << video count) |

---

## Sections

### Section 1: Drop Legacy Chunk Arrays (D2)
**Scope:** Remove `chunkEmbeddings`/`chunkTexts` from `videoEntry`. These are a duplicate representation of `transcriptChunks` and are not part of the live save path.

**Current state:**
- `VideoEntryRepository.create()` accepts `chunkEmbeddings`/`chunkTexts` (lines 346-347)
- `VideoEntryRepository.update()` preserves them (lines 587-588)
- `PreviewDataTransformer.transform()` passes them through (lines 81-86)
- `EmbeddingStore.findSimilar()` reads them as Strategy 1 (lines 98-168) — but they're never populated at save time
- `getEmbeddingsWithCache()` in `background.js` caches them (lines 74-78)
- Tests in `embedding-search.test.js` set them on test data

**Changes:**
1. `models/VideoEntryRepository.js`:
   - Remove `chunkEmbeddings` and `chunkTexts` from `create()` input handling
   - Remove from `_validateChunkEmbeddings()` helper
   - Remove from `update()` preservation logic
2. `lib/PreviewDataTransformer.js`:
   - Remove `chunkEmbeddings`/`chunkTexts` pass-through (lines 81-86)
3. `background.js`:
   - Remove `chunkEmbeddings`/`chunkTexts` from `getEmbeddingsWithCache()` (lines 74-78)
4. `services/EmbeddingStore.js`:
   - Remove Strategy 1 (chunkEmbeddings) from `findSimilar()` (lines 98-168)
   - Remove `chunkTexts` reference in matched chunk lookup (line 168)
5. Tests:
   - Remove `chunkEmbeddings`/`chunkTexts` from `tests/integration/embedding-search.test.js`
   - Remove from `tests/contract/archive/EmbeddingSaveWorkflow.test.js` (already archived)
   - Update `tests/unit/models/data-models.test.js` if referenced

**Verification:**
- `saveVideo()` in `background.js` does NOT reference `chunkEmbeddings`/`chunkTexts` after section 7 (embedding step)
- `EmbeddingStore.findSimilar()` only uses L2 (sections) and L1 (summary)
- All existing tests pass

**Gates:** Run `timeout 180 npm run test` — all suites green.

---

### Section 2: Embed L1 Summary at Save (D1)
**Scope:** Generate and store `videoEntry.embedding` (L1) at save time. Currently NOT embedded per D0 decision, but specialist recommends keeping L1 for cheap O(#videos) library scanning.

**Current state:**
- `saveVideo()` step 7 only embeds sections (L2), not summary (L1)
- `videoEntry.embedding` is never set during save
- `EmbeddingStore.searchSummaries()` reads `videoEntry.embedding` — effectively dead code
- `EmbeddingStore.findSimilar()` Strategy 2 reads `videoEntry.embedding` — dead code

**Changes:**
1. `background.js` `saveVideo()` step 7:
   - After section embeddings succeed, also generate L1 embedding from `aiInsights.summary`
   - Store as `videoEntry.embedding` (top-level field)
   - Tag with `embeddingModel` and `embeddingDim` at video level
2. `models/VideoEntryRepository.js`:
   - Add `embedding` field to `create()` input handling (optional, nullable)
   - Add to `update()` preservation logic
3. `models/validators.js`:
   - Update `validateVideoEntry()` to accept optional `embedding` field (currently requires it — line 482)

**Verification:**
- After save, `videoEntry.embedding` is a normalized Float32Array
- `EmbeddingStore.searchSummaries()` returns results for videos with summaries
- `EmbeddingStore.findSimilar()` Strategy 2 works for L1-only videos

**Gates:** Run journey-1 save test — verify `entry.embedding` is populated.

---

### Section 3: Lazy L3 Chunk Embedding (D1)
**Scope:** Generate L3 embeddings on first deep-mode Analysis access, not at save time. Cache in `transcriptChunks` store.

**Current state:**
- `TranscriptExtractor.generateEmbeddings()` exists but is NOT called during save
- `transcriptChunks` store exists but is never populated with embeddings
- `EmbeddingStore.searchChunks()` reads from `transcriptChunks` — dead code
- Deep-mode Analysis calls `_deepRetrieval()` which uses section/chunk text but doesn't use chunk embeddings

**Changes:**
1. `services/pipelines/AnalysisPipeline.js`:
   - In `_deepRetrieval()` (or a new method), check if chunks have embeddings
   - If not, generate via `EmbeddingService.generateEmbeddingsForChunks()` 
   - Persist to `transcriptChunks` store via `TranscriptChunkRepository.saveChunks()`
2. `services/TranscriptChunkRepository.js`:
   - Ensure `saveChunks()` handles chunks with embeddings (already does)
   - Add `getChunksWithEmbeddings(videoId)` for lazy-load check
3. `services/EmbeddingStore.js`:
   - `searchChunks()` already reads from `transcriptChunks` — verify it works once chunks are populated

**Verification:**
- First deep-mode Analysis on a video populates `transcriptChunks` with embeddings
- Subsequent deep-mode calls reuse cached embeddings
- `searchChunks()` returns results with scores

**Gates:** Run AnalysisDepths test with deep mode — verify chunk embeddings created.

---

### Section 4: Content-Hash Staleness (D5)
**Scope:** Add content hash to each embeddable unit. On regeneration, only re-embed units whose text changed.

**Current state:**
- `reindexEmbeddings()` (WI2) re-embeds based on model/dim mismatch only
- No content hash stored on sections or summary
- Regeneration re-embeds all sections even if only summary prose changed

**Changes:**
1. `services/EmbeddingService.js`:
   - Add `_hashText()` (already exists) — expose as public static
   - Add `contentHash` field to section embedding metadata in `generateSectionEmbeddings()`
2. `background.js` `saveVideo()` step 7:
   - Compute `contentHash` for summary and each section at embed time
   - Store alongside embedding: `{ embedding, embeddingModel, embeddingDim, contentHash }`
3. `background.js` `regenerateAIField()`:
   - After summary regeneration, compare new hash vs stored hash
   - Only re-embed L1 if hash changed
   - For section regeneration, only re-embed sections whose `section.text` hash changed
4. `background.js` `reindexEmbeddings()`:
   - Add content-hash check alongside model/dim check
   - Skip units where text hasn't changed (even if model changed — they'll be caught by model check)

**Data shape (section):**
```javascript
{
  chapterIndex, title, text, entities, keyPoints,
  repStart, repEnd,
  embedding: Float32Array,
  embeddingModel: string,
  embeddingDim: number,
  contentHash: string  // NEW: hash of section.text
}
```

**Verification:**
- After summary-only regeneration, section embeddings are NOT re-computed
- After section text change, only that section is re-embedded
- `reindexEmbeddings()` skips unchanged units

**Gates:** Run reindex-sweep test — verify content-hash logic.

---

### Section 5: Embedding-Augmented Connections (D6)
**Scope:** Add L1-to-L1 embedding similarity as pre-filter before Jaccard/LLM analysis in Connections Discovery.

**Current state:**
- `ConnectionDiscovery.findThematicConnections()` uses Jaccard on titles + entity overlap
- No `thematic-embedding` connection type exists
- `knowledgeConnections` store exists but is populated by LLM/Jaccard only

**Changes:**
1. `services/ConnectionDiscovery.js`:
   - Add `findEmbeddingSimilarityConnections(sourceVideo, candidates)` method
   - Compute L1 dot product between source and candidates
   - Filter by threshold (e.g., 0.7, matching existing Jaccard threshold)
   - Return connections with type `thematic-embedding`
2. `services/ConnectionDiscovery.js` `discoverConnections()`:
   - Call embedding method in parallel with other strategies
   - Merge results into `allConnections`
3. `services/pipelines/ConnectionsPipeline.js`:
   - Add `thematic-embedding` to `_groupByType()` mapping
   - Display in results alongside other types

**Verification:**
- New connections of type `thematic-embedding` appear in results
- Embedding similarity pre-filter reduces LLM calls for dissimilar pairs
- Existing Jaccard/LLM connections still work

**Gates:** Run ConnectionsPipeline test — verify embedding connections present.

---

### Section 6: Studies Embedding Placeholder (D7)
**Scope:** Add `embedding` field to studies schema. No generation pipeline yet.

**Changes:**
1. `models/StudyRepository.js`:
   - Add optional `embedding: null` to study object in `create()`
   - Add to `update()` preservation
2. `models/validators.js`:
   - Add optional `embedding` field validation for studies

**Verification:**
- Studies can be created with `embedding: null`
- No breaking changes to existing study CRUD

**Gates:** Run study contract tests.

---

### Section 7: Tag/Category Vocabulary Embedding for Dedup (D8 — NEW)
**Scope:** Embed each unique tag and category once at creation time. Store embedding in `TagRepository`/`CategoryRepository`. When the LLM proposes a new tag/category name, check embedding similarity against existing vocabulary before accepting a create — if above threshold, force reuse of the existing entry.

**Problem:** As the library grows, the LLM may propose slightly different names for the same concept (e.g., "Machine Learning" vs "ML" vs "machine-learning"), causing tag/category fragmentation. Current dedup is exact (case-insensitive) match only.

**Current state:**
- `TagRepository.create()` checks `findByName()` (exact normalized match) before creating
- `CategoryRepository.create()` has same pattern
- No semantic similarity check — "ML" and "Machine Learning" are treated as different
- Tags/categories are never embedded

**Changes:**

1. `models/Tag.js`:
   - Add optional `embedding: Float32Array | null` field
   - Add `embeddingModel: string | null` field
   - Update `create()` to accept embedding fields
   - Update `toObject()` / `fromObject()` for persistence

2. `models/Category.js`:
   - Same as Tag: add `embedding` and `embeddingModel` fields

3. `models/TagRepository.js`:
   - In `create()`: after exact-match miss, compute embedding for proposed name
   - Query existing tags with embeddings (getAll, filter those with embedding)
   - Compute cosine similarity against existing vocabulary
   - If max similarity > threshold (e.g., 0.85), return existing tag instead of creating
   - If no match, create new tag with its embedding stored
   - Add `getAllWithEmbeddings()` helper

4. `models/CategoryRepository.js`:
   - Same pattern as TagRepository

5. `background.js` `saveVideo()` step 7:
   - After category/tags are resolved, ensure they have embeddings
   - If LLM proposed a new category/tag, the repository's embedding dedup handles it

6. `models/validators.js`:
   - Add optional `embedding` field validation for tags and categories

**Data shape (tag):**
```javascript
{
  tagId, name, normalizedName,
  relatedTags, synonyms,
  usageCount, createdBy, createdAt, lastUsed,
  embedding: Float32Array | null,  // NEW: embedded once at creation
  embeddingModel: string | null     // NEW: model that produced embedding
}
```

**Threshold:** Start with 0.85 (high — only force-reuse for near-duplicates). Tune based on spot-checking.

**Scope note:** This is **NOT** for search. The embedding is used ONLY at creation time for dedup. Tag/category search remains text-based (exact match or prefix).

**Verification:**
- Creating "Machine Learning" after "ML" exists (with embedding above threshold) returns existing "ML" tag
- Creating "Cooking" after "Machine Learning" exists (below threshold) creates new tag
- All existing tags without embeddings still work (embedding is optional/nullable)
- `getAllWithEmbeddings()` returns only tags with embeddings populated

**Gates:** Run tag/category contract tests — verify dedup works.

---

## Implementation Order (Gated)

```
Section 1 (Drop legacy arrays)
    ↓ gate: all tests pass
Section 2 (L1 summary embedding)
    ↓ gate: journey-1 save test shows entry.embedding populated
Section 3 (Lazy L3 chunks)
    ↓ gate: AnalysisDepths deep mode creates chunk embeddings
Section 4 (Content-hash staleness)
    ↓ gate: reindex-sweep respects content hash
Section 5 (Embedding connections)
    ↓ gate: ConnectionsPipeline returns thematic-embedding
Section 6 (Studies placeholder)
    ↓ gate: study tests pass
Section 7 (Tag/Category dedup)
    ↓ gate: tag/category dedup tests pass
```

Sections 1 and 2 can be done in parallel (independent changes).
Section 3 depends on Section 1 (removes conflicting chunk paths).
Section 4 depends on Section 2 (adds hash to L1).
Section 5 depends on Section 2 (uses L1 embeddings).
Section 6 is independent.
Section 7 depends on Section 2 (uses single model pattern from D3).

---

## Open Questions (Resolved)

### 1. L1 embedding at save — **CONFIRMED: embed at save**
The specialist goes further than "acceptable" — this is **necessary** for L1 to do its job. The whole value of L1 as a broad candidate filter is that it's already computed for every video before query time. Lazy generation would either:
- Return incomplete results on first search (new videos missing from L1 index), or
- Require synchronous embedding backlog at query time, defeating the "fast first-pass" purpose and risking the <100ms cached-query target

Save-time is already a multi-step async pipeline; one more embedding call is noise.

**Decision:** Embed L1 at save. No lazy option.

### 2. Hash algorithm — **CONFIRMED: keep 32-bit, with usage check**
For pure "did this text change" detection at personal-library scale, 32-bit is fine — tens of thousands of comparisons before collision probability matters, and the failure mode (silently skipping a needed re-embed) just means temporarily stale search content, not data loss.

**Specialist's check:** Confirm `_hashText()` is used ONLY for change detection, not as a cross-record identity key (e.g., matching identical key-points across sections to avoid re-embedding duplicates).

**Current usage check:**
- `EmbeddingService.js` line 105: cache key for in-memory LRU embedding cache
- `EmbeddingServiceCaching.test.js`: test assertions only

**Decision:** Currently NOT used as cross-record identity key. Safe to use for content-hash staleness. If future use requires cross-record dedup, upgrade to SHA-256 at that time.

### 3. Lazy L3 trigger — **CONFIRMED: scope to narrowed candidates + add in-flight cache**
Putting lazy generation inside `searchChunks()` is the right encapsulation. Two scoping rules:

1. **Expect narrowed candidates:** Method contract: "expects to be called against an already-narrowed candidate set, not the full library." Analysis Mode already calls it per-relevant-video, not globally.
2. **In-flight request cache:** Add a promise map keyed by `videoId` so two concurrent calls for the same not-yet-embedded video don't kick off duplicate embedding work.

**Decision:** Lazy generation inside `searchChunks()`, scoped to passed candidates, with per-videoId promise cache.

### 4. Connections threshold — **CONFIRMED: 0.7 as starting point, spot-check before production**
0.7 is a reasonable anchor, but Jaccard threshold doesn't directly transfer to embedding cosine similarity (distributions differ). Embedding similarity often runs higher than intuition (loosely-related content can land 0.6-0.7).

**Action:** Spot-check L1-similarity pairs surfaced at 0.7 against 20-30 examples, eyeball false-positive rate before wiring as production cutoff. Cheap since no new embedding cost — just comparing existing vectors.

**Decision:** Start at 0.7, validate with spot-check, tune if needed.

### 5. `repStart`/`repEnd` — **CONFIRMED: keep as-is**
Neither alternative is better:

- **Chapter timestamps** are coarser by design — sections exist for sub-chapter granularity. Falling back would regress deep-link to "jump to the right 10-minute chapter" instead of "jump to the right 30-second moment."
- **Frame-precise transcript scanning** is fragile — section `text` is LLM-paraphrased (topic + key_points + entities), not verbatim transcript, so exact/substring matching against transcript segments will frequently fail. Real precision requires a second similarity pass per segment — which is exactly the chunk-level embedding cost we just made lazy, done eagerly per-query. Step backward on cost and design.

~30s accuracy is fine — in the same ballpark as YouTube's own caption-search jump precision. Users tolerate landing slightly off and scrubbing. Mitigated further by `_sliceTranscript()` returning the verbatim transcript window alongside the match, so users see the actual quoted text and can visually confirm they're in the right spot.

**Nit:** `repEnd` is really "start of the next section," not "end of this section's content" — there could be a brief transition/tangent between them. Worth a code comment so future readers don't assume `repEnd` is precisely where *this* topic's content stops.

**Decision:** Keep as-is. Add clarifying comment on `repEnd` semantics.

---

## Test Impact

| Section | Tests to update | Tests to remove |
|---------|-----------------|-----------------|
| 1 | `embedding-search.test.js` (remove chunkEmbeddings references) | `archive/EmbeddingSaveWorkflow.test.js` (already archived) |
| 2 | `journey-1-save-video.test.js` (assert entry.embedding) | — |
| 3 | `AnalysisDepths.test.js` (verify chunk embeddings) | — |
| 4 | `reindex-sweep.test.js` (add content-hash cases) | — |
| 5 | `ConnectionsPipeline.test.js` (assert thematic-embedding) | — |
| 6 | `study-repository.test.js` (optional field) | — |
| 7 | `tag-repository.test.js`, `category-repository.test.js` (dedup logic) | — |

---

## Files Touched

| File | Sections |
|------|----------|
| `models/VideoEntryRepository.js` | 1, 2 |
| `models/Tag.js` | 7 |
| `models/Category.js` | 7 |
| `models/TagRepository.js` | 7 |
| `models/CategoryRepository.js` | 7 |
| `models/validators.js` | 2, 6, 7 |
| `lib/PreviewDataTransformer.js` | 1 |
| `background.js` | 1, 2, 4 |
| `services/EmbeddingStore.js` | 1 |
| `services/EmbeddingService.js` | 4, 7 |
| `services/TranscriptChunkRepository.js` | 3 |
| `services/pipelines/AnalysisPipeline.js` | 3 |
| `services/ConnectionDiscovery.js` | 5 |
| `services/pipelines/ConnectionsPipeline.js` | 5 |
| `models/StudyRepository.js` | 6 |
| Various tests | All |
