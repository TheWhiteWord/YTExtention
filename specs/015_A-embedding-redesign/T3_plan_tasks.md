# T3 Plan — Unified Section-Embedding Pipeline + Save Sequencing (D2/D3)

## 1. Code-Verified Findings (Ground Truth)

| File | Line | What's actually there |
|------|------|----------------------|
| `EmbeddingService.js` | 310 | `generateMultiLevelEmbeddings` — embeds summary + sections + chunks. Returns `{summaryEmbedding, sectionEmbeddings, chunkEmbeddings}`. |
| `background.js` | 1398–1474 | Save-flow multi-level block: persists RS leaves, calls `generateMultiLevelEmbeddings`, attaches section embeddings, updates chunks. |
| `background.js` | 1851–1878 | Second `generateMultiLevelEmbeddings` call in `processVideoWithAI` — same pattern. |
| `background.js` | 1498 | `saveTranscriptChunks` — chunks transcript, embeds each chunk, persists to `transcriptChunks` store. |
| `SaveTab.js` | 442 | Preview embed: `EmbeddingService.generateEmbedding(summary)` → `aiInsights.embedding`. |
| `PreviewDataTransformer.js` | 138 | Passes `aiInsights.embedding` through to repository input. |
| `VideoEntryRepository.js` | 340, 590 | `embedding` field on entry — persisted from `aiInsights.embedding`. |
| `VideoEntryRepository.js` | 595 | `sections` field — persisted with embeddings attached. |

## 2. Spec Corrections

| Spec claim | Reality |
|------------|---------|
| "Summary embedding is computed then discarded" | Confirmed — `generateMultiLevelEmbeddings` returns `summaryEmbedding` but save-flow only stores `sections`. |
| "Double chunk embedding" | Confirmed — `saveTranscriptChunks:1577` embeds, then `background.js:1450` re-embeds via multi-level pass. |
| "Remove SaveTab.js:442 preview embed" | Confirmed — this is the only place `videoEntry.embedding` gets populated in the save path. |

## 3. Underspecified Areas & Decisions

### Decision 1 — What replaces `generateMultiLevelEmbeddings`?

| Option | Trade-off |
|--------|-----------|
| **A. New `generateSectionEmbeddings(sections)` method** — takes `[{text}]`, returns `[Float32Array]`. | Clean, testable, single responsibility. Old method deleted. |
| B. Inline section embedding in save flow. | Duplicates logic across 2 call sites. |
| C. Keep `generateMultiLevelEmbeddings` but only use section part. | Dead code (summary + chunk paths). |

**Recommendation: A.** Per "no legacy code unless strictly necessary."

### Decision 2 — `saveTranscriptChunks` — remove entirely or keep persistence?

| Option | Trade-off |
|--------|-----------|
| **A. Remove entirely** — no separate chunk index (D0.1). Transcript depth via windowed lookup. | Cleanest. Chunks not persisted at all. |
| B. Keep persistence (chunks as regen source) but remove embedding. | Spec says "chunks themselves may still be persisted as a regen source." But regen uses RS leaves, not chunks. |

**Recommendation: A.** RS leaves are the regen source (persisted at `background.js:1422`). Chunks serve no live feature (D0.1 defers standalone transcript embeddings).

### Decision 3 — `PreviewDataTransformer.js:138` — remove `embedding` passthrough?

| Option | Trade-off |
|--------|-----------|
| **A. Remove** — summary is never embedded (D0). | Clean. `aiInsights.embedding` no longer set. |
| B. Keep but set to null. | Dead code. |

**Recommendation: A.**

### Decision 4 — `VideoEntryRepository` `embedding` field — remove or keep?

| Option | Trade-off |
|--------|-----------|
| **A. Remove** — no single video `embedding` field (D0). | Clean. Removes `_validateEmbedding` calls at lines 340, 590. |
| B. Keep but unused. | Dead field + dead validation code. |

**Recommendation: A.**

### Decision 5 — `processVideoWithAI` second call site (line 1851)?

| Option | Trade-off |
|--------|-----------|
| **A. Same replacement** — unified section-embedding pipeline. | Consistent. |
| B. Leave as-is. | Inconsistent, dead summary/chunk paths. |

**Recommendation: A.**

---

## 4. Detailed Task List (Subtasks)

### T3.1 — New `generateSectionEmbeddings` method
- [ ] Add `static async generateSectionEmbeddings(sections)` to `EmbeddingService`.
- [ ] Takes `[{text}]`, validates input, generates + normalizes one embedding per section.
- [ ] Returns `Float32Array[]`.
- [ ] Delete `generateMultiLevelEmbeddings` (no longer needed).

### T3.2 — Replace save-flow multi-level block (background.js:1398-1474)
- [ ] Remove `saveTranscriptChunks` call (line 1385-1396).
- [ ] Replace multi-level block with: persist RS leaves (unchanged), call `generateSectionEmbeddings(sections)`, attach embeddings, single `videoRepo.update`.
- [ ] Remove chunk embedding update (lines 1449-1458).
- [ ] Remove `transcriptChunkRepo` lookup (line 1404).

### T3.3 — Replace `processVideoWithAI` second call site (background.js:1851-1878)
- [ ] Same replacement as T3.2: section-only embedding, single update.

### T3.4 — Remove preview embed (SaveTab.js:442)
- [ ] Remove the `EmbeddingService.generateEmbedding` call and `aiInsights.embedding` assignment.

### T3.5 — Remove `embedding` passthrough in PreviewDataTransformer
- [ ] Remove `embedding: aiInsights.embedding || null` from the transformed AI insights (line 138).

### T3.6 — Remove `embedding` field from VideoEntryRepository
- [ ] Remove `embedding: this._validateEmbedding(...)` from `create` (line 340).
- [ ] Remove `embedding: updates.aiInsights?.embedding !== undefined ? ...` from `update` (line 590).
- [ ] Remove `_validateEmbedding` method if no other callers.

### T3.7 — Gate test
- [ ] One embed call per section (not summary, not chunks).
- [ ] Section vectors + windows persisted on save.
- [ ] No `videoEntry.embedding` after save.
- [ ] No preview embed needed.

---

## 5. Test Files Affected

| File | Action | Why |
|------|--------|-----|
| `tests/contract/agentic-synthesis-contracts/embedding-service.test.js` | **Remove** | Tests `generateMultiLevelEmbeddings` (deleted). |
| `tests/contract/agentic-synthesis-contracts/run-embedding-service-tests-node.js` | **Remove** | Tests `generateMultiLevelEmbeddings` (deleted). |
| `tests/integration/agentic-synthesis-journeys/journey-1-save-video.test.js` | **Change** | Remove summary/chunk embedding assertions; assert section embeddings only. |
| `tests/contract/agentic-synthesis-contracts/transcript-chunk-repository-v8.test.js` | **Review** | May test chunk embedding — verify if still valid. |
| `tests/contract/agentic-synthesis-contracts/run-transcript-chunk-repository-v8-tests-node.js` | **Review** | Same as above. |
| `tests/contract/TranscriptExtractor.test.js` | **Review** | Tests chunk embedding — verify if still valid. |

---

## 6. Cross-Artifact Consistency & Coverage Matrix

| # | File | Change | Produces | Consumes | Subtask | Status |
|---|------|--------|----------|----------|---------|--------|
| 1 | `EmbeddingService.js` | New `generateSectionEmbeddings`, delete `generateMultiLevelEmbeddings` | section embeddings | save flow | T3.1 | TODO |
| 2 | `background.js` (save flow) | Replace multi-level block with section-only | sections with embeddings | repo update | T3.2 | TODO |
| 3 | `background.js` (processVideoWithAI) | Same replacement | sections with embeddings | repo update | T3.3 | TODO |
| 4 | `SaveTab.js` | Remove preview embed | — | — | T3.4 | TODO |
| 5 | `PreviewDataTransformer.js` | Remove `embedding` passthrough | — | — | T3.5 | TODO |
| 6 | `VideoEntryRepository.js` | Remove `embedding` field + validation | — | — | T3.6 | TODO |

**Consistency checks:**
- [ ] `generateMultiLevelEmbeddings` deleted — no callers remain.
- [ ] `saveTranscriptChunks` deleted — no callers remain.
- [ ] `aiInsights.embedding` never set in save path.
- [ ] `videoEntry.embedding` never read or written.
- [ ] Section embeddings attached to `sections[].embedding` only.
- [ ] `repStart`/`repEnd` windows preserved through save (T2).

---

## Decisions to Resolve Before Proceeding

The plan above reflects my recommendations. Please confirm or adjust:

1. **Replacement for `generateMultiLevelEmbeddings`** — New `generateSectionEmbeddings` method (Option A) / Inline (Option B) / Keep but only use section part (Option C)?
2. **`saveTranscriptChunks`** — Remove entirely (Option A) / Keep persistence without embedding (Option B)?
3. **`PreviewDataTransformer` `embedding` passthrough** — Remove (Option A) / Keep as null (Option B)?
4. **`VideoEntryRepository` `embedding` field** — Remove (Option A) / Keep unused (Option B)?
5. **`processVideoWithAI` second call site** — Same replacement (Option A) / Leave as-is (Option B)?

Once you confirm, I'll begin execution on T3.1.
