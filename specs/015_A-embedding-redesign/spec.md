# Spec 015_A — Embedding Redesign (branch `015-embedding`)

**Status:** Planning / decision record. No implementation yet.
**Predecessor notes:** `specs/014-summary-pipeline-assemble/NOTE-015-embeddings.md` (claims
verified against code below — several were wrong or incomplete), `specs/015-embedding-model-selection/spec.md`
(WI1 done, WI2 design recorded, both subsumed here).

This spec owns the **whole** embeddings question for the branch: what to embed, the life-cycle
contract (save / regen / delete), and the dimension model. Where the existing code is internally
contradictory or feeds no live feature, this spec calls for a **clean redesign of the embedding
service** rather than incremental patching.

> Evidence convention: every finding below is tagged with the file:line I read it at. The note
> (`NOTE-015-embeddings.md`) is treated as a *claim*, not a fact — corrections are called out inline.

---

## 0. Locked Decision Record

These are the binding design decisions for this spec. They supersede any prior draft of §2 and any
claim in `NOTE-source-014.md`. Each carries the rationale so a future keeper can act without
re-litigating it.

### DECISION D0 — The **summary is a presentation artifact and must never be embedded.**

**What we decided:** Retrieval is driven by the **RS leaves / sections** (one per transcript segment,
carrying `text` + `entities`, persisted embedding-independently at `background.js:1416` and regenerated
via `regenerateFromLeaves`, lines 232-241). The composed `summary` is **display-only** — it is never
embedded, never stored as a vector, and never used as a search key.

**Rationale (principled, not incidental):**
- **The summary is a lossy subset of the leaves.** Embedding it means retrieval can only match what the
  prose *happened to mention*; a specific factual question answered in a section but omitted from the
  summary will never surface. The leaves contain strictly more retrievable content.
- **The summary embedding is coupled to presentation, not content.** It is shaped by length, style, and
  the user's regeneration feedback (`_generateSingleField`, `background.js:212`). Regenerating the
  summary with different style changes the embedding even though the underlying video is identical —
  a retrieval signature drifting on cosmetic grounds. The leaves stay stable across summary restyles.
- **Standard RAG already settled this:** embed the granular source, not a summary of it. The summary is
  what you *show*, not what you *search*.

**Consequences this decision forces (and why they are good):**
- Video-level similarity = a **pool over its section similarities** (max-pool for precision; mean-pool
  available for broad thematic recall). No separate video vector is stored.
- Removes the "discarded summary vector" bug (`background.js:1433` computed, never written) and the
  duplicate embed path (`saveTranscriptChunks:1577` + `background.js:1450`).
- Makes **summary regen embedding-free by construction** — leaves unchanged ⇒ vectors stay valid; regen
  only updates `aiInsights.summary`. The stale-`embedding` problem (§1.4) disappears.
- Retires `SaveTab.js:442` preview embed — embedding happens once, at save.
- The live chat path (`ContextSelector` → `search('summary')`) becomes **section-first search, pooled to
  video, surfacing the matched section as a deep-link** — a better UX (tells the user *where* in the
  video the answer is).

### DECISION D0.1 — **Transcript depth via section timestamp windows, NOT a separate transcript embedding index.**

**What we decided:** Tier A (sections) is the only embedding substrate (D0). "Depth / what was actually
said" is served by **windowing the raw `videoEntry.transcript` through each section's `[repStart, repEnd)`
timestamps** — verbatim text + the timestamp for a player-jump. We do **NOT** build a standalone
transcript-embedding index. Standalone transcript embeddings are a **deferred, test-gated** option (see §3.4).

**Rationale (verified against code):**
- **The timestamp linkage already exists in the pipeline — it is just discarded.** `buildChunks`
  (`AssemblePipeline.js:58-83`) groups transcript segments by chapter, splits long chapters into
  multiple sections, and records `repStart = g.segs[0].start` per chunk (`:63`). `generateRSLeaves`
  threads `repStart` into every leaf (`:318-322`). So each section *already knows* where in the
  transcript it begins. `buildSectionsArtifact` (`:338-359`) then **drops `repStart`** — the persisted
  `aiInsights.sections[]` has no timestamp today. The fix is to *keep* the data we already produce, not
  to add a second embedding pass.
- **`repStart` is currently wrong for every section after the first in a chapter.** In `buildChunks` it
  is set once per chapter (`:63`) and never advanced as the chapter is split into chunks (`:64-83`). So
  sections 2…N of a long chapter all report the chapter's start. Fix: track each chunk's real first
  segment start (walk segments while building chunks, not join-then-split). Add `repEnd` = next section's
  `repStart` (sections are already in transcript order); last section's `repEnd` = video end.
- **Why windowed lookup beats a separate index:** it needs no second embed pass (kills the dual-embed
  bug), stores far fewer vectors, and yields *exact* timestamps for free (jump-to-player). Retrieval is:
  (1) semantic match on section embeddings (Tier A), (2) on a section hit, slice `transcript` for
  `start ∈ [repStart, repEnd)` → verbatim span + timestamp. Optionally a cheap lexical re-rank *inside
  the (usually small) window*.
- **The one honest residual gap (why standalone embeddings stay deferred, not rejected):** windowed
  lookup only fires *when a section already matched*. If a verbatim detail was never lifted into any
  section's `key_points`, no section fires, so no window opens. That is the only case standalone Tier-B
  embeddings would still catch — so it is deferred to a test: add them only if real queries show too
  many verbatim details slipping through unmatched. (Do not build speculatively — per coding standards.)

**Consequences this decision forces:**
- `buildSectionsArtifact` must preserve `repStart` (and we add `repEnd`); `videoRepo` schema keeps them
  on each section.
- The embedding step embeds **sections only** (no transcript-chunk embed pass); `saveTranscriptChunks`'s
  separate embedding is removed (the chunks themselves may still be persisted as a regen source, but
  they are not the retrieval substrate).
- Retrieval (D4) returns section hits carrying their transcript window + a player-jump target.

**Decided:** 2026-08-30. **Status:** LOCKED. Referenced by D2, D3, D4, T2, T3, T5, T8 below.

---

## 1. Verified current-state map (the ground truth)

### 1.1 What gets embedded today, and WHO reads it

| Level | Produced by | Stored in | Read by (live) | Live? |
|---|---|---|---|---|
| Summary vector | `SaveTab.js:442` (preview) **and** `background.js:1433` `generateMultiLevelEmbeddings` (discarded — see 1.3) | `videoEntry.embedding` (repo: `_validateEmbedding`, accepts any dim) | `EmbeddingStore.searchSummaries`, `findSimilar` video branch, `ContextSelector` (`search('summary')`), `PipelineOrchestrator:1142`, `ChatPipeline`, `ToolCallingAgent` | **YES today — but DECISION D0 retires it: summary is presentation-only, never embedded in redesign** |
| Section vectors | `background.js:1430` `generateMultiLevelEmbeddings` | `videoEntry.sections[].embedding` | `EmbeddingStore.searchSections`, `AnalysisPipeline:523`, `ToolCallingAgent:402` (archive) | Partial (archive/analysis only, not main chat) |
| Transcript-chunk vectors | `saveTranscriptChunks:1577` **and** again at `background.js:1450` | `transcriptChunks` store (`TranscriptChunkRepository`) | `EmbeddingStore.searchChunks`, `findSimilar` chunk branch | **NO live main-chat path** — only `findSimilar`/`searchChunks`, which nothing in the chat UI calls |
| Tags / Categories | never embedded | n/a | used as metadata/filters only | Correct — should stay un-embedded |

**Conclusion (what provides user value):** today only the **summary** embedding powers the live
semantic search the user actually sees. Section + chunk embeddings are computed and persisted but
are not wired into the chat/context path — they are dead weight unless we deliberately extend
retrieval to use them (see §2.2).

### 1.2 P0 — Dimension contract is internally contradictory

- `EmbeddingService` (WI1, `EmbeddingService.js`) accepts **any** vector length (`_resolvedDimensions`,
  no hard 768 gate). WI1's stated goal: "a non-768 named model is accepted."
- But `TranscriptChunkRepository.saveChunk:282` and `updateEmbedding:280` **hard-throw** on
  `length !== 768`.
- And every consumer filters `length === 768`: `EmbeddingStore.findSimilar:61,99-101,348`,
  `searchSummaries:348`, `searchSections:431`, `searchChunks:524`, `getEmbeddingsWithCache:74`,
  `getEmbeddingCacheStats:112` (assumes 768×4 bytes).
- **Net:** set a 1536-dim model (which WI1 explicitly allows) → chunk save throws, summary search
  silently excludes every video. WI1 and WI2 are in direct tension. **This is the true blocker and
  must be resolved before anything else.**

### 1.3 Save-flow defects (note was right, plus a new one it missed)

From `background.js:1367-1474` and `SaveTab.js:439-449`:

1. **(New bug) Summary embedding is computed then discarded.** `generateMultiLevelEmbeddings`
   returns `summaryEmbedding` (line 1433) but the write-back at `1444-1446` only stores
   `sections`. So `videoEntry.embedding` (what `searchSummaries` needs) is **only** populated by the
   separate preview call in `SaveTab.js:442`. Two consequences: (a) the summary vector from the
   multi-level pass is thrown away; (b) if preview embedding failed or was skipped, the saved entry
   has no summary vector even though it has a summary.
2. **(Note correct) Stale entry flags.** Post-save embed block never writes back
   `hasChunkEmbeddings` / `chunkCount` / `hasEmbedding` / `embeddingDimensions`. The entry is
   created at `1367` before chunks/embeddings exist, and those flags stay false/0 forever.
3. **(New) Double chunk embedding.** `saveTranscriptChunks:1577` embeds chunks, then the
   multi-level block at `1450-1458` re-embeds the same chunks. The skip guard (`!chunk.embedding`)
   only helps because the first pass stores non-normalized and the second produces normalized — so
   it re-embeds every time. Roughly doubles embed cost on save.
4. **(Note correct) Non-blocking embed but no flag.** Embed failures are caught and swallowed; the
   entry looks "saved" with no signal that embeddings are missing.

### 1.4 Regen contract (note correct)

- `regenerateAIField` (`background.js:316`) → `_generateSingleField` (212) → `updateAIInsights`
  (`VideoEntryRepository:662`). `updateAIInsights` only merges `summary/category/tags` fields
  (684-694) — **never re-embeds**. So after a summary regen, `sections[].embedding` is stale and the
  entry `embedding` is stale, while `searchSummaries` keeps returning the old vector.
- Category/tags regen touch only `suggestedCategoryId`/`suggestedTagIds` (safe — those are not
  embedded). Summary regen is the gap.

### 1.5 Delete contract (note WRONG — verify before trusting the note)

- `VideoEntryRepository.delete:472-474` **does** call `transcriptChunkRepo.deleteChunks(videoEntryId)`.
  Chunks + their vectors are cascaded. The note's "orphaned chunks on delete" concern does **not**
  hold against current code. (Worth a regression test, but not a defect.)
- Caveat: `deleteChunks:218` reads all chunks then deletes one-by-one in a transaction — correct,
  but heavy for large libraries. Minor.

### 1.6 Normalization assumption

`EmbeddingService.normalize` requires `||v|| ≈ 1.0` (throws otherwise); `EmbeddingStore` uses
dot-product as cosine ("vectors are normalized"). If a provider returns un-normalized vectors, the
current code throws at store time. The redesign must decide: normalize at ingest (recommended) and
store normalized, OR store raw + normalize at query time. Current code does ingest-normalize but
is split across two call sites with different assumptions.

---

## 2. Design decisions (carried as the spec's locked positions)

### D1 — Dimension model: single source of truth, no magic 768
The service must define the canonical dimension **from the resolved model**, not a constant.
- `EmbeddingService` records `resolvedDim` on first successful call (exists, but must be the ONLY
  gate, and consumers must read it).
- `TranscriptChunkRepository` 768-throw → removed; it validates "is finite Float32Array of the
  library's canonical dim" (passed in, not hardcoded).
- All `=== 768` filters in `EmbeddingStore` + `getEmbeddingsWithCache` + `getEmbeddingCacheStats`
  → replaced by "length === current canonical dim."
- This makes WI1's "any named model" and WI2's "re-index on dim change" actually compatible.

### D2 — What to embed (the value decision)  *(supersedes earlier "summary always embedded" draft — see D0; transcript-depth design in D0.1)*
- **Summary:** NOT embedded. **Presentation-only** (DECISION D0). It is never stored as a vector and
  never a search key. Video-level similarity is derived by **pooling section similarities**, not by a
  summary vector.
- **Sections / RS leaves:** the **only embedding substrate** (Tier A). Embedded and wired into retrieval
  as the sole live semantic tier (see D4). They are the faithful, presentation-independent extraction —
  the natural conceptual unit. Each section carries a `[repStart, repEnd)` transcript window (D0.1) so the
  verbatim transcript can be located on a section hit.
- **Transcript (Tier B / depth):** NOT embedded as a separate index. Depth/"what was actually said" is
  served by **windowing `videoEntry.transcript` through each section's `[repStart, repEnd)`** (D0.1) —
  verbatim span + player-jump timestamp. Standalone transcript embeddings are **deferred, test-gated**
  (§3.4): add them only if real queries show verbatim details slipping through unmatched sections.
  (The current `saveTranscriptChunks` separate embedding pass is removed — one embed pass, sections only.)
- **Tags / categories:** NOT embedded. Metadata only. (Decided; confirms current behavior.)

### D3 — Sequencing: embed sections only, persist transcript windows with each section
New save order (replaces the scattered 1367-1474 block):
1. `videoRepo.create` with computed flags `hasChunkEmbeddings:false, chunkCount:0, embeddingDimensions:0`
   (transient; no single video `embedding` field — see D0).
2. Persist raw `sections` (RS leaves) **with `repStart` preserved and `repEnd` added** (D0.1). This is the
   embedding-independent regen source (already done at `background.js:1422`; extend `buildSectionsArtifact`
   to keep the window).
3. Run **one** embedding pass over `[...sectionTexts]` (unified pipeline). **No summary vector** (D0),
   **no transcript-chunk embed** (D0.1).
4. Write back everything in **one** `videoRepo.update`: `sections[].embedding` + the window fields +
   the flags (`hasChunkEmbeddings`, `chunkCount`, `embeddingDimensions`). No second embed pass, no
   discarded summary vector, flags correct on first write.
Preview embedding (`SaveTab.js:442`) is removed — embedding happens once, at save, in background.

### D4 — Retrieval wiring (section-first, pooled to video, transcript window on hit)
- The live chat path becomes **section-first search** (`EmbeddingStore.searchSections` is the primary
  live method; `searchSummaries` retired per D0). `ContextSelector` calls `search('section')`
  (replacing `search('summary')` at `ContextSelector.js:173`).
- Each section hit carries `videoId` + `sectionNumber` + matched text + its `[repStart, repEnd)` window.
  Results are **pooled to a video score** (max-pool default; mean-pool alt §3.3). The UI shows
  "Video X is relevant (matched section 3)" and **deep-links** into that section.
- **Depth step (D0.1):** on a section hit, slice `videoEntry.transcript` for segments with
  `start ∈ [repStart, repEnd)`, return the verbatim span + the timestamp → **jump-to-player**. Optionally a
  cheap lexical re-rank *inside* the (small) window. This delivers "what was actually said" without a
  separate transcript index.
- `searchChunks`/`findSimilar` stay available for agentic/analysis paths (`ToolCallingAgent`,
  `AnalysisPipeline`) but are no longer a duplicate of the live path.

### D5 — Regen sync contract
- **Summary regen is embedding-free by construction (D0).** `regenerateAIField` → `updateAIInsights`
  updates `aiInsights.summary` only; the section embeddings are unchanged (leaves unchanged) and remain
  valid. No re-embed, no stale-vector problem.
- **Section-text regen is not a user action** — sections are derived from the transcript, not regenerated
  independently; if a section's text ever changes, re-embed that section via the unified pipeline.
- Category/tags regen → no embedding change (confirmed safe).
- The regen path therefore needs **no embedding write-back** for summary/category/tags. (Contrast with
  the earlier draft that re-embedded on summary regen — superseded by D0.)

### D6 — Delete
Keep the cascade (it works). Add one regression test asserting chunk rows are gone after delete.
No schema change needed.

### D7 — Re-index (carries WI2)
Embed every stored entity with `embeddingModel` + `embeddingDim` tags (WI2 decision 2). On dim/model
change, the resolved-dim mismatch sets `embeddingReindexNeeded` (WI2 decision 3); the re-index sweep
re-runs the unified pipeline. Search filters to current dim until re-indexed. (No coercion.)

---

## 3. Open design questions to resolve before implementation (in priority order)

These are the "evaluate carefully, high→low priority" items. Each is a gate for the task that
follows it.

1. **[HIGH] Canonical-dim plumbing** — confirm `EmbeddingService.resolvedDim` is the single gate and
   rip the 768 constants out of repo + store. (Blocks D1, everything.)
2. **[HIGH] Section transcript-window correctness** — `buildSectionsArtifact` currently drops `repStart`;
   `buildChunks` sets `repStart` once per chapter so sections 2…N of a long chapter are wrong. Fix: keep
   `repStart` per chunk (walk segments while chunking), add `repEnd` = next section's `repStart`. Validates
   D0.1's windowing. Prototype/unit-test before committing (T2/T3).
3. **[MED] Video-pool strategy** — max-pool vs mean-pool of section similarities to a video score (D4).
   Max = precise (matches the specific section); mean = broader recall on thematic queries. Decide default;
   keep both available. Prototype at T5.
4. **[MED] Retrieval UX** — how `ContextSelector` surfaces section hits (concept) + the transcript window
   (depth) + deep-link / jump-to-player. Design the result shape.
5. **[MED] Write-back atomicity** — single `update` vs multiple; confirm IndexedDB `put` semantics
   for the flags+vectors+window write (D3).
6. **[LOW] Delete perf** — `deleteChunks` one-by-one; fine for now, revisit only if libraries are huge.
7. **[LOW / TEST-GATED] Standalone transcript embeddings (Tier B index)** — D0.1 defers this. Add a test
   harness comparing (a) section-match + window lookup vs (b) a real transcript-embedding index on a query
   set that targets verbatim details *not* captured in any section's key_points. Only if (a) misses
   materially more than acceptable do we add the separate index (T8). Do NOT build it speculatively.

---

## 4. Task-list scaffold (execution order — not yet built)

> Each task: verify with a real test gate. Build in layers; do not widen scope.

- **T1 — Dimension contract (P0).** Remove hardcoded 768 from `TranscriptChunkRepository`,
  `EmbeddingStore` (all `=== 768`), `getEmbeddingsWithCache`, `getEmbeddingCacheStats`. Thread
  `resolvedDim` through. Gate: a 1536-dim model saves section embeddings + section search returns results.
- **T2 — Section transcript-window correctness (D0.1).** Fix `buildChunks` to track each chunk's real
  first-segment `repStart` (walk segments while chunking, not join-then-split); have `buildSectionsArtifact`
  preserve `repStart` and add `repEnd` (= next section's `repStart`; last = video end). Unit-test that a
  long chapter's sections 2…N carry correct windows. No embedding change yet.
- **T3 — Unified section-embedding pipeline + save sequencing (D2/D3).** Replace
  `generateMultiLevelEmbeddings` + the duplicate `saveTranscriptChunks` embed with one function over
  `[...sectionTexts]` (no summary vector per D0; no transcript-chunk embed per D0.1). Persist sections with
  `[repStart, repEnd)`. Single write-back of `sections[].embedding` + window fields + flags. Remove
  `SaveTab.js:442` preview embed. Gate: one embed call per section, section vectors + windows persisted, no
  `videoEntry.embedding`, no preview needed.
- **T4 — Regen is embedding-free (D0).** Confirm summary/category/tags regen updates `aiInsights` only and
  does NOT re-embed; section embeddings + windows remain valid. Gate: summary regen does not change any
  stored section vector or window (assert before/after equality).
- **T5 — Retrieval: section-first, pooled, windowed, deep-linked (D4).** Wire `ContextSelector` to
  `search('section')`; pool section scores to a video score (max default, mean available — §3.3); surface
  matched section + slice `transcript` by `[repStart, repEnd)` for verbatim span + jump-to-player. Gate: a
  section-only query returns the right video + section + transcript window; the video-level list pools
  correctly.
- **T6 — Re-index sweep (WI2).** Tag every embedding with model+dim; mismatch → flag; sweep
  re-embeds. Gate: changing model dims + re-index yields consistent search.
- **T7 — Delete regression test.** Assert chunk cascade. (No code change expected.)
- **T8 — [TEST-GATED] Standalone transcript-embedding evaluation (D0.1 defer).** Build the harness from
  §3.7: compare section-match+window lookup vs a real transcript-index on verbatim-detail queries. Only if
  (a) misses materially more than acceptable, implement a separate Tier-B index; otherwise close as
  "deferred — not needed." Do NOT implement the index until the test justifies it.

---

## 5. Reference map (verified paths)

- `services/EmbeddingService.js` — `resolveEmbedModel:21`, `generateEmbedding:77`,
  `generateMultiLevelEmbeddings:306`, `_resolvedDimensions:45`, `normalize:418`
- `services/EmbeddingStore.js` — `findSimilar:59` (768 gate), `searchSummaries:320`,
  `searchSections:401`, `searchChunks:490`, `search:574`, `openDatabase:596`
- `models/VideoEntryRepository.js` — `create:272`, `update:560`, `updateAIInsights:662`,
  `delete:448` (cascade:472), `_validateEmbedding:1066`, `_validateChunkEmbeddings:1087`,
  `_normalizeSections:1123`
- `models/TranscriptChunkRepository.js` — `saveChunk:56` (768 throw:282/383), `updateEmbedding:279`,
  `deleteChunks:218`
- `background.js` — `saveVideo` block `1367-1474`, `saveTranscriptChunks:1498` (embed:1577),
  `regenerateAIField:316`, `_generateSingleField:212`, `getEmbeddingsWithCache:54`,
  `deleteVideoFromDB:2336`
- `services/summary/AssemblePipeline.js` — `buildChunks:45` (groups by chapter, sets `repStart` once/chapter
  `:63` — **bug: wrong for sections 2…N**), `generateRSLeaves:295` (threads `repStart`),
  `buildSectionsArtifact:338` (**drops `repStart`** — must preserve + add `repEnd`)
- `services/Summarizer.js` — `generateSummary:59`, `_generateRSSummary:116`, `regenerateFromLeaves:171`,
  `buildSectionsArtifact` import:21
- `lib/ContextSelector.js` — `_performSearch:152` (summary-only call:173)
- `services/PipelineOrchestrator.js:1142`, `services/pipelines/AnalysisPipeline.js:523,543`,
  `services/archive/ToolCallingAgent.js:399,402` — live consumers
