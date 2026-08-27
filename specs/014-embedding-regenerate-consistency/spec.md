# Spec 014 — Embedding: end-to-end fix + regenerate consistency

**Status:** Draft (NOT started — scheduled for later; 013 branch is the active work)
**Branch (proposed):** `014-embedding-regenerate-consistency` (cut from `main` after 013 merges)
**Parent:** 013 (summary clobber fixed; regenerate path established). 014 is the follow-up the user
explicitly deferred: embedding is currently *not working end-to-end* and also goes stale on
summary-regenerate. Both are captured here so the future run starts from facts, not re-discovery.

## Context — what we already know (from code read during 013, 2026-08-27)

### A. When embeddings are generated today (confirmed in code)
Embedding code lives ONLY in `background.js`, in three call sites:
- `saveVideo` step 8 — `background.js:1302-1352`. Gated by `if (transformed.aiInsights?.summary)`
  (line 1304). If the saved entry has no summary (offline save / no preview summary merged), this
  block is SKIPPED entirely → no embeddings at save.
- Transcript-chunk save — `background.js:1460-1478`. Each chunk gets
  `EmbeddingService.generateEmbedding(chunk.text)` at save-transcript time, regardless of summary.
- `processVideoWithAI` — `background.js:1700-1746`. After summary/category/tags are produced, runs
  the same `generateMultiLevelEmbeddings({ summary, sections, transcriptChunks })`.

`generateMultiLevelEmbeddings` (services/EmbeddingService.js) produces three levels: summary
embedding, section embeddings (from `SemanticChunker.chunkSummary(summary, chapters)`), and
transcript-chunk embeddings. Summary+section embeddings are written to `videoRepo.update(..., {sections})`;
chunk embeddings to `transcriptChunkRepo.updateEmbedding(...)`.

### B. Preview never persists embeddings (confirmed — satisfies the user's core requirement)
- The preview modal generate/regenerate only updates in-memory display
  (`PreviewModal.updateRegeneratedField`, `SaveTab.handlePreviewRegenerate` → `regenerate-ai-field`).
  Nothing is written to storage until the user clicks **Save**.
- `PreviewModal._handleRegenerate` (lib/PreviewModal.js:1630-1632) refuses pre-save:
  `'Cannot regenerate - video entry not saved yet'`. So the preview-phase regenerate loop the user
  worried about does not even fire before save.
- Conclusion: a user regenerating the summary in the preview N times before saving incurs only
  summarization calls — zero embeddings, zero DB writes. **This behavior is correct; preserve it.**

### C. The regenerate handler does NOT re-embed (confirmed)
`regenerateAIField` (background.js:214, built in 013 P4) only re-summarizes and calls
`VideoEntryRepository.updateAIInsights`. It never calls `EmbeddingService`. So regenerate-summary
does NOT re-run the whole multi-level pipeline.

## Problem 1 — embeddings are not working end-to-end (OPEN, needs investigation)
User states embedding "is not working" currently. Root cause NOT yet confirmed. Candidate areas to
investigate when 014 starts (do not assume — verify each):
1. Endpoint/model: `generateMultiLevelEmbeddings` / `generateEmbedding` need an embedding endpoint.
   Is the active provider profile configured with an embedding model? Does `EmbeddingService` route
   to the right endpoint under the 010 single-endpoint model? (cf. `resolveTaskModel` only resolves
   the workhorse; embeddings may need a separate embedding-model resolution.)
2. Storage: `EmbeddingStore` / `transcriptChunkRepo.updateEmbedding` — does the write succeed?
   Is the embedding dimension consistent with what `semanticSearch` / `ContextSelector` expects?
3. Trigger coverage: embeddings only fire when a summary exists (1304 gate). If summaries are often
   empty (offline saves), embeddings are silently skipped — is that the "not working" symptom, or is
   it a hard failure (endpoint error caught at 1352/1747, logged, non-blocking)?
4. Consumer side: does `semanticSearch` / related-video actually read `sections[].embedding` and
   `transcriptChunk.embedding`? A broken consumer would look like "embeddings not working" even if
   generation is fine.

**Action for 014 start:** reproduce with a real endpoint + a saved video that has a summary; capture
whether generation, storage, and search all succeed. Then fix the actual broken link.

## Problem 2 — regenerate-summary leaves embeddings stale (CONFIRMED gap, agreed solution B)
After a post-save summary regenerate, `updateAIInsights` writes the new `summary`, but the derived
`sections[].embedding` (and any summary-level embedding) are NOT refreshed — they still reflect the
OLD summary. Transcript-chunk embeddings are unaffected (they're transcript-derived, unchanged).
So semantic search / related-video become inconsistent with the regenerated summary until the next
full `processVideoWithAI` run.

### Agreed solution (user-approved, 2026-08-27)
**Re-embed only the summary/section levels on regenerate-summary** — NOT the chunk level (transcript
is unchanged). In `regenerateAIField`, for the `summary` branch, after `updateAIInsights`:
- Re-chunk the new summary: `const sections = await SemanticChunker.chunkSummary(newSummary, entry.chapters || [])`
- `const embeddings = await EmbeddingService.generateMultiLevelEmbeddings({ summary: newSummary, sections, transcriptChunks: [] })`
  (pass empty transcriptChunks so only summary+section levels are generated — the method must tolerate
  missing/empty `transcriptChunks`; verify it doesn't error when `transcriptChunks` is `[]`/absent).
- Write back `sections` (with `embedding`) via `this.videoRepo.update(videoEntryId, { sections: sectionsWithEmbeddings })`.
- Do NOT touch `transcriptChunkRepo` (chunks unchanged).

This keeps embeddings consistent with the regenerated summary without re-running transcript-chunk
embeddings (honors the user's "don't go through the whole embedding process again on regenerate").

### Guardrails for solution B
- Wrap in try/catch like 1304/1747: embedding errors must NOT fail the regenerate (best-effort,
  non-blocking), matching existing behavior.
- If no embedding endpoint is configured, `generateMultiLevelEmbeddings` will fail → caught → summary
  still updated via `updateAIInsights` (already done before B runs). B is additive.
- Verify `generateMultiLevelEmbeddings` with `transcriptChunks: []` produces `chunkEmbeddings: []`
  and doesn't throw (read EmbeddingService before implementing).

## Non-goals (explicit)
- Do NOT change the preview flow (it must keep not persisting embeddings — see B above).
- Do NOT add embeddings to the preview regenerate (pre-save entries have no videoEntryId; blocked).
- Do NOT re-embed transcript chunks on summary regenerate (they are unchanged).

## Acceptance (for 014)
1. Embeddings generate + store + are retrievable by semantic search for a saved, summarized video
   (investigation of Problem 1 closed with a fix or a documented root cause).
2. Regenerate-summary post-save refreshes `sections[].embedding` to match the new summary; transcript
   chunk embeddings unchanged; regenerate does not re-run chunk-level embedding.
3. Embedding failure (no endpoint) does not break save or regenerate (non-blocking, logged).
4. Preview regenerate (pre-save) still persists nothing — unchanged from current correct behavior.

## Open questions to resolve at 014 start
- Does `EmbeddingService.generateMultiLevelEmbeddings` need its own model/endpoint resolution separate
  from `resolveTaskModel`? (Embeddings often use a distinct model.)
- Is `SemanticChunker.chunkSummary` stable to call from the handler (it's already called at 1312/1712)?
- Why is embedding "not working" today — reproduce first, then scope the fix.
