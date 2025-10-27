
# Implementation Plan: Phase 8 - Conversational Chat RAG

**Branch**: `007-phase-8-conversational` | **Date**: 2025-10-27 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/007-phase-8-conversational/spec.md`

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
Transform the YouTube Knowledge Shelf into an interactive knowledge assistant through a conversational chat interface. Users can ask natural language questions about their video library and receive AI-generated answers synthesized from relevant video content, with full source attribution and streaming responses. The system uses RAG (Retrieval-Augmented Generation) to search video embeddings semantically, re-rank results for relevance, and build context for Ollama-powered chat responses. Follow-up questions automatically leverage video transcripts for deeper answers while initial questions use summaries for speed.

**Primary Requirement**: Conversational chat interface with semantic search, RAG synthesis, source attribution, and conversation history
**Technical Approach**: Vanilla JavaScript RAG pipeline using Phase 7 embedding foundation, Ollama qwen3:4b for chat and re-ranking, streaming SSE responses, IndexedDB for conversation persistence, and automatic transcript extraction for follow-up context

## Technical Context
**Language/Version**: Vanilla JavaScript ES6+ (Chrome Extension Manifest V3 environment)
**Primary Dependencies**: 
- Ollama API (local, http://127.0.0.1:11434)
  - qwen3:4b (chat model ~2.5GB)
  - embeddinggemma:latest (Phase 7 embedding model)
- IndexedDB (via idb-compat.js wrapper)
- Chrome Extension APIs (tabs, storage, scripting, sidePanel)
- YouTube Data API v3 or youtube-transcript library (for transcript extraction)

**Storage**: IndexedDB v3 schema (YouTubeCollections database)
- Existing: videoEntries (with embedding field), categories, tags, collections
- New: conversations, messages, transcriptChunks

**Testing**: Manual contract tests, integration tests, E2E scenarios in chrome://extensions/
**Target Platform**: Chrome Extension (Manifest V3), desktop Chrome browser
**Project Type**: Single project (Chrome extension with vanilla JS)
**Performance Goals**: 
- <100ms query embedding generation
- <200ms semantic search across all chunks
- <1s re-ranking of top-10 candidates
- <3s initial token latency for summary-based queries
- <25s total for follow-up questions with transcript extraction
- <20s 99th percentile end-to-end

**Constraints**: 
- Local-first: All AI processing via local Ollama (no external APIs)
- Vanilla JavaScript: No build tools, instant edit-reload cycles
- Privacy: No data transmission to external services
- Token budget: 8192-16384 tokens (depending on VRAM)
- Streaming: Always enabled for UX responsiveness

**Scale/Scope**: 
- ~50-500 videos per user library
- ~15 summary chunks per video (Phase 7)
- ~variable transcript chunks per video (new)
- ~10 messages max in conversation context
- Single user, local-only data

## Constitution Check
*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**P1 - Knowledge Management Architecture**: ✅ PASS
- Maintains vanilla JavaScript (zero build tools, instant edit-reload)
- Extends sophisticated AI services (RAGService, ChatService, ReRankingService)
- Builds on Phase 7 embedding foundation (2000+ lines preserved)
- No TypeScript, no compilation required

**P2 - Progressive Enhancement**: ✅ PASS
- Tier 1 (Basic): Video library browsing works without chat (existing)
- Tier 2 (AI Enhanced): Chat with summary search (initial questions, fast <16s)
- Tier 3 (Advanced Intelligence): Automatic transcript deepening for follow-ups
- YouTube integration: Non-intrusive sidepanel chat tab, seamless with existing capture workflow

**P3 - Local-First AI Privacy**: ✅ PASS
- All AI processing via local Ollama (qwen3:4b, embeddinggemma)
- No external API calls for chat/embedding/re-ranking
- Graceful degradation: Clear "Ollama offline" messaging with recovery steps
- Conversation data persists locally in IndexedDB only

**P4 - Tiered Enhancement Strategy**: ✅ PASS
- Chat feature provides complete value: Ask questions → Get synthesized answers
- Enhances naturally: Summary search (fast) → Transcript search (deeper) based on question type
- No artificial gates: System automatically escalates to transcripts when beneficial
- Each tier works independently: Chat functions without transcripts (summary fallback)

**P5 - Knowledge Transformation**: ✅ PASS
- Transforms passive YouTube collection into queryable knowledge base
- Source traceability: Every answer shows video sources with chunk references
- Cross-video synthesis: Answers combine insights from multiple videos
- Natural language retrieval: Conversational queries replace manual searching
- Learning outcomes: Follow-up questions encourage deeper understanding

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
# Chrome Extension Structure (Option 1: Single project)
/
├── manifest.json
├── background.js
├── content.js
├── sidepanel.html
├── sidepanel.js
│
├── models/
│   ├── VideoEntryRepository.js (existing)
│   ├── CategoryRepository.js (existing)
│   ├── TagRepository.js (existing)
│   ├── CollectionRepository.js (existing)
│   ├── UserQueryRepository.js (existing, extends for conversations)
│   └── TranscriptChunkRepository.js (NEW)
│
├── services/
│   ├── EmbeddingService.js (existing, Phase 7)
│   ├── EmbeddingStore.js (existing, Phase 7)
│   ├── OllamaAPIClient.js (existing)
│   ├── Summarizer.js (existing)
│   ├── RAGService.js (NEW)
│   ├── ChatService.js (NEW)
│   ├── ReRankingService.js (NEW)
│   └── TranscriptExtractor.js (NEW)
│
├── lib/
│   ├── idb-compat.js (existing)
│   ├── PreviewModal.js (existing, Phase 4)
│   ├── ChatUI.js (NEW)
│   └── ConversationManager.js (NEW)
│
├── styles/
│   ├── design-system.css (existing)
│   └── chat.css (NEW)
│
└── tests/
    ├── contract/ (NEW contract tests)
    ├── integration/ (existing, add chat scenarios)
    └── unit/ (existing, add service tests)
```

**Structure Decision**: Option 1 (Single project) - Chrome extension with vanilla JavaScript modules

## Phase 0: Outline & Research
✅ **COMPLETE** - See [research.md](./research.md)

### Research Completed:
1. ✅ YouTube Transcript Extraction → youtube-transcript library (no API key, public videos)
2. ✅ Ollama Streaming SSE → `/api/chat` with `stream: true` parameter
3. ✅ RAG Context Building → Token-aware truncation (8192 budget)
4. ✅ Re-Ranking Model → qwen3:4b (single model, <1s target)
5. ✅ Conversation Summarization → Reuse Summarizer.js (sliding window)
6. ✅ IndexedDB Schema → Add 3 stores: conversations, messages, transcriptChunks (v4 migration)
7. ✅ Metadata Boosting → Multiplicative soft boost (20% category, 10% tags, 15% collection)
8. ✅ Progress Indicators → State-driven phases (embedding → search → streaming)

**Key Technical Decisions**:
- Single-model strategy: qwen3:4b for both chat and re-ranking
- Local transcript extraction: youtube-transcript library via background script
- Token budget: 500 prompt + 1000 history + 6000 chunks + 700 response = 8200 total
- Schema migration: YouTubeCollections v3 → v4 (add chat stores) NO BACKWARD COMPATIBILITY NEEDED to maintain existing data
- Streaming always enabled for responsiveness

**Output**: research.md with all unknowns resolved

## Phase 1: Design & Contracts
✅ **COMPLETE** - All artifacts generated

### Artifacts Created:

1. **[data-model.md](./data-model.md)**:
   - 6 entity definitions (Conversation, Message, TranscriptChunk, QueryContext, ConversationSummary, Source)
   - IndexedDB v3 → v4 migration script
   - Validation functions for all entities
   - Storage estimates and index strategy

2. **[contracts/service-contracts.md](./contracts/service-contracts.md)**:
   - 6 service contracts with full API specifications
   - 25+ method signatures with input/output schemas
   - Error type definitions
   - Performance guarantees from NFRs
   - Contract test checklist

3. **[quickstart.md](./quickstart.md)**:
   - 10 integration test scenarios
   - 3 performance validation tests
   - 2 quality validation tests
   - Debugging guide
   - Acceptance checklist

4. **Agent context file updated**:
   - `.github/copilot-instructions.md` updated with Phase 8 tech stack
   - Vanilla JavaScript ES6+ (Chrome Extension)
   - IndexedDB v3 → v4 schema
   - Single project structure

### Key Design Decisions:

- **Single-model strategy**: qwen3:4b for both chat and re-ranking (simplicity)
- **Token budget**: 8192 total (500 prompt + 1000 history + 6000 chunks + 700 response)
- **Conversation summarization**: Reuse existing Summarizer.js with sliding window
- **Transcript extraction**: Reuse existing YouTubeExtractor.extractTranscript() (DOM-based, already implemented in content-scripts/YouTubeExtractor.js lines 497-717)
- **Progress indicators**: 3 phases (embedding → search → streaming)
- **Metadata boosting**: Multiplicative soft boost (20% category, 10% tags, 15% collection)

### Re-evaluation of Constitution Check:

✅ **PASS** - No new violations introduced by detailed design

- P1: Vanilla JS maintained, no build tools added
- P2: Tiered enhancement preserved (summary → transcript)
- P3: All processing stays local (Ollama)
- P4: Each tier provides complete value
- P5: Knowledge transformation core to design

**Output**: data-model.md, /contracts/*, quickstart.md, failing tests (to be written), .github/copilot-instructions.md updated

## Phase 2: Task Planning Approach
*This section describes what the /tasks command will do - DO NOT execute during /plan*

**Task Generation Strategy**:

The /tasks command will generate a comprehensive task breakdown following these principles:

### 1. Load Task Template
- Load `.specify/templates/tasks-template.md` as base structure
- Parse Phase 1 design docs (contracts, data model, quickstart)
- Extract all testable requirements from spec.md

### 2. Generate TDD Task Sequence

**Order: Tests → Models → Services → UI → Integration**

#### A. Contract Tests (Parallel)
- Generate failing tests for each service contract
- One test file per service (6 services)
- Each test validates: signatures, validation rules, error types, schemas
- All marked [P] for parallel execution

**Tasks (6)**:
- T001: Contract test - ChatService [P]
- T002: Contract test - RAGService [P]
- T003: Contract test - ReRankingService [P]
- T004: Contract test - TranscriptExtractor [P]
- T005: Contract test - ConversationManager [P]
- T006: Contract test - ChatUI [P]

#### B. Data Layer (Sequential)
- Database migration first (blocking all else)
- Repositories next (depend on migration)
- Validators (depend on repositories)

**Tasks (5)**:
- T007: IndexedDB v3 → v4 migration script
- T008: TranscriptChunkRepository (CRUD + indexes)
- T009: Extend UserQueryRepository for conversations/messages
- T010: Validators (validateConversation, validateMessage, validateTranscriptChunk)
- T011: Integration test - Data persistence

#### C. Core Services (Dependency Order)
- Bottom-up: EmbeddingService (exists) → TranscriptExtractor → RAGService → ReRankingService → ChatService
- Each task: Implement + make contract test pass

**Tasks (5)**:
- T012: TranscriptExtractor implementation
- T013: RAGService implementation (context building, prompts, metadata boosting)
- T014: ReRankingService implementation
- T015: ConversationManager implementation
- T016: ChatService implementation (orchestrates all above)

#### D. UI Components (Parallel after services)
- Chat tab layout, message rendering, source cards, progress indicators
- All marked [P] (independent components)

**Tasks (6)**:
- T017: Chat tab HTML structure (sidepanel.html) [P]
- T018: ChatUI class - message rendering [P]
- T019: ChatUI - source attribution cards [P]
- T020: ChatUI - progress indicators [P]
- T021: Chat CSS styling (responsive, mobile-friendly) [P]
- T022: Message action handlers (copy, regenerate) [P]

#### E. Integration & Wiring
- Wire services to UI
- Event handlers
- Error handling flows

**Tasks (4)**:
- T023: Wire ChatService to sidepanel Chat tab
- T024: Implement error handling UI (Ollama offline, no videos, no matches, streaming errors)
- T025: Implement "New Chat" conversation management
- T026: Keyboard shortcuts (Enter to send, Shift+Enter for newline)

#### F. E2E Validation
- Run all quickstart scenarios
- Performance validation
- Quality validation

**Tasks (3)**:
- T027: E2E test - Run Scenario 1-5 (core functionality)
- T028: E2E test - Run Scenario 6-10 (edge cases)
- T029: Performance validation (latency, re-ranking, transcript extraction)

---

### 3. Task Metadata

Each task will include:
- **ID**: T001-T029 (sequential numbering)
- **Title**: Brief description
- **Type**: Contract Test | Implementation | Integration | E2E
- **Dependencies**: List of blocking task IDs
- **Parallel**: [P] if can run concurrently
- **Effort**: S (Small, <1 hour) | M (Medium, 1-3 hours) | L (Large, >3 hours)
- **Acceptance Criteria**: Specific pass/fail conditions

### 4. Ordering Rules

1. **TDD**: All contract tests before implementation
2. **Dependency**: Data layer before services before UI
3. **Parallelization**: Mark independent tasks [P]
4. **Integration last**: E2E tests only after all components implemented

### 5. Estimated Task Count

**Total: ~29 tasks**
- Contract tests: 6 tasks [P]
- Data layer: 5 tasks (sequential)
- Services: 5 tasks (sequential)
- UI: 6 tasks [P]
- Integration: 4 tasks (sequential)
- E2E: 3 tasks (sequential)

### 6. Critical Path

Longest dependency chain:
```
T007 (migration) 
  → T008 (TranscriptChunkRepository) 
  → T012 (TranscriptExtractor) 
  → T013 (RAGService) 
  → T014 (ReRankingService) 
  → T016 (ChatService) 
  → T023 (Wire to UI) 
  → T027 (E2E core)
```

**Estimated Critical Path Time**: ~12-15 hours (assuming sequential execution)

**With Parallelization**: ~8-10 hours (contract tests + UI tasks parallel)

---

**IMPORTANT**: This phase is executed by the /tasks command, NOT by /plan

The /tasks command will:
1. Load tasks-template.md
2. Generate T001-T029 following the structure above
3. Output to `specs/007-phase-8-conversational/tasks.md`
4. Include detailed acceptance criteria for each task
5. Mark dependencies and parallel flags

## Phase 3+: Future Implementation
*These phases are beyond the scope of the /plan command*

**Phase 3**: Task execution (/tasks command creates tasks.md)  
**Phase 4**: Implementation (execute tasks.md following constitutional principles)  
**Phase 5**: Validation (run tests, execute quickstart.md, performance validation)

## Complexity Tracking
*Fill ONLY if Constitution Check has violations that must be justified*

**Status**: ✅ No violations - All constitutional principles satisfied

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | N/A | N/A |

**Justification**: 

Phase 8 aligns perfectly with constitutional principles:
- Uses vanilla JavaScript (no build complexity)
- Extends existing architecture (RAGService, ChatService, ReRankingService follow established patterns)
- Maintains local-first privacy (Ollama-only processing)
- Implements progressive enhancement (summary → transcript tiers)
- Transforms passive consumption into active knowledge retrieval

No new external dependencies beyond youtube-transcript library (lightweight, client-side).

---
## Progress Tracking
*This checklist is updated during execution flow*

**Phase Status**:
- [x] Phase 0: Research complete (/plan command) - ✅ research.md generated
- [x] Phase 1: Design complete (/plan command) - ✅ data-model.md, contracts/, quickstart.md generated
- [x] Phase 2: Task planning complete (/plan command - describe approach only) - ✅ Strategy documented above
- [ ] Phase 3: Tasks generated (/tasks command) - ⏳ Ready for /tasks command
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Gate Status**:
- [x] Initial Constitution Check: PASS (all 5 principles satisfied)
- [x] Post-Design Constitution Check: PASS (no new violations)
- [x] All NEEDS CLARIFICATION resolved (Technical Context fully specified)
- [x] Complexity deviations documented (none required - aligns with constitution)

**Artifacts Generated**:
- [x] research.md (8 technical decisions documented)
- [x] data-model.md (6 entities, migration script, validators)
- [x] contracts/service-contracts.md (6 services, 25+ methods, error types)
- [x] quickstart.md (10 scenarios, 3 performance tests, 2 quality tests)
- [x] .github/copilot-instructions.md (updated with Phase 8 context)
- [ ] tasks.md (awaiting /tasks command)

---

## Next Command

```bash
/tasks
```

This will:
1. Load `.specify/templates/tasks-template.md`
2. Generate T001-T029 tasks following Phase 2 strategy above
3. Create `specs/007-phase-8-conversational/tasks.md`
4. Ready for implementation (Phase 4)

---
*Based on Constitution v3.0.0 - See `/memory/constitution.md`*
