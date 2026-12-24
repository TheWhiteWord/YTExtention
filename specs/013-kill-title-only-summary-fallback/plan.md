# Plan — Spec 013: Kill the title-only summary fallback

**Branch:** `013-kill-title-only-summary-fallback` (cut from `main` @ `67a854d` which includes 012)
**Principle (carried from 012):** transcript-only. No summary is better than a hallucinated one. If there is
no transcript, there is no summary — never a summary synthesized from title/channel alone.
**Standing rule:** build one phase at a time, self-check + unit test, browser-gate before commit/push.

## Root cause (verified on branch)
Two linked defects, both confirmed in code:

**Defect 1 — transcript + completed preview insights never reach the save payload.**
- Preview (`background.js:586`) fetches transcript and summarizes it; `SaveTab.js:309` stores the transcript
  locally (`this.videoData.transcript`), but the save payload `formData` (`SaveTab.js:235-259`) is built
  **without** `transcript`/`chapters` in `metadata` and with a hardcoded
  `aiInsights: { summary:'', processingStatus:'pending' }`. The preview summary goes to the modal display
  only, not back into `this.videoData.aiInsights`.
- `PreviewDataTransformer.transform` (`lib/PreviewDataTransformer.js:51-52`) thus gets `transcript = undefined`
  → `transformed.transcript = null` (log: `PreviewDataTransformer.js:105 transformed.transcript: false`).
- At save (`background.js:saveVideo`): `1210 if (transformed.transcript)` false → no chunks; and
  `transformed.aiInsights.processingStatus` — SaveTab hardcodes `'pending'` but
  `_transformAIInsights` Case 2 forces it to `'offline'` when `summary` is falsy (verified by
  research/verifications/013-spec-root-cause/verify-013-analysis.mjs). Either way `!== 'complete'`.

**Defect 2 — silent post-save auto-run of the legacy title-only path, which clobbers.**
- `background.js:1293`: `if (transformed.aiInsights?.processingStatus !== 'complete')` → true →
  `processVideoWithAI(entry)` runs at `1294`, **after** the DB write, invisible to the user.
- `processVideoWithAI` (`background.js:1510`) builds a title-only prompt (`1570`) and at `1634`/`1709` calls
  `_saveInsightsToVideo`, which **unconditionally overwrites `aiInsights.summary`** (`1488-1503`).

**Not a race:** the `586` transcript-summary calls completed (`background.js:588 ✅`) before save; `1294`
runs in a strict `await` sequence after `videoRepo.create` (`1194`). Structural plumbing gap, not timing.

## The guard is not needed (design decision)
The `1293` guard's only observable effect is a **silent overwrite of a good summary with a title-only
hallucination** — it shows no message and no UI. The user already saw the summary (or its absence) in the
preview modal before saving (`SaveTab.js:312-313`); if summarization failed at preview they saved
knowingly, and they have a **regenerate button** to retry. So:
- There is no user-facing reason to auto-run AI again after save.
- The correct behavior is: preview shows the result → user saves → **no invisible re-run** → the only
  AI re-triggers are the explicit **regenerate** button and the library **analyze/refresh** action
  (`1787`), both of which are user-initiated and must **surface failures to the user** (via
  `aiStatusManager` progress events the UI shows), not silently produce a worse summary.
- Therefore the `1293` auto-call is **removed**, not hardened. The title-only prompt inside
  `processVideoWithAI` is also removed (it becomes transcript-only and throws loudly on failure).

## Sequencing (what first, and why)
**Plumb (Defect 1) BEFORE removing the auto-call / killing the title-only path (Defect 2).**
- Plumbing makes `transformed.transcript` populated AND `transformed.aiInsights.summary` present, so removing
  the `1293` auto-call is safe: the saved entry already carries the real transcript summary; nothing needs
  to re-run. Browser-verifiable with ~3 lines before any legacy code is touched.
- Only then remove the `1293` auto-call and kill the title-only prompt — the save path is already correct,
  and the remaining AI entry points (regenerate / `1787`) are user-visible and error-reporting.

## Design decisions
1. **Plumb transcript + chapters + completed preview insights into `formData`** (`SaveTab.js`), so
   `PreviewDataTransformer` carries them into `transformed`. (Transformer already maps them at `:51-52` and
   `aiInsights` at `:63` — only the SaveTab side is missing.)
2. **Remove the silent post-save auto-call** at `background.js:1293-1294` (the `processVideoWithAI` call after
   save). No invisible re-run. Save persists whatever the preview produced.
3. **Kill title-only prompt in `processVideoWithAI`** → delegate to `Summarizer.generateSummary(videoEntry +
   transcript + chapters, {feedback})`. No transcript ⇒ throws; **catch and emit a visible "summarization
   failed" status** (via `aiStatusManager`) so the user can hit regenerate. Never title-only. Covers `1787`.
4. **Regenerate button + missing repo method.** The suite already defines the data-layer contract as
   `VideoEntryRepository.updateAIInsights(videoEntryId, partial)` (heavily tested in
   `tests/unit/models/data-models.test.js` Task 031, ~10 call sites) — but it is **undefined in source**.
   The handler at `background.js:678` instead calls the *also-undefined* `regenerateAIInsights`. Fix:
   - **Implement `updateAIInsights(videoEntryId, partial)`** on `VideoEntryRepository`: load entry, merge
     `partial` into stored `aiInsights` (summary, suggestedCategoryName, suggestedTagNames, confidence,
     processingStatus, directionalSummaries, errorMessage, lastProcessed), persist via `repo.update`.
   - Rewire `regenerate-ai-field` handler (`background.js:661-715`): for `field==='summary'`, load entry
     (with transcript), call `Summarizer.generateSummary(entryWithTranscript, {feedback})`, then
     `repo.updateAIInsights(videoEntryId, {summary, processingStatus:'complete', ...})`. On failure, surface
     the reason to the user (status event / message) — do NOT fall back to a title-only summary.
     category/tags keep existing flow, also via `updateAIInsights`. Remove the undefined `regenerateAIInsights`
     call at `678` (alias to `updateAIInsights` or delete). Turns the red Task-031 suite green.
5. **`ConversationManager._generateConversationSummary` (`lib/ConversationManager.js:349`):** repoint dead
   `_summarizeSimple` to `this.summarizer.summarizeByChunks([{text: transcript}])`.
6. **Strip residual `description` computation** in `YouTubeExtractor` (1338,1351,1438,1499),
   `ExtractionHelpers.extractPriority2Fields:113`, `PreviewDataTransformer.js:46`.

## Phases

### P1 — Plumb transcript + preview insights into save payload (root cause)
- `sidepanel/SaveTab.js` (the `formData` builder ~235): add `transcript: this.videoData.transcript` and
  `chapters: this.videoData.chapters` to `metadata`; change `aiInsights` to carry the preview result
  (`this.videoData.aiInsights` — set it in `generatePreviewInsights` at `:309` alongside the transcript:
  `this.videoData.aiInsights = response.insights;`).
- Confirm `PreviewDataTransformer` already maps `metadata.transcript/chapters` (`:51-52`) and `aiInsights`
  (`:63`) into the repo input.
- **Verify:** `node --check sidepanel/SaveTab.js`; unit test asserting the save payload includes transcript
  when preview returned one; `npm run test` 12 suites green.

### P2 — Remove the silent post-save auto-call (`background.js:1293-1294`)
- Delete the `if (transformed.aiInsights?.processingStatus !== 'complete') { this.processVideoWithAI(...) }`
  block. Save persists the preview's summary (now plumbed via P1). No invisible re-run.
- **Verify:** `npm run test` green; trace: save with a preview summary → `processVideoWithAI` NOT called after save.

### P3 — Kill title-only prompt in `processVideoWithAI` (`background.js:1510-1712`)
- Replace the inline title-only prompt (`1569-1582`) with
  `const result = await this.summarizer.generateSummary(
     {...videoEntry, transcript: videoEntry.transcript || transformed.transcript, chapters: videoEntry.chapters},
     {feedback: context.feedback});`.
  Keep `aiStatusManager` progress events. On no-transcript `generateSummary` throws → **catch and emit a
  visible "summarization failed: <reason>" status** (via `aiStatusManager.handleProcessingUpdate` with
  `status:'error'` and the message); do NOT call `_saveInsightsToVideo` with an empty summary.
- Covers `1787` (library analyze/refresh): it passes `videoEntry` from the store; the stored entry now has
  `transcript` (P1 ensures it is saved). User-initiated → failures surface to the UI.
- **Verify:** `node --check background.js`; grep no `Analyze this YouTube video`; `npm run test` green.

### P4 — Implement `updateAIInsights` + rewire regenerate (`background.js:661-715`, `models/VideoEntryRepository.js`)
- Implement `VideoEntryRepository.updateAIInsights(videoEntryId, partial)`: load entry, merge `partial` into
  stored `aiInsights` (summary, suggestedCategoryName, suggestedTagNames, confidence, processingStatus,
  directionalSummaries, errorMessage, lastProcessed), persist. Satisfies the existing Task-031 suite.
- Rewire `regenerate-ai-field` handler: for `field==='summary'`, load entry (with transcript), call
  `Summarizer.generateSummary(entryWithTranscript, {feedback})`, then `repo.updateAIInsights(videoEntryId,
  {summary, processingStatus:'complete', ...})`. On failure, surface the reason via a status/message event
  (e.g. "regeneration failed: no transcript / model unavailable"). category/tags keep existing flow, also via
  `updateAIInsights`. Remove the undefined `regenerateAIInsights` call at `678`.
- **Verify:** `npm run test` green; Task-031 `updateAIInsights` suite passes; no `regenerateAIInsights` in source.

### P5 — `ConversationManager` dead call (`lib/ConversationManager.js:349`)
- Replace `this.summarizer._summarizeSimple(transcript, {...})` with
  `this.summarizer.summarizeByChunks([{text: transcript}])`.
- **Verify:** `node --check lib/ConversationManager.js`; grep `_summarizeSimple` → NONE in source.

### P6 — Strip residual `description` computation
- `content-scripts/YouTubeExtractor.js`: remove `description:` (1338,1351,1438,1499).
- `content-scripts/ExtractionHelpers.js:113`: drop `description` from `extractPriority2Fields`.
- `lib/PreviewDataTransformer.js:46`: drop `description` from metadata map.
- **Verify:** grep `description` in those 3 files → NONE.

### P7 — Test + doc cleanup
- Re-run full suite; fix any test asserting old behavior. Mark spec COMPLETE with commit list.
- **Verify:** `npm run test` 12 suites green.

## Acceptance (all phases)
- [ ] `transformed.transcript` populated on save for transcript-bearing videos (no `transformed.transcript: false`).
- [ ] No silent AI re-run after save (the `1293` auto-call is gone).
- [ ] `processVideoWithAI` has no title-only prompt; calls `Summarizer.generateSummary`.
- [ ] Save w/ transcript → summary stable across library refresh (not downgraded).
- [ ] Save / refresh w/ **no** transcript → no summary written or existing preserved; failure surfaces to the user (no silent title hallucination).
- [ ] Regenerate button → re-runs `Summarizer` with transcript (+feedback); failure reason shown to the user.
- [ ] `ConversationManager` chat auto-summary works; `_summarizeSimple` gone from source.
- [ ] `grep -rn "_summarizeSimple" . --exclude-dir=node_modules` → NONE.
- [ ] `grep -rn "description" content-scripts/YouTubeExtractor.js ExtractionHelpers.js lib/PreviewDataTransformer.js` → NONE.
- [ ] `npm run test` → 12 suites green.
- [ ] Browser confirm: save w/ transcript → summary present & stable; save w/o transcript → no summary + visible failure; regenerate → new transcript summary or visible failure reason.

## Push gate
Each phase committed locally + `npm run test` green. Push `013` → `main` only after browser confirmation.
