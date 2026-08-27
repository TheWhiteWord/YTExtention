# Spec 013 — Kill the title-only summary fallback

**Status:** Draft (in progress)
**Branch:** `013-kill-title-only-summary-fallback` (cut from `main` @ `67a854d`, which includes 012)
**Parent:** 012 (description dropped everywhere). 013 closes the loophole 012 left: a surviving legacy
summarizer that ignores the transcript and produces a title-only "summary," plus the plumbing gap that
lets it fire even when a real transcript summary already exists.

## Problem (evidence from service logs + code read)

User symptom: save an entry → it has a real transcript summary → refresh in the library → summary changes
to *"I cannot analyze this specific video because Matthew Berman's YouTube channel does not exist…"* — the
model answering a **title-only** prompt. Log confirms it: `background.js:1583 Prompt preview` shows
`Title: … Channel: …` only (no transcript).

### Root cause (two linked defects, confirmed in code)

**Defect 1 — the transcript + completed preview insights never reach the save payload (plumbing gap).**
- Preview (`generate-preview-insights`, `background.js:586`) fetches the transcript (513 segments in the
  log) and summarizes it; the transcript is returned and stored locally at `SaveTab.js:309`
  (`this.videoData.transcript = response.transcript`). The summary is pushed to the modal display only
  (`SaveTab.js:312-313 setSummary`), **not** back into `this.videoData.aiInsights`.
- The save payload `formData` (`SaveTab.js:235-259`) is built **without** `transcript`/`chapters` in
  `metadata` and with a **hardcoded** `aiInsights: { summary: '', processingStatus: 'pending' }`.
- So `PreviewDataTransformer.transform` (`lib/PreviewDataTransformer.js:51-52`) receives
  `metadata.transcript = undefined` → `transformed.transcript = null`. Log proof:
  `PreviewDataTransformer.js:105 transformed.transcript: false`.
- Consequence at save (`background.js:saveVideo`): `1210 if (transformed.transcript)` is false → no chunks
  saved (log `1222 No transcript data available`). And `transformed.aiInsights.processingStatus` is
  `'pending'` (hardcoded at `SaveTab.js:258`).

**Defect 2 — the guard misfires and the legacy title-only path fires.**
- `background.js:1293`: `if (transformed.aiInsights?.processingStatus !== 'complete')` → because status is
  `'pending'`, this is **true** → `processVideoWithAI(entry)` runs at `1294`.
- `processVideoWithAI` (`background.js:1510`) builds a **title-only** prompt (`1570`, no transcript) and
  at `1634`/`1709` calls `_saveInsightsToVideo`, which **unconditionally overwrites `aiInsights.summary`**
  (`background.js:1495-1503`). The good transcript summary is clobbered by title-only garbage.

### Was it a race / timing issue? (investigated, ruled out)
The hypothesis that batched chapter/chunk summary calls arrived "late" because the model was busy was
checked against the log + code: the transcript-summary calls at `586` **completed** (`background.js:588
✅ Summary generated`) *before* the save handler started, and `processVideoWithAI` at `1294` runs in a
strict `await` sequence after `videoRepo.create` (`1194`) and chunk processing (`1213`). There is no
concurrent execution and no out-of-order arrival — the batched calls all resolve inside the `586` await.
The defect is **structural** (transcript absent from save payload), not a timing race.

### Second surviving summarizer is *redundant duplication*, not a configured variant
A search for any user setting selecting "simple vs full" / depth / mode returned nothing. `Summarizer`
is only called from `background.js:586` (preview). `processVideoWithAI` is a hand-rolled parallel path
(title-only prompt inline, calls `aiClient.generate` directly, ignores transcript). It predates the
`Summarizer` refactor and was never migrated to use it. Nothing depends on it being title-only → safe to
consolidate.

## Other fallbacks found in the sweep (out of scope for the clobber, but in 013)
- `lib/ConversationManager.js:349` calls `this.summarizer._summarizeSimple(...)` — **deleted in 012 P4** →
  dead call, throws if hit. Chat auto-summary broken.
- `regenerateAIInsights` is **called at `background.js:678` but never defined** anywhere in source → the
  regenerate button is currently dead.
- Residual `description` computation still lives in `content-scripts/YouTubeExtractor.js` (1338, 1351,
  1438, 1499) and is relayed by `ExtractionHelpers.extractPriority2Fields:113` and
  `PreviewDataTransformer.js:46`. Not persisted (012 P2 dropped it), but dead clutter that tempts future
  fallbacks. Strip it.

## Explicitly NOT the problem
- Embedding (`No embeddings model configured`) — config-only, firewalled, cannot touch summary.
- `EndpointHealthMonitor` disconnects — the good summary at `588` succeeded through them.
- `Summarizer.generateSummary` itself — correct (Spec 012).

## Principle (carried from 012)
**Transcript-only. No summary is better than a hallucinated one. If there is no transcript, there is no
summary — and certainly never a summary synthesized from title/channel alone.** Regenerate is the only
intentional overwrite, and it re-runs the transcript-only engine (with feedback).

## Sequencing decision (what to do first)
**Fix the plumbing (Defect 1) BEFORE killing the redundant path (Defect 2).** Rationale from the code:
- The kill-title-only fix (routing `processVideoWithAI` through `Summarizer`) is **meaningless until the
  transcript is in the save payload** — without it, the routed `Summarizer` would just throw "no transcript"
  and still yield no summary.
- Fixing plumbing makes `transformed.transcript` populated AND `transformed.aiInsights.summary` present, so
  the `1293` guard naturally becomes false and `processVideoWithAI` **self-disables at save** — the clobber
  stops with a ~3-line change and is browser-verifiable before any legacy code is touched.
- Only then is removing `processVideoWithAI`'s title-only path safe, defense-in-depth cleanup.

## Scope (approved by user)
1. **Plumb transcript + completed preview insights into the save payload** (`SaveTab.js` + confirm
   `PreviewDataTransformer`). After this, `transformed.transcript` is populated and `transformed.aiInsights`
   carries the real summary + `processingStatus: 'complete'`.
2. **Harden the save guard** (`background.js:1293`): skip `processVideoWithAI` when
   `transformed.aiInsights?.summary` exists (not just `processingStatus`). Stops the redundant run at save.
3. **Kill the title-only prompt in `processVideoWithAI`** (`background.js:1510`): route through
   `Summarizer.generateSummary(videoEntry + transcript + chapters)`. No transcript ⇒ throws (no summary),
   never title-only. Covers the `1787` refresh path too.
4. **Regenerate button** (`background.js:661-715`): rewire `regenerate-ai-field` to call
   `Summarizer.generateSummary(entryWithTranscript, {feedback})` and persist via `repo.update`. Do **not**
   implement the undefined `regenerateAIInsights` on the repo (repo is plain-instantiated; background owns
   AI). Update `tests/unit/models/data-models.test.js` which references the missing method.
5. **`ConversationManager._generateConversationSummary`** (`lib/ConversationManager.js:349`): repoint dead
   `_summarizeSimple` to `this.summarizer.summarizeByChunks([{text: transcript}])`.
6. **Strip residual `description` computation** in `YouTubeExtractor` + `ExtractionHelpers.extractPriority2Fields`
   + `PreviewDataTransformer` (remove the temptation).

## Acceptance
- [ ] `transformed.transcript` is populated on save for transcript-bearing videos (no more `transformed.transcript: false`).
- [ ] `processVideoWithAI` contains no title-only prompt; it calls `Summarizer.generateSummary`.
- [ ] Saving a video with a transcript → summary stays the transcript summary; library refresh does NOT downgrade it.
- [ ] Saving / refreshing a video with **no** transcript → no summary written (or existing summary preserved); never a title hallucination.
- [ ] Regenerate button → re-runs `Summarizer` with transcript (+ feedback); no transcript ⇒ graceful "no summary," not a crash.
- [ ] `ConversationManager` chat auto-summary works (no `_summarizeSimple` reference remains).
- [ ] `grep -rn "_summarizeSimple" . --exclude-dir=node_modules` → NONE.
- [ ] `grep -rn "description" content-scripts/YouTubeExtractor.js ExtractionHelpers.js lib/PreviewDataTransformer.js` → NONE.
- [ ] `npm run test` → 12 suites green; no regression in changed files.
- [ ] Browser confirm: save w/ transcript → summary present & stable across refresh; save w/o transcript → no summary; regenerate → new transcript summary.

## Verification gate
Each phase committed locally; full `npm run test` green before browser handover. Push to `main` only after
user browser-confirms (standing rule).
