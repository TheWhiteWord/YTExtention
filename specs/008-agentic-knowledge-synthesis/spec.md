# Feature Specification: Agentic Knowledge Synthesis System

**Feature Branch**: `008-agentic-knowledge-synthesis`  
**Created**: 2025-10-28  
**Status**: Draft  
**Input**: User description: "Agentic Knowledge Synthesis System - Transform YouTube extension into knowledge synthesis engine with multi-level embeddings, tool-calling research agent, and study document management"

## Execution Flow (main)
```
1. Parse user description from Input
   → Extracted: Transform chat extension into knowledge synthesis engine
2. Extract key concepts from description
   → Identified: multi-level embeddings, tool-calling agent, study documents, semantic search
3. For each unclear aspect:
   → Marked 7 clarification points (section chunking, tool parallelization, model tiers, etc.)
4. Fill User Scenarios & Testing section
   → Primary user: Philosophy student managing 50+ hours of content
5. Generate Functional Requirements
   → 25 functional requirements across retrieval, synthesis, storage, and UX
6. Identify Key Entities
   → VideoEntry (extended), TranscriptChunk, Study, ToolExecution
7. Run Review Checklist
   → WARN: 7 [NEEDS CLARIFICATION] markers remain
   → Note: Some tech details included (IndexedDB, Ollama) per project constraints
8. Return: SUCCESS (spec ready for planning with clarifications needed)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

**Note**: This spec includes some technical constraints (IndexedDB, Ollama, Vanilla JS) because the project has explicit architectural requirements that cannot be changed.

---

## Problem Statement

### Current Pain Points
Users of the YouTube video collection extension face three critical limitations:

1. **Information Loss at Scale**: When videos contain long-form content (15,000+ characters), only the first 8,000 characters are searchable. Critical insights appearing later in the content are invisible to search, causing users to miss important information they've already saved.

2. **Shallow Retrieval Results**: When users ask questions, they receive vague answers like "Source 1 discusses power dynamics" without specific facts, timestamps, or verbatim quotes. The system can find relevant videos but cannot pinpoint exact moments or statements within them.

3. **No Knowledge Capture**: Users gain insights during conversations (e.g., discovering connections between videos about gerontocracy and civilizational decline) but cannot save these syntheses. Each session starts fresh, forcing users to rebuild their understanding repeatedly.

### Impact on Users
A philosophy student watching 50+ hours/month of content about society, power, and human nature currently must:
- Manually rewatch videos to find specific timestamps after vague search results
- Take notes in separate documents, losing connection to source videos
- Rebuild mental models of concept relationships in each session
- Cannot compare perspectives across multiple videos systematically

### Desired Outcome
Transform the extension from a "find which video discussed X" tool into a knowledge synthesis engine that:
- Retrieves precise quotes with timestamps from anywhere in saved content
- Synthesizes understanding across multiple videos automatically
- Captures and persists user insights as structured study documents
- Adapts retrieval depth automatically based on query complexity

---

## User Scenarios & Testing *(mandatory)*

### Primary User Story: Alex the Philosophy Student

**Background**: Alex watches philosophical content (Jordan Peterson, Academy of Ideas, contrapoints) about society, power, and human nature. Has accumulated 100+ videos over 6 months but struggles to keep track of interconnected ideas.

**Current Workflow Pain**:
1. Watches video about gerontocracy (rule by elderly)
2. Asks extension: "What is gerontocracy?"
3. Gets vague answer: "Source 3 discusses elderly control"
4. Manually scrubs through 45-minute video to find the 2-minute explanation
5. Takes notes in separate Google Doc
6. Weeks later, cannot remember which videos connected gerontocracy to civilizational decline
7. Rebuilds mental model from scratch

**Desired Workflow**:
1. Asks: "What is gerontocracy?"
2. Gets: "Gerontocracy means rule by the elderly (Source 3, timestamp 14:30). The speaker argues elderly control society through property ownership and stock holdings, exploiting youth as labor."
3. Asks: "How does this relate to civilizational decline?"
4. Gets: "Gerontocracy emerges in Spangler's 'megacity' phase (Source 2, 18:32) because elderly accumulate power as civilizations become abstract and detached from reality. The speaker predicts collapse within 40-50 years when pension systems fail."
5. Asks: "Create a study document synthesizing these ideas"
6. Receives: Markdown document titled "Gerontocracy and Decline.md" with framework comparison, precise citations, and timestamps
7. Two weeks later: Opens study, asks "Add section on economic financialization"
8. Study expands with new analysis and sources automatically

### Acceptance Scenarios

#### Scenario 1: Adaptive Retrieval Depth
1. **Given** user has 100 videos saved with full content indexed at multiple levels  
   **When** user asks "What videos discuss society collapse?"  
   **Then** system searches summary-level only (fast, <3 seconds) and returns list of 5 relevant video titles

2. **Given** user asks follow-up "What is gerontocracy?"  
   **When** system detects factual question requiring precision  
   **Then** system searches section-level embeddings and returns definition with timestamp (8-10 seconds)

3. **Given** user asks "Compare power theories across all videos"  
   **When** system detects synthesis request  
   **Then** system executes multi-step retrieval (summaries → sections → transcript chunks) and compares perspectives with specific quotes and timestamps (25-30 seconds)

#### Scenario 2: Study Document Creation and Iteration
1. **Given** user completes complex synthesis query about power dynamics  
   **When** user requests "Create study document"  
   **Then** system generates markdown document with title, comparison framework, citations with timestamps, source links, and saves to Studies collection

3. **Given** user has existing study "Power Dynamics.md" (version 1)  
   **When** user watches 3 new videos and asks "Add section on economic decline to Power Dynamics study"  
   **Then** system retrieves relevant chunks from new videos, generates new section with citations, appends to existing study, increments version to 2, and tracks change history

3. **Given** user views Studies tab in sidepanel  
   **When** user selects a study  
   **Then** system opens the study in a new browser tab for detailed viewing/editing with full markdown rendering, clickable YouTube source links, and export button

#### Scenario 3: Tool-Calling Agent Orchestration
1. **Given** user asks complex research question "How do videos discuss the relationship between gerontocracy and economic systems?"  
   **When** agent classifies query as requiring multi-step synthesis  
   **Then** agent executes sequence:
   - Tool 1: `semantic_search("gerontocracy + economics", topK=8)` → Returns 8 video IDs
   - Tool 2: `get_detailed_chunks(videoIds=[8 IDs], topic="economic power elderly", topK=15)` → Returns 15 chunks with timestamps
   - Tool 3: `compare_perspectives(topic="elder economic control", videoIds=[8 IDs])` → Returns framework comparison
   - Final response synthesizes findings with specific quotes and timestamps

### Edge Cases

**What happens when video content is too long for single embedding?**
- System chunks content into sections (target 2000 chars each) using semantic boundaries
- Each section gets independent embedding
- User queries can retrieve from any section, not just first 8000 characters

**How does system handle queries when high-capability model (Depth 3) is unavailable?**
- System detects model availability before query classification
- Falls back to Depth 2 (medium model) with degraded synthesis quality
- Shows user message: "Using faster model (Depth 2). For best synthesis, ensure qwen3:14B is running."

**What happens when tool execution times out (e.g., Ollama unresponsive)?**
- Agent waits max 30 seconds per tool call
- On timeout, agent continues with partial results
- User sees: "Could not complete detailed transcript search (timeout). Results based on summary search only."

**How does system handle conflicting information across videos?**
- Agent explicitly identifies contradictions in synthesis
- Example: "Source 2 argues gerontocracy is inevitable, while Source 5 claims youth movements can disrupt it. These perspectives conflict on: [specific points]."

**What happens when user tries to append to study that doesn't exist?**
- System searches Studies collection for partial title match
- If no match: "No study found with title 'Power Dynamics'. Available studies: [list]. Would you like to create a new study?"

**How are timestamps handled for videos without transcripts?**
- System retrieves summaries and sections normally (no timestamp data)
- Citations show: "Source 3, section 2" instead of "Source 3, 14:30"
- User receives message: "Video has no transcript. Citations show section numbers instead of timestamps."

---

## Requirements *(mandatory)*

### Functional Requirements

#### Retrieval & Search
- **FR-001**: System MUST support three retrieval depths: (1) summary-level for broad search, (2) section-level for factual queries, (3) transcript chunk-level for precise quotes
- **FR-002**: System MUST automatically classify user queries to select appropriate retrieval depth without user intervention
- **FR-003**: System MUST generate embeddings at multiple levels when videos are saved: full summary, semantic sections (5-10 per video), and transcript chunks (30-second segments)
- **FR-004**: System MUST chunk summaries using heuristic-based rules (paragraph breaks + char limits) with target 2000 characters per section, leveraging existing YouTube chapter data when available
- **FR-005**: System MUST store all embedding vectors in local browser storage without requiring external databases
- **FR-006**: System MUST support similarity search across 100+ videos with <3 second response time for summary-level queries

#### Synthesis & Analysis
- **FR-007**: System MUST enable users to ask questions that compare perspectives across multiple videos (e.g., "Compare how 5 videos discuss power dynamics")
- **FR-008**: System MUST provide specific quotes with timestamps in answers, not vague summaries
- **FR-009**: System MUST identify contradictions when videos present conflicting viewpoints
- **FR-010**: System MUST attribute every claim to specific source videos with section numbers or timestamps
- **FR-011**: System MUST execute multi-step tool sequences to answer complex queries (search → extract → compare → synthesize)

#### Study Document Management
- **FR-012**: Users MUST be able to create new study documents with markdown formatting
- **FR-013**: Users MUST be able to append content to existing study documents via conversational requests (e.g., "Add section on X to Y study")
- **FR-014**: System MUST automatically link study documents to source videos with clickable YouTube URLs
- **FR-015**: System MUST track version history for each study document (version number, timestamp, operation type)
- **FR-016**: Users MUST be able to view all studies in sidepanel with search and filter capabilities
- **FR-017**: Users MUST be able to export study documents as downloadable markdown (.md) files
- **FR-018**: System MUST track which videos contributed to each study for provenance

#### Agent & Tool Orchestration
- **FR-019**: System MUST provide research agent with tool-calling capability to execute predefined tools
- **FR-020**: Agent MUST explain its reasoning to users (e.g., "I searched X, found Y, now extracting Z")
- **FR-021**: System MUST handle tool execution failures gracefully with fallback strategies
- **FR-022**: System MUST log all tool executions for debugging and transparency

#### Performance & Models
- **FR-023**: System MUST use tiered model architecture (Depth 1: Qwen3:4B <3s, Depth 2: qwen3:8B <10s, Depth 3: qwen3:14B <30s) with model-task assignment based on performance testing
- **FR-024**: System MUST display to user which model tier is currently active (transparency)
- **FR-025**: Users MUST be able to request "Power Mode" on a per-query basis to force highest-capability model (Depth 3: 14B) for specific queries
- **FR-026**: System MUST open study documents in new browser tabs for detailed viewing and editing, while keeping the side panel available for chat and library management

### Non-Functional Requirements

#### Performance Targets
- **NFR-001**: Simple queries (Depth 1) MUST complete in <3 seconds end-to-end
- **NFR-002**: Factual queries (Depth 2) MUST complete in <10 seconds
- **NFR-003**: Complex synthesis (Depth 3) MUST complete in <30 seconds
- **NFR-004**: Video save operation with multi-level embedding generation MUST complete in <2 minutes
- **NFR-005**: Model loading (Depth 2/3) MUST complete in <15 seconds

#### Storage Constraints
- **NFR-006**: Total browser storage for 100 videos (all embedding levels) MUST remain under 50MB
- **NFR-007**: Study documents MUST use <10MB for 100 studies
- **NFR-008**: System MUST remain functional when storage approaches browser limits (graceful degradation)

#### Hardware Constraints
- **NFR-016**: System MUST operate within 16GB VRAM constraint using quantized Ollama models
- **NFR-017**: Parallelization strategy MUST be optimized based on VRAM availability and model memory footprint

#### Reliability
- **NFR-009**: When Depth 3 model unavailable, system MUST automatically fall back to Depth 2 with user notification
- **NFR-010**: When tool execution times out, agent MUST continue with partial results rather than failing completely
- **NFR-011**: When browser storage fails, system MUST retry with exponential backoff
- **NFR-012**: When local AI service (Ollama) is offline, system MUST display actionable error message with recovery instructions

#### Usability
- **NFR-013**: Users MUST see real-time progress feedback during multi-step tool execution (e.g., "Searching 10 videos... Extracting chunks...")
- **NFR-014**: Error messages MUST be human-readable and actionable (e.g., "Ollama isn't running. Start it with: ollama serve")
- **NFR-015**: Study documents MUST render markdown formatting correctly in sidepanel viewer
- **NFR-018**: Study viewer in new tab MUST provide full-screen editing space without impacting side panel performance or layout

### Key Entities *(data structures involved)*

#### VideoEntry (Extended)
- Represents a saved YouTube video with enhanced search capabilities
- **Key attributes**: YouTube ID, title, channel, description, summary text, full summary embedding (Level 1)
- **New attributes**: Semantic sections array (each with text, embedding, section title, character range), transcript chunks reference
- **Relationships**: One video has many sections, one video has many transcript chunks, one video can appear in many studies

#### TranscriptChunk (Extended)
- Represents 30-second segment of video transcript
- **Key attributes**: Video ID, chunk number, transcript text, start timestamp, end timestamp
- **New attributes**: Embedding vector for chunk
- **Relationships**: Many chunks belong to one video

#### Study
- Represents user-created knowledge synthesis document
- **Key attributes**: Unique ID, title, markdown content, creation date, last modified date, version number
- **Relationships**: One study references many source videos, one study has many version history entries
- **Capabilities**: Can be viewed, edited (appended to), exported as markdown file, tagged for organization

#### ToolExecution
- Represents a single tool call made by research agent
- **Key attributes**: Tool name, input parameters, output result, execution timestamp, duration, success/failure status
- **Purpose**: Debugging and transparency (user can see agent's reasoning process)
- **Relationships**: Many executions belong to one query session

#### StudyVersionHistory
- Represents changelog entry for study document
- **Key attributes**: Timestamp, operation type (create/append/edit), content length change, videos added in this version
- **Purpose**: Allows users to track how their understanding evolved over time

---

## Open Questions & Clarifications Needed

### High Priority (✅ Resolved)
1. **✅ Semantic chunking implementation** - Use heuristic-based rules (paragraph breaks + char limits) for speed and simplicity. Leverage existing YouTube chapter data when available to aid chunking decisions. (check against existing summarization methods for consistency)

2. **✅ Tool-calling model selection** - Do not make assumptions about model capabilities. Test with real available models (considering settings like thinking mode, temperature) to find most efficient solution that delivers good accuracy.

3. **✅ Section title generation** - Auto-generate titles using LLM analysis for precision, accepting the speed trade-off.

### Medium Priority (✅ Resolved)
4. **✅ Parallel tool execution** - Depends on GPU VRAM impact determined by model selection. System must work within 16GB VRAM using existing quantized Ollama models. Parallelization strategy will be determined after model performance testing.

5. **✅ Manual retrieval depth override** - Fully automatic depth selection only. No manual override commands (like `/deep`) in initial implementation.

6. **✅ Study collaboration model** - Single-user owned. One user creates and edits their own studies. No multi-user collaborative editing.

7. **✅ Power Mode toggle persistence** - Per-query toggle. User must explicitly request "power mode" for each query that needs it. Not session-persistent or permanently saved.

### Low Priority (✅ Resolved)
8. **✅ Depth 2.5 model tier** - No. Use qwen3:14B as Depth 3 model (not 32B). Three-tier architecture: Depth 1 (4B), Depth 2 (7B), Depth 3 (14B).

9. **✅ Export format options** - Markdown (.md) only. No PDF or HTML export in initial implementation.

---

## Review & Acceptance Checklist
*GATE: Automated checks run during main() execution*

### Content Quality
- [x] ~~No implementation details~~ - Exception: Project has explicit tech constraints (IndexedDB, Ollama, Vanilla JS)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders (with tech constraints appendix)
- [x] All mandatory sections completed

### Requirement Completeness
- [x] No [NEEDS CLARIFICATION] markers remain - All 9 clarification points resolved
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable (performance targets, storage limits)
- [x] Scope is clearly bounded (excludes Phase 9 features like graph visualization)
- [x] Dependencies and assumptions identified (Ollama running, browser storage available)

**Status**: ✅ Spec complete and ready for planning phase.

---

## Execution Status
*Updated by main() during processing*

- [x] User description parsed
- [x] Key concepts extracted (embeddings, agents, studies, tools)
- [x] Ambiguities marked and resolved (9 clarification points addressed)
- [x] User scenarios defined (Alex the philosophy student)
- [x] Requirements generated (25 functional + 17 non-functional)
- [x] Entities identified (VideoEntry, Study, ToolExecution, etc.)
- [x] Review checklist executed (all items passed)

**Final Status**: ✅ SUCCESS - Spec fully resolved and ready for `/speckit.plan` phase.

---

## Appendix: Technical Constraints (Project-Specific)

**Note to Planning Team**: This project has explicit technical requirements that cannot be changed:

### Mandatory Stack
- **Language**: Vanilla JavaScript ES6+ (no TypeScript, no build tools)
- **Environment**: Chrome Extension Manifest V3
- **Storage**: IndexedDB (local browser storage)
- **AI**: Local Ollama (no cloud APIs like OpenAI/Anthropic)
- **Architecture**: Service-oriented pattern (existing `services/` folder structure)

### Design Philosophy
- **No backward compatibility required**: Extension is in development, no deployed users exist
- **Clean slate approach**: Can replace database schemas directly without migrations
- **Edit-reload workflow**: No build step (users edit `.js` files, reload extension immediately)
- **Privacy-first**: All AI processing happens locally, no data leaves user's machine

### Model Architecture & Hardware
- **Three-Tier Model System**:
  - **Depth 1**: Qwen3:4B (quantized) - Fast lookups, always loaded (~3GB VRAM)
  - **Depth 2**: qwen3:8B (quantized) - Factual queries, loaded on-demand (~5GB VRAM)
  - **Depth 3**: qwen3:14B (quantized) - Deep synthesis, loaded on-demand (~9GB VRAM)
- **VRAM Constraint**: System must operate within 16GB VRAM total
- **Model Selection**: Performance-tested rather than assumption-based (considering thinking mode, temperature settings)
- **Parallelization**: Strategy determined by VRAM availability and model memory footprint

These constraints are documented in `.github/copilot-instructions.md` and represent non-negotiable project decisions.
