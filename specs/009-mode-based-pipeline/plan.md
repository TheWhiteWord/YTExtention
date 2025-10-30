
# Implementation Plan: Mode-Based Pipeline Architecture

**Branch**: `009-mode-based-pipeline` | **Date**: 2025-10-30 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/media/theww/AI/Code/AI/YTExtention/specs/009-mode-based-pipeline/spec.md`

## Execution Flow (/plan command scope)
```
1. Load feature spec from Input path
   → If not found: ERROR "No feature spec at {path}"
2. Fill Technical Context (scan for NEEDS CLARIFICATION)
   → Detect Project Type from context (web=frontend+backend, mobile=app+api)
   → Set Structure Decision based on project type
3. Fill the Constitution Check section based on the content of the constitution document.
4. Evaluate Constitution Check section below
   → If violations exist: Document in Complexity Tracking
   → If no justification possible: ERROR "Simplify approach first"
   → Update Progress Tracking: Initial Constitution Check
5. Execute Phase 0 → research.md
   → If NEEDS CLARIFICATION remain: ERROR "Resolve unknowns"
6. Execute Phase 1 → contracts, data-model.md, quickstart.md, agent-specific template file (e.g., `CLAUDE.md` for Claude Code, `.github/copilot-instructions.md` for GitHub Copilot, `GEMINI.md` for Gemini CLI, `QWEN.md` for Qwen Code or `AGENTS.md` for opencode).
7. Re-evaluate Constitution Check section
   → If new violations: Refactor design, return to Phase 1
   → Update Progress Tracking: Post-Design Constitution Check
8. Plan Phase 2 → Describe task generation approach (DO NOT create tasks.md)
9. STOP - Ready for /tasks command
```

**IMPORTANT**: The /plan command STOPS at step 7. Phases 2-4 are executed by other commands:
- Phase 2: /tasks command creates tasks.md
- Phase 3-4: Implementation execution (manual or via tools)

## Summary

This feature implements a fundamental architectural simplification of the YouTube Knowledge Shelf's AI interaction layer, transitioning from a complex multi-tier orchestration system to a streamlined dual-mode pipeline architecture. The system will provide two distinct interaction patterns: **Chat Mode** for conversational library interaction with optional context attachment, and **Agent Mode** for executing structured analysis pipelines (/analyze, /compare, /connections, /timeline, /gaps) with visible progress tracking. This refactor eliminates runtime tool-calling overhead, removes multi-tier LLM management, and replaces 4 orchestration layers with a single PipelineOrchestrator, while maintaining sophisticated AI capabilities through deterministic, multi-stage pipelines that use a single qwen3:4B model. The architecture enables explainable operations (users see progress trees), faster responses (parallelized LLM calls), and richer studies (multi-pass synthesis) while reducing codebase complexity by ~30%.

## Technical Context
**Language/Version**: Vanilla JavaScript (ES6+) - Chrome Extension Manifest V3 environment  
**Primary Dependencies**: 
  - Ollama API (local LLM server) with qwen3:4B model and embeddinggemma (768-dim)
  - IndexedDB v8 (YouTubeCollections database) via idb-compat.js wrapper
  - Existing services: EmbeddingService, EmbeddingStore, ConnectionDiscovery, OllamaAPIClient
  - Chrome Extension APIs (tabs, storage, scripting, sidePanel)
**Storage**: IndexedDB v8 with stores: videoEntries, transcriptChunks, studies, categories, tags, collections, knowledgeConnections, conversations, userQueries, toolExecutions  
**Testing**: Manual browser extension testing + integration tests for pipelines  
**Target Platform**: Chrome browser extension (desktop)
**Project Type**: Single (Chrome Extension) - no frontend/backend split  
**Performance Goals**: 
  - Chat Mode: Streaming responses start within 2 seconds
  - Agent Mode Standard: Complete in ~10 seconds
  - Agent Mode Deep: Complete in ~20 seconds
  - Context selector: Return results within 1 second for 100+ video libraries
  - Progress tree: Update within 500ms of stage transitions
**Constraints**: 
  - Must preserve instant edit-reload cycles (no build tools)
  - Must maintain vanilla JavaScript (no TypeScript compilation)
  - Must use single LLM model (qwen3:4B) for all operations
  - Must keep existing IndexedDB schema (no data migration needed)
  - Must archive (not delete) existing services during transition
**Scale/Scope**: 
  - Replace 4 services (ToolCallingAgent, ModelTierManager, AICoordinator, ChatService)
  - Create 1 orchestrator + 4 pipeline classes
  - Simplify RAGService (keep only 3 methods)
  - Build 2 new UI modes (Chat Mode enhancements + Agent Mode tab)
  - Support libraries with 100+ videos
  - 6-week implementation (6 phases)

## Constitution Check
*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**P1 - Knowledge Management Architecture**: ✅ **PASS** - This refactor maintains vanilla JavaScript (no build tools) while simplifying the sophisticated AI architecture. Removing TypeScript-era complexity (ModelTierManager, ToolCallingAgent) actually strengthens edit-reload cycles by reducing service interdependencies. The 2000+ lines of AI services remain intact, just reorganized into clearer pipelines.

**P2 - Progressive Enhancement**: ✅ **PASS** - Both Chat and Agent modes support graceful degradation. Chat Mode works without AI (CRUD operations, basic retrieval). Agent Mode shows clear states (pending, processing, complete, offline). No changes to YouTube page integration - focus is on side panel architecture.

**P3 - Local-First AI Privacy**: ✅ **PASS** - All AI processing continues via local Ollama (qwen3:4B model). Actually simplifies privacy model by removing multi-tier orchestration - single model means clearer privacy boundaries. Progress tree shows users exactly what's happening with their data.

**P4 - Tiered Enhancement Strategy**: ✅ **PASS** - Feature enhances Tier 3 (Advanced Intelligence) by making conversational queries more powerful and structured analysis more transparent. Chat Mode provides immediate value even without Agent Mode. Each pipeline depth (quick/standard/deep) provides complete results at different thoroughness levels.

**P5 - Knowledge Transformation**: ✅ **PASS WITH ENHANCEMENT** - This refactor significantly improves knowledge transformation through: (1) Studies created from both Chat conversations and Agent pipelines, (2) Connection pipeline reveals video relationships, (3) Timeline pipeline creates learning paths, (4) Gap analysis identifies knowledge holes, (5) All outputs maintain source traceability with video citations and timestamps. This is a major upgrade to queryable knowledge capabilities.

## Project Structure

### Documentation (this feature)
```
specs/[###-feature]/
├── plan.md              # This file (/plan command output)
├── research.md          # Phase 0 output (/plan command)
├── data-model.md        # Phase 1 output (/plan command)
├── quickstart.md        # Phase 1 output (/plan command)
├── contracts/           # Phase 1 output (/plan command)
└── tasks.md             # Phase 2 output (/tasks command - NOT created by /plan)
```

### Source Code (repository root)
```
# Option 1: Single project (DEFAULT)
src/
├── models/
├── services/
├── cli/
└── lib/

tests/
├── contract/
├── integration/
└── unit/

# Option 2: Web application (when "frontend" + "backend" detected)
backend/
├── src/
│   ├── models/
│   ├── services/
│   └── api/
└── tests/

frontend/
├── src/
│   ├── components/
│   ├── pages/
│   └── services/
└── tests/

# Option 3: Mobile + API (when "iOS/Android" detected)
api/
└── [same as backend above]

ios/ or android/
└── [platform-specific structure]
```

**Structure Decision**: Option 1 (Single project) - Chrome Extension with existing structure preserved

Current structure (relevant parts):
```
services/
  ├── pipelines/           # NEW: Pipeline implementations
  │   ├── AnalysisPipeline.js
  │   ├── ChatPipeline.js
  │   ├── ConnectionsPipeline.js
  │   └── TimelinePipeline.js
  ├── archive/             # NEW: Archived complex services
  │   ├── ToolCallingAgent.js
  │   ├── ModelTierManager.js
  │   ├── AICoordinator.js
  │   └── ChatService.js
  ├── PipelineOrchestrator.js  # NEW: Single entry point
  ├── RAGService.js        # SIMPLIFIED: Keep 3 methods only
  ├── EmbeddingService.js  # UNCHANGED
  ├── EmbeddingStore.js    # UNCHANGED
  ├── OllamaAPIClient.js   # UNCHANGED
  └── ConnectionDiscovery.js # UNCHANGED

lib/
  ├── ChatUI.js            # ENHANCED: Add command palette, context bar
  ├── ContextSelector.js   # NEW: Unified search modal
  └── ProgressTree.js      # NEW: Agent Mode progress display

sidepanel.html             # ENHANCED: Add mode toggle, Agent tab
```

## Phase 0: Outline & Research
1. **Extract unknowns from Technical Context** above:
   - For each NEEDS CLARIFICATION → research task
   - For each dependency → best practices task
   - For each integration → patterns task

2. **Generate and dispatch research agents**:
   ```
   For each unknown in Technical Context:
     Task: "Research {unknown} for {feature context}"
   For each technology choice:
     Task: "Find best practices for {tech} in {domain}"
   ```

3. **Consolidate findings** in `research.md` using format:
   - Decision: [what was chosen]
   - Rationale: [why chosen]
   - Alternatives considered: [what else evaluated]

**Output**: research.md with all NEEDS CLARIFICATION resolved

## Phase 1: Design & Contracts
*Prerequisites: research.md complete*

1. **Extract entities from feature spec** → `data-model.md`:
   - Entity name, fields, relationships
   - Validation rules from requirements
   - State transitions if applicable

2. **Generate API contracts** from functional requirements:
   - For each user action → endpoint
   - Use standard REST/GraphQL patterns
   - Output OpenAPI/GraphQL schema to `/contracts/`

3. **Generate contract tests** from contracts:
   - One test file per endpoint
   - Assert request/response schemas
   - Tests must fail (no implementation yet)

4. **Extract test scenarios** from user stories:
   - Each story → integration test scenario
   - Quickstart test = story validation steps

5. **Update agent file incrementally** (O(1) operation):
   - Run `.specify/scripts/bash/update-agent-context.sh copilot`
     **IMPORTANT**: Execute it exactly as specified above. Do not add or remove any arguments.
   - If exists: Add only NEW tech from current plan
   - Preserve manual additions between markers
   - Update recent changes (keep last 3)
   - Keep under 150 lines for token efficiency
   - Output to repository root

**Output**: data-model.md, /contracts/*, failing tests, quickstart.md, agent-specific file

## Phase 2: Task Planning Approach
*This section describes what the /tasks command will do - DO NOT execute during /plan*

**Task Generation Strategy**:

1. **Foundation Tasks** (from Architecture Doc Phase 1):
   - Archive old services (ToolCallingAgent, ModelTierManager, AICoordinator, ChatService)
   - Create PipelineOrchestrator skeleton (from contract)
   - Simplify RAGService (remove tier management, keep 3 methods)
   - Unit tests for orchestrator methods (_detectChatIntent, _parseCommand)

2. **Pipeline Implementation Tasks** (from contracts/):
   - Each pipeline gets 3 tasks:
     1. [P] Create pipeline class with execute() method
     2. [P] Implement all private stage methods
     3. [P] Write integration tests per quickstart scenarios
   - Order: ChatPipeline → AnalysisPipeline → ConnectionsPipeline → TimelinePipeline
   - Rationale: ChatPipeline is simplest (foundation), others build on patterns

3. **UI Component Tasks** (from data-model.md + UI designs):
   - Mode switching (toggle button + localStorage persistence)
   - ContextSelector modal (shared component)
   - Chat Mode enhancements (command palette, context bar)
   - Agent Mode tab (command input, progress tree, result viewer)
   - Each component gets: Create [P] → Wire to orchestrator → Test with quickstart

4. **Integration Tasks** (from quickstart.md):
   - Wire PipelineOrchestrator to ChatUI
   - Wire PipelineOrchestrator to Agent Mode UI
   - Implement progress callbacks (orchestrator → progress tree UI)
   - Implement streaming callbacks (orchestrator → chat UI)
   - End-to-end tests for each quickstart scenario

5. **Polish Tasks**:
   - Error handling (all error codes from contracts)
   - Performance optimization (parallel LLM calls, caching)
   - UI polish (loading states, animations, keyboard shortcuts)
   - Documentation (JSDoc comments, README updates)

**Ordering Strategy**:
- **Phase 1 (Foundation)**: Archive + Orchestrator skeleton + RAGService simplification
- **Phase 2 (Chat Mode)**: ChatPipeline → Chat UI enhancements → Integration
- **Phase 3 (Agent Pipelines)**: Analysis → Connections → Timeline (parallel after foundation)
- **Phase 4 (Agent UI)**: Agent Mode tab → ContextSelector → Progress tree → Integration
- **Phase 5 (Polish)**: Error handling → Performance → Documentation
- **Phase 6 (Validation)**: Execute quickstart.md end-to-end

**Parallelization Opportunities** [P]:
- All 4 pipeline implementations (after orchestrator exists)
- All UI components (after interfaces defined)
- Contract tests (independent)
- Documentation tasks

**Task Numbering Example**:
```
001. [P] Archive old services to services/archive/
002. Create PipelineOrchestrator.js skeleton
003. Implement PipelineOrchestrator._detectChatIntent()
004. Implement PipelineOrchestrator._parseCommand()
005. Unit test: Intent detection accuracy
006. Unit test: Command parsing edge cases
007. [P] Create ChatPipeline.js
008. [P] Create AnalysisPipeline.js
009. [P] Create ConnectionsPipeline.js
010. [P] Create TimelinePipeline.js
... (continue through all phases)
050. Execute quickstart.md end-to-end validation
```

**Estimated Output**: 
- ~50 numbered tasks across 6 phases
- ~15 parallelizable tasks [P]
- Each task estimated 1-4 hours
- Total: 6-week implementation timeline (matches architecture doc roadmap)

**Dependencies Encoded**:
- Task N depends on Task M if M must complete first
- [P] means no dependencies (can run parallel)
- Phases are sequential (Phase N starts after Phase N-1 complete)

**Success Criteria per Task**:
- Contract tests pass (for service tasks)
- Quickstart scenario works (for integration tasks)
- UI looks like design mockup (for UI tasks)
- Performance target met (for optimization tasks)

**IMPORTANT**: This phase is executed by the /tasks command, NOT by /plan

## Phase 3+: Future Implementation
*These phases are beyond the scope of the /plan command*

**Phase 3**: Task execution (/tasks command creates tasks.md)  
**Phase 4**: Implementation (execute tasks.md following constitutional principles)  
**Phase 5**: Validation (run tests, execute quickstart.md, performance validation)

## Complexity Tracking
*Fill ONLY if Constitution Check has violations that must be justified*

**No Violations** - All constitutional principles aligned:
- P1: Maintains vanilla JavaScript, improves edit-reload by reducing service interdependencies
- P2: Both modes support graceful degradation, no YouTube integration changes
- P3: All processing remains local via Ollama, single model simplifies privacy
- P4: Features work at all tiers, each depth level provides complete value
- P5: Significantly enhances knowledge transformation through 5 pipeline types

This refactor **reduces** complexity while maintaining sophisticated AI capabilities.


## Progress Tracking
*This checklist is updated during execution flow*

**Phase Status**:
- [x] Phase 0: Research complete (/plan command) - ✅ 2025-10-30
- [x] Phase 1: Design complete (/plan command) - ✅ 2025-10-30
- [x] Phase 2: Task planning complete (/plan command - describe approach only) - ✅ 2025-10-30
- [ ] Phase 3: Tasks generated (/tasks command)
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Gate Status**:
- [x] Initial Constitution Check: PASS
- [x] Post-Design Constitution Check: PASS
- [x] All NEEDS CLARIFICATION resolved (none found)
- [x] Complexity deviations documented (none - all constitutional principles aligned)

---
*Based on Constitution v3.0.0 - See `/memory/constitution.md`*
