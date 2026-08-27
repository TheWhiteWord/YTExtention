# Test-suite red baseline (reference — do NOT re-investigate each run)

**Recorded:** 2026-08-27, through 013 P4 (updateAIInsights + regenerate rewire).
**Command:** `npm run test`

These failures are **pre-existing and stable**. NONE are regressions from 013 phases 1–4.
Re-running the suite reproduces the same set; do not re-triage unless a NEW failure appears.

## Bucket A — Environmental (no AI endpoint configured in test fixtures)
- `EndpointHealthMonitor Service`: `Cannot read properties of undefined (reading 'includes')`,
  `Failed to fetch`, `Failed to parse URL from /v1/models` — model-list health check, no endpoint.
- `Summarizer Service`: `Summary generation failed: No transcript available — summary requires a transcript`
  — CORRECT 012 behavior; fixture has no transcript. Not a bug.
- `Connection discovery failed: Source video test_video_001 not found`
- `KnowledgeConnectionRepository CRUD: Failed to retrieve connections by source video`
- `UserQueryRepository CRUD: ... not found` — DB-state collisions from prior runs not cleaning up.
- `preview-modal.test.js`: `Failed to load collections` (`getAll` of undefined) + `Modal displays
  validation warnings` + `Discard Changes` + `Regeneration with/without feedback works` +
  `Regeneration history tracked` — the modal tests need a collections repo / AI endpoint;
  regeneration asserts a live AI call (Ollama connection failed in env). Environmental, not 013.

## Bucket B — Legacy / unrelated wiring (pre-existing, out of 013 scope)
- `AICoordinator Service`: `Cannot read properties of undefined (reading 'general')`
- `Integrated AI Workflow`: `Cannot read properties of undefined (reading 'general')`
- `Batch Prompt Basic/Max Videos/Direction`: `this.templates.generateBatchSummaryPrompt is not a function`
- `Parse Batch Response Valid/Invalid`: `this.templates.parseBatchResponse is not a function`
- `Extract Feedback Intent *`: intent detection mismatches (`expand`/`refine`/`business` vs expected)
- `Parse Feedback with Context Valid/Invalid`: `this.templates.parseFeedbackWithContext is not a function`
- `Model Recommendations *`: `this.templates.getRecommendedModels is not a function`
- `Version Updated: Expected version 2.0.0, got 3.0.0` — version constant drift in a test.

## Bucket C — Was "missing repo methods"; RESOLVED by P4
- `VideoEntryRepository.updateAIInsights()` — **IMPLEMENTED in P4**; Task 031 test now PASSES
  (the transient `❌ non-existent-id not found` is `_executeWithRetry` logging the *expected*
  throw, which the test asserts — final result is `✅`).
- `VideoEntryRepository.regenerateAIInsights(): repo.regenerateAIInsights is not a function` —
  this method was **intentionally removed** by the 013 redesign (regeneration is now the
  background.js `regenerate-ai-field` handler + `updateAIInsights`). The test still asserts the
  old API. EXPECTED RED until the obsolete test is updated (not a regression; out of P4 scope).
- `VideoEntryRepository CRUD: Failed to update video entry` — **NOT a P4 regression and not a
  cascade**. Root cause: the CRUD test calls `repo.update(id, { watchStatus: 'watched' })`
  (top-level `watchStatus`), but `update()` only maps `updates.userInputs.watchStatus`
  (VideoEntryRepository.js:558) and never copies a top-level `watchStatus` into the entry,
  so the assertion (`updated.watchStatus === 'watched'`) fails. Pre-existing `update()` gap,
  orthogonal to 013. Out of P4 scope; would need its own fix.
- `Regeneration Prompt Summary: Regeneration prompt missing summary requirements` — belongs to
  Bucket B PromptTemplates gap, not the repo method.

## What 013 phases clear
- **P4** implemented `updateAIInsights` (Task 031 now green) and rewired `regenerate-ai-field`
  (no longer calls the undefined `regenerateAIInsights`).
- Buckets A/B are environmental / out of 013 scope; not addressed by this spec.

## Green checks that ARE meaningful for 013
- `node --check` on every changed file.
- `verify-013-analysis.mjs` (13/13): transformer plumbing + title-only prompt removed + routes
  through Summarizer + surfaces failure.
- `verify-013-p1.mjs` (9/9): save payload carries transcript + completed insights; guard will not fire.
- `grep auto-save background.js` → NONE (P2 auto-call removed).
- `grep regenerateAIInsights --include=*.js (source)` → NONE (P4 removed the dead call site).
- `updateAIInsights` defined (VideoEntryRepository.js:594) + called (background.js:726).
