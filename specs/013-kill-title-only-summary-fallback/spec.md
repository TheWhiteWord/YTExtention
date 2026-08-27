# Spec 013 — Kill the title-only summary fallback

**Status:** Draft (awaiting user approval)
**Parent:** 012 (description dropped everywhere) — 013 closes the loophole 012 left: a surviving
legacy summarizer that ignores the transcript and produces a title-only "summary."

## Problem (evidence from service logs + code read)

Spec 012 made `Summarizer.generateSummary` transcript-only (throws without a transcript). But a
**second, legacy summarizer survived**: `background.js:1510 processVideoWithAI`. It builds a
title-only prompt (`background.js:1570`: `Analyze this YouTube video… Title: ${title} Channel: ${channel}`
— no transcript, no summary context) and at `1634`/`1709` calls `_saveInsightsToVideo`, which
**unconditionally overwrites `aiInsights.summary`** (`background.js:1495-1503`).

Call sites (all clobber a good transcript summary with title-only garbage):
- `background.js:1294` — fired automatically right after a real transcript summary is saved → overwrite.
- `background.js:1787` (`generateInsightsWithConvertedServices`) — the library "analyze/refresh" button → re-run + overwrite.
- `background.js:932` — test harness.

Observed symptom (user): save → entry has a real summary → refresh in library → summary changes to
"I cannot analyze this specific video because Matthew Berman's YouTube channel does not exist…"
→ that is the model answering a title-only prompt. Confirmed title-only by the log's `Prompt preview`
at `background.js:1583` (Title + Channel only).

### Other fallbacks found in the sweep
- `lib/ConversationManager.js:349` calls `this.summarizer._summarizeSimple(...)` — **deleted in 012 P4** → dead call, throws if hit. Chat auto-summary broken.
- `regenerateAIInsights` is **called at `background.js:678` but never defined** anywhere in source → regenerate button is currently dead.
- Residual `description` computation still lives in `content-scripts/YouTubeExtractor.js` (1338, 1351, 1438, 1499) and is relayed by `ExtractionHelpers.extractPriority2Fields:113` and `lib/PreviewDataTransformer.js:46`. **Not persisted** (012 P2 dropped it from `VideoEntryRepository.create/update`), but it is dead clutter that tempts future fallbacks. Strip it.

### Explicitly NOT the problem
- Embedding (`No embeddings model configured`) — config-only, firewalled, cannot touch summary.
- `EndpointHealthMonitor` disconnects — the good summary at `background.js:588` succeeded through them.
- `Summarizer.generateSummary` itself — correct (Spec 012).

## Principle (carried from 012)
**Transcript-only. No summary is better than a hallucinated one. If there is no transcript, there is
no summary — and certainly never a summary synthesized from title/channel alone.**

The regenerate button is the exception that *requires* overwrite: when the user explicitly asks to
regenerate, we re-run the transcript-only engine (with feedback). We do **not** add a title fallback.

## Scope (approved by user)
1. `processVideoWithAI` → delegate to `Summarizer.generateSummary(videoEntry + transcript)`. Title-only prompt removed.
2. Save-time auto call (`background.js:1294`): **skip if a summary already exists**; only run on explicit regenerate.
3. `ConversationManager._generateConversationSummary` → repoint dead `_summarizeSimple` to `summarizer.summarizeByChunks([{text: transcript}])`.
4. Implement `VideoEntryRepository.regenerateAIInsights(videoEntryId, field, feedback)` → transcript-only via `Summarizer` (currently undefined/missing). Revives the regenerate button correctly.
5. Strip residual `description` computation in `YouTubeExtractor` + `ExtractionHelpers.extractPriority2Fields` + `PreviewDataTransformer` (no re-injection path; remove the temptation).

## Acceptance
- [ ] `processVideoWithAI` contains no title-only prompt; it calls `Summarizer.generateSummary`.
- [ ] Saving a video with a transcript → summary stays the transcript summary; library refresh does NOT downgrade it.
- [ ] Saving / refreshing a video with **no** transcript → no summary written (or existing summary preserved); never a title hallucination.
- [ ] Regenerate button → re-runs `Summarizer` with transcript (+ feedback); no transcript ⇒ graceful "no summary," not a crash.
- [ ] `ConversationManager` chat auto-summary works (no `_summarizeSimple` reference remains).
- [ ] `grep -rn "_summarizeSimple" . --exclude-dir=node_modules` → NONE.
- [ ] `grep -rn "description" content-scripts/YouTubeExtractor.js ExtractionHelpers.js lib/PreviewDataTransformer.js` → NONE (video description fully gone from extraction path).
- [ ] `npm run test` → 12 suites green; no regression in changed files.
- [ ] Browser confirm: save w/ transcript → summary present & stable across refresh; save w/o transcript → no summary; regenerate → new transcript summary.

## Verification gate
Each phase committed locally; full `npm run test` green before browser handover. Push to `main` only
after user browser-confirms (standing rule). Branch cut from `main` after 012 is merged/pushed.
