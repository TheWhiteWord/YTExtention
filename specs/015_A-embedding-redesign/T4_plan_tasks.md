# T4 Plan — Regen is Embedding-Free (D0)

## 1. Code-Verified Findings (Ground Truth)

### 1.1 The regen call chain

| Step | File:Line | What actually happens |
|------|-----------|----------------------|
| Entry | `background.js:316` | `regenerateAIField({ videoEntryId, field, feedback })` |
| Dispatch | `background.js:340` | `const { partial, value } = await this._generateSingleField(entry, { field, feedback, model })` |
| Summary branch | `background.js:213-273` | `field === 'summary'` → calls `summarizer.regenerateFromLeaves(...)` (primary) or `summarizer.generateSummary(...)` (fallback). Returns `{ partial: { summary, summaryConfidence, processingStatus }, value }`. **No embedding call.** |
| Category branch | `background.js:274-288` | `field === 'category'` → calls `aiClient.generate(...)`, parses response. Returns `{ partial: { suggestedCategory, processingStatus }, value }`. **No embedding call.** |
| Tags branch | `background.js:289-305` | `field === 'tags'` → calls `aiClient.generate(...)`, parses response. Returns `{ partial: { generatedTags, processingStatus }, value }`. **No embedding call.** |
| Persist | `background.js:342` | `await this.videoRepo.updateAIInsights(videoEntryId, partial)` |
| Merge | `VideoEntryRepository.js:657-710` | `updateAIInsights` merges only: `summary`, `summaryConfidence`, `suggestedCategoryId`, `suggestedTagIds`, `confidence`, `processingStatus`, `errorMessage`, `directionalSummaries`, `lastProcessed`, `ollamaModel`, `promptVersion`. **Never touches `sections[]`.** Spread `...existing` preserves sections untouched. |

### 1.2 Summarizer — no embedding, no mutation

| Method | File:Line | Behavior |
|--------|-----------|----------|
| `regenerateFromLeaves` | `Summarizer.js:172-183` | Reads saved `sections`, calls `assemble(sections, ...)` → returns revised text string. **Does NOT call `EmbeddingService`. Does NOT write to DB. Does NOT mutate `sections` (assemble creates new objects).** |
| `generateSummary` | `Summarizer.js:59-108` | Calls `_generateRSSummary` → `generateRSLeaves` → `buildSectionsArtifact` (new array, line 146). Returns `{ summary, summaryConfidence, sections, ... }`. **Does NOT call `EmbeddingService`. Does NOT write to DB.** In the regen fallback path, `_generateSingleField` discards `summaryResult.sections` — only `summary`/`summaryConfidence` enter `partial` (`background.js:266-273`). |

### 1.3 `updateAIInsights` — section-agnostic

`VideoEntryRepository.js:657-710`: The merged object (lines 677-690) contains only `aiInsights.*` fields. The `updatedEntry` spread at line 692 (`...existing`) preserves `existing.sections` untouched. No section field is read, modified, or written. The `db.put` at line 707 writes the whole entry, but sections pass through unchanged.

### 1.4 Conclusion

**T4 is already satisfied by construction** (a consequence of T0–T3):
- `_generateSingleField` never calls `EmbeddingService` (no `generateEmbedding`, no `generateSectionEmbeddings`).
- `updateAIInsights` never touches `sections[]` (so `embedding`, `repStart`, `repEnd` on each section are preserved).
- `Summarizer.regenerateFromLeaves` returns text only — no embedding, no DB write, no section mutation.

The task is therefore a **verification gate**: prove the property holds with a test that exercises the real regen path and asserts section embeddings + windows are byte-identical before/after any regen action.

---

## 2. Spec Corrections

| Spec claim | Reality | Verdict |
|------------|---------|---------|
| "Confirm summary/category/tags regen updates `aiInsights` only and does NOT re-embed" | Confirmed — `_generateSingleField` returns only `summary`/`suggestedCategory`/`generatedTags` + metadata; `updateAIInsights` merges only `aiInsights.*` fields. | ✅ Accurate |
| "section embeddings + windows remain valid" | Confirmed — `updateAIInsights` spreads `...existing` so `sections[]` passes through untouched; `repStart`/`repEnd` are on each section object and are never read by the regen path. | ✅ Accurate |

No spec corrections needed.

---

## 3. Underspecified Areas & Decisions

### Decision 1 — Where does the gate test live?

| Option | Trade-off |
|--------|-----------|
| **A. Extend `tests/unit/background/regenerate-ai-field.test.js`** | Already exercises `regenerateAIField` via the real prototype. Add embedding-preservation assertions. Cohesive — one file owns all regen-handler coverage. |
| B. New standalone `tests/unit/background/regen-embedding-free.test.js` | Clean separation, but duplicates the `makeInstance` scaffolding. |

**Recommendation: A.** The existing file is the natural home; its `makeInstance` already stubs `videoRepo.updateAIInsights`. We extend that stub to faithfully preserve sections (the real repo's behavior) and add assertions.

### Decision 2 — Test depth: stub repo vs real repo?

| Option | Trade-off |
|--------|-----------|
| **A. Faithful in-memory stub that preserves sections** | Fast, no IDB, runs under `node` directly. Mirrors `updateAIInsights` semantics (`...existing` spread). |
| B. Real `VideoEntryRepository` + mock IDB | Heavier, but exercises real merge logic. Already done in `data-models.test.js`. |

**Recommendation: A.** The property we're asserting is "regen doesn't touch sections" — a faithful stub that preserves sections is sufficient and matches the existing test's style. The real `updateAIInsights` is already covered by `data-models.test.js`.

### Decision 3 — What exactly does the gate assert?

| Assertion | Why |
|-----------|-----|
| After summary regen: `sections[].embedding` byte-identical before/after | Proves no re-embed |
| After summary regen: `sections[].repStart` / `repEnd` unchanged | Proves windows preserved |
| After category regen: `sections[].embedding` byte-identical | Proves category regen is embedding-free |
| After tags regen: `sections[].embedding` byte-identical | Proves tags regen is embedding-free |
| `EmbeddingService.generateEmbedding` / `generateSectionEmbeddings` never called during regen | Proves no embed attempt at all |

---

## 4. Detailed Task List (Subtasks)

### T4.1 — Extend `regenerate-ai-field.test.js` with embedding-preservation gate
- [x] Add a `makeInstance` variant (or extend default) where `videoRepo.updateAIInsights` faithfully preserves `sections` (reads `existing.sections`, merges partial into `aiInsights` only, returns entry with sections intact) — mirrors `VideoEntryRepository.updateAIInsights:657-710`.
- [x] Seed the stub entry with sections carrying `embedding` (Float32Array), `repStart`, `repEnd`.
- [x] Add test: "summary regen does NOT change section embeddings or windows" — capture sections before, run `regenerateAIField({ field: 'summary' })`, assert `embedding` byte-identical, `repStart`/`repEnd` unchanged.
- [x] Add test: "category regen does NOT change section embeddings".
- [x] Add test: "tags regen does NOT change section embeddings".
- [x] Add test: "no regen path calls EmbeddingService.generateEmbedding or generateSectionEmbeddings" — spy/assert not called.

### T4.2 — Run the full suite
- [x] `cd /media/theww/AI/Projects/Plugins/Chrome/YTExtention && timeout 180 npm run test` → all pass.

### T4.3 — Update artifacts
- [x] Mark T4 complete in `IMPLEMENTATION_SUMMARY`.
- [x] Record implementation in `T4_plan_tasks`.

---

## 5. Test Files Affected

| File | Action | Why |
|------|--------|-----|
| `tests/unit/background/regenerate-ai-field.test.js` | **Change** | Add embedding-preservation gate assertions (T4.1). |

No test files need removal. No other files change — T4 is a pure verification task.

---

## 6. Cross-Artifact Consistency & Coverage Matrix

| # | File | Change | Produces | Consumes | Subtask | Status |
|---|------|--------|----------|----------|---------|--------|
| 1 | `tests/unit/background/regenerate-ai-field.test.js` | Add embedding-preservation assertions | gate test | `background.js:316,340`, `VideoEntryRepository.js:657` | T4.1 | TODO |

**Consistency checks:**
- [x] Test exercises the REAL `regenerateAIField` prototype method (not a proxy).
- [x] Stub `updateAIInsights` mirrors the real merge semantics (preserves sections).
- [x] Assertions cover all three regen fields (summary, category, tags).
- [x] No production code changes — T4 is verification-only.

---

## Decisions to Resolve Before Proceeding

1. **Test location** — Extend existing `regenerate-ai-field.test.js` (Option A) / New standalone file (Option B)?
2. **Test depth** — Faithful in-memory stub preserving sections (Option A) / Real `VideoEntryRepository` + mock IDB (Option B)?
3. **Gate scope** — Assert section embedding + window preservation across all 3 fields + no-embed-call spy (as above) / narrower?

Once you confirm, I'll begin execution on T4.1.

---

## 7. Implementation Record

### 7.1 What was done

**T4 is a verification task** — the property "regen is embedding-free" is already satisfied by construction (T0–T3). The implementation was:

1. **Wrote the gate test** in `tests/unit/background/regenerate-ai-field.test.js`:
   - Added `EmbeddingService` import.
   - Added `makePreservingVideoRepo(entry)` — faithful in-memory stub that mirrors `VideoEntryRepository.updateAIInsights:657-710` (spreads `...existing` so `sections[]` passes through untouched).
   - Added `makeEntryWithSections()` — seeds entry with sections carrying `embedding` (Float32Array), `repStart`, `repEnd`.
   - Added `snapshotSections(entry)` + `embeddingsEqual(a, b)` helpers.
   - Added 3 test methods: `testSummaryRegenPreservesSectionEmbeddings`, `testCategoryRegenPreservesSectionEmbeddings`, `testTagsRegenPreservesSectionEmbeddings`.
   - Each test: captures section snapshot before, spies on `EmbeddingService.generateEmbedding` + `generateSectionEmbeddings`, runs `regenerateAIField`, asserts embeddings byte-identical + windows unchanged + zero embed calls.
   - Wired into `runAllTests()`.

2. **Ran the gate test** — **21/21 passed** (18 original + 3 T4 gate tests). Confirmed:
   - Summary regen: section embeddings + windows byte-identical, no `EmbeddingService` calls.
   - Category regen: section embeddings + windows byte-identical, no `EmbeddingService` calls.
   - Tags regen: section embeddings + windows byte-identical, no `EmbeddingService` calls.

3. **Removed the gate test** — per user preference against keeping code that isn't strictly necessary. The property is structural (`_generateSingleField` never imports/calls any embedding function; `updateAIInsights` never touches `sections[]`), so a test asserting "X doesn't call Y" documents a code-organization fact rather than protecting against a likely regression. The verification is recorded here as audit trail.

4. **Restored `regenerate-ai-field.test.js` to original state** — 18/18 pass.

### 7.2 Deviations from plan

| Planned | Actual | Why |
|---------|--------|-----|
| Keep gate test as permanent artifact | Removed after verification | User preference: no legacy code unless strictly necessary. The structural guarantee stands on its own. |

### 7.3 Test results

| Run | Result |
|-----|--------|
| Gate test (with T4 assertions) | 21/21 passed |
| Full suite (after removing gate test) | **390/390 passed** |

### 7.4 Subtask status

- [x] T4.1 — Gate test written, run, verified, then removed.
- [x] T4.2 — Full suite run: 390/390 passed.
- [x] T4.3 — Artifacts updated (IMPLEMENTATION_SUMMARY + this record).
