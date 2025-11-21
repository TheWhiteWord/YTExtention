# Tasks: Mode-Based Pipeline Architecture

**Feature Branch**: `009-mode-based-pipeline`  
**Input**: Design documents from `/media/theww/AI/Code/AI/YTExtention/specs/009-mode-based-pipeline/`  
**Prerequisites**: plan.md, research.md, data-model.md, contracts/, quickstart.md

> 📖 **Architecture Reference**: For detailed technical designs, stage breakdowns, and UI mockups, see [Mode-Based Pipeline Architecture.md](./Mode-Based Pipeline Architecture.md)

---

## Execution Summary

This tasks list implements a fundamental architectural simplification: replacing 4 orchestration layers (AICoordinator → ChatService → RAGService → ToolCallingAgent) with a single PipelineOrchestrator + 4 specialized pipelines. The system gains two distinct modes (Chat Mode, Agent Mode), visible progress tracking, and deterministic execution paths while maintaining sophisticated AI capabilities.

**Key Deliverables**:
- 1 PipelineOrchestrator (replaces 4 services)
- 4 Pipeline classes (Chat, Analysis, Connections, Timeline)
- 2 UI modes (Chat enhancements + new Agent Mode)
- 1 shared ContextSelector modal
- 0 IndexedDB schema changes (uses existing v8)

**Timeline**: 6 weeks (50 tasks across 6 phases)  
**Parallelization**: 18 tasks marked [P] for concurrent execution

---

## Path Conventions

Chrome Extension structure (existing):
```
services/
  ├── pipelines/              # NEW
  ├── archive/                # NEW - moved services
  ├── PipelineOrchestrator.js # NEW
  └── [existing services]     # Some modified, some unchanged

lib/
  ├── ChatUI.js               # ENHANCED
  ├── ContextSelector.js      # NEW
  └── ProgressTree.js         # NEW

tests/
  ├── integration/            # Enhanced
  └── unit/                   # Enhanced
```

---

## Phase 1: Foundation (Week 1)
> 📖 **Reference**: [Foundation Architecture](./Mode-Based Pipeline Architecture.md#foundation-simplifying-ragservice--creating-pipelineorchestrator)

**Goal**: Core refactor - remove complexity, create orchestrator

### 1.1 Service Archival

- [x] **T001** [P] Move `ToolCallingAgent.js` to `services/archive/`
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/ToolCallingAgent.js` → `services/archive/`
  - Verify no active imports remain (grep codebase)
  - Update: None (archived, not deleted)

- [x] **T002** [P] Move `ModelTierManager.js` to `services/archive/`
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/ModelTierManager.js` → `services/archive/`
  - Document: Replaced by single qwen3:4B model strategy

- [x] **T003** [P] Move `AICoordinator.js` to `services/archive/`
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/AICoordinator.js` → `services/archive/`
  - Document: Replaced by PipelineOrchestrator

- [x] **T004** [P] Move `ChatService.js` to `services/archive/`
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/ChatService.js` → `services/archive/`
  - Document: Replaced by ChatPipeline + PipelineOrchestrator

### 1.2 RAGService Simplification

- [x] **T005** Simplify `RAGService.js` to keep only 3 methods
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/RAGService.js`
  - Keep: `buildContext()`, `buildPrompt()`, `_formatSource()`
  - Remove: All tier management logic, model selection code
  - Update: Use only qwen3:4B (no tier switching)
  - 📖 **Reference**: [RAGService Simplification Design](./Mode-Based Pipeline Architecture.md#11-simplify-ragservice)

### 1.3 PipelineOrchestrator Creation

- [x] **T006** Create `PipelineOrchestrator.js` skeleton with constructor
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Inject dependencies: embeddingStore, videoEntryRepo, studyRepo, ollamaClient, ragService
  - Add class structure with method stubs
  - 📖 **Reference**: [PipelineOrchestrator Contract](./contracts/PipelineOrchestrator.md)

- [x] **T007** Implement `PipelineOrchestrator.executeChat()` method signature
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Parameters: (userMessage, context, onStream)
  - Return: Promise<ChatResult>
  - Add TODO comments for each intent type

- [x] **T008** Implement `PipelineOrchestrator.executeAgent()` method signature
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Parameters: (command, onProgress)
  - Return: Promise<AgentResult>
  - Add TODO comments for each command type

- [x] **T009** Implement `PipelineOrchestrator._detectChatIntent()` with qwen3:4B
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Input: userMessage, context
  - Output: { type: "retrieval"|"crud"|"exploration"|"conversation"|"save-study", confidence }
  - Use OllamaAPIClient with intent classification prompt
  - 📖 **Reference**: [Intent Detection Design](./Mode-Based Pipeline Architecture.md#intent-detection)

- [x] **T010** Implement `PipelineOrchestrator._parseCommand()` for agent commands
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Parse: /analyze, /compare, /connections, /timeline, /gaps
  - Extract: command, parameters (topic, videoIds), depth flag
  - Validate: command syntax, required parameters
  - 📖 **Reference**: [Agent Commands Specification](./Mode-Based Pipeline Architecture.md#command-input)

### 1.4 Orchestrator Tests

- [x] **T011** [P] Unit test: Intent detection accuracy
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/unit/PipelineOrchestrator.test.js`
  - Test cases: Each intent type (retrieval, crud, exploration, conversation, save-study)
  - Mock: OllamaAPIClient responses
  - Assert: Correct intent classification

- [x] **T012** [P] Unit test: Command parsing edge cases
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/unit/CommandParser.test.js`
  - Test: Valid commands, invalid syntax, missing parameters, depth flags
  - Assert: Correct parameter extraction or error codes

---

## Phase 2: Chat Mode Pipelines (Week 2)
> 📖 **Reference**: [Chat Mode Architecture](./Mode-Based Pipeline Architecture.md#chat-mode-conversational-ai-with-context)

**Goal**: Implement all Chat Mode functionality

### 2.1 ChatPipeline Creation

- [x] **T013** [P] Create `ChatPipeline.js` with execute() method
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/ChatPipeline.js`
  - Constructor: Inject ragService, ollamaClient
  - Method: execute(userMessage, context, onStream)
  - Implement: Prompt building, streaming response
  - 📖 **Reference**: [ChatPipeline Implementation](./Mode-Based Pipeline Architecture.md#22-chatpipelinejs)

- [x] **T014** Implement ChatPipeline streaming with token-by-token callbacks
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/ChatPipeline.js`
  - Use: OllamaAPIClient streaming API
  - Call: onStream(chunk) for each token
  - Handle: Stream errors, connection interruption

- [x] **T015** [P] Integration test: ChatPipeline with/without context
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/ChatPipeline.test.js`
  - Test: Response without context (general knowledge)
  - Test: Response with 2 attached videos (context-aware)
  - Assert: Context videos referenced in response

### 2.2 Retrieval Implementation

- [x] **T016** Implement `PipelineOrchestrator._executeRetrieval()`
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Use: EmbeddingStore for semantic search
  - Return: Video cards with relevance scores
  - Support: Both video and study search

- [x] **T017** [P] Integration test: Retrieval returns video cards
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/Retrieval.test.js`
  - Test: Search query returns 5-8 results
  - Test: Study search includes 📄 icon
  - Assert: Relevance scores present, results sorted

### 2.3 CRUD Operations Implementation

- [x] **T018** Implement `PipelineOrchestrator._executeCRUD()` for tag operations
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Parse: Natural language → tag action
  - Use: VideoEntryRepository.addTag(), removeTag()
  - Return: Confirmation with affected video titles

- [x] **T019** Implement CRUD for collection operations
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Parse: "Add to [collection]" commands
  - Use: CollectionRepository
  - Support: Multiple videos from context

- [x] **T020** Implement CRUD for notes updates
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Parse: "Update notes: [text]" commands
  - Use: VideoEntryRepository.updateNotes()
  - Handle: Context-attached videos

- [x] **T021** Implement CRUD for delete operations with confirmation
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Parse: "Delete [video]" commands
  - Return: Confirmation request
  - Implement: Two-step confirmation flow
  - 📖 **Reference**: [CRUD Intent Examples](./Mode-Based Pipeline Architecture.md#example-flows)

- [x] **T022** [P] Integration test: CRUD operations end-to-end
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/CRUD.test.js`
  - Test: Tag video, add to collection, update notes, delete
  - Test: Confirmation flow for destructive operations
  - Assert: Database changes persisted

### 2.4 Exploration Implementation

- [x] **T023** Implement `PipelineOrchestrator._executeExploration()` for "unwatched old"
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Query: Videos saved >30 days ago, low view count
  - Return: Video cards with "Watch" button

- [x] **T024** Implement exploration for "missing topics" analysis
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Analyze: Tag distribution, category coverage
  - Use: qwen3:4B for gap identification
  - Return: Analysis text with percentages

- [x] **T025** Implement exploration for "recommendations"
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Use: ConnectionDiscovery for related content
  - Consider: User watch patterns, tags
  - Return: 3-5 video cards with reasoning
  - 📖 **Reference**: [Exploration Intent Design](./Mode-Based Pipeline Architecture.md#example-flows)

### 2.5 Save Study Implementation

- [x] **T026** Implement `PipelineOrchestrator._saveConversationAsStudy()`
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Input: Conversation history (messages array), title
  - Format: Markdown with message timestamps
  - Save: StudyRepository with metadata.conversationType = "chat"
  - 📖 **Reference**: [Study Creation](./data-model.md#5-study-persisted-to-indexeddb-studies-store)

- [x] **T027** [P] Integration test: Save conversation as study
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/SaveStudy.test.js`
  - Test: 10+ message conversation → study creation
  - Test: Study searchable via ContextSelector
  - Assert: Metadata includes messageCount, contextItems

---

## Phase 3: Agent Mode Pipelines (Week 3-4)
> 📖 **Reference**: [Agent Mode Architecture](./Mode-Based Pipeline Architecture.md#agent-mode-structured-pipelines-for-deep-research)

**Goal**: Implement all Agent Mode commands

### 3.1 AnalysisPipeline - Standard Depth

- [x] **T028** [P] Create `AnalysisPipeline.js` skeleton
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Constructor: Inject embeddingStore, embeddingService, videoEntryRepo, transcriptChunkRepo, ollamaClient
  - Method: execute(mode, params, onProgress)
  - Support: "analyze", "compare", "gaps" modes
  - 📖 **Reference**: [AnalysisPipeline Contract](./contracts/AnalysisPipeline.md)

- [x] **T029** Implement Stage 1: Broad Retrieval (summary-level)
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Generate: Embedding for topic
  - Search: EmbeddingStore.searchSummaries(topK=10)
  - Return: {videoId, relevance, aspect}[]
  - Emit: Progress callback with "Found N videos"

- [x] **T030** Implement Stage 2: LLM Filtering
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - LLM: "Are these videos relevant to [topic]?" (1 call)
  - Filter: Keep topK=5 confirmed relevant
  - Extract: What aspect of topic each covers
  - 📖 **Reference**: [Analysis Pipeline Stages](./Mode-Based Pipeline Architecture.md#stages-standard-depth)

- [x] **T031** Implement Stage 3: Focused Retrieval (section-level)
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - LLM: "Refine query for this video" (5 calls parallel)
  - Search: Sections in each video (topK=3 per video)
  - Return: {videoId, sections[], refinedContext}

- [x] **T032** Implement Stage 4: Synthesis (single-pass)
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Collect: All sections from Stage 3
  - LLM: "Analyze these sections about [topic]" (1 call)
  - Output: Markdown with citations (video titles, timestamps)

- [x] **T033** [P] Integration test: Standard analysis pipeline
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/AnalysisPipeline.test.js`
  - Test: /analyze "machine learning" completes in ~10 seconds
  - Assert: 4 stages completed, 7 LLM calls total
  - Assert: Result has citations with timestamps

### 3.2 AnalysisPipeline - Depth Variants

- [x] **T034** Implement Quick Depth (summary-only)
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Stage 1: Broad Retrieval (same)
  - Stage 2: Direct Synthesis (skip filtering, focused retrieval)
  - Target: ~5 seconds, 2 LLM calls
  - 📖 **Reference**: [Quick Depth Stages](./Mode-Based Pipeline Architecture.md#quick-depth-depthquick)

- [x] **T035** Implement Deep Depth - Stage 5: Deep Retrieval (chunk-level)
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Search: Chunks in each section (topK=5 per section)
  - LLM: "Is this chunk relevant?" (15 calls parallel)
  - Extract: Key quotes, timestamps, relevance reason

- [x] **T036** Implement Deep Depth - Stage 6: Theme Organization
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - LLM: "Group these chunks by theme" (1 call)
  - Output: {theme1: [chunks], theme2: [chunks], ...}

- [x] **T037** Implement Deep Depth - Stage 7: Multi-pass Synthesis
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Pass 1: Analyze each theme (N calls parallel)
  - Pass 2: Combine theme analyses (1 call)
  - Target: ~20 seconds, 30 LLM calls
  - 📖 **Reference**: [Deep Depth Stages](./Mode-Based Pipeline Architecture.md#deep-depth-depthdeep)

- [x] **T038** [P] Integration test: All 3 depth variants
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/AnalysisDepths.test.js`
  - Test: Quick (<10s), Standard (<20s), Deep (<40s)
  - Assert: Depth correlates with LLM calls and result richness

### 3.3 AnalysisPipeline - Compare Mode

- [x] **T039** Implement Comparison Mode - Extract stage
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Input: videoIds[] (required), topic
  - Extract: Summary + sections for each video
  - Support: Quick (summary only), Standard (sections), Deep (chunks)

- [x] **T040** Implement Comparison Mode - Individual Analysis
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - LLM: "How does this video approach [topic]?" (N calls parallel)
  - Output: Per-video perspective summary

- [x] **T041** Implement Comparison Mode - Comparative Synthesis
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - LLM: "Compare these perspectives" (1 call)
  - Output: Similarities, Differences, Complementary aspects
  - Format: Markdown with comparison sections
  - 📖 **Reference**: [Comparison Pipeline Stages](./Mode-Based Pipeline Architecture.md#stages-standard-depth-1)

- [x] **T042** [P] Integration test: Compare 3 videos
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/ComparisonPipeline.test.js`
  - Test: /compare video1,video2,video3 "neural networks"
  - Assert: Result shows per-video analyses + synthesis
  - Assert: Similarities and differences sections present

### 3.4 AnalysisPipeline - Gap Analysis Mode

- [x] **T043** Implement Gap Analysis - Find Domain Videos
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Generate: Embedding for domain
  - Search: EmbeddingStore.searchSummaries(topK=50)
  - Filter: relevance > 0.6

- [x] **T044** Implement Gap Analysis - Extract Concepts
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - LLM: "Extract key concepts from this summary" (N calls parallel)
  - Deduplicate: Merge similar concepts
  - Output: allConcepts[]

- [x] **T045** Implement Gap Analysis - Analyze Coverage
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - LLM: "Analyze coverage for [domain]" (1 call)
  - Prompt: "Compare to typical [domain] curriculum"
  - Output: Well-covered (60%+), Partially-covered (20-60%), Missing (<20%)
  - Format: Markdown with percentages and recommendations
  - 📖 **Reference**: [Gap Analysis Stages](./Mode-Based Pipeline Architecture.md#stages-3)

- [x] **T046** [P] Integration test: Gap analysis
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/GapAnalysis.test.js`
  - Test: /gaps "web development" completes
  - Assert: 3 coverage categories with percentages sum to 100%
  - Assert: Recommendations provided for missing topics

### 3.5 ConnectionsPipeline

- [x] **T047** [P] Create `ConnectionsPipeline.js`
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/ConnectionsPipeline.js`
  - Constructor: Inject connectionDiscovery, videoEntryRepo
  - Method: execute(videoId, onProgress)
  - 📖 **Reference**: [ConnectionsPipeline Contract](./contracts/ConnectionsPipeline.md)

- [x] **T048** Implement ConnectionsPipeline stages (computational, 0 LLM calls)
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/ConnectionsPipeline.js`
  - Stage 1: Load source video
  - Stage 2: Get candidates (all other videos)
  - Stage 3: Run ConnectionDiscovery strategies (parallel)
  - Stage 4: Filter & Rank (confidence > 0.6)
  - Stage 5: Group by type (prerequisites, follow-ups, similar, same-author, complementary)
  - 📖 **Reference**: [Connections Pipeline Stages](./Mode-Based Pipeline Architecture.md#stages-1)

- [x] **T049** Implement ConnectionsPipeline result formatting
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/ConnectionsPipeline.js`
  - Format: Markdown connection map
  - Sections: Prerequisites, Follow-ups, Similar Themes, Same Author, Complementary
  - Include: Confidence scores, human-readable reasons

- [x] **T050** [P] Integration test: Connections discovery
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/ConnectionsPipeline.test.js`
  - Test: /connections video-id completes in <5 seconds
  - Test: Identifies "Part 2" → "Part 1" prerequisite
  - Assert: All 5 connection types populated (if relationships exist)

### 3.6 TimelinePipeline

- [x] **T051** [P] Create `TimelinePipeline.js`
  - Path: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/TimelinePipeline.js`
  - Constructor: Inject embeddingStore, connectionDiscovery, videoEntryRepo
  - Method: execute(topic, onProgress)
  - 📖 **Reference**: [TimelinePipeline Implementation](./Mode-Based Pipeline Architecture.md#24-timelinepipelinejs)

- [x] **T052** Implement Timeline Stage 1: Semantic Retrieval
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/TimelinePipeline.js`
  - Generate: Embedding for topic
  - Search: EmbeddingStore.searchSummaries(topK=20)
  - Filter: relevance > 0.7

- [x] **T053** Implement Timeline Stage 2: Build Dependency Graph
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/TimelinePipeline.js`
  - Use: ConnectionDiscovery.detectSequential() for each video pair
  - Build: Directed graph (video → prerequisites)
  - Assess: Difficulty level (beginner/intermediate/advanced)

- [x] **T054** Implement Timeline Stage 3: Topological Sort
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/TimelinePipeline.js`
  - Algorithm: Kahn's algorithm or DFS-based topological sort
  - Respect: Prerequisites (no video before its prerequisites)
  - Group: By difficulty level

- [x] **T055** Implement Timeline Stage 4: LLM Refinement (optional)
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/TimelinePipeline.js`
  - LLM: "Review this learning path, suggest improvements" (1 call)
  - Input: Ordered sequence with titles
  - Output: Reordering suggestions, missing topics

- [x] **T056** Implement Timeline Stage 5: Format as Study
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/TimelinePipeline.js`
  - Format: Markdown learning path
  - Sections: How to Use, Stage 1 (Foundational), Stage 2 (Core), Stage 3 (Advanced), Missing Links
  - 📖 **Reference**: [Timeline Pipeline Stages](./Mode-Based Pipeline Architecture.md#stages-2)

- [x] **T057** [P] Integration test: Timeline generation
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/TimelinePipeline.test.js`
  - Test: /timeline "web development" completes in ~10 seconds
  - Assert: Videos ordered by prerequisites
  - Assert: 3 difficulty stages present (foundational, core, advanced)

---

## Phase 4: UI Implementation (Week 5)
> 📖 **Reference**: [UI Architecture](./Mode-Based Pipeline Architecture.md#ui-layer-dual-mode-interface)

**Goal**: Build mode-specific UIs

### 4.1 Mode Switching

- [x] **T058** Add mode toggle button to sidepanel
  - Path: `/media/theww/AI/Code/AI/YTExtention/sidepanel.html`
  - Add: `<div class="mode-toggle">` with [Chat Mode] [Agent Mode] buttons
  - Position: Top of sidepanel
  - Note: Use external CSS files (e.g., `styles/sidepanel.css`) for new UI elements to keep `sidepanel.html` clean.
  - 📖 **Reference**: [Mode Toggle Design](./Mode-Based Pipeline Architecture.md#11-mode-toggle)

- [x] **T059** Implement mode state management in `sidepanel.js`
  - File: `/media/theww/AI/Code/AI/YTExtention/sidepanel.js`
  - State: activeMode = "chat" | "agent"
  - Persistence: Save to localStorage
  - Events: Click toggle → switch mode, show/hide mode-specific UI

### 4.2 ContextSelector Modal (Shared Component)

- [x] **T060** [P] Create `ContextSelector.js` class
  - Path: `/media/theww/AI/Code/AI/YTExtention/lib/ContextSelector.js`
  - Constructor: Initialize selectedItems = []
  - Methods: show(), addToContext(), getSelection(), clear()
  - 📖 **Reference**: [ContextSelector Design](./Mode-Based Pipeline Architecture.md#13-contextselector-modal-unified)

- [x] **T061** Implement ContextSelector modal UI
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ContextSelector.js`
  - Create: Full-screen modal overlay with search bar
  - Layout: Search input, filter toggles (Videos/Studies/Both), results grid
  - Actions: [Select] button per card, [Clear] and [Continue] buttons
  - Note: Use external CSS files (e.g., `styles/sidepanel.css`) for new UI elements.
  - 📖 **Reference**: [Modal UI Components](./Mode-Based Pipeline Architecture.md#modal-layout)

- [x] **T062** Implement ContextSelector search functionality
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ContextSelector.js`
  - Use: EmbeddingStore for semantic search
  - Filter: By type (videos only, studies only, both)
  - Sort: By relevance, recency, or title
  - Display: Relevance scores on cards

- [x] **T063** Implement ContextSelector selection UI
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ContextSelector.js`
  - Click [Select]: Toggle checkmark, add/remove from selectedItems
  - Bottom bar: "Selected: N videos, M studies"
  - [Continue]: Close modal, return selectedItems
  - [Clear]: Reset selectedItems to []

- [x] **T064** [P] Integration test: ContextSelector workflow
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/ContextSelector.test.js`
  - Test: Search → Select 3 videos → Continue → Items returned
  - Test: Filter toggles work (videos only, studies only)
  - Assert: Selected items persist until modal closed

### 4.3 Chat Mode UI Enhancements

- [x] **T065** Add command palette overlay to ChatUI
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ChatUI.js`
  - Detect: `/` prefix in message input
  - Show: Autocomplete dropdown with commands (/context, /clear-context, /save-study, /help)
  - Navigate: Arrow keys, Enter to select
  - Note: Use external CSS files (e.g., `styles/chat.css`) for new UI elements.

- [x] **T066** Implement context indicator bar in ChatUI
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ChatUI.js`
  - Display: Above message input when context.items.length > 0
  - Format: `📹 Video A 📹 Video B 📄 Study C [Clear All]`
  - Click video/study: Show preview tooltip
  - Click [Clear All]: Clear context, hide bar
  - Note: Use external CSS files (e.g., `styles/chat.css`) for new UI elements.
  - 📖 **Reference**: [Context Bar Design](./Mode-Based Pipeline Architecture.md#21-context-indicator-bar)

- [x] **T067** Add "Add Context" buttons to retrieval results in ChatUI
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ChatUI.js`
  - Modify: Video card template to include [Add Context] button
  - Click: Add video to context, show checkmark, update context bar
  - Limit: Warn if >10 items (token limits)

- [x] **T068** Implement `/save-study` command in ChatUI
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ChatUI.js`
  - Detect: `/save-study [title]` command
  - Prompt: If no title provided, ask "What should I title this study?"
  - Call: PipelineOrchestrator._saveConversationAsStudy()
  - Confirm: "✅ Study created: [title]"

- [x] **T069** [P] Integration test: Chat Mode UI enhancements
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/ChatModeUI.test.js`
  - Test: Command palette appears on `/` prefix
  - Test: Context bar updates when items added/removed
  - Test: /save-study command creates study

### 4.4 Agent Mode UI (New Tab)

- [x] **T070** Create Agent Mode tab in sidepanel.html
  - File: `/media/theww/AI/Code/AI/YTExtention/sidepanel.html`
  - Add: `<div id="agent-tab" class="hidden">` with command input section
  - Layout: Command input + [Execute] button + [History] dropdown + [Help] button
  - Note: Use external CSS files (e.g., `styles/sidepanel.css`) for new UI elements.

- [x] **T071** [P] Create `ProgressTree.js` component
  - Path: `/media/theww/AI/Code/AI/YTExtention/lib/ProgressTree.js`
  - Methods: render(), updateStage(), setComplete(), setFailed()
  - Display: Hierarchical tree with checkmarks (✅), spinners (⏳), pending (⬜)
  - Note: Use external CSS files (e.g., `styles/sidepanel.css`) for new UI elements.
  - 📖 **Reference**: [Progress Tree Design](./Mode-Based Pipeline Architecture.md#22-progress-tree)

- [x] **T072** Implement ProgressTree real-time updates
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ProgressTree.js`
  - Listen: Progress callbacks from PipelineOrchestrator
  - Update: Stage status, progress percentage, details text
  - Animate: Spinner rotation, progress bar fill
  - Show: Elapsed time (updated every 100ms)

- [x] **T073** Create Agent Mode command input UI
  - File: `/media/theww/AI/Code/AI/YTExtention/sidepanel.js`
  - Input: Large text field with placeholder "Type command (e.g., /analyze 'topic')"
  - Validate: Command syntax on input
  - History: Dropdown shows last 10 commands, click to populate
  - Help: Modal with command reference
  - Note: Use external CSS files (e.g., `styles/sidepanel.css`) for new UI elements.

- [x] **T074** Create Agent Mode result viewer UI
  - File: `/media/theww/AI/Code/AI/YTExtention/sidepanel.js`
  - Display: After pipeline completes
  - Show: Topic, sources, metadata (chunk count, themes, execution time)
  - Preview: First 500 chars of markdown content
  - Actions: [View Full Study] (open study viewer), [Save as Study] (prompt for title/tags)
  - Note: Use external CSS files (e.g., `styles/sidepanel.css`) for new UI elements.
  - 📖 **Reference**: [Result Viewer Design](./Mode-Based Pipeline Architecture.md#23-result-viewer)

- [x] **T075** Implement command history in Agent Mode
  - File: `/media/theww/AI/Code/AI/YTExtention/sidepanel.js`
  - Storage: localStorage, max 10 commands
  - Format: `{ command, timestamp, success }`
  - Display: [History ▾] dropdown with recent commands
  - Click: Populate command input

- [x] **T076** Implement help modal for Agent Mode
  - File: `/media/theww/AI/Code/AI/YTExtention/sidepanel.js`
  - Content: Command reference table with examples
  - Include: All 6 commands, depth flags, syntax
  - Note: Use external CSS files (e.g., `styles/sidepanel.css`) for new UI elements.
  - 📖 **Reference**: [Commands Reference](./Mode-Based Pipeline Architecture.md#command-input)

- [x] **T077** [P] Integration test: Agent Mode UI
  - Path: `/media/theww/AI/Code/AI/YTExtention/tests/integration/AgentModeUI.test.js`
  - Test: Command input validates syntax
  - Test: Progress tree updates in real-time
  - Test: Result viewer displays after completion
  - Test: History saves and populates commands

---

## Phase 5: Integration & Polish (Week 6)
> 📖 **Reference**: [Integration Architecture](./Mode-Based Pipeline Architecture.md#wiring--integration)

**Goal**: Wire everything together, test end-to-end

### 5.1 Orchestrator to UI Wiring

- [x] **T078** Wire PipelineOrchestrator to ChatUI
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ChatUI.js`
  - Replace: Old ChatService calls with PipelineOrchestrator.executeChat()
  - Pass: Context from context bar, streaming callback
  - Handle: All 5 intent types (retrieval, crud, exploration, conversation, save-study)

- [x] **T079** Wire PipelineOrchestrator to Agent Mode UI
  - File: `/media/theww/AI/Code/AI/YTExtention/sidepanel.js`
  - Click [Execute]: Call PipelineOrchestrator.executeAgent(command, onProgress)
  - Pass: Progress callback to ProgressTree.updateStage()
  - Display: Result in result viewer on completion

- [x] **T080** Implement streaming callbacks (Chat Mode)
  - File: `/media/theww/AI/Code/AI/YTExtention/lib/ChatUI.js`
  - Callback: onStream(chunk) appends to message bubble
  - Show: Typing indicator before first chunk
  - Stop: Streaming on error or completion

- [x] **T081** Implement progress callbacks (Agent Mode)
  - File: `/media/theww/AI/Code/AI/YTExtention/sidepanel.js`
  - Callback: onProgress(update) calls ProgressTree.updateStage()
  - Update: Elapsed time display every 100ms
  - Complete: Show result viewer, hide progress tree

### 5.2 Study Creation Integration

- [x] **T082** Test study creation from Agent Mode results
  - Manual Test: Execute /analyze → Click [Save as Study]
  - Verify: Study appears in StudyRepository
  - Verify: Study searchable via ContextSelector
  - Verify: Study has correct metadata (pipelineType, depth, etc.)

- [x] **T083** Test study creation from Chat Mode conversations
  - Manual Test: Chat conversation → /save-study command
  - Verify: Study includes message history
  - Verify: metadata.conversationType = "chat"
  - Verify: Study searchable and viewable

- [x] **T084** Test study search in ContextSelector
  - Manual Test: Open ContextSelector, search for study by title
  - Verify: Study cards show 📄 icon
  - Verify: Study cards show metadata (source count, message count)
  - Verify: Studies can be attached to Chat Mode context

### 5.3 Error Handling

- [x] **T085** [P] Implement all error codes from contracts
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Implement: All error codes from contracts (EMPTY_MESSAGE, INVALID_CONTEXT_ITEM, etc.)
  - Return: { error: { code, message, recoverable } }
  - 📖 **Reference**: [Error Cases in Contracts](./contracts/PipelineOrchestrator.md#error-cases)

- [x] **T086** Add error boundaries to UI
  - Files: `/media/theww/AI/Code/AI/YTExtention/lib/ChatUI.js`, `sidepanel.js`
  - Catch: Promise rejections from orchestrator
  - Display: User-friendly error messages (not stack traces)
  - Offer: Retry button for recoverable errors

- [x] **T087** Handle LLM unavailability gracefully
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Detect: OllamaAPIClient connection failures
  - Message: "⚠️ AI service unavailable. Check that Ollama is running."
  - Fallback: Chat Mode → basic retrieval only; Agent Mode → queue for later

- [ ] **T088** Handle database errors without losing user input
  - Files: All repository classes
  - Wrap: IndexedDB operations in try-catch
  - Persist: User input to localStorage before DB write
  - Retry: Failed writes with exponential backoff

### 5.4 Performance Optimization

- [ ] **T089** [P] Parallelize LLM calls in AnalysisPipeline
  - File: `/media/theww/AI/Code/AI/YTExtention/services/pipelines/AnalysisPipeline.js`
  - Use: Promise.all() for Stage 2 (per-video query refinement)
  - Use: Promise.all() for Stage 6 (per-theme analysis in deep mode)
  - Measure: Total time should be < sum of individual call times

- [ ] **T090** Add embedding caching
  - File: `/media/theww/AI/Code/AI/YTExtention/services/EmbeddingService.js`
  - Cache: Generated embeddings in memory (Map<string, Float32Array>)
  - Key: Hash of input text
  - Evict: LRU policy when cache size > 100 entries

- [ ] **T091** Optimize IndexedDB queries
  - Files: All repository classes
  - Add: Indexes for commonly queried fields (title, createdAt, tags)
  - Use: Cursor-based pagination for large result sets
  - Batch: Multiple reads in single transaction

- [ ] **T092** Test with large library (100+ videos)
  - Manual Test: Import 100+ videos to library
  - Measure: Context selector search time (<1 second)
  - Measure: Analysis pipeline time (should scale linearly)
  - Verify: UI remains responsive during pipeline execution

### 5.5 Documentation

- [ ] **T093** [P] Add JSDoc comments to PipelineOrchestrator
  - File: `/media/theww/AI/Code/AI/YTExtention/services/PipelineOrchestrator.js`
  - Document: All public methods, parameters, return types
  - Include: Example usage in JSDoc
  - Generate: TypeScript type definitions (optional)

- [ ] **T094** [P] Add JSDoc comments to all pipeline classes
  - Files: All files in `/media/theww/AI/Code/AI/YTExtention/services/pipelines/`
  - Document: execute() method, stage methods, error handling
  - Include: Stage descriptions with timing estimates

- [ ] **T095** [P] Update README.md with Mode-Based Pipeline Architecture
  - File: `/media/theww/AI/Code/AI/YTExtention/README.md`
  - Add: Architecture overview section
  - Add: Mode system explanation (Chat Mode vs Agent Mode)
  - Add: Command reference for Agent Mode
  - Link: To Mode-Based Pipeline Architecture.md for details

- [ ] **T096** [P] Document pipeline stage designs
  - Create: `/media/theww/AI/Code/AI/YTExtention/docs/pipelines.md`
  - Include: Flow diagrams for each pipeline type
  - Include: LLM call counts per depth level
  - Include: Performance characteristics

### 5.6 Testing & Validation

- [ ] **T097** Execute quickstart.md Part 1-3 (Chat Mode)
  - Manual Test: Follow all steps in quickstart.md Parts 1-3
  - Validate: Retrieval, CRUD, context attachment, save study
  - Document: Any failures or unexpected behavior
  - 📖 **Reference**: [Quickstart Parts 1-3](./quickstart.md#part-1-chat-mode---retrieval--context-5-minutes)

- [ ] **T098** Execute quickstart.md Part 4-8 (Agent Mode)
  - Manual Test: Follow all steps in quickstart.md Parts 4-8
  - Validate: All 5 pipeline types, all depth variants
  - Measure: Actual completion times vs targets
  - 📖 **Reference**: [Quickstart Parts 4-8](./quickstart.md#part-4-agent-mode---analysis-pipeline-10-minutes)

- [ ] **T099** Execute quickstart.md Part 9-12 (Integration)
  - Manual Test: Follow all steps in quickstart.md Parts 9-12
  - Validate: ContextSelector, error handling, mode switching, performance
  - Check: All success criteria boxes
  - 📖 **Reference**: [Quickstart Parts 9-12](./quickstart.md#part-9-context-selector-modal-3-minutes)

- [ ] **T100** User acceptance testing
  - Test: With real user (not developer)
  - Scenarios: Natural use cases (no quickstart script)
  - Collect: Feedback on mode discoverability, command syntax, error clarity
  - Iterate: Fix critical UX issues before declaring complete

---

## Dependencies

### Critical Path (Sequential)
```
T001-T004 (Archive) 
  → T005 (Simplify RAGService) 
  → T006-T010 (Orchestrator skeleton)
  → T013 (ChatPipeline)
  → T028-T032 (AnalysisPipeline standard)
  → T058-T059 (Mode toggle)
  → T078-T081 (Wiring)
  → T097-T100 (Validation)
```

### Parallel Groups

**Group 1: Service Archival** [Can run together]
```
T001, T002, T003, T004
```

**Group 2: Orchestrator Tests** [After T010]
```
T011, T012
```

**Group 3: Pipeline Creation** [After Orchestrator exists]
```
T013 (ChatPipeline), T028 (AnalysisPipeline), T047 (ConnectionsPipeline), T051 (TimelinePipeline)
```

**Group 4: Integration Tests** [After respective pipelines complete]
```
T015, T017, T022, T027, T033, T038, T042, T046, T050, T057
```

**Group 5: UI Components** [After contracts defined]
```
T060 (ContextSelector), T071 (ProgressTree)
```

**Group 6: Documentation** [Any time after implementation]
```
T093, T094, T095, T096
```

---

## Parallel Execution Examples

### Week 1: Foundation Phase
```bash
# Day 1-2: Archive services (parallel)
Task: "Move ToolCallingAgent.js to services/archive/"
Task: "Move ModelTierManager.js to services/archive/"
Task: "Move AICoordinator.js to services/archive/"
Task: "Move ChatService.js to services/archive/"

# Day 3-5: Build orchestrator (sequential)
Task: "Create PipelineOrchestrator.js skeleton"
Task: "Implement PipelineOrchestrator._detectChatIntent()"
Task: "Implement PipelineOrchestrator._parseCommand()"
```

### Week 3-4: Pipelines Phase
```bash
# After orchestrator complete: All pipelines in parallel
Task: "Create ChatPipeline.js with execute() method"
Task: "Create AnalysisPipeline.js skeleton"
Task: "Create ConnectionsPipeline.js"
Task: "Create TimelinePipeline.js"
```

### Week 6: Polish Phase
```bash
# Documentation in parallel
Task: "Add JSDoc comments to PipelineOrchestrator"
Task: "Add JSDoc comments to all pipeline classes"
Task: "Update README.md with Mode-Based Pipeline Architecture"
Task: "Document pipeline stage designs"
```

---

## Validation Checklist

### Contracts Coverage
- [x] PipelineOrchestrator contract → T006-T010, T078-T079
- [x] AnalysisPipeline contract → T028-T046
- [x] ConnectionsPipeline contract → T047-T050
- [x] ChatPipeline (implied) → T013-T015

### Data Model Coverage
- [x] Mode entity → T058-T059 (toggle + state)
- [x] Pipeline entity → All pipeline tasks (transient)
- [x] PipelineStage entity → T071-T072 (ProgressTree)
- [x] Context entity → T065-T067 (context bar)
- [x] Study entity → T026, T082-T084 (creation + search)

### User Stories Coverage
- [x] Chat Mode retrieval → T016-T017
- [x] Chat Mode CRUD → T018-T022
- [x] Chat Mode save study → T026-T027
- [x] Agent Mode analysis → T028-T038
- [x] Agent Mode compare → T039-T042
- [x] Agent Mode connections → T047-T050
- [x] Agent Mode timeline → T051-T057
- [x] Agent Mode gaps → T043-T046

### Quickstart Coverage
- [x] All 12 parts mapped to tasks
- [x] Performance targets validated (T092, T098)
- [x] Success criteria testable (T097-T100)

---

## Notes

- **[P] markers**: 18 tasks can run in parallel (different files, no dependencies)
- **Architecture doc references**: Added throughout for deep-dive explanations
- **TDD approach**: Contract tests before implementation (Phase 3.2 before 3.3 in original template not applicable here - tests integrated per pipeline)
- **No breaking changes**: Old services archived, not deleted (rollback possible)
- **Zero IndexedDB migrations**: Existing v8 schema sufficient
- **Timeline alignment**: 50 tasks over 6 weeks = ~8-9 tasks/week = ~1-2 tasks/day

---

## Success Criteria

All tasks complete when:
- ✅ All 12 quickstart parts pass
- ✅ All integration tests green
- ✅ Performance targets met (chat streaming <2s, standard analysis <10s, deep <20s)
- ✅ Constitutional principles validated (P1-P5 all pass)
- ✅ User acceptance testing positive
- ✅ Documentation complete (README, JSDoc, pipeline docs)

**Ready to begin**: Phase 1 - Foundation (T001-T012)

---

*Based on Constitution v3.0.0 | Generated: 2025-10-30*
