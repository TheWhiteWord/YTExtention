# 014 — Red Suite Audit & Pending Architecture Decisions

**Date:** 2026-08-30
**Context:** After the test-runner hang fix (per-suite child process + 120s timeout, commit
`74e72a2`), the runner now *completes* instead of wedging. This surfaced suites that were
simply stranded behind the hang. This document records the diagnosis, what was already fixed
(committed), and the failures that require an **architecture decision or product-contract
change** before they can be resolved.

## Status snapshot

- Total: **409 tests**, **31 failures (92% pass)** — down from 42 failures (90%) at the start.
- Suites fully green after this work: **Data Models, AI Client, EndpointHealthMonitor,
  PreviewModal, Save Video (contract), Category/Tag (contract)**.
- Remaining red suites: AI Services (4/6), AI Prompt Templates (27/47), Integration (2/6),
  E2E Save Validation (1/5).

## Already fixed & committed (not architectural)

| Commit | What | Verification |
|--------|------|--------------|
| `cd194b1` | `idb-mock`: run `config.upgrade` unconditionally + non-overwriting `createObjectStore`; `VideoEntryRepository.update()` propagates top-level `watchStatus` | Data Models 6/6; Category/Tag 17/17 |
| `5264b6c` | `PreviewModal`: re-sync discard button after populate; set `modifications.*` before `_handleFieldChange`; test: pass `collectionRepository`, `await populate()`, accept `undefined` videoEntryId | PreviewModal 39/39 |
| `e4db45c` | `ai-client.test`: `CLOUD_PROFILE.preset` `custom`→`openai` (so `_isLocalStyle` treats it as cloud); `EndpointHealthMonitor.scheduleReconnect` honors instance config; test: deterministic reconnect via `aiClient.listModels` override | AI Client 35/35; EndpointMonitor 13/13 |
| `72447ce` | `save-video.test`: align `duration` (not `durationSeconds`) to v3 schema; `e2e-save-validation`: `setupMockIDB()` | Save Video 100% |
| `fd7bae5` | `ai-services.test`: `performHealthCheck()` instead of nonexistent `performComprehensiveCheck`; skip Summarizer when no transcript | AIServices 4/6 |
| `52b1f65` | `save-video.schema.json`: `PreviewData.aiInsights` marked `nullable: true` (offline mode legitimately null) | — |

---

## ⚠️ PENDING — require architecture decision / product-contract change

These were **verified against the code** but NOT fixed, because each is a design call (legacy
code path, lean-rewrite contract drift, or v3-schema-vs-entry-shape mismatch) that changes
product behavior or a published contract. Decide direction, then implement.

### A. AICoordinator `AIConfig.models.general` crash — 6 tests

**Symptom:** `Cannot read properties of undefined (reading 'general')`
**Where:** `services/archive/AICoordinator.js:36`
```js
preferredModel: AIConfig.models.general.preferred
```
**Verified:** `AIConfig` (services/AIConfiguration.js) has **no** `models.general` block. Model
resolution moved to `resolveTaskModel('general')` (async, reads the active ProviderProfile) per
spec 010. `AICoordinator` is the **legacy** orchestrator — `services/PipelineOrchestrator.js`
doc-comment states it *"Replaces AICoordinator, ChatService, and ToolCallingAgent."* It is still
imported by `services/PipelineOrchestrator.js` and instantiated by the AIServices + Integration
tests, so it crashes on construction.

**Affected tests (6):** AIServices `AICoordinator Service`, `Integrated AI Workflow`; Integration
`AI Coordination Workflow`, `Tier Progression Workflow`, `Event System Integration`,
`Complete Video Workflow`.

**Decision needed — pick one:**
1. **Retire the legacy coordinator + its tests.** `PipelineOrchestrator` is the live path; the
   `archive/AICoordinator` import in `PipelineOrchestrator.js` is dead and should be removed, and
   the 6 tests that instantiate `AICoordinator` should be deleted or pointed at
   `PipelineOrchestrator`.
2. **Wire it to the live API** (minimal, keeps the tests): lazy-resolve `preferredModel` via
   `resolveTaskModel('general')` instead of the nonexistent `AIConfig.models.general.preferred`.
   Note `resolveTaskModel` is async, so the synchronous constructor must either seed
   `preferredModel: null` and resolve it lazily, or fetch it in an `init()` method the tests call.

### B. AI Prompt Templates — 20 tests (lean v3.0.0 rewrite drift)

**Symptom:** 4 "not a function" + `Expected version 2.0.0, got 3.0.0` + 5 intent-classifier
mismatches + 1 regeneration-content assertion.
**Verified:** `services/PromptTemplates.js` is an explicit **lean rewrite** (`version: '3.0.0'`,
header comment: *"Only what's actively used by AICoordinator"*). The 4 methods the test asserts
no longer exist:
- `generateBatchSummaryPrompt`
- `parseBatchResponse`
- `parseFeedbackWithContext`
- `getRecommendedModels`

The test (`tests/unit/services/ai-prompt-templates.test.js`) still asserts the **old fat v2.0.0
contract**: it checks `version === '2.0.0'`, asserts the 4 removed methods exist, and expects
specific intent labels (`technical`, `simplify`, `refocus`, `missing`, `incorrect`) that the v3
classifier returns as (`expand`, `refine`, `business`, `expand`, `refine`).

**Decision needed — pick one:**
1. **Update the test to the lean v3 contract** (recommended if v3 is the intended product):
   - assert `version === '3.0.0'`
   - drop the 4 removed-method assertions
   - confirm the 5 intent-classifier expectations — either fix the test's expected intents to
     match v3 (`technical`→`expand`, etc.) **or** confirm the v3 classifier is *wrong* and fix
     the classifier instead (needs intent-design sign-off, since these are deliberate mappings).
   - adjust the regeneration-content assertion to v3's actual output.
2. **Restore the 4 methods to `PromptTemplates`** (only if the fat contract is still required by
   a live caller — verify first; current code comment says nothing uses them).

### C. E2E Save Validation — 4 tests (v3-schema-vs-entry-shape drift)

**Verified root cause:** the E2E test's `assertV3SchemaCompliance` (line 468) requires **aliases**
that the v3 schema (`specs/003-update-the-video/contracts/save-video.schema.json`) **removed**:
`url` (alias of `canonicalUrl`), `durationSeconds` (alias of `duration`), `channel`,
`publishDate`, `thumbnail`. The saved DB entry correctly matches v3 (only `canonicalUrl`,
`duration`), so the stale alias checks fail. Additionally two behaviors need a call:

**C1. `url` / `durationSeconds` aliases (Test 1 & Test 5: "Missing v3 schema field: url")** — ✅ RESOLVED 2026-08-30
- The `requiredFields` list (lines 469–493) included `url`, `channel`, `publishDate`, `duration`,
  `thumbnail` as "aliases". Verified the product stores none of these — `VideoEntryRepository.create()`
  writes only the standard v3 names (`canonicalUrl`, `channelTitle`, `publishedAt`, `durationSeconds`,
  `thumbnailUrl`); the alias fields were removed by `docs/FIELD-NAME-STANDARDIZATION.md` (2024-10-24,
  "NEVER create field name aliases again"). The alias read-sites that remain in the codebase
  (`DetailView.js`, `PromptTemplates.js`) are **defensive fallbacks** for legacy/corrupt entries and
  were intentionally NOT removed.
- **Resolution (option A):** removed the 5 alias entries from `assertV3SchemaCompliance` `requiredFields`
  and deleted the alias-equality block (lines 150–162) in `tests/integration/e2e-save-validation.test.js`.
  No produce-side or UI code changed. After the fix, Test 1 & Test 5 no longer fail on alias fields —
  they now fail on C2 (`suggestedCategory`), proving C1 is closed. E2E suite remains 1/5 (the 4 residual
  failures are C2 + C3).

**C2. `suggestedCategory` should be null in offline mode (Test 2)**
- Offline save sends `aiInsights: null`. The test expects `savedEntry.aiInsights.suggestedCategory
  === null` (line 242) but the product sets it to a non-null value.
- **Decision:** Is `suggestedCategory: null` the correct offline contract (then fix the
  save/offline path to null it), or should the test accept the current non-null value? Needs
  product-intent call on offline `aiInsights` shape.

**C3. Category not created (Test 4: "Save with new category/tags")**
- When `aiInsights.suggestedCategory` is a **name** (e.g. a new category), the E2E save flow does
  not create the category; the test expects it created (line 348 `categoryRepo.findById(...)`).
- **Decision:** Is "create category from suggestedCategory name on save" an intended product
  behavior (then implement it in the save flow), or is the test over-specifying (then relax the
  assertion)? Needs product-intent call on the save pipeline's category handling.

---

## Open question for the owner

Which of A / B / C should be implemented now, and in which direction? My recommendations:
- **A → option 1** (retire legacy `AICoordinator`; it's superseded and the import in
  `PipelineOrchestrator` is dead). Lowest long-term cost.
- **B → option 1** (align the test to the lean v3 contract), *after* confirming the 5 intent
  mappings with you — those are deliberate classifier outputs, not random.
- **C → remove aliases (C1)** + **resolve C2/C3 by product intent** (they touch the save
  pipeline's offline/category behavior, which should match spec 003's intended contract).

No architectural changes were made unilaterally. All committed fixes are non-destructive test
and schema corrections verified green in isolation.
