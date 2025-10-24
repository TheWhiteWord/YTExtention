
# Implementation Plan: Semantic Search Foundation for Conversational Chat

**Branch**: `005-semantic-search-foundation` | **Date**: 2025-10-24 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/005-semantic-search-foundation/spec.md`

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
Build a semantic search foundation that enables Phase 8 conversational chat by generating 768-dimensional embeddings at video save time and performing query-time similarity searches. The system uses local Ollama embeddinggemma:latest  model to transform video summaries into searchable vectors, enabling natural language queries like "explain Python decorators" to find relevant videos by meaning rather than keywords. Technical approach follows modern RAG architecture (LangChain/LlamaIndex patterns) where embeddings are generated once and reused, while connections are discovered dynamically per query for fresh relevance.

## Technical Context
**Language/Version**: Vanilla JavaScript ES6+ (no TypeScript, no build tools)  
**Primary Dependencies**: Ollama (local AI, embeddinggemma:latest  model), idb-compat.js (IndexedDB wrapper), Chrome Extension Manifest V3  
**Storage**: IndexedDB v3 (videoEntries store extended with embedding field: Float32Array[768])  
**Testing**: Node.js test runner (import assert from 'node:assert/strict') for integration tests  
**Target Platform**: Chrome Extension environment (Service Worker for background, content scripts, sidepanel UI)  
**Project Type**: Single project (Chrome extension)  
**Performance Goals**: <200ms embedding generation, <50ms search for 1000 videos (dot product), <100ms (cosine similarity)  
**Constraints**: Local-only AI (no external APIs), <100MB memory footprint, <50MB storage for 1000 videos, offline-capable  
**Scale/Scope**: 500-2000 videos, 7 implementation tasks (~8 hours), prepares Phase 8 conversational chat interface

## Constitution Check
*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**P1 - Knowledge Management Architecture**: ✅ PASS - Uses vanilla JavaScript with zero build tools, preserves edit-reload cycles. EmbeddingService and EmbeddingStore are simple modules (~200 lines each) that maintain architectural sophistication while enabling instant testing.

**P2 - Progressive Enhancement**: ✅ PASS - Feature works in all three tiers: (1) Basic: Videos save without embeddings, search by tags/titles still works, (2) AI Enhanced: Automatic embedding generation when Ollama available, (3) Advanced Intelligence: Enables Phase 8 conversational queries. Each tier complete and gracefully degrades.

**P3 - Local-First AI Privacy**: ✅ PASS - All embedding generation via local Ollama (http://127.0.0.1:11434), no external API calls. System skips embedding generation if Ollama unavailable, continues video save successfully. Privacy preserved.

**P4 - Tiered Enhancement Strategy**: ✅ PASS - Tier 1 (Basic collection) unaffected, Tier 2 (AI insights) gains automatic semantic indexing, Tier 3 (Advanced intelligence) enabled for Phase 8 chat. Each tier provides complete value, enhancements build naturally.

**P5 - Knowledge Transformation**: ✅ PASS - Transforms video collection into queryable semantic space via embeddings. Enables natural language queries like "explain Python decorators" to find relevant videos by meaning. Source traceability maintained (video metadata + similarity scores returned).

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

**Structure Decision**: Option 1 (Single project) - Chrome extension with existing structure:
```
src/
├── services/
│   ├── EmbeddingService.js       # NEW - Generate embeddings via Ollama
│   ├── EmbeddingStore.js         # NEW - Query-time similarity search
│   ├── AICoordinator.js          # MODIFY - Add embedding generation
│   └── [existing services...]
├── models/
│   └── [existing VideoEntry...]  # MODIFY - Add embedding field
├── repositories/
│   └── VideoEntryRepository.js   # MODIFY - Handle embedding storage
├── algorithms/
│   └── SimilarityMatcher.js      # REFERENCE - Existing similarity code
└── lib/
    └── idb-compat.js             # USE - IndexedDB wrapper

tests/
├── integration/
│   └── embedding-search.test.js  # NEW - End-to-end tests
└── [existing tests...]

scripts/
└── backfill-embeddings.js        # NEW - Migration script
```

## Phase 0: Outline & Research

**Status**: ✅ COMPLETE

**Research Questions Addressed**:
1. ✅ Does embeddinggemma:latest  return normalized vectors? → YES (enables dot product optimization)
2. ✅ Optimal similarity computation for 1000 videos? → Dot product (35-50ms) or cosine (50-100ms)
3. ✅ AICoordinator integration approach? → Optional step after summary, non-blocking
4. ✅ Caching strategy? → Service Worker Map cache, session-only, O(1) lookup
5. ✅ Ollama unavailability handling? → Graceful degradation, continue save, backfill later
6. ✅ Test strategy without HTML harnesses? → Node.js integration tests with native runner
7. ✅ Backfill script structure? → Sequential processing, progress logging, error resilience

**Artifacts Generated**:
- ✅ `research.md` - All NEEDS CLARIFICATION resolved, technology choices validated
- ✅ Performance estimates: <200ms generation, <50ms search (dot product)
- ✅ Risk assessment: Overall LOW risk, clear mitigations
- ✅ Algorithm choices documented: Dot product vs cosine similarity

**Key Findings**:
- embeddinggemma:latest  returns normalized vectors → 20-30% performance boost with dot product
- Query-time retrieval matches modern RAG systems (LangChain/LlamaIndex)
- No new dependencies needed (Ollama, IndexedDB, vanilla JS)
- Storage efficient: 3.6 KB per video embedding, 7.1 MB for 1000 videos

**Output**: research.md with all NEEDS CLARIFICATION resolved

## Phase 1: Design & Contracts

**Status**: ✅ COMPLETE

**Artifacts Generated**:

1. ✅ **data-model.md** - Entity definitions and schema:
   - VideoEntry extended with `embedding: Float32Array | null` field
   - EmbeddingCache (in-memory Map for performance)
   - SimilarityResult (transient query output)
   - IndexedDB migration strategy (v3 → v3.1, backward compatible)
   - Validation rules for embeddings and queries
   - Storage calculations: 7.1 MB for 1000 videos
   - Performance characteristics documented

2. ✅ **contracts/** - API specifications (JSON format):
   - `EmbeddingService.contract.json` - Generate embeddings via Ollama
   - `EmbeddingStore.contract.json` - Query-time similarity search
   - `AICoordinator.contract.json` - Integration changes (partial update)
   - Each contract includes: methods, parameters, returns, errors, examples, tests

3. ✅ **quickstart.md** - Validation scenarios:
   - 8 validation steps covering end-to-end flow
   - Step 1: Verify Ollama availability
   - Step 2: Save video with embedding generation
   - Step 3: Test normalization check
   - Step 4: Test semantic search
   - Step 5: Test backfill script
   - Step 6: Test graceful degradation (Ollama offline)
   - Step 7: Test performance (1000 videos)
   - Step 8: Run integration tests
   - Troubleshooting guide included

4. ✅ **Contract test scenarios** (derived from contracts):
   - EmbeddingService: 5 unit tests, 3 integration tests
   - EmbeddingStore: 7 unit tests, 5 integration tests
   - AICoordinator: 4 new tests (existing tests unchanged)

**Design Decisions**:
- ✅ Dot product optimization when vectors normalized (20-30% faster)
- ✅ Session-only cache (cleared on Service Worker restart)
- ✅ Non-blocking embedding generation (video save continues on failure)
- ✅ Sequential backfill processing (avoid overwhelming Ollama)
- ✅ Query-time retrieval (fresh relevance, simpler architecture)

**Constitutional Re-Check**: All principles still satisfied (see Constitution Check section above)

## Phase 2: Task Planning Approach
*This section describes what the /tasks command will do - DO NOT execute during /plan*

**Task Generation Strategy**:

The `/tasks` command will load `tasks-template.md` and generate ordered, parallelizable tasks from Phase 1 design artifacts:

**From Contracts** (EmbeddingService, EmbeddingStore, AICoordinator):
1. **T001**: [P] Create `services/EmbeddingService.js` with contract tests (TDD)
   - Implement `generateEmbedding(text)` method
   - Implement `checkNormalization(embedding)` helper
   - Write contract tests from `EmbeddingService.contract.json`
   - Estimated: 1.5h

2. **T002**: [P] Create `services/EmbeddingStore.js` with contract tests (TDD)
   - Implement `findSimilar(queryEmbedding, topK, minSimilarity)` method
   - Implement `computeSimilarity(a, b, useNormalized)` helper
   - Write contract tests from `EmbeddingStore.contract.json`
   - Estimated: 1.5h

3. **T003**: Modify `services/AICoordinator.js` to integrate embedding generation
   - Add embedding generation step after summary
   - Add 'generating-embedding' progress callback
   - Add error handling (non-blocking)
   - Write tests from `AICoordinator.contract.json`
   - Estimated: 0.5h
   - Dependency: T001 (needs EmbeddingService)

**From Data Model** (VideoEntry extension, cache):
4. **T004**: [P] Extend `models/VideoEntry.js` with embedding field
   - Add `embedding: Float32Array | null` field to schema
   - Add validation for embedding dimensions (768)
   - Update `VideoEntryRepository.save()` to persist embeddings
   - Estimated: 0.5h

5. **T005**: Add embedding cache to `background.js` Service Worker
   - Create `embeddingCache` Map global variable
   - Implement cache-first strategy in `EmbeddingStore.findSimilar()`
   - Add cache population on database reads
   - Estimated: 1h
   - Dependency: T002 (needs EmbeddingStore)

**From User Stories** (backfill, integration):
6. **T006**: [P] Create `scripts/backfill-embeddings.js` script
   - Find all videos with summaries but no embeddings
   - Generate embeddings sequentially
   - Log progress and errors
   - Add npm script: `"backfill-embeddings": "node scripts/backfill-embeddings.js"`
   - Estimated: 1.5h
   - Dependency: T001, T004 (needs EmbeddingService and VideoEntry)

7. **T007**: Create `tests/integration/embedding-search.test.js`
   - Test: Save video → embedding generated (768 dimensions)
   - Test: Query search → finds semantically similar videos
   - Test: Performance <100ms for 100 videos
   - Test: Handles edge cases (no embeddings, empty query, Ollama offline)
   - Test: Normalization verification
   - Test: Cache behavior
   - Estimated: 1.5h
   - Dependency: T001, T002, T003, T004 (needs all components)

**From Documentation Requirements**:
8. **T008**: Update documentation
   - Update `README.md` with Phase 7 section
   - Update `.github/copilot-instructions.md` (already done by script)
   - Add code comments explaining query-time retrieval rationale
   - Document performance characteristics
   - Estimated: 0.5h

**Ordering Strategy**:
- **Parallel tasks** [P]: T001, T002, T004, T006 (independent components)
- **Sequential dependencies**: 
  - T003 after T001 (AICoordinator needs EmbeddingService)
  - T005 after T002 (cache integration needs EmbeddingStore)
  - T007 after T001-T004 (integration tests need all components)
  - T008 last (documentation after implementation)

**Total Tasks**: 8 tasks  
**Total Effort**: ~8 hours  
**Parallelizable**: 4 tasks (T001, T002, T004, T006)  
**Critical Path**: T001 → T003 → T007 → T008 (~4 hours)

**Testing Strategy**:
- TDD approach: Contract tests written first (T001, T002, T003)
- Integration tests validate end-to-end flow (T007)
- Quickstart.md provides manual validation scenarios
- All tests use Node.js native test runner (no additional dependencies)

**IMPORTANT**: This phase is executed by the /tasks command, NOT by /plan

## Phase 3+: Future Implementation
*These phases are beyond the scope of the /plan command*

**Phase 3**: Task execution (/tasks command creates tasks.md)  
**Phase 4**: Implementation (execute tasks.md following constitutional principles)  
**Phase 5**: Validation (run tests, execute quickstart.md, performance validation)

## Complexity Tracking
*Fill ONLY if Constitution Check has violations that must be justified*

**No constitutional violations detected**. This feature:
- ✅ Maintains vanilla JavaScript (no build tools)
- ✅ Uses existing infrastructure (Ollama, IndexedDB, idb-compat.js)
- ✅ Adds only 2 new simple services (~350 lines total)
- ✅ Preserves edit-reload workflow
- ✅ Works in all three enhancement tiers
- ✅ Keeps local-first AI privacy
- ✅ Enables future conversational chat (Phase 8)

**Zero new complexity introduced** - all changes align with constitutional principles.


## Progress Tracking
*This checklist is updated during execution flow*

**Phase Status**:
- [x] Phase 0: Research complete (/plan command)
- [x] Phase 1: Design complete (/plan command)
- [x] Phase 2: Task planning approach described (/plan command)
- [x] Phase 3: Tasks generated (/tasks command)
- [ ] Phase 4: Implementation complete
- [ ] Phase 5: Validation passed

**Gate Status**:
- [x] Initial Constitution Check: PASS (all principles satisfied)
- [x] Post-Design Constitution Check: PASS (no new violations)
- [x] All NEEDS CLARIFICATION resolved (research.md complete)
- [x] Complexity deviations documented (none - zero new complexity)

**Artifacts Generated**:
- [x] research.md (Phase 0)
- [x] data-model.md (Phase 1)
- [x] contracts/EmbeddingService.contract.json (Phase 1)
- [x] contracts/EmbeddingStore.contract.json (Phase 1)
- [x] contracts/AICoordinator.contract.json (Phase 1)
- [x] quickstart.md (Phase 1)
- [x] .github/copilot-instructions.md updated (Phase 1)
- [x] tasks.md (Phase 3 - /tasks command)

**Ready for implementation**: ✅ YES (11 tasks defined, TDD approach)

---
*Based on Constitution v3.0.0 - See `/memory/constitution.md`*
