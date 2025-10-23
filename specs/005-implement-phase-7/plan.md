
# Implementation Plan: Connection Discovery Infrastructure

**Branch**: `005-implement-phase-7` | **Date**: 2025-01-16 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/005-implement-phase-7/spec.md`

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
**🚨 CRITICAL DEPENDENCY**: T053 Unified Summarization System must be completed first.

Build a semantic connection discovery infrastructure that enables Phase 8's conversational RAG chat interface. The system provides three discovery strategies (Fast Keyword, Semantic, Cross-Domain) with AI-orchestrated selection based on query complexity. All processing stays local via Ollama embeddings, with IndexedDB persistence for connections and session-only embedding cache. Performance targets: <500ms p95 latency, <100MB memory, <50MB storage for typical 500-1000 video collections.

**Implementation blocked until**: T053 (Unified Summarization) delivers high-quality transcript-based summaries. Semantic Strategy relies 70% on summary quality - poor summaries = poor connection discovery.

## Technical Context
**Language/Version**: Vanilla JavaScript ES6+ (no build tools, instant edit-reload cycles)  
**Primary Dependencies**: Ollama API (nomic-embed-text model for 768-dim embeddings), idb-compat.js (IndexedDB wrapper)  
**Storage**: IndexedDB v3 schema (knowledgeConnections store for persisted connections, session-only embedding cache)  
**Testing**: Unit tests (algorithm validation via test HTML files), Integration tests (API contract tests), Manual testing (browser extension)  
**Target Platform**: Chrome Extension (Service Worker for background tasks, Sidepanel UI, Content Scripts for YouTube extraction)
**Project Type**: single (Chrome Extension with modular services/models/algorithms structure)  
**Performance Goals**: <500ms p95 latency for connection discovery, <100ms for Fast Keyword Strategy, <2s for Cross-Domain Strategy  
**Constraints**: <100MB memory footprint, <50MB IndexedDB storage, offline-capable (graceful degradation without Ollama), no external API calls  
**Scale/Scope**: 500-1000 videos typical collection, 20 functional requirements, 3 discovery strategies with adaptive weighting

## Constitution Check
*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**P1 - Knowledge Management Architecture**: ✅ PASS
- Maintains vanilla JavaScript with no build tools (algorithms/SimilarityMatcher.js, services/ConnectionDiscovery.js)
- Edit-reload cycles preserved (browser extension instant refresh)
- Modular services architecture (AICoordinator orchestrates strategies)

**P2 - Progressive Enhancement**: ✅ PASS
- **Basic Tier**: Fast Keyword Strategy works without AI (tags/categories/title matching)
- **AI Enhanced Tier**: Semantic Strategy adds embedding-based similarity
- **Advanced Intelligence Tier**: Cross-Domain Strategy with adaptive multi-signal fusion
- Graceful degradation: Falls back to Fast Keyword if Ollama unavailable

**P3 - Local-First AI Privacy**: ✅ PASS
- All embeddings generated locally via Ollama API (http://127.0.0.1:11434)
- No external API calls (no cloud services, no data exfiltration)
- Session-only embedding cache (clears on extension restart)
- User controls AI enhancement (can disable Semantic/Cross-Domain strategies)

**P4 - Tiered Enhancement Strategy**: ✅ PASS
- Fast Keyword provides immediate value (<100ms, no setup)
- Semantic adds deeper connections (requires one-time Ollama setup)
- Cross-Domain enables exploration (temporal/channel patterns)
- Infrastructure tier: Enables Phase 8 chat (queryable knowledge base)

**P5 - Knowledge Transformation**: ✅ PASS
- Transforms video collection into queryable semantic graph
- Connection types: Thematic, Sequential, Complementary, Same-Creator
- Evidence-based connections (explicit reasoning + source quotes)
- Programmatic API for Phase 8 integration (getConnections, discoverConnections, expandViaConnections)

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

**Structure Decision**: Option 1 (Single project - Chrome Extension with existing modular structure)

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
- Generate tasks from Phase 1 design docs (contracts, data-model.md, quickstart.md)
- Algorithm enhancement tasks (SimilarityMatcher.js - add Fast Keyword Strategy)
- Service enhancement tasks (ConnectionDiscovery.js - add Semantic and Cross-Domain strategies)
- Orchestration tasks (AICoordinator.js - add strategy selection logic)
- Contract test tasks (one per API method: discoverConnections, getConnections, expandViaConnections, etc.)
- Integration test tasks (quickstart.md scenarios → test HTML files)
- Performance validation tasks (8 quickstart scenarios)

**Task Categories**:
1. **Algorithm Layer** (Tasks 052-054): Enhance SimilarityMatcher with TF-IDF, BM25, adaptive weighting
2. **Service Layer** (Tasks 055-058): Implement three discovery strategies in ConnectionDiscovery.js
3. **Orchestration Layer** (Tasks 059-060): Add strategy selection to AICoordinator.js
4. **Storage Layer** (Task 061): Implement embedding cache in Service Worker
5. **Contract Tests** (Tasks 062-067): One test per API method (6 methods)
6. **Integration Tests** (Tasks 068-075): 8 quickstart scenarios
7. **Performance Validation** (Task 076): Measure targets at 1000-video scale

**Ordering Strategy**:
- Bottom-up: Algorithms → Services → Orchestration → Tests
- TDD hybrid: Write contract tests before services, integration tests after
- Mark [P] for parallel execution:
  - Tasks 052-054 [P] (independent algorithm functions)
  - Tasks 062-067 [P] (independent contract tests)
  - Tasks 068-075 [P] (independent integration tests)
- Sequential dependencies:
  - Task 055 requires 052-054 (strategies depend on algorithms)
  - Task 059 requires 055-058 (orchestration depends on strategies)
  - Tasks 062-067 require 055-061 (tests require implementation)

**Estimated Output**: 25 numbered, ordered tasks in tasks.md

**Key Files to Create/Modify**:
- Modify: `algorithms/SimilarityMatcher.js` (add quickFilter method)
- Modify: `services/ConnectionDiscovery.js` (add 3 strategy methods + 6 API methods)
- Modify: `services/AICoordinator.js` (add selectDiscoveryStrategy method)
- Create: `tests/test-similarity-algorithms.html` (unit tests)
- Create: `tests/contract/test-connection-discovery-api.js` (contract tests)
- Create: `tests/test-connection-discovery-scenarios.html` (integration tests)

**IMPORTANT**: This phase is executed by the /tasks command, NOT by /plan

## Phase 3+: Future Implementation
*These phases are beyond the scope of the /plan command*

**Phase 2.5**: T053 Unified Summarization System (CRITICAL DEPENDENCY - see `T053-spec.md`)
- **Why**: Phase 7's Semantic Strategy relies 70% on summary quality
- **Effort**: 12-14 hours
- **Impact**: Transcript-based summaries → accurate embeddings → strong connections
- **Status**: Design approved, ready for implementation
- **Timeline**: Complete before Phase 3

**Phase 3**: Task execution (/tasks command creates tasks.md) - AFTER T053 complete  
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
- [x] Phase 0: Research complete (/plan command) ✅ research.md generated
- [x] Phase 1: Design complete (/plan command) ✅ data-model.md, contracts/, quickstart.md generated
- [x] Phase 2: Task planning complete (/plan command - describe approach only) ✅ Approach documented
- [ ] **Phase 2.5: T053 Dependency** 🚨 **BLOCKED - Waiting for T053 Unified Summarization System**
- [ ] Phase 3: Tasks generated (/tasks command) ⏳ Ready after T053 complete
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Gate Status**:
- [x] Initial Constitution Check: PASS ✅ All principles validated
- [x] Post-Design Constitution Check: PASS ✅ No violations introduced
- [x] All NEEDS CLARIFICATION resolved ✅ Technical Context complete
- [x] Complexity deviations documented ✅ None (no violations)
- [ ] **T053 Dependency Gate**: ⏳ Unified Summarization must deliver high-quality summaries

**Blocker Status**:
- 🚨 **BLOCKER-001**: Summarization system redesign (see `BLOCKER-summarization-redesign.md`)
  - **Status**: Design approved, ready for implementation
  - **Effort**: 12-14 hours
  - **Impact**: Semantic Strategy (70% weight on summaries) requires transcript-based summaries
  - **Resolution**: Implement T053 sequentially before Phase 7
  - **ETA**: ~1 week

---
*Based on Constitution v3.0.0 - See `/memory/constitution.md`*
