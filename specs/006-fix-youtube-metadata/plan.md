
# Implementation Plan: Fix YouTube Metadata Extraction Reliability

**Branch**: `006-fix-youtube-metadata` | **Date**: 2025-10-25 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/006-fix-youtube-metadata/spec.md`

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
Fix critical reliability issues in YouTube metadata extraction where stale DOM elements and SPA navigation cause wrong video data to be saved. Implement yt-dlp's proven approach using ytInitialPlayerResponse JSON as primary source with fallbacks, add two-point video ID verification (post-cache, mid-extraction), implement priority-queued extraction (visible fields < 100ms, all fields < 500ms), and complete all extraction during preview phase so saves are instant (< 100ms). Success means zero metadata mismatches, 95% of Priority 1 extractions < 100ms, and instant user-initiated saves.

## Technical Context
**Language/Version**: Vanilla JavaScript ES6+ (Chrome Extension MV3 environment)  
**Primary Dependencies**: Chrome Extension APIs (tabs, storage, scripting), IndexedDB (via idb-compat.js wrapper)  
**Storage**: IndexedDB v3 schema (VideoEntry with youtubeId, title, channelTitle, description, etc.)  
**Testing**: Manual browser testing, contract tests for extraction methods, integration tests for SPA navigation  
**Target Platform**: Chrome/Chromium browsers (Manifest V3 extensions)  
**Project Type**: single (Chrome extension with content scripts + service worker + side panel)  
**Performance Goals**: 95% of visible field extractions complete < 100-300ms (p95 latency), zero metadata mismatches  
**Constraints**: No build tools (vanilla JS for instant edit-reload), no external API calls (local-only), must handle YouTube SPA navigation  
**Scale/Scope**: Single-user extension, handles unlimited YouTube videos, ~10-15 metadata fields per video

## Constitution Check
*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**P1 - Knowledge Management Architecture**: ✅ PASS
- Maintains vanilla JavaScript with no build tools (edit-reload cycles preserved)
- Refactors existing YouTubeExtractor.js without adding compilation steps
- Extraction improvements enhance knowledge collection quality without architectural changes

**P2 - Progressive Enhancement**: ✅ PASS  
- Feature works in all tiers: Basic (manual save), AI Enhanced (auto-categorization), Advanced (semantic search)
- Reliable metadata extraction is foundation for all three tiers
- YouTube integration remains seamless and non-intrusive (content script improvements only)

**P3 - Local-First AI Privacy**: ✅ PASS
- No external API calls for metadata extraction (uses YouTube's own embedded JSON)
- Maintains privacy-first architecture (all data processing local)
- Graceful degradation: extraction works without any AI services (metadata extraction is tier-independent)

**P4 - Tiered Enhancement Strategy**: ✅ PASS
- Tier 1 (Basic): Reliable metadata capture enables accurate manual organization
- Tier 2 (AI Enhanced): Accurate metadata improves AI categorization/tagging quality  
- Tier 3 (Advanced): Correct metadata essential for semantic search and conversational queries
- Each tier benefits independently from extraction reliability improvements

**P5 - Knowledge Transformation**: ✅ PASS
- Accurate metadata (title, channel, description) is critical for knowledge organization
- Full description extraction enables better content understanding and search
- Source traceability maintained via videoId verification at three checkpoints
- Transforms unreliable data capture into trustworthy knowledge base foundation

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

**Structure Decision**: Option 1 (Single project - Chrome extension)
- Content scripts: `content-scripts/YouTubeExtractor.js`, `content.js`
- Service worker: `background.js`
- UI: `sidepanel.js` (Save Form Display and save logic)
- Models: `models/VideoEntryRepository.js`
- Tests: `tests/contract/`, `tests/integration/`, `tests/manual/`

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
- Each contract → contract test task [P]
- Each entity → model creation task [P] 
- Each user story → integration test task
- Implementation tasks to make tests pass

**Ordering Strategy**:
- TDD order: Tests before implementation 
- Dependency order: Models before services before UI
- Mark [P] for parallel execution (independent files)

**Estimated Output**: 25-30 numbered, ordered tasks in tasks.md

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
- [x] Phase 0: Research complete (/plan command) - 2025-10-25
- [x] Phase 1: Design complete (/plan command) - 2025-10-25
- [ ] Phase 2: Task planning complete (/plan command - describe approach only)
- [ ] Phase 3: Tasks generated (/tasks command)
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Phase 0 Artifacts**:
- `research.md` - ✅ Complete (6 research sections, 10 key decisions documented)

**Phase 1 Artifacts**:
- `data-model.md` - ✅ Complete (3 entities: VideoMetadata, ExtractionCache, ExtractionPriority)
- `/contracts/extraction-contract.md` - ✅ Complete (priority-queued extraction, 9 contract tests, instant save targets)
- `quickstart.md` - ✅ Complete (7 end-to-end test scenarios, instant save validation)
- `.github/copilot-instructions.md` - ✅ Updated (new tech stack added)

**Architecture Decision** (2025-10-25):
- **SIMPLIFIED**: Two-phase extraction → Single-extraction with priority queue
- **Rationale**: User feedback highlighted that video changes during save create poor UX. Single-extraction during preview eliminates this entire class of edge cases.
- **Benefits**: 
  * Instant saves (< 100ms instead of < 2 seconds)
  * User can navigate away immediately after save click
  * Removes Checkpoint 3 (pre-save validation) - no longer needed
  * Simpler implementation (~30% less code)
  * Better aligns with FR-024 ("extract during preview")
- **Trade-off**: Slightly higher initial preview load (~500ms vs 100ms), but better perceived performance for save workflow

**Gate Status**:
- [x] Initial Constitution Check: PASS (all 5 principles validated)
- [x] Post-Design Constitution Check: PASS (re-verified, no new violations)
- [x] All NEEDS CLARIFICATION resolved (0 remaining)
- [x] Complexity deviations documented (none - no violations)

---
*Based on Constitution v3.0.0 - See `/memory/constitution.md`*
