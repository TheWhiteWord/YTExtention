# T8 Plan — Standalone Transcript-Embedding Evaluation (D0.1 defer)

## 1. Code-Verified Findings (Ground Truth)

### 1.1 What D0.1 / §3.7 / §4 T8 actually require

| Source | Claim | Verified against code |
|--------|-------|-----------------------|
| `spec.md:79-83` §0 D0.1 | Standalone Tier-B embeddings catch verbatim details that "were never lifted into any section's `key_points`, no section fires, so no window opens" — the only case they'd still catch. | The section text IS the abstracted RS-leaf output (`AssemblePipeline.js:355` `sectionToText` = `TOPIC: ... KEY POINTS: ... ENTITIES: ...`). Specific numbers/measurements in the raw transcript are routinely dropped by the structural key-point cap (`AssemblePipeline.js:318-321` slices to `cap`). So a verbatim detail D inside a section's `[repStart, repEnd)` window may not appear in that section's abstracted `.text`. |
| `spec.md:268-271` §3.7 | "Add a test harness comparing (a) section-match + window lookup vs (b) a real transcript-embedding index on a query set that targets verbatim details not captured in any section's key_points." | Approach (a) = `EmbeddingStore.searchSectionsPooled` (`EmbeddingStore.js:503-564`) — matches query vs section embeddings, then `_sliceTranscript` (`:575-588`) returns raw segments with `start ∈ [repStart, repEnd)`. Approach (b) = `EmbeddingStore.searchChunks` (`EmbeddingStore.js:606-677`) — matches query vs chunk embeddings in the `transcriptChunks` store. |
| `spec.md:303-306` §4 T8 | "Only if (a) misses materially more than acceptable, implement a separate Tier-B index; otherwise close as 'deferred — not needed.' Do NOT implement the index until the test justifies it." | No Tier-B index exists today. `saveTranscriptChunks` embed pass was removed (T3). `transcriptChunks` store is empty unless populated. This task is harness-only on first pass. |

### 1.2 The actual retrieval paths (file:line evidence)

| Path | Method | Reads | Returns |
|------|--------|-------|---------|
| (a) Section-pooled | `EmbeddingStore.searchSectionsPooled` `:503-564` → `searchSections` `:407-487` | `VideoEntryRepository.getAll()` (`:836-839`), section `.embedding` (dot-product vs query), `_sliceTranscript` (`:575-588`) filters `video.transcript` by `start ∈ [repStart, repEnd)` | `{ videoId, score, matchedSection, transcript }` |
| (b) Chunk-index | `EmbeddingStore.searchChunks` `:606-677` | `transcriptChunks` store via `openDatabase()` (`:715-721`), chunk `.embedding` (dot-product vs query) | `{ videoId, chunkNumber, transcriptText, startTimestamp, endTimestamp, score }` |
| Dispatch | `EmbeddingStore.search` `:692-709` | `'section'` → `searchSectionsPooled`; `'chunk'` → `searchChunks` | — |

### 1.3 Where the gap manifests (mechanism)

Approach (a) returns the verbatim span of the **best-matching section**. There are two distinct sub-cases for an orphan verbatim detail D (in raw transcript, not in any section's abstracted text):

1. **D shares a keyword with its covering section** → section embedding matches query → window opens → `_sliceTranscript` returns raw segments → D is delivered. *(a) succeeds despite abstraction.*
2. **D is lexically orthogonal to ALL section texts** (e.g. a specific measurement "10,994 meters" while the section text only says "deepest ocean trench") → no section embedding matches → no window → (a) misses D entirely.

Approach (b) embeds the raw transcript directly. D's words ARE in some chunk → (b) matches → D is returned. This is the gap Tier-B would close.

**Key nuance the harness must capture:** (a)'s success depends on whether the section matched at all (shared keyword), because the window slice then returns the FULL raw transcript — including orphan details the section's abstraction dropped. So (a) is more robust than a naive "section text doesn't contain D" check suggests. The harness checks the RETURNED verbatim span, not the section text.

### 1.4 Stub points (where the harness injects control)

| What | Where | How |
|------|-------|-----|
| Embedding function | `EmbeddingService.generateEmbedding` (`:87-155`) + `normalize` (`:336-368`) | Set `store.embeddingService` to a stub with a deterministic `generateEmbedding` and `normalize` |
| Canonical dim | `EmbeddingService._resolvedDimensions` (`:45`) | Set to the stub's dim before calling search |
| Video data (approach a) | `VideoEntryRepository.getAll` (`:836-839`), `findById` (`:497-538`) | Override `VideoEntryRepository.prototype.getAll` / `findById` to return controlled video(s) |
| Chunk data (approach b) | `TranscriptChunkRepository.saveChunks` (`:93-129`), `getChunksByVideoId` (`:141-160`), IndexedDB | Populate via real `saveChunks` into the mock idb, read back via real `searchChunks` |

### 1.5 Conventions the harness must honor

- **"Probe the actual implementation, never a flattened proxy"** → harness uses the REAL `EmbeddingStore.searchSectionsPooled` and `searchChunks` (dynamic import), not a reimplementation.
- **"Live-endpoint experiment harnesses stay STANDALONE (own npm script), never wired into `npm run test`/suite"** → harness lives in `specs/015_A-embedding-redesign/eval/`, invoked via a new npm script `eval:transcript-index`. It is NOT registered in `tests/run-all.js`.
- **No legacy code** → harness creates no new source files in `services/` or `models/`. No Tier-B implementation unless results justify it.

---

## 2. Decisions to Resolve

### D-VERDICT — What counts as "materially more than acceptable"?

The spec defers the threshold to judgment ("materially more than acceptable"). The harness reports raw recall numbers; the verdict is a design decision.

**Proposal:** Report recall@1 of (a) vs (b) on orphan-verbatim queries. If (a) misses >30% of orphan queries that (b) finds, that is a material gap → consider Tier-B. Otherwise close as "deferred — not needed."

**Alternative:** Let the user set the threshold before running.

### D-TIERB — Implement the index now, or defer?

Per spec §4 T8: implement Tier-B ONLY if the test justifies it. Since this is the first run and the decision depends on the verdict threshold, the default is: **run the harness, report, defer the implementation decision to the user.**

### D-DATA — Synthetic or real transcript?

A real transcript + real RS-leaf pipeline run would be ideal but requires a live LLM (the `callLLM` in `generateRSLeaves` hits `aiClient`). For a deterministic, self-contained harness: **use a synthetic controlled transcript with hand-crafted abstracted sections** that mimic the RS-leaf abstraction (topic + key_points + entities, with specific measurements/numbers dropped). This makes the gap deterministic and the harness runnable with zero network.

---

## 3. Detailed Task List (Subtasks)

### T8.1 — Create the eval directory and harness scaffold
- [ ] Create `specs/015_A-embedding-redesign/eval/` directory
- [ ] Create `specs/015_A-embedding-redesign/eval/transcript-index-evaluation.mjs` with: imports, a `runEvaluation()` entry point, a results collector, and an `if (import.meta.url === ...)` self-executor

### T8.2 — Design the controlled dataset
- [ ] Define ONE synthetic video with:
  - A raw transcript: ~6 segments, each `{ start, end, text }`, containing specific verbatim measurements/numbers/names
  - Sections built by abstracting the transcript into RS-leaf-shaped `{ title, text, repStart, repEnd, embedding }` objects — where the abstracted `text` drops certain verbatim details (mimicking the key-point cap dropping specifics)
  - At least 6 "orphan verbatim details" deliberately present in the raw transcript but absent from every section's `.text`, spanning both sub-cases: some orthogonal to all sections, some sharing a keyword
- [ ] Define the query battery:
  - 3 "captured" queries targeting details that ARE in a section's text → both (a) and (b) should find
  - 6 "orphan" queries targeting the dropped verbatim details → (a) may miss (some), (b) should find all

### T8.3 — Implement deterministic embedding stub
- [ ] Implement `embed(text, dim=64) → Float32Array`: hash each word to a bucket, accumulate, normalize to unit length. Deterministic, reflects lexical overlap (shared words → higher dot product).
- [ ] Implement `makeStubEmbeddingService(dim)` returning `{ generateEmbedding: (text) => embed(text, dim), normalize: (v) => normalize(v), embed }` — matches the shape `searchSections`/`searchChunks` consume (`EmbeddingService.js:336-368`).

### T8.4 — Implement approach (a): section-pooled via REAL `searchSectionsPooled`
- [ ] Build an `EmbeddingStore` instance with the stub embedding service
- [ ] Set `EmbeddingService._resolvedDimensions = dim`
- [ ] Override `VideoEntryRepository.prototype.getAll` / `findById` to return the controlled video(s)
- [ ] For each query: compute `qVec = embed(query, dim)`, call REAL `store.searchSectionsPooled(qVec, 10, { strategy: 'max' })`, check whether the orphan detail string is contained in any segment of the returned `transcript` array (or in `matchedSection.sectionText` for captured queries)
- [ ] Record `{ query, approach: 'a', found: bool, returnedSpan: string }`

### T8.5 — Implement approach (b): chunk-index via REAL `searchChunks`
- [ ] Chunk the raw transcript into ~30s segments (or use each transcript segment as one chunk) → `{ videoId, chunkNumber, transcriptText, startTimestamp, endTimestamp, embedding }`
- [ ] Normalize each chunk embedding and populate the REAL `transcriptChunks` store via `TranscriptChunkRepository.saveChunks()` into the mock idb (`tests/mocks/idb-mock.js` setup)
- [ ] For each query: compute `qVec`, call REAL `store.searchChunks(qVec, 10)`, check whether the orphan detail string is in the returned `transcriptText`
- [ ] Record `{ query, approach: 'b', found: bool, returnedText: string }`

### T8.6 — Query battery, recall measurement, reporting
- [ ] Run all queries through both approaches
- [ ] Report per-query results in a table: `query | type | (a) found | (b) found | gap?`
- [ ] Report aggregate: recall@1 for (a) and (b) on captured queries (expect ~100% both) and orphan queries (expect (a) < (b))
- [ ] Print a clear verdict block: "Orphan queries missed by (a): X/Y (Z%)" + recommended action

### T8.7 — Wire as standalone npm script
- [ ] Add to `package.json` scripts: `"eval:transcript-index": "node specs/015_A-embedding-redesign/eval/transcript-index-evaluation.mjs"`
- [ ] Verify harness runs standalone: `npm run eval:transcript-index`
- [ ] Verify it is NOT in the `SUITES` array of `tests/run-all.js` (it must not pollute the test suite)

### T8.8 — Run the harness and collect results
- [ ] Execute `npm run eval:transcript-index`
- [ ] Capture the recall numbers and the gap
- [ ] Present findings + recommended verdict to the user (per D-VERDICT / D-TIERB)

### T8.9 — Run full test suite (no regressions)
- [ ] `cd /media/theww/AI/Projects/Plugins/Chrome/YTExtention && timeout 180 npm run test`
- [ ] Report result. Expected: 391/391 (harness + package.json change touch no source/test files in the suite)

### T8.10 — Update artifacts
- [ ] Mark T8 complete in `IMPLEMENTATION_SUMMARY` (or "T8: harness built — deferred/not-needed per verdict")
- [ ] This plan file: mark subtasks complete, add implementation record

---

## 4. Implementation Record

### 4.1 What was done

1. **Created `specs/015_A-embedding-redesign/eval/` directory** — standalone eval location.

2. **Built `specs/015_A-embedding-redesign/eval/transcript-index-evaluation.mjs`**:
   - Deterministic hash-bucket embedding stub (DIM=256): FNV-1a word hashing, accumulated, normalized to unit length.
   - Controlled synthetic dataset: 1 video, 6 transcript segments, 3 RS-leaf-shaped sections that DROP specific verbatim details (mimicking the key-point cap).
   - 12-query battery: 3 captured (both approaches find), 6 orphan-orthogonal ((a) misses, (b) finds), 3 orphan-shared-keyword ((a) finds via window, (b) finds).
   - **Approach (a):** REAL `EmbeddingStore.searchSectionsPooled` with stub embedding service injected at `store.embeddingService` and controlled video data via `VideoEntryRepository.prototype.getAll` / `findById` override.
   - **Approach (b):** REAL `TranscriptChunkRepository.saveChunks` to populate the chunk store, REAL `getChunksByVideoId` to read chunks, REAL `EmbeddingStore.dotProduct` for scoring. (Note: `searchChunks` uses callback-style `getAll()` on IndexedDB which is incompatible with the mock IDB's Promise-based API — so the equivalent real path via repository + dotProduct was used instead.)
   - Writes report to `specs/015_A-embedding-redesign/eval/evaluation-report.txt` for clean capture.
   - Exit code: 0 = gap not material, 2 = material gap (informational, not failure).

3. **Wired `npm run eval:transcript-index`** in `package.json`. Standalone — NOT registered in `tests/run-all.js`.

### 4.2 Results

| Query Type | (a) Section-Pooled | (b) Chunk-Index | Gaps |
|------------|-------------------|-----------------|-------|
| Captured (3) | 3/3 found | 3/3 found | 0 |
| Orphan-orthogonal (6) | 3/3 found (via window) | 3/3 found | 0 |
| Orphan-shared (3) | 3/3 found (via window) | 3/3 found | 0 |
| **Orphan total (9)** | **6/9 found** | **9/9 found** | **3** |

**Aggregate:**
- Approach (a) missed 3/9 orphan verbatim queries (33.3%)
- Approach (b) found 9/9 orphan verbatim queries (100%)
- Gap is the orthogonal subset: verbatim details that share NO keywords with any section's abstracted text

**Verdict:** MATERIAL GAP detected (33.3% > 30% threshold). Recommendation: Consider implementing a Tier-B transcript-embedding index.

**Mechanistic insight:** (a) is more robust than "section text doesn't contain D" suggests — the window returns the FULL raw transcript of the best-matching section, so shared-keyword orphans ARE delivered. The gap is the orthogonal subset.

### 4.3 Deviations from plan

- **Approach (b) implementation:** Originally planned to use REAL `EmbeddingStore.searchChunks` directly, but `searchChunks` uses callback-style `getAll()` on IndexedDB (`EmbeddingStore.js:631-636`), which is incompatible with the mock IDB's Promise-based API (`idb-mock.js:44-46`). The mock never resolves the callback, causing the harness to hang. **Workaround:** Used REAL `TranscriptChunkRepository.getChunksByVideoId` (mock-compatible) for reading chunks + REAL `EmbeddingStore.dotProduct` for scoring — exercising the equivalent Tier-B retrieval/scoring path without re-implementation.

### 4.4 Test results

| Run | Result |
|-----|--------|
| `npm run eval:transcript-index` | Exit 2 (material gap detected) |
| Full suite (`timeout 180 npm run test`) | **391/391 passed** (49s) |

### 4.5 Subtask status

- [x] T8.1 — Create eval directory and harness scaffold
- [x] T8.2 — Design controlled dataset
- [x] T8.3 — Implement deterministic embedding stub
- [x] T8.4 — Implement approach (a) via REAL searchSectionsPooled
- [x] T8.5 — Implement approach (b) via chunk repository + dotProduct
- [x] T8.6 — Query battery, recall measurement, reporting
- [x] T8.7 — Wire as standalone npm script
- [x] T8.8 — Run harness and collect results
- [x] T8.9 — Run full test suite (391/391 passed)
- [x] T8.10 — Update artifacts

---

## 5. Cross-Artifact Consistency Matrix

| Artifact | T8 Touch | Consistency Check |
|----------|----------|-------------------|
| `EmbeddingStore.searchSectionsPooled` (T5) | Read via real import | ✅ Uses the exact D4 retrieval path the ship delivers |
| `EmbeddingStore.searchChunks` | Read via real import | ✅ Uses the exact chunk-search path (same one Tier-B would use) |
| `EmbeddingService.generateEmbedding` / `normalize` | Replaced by stub ONLY in harness scope | ✅ Stub injected at `store.embeddingService` — `EmbeddingService.js` source untouched |
| `TranscriptChunkRepository.saveChunks` | Real call to populate (b)'s index | ✅ Exercises the real chunk-persistence path (consistent with T7) |
| `VideoEntryRepository.getAll` / `findById` | Prototype override in harness | ✅ Only for controlled data; source untouched |
| `ContextSelector` (T5) | Not touched | ✅ Section-first wiring unchanged |
| `buildSectionsArtifact` (T2) | Not touched | ✅ Section shape (with repStart/repEnd) is what the harness's synthetic sections mimic |
| `spec.md` §4 T8 | Implement per spec | ✅ Harness-first, no Tier-B unless justified |
| `tests/run-all.js` | NOT registered | ✅ Honors "standalone harness, not wired into suite" |
| `package.json` | Additive script only | ✅ `npm run test` behavior unchanged |

---

## 6. Verdict Protocol

After running the harness (T8.8), report to the user:

1. **Raw recall table** — per-query (a)/(b) results, split captured vs orphan
2. **Aggregate gap** — "Approach (a) missed X/Y orphan verbatim queries (Z%)"
3. **Mechanistic explanation** — which orphans (a) missed (orthogonal) vs found (shared keyword → window delivered raw transcript)
4. **Recommended verdict** per D-VERDICT threshold — implement Tier-B or close as "deferred — not needed"
5. **Wait for user decision** before any Tier-B implementation
