# Embedding workstream — 2027-01-01 digression

Status: **analysis complete, fix plan proposed, awaiting user sign-off** (step 3 of
the plan: docs recovered → design verified against code → fixes).

Triggered by: save fails with `ERROR: Embedding generation failed: Embedding must be
array or Float32Array` after the user's environment rebuild (new embedding model).

## Environment (user-provided, verified live from this machine)

- Inference: llama-swap at `http://127.0.0.1:8080`, OpenAI-compatible `/v1/*`.
- Generation/chat/agent model: `qwen-35B-A3B` (verified: `/v1/chat/completions` answers).
- Embedding model: served by llama-swap under the id **`embeddinggemma-2-q8`**
  (Q8_0, 271M, 768-dim, unit-norm output — verified: `/v1/embeddings` returns
  OpenAI shape `{"data":[{"embedding":[...768...]}]}`, norm 1.0).
- `/v1/models` on llama-swap lists: `embeddinggemma-2-q8`, `glm46v-vision`,
  `nemo-chonk-nano-95b-a7b`, `qwen-35B-A3B`.
- `POST /v1/embeddings` with `model: "embeddinggemma-2"` →
  `{"error":{"message":"no router for requested model","code":"not_found"}}`.
- `/api/embeddings` (Ollama-style) on llama-swap → 404. The extension correctly
  uses `/v1/embeddings`.
- Long input: 8001 chars → 1604 prompt tokens, accepted (embed model ctx 2048);
  no truncation issue at `MAX_TEXT_LENGTH = 8000`.

## Root cause of the save error (proven, not guessed)

1. `saveVideo` (background.js ~2300) calls `EmbeddingService.generateEmbedding(summary)`.
2. With `embedModel` set to a name llama-swap doesn't route (e.g. `embeddinggemma-2`
   instead of `embeddinggemma-2-q8`), the endpoint returns an error body;
   `AIClient.embeddings` (services/AIClient.js:294-299) finds no `data[0].embedding`
   → throws `Empty embedding from endpoint` → `generateEmbedding` catch
   (EmbeddingService.js:157) swallows it to `console.warn` and returns **null**.
3. `saveVideo` then calls `EmbeddingService.normalize(null)` (background.js:2301)
   → throws `Embedding must be array or Float32Array` (EmbeddingService.js:345)
   → save fails with exactly the reported message.

So: **configuration mismatch (embed model id) + a diagnostic gap** (the real HTTP
cause never reaches the user; it's only in a console.warn).

## Design (restored specs/) vs code — summary

Specs recovered from git (`04738a0^`, 244 files, local-only as intended; contract
suites now pass: `npm test` 439/439). Current design era is 010→015:

- Provider profile: `baseUrl` (stored without `/v1`; client appends `/v1/`),
  `model`, **`embedModel` required** (resolveEmbedModel throws if empty), apiKey.
- Embeddings: `POST {baseUrl}/v1/embeddings` `{input, model}` → OpenAI
  `data[0].embedding`. Dims model-dependent (`_resolvedDimensions`, warn on
  change); re-index flow is a Settings button + `embeddingReindexNeeded` flag
  (design WI2, partially implemented).
- Levels: **L1** summary → `videoEntry.embedding`; **L2** sections (RS leaves) →
  `sections[i].embedding` + contentHash; **L3** transcript chunks → lazy in
  `transcriptChunks` store. All stored normalized (dot = cosine). Tag/category
  dedup via embeddings at 0.85 threshold. Legacy `chunkEmbeddings` arrays dropped.
- Code matches this shape: save embeds L1+L2 before `videoRepo.create` (atomic,
  embed failure = save failure per 015_C Fix C — note 015_A/B docs say degrade;
  implemented behavior is fail-the-save).

## Proposed fix plan (step 3 — for user approval)

0. **User config (no code)**: provider = baseUrl `http://127.0.0.1:8080`,
   model `qwen-35B-A3B`, embedModel `embeddinggemma-2-q8`.
1. **Surface the real error**: `generateEmbedding` records the underlying error
   (HTTP status + body snippet / timeout / shape) on the service; the save path
   throws `Embedding generation failed: <real cause>` instead of the downstream
   `normalize(null)` message. Keep fail-the-save semantics (embeddings are
   fundamental; the entry is created atomically only with embeddings).
2. **Provider-agnostic response shape**: `AIClient.embeddings` accepts both
   OpenAI `data[0].embedding` and Ollama-style top-level `embedding`.
3. **baseUrl sanitization on read**: `getActiveProfile` strips trailing `/` and
   `/v1` like `saveActiveProfile` already does on write (prevents `/v1/v1/...`
   404s from stale storage).
4. **Settings probe covers embeddings**: `settings.testProvider` additionally
   POSTs a tiny `/v1/embeddings` with the configured `embedModel` and reports
   `{ reachable, embedOk, embedDim, embedModel, error? }` so a model-id mismatch
   is caught in Settings, not at save.
5. **Tests**: unit tests for (1) shape tolerance, (2) read-side sanitize,
   (3) testProvider embed probe (mocked fetch), (4) save-path error message
   includes the real cause when embedding fails (extend the real-router
   round-trip suite pattern with EmbeddingService stubbed to null).

## Open questions for the user

- Confirm embedModel id to configure: `embeddinggemma-2-q8` (the routed id).
- Fail-the-save on embedding failure (current implemented behavior, 015_C Fix C)
  vs degrade-with-flag (015_A/B docs)? Proposal: keep fail-the-save but with the
  real error message, plus the Settings probe to catch misconfig early.
- Re-index sweep (WI2) for existing entries after the model change: in scope now
  or later? (Entries saved with nomic-embed-text are 768-dim too, but different
  space — search across models is meaningless; the dim backstop won't catch it
  since both are 768.)

## 2027-01-01 — update: embeddings now pass (config); real issue = 0 RS leaves saved

User confirmed embedModel name was right; llama-swap just needed a refresh.
No re-index needed (no real saved entries). `npm test` 439/439 after specs restore.

### Diagnosis (verified docs-vs-code, 2027-01-01)

Save logs `Raw RS leaves saved (0, regen source)` / `L1 + L2 embeddings generated
(0 sections)`. Backend DOES produce sections: `generate-preview-insights`
(background.js:1448) returns `insights.sections` from
`Summarizer.generateSummary` -> `_generateRSSummary` -> `buildSectionsArtifact(leaves)`
(AssemblePipeline.js:345). The LEGACY UI carried them (SaveTab.js:401). The NEW
Svelte save flow drops them at three points:

1. `src/features/video/api/newVideo.ts` `generateVideoInsights` — bridge response
   type and `NewVideoInsights` omit `sections` (reads only summary/category/tags).
2. `src/features/preview/session.ts` `VideoDraft` has no `sections` field.
3. `newVideo.ts` `buildNewVideoSaveData` hardcodes `aiInsights.sections: null`.

Then PreviewDataTransformer maps null -> null, saveVideo sees `[]`, skips L2
(`sections.length > 0` guard), repo persists `sections: []`. Consequences:
no L2 section embeddings, and summary regen always falls back to the full
transcript pipeline instead of leaf replay (`regenerateFromLeaves` needs
saved sections; background.js:250-264).

Spec reference: 014 (RS = rigid+schema-forced leaves, one per chunk, 3-15/video,
shape {chapterIndex,title,text,entities,keyPoints,segStart,segEnd}) and 015_B §2/§4
(leaves persisted as regen source; L2 embed per section.text with contentHash).

### Fix plan (proposed 2027-01-01, awaiting sign-off)

1. `newVideo.ts`: carry `sections` through the bridge response type,
   `NewVideoInsights`, and `buildNewVideoSaveData(metadata, draft, sections?)'
   (normalized to the transformer's input shape) — keeps `VideoDraft` untouched
   (sections are not user-editable in the preview).
2. `NewVideoPreviewHost.svelte`: pass the loaded insights' sections into the save.
3. Backend safety net (optional, decide): in `saveVideo`, if a summary exists but
   sections are empty AND a transcript exists, re-derive leaves via the full
   pipeline (015_C Fix A fallback) instead of persisting 0.
4. Also in this workstream: surface the real embedding error at save
   (`generateEmbedding` records the underlying cause; save throws
   `Embedding generation failed: <cause>` instead of the downstream
   `normalize(null)` message). Keep fail-the-save semantics.
5. Tests: newVideo api/host tests (sections carried end-to-end into the save
   payload); extend `tests/integration/sidepanel-save-roundtrip.test.js` with a
   sections-carrying save asserting L2 embeddings land on the stored entry;
   background test for the error-surfacing change.

### Deferred (recorded, not now)

- AIClient.embeddings accepting Ollama-style top-level `embedding` too.
- `getActiveProfile` read-side baseUrl sanitize.
- Settings testProvider probing `/v1/embeddings` with embedModel (report dim/error).
- Re-index sweep (WI2) — not needed (no real entries).
- L3 transcriptChunks are created on demand during deep analysis, not at save
  (by design, 015_B §3).

## 2027-01-01 — implemented (user approved safety net + error surfacing bundled)

- Sections plumbing (frontend): `newVideo.ts` carries `insights.sections` through
  the bridge type, `NewVideoInsights`, and `buildNewVideoSaveData(metadata, draft,
  sections?)`; `NewVideoPreviewHost` passes them at save. Integration proof:
  round-trip suite Test 10 — sections-carrying save lands `entry.sections` with
  Float32Array L2 embeddings + contentHash (10/10).
- Backend: `saveVideo` safety net re-derives RS leaves via the full pipeline when
  summary exists but sections are empty and a transcript exists (never fails the
  save itself); `EmbeddingService.lastError` records the real cause and the save
  now throws `Embedding generation failed: <real cause>` instead of the downstream
  `normalize(null)` message. New suite `Save Embedding Sections & Errors` 4/4.
- Verification: `npm run verify:ui` green (387/387 UI tests), `npm test`
  **444/444, 0 failed**.

Commits: (sections plumbing) + (safety net & error surfacing) + this doc.

## 2027-01-01 — live verification against llama-swap (this machine, 127.0.0.1:8080)

- After the llama-swap refresh, `embeddinggemma-2` routes (alias of
  `embeddinggemma-2-q8`): POST /v1/embeddings returns OpenAI shape, 768-dim.
- Node probe driving the REAL services with profile { baseUrl:
  http://127.0.0.1:8080, model qwen-35B-A3B, embedModel embeddinggemma-2 }:
  - `EmbeddingService.generateEmbedding` -> Float32Array dim=768 (live).
  - `Summarizer.generateSummary` on a 3-segment transcript -> prose summary +
    `sections: 1` leaf {title, text: "TOPIC:…KEY POINTS:…", segStart, segEnd}
    in 4.6s (real videos yield 3-15 leaves per spec 014).
  - `generateSectionEmbeddings(sections)` -> 768-dim per section, tagged
    { embeddingDim: 768, embeddingModel: 'embeddinggemma-2', contentHash }.
- Conclusion: pipeline + embeddings are healthy end-to-end; the 0-sections save
  was the frontend drop (fixed in ede3606) with a backend safety net (fe8bf2d).

## Follow-up ideas (opinion, 2027-01-01 — consider at the proper stage, not now)

Correctness:
1. Search gates on dim only, not (embeddingModel, embeddingDim) — EmbeddingStore
   :108/:166. Same-dim model swaps (nomic-embed-text vs embeddinggemma-2, both
   768) silently mix vector spaces. Filter by model+dim; treat untagged legacy
   entries as stale.
2. Unguarded null query embeddings in AnalysisPipeline (:1003/:1012, :1250/:1271,
   :911) -> TypeError instead of LLM-only fallback when the embed endpoint fails.
3. Sections have two homes (aiInsights.sections vs entry.sections); regen reads
   `source.sections || source.aiInsights?.sections`. Normalize to one canonical.
4. Fallback full-pipeline regen can rewrite leaves -> re-embed changed L2 sections
   (contentHash compare) so section vectors don't go stale.

Agent relevance (uses existing assets):
5. Tag/category embeddings are stored but used only for dedup; use them in
   retrieval to boost candidates sharing tags with the context video
   (CategoryRepository:204-217 related-category similarity is unused).
6. Hybrid scoring: cosine + collection co-membership + recency + watch status +
   tag overlap (ConnectionDiscovery:301 notes tag signals as future work).
7. L3 chunk rerank for verbatim chat questions: section-pooled pre-filter ->
   chunk-level rerank within top few videos (015_A T8: sections missed 3/9
   orphan verbatim queries, chunks 9/9; Tier-B was deferred pending user decision).
8. Pass the context video's tag/category/collection ids in buildChatContext so
   the orchestrator can bias retrieval.
9. Multi-query expansion for plain chat retrieval (rephrase 2-3x, union results).
10. Batch L2 embed calls at save: /v1/embeddings accepts input as an array on
    llama.cpp/swap-style servers; generateSectionEmbeddings is N sequential calls.
11. Surface provenance in chat answers: matchedSection + transcript window ->
    jump-to-player timestamp link on source cards (015_A T5).

Top 3 when we get there: #1, #7, #5 (plus small #2 with #1).

## 2027-01-01 — tag duplication & counting fix (save process)

Live save logs showed suggestedTagIds with 8 entries / 4 unique ids and tag
usage inflated to 8 in one save. Root cause: create() resolves userInputs.tags
and aiInsights.generatedTags separately; _resolveRefToId incremented usage per
name even when getOrCreate reused an existing tag via semantic dedup, and
_resolveRefsToIds never deduped resolved ids. Also TAG_DEDUP_THRESHOLD 0.85
over-merged short phrases with 768-dim embeddings (fireworks-ban ->
fireworks-safety at 0.866).

Fix: _resolveRefsToIds dedupes refs and resolved ids (order preserved) and
counts usage at most once per id per call via a shared countedIds Set; create()
shares one Set across both tag lists; TAG_DEDUP_THRESHOLD 0.85 -> 0.93 (category
stays 0.85). New suite Tag Dedup & Counting 4/4 (dedup, semantic merge at 0.95,
no-merge at 0.87, duplicate names). npm test 448/448, UI 387/387.
