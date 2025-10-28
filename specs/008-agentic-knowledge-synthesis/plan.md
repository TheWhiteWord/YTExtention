
# Implementation Plan: Agentic Knowledge Synthesis System

**Branch**: `008-agentic-knowledge-synthesis` | **Date**: 2025-10-28 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/media/theww/AI/Code/AI/YTExtention/specs/008-agentic-knowledge-synthesis/spec.md`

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
Transform the YouTube video collection extension from a simple chat-over-videos tool into an agentic knowledge synthesis engine. The feature enables multi-level embeddings (summary, sections, transcript chunks) for precise retrieval, implements a tool-calling research agent that orchestrates complex queries across multiple videos, and provides study document management for capturing and iterating on synthesized knowledge. Primary technical approach: extend IndexedDB schema to v8 with multi-level embeddings, implement tiered model architecture (Qwen3:4B/qwen3:8B/qwen3:14B) with adaptive retrieval depth classification, and create tool-calling framework for semantic search, chunk extraction, and perspective comparison.

## Technical Context
**Language/Version**: Vanilla JavaScript ES6+ (no TypeScript, no build tools)  
**Primary Dependencies**: Ollama API (local AI server), IndexedDB (via idb-compat.js wrapper), Chrome Extension Manifest V3 APIs  
**Storage**: IndexedDB (YouTubeCollections database, extending from v7 to v8 schema)  
**Testing**: Manual validation tests, contract tests, integration tests (vanilla JS, no test frameworks)  
**Target Platform**: Chrome 120+ / Edge 120+ (Manifest V3 extensions)  
**Project Type**: single (Chrome extension with service-oriented architecture)  
**Performance Goals**: Simple queries <3s, factual queries <10s, synthesis <30s; video save <2min; 50 tokens/sec (4B), 10-15 tokens/sec (7B), 3-5 tokens/sec (14B)  
**Constraints**: <50MB IndexedDB for 100 videos, 16GB VRAM total (Depth 1: 3GB, Depth 2: 5GB, Depth 3: 9GB), zero build process (instant edit-reload cycles), local AI only (no cloud APIs)  
**UI Architecture**: Side panel for library management (compact lists). New browser tabs for detailed views (studies, potentially future features) to enable multitasking without cluttering the panel.
**Scale/Scope**: 100+ videos with multi-level embeddings, 100+ study documents, 3-tier model architecture (4B/7B/14B), tool-calling agent with 5 core tools

## Constitution Check
*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**P1 - Knowledge Management Architecture**: ✅ PASS - Feature extends existing vanilla JS architecture (services/EmbeddingService.js, models/VideoEntryRepository.js) without introducing build tools. Multi-level embeddings and tool-calling agent implemented as new services following existing patterns. Edit-reload cycles preserved.

**P2 - Progressive Enhancement**: ✅ PASS - Feature maintains three-tier strategy: (1) Basic tier unaffected (existing video save/search works without changes), (2) AI Enhanced tier gets multi-level embeddings for better retrieval, (3) Advanced Intelligence tier adds tool-calling agent for synthesis and study generation. YouTube integration unchanged (non-intrusive).

**P3 - Local-First AI Privacy**: ✅ PASS - All AI processing via local Ollama (http://127.0.0.1:11434). Multi-level embedding generation, tool-calling, and synthesis happen locally. Clear degradation: if Depth 3 model unavailable, falls back to Depth 2 with user notification. No external API calls.

**P4 - Tiered Enhancement Strategy**: ✅ PASS - Each model tier provides complete value: Depth 1 (4B) handles fast lookups and embedding generation, Depth 2 (7B) enables adaptive retrieval and re-ranking, Depth 3 (14B) unlocks synthesis and study generation. Users can request "Power Mode" per-query to force highest tier when needed.

**P5 - Knowledge Transformation**: ✅ PASS - Feature directly addresses knowledge transformation: multi-level embeddings enable precise retrieval (timestamps, quotes), tool-calling agent synthesizes insights across videos, study documents capture and persist understanding. Source traceability maintained through VideoEntry references in studies and transcript chunk timestamps.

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
# Chrome Extension Structure
manifest.json              # Extension manifest (Manifest V3)
background.js              # Service worker
sidepanel.html/js          # Main UI
content.js                 # YouTube page integration

services/                  # Service-oriented architecture
├── EmbeddingService.js    # EXTEND: Multi-level embeddings
├── EmbeddingStore.js      # EXTEND: Multi-level retrieval
├── ChatService.js         # EXTEND: Tool-calling agent
├── OllamaAPIClient.js     # EXTEND: Model tier management
├── RAGService.js          # NEW: Adaptive retrieval depth
└── ReRankingService.js    # EXTEND: Section/chunk ranking

models/                    # Data models and repositories
├── VideoEntryRepository.js    # EXTEND: Section embeddings
├── TranscriptChunkRepository.js  # EXTEND: Chunk embeddings
├── StudyRepository.js     # NEW: Study document CRUD
└── ToolExecutionRepository.js  # NEW: Agent debugging

lib/                       # UI components and utilities
├── idb-compat.js          # IndexedDB wrapper (existing)
├── ChatUI.js              # EXTEND: Tool execution feedback
└── StudyViewer.js         # NEW: Markdown rendering for study tab viewer

tests/                     # Validation tests
├── contract/              # API contract tests
├── integration/           # User story validation
├── unit/                  # Service unit tests
└── manual/                # Performance/VRAM testing
```

**Structure Decision**: Single project (Chrome extension) with service-oriented architecture matching existing patterns

## Phase 0: Outline & Research
1. **Extract unknowns from Technical Context** above:
   - ✅ No NEEDS CLARIFICATION markers (all resolved in spec)
   - Research needed:
     - **R1**: Semantic section chunking strategies (heuristic rules + YouTube chapters)
     - **R2**: Tool-calling implementation patterns for local LLMs (Ollama function calling)
     - **R3**: Multi-level embedding storage schema (IndexedDB v7→v8 migration path)
     - **R4**: Model tier selection algorithms (query classification for 4B/7B/14B)
     - **R5**: Study document versioning and markdown rendering in Chrome extension context
     - **R6**: VRAM management for lazy model loading (3GB/5GB/9GB constraints)
     - **R7**: Cosine similarity search optimization for multi-level retrieval

2. **Generate research tasks** (executing inline below):

### R1: Semantic Section Chunking
**Decision**: Use heuristic-based chunking with paragraph detection + character limits + YouTube chapter leverage
**Rationale**: 
- LLM-based semantic chunking too slow (adds 30-60s per video save)
- YouTube chapters provide natural section boundaries when available
- Paragraph breaks (`\n\n`) + 2000-char target balances granularity vs. storage
- Section title generation via LLM acceptable (one-time cost, happens at save time)
**Implementation**:
```javascript
class SemanticChunker {
  static chunkSummary(summary, youtubeChapters = []) {
    // Priority 1: Use YouTube chapters if available
    if (youtubeChapters.length > 0) {
      return this.chunkByChapters(summary, youtubeChapters);
    }
    // Priority 2: Heuristic chunking
    return this.chunkByParagraphs(summary, 2000);
  }
  
  static chunkByParagraphs(text, targetChars) {
    const paragraphs = text.split(/\n\n+/);
    const sections = [];
    let currentSection = '';
    
    for (const para of paragraphs) {
      if (currentSection.length + para.length > targetChars * 1.25) {
        // Section too large, finalize current
        sections.push(currentSection);
        currentSection = para;
      } else {
        currentSection += (currentSection ? '\n\n' : '') + para;
      }
    }
    if (currentSection) sections.push(currentSection);
    return sections;
  }
}
```
**Alternatives considered**: 
- Recursive text splitting (too rigid, breaks mid-thought)
- Token-based chunking (requires tokenizer, adds complexity)
- Pure LLM semantic chunking (too slow)

### R2: Tool-Calling Implementation for Ollama
**Decision**: Use Ollama's native tool calling API (added July 2024, v0.1.38+) with OpenAI-compatible tool definitions
**Rationale**:
- Ollama added official tool calling API in July 2024 via `/api/chat` endpoint
- Tool definitions follow standard JSON Schema format (OpenAI-compatible)
- Models like Qwen2.5 have built-in Hermes-style tool support in tokenizer config
- Eliminates ~200 lines of manual JSON parsing code (more reliable)
- Models fine-tuned specifically for tool calling perform better than prompt engineering
**Implementation Pattern**:
```javascript
class ToolCallingAgent {
  async executeQuery(userQuery, modelTier = 3) {
    // OpenAI-compatible tool definitions
    const tools = [
      {
        type: "function",
        function: {
          name: "semantic_search",
          description: "Search video library by semantic similarity",
          parameters: {
            type: "object",
            properties: {
              query: { type: "string" },
              topK: { type: "number" },
              level: { type: "string", enum: ["summary", "section", "chunk"] }
            },
            required: ["query"]
          }
        }
      }
      // ... other tools
    ];
    
    // Use native tool calling API
    let response = await OllamaAPIClient.chat(
      this.getModelForTier(modelTier),
      [{ role: 'user', content: userQuery }],
      { tools }
    );
    
    // Handle tool calls from model
    if (response.message.tool_calls?.length > 0) {
      const toolCall = response.message.tool_calls[0];
      const result = await this.executeTool(
        toolCall.function.name,
        toolCall.function.arguments
      );
      // Synthesize final response with tool results
      response = await this.synthesizeWithResult(userQuery, result);
    }
    return response.message.content;
  }
}
```
**Alternatives considered**:
- Manual prompt engineering with JSON parsing (previous approach, eliminated 200+ lines)
- Custom tool format (would lock into non-standard implementation)
- Cloud-based APIs (violates privacy constraint)
**References**:
- [Ollama Tool Support](https://ollama.com/blog/tool-support) (July 2024)
- [Ollama API Docs](https://github.com/ollama/ollama/blob/main/docs/api.md)
- [Supported Models](https://ollama.com/search?c=tool) (Qwen2.5, Llama 3.1, Mistral Nemo, etc.)

### R3: Multi-Level Embedding Storage Schema
**Decision**: Extend VideoEntry with `sections` array, extend TranscriptChunk with `embedding` field
**Rationale**:
- Clean slate approach (per constitution): No migrations, drop v7 and rebuild v8
- Embed sections in VideoEntry (denormalized) to avoid joins
- Transcript chunks already exist, just add embedding field
- Storage calculation: (1 summary + 7 sections + 40 chunks) × 768 floats × 100 videos = ~14MB (acceptable)
**Schema v8**:
```javascript
const videoEntryStore = db.createObjectStore('videoEntries', { keyPath: 'youtubeId' });
// VideoEntry fields:
// - youtubeId, title, channelTitle, description, summary
// - embedding: Float32Array[768] (summary embedding)
// - sections: [{
//     sectionNumber: 0,
//     sectionTitle: 'Introduction',
//     text: '2000 chars',
//     embedding: Float32Array[768],
//     startChar: 0,
//     endChar: 2000
//   }]

const transcriptStore = db.createObjectStore('transcriptChunks', { keyPath: ['videoId', 'chunkNumber'] });
// TranscriptChunk fields:
// - videoId, chunkNumber, transcriptText
// - startTimestamp, endTimestamp
// - embedding: Float32Array[768] (NEW)
```
**Alternatives considered**:
- Separate section store (requires joins, slower)
- Maintain v7 compatibility (violates clean slate principle)
- Store embeddings separately from content (complicates retrieval)

### R4: Model Tier Selection Algorithm
**Decision**: Use fast classification model (Depth 1: 4B) to analyze query intent → route to appropriate tier
**Rationale**:
- Depth 1 (4B) fast enough (<1s) to classify without user-perceived delay
- Query features: length, question words (what/how/compare), complexity indicators
- Three categories: SIMPLE_LOOKUP (summary search), CONCEPTUAL_OVERVIEW (section search), SYNTHESIS (chunk search + tools)
**Classification Prompt**:
```javascript
const classificationPrompt = `
Classify this user query into one of three categories:
- SIMPLE_LOOKUP: "What videos discuss X?" (list videos)
- CONCEPTUAL_OVERVIEW: "What is X?" (explain concept with context)
- SYNTHESIS: "Compare X across videos", "Create study about X" (deep analysis)

Query: "${userQuery}"
Respond with only the category name.
`;
```
**Thresholds**:
- SIMPLE_LOOKUP: 5-15 words, keyword-focused, no comparison/creation verbs
- CONCEPTUAL_OVERVIEW: 5-30 words, single concept, requires explanation
- SYNTHESIS: 15+ words OR contains "compare", "synthesize", "create study", "how do videos"
**Alternatives considered**:
- Keyword regex matching (too brittle, misses nuance)
- Always use Depth 3 (wastes compute, violates tiered principle)
- Manual user selection (adds friction, not automatic)

### R5: Study Document Storage & Rendering
**Decision**: Store studies as markdown strings in IndexedDB, render with marked.js (lightweight markdown parser)
**Rationale**:
- Markdown is human-readable, exportable, and standard for knowledge documents
- marked.js is 20KB minified (acceptable for extension size)
- IndexedDB can store large text fields (10MB+ easily)
- Version history tracked as array of changelog entries (timestamp, operation, delta)
**Schema**:
```javascript
const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
// Study fields:
// - studyId (UUID), title, content (markdown string)
// - sourceVideoIds: ['abc', 'def']
// - tags: ['philosophy', 'society']
// - createdDate, lastModified, version
// - changeHistory: [{ timestamp, operation, contentLength, videosAdded }]
```
**Rendering**:
```javascript
import marked from './lib/marked.min.js';
class StudyViewer {
  render(study) {
    const html = marked.parse(study.content);
    this.container.innerHTML = html;
    this.attachSourceLinks(study.sourceVideoIds);
  }
}
```
**Alternatives considered**:
- Rich text editor (too heavy, not export-friendly)
- Plain text (loses formatting, harder to read)
- HTML storage (XSS risk, not portable)

### R6: VRAM Management & Lazy Loading
**Decision**: Keep Depth 1 (4B) loaded always, lazy-load Depth 2/3 on-demand, unload Depth 3 after query
**Rationale**:
- 16GB VRAM constraint requires careful management
- Depth 1 always needed (embeddings, classification, simple queries)
- Depth 2 loaded when classification triggers CONCEPTUAL_OVERVIEW
- Depth 3 loaded only for SYNTHESIS, unloaded immediately after
- Ollama API handles model loading/unloading via `/api/generate` keep-alive parameter
**Implementation**:
```javascript
class ModelTierManager {
  constructor() {
    this.loadedModels = new Set(['qwen3:4b']); // Depth 1 always loaded
  }
  
  async ensureModelLoaded(tier) {
    const modelName = this.getModelForTier(tier);
    if (!this.loadedModels.has(modelName)) {
      await OllamaAPIClient.loadModel(modelName);
      this.loadedModels.add(modelName);
    }
    return modelName;
  }
  
  async unloadModel(tier) {
    const modelName = this.getModelForTier(tier);
    if (tier === 3 && this.loadedModels.has(modelName)) {
      await OllamaAPIClient.unloadModel(modelName);
      this.loadedModels.delete(modelName);
    }
  }
}
```
**Measurement**: Monitor VRAM via Ollama `/api/ps` endpoint (shows loaded models + memory)
**Alternatives considered**:
- Keep all models loaded (exceeds VRAM, causes OOM)
- Unload all models between queries (too slow, adds 15s per query)
- Use smaller quantization (reduces quality below acceptable threshold)

### R7: Cosine Similarity Optimization
**Decision**: Pre-normalize embeddings at save time, use dot product for similarity (equivalent to cosine for unit vectors)
**Rationale**:
- Cosine similarity = dot(A,B) / (norm(A) * norm(B))
- If vectors normalized at save time, cosine = dot(A,B) (faster)
- Store embeddings as Float32Array (typed array, faster than regular arrays)
- Top-K retrieval: Linear scan acceptable for 100 videos × 48 sections = 4800 comparisons (~10ms)
**Implementation**:
```javascript
class EmbeddingStore {
  static normalize(embedding) {
    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val**2, 0));
    return embedding.map(val => val / norm);
  }
  
  static async searchSections(queryEmbedding, topK = 10) {
    const normalizedQuery = this.normalize(queryEmbedding);
    const allSections = await this.getAllSectionsWithEmbeddings();
    
    const scored = allSections.map(section => ({
      ...section,
      score: this.dotProduct(normalizedQuery, section.embedding)
    }));
    
    return scored.sort((a, b) => b.score - a.score).slice(0, topK);
  }
  
  static dotProduct(a, b) {
    return a.reduce((sum, val, i) => sum + val * b[i], 0);
  }
}
```
**Performance**: 4800 dot products × 768 dims = ~3.7M operations (~10ms on modern CPU)
**Alternatives considered**:
- Vector database (Chroma, FAISS) - too heavy for extension, requires external service
- Approximate nearest neighbor (ANN) - unnecessary for <10K vectors
- Server-side indexing - violates local-first principle

**Output**: research.md generated below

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

The /tasks command will generate tasks following this structure:

1. **Database Schema Tasks** (from data-model.md):
   - T001: Extend IndexedDB schema to v8 (multi-level embeddings) [P]
   - T002: Implement schema upgrade function (drop v7, create v8) [P]
   - T003: Add validation functions for new schema (sections, chunks, studies)

2. **Service Extension Tasks** (from contracts):
   - T004: Extend EmbeddingService.generateMultiLevelEmbeddings() [P]
   - T005: Extend EmbeddingService.normalize() for section/chunk embeddings [P]
   - T006: Extend EmbeddingStore.search() with multi-level support [P]
   - T007: Extend EmbeddingStore for section and chunk retrieval [P]

3. **New Service Implementation Tasks**:
   - T008: Create RAGService with adaptive retrieval depth classification [P]
   - T009: Create RAGService.executeQuery() with tiered execution [P]
   - T010: Create ModelTierManager for VRAM-aware model loading [P]
   - T011: Create SemanticChunker for section generation [P]
   - T012: Create ToolCallingAgent with structured prompt system [P]

4. **Repository Tasks** (from contracts):
   - T013: Create StudyRepository with CRUD operations [P]
   - T014: Create StudyRepository.create() with validation [P]
   - T015: Create StudyRepository.append() with version tracking [P]
   - T016: Create StudyRepository.export() with markdown formatting [P]
   - T017: Extend VideoEntryRepository for section storage [P]
   - T018: Extend TranscriptChunkRepository for chunk embeddings [P]

5. **UI Component Tasks**:
   - T037: Create StudyViewer component with markdown rendering for new tab
   - T038: Add Studies library tab to sidepanel
   - T039: Add study card navigation and new tab opening
   - T040: Create study-viewer.html page for detailed viewing
   - T041: Extend ChatUI to show model tier indicator
   - T042: Extend ChatUI to show progress and Power Mode toggle

6. **Integration Tasks** (linking components):
   - T024: Integrate multi-level embedding generation into video save workflow
   - T025: Connect RAGService to ChatService for adaptive retrieval
   - T026: Wire tool-calling agent to study creation
   - T027: Connect study viewer to sidepanel navigation

7. **Contract Test Tasks** (from contracts/*.contract.md):
   - T028: Write tests for EmbeddingService.generateMultiLevelEmbeddings() [P]
   - T029: Write tests for EmbeddingStore multi-level search [P]
   - T030: Write tests for RAGService adaptive retrieval [P]
   - T031: Write tests for StudyRepository CRUD operations [P]
   - T032: Write tests for SemanticChunker section generation [P]

8. **Integration Test Tasks** (from quickstart.md):
   - T033: Test Journey 1 (save video with multi-level embeddings)
   - T034: Test Journey 2 (simple lookup with Depth 1)
   - T035: Test Journey 3 (factual query with Depth 2)
   - T036: Test Journey 4 (synthesis with Depth 3 + study creation)
   - T037: Test Journey 5 (study iteration/append)
   - T038: Test Journey 6 (study export)
   - T039: Test Journey 7 (Power Mode override)

9. **Performance Validation Tasks**:
   - T040: Validate Depth 1 queries complete <3s
   - T041: Validate Depth 2 queries complete <10s
   - T042: Validate Depth 3 queries complete <30s
   - T043: Validate video save with embeddings <2min
   - T044: Validate storage <50MB for 100 videos
   - T045: Validate VRAM usage within 16GB constraint

10. **Edge Case & Error Handling Tasks**:
    - T046: Implement graceful degradation when Depth 3 unavailable
    - T047: Implement fallback when Ollama offline
    - T048: Implement empty database handling
    - T049: Add retry logic for IndexedDB failures
    - T050: Add timeout handling for tool execution

**Ordering Strategy**:
- **Phase 2a (Foundation)**: T001-T003 (schema), T004-T007 (embedding service)
- **Phase 2b (Core Services)**: T008-T012 (RAG, chunking, agent)
- **Phase 2c (Repositories)**: T013-T018 (studies, video entries)
- **Phase 2d (UI)**: T019-T023 (viewer, studies tab, progress indicators)
- **Phase 2e (Integration)**: T024-T027 (wire components together)
- **Phase 2f (Testing)**: T028-T039 (contract tests, integration tests)
- **Phase 2g (Validation)**: T040-T050 (performance, edge cases)

**Parallelization** (marked with [P]):
- T001-T003: Database schema (independent)
- T004-T007: Embedding services (independent)
- T008-T012: New services (independent of each other)
- T013-T018: Repositories (independent)
- T028-T032: Contract tests (independent)

**Sequential Dependencies**:
- T019-T023 (UI) depend on T013-T018 (repositories)
- T024-T027 (integration) depend on all foundation tasks
- T033-T039 (integration tests) depend on T024-T027
- T040-T050 (validation) depend on all implementation tasks

**Estimated Output**: 50 numbered, ordered tasks in tasks.md

**IMPORTANT**: This phase is executed by the /tasks command, NOT by /plan

## Phase 3+: Future Implementation
*These phases are beyond the scope of the /plan command*

**Phase 3**: Task execution (/tasks command creates tasks.md)  
**Phase 4**: Implementation (execute tasks.md following constitutional principles)  
**Phase 5**: Validation (run tests, execute quickstart.md, performance validation)

## Complexity Tracking
*Fill ONLY if Constitution Check has violations that must be justified*

**No constitutional violations detected.** 

All constitutional principles (P1-P5) are satisfied:
- P1: Vanilla JavaScript maintained, edit-reload preserved
- P2: Three-tier progressive enhancement intact
- P3: Local-first AI processing only
- P4: Each tier provides complete value
- P5: Knowledge transformation enabled with source traceability

No complexity deviations requiring justification.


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
- [ ] Complexity deviations documented (N/A - no violations)

---
*Based on Constitution v3.0.0 - See `/memory/constitution.md`*
