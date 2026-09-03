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

- `services/pipelines/ConnectionsPipeline.js` — delete entirely

### 2. PipelineOrchestrator.js

- Remove `import ConnectionsPipeline from './pipelines/ConnectionsPipeline.js';`
- Remove `this.connectionsPipeline` initialization in constructor
- Remove `case 'connections':` from `executeAgent()` switch
- Remove `connections` from `_parseCommand()` parameter parsing

### 3. AgentTab.js (UI)

- Remove `/connections [video-id]` from `showAgentHelp()` help text
- Remove connections from example commands string

### 4. Tests

- Search for any test that references `ConnectionsPipeline` or `/connections`
- Remove or update those test files

### 5. Spec Folder

- Remove `specs/017-advanced-ai-pipelines/brief-connections.md`

### 6. Documentation

- Search for `/connections` in README.md and other docs, remove mentions

---

## Verification

After removal:

1. `grep -rn "connections" services/ spec/ sidepanel/ --include="*.js"` — should return zero hits for pipeline references
2. `grep -rn "ConnectionsPipeline" . --include="*.js"` — should return zero hits
3. Full test suite passes (`timeout 180 npm run test`)
4. Extension loads without errors

---

## Notes

- The `knowledgeConnections` store stays — it's used by DetailView
- `ConnectionDiscovery.js` stays — it's used by save-time discovery
- Only the agent-mode pipeline (formatter) is removed
- This is consistent with the decision to remove `/timeline` — both were redundant with save-time systems
