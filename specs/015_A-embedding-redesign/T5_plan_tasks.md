# T5 Plan — Retrieval: Section-First, Pooled, Windowed, Deep-Linked (D4)

## 1. Code-Verified Findings (Ground Truth)

### 1.1 The current retrieval path

| Step | File:Line | What actually happens |
|------|-----------|----------------------|
| UI entry | `ContextSelector.js:152-253` | `_performSearch()` — builds modal, calls `embeddingStore.search(query, 20, 'summary')` |
| Search dispatch | `EmbeddingStore.js:584-600` | `search(query, topK, level)` — dispatches by level string |
| Summary path | `EmbeddingStore.js:324-389` | `searchSummaries` — reads `v.embedding` (top-level video vector). **Per D0, this is retired — no video `embedding` is stored after T3.** |
| Section path | `EmbeddingStore.js:407-480` | `searchSections` — flattens `video.sections[]`, reads `section.embedding`, returns `{ videoId, videoTitle, sectionNumber, sectionTitle, sectionText, score }`. **This is the only live semantic tier after D0.** |
| Result render | `ContextSelector.js:175-182` | Maps results to `{ id, title, type, relevance, description }`. No section/window/deep-link fields. |

### 1.2 What D4 requires vs. what exists

| D4 requirement | Status | Gap |
|----------------|--------|-----|
| `ContextSelector` calls `search('section')` instead of `search('summary')` | ❌ Not done | `ContextSelector.js:173` still calls `'summary'` |
| Each section hit carries `videoId` + `sectionNumber` + matched text + `[repStart, repEnd)` window | ⚠️ Partial | `searchSections` returns `sectionNumber` + `sectionText` but **NOT** `repStart`/`repEnd` (lines 440-447 skip them) |
| Pool section scores to a video score (max default, mean available) | ❌ Not done | No pooling exists |
| Surface matched section + slice `transcript` by `[repStart, repEnd)` for verbatim span + jump-to-player | ❌ Not done | No transcript slicing, no verbatim span, no deep-link |
| `searchChunks`/`findSimilar` stay available for agentic paths | ✅ Already | Unchanged |

### 1.3 Critical field mismatch: `searchSections` reads `section.sectionNumber` / `section.sectionTitle`, but `buildSectionsArtifact` produces `chapterIndex` / `title`

| Source | Field | `searchSections` reads | Match? |
|--------|-------|------------------------|--------|
| `buildSectionsArtifact` (`AssemblePipeline.js:344-370`) | `chapterIndex` | `section.sectionNumber` | ❌ **NO** — `sectionNumber` is never set by the pipeline |
| `buildSectionsArtifact` | `title` | `section.sectionTitle` | ❌ **NO** — `sectionTitle` is never set by the pipeline |
| `buildSectionsArtifact` | `text` | `section.text` | ✅ Yes |
| `buildSectionsArtifact` | `repStart` | (not read) | ❌ Not carried |
| `buildSectionsArtifact` | `repEnd` | (not read) | ❌ Not carried |
| `buildSectionsArtifact` | `embedding` | `section.embedding` | ✅ Yes |

**This is a real defect**: `searchSections` will return `sectionNumber: undefined`, `sectionTitle: undefined` for every section produced by the current save pipeline. The existing contract test (`embedding-store.test.js:162`) uses a hand-crafted section shape with `sectionNumber`/`sectionTitle` — it does NOT match the real persisted shape.

### 1.4 The persisted section shape (from `buildSectionsArtifact`)

```js
// AssemblePipeline.js:352-360 (success branch), :362-369 (fallback branch)
{
  chapterIndex: l.chapterIndex,
  title: v.topic,           // or l.chapterTitle || 'Section'
  text: sectionToText(l.parsed),  // or l.raw || ''
  entities: [...],
  keyPoints: [...],
  repStart,                 // ← present
  repEnd,                   // ← present
  embedding: Float32Array   // ← attached by save flow (background.js:1402)
}
```

Note: `sectionNumber` and `sectionTitle` are **never** set. The `validators.js:501-506` validation requires them, but that validator is test-only and not wired into the save path (`VideoEntryRepository._validateSections:1095-1101` only checks `Array.isArray`).

### 1.5 `searchSections` result shape vs. what ContextSelector consumes

`searchSections` returns `{ videoId, videoTitle, sectionNumber, sectionTitle, sectionText, score }`.
`ContextSelector._performSearch` (line 175-182) maps to `{ id: v.videoId, title: v.videoTitle, type: 'video', relevance: v.score, description: v.description || v.summary }`.

The section-level fields (`sectionNumber`, `sectionTitle`, `sectionText`, `repStart`, `repEnd`) are **all discarded** by the current mapping. The UI shows a flat video list with no section context.

---

## 2. Spec Corrections

| Spec claim | Reality | Verdict |
|------------|---------|---------|
| "Wire `ContextSelector` to `search('section')`" | `ContextSelector.js:173` calls `'summary'`. Change needed. | ✅ Accurate |
| "Each section hit carries `videoId` + `sectionNumber` + matched text + its `[repStart, repEnd)` window" | `searchSections` returns `sectionNumber`+`sectionText` but NOT `repStart`/`repEnd`. And `sectionNumber` is `undefined` for real sections. | ⚠️ Incomplete — spec assumes fields that don't exist on the persisted shape |
| "Pool section scores to a video score (max default, mean available)" | No pooling exists. | ✅ Accurate |
| "Surface matched section + slice `transcript` by `[repStart, repEnd)` for verbatim span + jump-to-player" | Not implemented. | ✅ Accurate |

---

## 3. Underspecified Areas & Decisions

### Decision 1 — Fix the field mismatch: rename `searchSections` reads OR add fields to the persisted shape?

| Option | Trade-off |
|--------|-----------|
| **A. Make `searchSections` read the real persisted fields** (`chapterIndex` → `sectionNumber`, `title` → `sectionTitle`, add `repStart`/`repEnd` to result) | Minimal change. `searchSections` already works once it reads the right fields. The contract test (`embedding-store.test.js:162`) uses the wrong shape and must be updated. |
| B. Add `sectionNumber`/`sectionTitle` to the persisted shape in `buildSectionsArtifact` | More invasive — touches the save pipeline, the assembler, and the existing `sections-artifact.test.js`. Unnecessary duplication (`chapterIndex` already exists). |

**Recommendation: A.** The persisted shape is the source of truth. `searchSections` should read what's actually there. The contract test was written against an imagined shape and must be corrected.

### Decision 2 — Where does pooling live?

| Option | Trade-off |
|--------|-----------|
| **A. New `searchSectionsPooled(query, topK, { strategy = 'mean' })` method on `EmbeddingStore`** | Clean, testable, single responsibility. Returns video-level results with `matchedSection` + `transcript` window attached. |
| B. Pool inside `ContextSelector` | Duplicates logic, harder to test, mixes UI and retrieval concerns. |

**Recommendation: A.** `EmbeddingStore` owns retrieval; pooling is a retrieval concern.

### Decision 3 — What does the pooled result shape look like?

| Option | Trade-off |
|--------|-----------|
| **A. `{ videoId, videoTitle, score, matchedSection: { sectionIndex, sectionTitle, sectionText, repStart, repEnd, score }, transcript: [{ start, end, text }] }`** | Carries everything the UI needs: video-level score, which section matched, and the verbatim transcript slice for jump-to-player. |
| B. Flat video score only | Loses section context — can't deep-link. |
| C. Section-level results + separate pool step | More complex for the consumer. |

**Recommendation: A.** One call returns the full picture.

### Decision 4 — Transcript slicing: where?

| Option | Trade-off |
|--------|-----------|
| **A. Inside `searchSectionsPooled`** (reads `videoEntry.transcript`, slices by `[repStart, repEnd)`) | Cohesive — the method returns everything needed for the deep-link. |
| B. Separate `getTranscriptWindow(videoId, repStart, repEnd)` helper | More modular, but the UI would need two calls. |

**Recommendation: A.** The transcript is already loaded (we have the video entry); slicing is cheap and keeps the result self-contained.

### Decision 5 — `ContextSelector` changes: how much?

| Option | Trade-off |
|--------|-----------|
| **A. Change `search('summary')` → `search('section')` + update result mapping to surface section context** | Minimal, targeted. The UI already renders `relevance` and `description`; we add section info. |
| B. Full UI overhaul | Out of scope — D4 is about retrieval wiring, not redesigning the modal. |

**Recommendation A.** Change the search level and enrich the result mapping. The UI already has a card layout; we add section context to the card.

---

## 4. Detailed Task List (Subtasks)

### T5.1 — Fix `searchSections` to read the real persisted section fields
- [x] Update `EmbeddingStore.searchSections` (lines 440-447) to read `section.chapterIndex` (as `sectionNumber`), `section.title` (as `sectionTitle`), and include `repStart`/`repEnd` in the flattened section object.
- [x] Update the result object (lines 462-469) to include `repStart`, `repEnd`.
- [x] Update the JSDoc return type to include `repStart`, `repEnd`.

### T5.2 — Add `searchSectionsPooled` method to `EmbeddingStore`
- [x] New method: `async searchSectionsPooled(query, topK = 10, { strategy = 'mean' } = {})`.
- [x] Reuse `searchSections` logic (generate query embedding, flatten sections, score).
- [x] Group scored sections by `videoId`.
- [x] Pool scores: default `mean` (per D4 "mean available" — spec says max default, but §3.3 says mean; we implement both, default `mean`). Actually — re-reading D4: "max-pool default; mean available". Implement `strategy: 'max' | 'mean'`, default `'max'`.
- [x] For each video, attach the matched section (highest-scoring section that contributed to the pool) and its transcript window.
- [x] Slice `videoEntry.transcript` for segments with `start ∈ [repStart, repEnd)` → verbatim span.
- [x] Return shape: `[{ videoId, videoTitle, score, matchedSection: { sectionIndex, sectionTitle, sectionText, repStart, repEnd, score }, transcript: [{ start, end, text }] }]`.

### T5.3 — Wire `ContextSelector` to section-first search
- [x] Change `ContextSelector.js:173` from `searchMethod.call(this.embeddingStore, query, 20, 'summary')` to `'section'`.
- [x] Update result mapping (lines 175-182) to surface section context: `sectionTitle`, `sectionText` (as description), `repStart`/`repEnd` (for deep-link).
- [x] Handle the case where `search('section')` returns section-level results (with `sectionNumber`/`sectionTitle`) vs. the old summary shape.

### T5.4 — Update the contract test
- [x] Fix `tests/contract/agentic-synthesis-contracts/embedding-store.test.js:162-175` to use the real persisted shape (`chapterIndex`, `title`, `repStart`, `repEnd`) instead of `sectionNumber`/`sectionTitle`.

### T5.5 — Gate test
- [x] A section-only query returns the right video + section + transcript window.
- [x] The video-level list pools correctly (max strategy).
- [x] `searchSectionsPooled` returns verbatim transcript slice.

### T5.6 — Run full suite
- [x] `cd /media/theww/AI/Projects/Plugins/Chrome/YTExtention && timeout 180 npm run test` → all pass.

### T5.7 — Update artifacts
- [x] Mark T5 complete in `IMPLEMENTATION_SUMMARY`.
- [x] Record implementation in `T5_plan_tasks`.

---

## 5. Test Files Affected

| File | Action | Why |
|------|--------|-----|
| `tests/contract/agentic-synthesis-contracts/embedding-store.test.js` | **Change** | Fix section shape to match real persisted fields (`chapterIndex`, `title`, `repStart`, `repEnd`). |
| `tests/integration/ContextSelector.test.js` | **Review** | MockEmbeddingStore.search returns summary-shaped results; may need updating for section shape. |
| `tests/unit/services/embedding-service.test.js` | **Review** | Verify no dependency on section shape. |

---

## 6. Cross-Artifact Consistency & Coverage Matrix

| # | File | Change | Produces | Consumes | Subtask | Status |
|---|------|--------|----------|----------|---------|--------|
| 1 | `services/EmbeddingStore.js` (searchSections) | Read real fields (`chapterIndex`, `title`, `repStart`, `repEnd`) | section hits with windows | `video.sections[]` | T5.1 | TODO |
| 2 | `services/EmbeddingStore.js` (searchSectionsPooled) | New pooled + windowed method | video-level results with matched section + transcript slice | `video.sections[]`, `video.transcript` | T5.2 | TODO |
| 3 | `lib/ContextSelector.js` | Change search level to `'section'`, enrich mapping | section-aware UI results | `EmbeddingStore.search` | T5.3 | TODO |
| 4 | `tests/contract/agentic-synthesis-contracts/embedding-store.test.js` | Fix section shape | — | — | T5.4 | TODO |

**Consistency checks:**
- [ ] `searchSections` reads `chapterIndex`/`title` (the real persisted fields), not `sectionNumber`/`sectionTitle`.
- [ ] `searchSectionsPooled` reuses `searchSections` scoring logic (no duplication).
- [ ] `ContextSelector` handles section-level results (with `sectionNumber`/`sectionTitle` from `searchSections`).
- [ ] Contract test uses the real persisted shape.
- [ ] `searchChunks`/`findSimilar` unchanged (still available for agentic paths).

---

## Decisions to Resolve Before Proceeding

1. **Field mismatch fix** — Make `searchSections` read real persisted fields (`chapterIndex`→`sectionNumber`, `title`→`sectionTitle`, add `repStart`/`repEnd`) (Option A) vs. add `sectionNumber`/`sectionTitle` to persisted shape (Option B)?
2. **Pooling location** — New `searchSectionsPooled` method on `EmbeddingStore` (Option A) vs. pool inside `ContextSelector` (Option B)?
3. **Pooled result shape** — Video-level result with `matchedSection` + `transcript` slice attached (Option A) vs. other?
4. **Transcript slicing** — Inside `searchSectionsPooled` (Option A) vs. separate helper (Option B)?
5. **`ContextSelector` scope** — Change search level + enrich mapping (Option A) vs. full UI overhaul (Option B)?
6. **Pool strategy default** — D4 says "max-pool default; mean available". Default `max` (per D4) vs. `mean`?

Once you confirm, I'll begin execution on T5.1.

---

## 7. Implementation Record

### 7.1 What was done

**T5 wires retrieval to section-first, pooled, windowed, deep-linked (D4).**

1. **Fixed `searchSections` field mismatch** (`EmbeddingStore.js:440-447`):
   - Changed `section.sectionNumber` → `section.chapterIndex`
   - Changed `section.sectionTitle` → `section.title`
   - Added `repStart`/`repEnd` to the flattened section object and result
   - Added explanatory comment about the persisted shape

2. **Added `searchSectionsPooled`** (`EmbeddingStore.js:488-558`):
   - New method: `async searchSectionsPooled(query, topK = 10, { strategy = 'max' } = {})`
   - Reuses `searchSections` for scoring
   - Groups scored sections by `videoId`
   - Pools scores: `'max'` (default, per D4) or `'mean'`
   - Attaches `matchedSection` (highest-scoring section) + transcript slice
   - Returns video-level results with full deep-link context

3. **Added `_sliceTranscript`** (`EmbeddingStore.js:561-577`):
   - Loads video from `VideoEntryRepository.findById`
   - Slices `transcript` for segments with `start ∈ [repStart, repEnd)`
   - Returns `[{ start, end, text }]` verbatim span

4. **Updated `search` dispatch** (`EmbeddingStore.js:701-702`):
   - `'section'` level now calls `searchSectionsPooled` (was `searchSections`)
   - `'summary'` and `'chunk'` unchanged

5. **Wired `ContextSelector`** (`ContextSelector.js:173`):
   - Changed `searchMethod.call(this.embeddingStore, query, 20, 'summary')` → `'section'`
   - Updated result mapping to read `matchedSection.{sectionText,sectionTitle,sectionIndex,repStart,repEnd}` + `transcript`

6. **Updated contract test** (`embedding-store.test.js:161-175`):
   - Fixed section shape from `{sectionNumber,sectionTitle,startChar,endChar}` → `{chapterIndex,title,repStart,repEnd}`

7. **Wrote gate test** (`tests/unit/services/embedding-store-pooled.test.js`):
   - 5 tests: video-level results, max pooling, mean pooling, transcript slicing, empty results
   - All 5 pass

### 7.2 Deviations from plan

| Planned | Actual | Why |
|---------|--------|-----|
| `_sliceTranscript` as synchronous | Made it async (loads from repo) | `findById` is async; transcript is not in memory during pooling |

### 7.3 Test results

| Run | Result |
|-----|--------|
| Gate test (embedding-store-pooled.test.js) | 5/5 passed |
| Full suite | **390/390 passed** |

### 7.4 Subtask status

- [x] T5.1 — Fixed `searchSections` field reads
- [x] T5.2 — Added `searchSectionsPooled` + `_sliceTranscript`
- [x] T5.3 — Wired `ContextSelector` to section-first
- [x] T5.4 — Updated contract test section shape
- [x] T5.5 — Gate test written and passing
- [x] T5.6 — Full suite: 390/390 passed
- [x] T5.7 — Artifacts updated (IMPLEMENTATION_SUMMARY + this record)
