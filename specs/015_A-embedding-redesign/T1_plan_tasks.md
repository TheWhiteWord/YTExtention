# T1 Implementation Record — Dimension Contract (P0)

## Decisions Taken

| # | Decision | Choice |
|---|----------|--------|
| 1 | TranscriptChunkRepository dim validation | **Remove entirely** — repo validates only "is Float32Array + all finite." Dim enforcement moves to service (record+warn) and store (filter to current dim). |
| 2 | EmbeddingStore null-dim behavior | **`findSimilar` throws a clear error; `search*` methods return `[]`.** |
| 3 | `validators.js` scope | **Update now** — remove 768 checks to keep validators consistent with runtime. |

## Changes Made

### T1.1 — EmbeddingService: canonical-dim getter
- `services/EmbeddingService.js` — added `static get resolvedDim() { return this._resolvedDimensions; }`.

### T1.2 — TranscriptChunkRepository: remove 768
- `models/TranscriptChunkRepository.js`:
  - `updateEmbedding` (line 280): removed `embedding.length !== 768` from guard; added all-finite loop.
  - `_validateChunk` (line 382): removed `chunk.embedding.length !== 768` branch.

### T1.3 — EmbeddingStore: replace all `=== 768`
- `services/EmbeddingStore.js`:
  - `findSimilar:61` — reads `EmbeddingService.resolvedDim`; throws if null; validates query against it.
  - `findSimilar:101` — filter uses `resolvedDim`.
  - `findSimilar:180` — Strategy 2 branch uses `resolvedDim`.
  - `searchSummaries:348` — filter uses `resolvedDim`; returns `[]` if null.
  - `searchSections:431` — filter uses `resolvedDim`; returns `[]` if null.
  - `searchChunks:524` — filter uses `resolvedDim`; returns `[]` if null.

### T1.4 — background.js: cache stats
- `background.js:112` — `getEmbeddingCacheStats` uses `(EmbeddingService.resolvedDim ?? 768) * 4`.

### T1.5 — validators.js: remove 768 (test-only)
- `models/validators.js`:
  - `validateChunk:241` — removed `chunk.embedding.length !== 768`.
  - `validateQueryContext:367` — removed `context.queryEmbedding.length !== 768`.
  - `validateVideoEntry:487` — removed `entry.embedding.length !== 768`.
  - `validateVideoEntry:519` — removed `section.embedding.length !== 768`.

### T1.6 — TranscriptExtractor.js: remove 768
- `services/TranscriptExtractor.js:142` — removed `embedding.length === 768` from condition.

### T1.7 — Test files: remove 768 assertions
- `tests/unit/services/embedding-service.test.js` — added `test_non768DimAccepted` (1536-dim gate test); added `makeNormalizedVector` helper; added test to `runAll` array.
- `tests/integration/agentic-synthesis-journeys/journey-1-save-video.test.js:108,145,172` — removed `!== 768` assertions.
- `tests/validation/t006-embedding-validation.js:23,73` — removed `!== 768` assertions.
- `tests/contract/TranscriptExtractor.test.js:233` — removed `!== 768` assertion.
- `tests/contract/archive/EmbeddingService.test.js:82` — removed `!== 768` assertion.
- `tests/contract/archive/RAGService.test.js:471` — removed `!== 768` assertion.

## Gate Test Result

```
✅ 1536-dim embedding accepted
✅ resolvedDim records 1536
```

Full suite: **390/390 passed** (Embedding Service Tests 9/9).

## Remaining 768 References (Deferred)

All remaining `=== 768` / `!== 768` references are in:
- `tests/contract/agentic-synthesis-contracts/` — tests the old multi-level embedding pipeline; deferred to T3.
- `specs/005-*`, `specs/007-*`, `specs/008-*` — old spec docs; not runtime.
- `docs/005/T006-usage-guide.md` — old doc; not runtime.
- `tests/manual/predictive-history-e2e.md` — manual test note; not runtime.

No runtime code contains hardcoded 768 references after T1.
