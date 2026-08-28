# Spec 014 — Summary pipeline: assemble, don't re-summarize (+ final-call context cap)

**Status:** Draft (PRIORITY over embedding — user decision 2026-08-27)
**Branch (proposed):** `014-summary-pipeline-assemble` (cut from `main` after 013 merges)
**Parent:** 013 (transcript-only summary established; regenerate path built). 014 fixes the
*quality* of the summary the pipeline already produces.

## Context — confirmed from code read (services/Summarizer.js, 2026-08-27)

The user reports final summaries are poor quality / sometimes "overwhelm the model." Investigation
of the actual LLM calls confirms the design logic is flawed. Two-stage pipeline:

- **Stage 1 — per-section summaries** (`_summarizeChunk` 404, `_summarizeChapter` 358): each ~4KB
  chunk (or chapter) gets a "Detailed Summary" prompt (lines 500-513), asking for 4-30 sentences.
  This is a SUMMARY of raw transcript.
- **Stage 2 — final synthesis** (`_synthesizeFinalSummary` 425-478): concatenates ALL stage-1
  summaries (`combinedText`) and sends ONE prompt telling the model to "Synthesize these N section
  summaries into a unified, comprehensive video summary" with length guidance up to `65-85 sentences`.

User's hypothesis (verified correct): the final prompt should ASSEMBLE the previous summaries, not
re-summarize them — summarizing summaries compresses further instead of making the summary more
complete. The code confirms this and adds two more defects.

## Confirmed defects (with line evidence)

**Defect 1 — final prompt re-summarizes instead of assembling.**
`_synthesizeFinalSummary` line 461: `Create a DETAILED summary that: - Covers ALL major topics...
- Preserves specific details...`. This is a summarization instruction on already-summarized text.
Stage-1 outputs are already condensed ~10×; the final pass condenses them AGAIN. Result: reduction,
not completeness. The "comprehensive" target length fights a model told to summarize summarized
input. Fix: final call must INTEGRATE/ASSEMBLE section summaries (treat each as authoritative content
to include), not re-condense.

**Defect 2 — final call can overflow context (the "overwhelm" symptom).**
- `_callOllama` uses a FIXED `maxTokens: 12000` (line 565) for every call, including the final.
- The final prompt concatenates ALL section summaries as one monolithic `combinedText` (line 426-429).
  There is NO second-level chunking / map-reduce at the top level. For a long video (many sections),
  `combinedText` + 65-85-sentence output can exceed the model's context → truncation/garbling. This
  is the "sometimes overwhelming the model / poor quality" failure. Fix: cap the final input; if it
  exceeds a budget, split section summaries into groups, synthesize each group, then assemble
  (map-reduce), instead of one 12000-token monolith.

**Defect 3 — stage-1 input is silently truncated (early info loss).**
`_summarizeChunk` line 409 and `_summarizeChapter` line 361 both do `text.slice(0, 2000)` — the chunk
text is truncated to 2000 chars before summarization, even though chunks are up to 4000 chars
(`maxTokensPerChunk = 1000` → 4000 chars, line 28). So stage 1 drops ~half the chunk content, and
the loss is permanent before it reaches the final call. Fix: stop truncating; summarize the full
chunk (or raise the slice to match chunk size).

**Defect 4 — chapter structure lost by the final call.**
`summarizeByChapters` (104) produces ordered chapter summaries, but `_synthesizeFinalSummary` receives
only the flattened `combinedText` (line 426-429) — chapter titles/order are NOT passed to the final
prompt. So chapter-aware input collapses to a flat list at the final stage, losing narrative order.
Fix: pass chapter title + order with each section summary into the final assembly prompt.

## Variable attachment per summary type (what the user asked to investigate)

| Type | Prompt carries | Source |
|------|----------------|--------|
| chunk (`_summarizeChunk` 404) | `Context: {timestamp or "Part of: <title>"}` + `Content` (TRUNCATED 2000) | 405-410 |
| chapter (`_summarizeChapter` 358) | `Chapter: <title>` + `Content` (TRUNCATED 2000) | 360-362 |
| within-chapter sub-chunk (`_chunkWithinBoundary` 251 → `_synthesizeChapterSummary` 380) | hardcoded "Synthesize these chunk summaries into a coherent chapter summary (3-5 sentences)" — correctly says "synthesize", but the result is re-summarized again at the final stage | 380-386 |
| final (`_synthesizeFinalSummary` 425) | NO chapter structure; flat `combinedText` of all summaries; length guidance 10-85 sentences | 455-473 |

Note the within-chapter synthesizer (380) already uses assemble-language ("Synthesize these chunk
summaries"), but then `_synthesizeFinalSummary` re-summarizes its output — so the good instinct is
undone at the top level.

## Fix direction (agreed)

1. **Final call = assemble, not summarize.** Rewrite `_synthesizeFinalSummary` to instruct: "You are
   given N section summaries (in order, with chapter labels). Produce ONE coherent video summary that
   INTEGRATES them — preserve their facts, examples, structure, and order; do not re-condense; treat
   each section summary as authoritative content to include." Drop "covers all major topics / preserve
   specific details" summarize-language.
2. **Cap/segment the final input.** If `combinedText` exceeds a token budget, do a second map-reduce
   (group section summaries → synthesize each group → assemble) instead of one 12000-token monolith.
   Consider raising the final `maxTokens` and guarding input length.
3. **Stop truncating stage-1 input at 2000** — summarize the full chunk (align slice with chunk size).
4. **Preserve chapter structure into the final call** (pass chapter title + order per section summary)
   so assembly keeps narrative order.
5. Keep `_callOllama` non-blocking / error-tolerant (consistent with 013 embedding handling).

## Feedback integration into summaries (014 scope)

**Status: in-scope for this branch** — not deferred. The summary pipeline and feedback injection are the
same surface; 014 must leave feedback working correctly under the new assemble semantics.

### Current state (shipped in 013 P4)
User guidance reaches the summary via **one path only — the final/aggregation level**, reusing
`Summarizer._refineSummaryWithFeedback` (a single extra `_callOllama` call after the normal pipeline).
Two distinct inputs flow through it:

- **First generation (initial "AI guidance" field):** `SaveTab` sends `userContext.naturalInput`;
  `generate-preview-insights` (`background.js:718`) passes it as `feedback` to `generateSummary`.
  Summary-scoped only — category/tags receive the shaped summary as context but never the raw guidance
  string (enforced + unit-tested: `testInitialGuidanceReachesSummaryOnly`).
- **Regeneration (preview pre-save + saved post-save):** `_generateSingleField` passes the user's
  regenerate feedback as `options.feedback` to `generateSummary`. Category/tags use the dedicated
  `PromptTemplates.generateRegenerationPrompt` (injects `## User Feedback`); tags remain overwrite
  (not additive), confirmed desired.

In both cases the directive is applied **after** chunk/chapter summarization; the section prompts
(`_summarizeChunk` 404, `_summarizeChapter` 358) carry no feedback today.

### Investigation — where should the directive be injected? (014 deliverable)
The current "final-level-only" choice is the *easiest working* option, not a proven-best one. 014 must
determine the optimal injection point(s) and implement the chosen design:

1. **Final level only (current):** directive steers the assembled summary. Pros: simple, one extra call.
   Cons: section drafts are blind to the directive, so "focus on technical details" can't bias *which*
   content is extracted at section level — only how the final is reshaped. Low-signal moments may be
   lost in stage-1 before the final call sees them.
2. **Chunk/chapter level only:** inject the directive into each `_summarizeChunk`/`_summarizeChapter`
   prompt so sections are extracted already biased toward the directive. Pros: influences what is kept at
   the source. Cons: N extra injections; risk of over-biasing; consistency across chunks harder.
3. **Both levels:** directive in section prompts AND final refinement. Pros: most control. Cons: most
   tokens/calls; possible redundancy/contradiction if not phrased carefully.

The investigation must cover **both first-generation and regeneration** (they share
`_refineSummaryWithFeedback`, so the conclusion applies to both).

**Hard constraint from 014's primary fix:** once the final call becomes *assemble, not re-summarize*,
the final-level refinement prompt MUST be re-expressed to *edit/assemble toward the directive* rather
than re-summarize — otherwise it fights the new assemble instruction. So 014's summary-pipeline change
and its feedback-injection change are coupled and must land together.

**Decision record:** "final level only" is the deliberate interim answer as of 013 merge; 014 owns the
definitive resolution (may move injection to chunk/chapter and/or both).

## Acceptance (for 014)

1. Final summary preserves the content of all stage-1 section summaries (no further ~10× compression
   at the final stage) — verifiable by comparing section-summary token/info content vs final.
2. Long videos (many sections) no longer overflow the final call — final input is capped / map-reduced.
3. Stage-1 summaries cover the full chunk (no 2000-char silent truncation).
4. Chapter titles/order survive into the final assembly.
5. No regression to 013 (transcript-only; no title/description fallback).

## Embedding (DEFERRED → becomes Spec 015, not opened yet)

The embedding work the user previously scoped is rolled into the next branch. Preserved findings:

- **When embeddings fire (confirmed):** only at save (gated on `aiInsights.summary`,
  `background.js:1304`) + `processVideoWithAI` (1700); transcript-chunk embedding at save-transcript
  time (1460). Three levels: summary / sections / chunks via `EmbeddingService.generateMultiLevelEmbeddings`.
- **Preview never persists embeddings (correct, preserve):** preview generate/regenerate updates
  display only; pre-save regenerate is now ALLOWED (013 P4 unblocked it) and routes via `generate-ai-field`
  (no persist). Post-save regenerate persists via `regenerateAIField`.
- **regenerateAIField (013 P4) does NOT re-embed** → summary-regenerate leaves `sections[].embedding` stale.
- **CLARIFICATION (user confusion 2026-08-27):** a successful summary *regeneration* does NOT prove embeddings
  work, and does NOT even consume embeddings. `generateSummary` / `_generateSingleField` consume the
  RAW transcript TEXT (`videoData.transcript`, persisted at save — confirmed live: hasTranscript:true).
  `_selectSourceAndStrategy` (210) returns a transcript strategy only if `videoData.transcript` exists;
  it never reads `sections[].embedding` / `transcriptChunk.embedding`. So summary regen is independent
  of any vector.
- **Two embedding calls, one resolver:** both `saveTranscriptChunks` (1513 → `generateEmbedding`) and
  `generateMultiLevelEmbeddings` (1365/1763 → `generateEmbedding`) go through the SAME
  `EmbeddingService.generateEmbedding` → `resolveEmbedModel()` (90). The live "Generated 4/4 transcript
  chunk embeddings" (1530) was from an EARLIER save-transcript run when the embeddings model resolved;
  the later "No embeddings model configured" (22) is the same resolver now returning unset (015 OPEN
  bug (a) — the embeddings-model setting is separate from the chat model and was cleared/unset). So the
  two logs are different runs/config states, not two code paths with different resolvers.
- **Summary regen needs NONE of this:** `generateSummary` / `_generateSingleField` read RAW transcript
  TEXT only (`videoData.transcript`; `_selectSourceAndStrategy` 210 returns a transcript strategy iff
  `videoData.transcript` exists — never reads `sections[].embedding` / `transcriptChunk.embedding`). So
  "summary regenerated fine" is independent of both embedding calls. Transcript TEXT availability ≠
  embedding availability. The two facts are consistent, not contradictory.
- **OPEN bug:** embeddings "not working" end-to-end. Investigate at 015 start: (a) embedding endpoint/
  model resolution under 010 single-endpoint model — `generateMultiLevelEmbeddings` may need its own
  model separate from `resolveTaskModel`; (b) `EmbeddingStore` / `transcriptChunkRepo.updateEmbedding`
  write succeeds + dimension matches `semanticSearch`/`ContextSelector`; (c) the 1304 summary-gate skips
  embeddings on offline saves; (d) consumer/search actually reads `sections[].embedding` +
  `transcriptChunk.embedding`. Reproduce with a real endpoint + summarized video first.
- **Agreed solution for regenerate (015):** regenerate-summary re-embeds ONLY summary/section levels
  via `generateMultiLevelEmbeddings({ summary, sections, transcriptChunks: [] })`, non-blocking, no
  chunk re-embed. Honors "don't re-run the whole embedding process on regenerate."

### Sequence-consistency defect (confirmed live 2026-08-27, no re-run needed)
The save-then-embed ordering leaves the stored video entry with **stale embedding metadata**:
- `saveVideo` (1202) calls `videoRepo.create` (1271) **first**, while transcript chunks + embeddings
  do not yet exist. The AI Insights block written at that point (VideoEntryRepository ~371) carries
  `hasEmbedding:false, embeddingDimensions:0, hasChunkEmbeddings:false, chunkCount:0`.
- **After** the save, `saveVideo` generates + stores transcript chunks (1303 `saveTranscriptChunks`,
  which DOES embed + persist the 4 chunks) and the multi-level embeddings, then updates the entry with
  `sections` only (1347 `videoRepo.update({ sections })`). It **never writes back** `hasChunkEmbeddings`,
  `chunkCount`, or `hasEmbedding`/`embeddingDimensions`.
- Net result: entry persisted with `chunkCount:0` / `hasChunkEmbeddings:false` even though 4 chunks +
  embeddings now exist in `TranscriptChunkRepository`. Consumers reading `entry.chunkCount` /
  `entry.hasChunkEmbeddings` get permanently-stale false/0 → semantic search / "has embeddings" UI
  shows wrong state. The actual chunk embeddings ARE stored (just the parent-entry flags are not
  refreshed post-save).
- **015 fix:** after the post-save embedding block, update the video entry's embedding flags
  (`hasChunkEmbeddings:true`, `chunkCount`, `hasEmbedding`, `embeddingDimensions`) to reflect what was
  actually generated — OR generate chunks/embeddings *before* `videoRepo.create` so the initial write is
  correct. Also confirm the summary-level embedding from `generateMultiLevelEmbeddings` is attached to
  the entry (currently only `sections` is written back at 1347).
- **Endpoint gap seen live:** `EmbeddingService.js:123 "No embeddings model configured. Open Settings →
  AI Endpoint and set the Embeddings Model"` — the embedding model is a separate setting from the chat
  model and was unset; until configured, `generateMultiLevelEmbeddings` aborts. 015 must ensure the
  embeddings model is resolved (likely its own `resolveEmbeddingModel`) and surface a clear UI state
  rather than silently skipping. This is the "not working end-to-end" root cause for the user.

- **Catalog lifecycle vs embeddings (015 — NEW, added 2026-08-27):** beyond the save path, 015 must audit
  how library entries are **updated**, **post-save regenerated**, and **deleted**, and whether embeddings stay
  consistent at each step:
  - **Update (save-over-existing):** the 013 `videoRepo.create` upsert-on-`videoEntryId` (commit `0db8418`) now
    overwrites the entry — but does it also refresh `hasChunkEmbeddings`/`chunkCount`/`hasEmbedding`/
    `embeddingDimensions` and re-embed (or preserve) the stored transcript chunks? Confirm update does NOT leave
    stale embedding flags/chunks behind, and does NOT silently drop existing chunks when only summary/metadata changes.
  - **Post-save regeneration (`regenerateAIField` / DetailView):** summary regen already does NOT re-embed (known
    gap, solution B above). Audit category/tags regen too — do they touch `suggestedCategoryId`/`suggestedTagIds`
    only (safe) or incidentally invalidate embedding-derived data? Confirm regen never orphans chunk embeddings.
  - **Delete:** when a video entry is removed, are its `TranscriptChunkRepository` rows + their `transcriptChunk.embedding`
    vectors deleted too, or do they leak (orphaned chunks/vectors bloating the store and polluting semantic search)?
    Verify delete cascades to chunks, or document that it must (015 fix).
  - Net: 015 must define the embeddings sync contract for all three lifecycle ops (update / regen / delete), not just save.

**Sequence:** finish 014 (summary quality) → then cut `015-embedding` from the 014-merged `main`,
starting from the notes above. Do NOT open 015 yet.

---

> ## ⚠️ STANDALONE NOTE — Embedding work is SPEC 015, NOT 014
>
> The `## Embedding (DEFERRED → becomes Spec 015)` block above (lines 140-220) is **preserved here as a
> working note only**. It is rolled into the next branch (015-embedding) and must **not** be acted on
> during 014. 014's scope is summary quality (RS leaf + recursive assemble + structural `key_points` cap)
> only — see Goal/Acceptance above.
>
> **Do not forget, for 015 start:**
> - Embeddings fire only at save (`background.js:1304` gate + `processVideoWithAI` ~1700) and
>   transcript-chunk embed at save-transcript (~1460); three levels via `generateMultiLevelEmbeddings`.
> - `regenerateAIField` (013 P4) does NOT re-embed → summary-regenerate leaves `sections[].embedding` stale.
> - Summary regen reads RAW transcript TEXT, not vectors — independent of embeddings entirely.
> - OPEN bug: embeddings "not working" end-to-end — resolver/endpoint gap (embedding model is a separate
>   setting, was unset); sequence-consistency defect (stale `chunkCount`/`hasChunkEmbeddings` flags after
>   save); catalog lifecycle (update/regen/delete) embedding-sync contract undefined.
> - **015 fix shape:** re-embed only summary/section levels on regenerate (non-blocking); refresh
>   entry embedding flags post-save; cascade delete to `TranscriptChunkRepository`; resolve embeddings
>   model independently of chat model.
>
> When 015 opens, lift this block verbatim into the new spec's working notes. Do NOT prune it from 014
> until 015 has captured it (avoid single-source loss).
