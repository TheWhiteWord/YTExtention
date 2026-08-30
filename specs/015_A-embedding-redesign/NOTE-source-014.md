# STANDALONE NOTE — Embedding work is SPEC 015, NOT 014

> This note is **standalone** from `spec.md`. It preserves the embedding findings that were scoped
> earlier and rolled into the next branch (015-embedding). It is **deferred work** — do NOT act on it
> during 014. 014's scope is summary quality only (RS leaf + recursive assemble + structural
> `key_points` cap). When 015 opens, lift this note's body into the new spec's working notes.
>
> Source: retrieved from `main` (`specs/014-summary-pipeline-assemble/spec.md` `## Embedding (DEFERRED)`
> block, 2026-08-27). Kept here so the findings are not lost when working on the 014 branch, which does
> not carry that section.

---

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
