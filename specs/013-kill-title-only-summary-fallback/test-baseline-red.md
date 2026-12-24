# Test-suite red baseline (reference — do NOT re-investigate each run)

**Recorded:** 2026-08-27, through 013 P4 (updateAIInsights + regenerate rewire + handler test).
**Command:** `npm run test` (NOTE: do not re-run the full suite to verify 013 — it hangs on
AIStatusManager timers under Node. Verify 013 with the bounded checks at the bottom instead.)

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
- `Regeneration Prompt Summary: Regeneration prompt missing summary requirements` — PromptTemplates gap.

## Resolved by 013 (no longer red — do NOT re-investigate)
- `VideoEntryRepository.updateAIInsights()` — IMPLEMENTED in P4; Task 031 test passes. The
  transient `❌ non-existent-id not found` is `_executeWithRetry` logging the *expected* throw
  (the test asserts it), final result is `✅`.
- `VideoEntryRepository.regenerateAIInsights(): repo.regenerateAIInsights is not a function` —
  the obsolete Task-032 test + its call in the CRUD test were DELETED in P4 (regeneration is now
  the `regenerate-ai-field` handler + `updateAIInsights`). Test removed, so this red is gone.
- `regenerate-ai-field` handler logic — now covered by a real unit test
  (`tests/unit/background/regenerate-ai-field.test.js`, 8/8 passing, run via the runner).
- **Video `description` fully removed (Spec 012 + P6).** The YT-metadata `description` field is
  gone from extraction (`YouTubeExtractor` assignments, `ExtractionHelpers.extractPriority2Fields`),
  transform (`PreviewDataTransformer` mapping + requiredFields), and validation
  (`SaveDataValidator` requiredFields + type-guard). Obsolete assertions/fixtures that assumed
  `metadata.description` were deleted from integration + contract tests (test-scenario-1/2,
  e2e-save-validation, video-metadata-extraction, AnalysisPipeline/GapAnalysis/AnalysisDepths/
  ComparisonPipeline, ContextSelector, library-view, preview-edit, and the
  testDescriptionFromJSON/testEmptyDescription/testDescriptionNotExtracted contract methods).
  KEEP: collection/study/category/tool `description` (NOT video metadata) and the description-DOM
  reads used to extract CHAPTER timestamps (those find chapters, they don't store video description).
  Do NOT re-add `description` to video save/extraction — it is intentional noise removed.

## Still-red, out of 013 scope (own fix needed)
- `VideoEntryRepository CRUD: Failed to update video entry` — root cause: the CRUD test calls
  `repo.update(id, { watchStatus: 'watched' })` (top-level `watchStatus`), but `update()` only
  maps `updates.userInputs.watchStatus` (VideoEntryRepository.js:558) and never copies a
  top-level `watchStatus` into the entry, so `updated.watchStatus === 'watched'` fails.
  Pre-existing `update()` gap, orthogonal to 013.

## Green checks that ARE meaningful for 013 (bounded — run these, NOT the full suite)
- `node --check background.js && node --check tests/run-all.js && node --check tests/unit/background/regenerate-ai-field.test.js && node --check tests/unit/models/data-models.test.js`
- `research/verifications/013-spec-root-cause/verify-013-analysis.mjs` (13/13): transformer plumbing + title-only prompt removed + routes
  through Summarizer + surfaces failure.
- `research/verifications/013-spec-root-cause/verify-013-p1.mjs` (9/9): save payload carries transcript + completed insights; guard will not fire.
- `tests/unit/background/regenerate-ai-field.test.js` (8/8): real handler — summary/category/tags
  regen, no-model friendly failure, missing-entry + invalid-field throws, transcript (not
  description) reaches Summarizer, model resolved from `resolveModel()`.
- `grep auto-save background.js` → NONE (P2 auto-call removed).
- `grep 'regenerateAIInsights is not a function' tests/ background.js models/` → 0 (obsolete test deleted).
- `updateAIInsights` defined (VideoEntryRepository.js) + called (background.js regenerateAIField).
