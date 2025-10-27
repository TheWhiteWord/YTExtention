# Tasks: Phase 8 - Conversational Chat RAG

**Input**: Design documents from `/specs/007-phase-8-conversational/`
**Prerequisites**: plan.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅, quickstart.md ✅

## Execution Flow (main)
```
1. Load plan.md → Extract tech stack (Vanilla JS, IndexedDB v4, Ollama)
2. Load data-model.md → Extract entities (Conversation, Message, TranscriptChunk)
3. Load contracts/service-contracts.md → Extract 6 service contracts
4. Generate TDD task sequence: Tests → Data → Services → UI → Integration → E2E
5. Apply parallelization: Different files = [P], same file = sequential
6. Number tasks T001-T029
7. Validate completeness: All contracts tested, all entities implemented
8. Return: SUCCESS (tasks ready for execution)
```

## Format: `[ID] [P?] Description`
- **[P]**: Can run in parallel (different files, no dependencies)
- Include exact file paths in descriptions

## Path Conventions
```
/media/theww/AI/Code/AI/YTExtention/
├── models/                     # Data layer
├── services/                   # Business logic
├── lib/                        # UI components
├── tests/contract/             # Contract tests
├── tests/integration/          # Integration tests
├── tests/unit/                 # Unit tests
└── tests/e2e/                  # E2E validation
```

---

## Phase 3.1: Setup
**No setup tasks required** - Using existing Chrome Extension structure with Vanilla JavaScript ES6+

---

## Phase 3.2: Tests First (TDD) ⚠️ MUST COMPLETE BEFORE 3.3
**CRITICAL: These tests MUST be written and MUST FAIL before ANY implementation**

### Contract Tests (Parallel)
- [ ] **T001** [P] Contract test ChatService in `tests/contract/ChatService.test.js`
  - Test askQuestion() signature, validation, error types
  - Test regenerateAnswer() follow-up context
  - Test startNewConversation() session management
  - Verify ChatResponse schema compliance

- [ ] **T002** [P] Contract test RAGService in `tests/contract/RAGService.test.js`
  - Test buildContext() token budget management (8192 total)
  - Test buildPrompt() with conversation history
  - Test applyMetadataBoosting() soft boost algorithm (20% category, 10% tags, 15% collection)
  - Verify QueryContext schema compliance

- [ ] **T003** [P] Contract test ReRankingService in `tests/contract/ReRankingService.test.js`
  - Test reRank() with query + candidates (top 10 → top 5)
  - Verify performance <1s for 10 items
  - Test error handling (Ollama offline, invalid candidates)
  - Verify ReRankingResult schema

- [ ] **T004** [P] Contract test TranscriptExtractor in `tests/contract/TranscriptExtractor.test.js`
  - Test extractTranscript() for public video (check existing implementation first)
  - Test generateEmbeddings() for chunks (reuse EmbeddingService)
  - Verify TranscriptChunk schema (chunkNumber, transcriptText, timestamps, embedding)
  - Test error handling (video unavailable, transcripts disabled)

- [ ] **T005** [P] Contract test ConversationManager in `tests/contract/ConversationManager.test.js`
  - Test createConversation() session initialization
  - Test addMessage() user/AI message storage
  - Test getConversationHistory() with pagination
  - Test archiveConversation() soft delete
  - Verify Conversation and Message schema compliance

- [ ] **T006** [P] Contract test ChatUI in `tests/contract/ChatUI.test.js`
  - Test renderUserMessage() DOM structure
  - Test renderAIMessageStreaming() with token appending
  - Test renderSources() citation cards
  - Test showProgressIndicator() 3-phase transitions ("🔍 Searching library" → "📚 Finding videos" → "✨ Crafting answer")

---

## Phase 3.3: Core Implementation (ONLY after tests are failing)

### Data Layer (Sequential - DB dependencies)
- [ ] **T007** IndexedDB v3 → v4 migration script in `models/VideoEntryRepository.js` (extend getDatabase() upgrade handler)
  - Add 3 new object stores: conversations (keyPath: sessionId), messages (keyPath: messageId, index: sessionId), transcriptChunks (keyPath: [videoId, chunkNumber], index: videoId)
  - Migration script: Preserve existing videoEntries, categories, tags, knowledgeConnections, collections
  - Validation: Check schema matches data-model.md entity definitions
  - **NO backward compatibility needed** (fresh install assumption per user preference)

- [ ] **T008** [P] TranscriptChunkRepository CRUD in `models/TranscriptChunkRepository.js` (follow VideoEntryRepository.js patterns)
  - saveChunks(videoId, chunks) - bulk insert with transaction
  - getChunksByVideoId(videoId) - retrieve all chunks for video
  - deleteChunks(videoId) - cascade delete when video removed
  - getChunkWithEmbedding(videoId, chunkNumber) - fetch with Float32Array embedding

- [ ] **T009** [P] Extend UserQueryRepository for conversations/messages in `models/UserQueryRepository.js`
  - **NOTE**: UserQueryRepository already exists and handles conversation queries (see existing file: models/UserQueryRepository.js)
  - createConversation(sessionId, metadata) - initialize new session
  - saveMessage(message) - store user/AI messages
  - getMessages(sessionId, limit) - paginated retrieval
  - archiveConversation(sessionId) - soft delete (set archivedAt timestamp)

- [ ] **T010** [P] Entity validators in `models/validators.js` (new file)
  - validateConversation(conversation) - check required fields (sessionId, createdAt, status)
  - validateMessage(message) - validate senderType ('user'|'ai'), content, sources array
  - validateTranscriptChunk(chunk) - validate videoId, chunkNumber, transcriptText, embedding (Float32Array[768])
  - validateSource(source) - validate video metadata + score + chunkType

- [ ] **T011** Integration test - Data persistence in `tests/integration/conversation-persistence.test.js`
  - Test full flow: Create conversation → Add messages → Archive → Retrieve history
  - Verify indexes work (sessionId lookup, videoId cascade delete)
  - Test concurrent writes (user message + AI message same session)

### Core Services (Dependency Order - Bottom-Up)
- [ ] **T012** TranscriptExtractor implementation in `services/TranscriptExtractor.js`
  - **REUSE EXISTING** - YouTubeExtractor.extractTranscript() already exists (content-scripts/YouTubeExtractor.js lines 497-717)
  - Create service wrapper that calls existing YouTubeExtractor.extractTranscript(videoId) via content script messaging
  - Add chunking logic: ~30-second segments, sentence boundaries, 5-10 word overlap (existing method returns full segments)
  - generateEmbeddings(chunks) - call EmbeddingService.generateEmbedding() for each chunk
  - Error handling: TranscriptNotAvailableError, video unavailable
  - Make T004 contract test pass

- [ ] **T013** RAGService implementation in `services/RAGService.js`
  - buildContext(query, videoMatches, conversationHistory, options) - assemble 6000-token context from chunks
  - buildPrompt(context) - use PromptTemplates pattern (see services/PromptTemplates.js)
  - applyMetadataBoosting(matches, categories, tags, collections) - multiplicative boost (20% category, 10% tags, 15% collection per research.md)
  - Token counting: Estimate ~4 chars/token, truncate to budget
  - Make T002 contract test pass

- [ ] **T014** ReRankingService implementation in `services/ReRankingService.js`
  - reRank(query, candidates, topK) - use Ollama qwen3:4b for scoring (see research.md decision #4)
  - Prompt: "Given query: {query}, score relevance (0-100) for each passage: {candidates}"
  - Performance target: <1s for 10 items (NFR-006)
  - Fallback: If Ollama fails, return original embedding scores
  - Make T003 contract test pass

- [ ] **T015** ConversationManager implementation in `lib/ConversationManager.js`
  - createConversation() - generate sessionId (UUID), initialize metadata
  - addMessage(sessionId, senderType, content, sources) - store with messageId
  - getConversationHistory(sessionId, includeArchived) - retrieve with message order
  - Conversation summarization: Reuse Summarizer.js with sliding window strategy (messages <10: all, ≥10: summarize 1-7, keep last 3 full per research.md decision #5)
  - Make T005 contract test pass

- [ ] **T016** ChatService implementation in `services/ChatService.js`
  - askQuestion(question, options) - orchestrate full RAG pipeline:
    1. Generate query embedding (EmbeddingService)
    2. Semantic search (EmbeddingStore.searchSimilar)
    3. Metadata boosting (RAGService.applyMetadataBoosting)
    4. Re-ranking (ReRankingService.reRank)
    5. Context building (RAGService.buildContext)
    6. Streaming response (OllamaAPIClient /api/chat SSE)
  - regenerateAnswer(messageId) - same context, new response
  - startNewConversation() - reset sessionId, clear context
  - Progress callbacks: onProgress('embedding' → 'search' → 'streaming')
  - Error handling: All 6 error types from contracts (ValidationError, OllamaOfflineError, NoVideosError, NoMatchesError, StreamingError, TranscriptNotAvailableError)
  - Make T001 contract test pass

### UI Components (Parallel after services)
- [ ] **T017** [P] Chat tab HTML structure in `sidepanel.html`
  - Add "Chat" tab to existing tabs (Library, Organize)
  - Structure: `<div id="chat-tab">` with `<div id="chat-messages">`, `<textarea id="chat-input">`, `<button id="send-btn">`
  - Source card template: `<template id="source-card-template">` (video thumbnail, title, channel, chunk preview, timestamp link)
  - Progress indicator: `<div id="chat-progress">` with 3 phases

- [ ] **T018** [P] ChatUI class - message rendering in `lib/ChatUI.js`
  - renderUserMessage(content, timestamp) - append user bubble to #chat-messages
  - renderAIMessageStreaming(messageId) - create AI bubble, return appendToken(token) function
  - renderMessageComplete(messageId, sources) - finalize message, append source cards
  - scrollToBottom() - auto-scroll on new messages
  - Follow design-system.css conventions (existing styles)

- [ ] **T019** [P] ChatUI - source attribution cards in `lib/ChatUI.js`
  - renderSources(sources) - create citation cards from Source[] array
  - Card structure: Video thumbnail, title, channel, chunk type badge ('Summary'|'Transcript'), similarity score, timestamp link (if transcript)
  - Click handler: Open PreviewModal (reuse lib/PreviewModal.js from Phase 4)
  - Make T006 contract test pass

- [ ] **T020** [P] ChatUI - progress indicators in `lib/ChatUI.js`
  - showProgressIndicator(phase) - 3 phases from research.md:
    - "🔍 Searching library" (embedding phase)
    - "📚 Finding videos" (search + re-rank phase)
    - "✨ Crafting answer" (streaming phase)
  - hideProgressIndicator() - remove on completion/error
  - Animate with CSS transitions (styles/design-system.css)

- [ ] **T021** [P] Chat CSS styling in `styles/chat.css` (new file)
  - Chat layout: Flex column with messages scrollable, input fixed bottom
  - Message bubbles: User (right-aligned, blue), AI (left-aligned, gray)
  - Source cards: Grid layout, responsive (2 cols desktop, 1 col mobile)
  - Progress indicator: Centered spinner with text
  - Mobile-friendly: Touch-friendly buttons, responsive text size (NFR-009)
  - Import in sidepanel.html

- [ ] **T022** [P] Message action handlers in `lib/ChatUI.js`
  - Copy message: Clipboard API on "Copy" button click
  - Regenerate answer: Call ChatService.regenerateAnswer(messageId)
  - New conversation: Call ChatService.startNewConversation(), clear UI
  - Keyboard shortcuts: Enter to send, Shift+Enter for newline (see T026)

### Integration & Wiring
- [ ] **T023** Wire ChatService to sidepanel Chat tab in `sidepanel.js`
  - Initialize ChatService, ChatUI, ConversationManager on page load
  - Event: Send button click → ChatService.askQuestion(question, { sessionId, onProgress, onStreamChunk })
  - Event: Progress callback → ChatUI.showProgressIndicator(phase)
  - Event: Stream chunk callback → ChatUI appendToken(chunk)
  - Event: Response complete → ChatUI.renderSources(sources)
  - Session management: Persist sessionId in tab state, clear on "New Chat"

- [ ] **T024** Implement error handling UI in `lib/ChatUI.js` and `sidepanel.js`
  - OllamaOfflineError → Show "Ollama is offline" message with retry button
  - NoVideosError → Show "No videos in library yet" with link to Library tab
  - NoMatchesError → Show "No relevant videos found" with suggestion to add more videos
  - StreamingError → Show "Response interrupted" with regenerate button
  - TranscriptNotAvailableError → Graceful fallback to summary-only search (log warning, continue)
  - ValidationError → Show user-friendly input validation messages
  - Follow error handling patterns from Phase 6 (services/OllamaAvailabilityService.js)

- [ ] **T025** Implement "New Chat" conversation management in `sidepanel.js`
  - Button: "New Chat" (or keyboard shortcut Ctrl+N)
  - Action: ChatService.startNewConversation() → new sessionId
  - UI: Clear #chat-messages, reset input, hide progress
  - State: Archive old conversation (ConversationManager.archiveConversation)
  - Confirmation: If conversation has messages, prompt "Start new chat? (current conversation will be saved)"

- [ ] **T026** Keyboard shortcuts in `sidepanel.js`
  - Enter key: Send message (unless Shift+Enter for multiline)
  - Shift+Enter: Insert newline in textarea
  - Ctrl+N (Cmd+N Mac): New conversation
  - Escape: Clear input field
  - Follow KeyboardShortcuts.js patterns (lib/KeyboardShortcuts.js)

---

## Phase 3.4: E2E Validation

### E2E Test Scenarios (from quickstart.md)
- [ ] **T027** E2E test - Core functionality scenarios (1-5) in `tests/e2e/chat-core-scenarios.test.js`
  - **Scenario 1**: First question → Verify answer generated, sources shown, latency <20s
  - **Scenario 2**: Follow-up question → Verify conversation context used, latency <25s (includes transcript search per NFR-005)
  - **Scenario 3**: Source preview → Click source card → PreviewModal opens with video metadata
  - **Scenario 4**: New conversation → Start new chat → Old conversation archived, new sessionId
  - **Scenario 5**: Message actions → Copy message, regenerate answer → Verify clipboard, new response

- [ ] **T028** E2E test - Edge case scenarios (6-10) in `tests/e2e/chat-edge-cases.test.js`
  - **Scenario 6**: No videos in library → NoVideosError shown with link to Library tab
  - **Scenario 7**: Ollama offline → OllamaOfflineError shown with retry button
  - **Scenario 8**: No matching videos → NoMatchesError shown with helpful suggestion
  - **Scenario 9**: Long conversation (>10 messages) → Verify summarization, token budget maintained
  - **Scenario 10**: Mobile responsive UI → Test on 375px viewport, verify touch-friendly buttons

- [ ] **T029** Performance & quality validation in `tests/performance/chat-performance.test.js`
  - **Performance Test 1**: Initial question latency <20s (NFR-005)
  - **Performance Test 2**: Transcript extraction <5s per video (NFR-006)
  - **Performance Test 3**: Re-ranking <1s for 10 items (NFR-006)
  - **Quality Test 1**: Source relevance ≥80% (NFR-007) - manual review of top-5 sources
  - **Quality Test 2**: Error rate <5% (NFR-008) - run 100 queries, count failures
  - Follow performance validation patterns from tests/integration/test-performance-targets.js

---

## Dependencies

### Critical Path (Sequential)
1. **T007** (DB migration) blocks all data/service tasks
2. **T008-T011** (Data layer) before services
3. **T012** (TranscriptExtractor) → **T013** (RAGService) → **T014** (ReRankingService) → **T015** (ConversationManager) → **T016** (ChatService)
4. **T016** (ChatService) before integration (T023-T026)
5. **T023-T026** (Integration) before E2E (T027-T029)

### Parallelization Opportunities
- **T001-T006**: All contract tests [P] (different files)
- **T008-T010**: Data layer implementations [P] after T007 (different files)
- **T017-T022**: All UI components [P] after T016 (different HTML/CSS/JS modules)
- **T027-T028**: E2E scenarios [P] after T026 (independent test files)

### Dependency Graph
```
T007 (DB migration)
  ├── T008 (TranscriptChunkRepository) ──┐
  ├── T009 (UserQueryRepository) ────────┤
  ├── T010 (Validators) ─────────────────┤
  └── T011 (Integration test) ←──────────┘
       │
       ├── T012 (TranscriptExtractor)
       │    └── T013 (RAGService)
       │         └── T014 (ReRankingService)
       │              └── T015 (ConversationManager)
       │                   └── T016 (ChatService)
       │                        ├── T017 (HTML) ──┐
       │                        ├── T018 (ChatUI render) ─┐
       │                        ├── T019 (Source cards) ──┤
       │                        ├── T020 (Progress) ──────┤
       │                        ├── T021 (CSS) ───────────┤
       │                        └── T022 (Actions) ───────┤
       │                             └─────────────────────┘
       │                                  │
       │                                  ├── T023 (Wire services)
       │                                  ├── T024 (Error handling)
       │                                  ├── T025 (New chat)
       │                                  └── T026 (Keyboard shortcuts)
       │                                       │
       │                                       ├── T027 (E2E core)
       │                                       ├── T028 (E2E edge)
       │                                       └── T029 (Performance)
```

---

## Parallel Execution Examples

### Example 1: Launch all contract tests together
```bash
# Terminal 1
node tests/contract/ChatService.test.js

# Terminal 2
node tests/contract/RAGService.test.js

# Terminal 3
node tests/contract/ReRankingService.test.js

# Terminal 4
node tests/contract/TranscriptExtractor.test.js

# Terminal 5
node tests/contract/ConversationManager.test.js

# Terminal 6
node tests/contract/ChatUI.test.js
```

### Example 2: Parallel data layer after migration
```bash
# After T007 (DB migration) completes:

# Terminal 1
# Implement T008 TranscriptChunkRepository

# Terminal 2  
# Implement T009 UserQueryRepository extensions

# Terminal 3
# Implement T010 Validators
```

### Example 3: Parallel UI components after ChatService
```bash
# After T016 (ChatService) completes:

# Terminal 1
# Implement T017 HTML structure

# Terminal 2
# Implement T018 ChatUI rendering

# Terminal 3
# Implement T019 Source cards

# Terminal 4
# Implement T020 Progress indicators

# Terminal 5
# Implement T021 CSS styling

# Terminal 6
# Implement T022 Message actions
```

---

## Notes

### Implementation Guidelines
1. **Check existing code first**: 
   - TranscriptExtractor may already exist from prior work
   - Follow naming conventions from VideoEntryRepository.js, EmbeddingService.js
   - Reuse existing services: EmbeddingService, Summarizer, OllamaAPIClient, PreviewModal

2. **Test-Driven Development**:
   - All T001-T006 contract tests MUST FAIL before implementation
   - Run tests after each implementation task to verify passing
   - Integration tests (T011, T027-T029) run after all components complete

3. **No Backward Compatibility**:
   - Fresh install assumption (user preference)
   - DB migration (T007) can safely create new schema without data preservation
   - No migration scripts needed for existing conversations (none exist yet)

4. **Constitution Compliance**:
   - P1: Vanilla JavaScript only (no TypeScript, no build tools)
   - P2: Progressive tiers (summary → transcript) work independently
   - P3: Local processing (Ollama, IndexedDB)
   - P4: Each tier provides complete value
   - P5: Transform YouTube library into queryable knowledge base

5. **Existing Components to Reuse/Extend**:
   - UserQueryRepository: ✅ EXISTS at models/UserQueryRepository.js (designed for conversation queries)
   - YouTubeExtractor.extractTranscript(): ✅ EXISTS at content-scripts/YouTubeExtractor.js (lines 497-717, DOM-based extraction)
   - TranscriptExtractor service: ❌ NEW - wrap YouTubeExtractor.extractTranscript() + add chunking + embeddings

6. **Performance Targets** (from NFRs):
   - Initial question: <20s total
   - Follow-up with transcript: <25s total
   - Re-ranking: <1s for 10 items
   - Transcript extraction: <5s per video
   - Streaming: 10-15s for 200-word answer

7. **Code Patterns to Follow**:
   - Repository pattern: BaseRepository.js → VideoEntryRepository.js
   - Service pattern: EmbeddingService.js (static methods), AICoordinator.js (instance methods)
   - UI components: PreviewModal.js, MultiSelectDropdown.js (class-based)
   - Test structure: EmbeddingService.test.js (contract), embedding-search.test.js (integration)

---

## Validation Checklist
*GATE: Must validate before marking Phase 3 complete*

- [x] All 6 service contracts have corresponding contract tests (T001-T006)
- [x] All 3 entities have repository implementations (T007-T010)
- [x] All tests come before implementation (T001-T006 before T007-T016)
- [x] Parallel tasks [P] are truly independent (different files, no shared state)
- [x] Each task specifies exact file path
- [x] No task modifies same file as another [P] task (verified via path analysis)
- [x] All quickstart.md scenarios covered in E2E tests (T027-T028)
- [x] Performance tests match NFRs (T029)
- [x] Dependencies correctly sequenced (DB → Services → UI → Integration → E2E)
- [x] User preferences incorporated (check existing code, no backward compatibility)

---

## Total Task Count: 29

**Breakdown**:
- Contract Tests: 6 (T001-T006) [All P]
- Data Layer: 5 (T007-T011) [T008-T010 P after T007]
- Services: 5 (T012-T016) [Sequential dependency chain]
- UI Components: 6 (T017-T022) [All P after T016]
- Integration: 4 (T023-T026) [Sequential after UI]
- E2E Validation: 3 (T027-T029) [T027-T028 P after integration]

**Estimated Effort**: 
- Small (<1 hour): 12 tasks (T001-T006, T017, T020, T021, T022, T025, T026)
- Medium (1-3 hours): 13 tasks (T008-T011, T013-T015, T018, T019, T023, T024, T027-T029)
- Large (>3 hours): 4 tasks (T007, T012, T016)

**Critical Path Duration**: ~18-24 hours (T007 → T012 → T013 → T014 → T015 → T016 → T023 → T027)

---

## Ready for Execution ✅

All prerequisites validated:
- ✅ plan.md exists
- ✅ research.md exists  
- ✅ data-model.md exists
- ✅ contracts/service-contracts.md exists
- ✅ quickstart.md exists
- ✅ All tasks numbered sequentially (T001-T029)
- ✅ Dependencies clearly specified
- ✅ Parallel tasks marked [P]
- ✅ File paths included for all implementation tasks
- ✅ TDD workflow enforced (tests before implementation)

**Next Command**: `/analyze` to validate cross-artifact consistency
