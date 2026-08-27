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

**Defect 2 — a silent post-save auto-run of the legacy title-only path clobbers the summary.**
- `background.js:1293`: `if (transformed.aiInsights?.processingStatus !== 'complete')` → true →
  `processVideoWithAI(entry)` runs at `1294`, **after** the DB write, with no UI and no message.
- `processVideoWithAI` (`background.js:1510`) builds a **title-only** prompt (`1570`, no transcript) and
  at `1634`/`1709` calls `_saveInsightsToVideo`, which **unconditionally overwrites `aiInsights.summary`**
  (`background.js:1495-1503`). The good transcript summary is clobbered by title-only garbage.
- **The guard is not needed.** Its only effect is a silent overwrite of a good summary with a hallucination.
  The user already saw the summary (or its absence) in the preview modal before saving; if summarization
  failed there, they saved knowingly and can use the **regenerate** button. So the `1293` auto-call is
  **removed**, not hardened. The only AI re-triggers become the explicit regenerate / library analyze
  actions, which are user-visible and must surface failures.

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
**Fix the plumbing (Defect 1) BEFORE removing the auto-call / killing the title-only path (Defect 2).** Rationale from the code:
- Routing `processVideoWithAI` through `Summarizer` is **meaningless until the transcript is in the save
  payload** — without it, the routed `Summarizer` would just throw "no transcript" and still yield no summary.
- Fixing plumbing makes `transformed.transcript` populated AND `transformed.aiInsights.summary` present, so
  removing the `1293` auto-call is safe: the saved entry already carries the real transcript summary; nothing
  needs to re-run. Browser-verifiable with ~3 lines before any legacy code is touched.
- Only then remove the `1293` auto-call and kill the title-only prompt. The remaining AI entry points
  (regenerate / library analyze) are user-visible and error-reporting — no silent clobber possible.

## Scope (approved by user)
1. **Plumb transcript + completed preview insights into the save payload** (`SaveTab.js` + confirm
   `PreviewDataTransformer`). After this, `transformed.transcript` is populated and `transformed.aiInsights`
   carries the real summary + `processingStatus: 'complete'`.
2. **Remove the silent post-save auto-call** at `background.js:1293-1294` (the `processVideoWithAI` call after
   save). No invisible re-run; save persists whatever the preview produced.
3. **Kill the title-only prompt in `processVideoWithAI`** (`background.js:1510`): route through
   `Summarizer.generateSummary(videoEntry + transcript + chapters, {feedback})`. No transcript ⇒ throws;
   **catch and emit a visible "summarization failed: <reason>" status** (via `aiStatusManager`) so the user
   can regenerate. Never title-only. Covers the `1787` library-analyze path too.
4. **Regenerate button** (`background.js:661-715`): implement the missing `VideoEntryRepository.updateAIInsights`
   (the tested Task-031 contract) and rewire `regenerate-ai-field` to call `Summarizer.generateSummary` then
   `updateAIInsights`. On failure, surface the reason to the user (status/message), not a title fallback.
   Remove the undefined `regenerateAIInsights` call.
5. **`ConversationManager._generateConversationSummary`** (`lib/ConversationManager.js:349`): repoint dead
   `_summarizeSimple` to `this.summarizer.summarizeByChunks([{text: transcript}])`.
6. **Strip residual `description` computation** in `YouTubeExtractor` + `ExtractionHelpers.extractPriority2Fields`
   + `PreviewDataTransformer` (remove the temptation).

## Acceptance
- [ ] `transformed.transcript` is populated on save for transcript-bearing videos (no more `transformed.transcript: false`).
- [ ] No silent AI re-run after save (the `1293` auto-call is gone).
- [ ] `processVideoWithAI` contains no title-only prompt; it calls `Summarizer.generateSummary`.
- [ ] Saving a video with a transcript → summary stays the transcript summary; library refresh does NOT downgrade it.
- [ ] Saving / refreshing a video with **no** transcript → no summary written (or existing preserved); failure surfaces to the user (no silent title hallucination).
- [ ] Regenerate button → re-runs `Summarizer` with transcript (+ feedback); failure reason shown to the user, not a crash.
- [ ] `ConversationManager` chat auto-summary works (no `_summarizeSimple` reference remains).
- [ ] `grep -rn "_summarizeSimple" . --exclude-dir=node_modules` → NONE.
- [ ] `grep -rn "description" content-scripts/YouTubeExtractor.js ExtractionHelpers.js lib/PreviewDataTransformer.js` → NONE.
- [ ] `npm run test` → 12 suites green; no regression in changed files.
- [ ] Browser confirm: save w/ transcript → summary present & stable across refresh; save w/o transcript → no summary + visible failure; regenerate → new transcript summary or visible failure reason.

## Verification gate
Each phase committed locally; full `npm run test` green before browser handover. Push to `main` only after
user browser-confirms (standing rule).
