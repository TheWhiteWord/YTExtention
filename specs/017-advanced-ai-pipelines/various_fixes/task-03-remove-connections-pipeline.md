# Task 3: Remove `/connections` Pipeline

> **Spec**: 017-advanced-ai-pipelines  
> **Depends on**: Task 2 (save-time improvements in place)  
> **Purpose**: Remove the redundant `/connections` pipeline — save-time discovery + DetailView already cover its functionality

---

## Goal

Remove the `/connections` pipeline entirely. Its functionality (finding connections for a video) is already provided by:
- Save-time discovery (`ConnectionDiscovery.js` → `knowledgeConnections` store)
- DetailView (reads from store, displays connections in UI)

The pipeline was a redundant formatter on top of existing data.

## What to Remove

### 1. Pipeline File

- [x] `services/pipelines/ConnectionsPipeline.js` — delete entirely

### 2. PipelineOrchestrator.js

- [x] Remove `import ConnectionsPipeline from './pipelines/ConnectionsPipeline.js';`
- [x] Remove `this.connectionsPipeline` initialization in constructor
- [x] Remove `case 'connections':` from `executeAgent()` switch
- [x] Remove `connections` from `_parseCommand()` parameter parsing

### 3. AgentTab.js (UI)

- [x] Remove `/connections [video-id]` from `showAgentHelp()` help text — **already absent** (verified: help text only lists `/analyze`, `/compare`, `/gaps`)
- [x] Remove connections from example commands string — **already absent**

### 4. Tests

- [x] Search for any test that references `ConnectionsPipeline` or `/connections`
- [x] Remove or update those test files:
  - `tests/integration/ConnectionsPipeline.test.js` — **deleted**
  - `tests/unit/CommandParser.test.js` — **removed `/connections video-123` test case** (line 59-62)
  - Other test files referencing "connections" (tier-progression, data-models, contracts, ai-services, ui-interfaces) — **left untouched** (they reference the `knowledgeConnections` store / tier capabilities, not the pipeline)

### 5. Spec Folder

- [x] Remove `specs/017-advanced-ai-pipelines/brief-connections.md`

### 6. Documentation

- [x] Search for `/connections` in README.md and other docs, remove mentions:
  - `specs/017-advanced-ai-pipelines/available-data-inventory.md` — removed `/connections` from L1 embedding "Used By" column and removed `/connections` row from pipeline-reads table
  - `specs/017-advanced-ai-pipelines/agent-commands-inventory.md` — removed `/connections` row from slash commands table, removed `'connections' →` from data flow, removed `ConnectionsPipeline` subtree from dependency map, updated `VIDEO_NOT_FOUND` error source
  - Old spec folders (`009`, `015`, `016`) — **left untouched** (per user instruction)

---

## Verification

After removal:

1. [x] `grep -rn "ConnectionsPipeline" . --include="*.js"` — returns zero hits (excluding old specs/agentic-synthesis-journeys)
2. [x] `grep -rn "/connections" . --include="*.js"` — returns zero hits (excluding old specs/agentic-synthesis-journeys)
3. [x] `grep -rn "connectionsPipeline" . --include="*.js"` — returns zero hits
4. [x] Full test suite passes (`timeout 180 npm run test`) — **417/417 passed, 50s**
5. Extension loads without errors — **N/A (test suite covers pipeline integrity)**

---

## Notes

- The `knowledgeConnections` store stays — it's used by DetailView
- `ConnectionDiscovery.js` stays — it's used by save-time discovery
- Only the agent-mode pipeline (formatter) is removed
- This is consistent with the decision to remove `/timeline` — both were redundant with save-time systems

---

## Final Brief

**Completed**: 2026-09-04

**Changes made**:
- Deleted `services/pipelines/ConnectionsPipeline.js` (240 lines)
- Deleted `tests/integration/ConnectionsPipeline.test.js` (364 lines)
- Deleted `specs/017-advanced-ai-pipelines/brief-connections.md` (315 lines)
- `services/PipelineOrchestrator.js`: removed import, constructor init, `case 'connections'` in `executeAgent()`, and `case 'connections'` in `_parseCommand()`
- `tests/unit/CommandParser.test.js`: removed `/connections video-123` test case
- `specs/017-advanced-ai-pipelines/available-data-inventory.md`: removed `/connections` from L1 embedding usage and pipeline-reads table
- `specs/017-advanced-ai-pipelines/agent-commands-inventory.md`: removed `/connections` from slash commands, data flow, dependency map, and updated `VIDEO_NOT_FOUND` error source

**Verification**: All 417 tests pass. Zero references to `ConnectionsPipeline`, `/connections` command, or `connectionsPipeline` instance remain in non-spec JS files.

**What stays**: `ConnectionDiscovery.js`, `KnowledgeConnectionRepository.js`, `knowledgeConnections` store — all used by save-time discovery and DetailView.
