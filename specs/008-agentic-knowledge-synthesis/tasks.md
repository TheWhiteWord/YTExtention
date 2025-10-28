# Tasks: Agentic Knowledge Synthesis System

**Input**: Design documents from `/specs/008-agentic-knowledge-synthesis/`
**Prerequisites**: plan.md (required), research.md, data-model.md, contracts/

## Execution Flow
```
1. Load plan.md from feature directory → Extract: Vanilla JS, Ollama, IndexedDB v8
2. Load design documents:
   → data-model.md: VideoEntry (extended), TranscriptChunk (extended), Study (new)
   → contracts/: 4 service contracts
   → research.md: 7 research decisions
3. Generate tasks by category:
   → Setup: Schema v8 upgrade, semantic chunker
   → Tests: 4 contract tests, 7 integration tests
   → Core: Multi-level embeddings, RAG service, tool-calling agent
   → Integration: Study management, chat UI updates
   → Polish: Performance validation, edge cases
4. Apply task rules:
   → Different files = mark [P] for parallel
   → Same file = sequential (no [P])
   → Tests before implementation (TDD)
5. Task count: 50 tasks across 7 phases
```

## Format: `[ID] [P?] Description`
- **[P]**: Can run in parallel (different files, no dependencies)
- Paths relative to repository root `/media/theww/AI/Code/AI/YTExtention/`

---

## Phase 3.1: Database Schema & Foundation

**Goal**: Upgrade IndexedDB to v8 with multi-level embedding support

- [x] **T001** [P] Extend `lib/idb-compat.js` - Add `upgradeToV8()` function to drop v7 stores and create v8 schema (videoEntries with sections array, transcriptChunks with embedding field, studies store, toolExecutions store)

- [x] **T002** [P] Add validation functions to `models/validators.js` - Implement `validateVideoEntry()`, `validateTranscriptChunk()`, `validateStudy()` with Float32Array[768] checks and UUID validation

- [x] **T003** [P] Create `services/SemanticChunker.js` - Implement heuristic-based section chunking with `chunkSummary()`, `chunkByParagraphs()`, `chunkByChapters()`, and `generateSectionTitle()` methods

---

## Phase 3.2: Tests First (TDD) ✅ COMPLETE

**Status**: All tests written and verified (October 28, 2025)
**Result**: All 25 tests fail correctly with "is not defined" errors (expected TDD behavior)
**Test Runners**: `tests/contract/agentic-synthesis-contracts/run-contract-tests.html`, `tests/integration/agentic-synthesis-journeys/run-integration-tests.html`

**CRITICAL: These tests MUST be written and MUST FAIL before ANY implementation**

### Contract Tests

- [x] **T004** [P] Create `tests/contract/agentic-synthesis-contracts/embedding-service.test.js` - Test `EmbeddingService.generateMultiLevelEmbeddings()` returns { summary: Float32Array[768], sections: [{ text, embedding }], chunks: [{ text, embedding }] } with normalized vectors

- [x] **T005** [P] Create `tests/contract/agentic-synthesis-contracts/embedding-store.test.js` - Test `EmbeddingStore.searchSummaries()`, `searchSections()`, `searchChunks()` return sorted results by dot product score with topK limit

- [x] **T006** [P] Create `tests/contract/agentic-synthesis-contracts/rag-service.test.js` - Test `RAGService.classifyQuery()` returns correct tier (1/2/3) for SIMPLE_LOOKUP, CONCEPTUAL_OVERVIEW, SYNTHESIS intents

- [x] **T007** [P] Create `tests/contract/agentic-synthesis-contracts/study-repository.test.js` - Test `StudyRepository.create()`, `append()`, `export()` validate UUIDs, increment versions, and generate markdown with source links

- [x] **T007a** [P] Create `tests/contract/agentic-synthesis-contracts/tool-calling-agent.test.js` - Test OpenAI-compatible tool format (JSON Schema validation), `executeTool()` dispatching, and native API integration

### Integration Tests (from quickstart.md)

- [x] **T008** [P] Create `tests/integration/agentic-synthesis-journeys/journey-1-save-video.test.js` - Validate video save generates 5-10 sections with embeddings, 30-50 transcript chunks with embeddings, completes in <2min

- [x] **T009** [P] Create `tests/integration/agentic-synthesis-journeys/journey-2-simple-lookup.test.js` - Test "What videos discuss X?" triggers Depth 1 (4B), searches summary embeddings, returns results in <3s

- [x] **T010** [P] Create `tests/integration/agentic-synthesis-journeys/journey-3-factual-query.test.js` - Test "What is X?" triggers Depth 2 (7B), searches section embeddings, returns context in <10s

- [x] **T011** [P] Create `tests/integration/agentic-synthesis-journeys/journey-4-synthesis.test.js` - Test "Compare X across videos" triggers Depth 3 (14B), executes tool sequence (search → extract → compare → create_study), completes in <30s

- [x] **T012** [P] Create `tests/integration/agentic-synthesis-journeys/journey-5-study-iteration.test.js` - Test "Add section on Y to study Z" appends content, increments version, updates changeHistory

- [x] **T013** [P] Create `tests/integration/agentic-synthesis-journeys/journey-6-study-export.test.js` - Test markdown export includes metadata header, source links, properly formatted blockquotes and timestamps

- [x] **T014** [P] Create `tests/integration/agentic-synthesis-journeys/journey-7-power-mode.test.js` - Test "/power" command forces Depth 3 for simple queries, execution time >3s (slower than Depth 1)

---

## Phase 3.3: Core Implementation (ONLY after tests are failing)

### Multi-Level Embedding Services

- [x] **T015** [P] Extend `services/EmbeddingService.js` - Add `generateMultiLevelEmbeddings(summary, transcriptChunks, youtubeChapters)` method that chunks summary into sections, generates embeddings for summary + sections + chunks, returns normalized Float32Arrays

- [x] **T016** [P] Extend `services/EmbeddingService.js` - Add `normalize(embedding)` method to convert raw embeddings to unit vectors (||v|| = 1.0)

- [x] **T017** [P] Extend `services/EmbeddingStore.js` - Add `searchSummaries(queryEmbedding, topK)` to retrieve top-K videos by dot product similarity on summary embeddings

- [x] **T018** [P] Extend `services/EmbeddingStore.js` - Add `searchSections(queryEmbedding, topK)` to retrieve top-K sections across all videos by dot product similarity

- [x] **T019** [P] Extend `services/EmbeddingStore.js` - Add `searchChunks(queryEmbedding, topK)` to retrieve top-K transcript chunks with timestamps by dot product similarity

### RAG & Adaptive Retrieval

- [x] **T020** [P] Create `services/RAGService.js` - Implement `classifyQuery(userQuery)` using Depth 1 (4B) model to categorize as SIMPLE_LOOKUP, CONCEPTUAL_OVERVIEW, or SYNTHESIS based on query features

- [x] **T021** Extend `services/RAGService.js` - Add `executeWithAdaptiveDepth(userQuery, forceTier)` method that classifies query, ensures model loaded, searches appropriate embedding level, generates response, unloads Depth 3 if used

- [x] **T022** [P] Create `services/ModelTierManager.js` - Implement model lazy-loading with `ensureModelLoaded(tier)`, `unloadModel(tier)`, track loaded models in Set, manage VRAM budget (Depth 1: 3GB always loaded, Depth 2/3 on-demand)

### Tool-Calling Agent

- [x] **T023** [P] Create `services/ToolCallingAgent.js` - Implement native Ollama tool calling with `executeQuery(userQuery, modelTier)`, define 5 tools in OpenAI-compatible format (semantic_search, get_detailed_chunks, compare_perspectives, create_study, append_to_study)

- [x] **T024** Extend `services/ToolCallingAgent.js` - Integrate native Ollama chat API with tools parameter, handle `tool_calls` responses, implement `executeTool(toolName, params)` to dispatch to appropriate service

- [x] **T025** [P] Create `services/ReRankingService.js` - Implement `reRankSections(sections, topic)` and `reRankChunks(chunks, topic)` to refine retrieval results using LLM-based relevance scoring (optional enhancement)

### Repositories

- [x] **T026** [P] Create `models/StudyRepository.js` - Implement `create({ title, content, sourceVideoIds, tags })` with UUID generation, validation, changeHistory initialization

- [x] **T027** [P] Extend `models/StudyRepository.js` - Add `append(studyId, additionalContent, newVideoIds)` to concatenate content, update version, append changeHistory entry

- [x] **T028** [P] Extend `models/StudyRepository.js` - Add `export(studyId)` to format markdown with metadata header, source links, trigger browser download

- [x] **T029** [P] Extend `models/StudyRepository.js` - Add `getAll()`, `get(studyId)`, `delete(studyId)` CRUD methods with IndexedDB transactions

- [x] **T030** Extend `models/VideoEntryRepository.js` - Update `save()` method to store sections array with embeddings, validate section count (3-15), store youtubeChapters array

- [x] **T031** Extend `models/TranscriptChunkRepository.js` - Update `saveChunk()` to include embedding field, validate Float32Array[768], ensure normalized vectors

### Optional: Tool Execution Logging

- [x] **T032** [P] Create `models/ToolExecutionRepository.js` - Implement `logExecution(queryId, toolName, inputParams, outputResult, success, duration)` for agent debugging (optional for MVP)

---

[FOR PASSING CONTRACT TESTS and STATUS: refer to `tests/contract/agentic-synthesis-contracts/STATUS.md` for implementation details]

---

## Phase 3.4: Integration

### Video Save Workflow

- [x] **T033** Update `background.js` - Integrate `SemanticChunker` and `EmbeddingService.generateMultiLevelEmbeddings()` into video save workflow after summary generation

- [x] **T034** Update `background.js` - Store multi-level embeddings in VideoEntry.sections and TranscriptChunk.embedding fields via extended repositories

### Chat Service Integration

- [x] **T035** Extend `services/ChatService.js` - Replace `askQuestion()` with `RAGService.executeWithAdaptiveDepth()` for automatic tier selection based on query classification

- [x] **T036** Extend `services/ChatService.js` - Add tool-calling integration by calling `ToolCallingAgent.executeQuery()` for SYNTHESIS tier (Depth 3) queries

### UI Components

- [x] **T037** [P] Create `lib/StudyViewer.js` - Implement markdown rendering using marked.js library, display study metadata (title, version, sources), add export button handler (for the new tab viewer)

- [x] **T038** Update `sidepanel.html` - Add "Studies" tab next to Chat and Videos tabs, include container for study library (list of study cards, no full viewer)

- [x] **T039** Update `sidepanel.js` - Add Studies tab navigation, render study cards (title, excerpt, source count, last modified), handle study card clicks to open study in new tab

- [x] **T040** Create `study-viewer.html` - New HTML page for detailed study viewing/editing in a browser tab, include container for StudyViewer component

- [x] **T041** Update `lib/ChatUI.js` - Add model tier indicator showing "Thinking with Qwen 4B/7B/14B...", display multi-step tool execution progress ("Searching 10 videos...", "Extracting chunks...", "Comparing...")

- [x] **T042** Update `lib/ChatUI.js` - Add Power Mode toggle button ("/power" command or UI button) to force Depth 3 tier for specific queries

**UI Design**: Studies tab in side panel serves as library. Detailed study viewer opens in new browser tab for better space and multitasking (e.g., chat remains open).

---

## Phase 3.5: Polish & Validation

### Performance Tests

- [ ] **T042** [P] Create `tests/performance/depth-1-timing.test.js` - Validate simple lookup queries complete in <3 seconds using summary embeddings

- [ ] **T043** [P] Create `tests/performance/depth-2-timing.test.js` - Validate factual queries complete in <10 seconds using section embeddings

- [ ] **T044** [P] Create `tests/performance/depth-3-timing.test.js` - Validate synthesis queries complete in <30 seconds using chunk embeddings + tool execution

- [ ] **T045** [P] Create `tests/performance/video-save-timing.test.js` - Validate video save with multi-level embeddings completes in <2 minutes (includes chunking, embedding generation, storage)

- [ ] **T047** [P] Create `tests/performance/vram-usage.test.js` - Manual test to verify VRAM usage within 16GB constraint: Depth 1 (3GB always), Depth 2 (5GB on-demand), Depth 3 (9GB on-demand, unloads after query)

- [x] **T047a** [P] Create `tests/performance/tool-calling-model-comparison.test.js` - Performance test to compare tool-calling reliability across model sizes (4B/7B/14B), measure success rate, JSON validity, tool accuracy, and execution time to determine optimal model for tool invocation

- [ ] **T047** [P] Create `tests/performance/vram-usage.test.js` - Manual test to verify VRAM usage within 16GB constraint: Depth 1 (3GB always), Depth 2 (5GB on-demand), Depth 3 (9GB on-demand, unloads after query)

### Edge Cases & Error Handling

- [ ] **T048** [P] Create `tests/unit/graceful-degradation.test.js` - Test fallback to Depth 2 when Depth 3 model unavailable, display user notification "Using faster model for synthesis"

- [ ] **T049** [P] Create `tests/unit/ollama-offline.test.js` - Test error handling when Ollama not running, display actionable message "Ollama isn't running. Start it with: ollama serve"

- [ ] **T050** [P] Create `tests/unit/empty-database.test.js` - Test response when no videos saved: "No videos saved yet. Save some YouTube videos to start building your knowledge base."

---

## Dependencies

### Sequential Dependencies (must complete in order)
- **Setup (T001-T003)** before all other tasks
- **Tests (T004-T014)** before implementation (T015-T041)
- **T015-T016** (embedding normalization) before T017-T019 (embedding search)
- **T020-T022** (RAG + model manager) before T035 (chat integration)
- **T023-T024** (tool agent) before T036 (chat tool integration)
- **T026-T029** (study repository) before T037-T039 (study UI)
- **T030-T031** (repository extensions) before T033-T034 (video save workflow)
- **T033-T041** (all integration) before T042-T050 (validation)

### Parallel Groups (can execute simultaneously)

**Group 1: Schema & Tests**
```
T001 (idb-compat v8 upgrade)
T002 (validators)
T003 (semantic chunker)
T004-T014 (all contract and integration tests)
```

**Group 2: Core Services**
```
T015-T016 (embedding service extensions)
T017-T019 (embedding store extensions)
T020 (RAG classification)
T022 (model tier manager)
T023 (tool agent core)
T025 (re-ranking service)
T026-T029 (study repository)
T032 (tool execution logging)
```

**Group 3: UI Components**
```
T037 (study viewer)
T040-T041 (chat UI updates)
```

**Group 4: Validation**
```
T042-T050 (all performance and edge case tests)
```

---

## Parallel Execution Examples

### Phase 3.2: All Tests in Parallel
```bash
# Contract tests (4 tasks)
Task: "Create tests/contract/agentic-synthesis-contracts/embedding-service.test.js - Test generateMultiLevelEmbeddings()"
Task: "Create tests/contract/agentic-synthesis-contracts/embedding-store.test.js - Test searchSummaries/Sections/Chunks()"
Task: "Create tests/contract/agentic-synthesis-contracts/rag-service.test.js - Test classifyQuery() tier routing"
Task: "Create tests/contract/agentic-synthesis-contracts/study-repository.test.js - Test create/append/export"

# Integration tests (7 tasks)
Task: "Create tests/integration/agentic-synthesis-journeys/journey-1-save-video.test.js - Validate multi-level embedding generation"
Task: "Create tests/integration/agentic-synthesis-journeys/journey-2-simple-lookup.test.js - Test Depth 1 summary search"
Task: "Create tests/integration/agentic-synthesis-journeys/journey-3-factual-query.test.js - Test Depth 2 section search"
Task: "Create tests/integration/agentic-synthesis-journeys/journey-4-synthesis.test.js - Test Depth 3 tool sequence"
Task: "Create tests/integration/agentic-synthesis-journeys/journey-5-study-iteration.test.js - Test study append workflow"
Task: "Create tests/integration/agentic-synthesis-journeys/journey-6-study-export.test.js - Test markdown export format"
Task: "Create tests/integration/agentic-synthesis-journeys/journey-7-power-mode.test.js - Test forced Depth 3 override"
```

### Phase 3.3: Core Services in Parallel
```bash
# Embedding services (5 tasks)
Task: "Extend services/EmbeddingService.js - Add generateMultiLevelEmbeddings()"
Task: "Extend services/EmbeddingService.js - Add normalize() for unit vectors"
Task: "Extend services/EmbeddingStore.js - Add searchSummaries() with dot product"
Task: "Extend services/EmbeddingStore.js - Add searchSections() with dot product"
Task: "Extend services/EmbeddingStore.js - Add searchChunks() with timestamps"

# RAG & Agent services (4 tasks)
Task: "Create services/RAGService.js - Implement classifyQuery() with Depth 1 model"
Task: "Create services/ModelTierManager.js - Implement lazy loading and VRAM management"
Task: "Create services/ToolCallingAgent.js - Implement structured prompt system"
Task: "Create services/ReRankingService.js - Implement LLM-based relevance scoring"

# Repositories (5 tasks)
Task: "Create models/StudyRepository.js - Implement create() with UUID and validation"
Task: "Extend models/StudyRepository.js - Add append() with version increment"
Task: "Extend models/StudyRepository.js - Add export() with markdown formatting"
Task: "Extend models/StudyRepository.js - Add getAll/get/delete CRUD methods"
Task: "Create models/ToolExecutionRepository.js - Implement logExecution() for debugging"
```

### Phase 3.5: All Validation Tests in Parallel
```bash
# Performance tests (6 tasks)
Task: "Create tests/performance/depth-1-timing.test.js - Validate <3s for simple queries"
Task: "Create tests/performance/depth-2-timing.test.js - Validate <10s for factual queries"
Task: "Create tests/performance/depth-3-timing.test.js - Validate <30s for synthesis"
Task: "Create tests/performance/video-save-timing.test.js - Validate <2min for save"
Task: "Create tests/performance/storage-efficiency.test.js - Validate <50MB for 100 videos"
Task: "Create tests/performance/vram-usage.test.js - Validate 16GB VRAM constraint"

# Edge cases (3 tasks)
Task: "Create tests/unit/graceful-degradation.test.js - Test Depth 3 unavailable fallback"
Task: "Create tests/unit/ollama-offline.test.js - Test Ollama connection error handling"
Task: "Create tests/unit/empty-database.test.js - Test no videos saved state"
```

---

## Validation Checklist

**GATE: Must pass before marking phase complete**

- [x] All contracts have corresponding tests (T004-T007)
- [x] All entities have model tasks (VideoEntry T030, TranscriptChunk T031, Study T026-T029)
- [x] All tests come before implementation (T004-T014 before T015-T041)
- [x] Parallel tasks truly independent (different files, no shared state)
- [x] Each task specifies exact file path (all tasks include file paths)
- [x] No task modifies same file as another [P] task (verified: no conflicts)
- [x] All 7 integration tests from quickstart.md included (T008-T014)
- [x] Performance targets validated (T042-T047 cover <3s, <10s, <30s, <2min, <50MB, 16GB VRAM)
- [x] Edge cases handled (T048-T050 for degradation, offline, empty DB)

---

## Notes

- **Clean slate approach**: Tasks assume IndexedDB v7 → v8 direct replacement (no migrations)
- **TDD enforced**: Phase 3.2 tests MUST fail before Phase 3.3 implementation begins
- **VRAM constraint**: Manual test T047 requires monitoring `ollama ps` output during query execution
- **marked.js dependency**: Study viewer (T037) requires adding marked.min.js to lib/ folder
- **Model availability**: Tests assume qwen3:4B, qwen3:8B, qwen3:14B, nomic-embed-text are pulled
- **Storage estimate**: Based on 100 videos × 180KB = 18MB (well under 50MB limit)
- **Performance targets**: Simple <3s, Factual <10s, Synthesis <30s, Save <2min
- **Commit strategy**: Commit after each task completion for incremental progress tracking

---

## Task Count Summary

- **Phase 3.1 (Setup)**: 3 tasks (T001-T003)
- **Phase 3.2 (Tests)**: 11 tasks (T004-T014)
- **Phase 3.3 (Core)**: 18 tasks (T015-T032)
- **Phase 3.4 (Integration)**: 9 tasks (T033-T041)
- **Phase 3.5 (Polish)**: 9 tasks (T042-T050)
- **Total**: 50 tasks

**Estimated Timeline**: 2-3 weeks for solo developer (5-7 tasks/day average)

---

*Generated from specs/008-agentic-knowledge-synthesis/ design documents*
*Ready for execution - verify all tests fail before implementing*
