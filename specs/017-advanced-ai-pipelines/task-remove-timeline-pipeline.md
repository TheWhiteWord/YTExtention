# Task: Remove `/timeline` Pipeline

> **Spec**: 017-advanced-ai-pipelines  
> **Decision**: The `/timeline` pipeline use-case (learning path generation) is too edge and requires significant work to implement correctly. Removing it now avoids maintaining dead weight. A different pipeline can be added later when the use-case is clearer.

---

## What to Remove

### 1. Pipeline File

- [x] `services/pipelines/TimelinePipeline.js` — delete entirely
- [x] Remove `import TimelinePipeline from './pipelines/TimelinePipeline.js';`
- [x] Remove `this.timelinePipeline` initialization in constructor
- [x] Remove `case 'timeline':` from `executeAgent()` switch
- [x] Remove `{ id: 'timeline' }` from the command registry in `_parseCommand()` (if there's an explicit allowlist — otherwise the default case handles it)
- [x] Remove `/timeline "topic"` from `showAgentHelp()` help text
- [x] Remove timeline from the example commands string
- [x] Search for any test that references `TimelinePipeline` or `/timeline`
- [x] Remove or update those test files
- [x] Remove `specs/017-advanced-ai-pipelines/brief-timeline.md`
- [x] Search for `/timeline` in README.md and other docs, remove mentions
- [x] Search for `timelinePipeline` across the codebase

---

## Verification

After removal:

1. `grep -rn "timeline" services/ spec/ sidepanel/ --include="*.js"` — should return zero hits ✅
2. `grep -rn "TimelinePipeline" . --include="*.js"` — should return zero hits ✅
3. Full test suite passes (`timeout 180 npm run test`) — 399/399 pass ✅
4. Extension loads without errors (background.js has no dangling reference) ✅

---

## Implementation Brief

### Files Deleted
- `services/pipelines/TimelinePipeline.js` — pipeline class removed entirely
- `tests/integration/TimelinePipeline.test.js` — integration test removed
- `specs/017-advanced-ai-pipelines/brief-timeline.md` — brief removed

### Files Modified
- `services/PipelineOrchestrator.js`:
  - Removed `import TimelinePipeline`
  - Removed `this.timelinePipeline` initialization in constructor
  - Removed `case 'timeline':` from `executeAgent()` switch
  - Removed `case 'timeline':` from `_parseCommand()` switch
- `sidepanel/AgentTab.js`:
  - Removed `/timeline "topic"` from `showAgentHelp()` help text
- `sidepanel.html`:
  - Replaced `/timeline "topic"` with `/gaps "domain"` in example commands hint
- `tests/unit/CommandParser.test.js`:
  - Removed `/timeline 'web development'` test case
- `specs/017-advanced-ai-pipelines/agent-commands-inventory.md`:
  - Removed `/timeline` row from Slash Commands table
  - Removed `'timeline' → TimelinePipeline.execute(...)` from data flow
  - Removed `TimelinePipeline` from Pipeline Dependency Map
- `specs/017-advanced-ai-pipelines/available-data-inventory.md`:
  - Removed `/timeline` row from "What the Pipelines Actually Read" table
- `specs/017-advanced-ai-pipelines/study_refine__tasks/task-01-pipeline-skeleton-alignment.md`:
  - Updated `executeAgent()` command list to remove `timeline`

### Verification Results
- `grep -rn "timeline" services/ sidepanel/ --include="*.js"` → 0 hits
- `grep -rn "TimelinePipeline" . --include="*.js"` → 0 hits
- `timeout 180 npm run test` → 399/399 pass (50s)

---

## Notes

- The `/connections` pipeline already provides prerequisite/follow-up relationships and the learning path inference (limited transitivity) covers the most valuable part of what `/timeline` was trying to do
- If a dedicated learning path feature is wanted later, it can be built as a new pipeline with a clean design, not a reactivation of the current stub-heavy implementation
