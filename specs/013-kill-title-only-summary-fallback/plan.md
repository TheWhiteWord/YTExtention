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
  verify-013-analysis.mjs). Either way `!== 'complete'`.

**Defect 2 — guard misfires, legacy title-only path fires and clobbers.**
- `background.js:1293`: `if (transformed.aiInsights?.processingStatus !== 'complete')` → true (status
  `'pending'`) → `processVideoWithAI(entry)` runs at `1294`.
- `processVideoWithAI` (`background.js:1510`) builds a title-only prompt (`1570`) and at `1634`/`1709` calls
  `_saveInsightsToVideo`, which **unconditionally overwrites `aiInsights.summary`** (`1488-1503`).

**Not a race:** the `586` transcript-summary calls completed (`background.js:588 ✅`) before save; `1294`
runs in a strict `await` sequence after `videoRepo.create` (`1194`). Structural plumbing gap, not timing.

## Sequencing (what first, and why)
**Plumb (Defect 1) BEFORE kill-title-only (Defect 2).**
- Killing the title-only prompt is meaningless until the transcript is in the payload — the routed
  `Summarizer` would just throw "no transcript" and still yield no summary.
- Plumbing makes `transformed.transcript` populated AND `transformed.aiInsights.summary` present, so the
  `1293` guard becomes false and `processVideoWithAI` **self-disables at save** — clobber stops with ~3 lines,
  browser-verifiable before any legacy code is touched. Only then is removing the title-only path safe.

## Design decisions
1. **Plumb transcript + chapters + completed preview insights into `formData`** (`SaveTab.js`), so
   `PreviewDataTransformer` carries them into `transformed`. (Transformer already maps them at `:51-52` and
   `aiInsights` at `:63` — only the SaveTab side is missing.)
2. **Harden guard (`background.js:1293`)** to check `transformed.aiInsights?.summary` exists, not just
   `processingStatus`. Defense even if status plumbing lags.
3. **Kill title-only prompt in `processVideoWithAI`** → delegate to `Summarizer.generateSummary(videoEntry +
   transcript + chapters, {feedback})`. No transcript ⇒ throws (no summary), never title-only. Covers `1787`.
4. **Regenerate button + missing repo method.** The suite already defines the data-layer contract as
   `VideoEntryRepository.updateAIInsights(videoEntryId, partial)` (heavily tested in
   `tests/unit/models/data-models.test.js` Task 031, ~10 call sites) — but it is **undefined in source**.
   The handler at `background.js:678` instead calls the *also-undefined* `regenerateAIInsights`. Fix:
   - **Implement `updateAIInsights(videoEntryId, partial)`** on `VideoEntryRepository`: load entry, merge
     `partial` into stored `aiInsights` (summary, suggestedCategoryName, suggestedTagNames, confidence,
     processingStatus, directionalSummaries, errorMessage, lastProcessed), persist via `repo.update`.
   - Rewire `regenerate-ai-field` handler (`background.js:661-715`): for `field==='summary'`, call
     `Summarizer.generateSummary(entryWithTranscript, {feedback})` then `repo.updateAIInsights(videoEntryId,
     {summary, processingStatus:'complete', ...})`. For category/tags keep existing flow, also via
     `updateAIInsights`. Remove the dependency on the undefined `regenerateAIInsights` (either delete that
     call or alias it to `updateAIInsights`). This turns the red Task-031 suite green.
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

### P2 — Harden the save guard (`background.js:1293`)
- Change condition to `if (!transformed.aiInsights?.summary && transformed.aiInsights?.processingStatus !== 'complete')`
  (or simply `if (!transformed.aiInsights?.summary)`). Skip `processVideoWithAI` when a summary exists.
- **Verify:** `npm run test` green; trace: save with preview summary → `processVideoWithAI` NOT called (guard false).

### P3 — Kill title-only prompt in `processVideoWithAI` (`background.js:1510-1712`)
- Replace the inline title-only prompt (`1569-1582`) with `const result = await this.summarizer.generateSummary(
  {...videoEntry, transcript: videoEntry.transcript || transformed.transcript, chapters: videoEntry.chapters},
  {feedback: context.feedback});`. Keep `aiStatusManager` progress events. On no-transcript `generateSummary`
  throws → catch, emit "no summary" status, do NOT call `_saveInsightsToVideo` with an empty summary.
- Covers `1787` (refresh) too: it passes `videoEntry` from the store; ensure the stored entry has `transcript`.
- **Verify:** `node --check background.js`; grep no `Analyze this YouTube video`; `npm run test` green.

### P4 — Implement `updateAIInsights` + rewire regenerate (`background.js:661-715`, `models/VideoEntryRepository.js`)
- Implement `VideoEntryRepository.updateAIInsights(videoEntryId, partial)`: load entry, merge `partial` into
  stored `aiInsights` (summary, suggestedCategoryName, suggestedTagNames, confidence, processingStatus,
  directionalSummaries, errorMessage, lastProcessed), persist. Satisfies the existing Task-031 suite.
- Rewire `regenerate-ai-field` handler: for `field==='summary'`, load entry (with transcript), call
  `Summarizer.generateSummary(entryWithTranscript, {feedback})`, then `repo.updateAIInsights(videoEntryId,
  {summary, processingStatus:'complete', ...})`. category/tags keep existing flow, also via `updateAIInsights`.
- Remove the undefined `regenerateAIInsights` call at `background.js:678` (alias to `updateAIInsights` or delete).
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
- [ ] `processVideoWithAI` has no title-only prompt; calls `Summarizer.generateSummary`.
- [ ] Save w/ transcript → summary stable across library refresh (not downgraded).
- [ ] Save / refresh w/ **no** transcript → no summary written or existing preserved; never a title hallucination.
- [ ] Regenerate button → re-runs `Summarizer` with transcript (+feedback); no transcript ⇒ graceful "no summary".
- [ ] `ConversationManager` chat auto-summary works; `_summarizeSimple` gone from source.
- [ ] `grep -rn "_summarizeSimple" . --exclude-dir=node_modules` → NONE.
- [ ] `grep -rn "description" content-scripts/YouTubeExtractor.js ExtractionHelpers.js lib/PreviewDataTransformer.js` → NONE.
- [ ] `npm run test` → 12 suites green.
- [ ] Browser confirm: save w/ transcript → summary present & stable; save w/o transcript → no summary; regenerate → new transcript summary.

## Push gate
Each phase committed locally + `npm run test` green. Push `013` → `main` only after browser confirmation.
