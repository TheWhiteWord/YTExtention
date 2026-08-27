# Test-suite red baseline (reference — do NOT re-investigate each run)

**Recorded:** 2026-08-27, after 013 P1 (SaveTab plumbing) + P2 (remove post-save auto-call).
**Command:** `npm run test`

These failures are **pre-existing and stable** across P1/P2. NONE are regressions from 013
phases 1–2. Re-running the suite reproduces the same set; do not re-triage unless a NEW
failure appears.

## Bucket A — Environmental (no AI endpoint configured in test fixtures)
- `EndpointHealthMonitor Service`: `Cannot read properties of undefined (reading 'includes')`,
  `Failed to fetch`, `Failed to parse URL from /v1/models` — model-list health check, no endpoint.
- `Summarizer Service`: `Summary generation failed: No transcript available — summary requires a transcript`
  — CORRECT 012 behavior; fixture has no transcript. Not a bug.
- `Connection discovery failed: Source video test_video_001 not found`
- `KnowledgeConnectionRepository CRUD: Failed to retrieve connections by source video`
- `UserQueryRepository CRUD: ... not found` — DB-state collisions from prior runs not cleaning up.

## Bucket B — Legacy / unrelated wiring (pre-existing)
- `AICoordinator Service`: `Cannot read properties of undefined (reading 'general')`
- `Integrated AI Workflow`: `Cannot read properties of undefined (reading 'general')`
- `Batch Prompt Basic/Max Videos/Direction`: `this.templates.generateBatchSummaryPrompt is not a function`
- `Parse Batch Response Valid/Invalid`: `this.templates.parseBatchResponse is not a function`
- `Extract Feedback Intent *`: intent detection mismatches (`expand`/`refine`/`business` vs expected)
- `Parse Feedback with Context Valid/Invalid`: `this.templates.parseFeedbackWithContext is not a function`
- `Model Recommendations *`: `this.templates.getRecommendedModels is not a function`
- `Version Updated: Expected version 2.0.0, got 3.0.0` — version constant drift in a test.

## Bucket C — Missing repo methods (013 P4 implements these)
- `VideoEntryRepository.updateAIInsights(): repo.updateAIInsights is not a function`
- `VideoEntryRepository.regenerateAIInsights(): ... already exists` (cascades from update path)
- `Regeneration Prompt Summary: Regeneration prompt missing summary requirements`
- `VideoEntryRepository CRUD: Failed to update video entry` (cascade of the updateAIInsights miss)

## What 013 phases clear
- **P4** clears Bucket C (`updateAIInsights` + rewire regenerate handler).
- Buckets A/B are environmental / out of 013 scope; not addressed by this spec.

## Green checks that ARE meaningful for 013
- `node --check` on every changed file.
- `verify-013-analysis.mjs` (12/12): transformer plumbing + title-only prompt confirmed.
- `verify-013-p1.mjs` (9/9): save payload carries transcript + completed insights; guard will not fire.
- `grep auto-save background.js` → NONE (P2 auto-call removed).
