
# Implementation Plan: Project Architecture Realignment

**Branch**: `002-realign-project-architecture` | **Date**: 2025-10-13 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/002-realign-project-architecture/spec.md`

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

Transform the existing vanilla JavaScript YouTube extension into the YouTube Knowledge Shelf vision by implementing a three-tier progressive enhancement strategy. The project will modernize existing UI components (popup.html/js, background.js, content.js) to support: (1) Enhanced basic functionality with redesigned interfaces, (2) AI-powered insights with local Ollama integration, and (3) Advanced conversational knowledge management. All 8 existing AI services (DynamicSummarizer, ConnectionDiscovery, SimilarityMatcher, etc.) are preserved and will be integrated into the new architecture, maintaining zero build complexity while delivering sophisticated knowledge management capabilities.

## Technical Context

**Language/Version**: JavaScript ES2020+ (Chrome Extension MV3 environment)  
**Primary Dependencies**: None (vanilla JavaScript), Chrome Extension APIs, IndexedDB via idb CDN import, local Ollama for AI processing  
**Storage**: IndexedDB for local-first persistence, Chrome extension storage for settings  
**Testing**: Node.js validation scripts, manual Chrome extension testing, existing test suite (35 validation tests passing)  
**Target Platform**: Chrome Browser (Manifest V3), Linux/Windows/Mac desktop  
**Project Type**: Single Chrome extension project (existing structure)  
**Performance Goals**: <200ms UI response, <2s AI processing, 1000+ video entries supported  
**Constraints**: Zero build tools, offline-capable, local-only AI processing, 400x500px popup window  
**Scale/Scope**: Personal knowledge management (single user), 8 existing AI services (2000+ lines), 4 interface tiers

**Existing Codebase Assessment**:
- ✅ All 8 TypeScript services converted to vanilla JavaScript (DynamicSummarizer, ConnectionDiscovery, SimilarityMatcher, etc.)  
- ✅ Core extension files operational (popup.html/js, background.js, content.js, manifest.json)  
- ✅ Chrome MV3 compliance achieved, extension loads directly without build tools  
- 🔄 UI needs modernization to match YouTube Knowledge Shelf design system  
- 🔄 Three-tier progressive enhancement strategy needs implementation  
- 🔄 Conversational AI interface not yet integrated  
- 🔄 Side panel and management dashboard interfaces need development

## Constitution Check
*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**P1 - Knowledge Management Architecture**: ✅ PASS - Preserves all existing 8 vanilla JS AI services while modernizing UI. Maintains zero build tools and instant edit-reload cycles.

**P2 - Progressive Enhancement**: ✅ PASS - Three-tier strategy explicitly designed: Basic (works without AI), AI Enhanced (Ollama integration), Advanced (conversational queries). YouTube integration remains non-intrusive.

**P3 - Local-First AI Privacy**: ✅ PASS - All AI processing via existing local Ollama integration. Clear degradation paths when AI unavailable. No external AI services.

**P4 - Tiered Enhancement Strategy**: ✅ PASS - Each tier provides complete value independently while building toward advanced capabilities through existing service architecture.

**P5 - Knowledge Transformation**: ✅ PASS - Leverages existing VideoEntryRepository and ConnectionDiscovery services to maintain source traceability and enable cross-video synthesis.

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

**Structure Decision**: Chrome Extension (existing structure) - Root level files with services/, models/, and lib/ subdirectories. No traditional src/ folder - direct extension file layout maintained.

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
- Load `.specify/templates/tasks-template.md` as base
- Generate tasks from Phase 1 design docs (contracts, data model, quickstart)
- **Enhancement Focus**: Modernize existing files rather than create new ones
- **Tier-Based Tasks**: Organize by progressive enhancement tiers (1→2→3)
- **Existing Code Integration**: Leverage 8 converted AI services (2000+ lines)
- **UI Modernization**: Transform existing popup.html/js to match YouTube Knowledge Shelf design

**Ordering Strategy**:
- **Tier 1 First**: Enhanced basic functionality (no AI dependencies)
- **UI Enhancement**: Modernize existing popup, add side panel and dashboard interfaces
- **Data Model**: Extend existing repositories with enhanced schema
- **Tier 2 Integration**: Connect existing AI services to new UI layer
- **Tier 3 Features**: Add conversational interface leveraging existing AI architecture
- **Testing**: Enhance existing test suite (35 validation tests) with new functionality

**Estimated Output**: 20-25 numbered, tier-organized tasks focusing on enhancement rather than rebuild

**Key Task Categories**:
1. **UI Modernization** (5-6 tasks): Transform existing interfaces to YouTube Knowledge Shelf design
2. **Data Enhancement** (3-4 tasks): Extend existing repositories with new schema fields  
3. **AI Integration** (4-5 tasks): Connect existing AI services to enhanced UI
4. **New Interfaces** (4-5 tasks): Side panel and management dashboard development
5. **Testing Enhancement** (3-4 tasks): Extend existing comprehensive test suite

**IMPORTANT**: This phase is executed by the /tasks command, NOT by /plan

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
- [x] Phase 0: Research complete (/plan command)
- [x] Phase 1: Design complete (/plan command)
- [x] Phase 2: Task planning complete (/plan command - describe approach only)
- [ ] Phase 3: Tasks generated (/tasks command)
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Gate Status**:
- [x] Initial Constitution Check: PASS
- [x] Post-Design Constitution Check: PASS
- [x] All NEEDS CLARIFICATION resolved
- [ ] Complexity deviations documented

---
*Based on Constitution v3.0.0 - See `/memory/constitution.md`*
