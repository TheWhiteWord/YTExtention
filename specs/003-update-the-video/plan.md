
# Implementation Plan: Video Entry Management System Refinement

**Branch**: `003-update-the-video` | **Date**: 2025-10-16 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/media/theww/AI/Code/AI/YTExtention/specs/003-update-the-video/spec.md`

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

Refine the video entry management system to provide a comprehensive workflow for saving, previewing, and editing YouTube videos with AI-powered insights. The system requires Ollama as a prerequisite and automatically generates AI summaries, categories, and tags for every video save - no user toggles or tier selection needed. Key improvements include: automatic metadata extraction, always-on AI generation with configurable model selection, multi-select dropdowns for categories/tags, natural language feedback for AI regeneration, proper separation of immutable video metadata from regenerable AI insights, and enhanced library views. The only optional feature is connection discovery (resource-intensive). The implementation maintains vanilla JavaScript architecture with zero build complexity.

**IMPORTANT ARCHITECTURAL CHANGE**: Remove all existing "tier selection" UI elements (tier indicators, AI toggle checkboxes for summary/category/tags). These were development tracking artifacts that should not be user-facing. The new simplified approach: Ollama required → AI always runs → Only "Find Connections" checkbox remains optional.

## Technical Context
**Language/Version**: Vanilla JavaScript (ES6+), Chrome Extension Manifest V3  
**Primary Dependencies**: IndexedDB (idb-compat.js wrapper), Local Ollama API (http://127.0.0.1:11434)  
**Storage**: IndexedDB with enhanced v2 schema (VideoEntry, AIInsights, Categories, Tags, Connections)  
**Testing**: Unit tests for models/services, integration tests for AI workflows, contract tests for message schemas  
**Target Platform**: Chrome Extension (desktop), requires Chromium-based browsers
**Project Type**: Single project (Chrome Extension) with vanilla JavaScript - no build tools  
**Performance Goals**: <100ms UI response, AI processing 2-10s per video depending on model/tier, graceful offline degradation  
**Constraints**: Zero build complexity (instant reload), local-first AI via Ollama (prerequisite), preserve 2000+ lines of AI services architecture, privacy-first (no external API calls)  
**Scale/Scope**: Single-user extension, ~50 UI components, 8 core AI services, support for multiple Ollama models with configurable sequencing. Application requires Ollama installation - can prompt user to install/configure if not detected. Auto-download suggested models or allow model selection in settings.

**AI Model Architecture** (from ENTRIES.md):
- Embedding models: `nomic-embed-text`, `embeddinggemma` for similarity/clustering
- Specialized models: `summary:latest` for summaries, thinking models for complex reasoning
- General models: `qwen3` family (1B-14B) for various tasks, `gpt-oss:20b` as heavyweight option
- Fallback: `Lexi` (uncensored) for content that other models refuse
- Sequential processing: metadata → category → tags (with context dependencies)
- Modular prompts stored in separate configuration (AIPromptTemplates.js)

## Constitution Check
*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**P1 - Knowledge Management Architecture**: ✅ PASS - Feature maintains vanilla JavaScript with no build tools. All changes are incremental updates to existing services (VideoEntryRepository, AICoordinator) and UI components (sidepanel.html/js). Instant edit-reload preserved. The 2000+ lines of AI services architecture remains untouched, only enhanced with new modular model selection logic.

**P2 - Progressive Enhancement**: ✅ PASS - Feature follows tiered development approach (not user-facing tiers):
- Core functionality: Manual entry creation with collection selection, tags, notes
- AI enhancement (always active when Ollama running): Auto-generation of summary/categories/tags
- Advanced intelligence (user-optional): Connection discovery via checkbox
Ollama is a prerequisite for the application. The only user choice is whether to enable expensive connection discovery. Development tiers (1/2/3) are for implementation tracking only, not exposed in UI.

**P3 - Local-First AI Privacy**: ✅ PASS - All AI processing via local Ollama (127.0.0.1:11434). AI insights stored separately from immutable video metadata, can be regenerated or cleared without affecting source data. Clear UI indicators for AI availability status. No external API calls.

**P4 - Tiered Enhancement Strategy**: ✅ PASS - Development follows tiered implementation:
- Implementation phase 1: Core save/organize functionality
- Implementation phase 2: AI summary/category/tags (always active, not optional for users)
- Implementation phase 3: Connection discovery (optional checkbox for users)
Ollama prerequisite check happens at startup. UI shows clear status if Ollama offline (error state), but doesn't offer "tier 1 mode" as a feature. Users either have AI or get prompted to install Ollama.

**P5 - Knowledge Transformation**: ✅ PASS - Enhanced preview and editing improve knowledge capture quality. AI insights (summary, categories, tags) make videos queryable. Separate storage of AI insights enables future re-analysis with better models. Connection discovery creates knowledge graph. Source traceability maintained via immutable video metadata fields (title, author, URL, etc.).

**Constitutional Alignment**: All principles satisfied. Feature enhances existing architecture without adding build complexity or compromising privacy/offline capabilities.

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

**Structure Decision**: [DEFAULT to Option 1 unless Technical Context indicates web/mobile app]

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

1. **Foundation Tasks** (sequential):
   - Create `CategoryRepository.js` with deduplication logic
   - Create `TagRepository.js` (extract from VideoEntryRepository)
   - Update database migration to add v3 schema (categories, tags stores)
   - Contract tests for Category/Tag schemas

2. **UI Component Tasks** (can be parallel after foundation):
   - Create `lib/MultiSelectDropdown.js` reusable component
   - Create `lib/PreviewModal.js` component
   - Add styles for multi-select and preview to design-system.css
   - Unit tests for both components

3. **Enhanced Save Workflow Tasks** (depends on UI components):
   - **REMOVE**: Tier indicator UI, AI enhancement toggles (summary/category/tags checkboxes)
   - **REMOVE**: "Advanced" mode toggle that was meant for AI features
   - **ADD**: Ollama prerequisite check on extension startup
   - Update `sidepanel.html` - simplify form (only "Find Connections" checkbox for AI)
   - Update `sidepanel.js` with preview workflow and Ollama status handling
   - Implement form state preservation logic
   - Add validation rules for save video (including Ollama availability check)
   - Integration test: standard save flow with AI always active

4. **AI Enhancement Tasks** (depends on repositories):
   - Create `services/AIModelSelector.js` for model routing
   - Update `AICoordinator.js` with sequential processing (always active, not optional)
   - Update `AIPromptTemplates.js` with new prompts (category, tags, refinement)
   - Enhance `VideoEntryRepository.updateAIInsights()` method
   - Add `VideoEntryRepository.regenerateAIInsights()` method
   - Add Ollama availability service with auto-reconnect logic
   - Integration test: save flow with AI processing (standard workflow)

5. **Preview and Edit Tasks** (depends on AI enhancement):
   - Implement preview modal population logic
   - Add inline editing capabilities (multi-select for categories/tags)
   - Implement AI feedback regeneration flow
   - Add natural language feedback processing
   - Integration test: preview with edits flow

6. **Library View Tasks** (can be parallel):
   - Update library grid layout in sidepanel.html
   - Implement detail view expansion
   - Add edit modal trigger from detail view
   - Update library filtering (categories, AI status)
   - Integration test: library browsing and detail view

7. **Connection Discovery Tasks** (optional user feature):
   - Update connection discovery to use embeddings
   - Add connection preview in save preview modal (when checkbox enabled)
   - Update detail view to show connections
   - Implement bidirectional connection updates
   - Integration test: save with connections enabled (only optional feature)

8. **Error Handling & Polish** (final phase):
   - Add comprehensive error messages (especially Ollama not found/disconnected)
   - Implement Ollama connection monitoring and auto-reconnect
   - Add setup guide UI for first-time Ollama installation
   - Add loading indicators and progress tracking for AI processing
   - Add keyboard shortcuts
   - E2E test: complete user journeys including Ollama prerequisite flow

**Ordering Strategy**:
- TDD approach: Write failing tests, then implement to pass
- Bottom-up: Repositories → Services → UI Components → Integration
- Mark [P] for tasks that can run in parallel (independent files/modules)
- Critical path: Foundation → UI Components → Save Workflow → AI Enhancement

**Estimated Task Breakdown**:
- Foundation: 6 tasks
- UI Components: 5 tasks  
- Save Workflow: 8 tasks
- AI Enhancement: 7 tasks
- Preview/Edit: 6 tasks
- Library Views: 5 tasks
- Connections: 4 tasks (optional)
- Polish: 5 tasks
- **Total**: ~35-40 tasks

**Parallel Opportunities**:
- CategoryRepository + TagRepository can be built in parallel [P]
- MultiSelectDropdown + PreviewModal UI components [P]
- Library view updates independent of save workflow [P]
- Test writing can often happen parallel to implementation [P]

**IMPORTANT**: This phase is executed by the /tasks command, NOT by /plan. The /plan command stops here.

## Phase 3+: Future Implementation
*These phases are beyond the scope of the /plan command*

**Phase 3**: Task execution (/tasks command creates tasks.md)  
**Phase 4**: Implementation (execute tasks.md following constitutional principles)  
**Phase 5**: Validation (run tests, execute quickstart.md, performance validation)

## Complexity Tracking
*Fill ONLY if Constitution Check has violations that must be justified*

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| [e.g., 4th project] | [current need] | [why 3 projects insufficient] |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient] |


## Progress Tracking
*This checklist is updated during execution flow*

**Phase Status**:
- [x] Phase 0: Research complete (/plan command) - ✅ research.md created
- [x] Phase 1: Design complete (/plan command) - ✅ data-model.md, contracts/, quickstart.md created
- [x] Phase 2: Task planning complete (/plan command - describe approach only) - ✅ Strategy documented above
- [ ] Phase 3: Tasks generated (/tasks command) - Ready for execution
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Gate Status**:
- [x] Initial Constitution Check: PASS - All 5 principles satisfied
- [x] Post-Design Constitution Check: PASS - No violations introduced
- [x] All NEEDS CLARIFICATION resolved - Technical context fully specified
- [x] Complexity deviations documented - None (constitutional compliance achieved)

---
*Based on Constitution v3.0.0 - See `/memory/constitution.md`*
