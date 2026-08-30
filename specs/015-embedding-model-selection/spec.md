# Spec 015 — Embedding Model Selection

**Branch:** `015-embedding`
**Scope:** Embeddings must run reliably, and the embedding model must be a
**named, required** configuration — no server-side auto-detect. This removes
dimension surprises at embed time and makes the re-index UX a clean save-time
event (Work Item 2).

This spec is **open** — further embedding-related work lands here as new
top-level sections. What is below is Work Item 1 (resolved) and Work Item 2
(design recorded; implementation deferred).

---

## Context

The Settings UI has an **Embeddings Model** field (`sidepanel/SettingsTab.js`
↔ `aiEmbedModel`). Originally it supported two states: named, or empty
(auto-detect the endpoint's default). **Decision (revised): the field is
REQUIRED.** The empty/auto-detect path was removed because it made the
embedding dimension a runtime surprise — we could not know the dimension up
front, so a model swap silently produced a mixed-dimension library and broke
search. Naming the model is the only way to keep retrieval consistent without
surrendering the "works on any endpoint" goal to a quality-killing coercion
hack (truncate/pad).

### Root cause (verified against code, Work Item 1)

`services/EmbeddingService.js:18-26` `resolveEmbedModel()` hard-threw when
`embedModel` was empty. Work Item 1 first implemented auto-detect (return `''`),
then — by decision — that was reversed: empty `embedModel` is again a loud
misconfiguration because the UI now requires it. The dimension guard was also
softened (no hard 768 gate) so a non-768 named model is accepted; Work Item 2
turns that softened guard into an actionable re-index signal.

---

## Work Item 1 — Robust embed-model resolution (RESOLVED, commit `1c35823`, revised)

### Goal
Embeddings run for a **named, required** embed model. The empty-field
auto-detect path is **removed**; an empty `embedModel` reaching `resolveEmbedModel`
is a loud, actionable misconfiguration (the Settings UI already blocks save
without it — Work Item 2 tightens the UI validation).

### Decisions (locked)
- **Embed model is required.** `resolveEmbedModel()` throws an actionable error
  if `profile.embedModel` is empty ("Open Settings → AI Connection and set the
  Embeddings Model (required)"). No endpoint-default / auto-detect path.
- **`aiClient.embeddings(model, text)` still sends `model`** when non-empty
  (verified `AIClient.js:251-256`) — now always non-empty.
- **Dimension guard softened, not removed.** `generateEmbedding` accepts any
  real vector length (a vector of the "wrong" size is still usable). The actual
  dimension is recorded in `EmbeddingService._resolvedDimensions` on first call.
  A different length on a later call is a **warning** — the re-index trigger for
  Work Item 2 (post-WI1 behavior: still warns, no hard crash).
- The Settings UI two-state design is replaced by one state: **must name a model.**

### Acceptance criteria (verified by `embedding-service.test.js`, 7/7)
1. Named `embedModel` → that id is sent to `aiClient.embeddings`, vector returned.
2. Empty `embedModel` → `resolveEmbedModel()` throws actionable error.
3. `baseUrl` unset → throws "no endpoint configured" (actionable).
4. Non-768 vector accepted (no throw) — `text-embedding-3-small` = 1536 etc.
5. Empty/garbage response → `null` (graceful), not a silent success.
6. Effective model logged once per `generateMultiLevelEmbeddings` run.
7. Full unit suite: 264 passed, 0 failed (no regression).

### Out of scope (this item)
- Re-indexing on model/dimension change, retrieval consistency across mixed
  dims, batch-embed tuning — **Work Item 2**.

---

## Work Item 2 — Required model + re-index on change (DESIGN, deferred impl)

### Problem
A saved entry's embedding carries no record of *which* model/dimension made
it. If the active embed model changes (cases below), new embeds use the new dim
while old entries keep the old one → cosine search silently degrades.

The three trigger cases all reduce to **one event — the embedding model
identity changed** (cloud/local-only differ in *who* changed it):
- (a) cloud provider silently swaps its embedding endpoint's underlying model,
- (b) local provider swaps its embedding model,
- (c) user sets a different named embed model.

No coercion (truncate/pad) — it destroys semantic geometry. The fix is a
**re-index event**, not a dimension conversion.

### Decisions (locked)
1. **Settings: Embeddings Model is required** when embeddings are enabled.
   Empty → reject save with an actionable message. (Removes zero-config
   auto-detect; accepted trade for consistency.)
2. **Schema tag every embedding.** Each embedded entity (summary, per-section,
   per-chunk) stores `embeddingModel` + `embeddingDim` alongside the vector.
   Without this, "search only current-model entries" is impossible.
3. **Detect at embed time, alert in Settings (your UX).** When `generateEmbedding`
   produces a vector whose `dim` (or, for a named model, `model`) ≠ the library's
   canonical stored value, set `embeddingReindexNeeded = true` + record
   `detectedModel`/`detectedDim`. Settings shows a **yellow-triangle box +
   "Re-index embeddings"** button when that flag is set. (Save-time also flags
   when the user changes the model name — but cloud-side swaps are only caught
   here at embed time.)
4. **Re-index action.** Button runs a background sweep re-embedding every stored
   entry (summary/sections/chunks) at the current model. Progress indicator;
   clears `embeddingReindexNeeded` on completion. Runs **concurrently** with new
   saves (new saves embed at the new dim; old entries filter out of search until
   swept) — not blocking.
5. **Search/retrieval filters to current model+dim** until re-indexed. Honest
   degradation: old entries remain stored and visible, just excluded from
   similarity search.
6. **Dimension backstop for named models.** Even when names match, if returned
   dim ≠ canonical, flag re-index (catches a same-name silent swap). Cheap.

### Acceptance criteria (for implementation)
1. Saving Settings with empty Embeddings Model is blocked (actionable message).
2. Every new embedding persists `embeddingModel` + `embeddingDim`.
3. Embedding at a new dim/model sets `embeddingReindexNeeded`; Settings shows
   the yellow box + button.
4. "Re-index embeddings" re-embeds all stored entries at current model; progress
   shown; flag cleared on completion.
5. Until re-indexed, similarity search returns only current-model+dim entries;
   no silent mixed-dimension results.
6. Concurrent new saves during a re-index do not corrupt the sweep.

### Out of scope (this item)
- Batch-embed + retry/backoff tuning (later Work Item).
- Auto background re-index without explicit user click (kept explicit by design).

---

## ⚠️ STANDALONE NOTE — further Work Items go HERE, not in other specs

This spec is the home for branch `015-embedding`'s remaining work. When the next
embedding item is scoped (batch-embed tuning, etc.), add it as a new top-level
`## Work Item N` section above this note. Do **not** prune this note until the
branch's embedding work is fully captured.

---

## Reference map (verified paths)
- `services/EmbeddingService.js:18-26` — `resolveEmbedModel()` (empty → throw; required model)
- `services/EmbeddingService.js:39-42` — `_resolvedDimensions` (recorded dim, re-index backstop)
- `services/EmbeddingService.js:90` — `aiClient.embeddings(await resolveEmbedModel(), text)`
- `services/EmbeddingService.js:103-116` — response validation; records `_resolvedDimensions`
- `services/AIClient.js:251-256` — `embeddings(model, text)` forwards `model` when non-empty
- `services/ProviderProfile.js:13` — `embedModel: ''` (now a misconfig, not a default)
- `services/ProviderProfile.js:25-53` — `PRESETS` seed `embedModel` (ollama → `nomic-embed-text`)
- `sidepanel/SettingsTab.js:150,219,247,317,335,352` — `aiEmbedModel` read/write
- `background.js:1430` and `1852` — `generateMultiLevelEmbeddings` call sites
- `tests/unit/services/embedding-service.test.js` — suite (7/7) — required-model + guards
