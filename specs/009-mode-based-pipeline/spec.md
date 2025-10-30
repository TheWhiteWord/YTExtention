# Feature Specification: Mode-Based Pipeline Architecture

**Feature Branch**: `009-mode-based-pipeline`  
**Created**: 2025-10-30  
**Status**: Draft  
**Input**: User description: "Mode-Based Pipeline Architecture"

> 📖 **Detailed Reference**: For comprehensive technical designs, implementation examples, and architecture diagrams, see [Mode-Based Pipeline Architecture.md](./Mode-Based Pipeline Architecture.md)

> 💡 **Key Insight**: This specification translates the technical architecture into business requirements. Refer to the architecture document for the "how" behind each "what" described here.

## Execution Flow (main)
```
1. Parse user description from Input
   → Feature: Mode-Based Pipeline Architecture
2. Extract key concepts from description
   → Identified: mode system (Chat Mode, Agent Mode), pipeline architecture, 
     single LLM model, deterministic workflows, progress visibility
3. For each unclear aspect:
   → No critical ambiguities - architecture document is comprehensive
4. Fill User Scenarios & Testing section
   → User flows defined for both modes
5. Generate Functional Requirements
   → All requirements testable and derived from architecture doc
6. Identify Key Entities
   → Pipelines, modes, studies, context
7. Run Review Checklist
   → All checks pass
8. Return: SUCCESS (spec ready for planning)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

---

## User Scenarios & Testing

### Primary User Story

> 📖 **See Also**: [Mode System](./Mode-Based Pipeline Architecture.md#mode-system) for detailed operation examples and command syntax

**Chat Mode User Journey:**
A user wants to have a conversational interaction with their video library. They ask a question, the system finds relevant videos, and the user can attach those videos as context for follow-up questions. The user can also perform quick operations like tagging videos, adding them to collections, or saving the conversation as a study document.

**Agent Mode User Journey:**
A user wants to perform structured analysis on their video library. They select an agent command (like `/analyze` or `/timeline`), the system executes a multi-stage pipeline with visible progress updates, and produces a comprehensive study document. The user can see exactly what steps are being performed and adjust depth settings to control thoroughness vs speed.

### Acceptance Scenarios

**Chat Mode - Retrieval & Context:**
> 📖 **Examples**: See [Chat Mode Operations](./Mode-Based Pipeline Architecture.md#available-operations) for detailed interaction examples

1. **Given** a library with 50 videos, **When** user asks "Find videos about neural networks", **Then** system displays 8 relevant video cards with "Add Context" buttons
2. **Given** 2 videos added to context, **When** user asks "How do these relate to backpropagation?", **Then** system responds using the attached video summaries as context
3. **Given** a conversation with 12 messages, **When** user types `/save-study "Understanding AI"`, **Then** system creates a study document with the conversation history

**Chat Mode - CRUD Operations:**
1. **Given** a video in the library, **When** user says "Tag this video as 'tutorial'", **Then** system adds the tag and confirms the action
2. **Given** 3 videos with context attached, **When** user says "Add these to my Learning collection", **Then** system adds all 3 videos to the collection
3. **Given** a video selected from search results, **When** user says "Delete the first one", **Then** system asks for confirmation before deleting

**Agent Mode - Analysis:**
> 📖 **Pipeline Details**: See [Analysis Pipeline](./Mode-Based Pipeline Architecture.md#1-analysis-pipeline-analyze) for stage-by-stage breakdown with timing estimates

1. **Given** a library with relevant videos, **When** user executes `/analyze "machine learning"`, **Then** system shows progress tree with 7 stages and produces a structured analysis study
2. **Given** a specific video selection, **When** user executes `/analyze [video-ids] "reinforcement learning" --depth=deep`, **Then** system performs multi-pass analysis with 30+ LLM calls and produces comprehensive study
3. **Given** a topic query, **When** user executes `/analyze "deep learning" --depth=quick`, **Then** system completes in ~5 seconds with summary-level analysis

**Agent Mode - Connections & Timeline:**
> 📖 **Output Examples**: See [Pipeline Catalog](./Mode-Based Pipeline Architecture.md#pipeline-catalog) for sample outputs from each pipeline

1. **Given** a specific video, **When** user executes `/connections [video-id]`, **Then** system displays connection map grouped by relationship type (prerequisites, follow-ups, similar themes)
2. **Given** a topic area, **When** user executes `/timeline "web development"`, **Then** system produces a learning path with videos ordered by prerequisites and difficulty
3. **Given** a domain query, **When** user executes `/gaps "machine learning"`, **Then** system identifies well-covered topics, partial coverage, and missing concepts

**Agent Mode - Comparison:**
> 📖 **Depth Variants**: See [Comparison Pipeline](./Mode-Based Pipeline Architecture.md#2-comparison-pipeline-compare) for quick/standard/deep depth differences

1. **Given** 3 selected videos, **When** user executes `/compare [video-ids] "neural networks"`, **Then** system analyzes how each video approaches the topic and highlights differences/similarities
2. **Given** multiple videos with different perspectives, **When** user executes `/compare [video-ids] "learning algorithms" --depth=deep`, **Then** system performs multi-dimensional comparison (arguments, methodology, evidence, conclusions)

### Edge Cases

**Chat Mode:**
- What happens when user tries to tag a video that doesn't exist in the library?
  → System responds with error message: "Video not found in library"
- What happens when user attaches 10+ videos to context?
  → System accepts but may warn about token limits affecting response quality
- What happens when user tries to save a conversation with no messages?
  → System responds: "Conversation is empty - nothing to save"

**Agent Mode:**
- What happens when user executes `/analyze` with a topic that has no relevant videos?
  → System returns: "No videos found for topic. Try broadening your search terms."
- What happens when user executes `/timeline` but videos have no detectable prerequisites?
  → System groups by difficulty only and notes: "No sequential dependencies detected"
- What happens when user executes `/connections` on a video with no similar content in library?
  → System returns: "No strong connections found. This video may be unique in your library."
- What happens when pipeline fails mid-execution (e.g., network error)?
  → Progress tree shows error state with details, allows retry from failed step

**Mode Switching:**
- What happens when user switches modes mid-operation?
  → Chat Mode: conversation preserved; Agent Mode: current pipeline cancelled with warning

---

## Requirements

### Functional Requirements

**Mode System:**
> 📖 **Architecture**: See [Architecture Overview](./Mode-Based Pipeline Architecture.md#architecture-overview) for component hierarchy and flow diagrams

- **FR-001**: System MUST provide two distinct interaction modes: Chat Mode and Agent Mode
- **FR-002**: Users MUST be able to switch between modes via toggle button in UI
- **FR-003**: System MUST persist user's mode preference across sessions
- **FR-004**: System MUST display mode-specific UI when mode is selected

**Chat Mode - Retrieval:**
> 📖 **UI Design**: See [Chat Mode UI](./Mode-Based Pipeline Architecture.md#chat-mode-ui) for command palette and context bar designs

- **FR-005**: System MUST detect retrieval intent from natural language queries
- **FR-006**: System MUST search both videos and studies based on user query
- **FR-007**: System MUST display search results as interactive cards with "Add Context" buttons
- **FR-008**: Users MUST be able to attach multiple videos/studies to conversation context
- **FR-009**: System MUST display attached context in a visible context bar
- **FR-010**: Users MUST be able to clear attached context at any time

**Chat Mode - CRUD Operations:**
- **FR-011**: System MUST support natural language commands for tagging videos
- **FR-012**: System MUST support natural language commands for adding videos to collections
- **FR-013**: System MUST support natural language commands for updating video notes
- **FR-014**: System MUST support natural language commands for deleting videos
- **FR-015**: System MUST confirm destructive operations (delete) before executing
- **FR-016**: System MUST apply CRUD operations to videos in attached context when specified

**Chat Mode - Conversation:**
- **FR-017**: System MUST provide conversational responses with token-by-token streaming
- **FR-018**: System MUST use attached context when generating responses
- **FR-019**: Users MUST be able to save conversations as study documents
- **FR-020**: System MUST support chat commands via `/` prefix (e.g., `/context`, `/save-study`, `/help`)

**Agent Mode - Command Execution:**
> 📖 **Command Reference**: See [Agent Mode Commands](./Mode-Based Pipeline Architecture.md#available-commands) for complete command syntax and options

- **FR-021**: System MUST support `/analyze [topic]` command for auto-retrieved analysis
- **FR-022**: System MUST support `/analyze [video-ids] [topic]` command for specific video analysis
- **FR-023**: System MUST support `/compare [video-ids] [topic]` command for comparative analysis
- **FR-024**: System MUST support `/connections [video-id]` command for relationship discovery
- **FR-025**: System MUST support `/timeline [topic]` command for learning path generation
- **FR-026**: System MUST support `/gaps [domain]` command for knowledge gap analysis

**Agent Mode - Depth Control:**
- **FR-027**: All analysis commands MUST support optional `--depth` parameter with values: quick, standard, deep
- **FR-028**: System MUST default to standard depth when no depth parameter is provided
- **FR-029**: Quick depth MUST complete in ~5 seconds with summary-level analysis
- **FR-030**: Standard depth MUST complete in ~10 seconds with section-level analysis
- **FR-031**: Deep depth MUST complete in ~20 seconds with chunk-level multi-pass analysis

**Agent Mode - Progress Visibility:**
> 📖 **UI Example**: See [Progress Tree UI](./Mode-Based Pipeline Architecture.md#2-progress-tree) for visual design and real-time update patterns

- **FR-032**: System MUST display real-time progress tree during pipeline execution
- **FR-033**: Progress tree MUST show completed steps with checkmarks
- **FR-034**: Progress tree MUST show in-progress steps with spinner and percentage
- **FR-035**: Progress tree MUST show pending steps with gray indicator
- **FR-036**: Progress tree MUST show step details (e.g., "Found 10 videos", "Identified 4 themes")
- **FR-037**: System MUST display elapsed time during pipeline execution

**Agent Mode - Result Handling:**
- **FR-038**: System MUST display result viewer with study preview after pipeline completion
- **FR-039**: Users MUST be able to view full study document in study viewer
- **FR-040**: Users MUST be able to save pipeline results as named study documents
- **FR-041**: System MUST show study metadata (sources, chunk count, themes, execution time)

**Context Selection (Shared):**
> 📖 **Modal Design**: See [ContextSelector Modal](./Mode-Based Pipeline Architecture.md#contextselector-modal-shared) for complete UI mockup and usage patterns

- **FR-042**: System MUST provide unified context selector modal for both modes
- **FR-043**: Context selector MUST support search across videos and studies
- **FR-044**: Context selector MUST allow filtering by type (videos only, studies only, both)
- **FR-045**: Context selector MUST show relevance scores for search results
- **FR-046**: Context selector MUST show selected items with checkmarks
- **FR-047**: Context selector MUST allow clearing all selections
- **FR-048**: Context selector MUST finalize selection with "Continue" button

**Pipeline Architecture:**
> 📖 **Design Philosophy**: See [Core Philosophy](./Mode-Based Pipeline Architecture.md#core-philosophy) for rationale behind pipeline approach vs runtime tool-calling

- **FR-049**: System MUST execute deterministic pipelines with fixed stages (no runtime tool selection)
- **FR-050**: System MUST use single LLM model for all operations (no tier management)
- **FR-051**: System MUST parallelize independent LLM calls within pipelines
- **FR-052**: System MUST cache embeddings to avoid recomputation
- **FR-053**: System MUST handle pipeline failures gracefully with error messages and retry options

**Analysis Pipeline Stages:**
> 📖 **Stage Breakdown**: See [Analysis Pipeline](./Mode-Based Pipeline Architecture.md#1-analysis-pipeline-analyze) for detailed stage flows at each depth level (quick/standard/deep)

- **FR-054**: Analysis pipeline MUST perform broad retrieval at summary level
- **FR-055**: Analysis pipeline MUST perform LLM-based relevance filtering
- **FR-056**: Analysis pipeline MUST perform focused retrieval at section level with query refinement
- **FR-057**: Deep analysis MUST perform additional chunk-level retrieval with validation
- **FR-058**: Deep analysis MUST perform multi-pass synthesis (theme organization → theme analysis → final synthesis)

**Comparison Pipeline Stages:**
- **FR-059**: Comparison pipeline MUST extract relevant sections from each specified video
- **FR-060**: Comparison pipeline MUST perform individual analysis for each video's perspective
- **FR-061**: Comparison pipeline MUST synthesize comparative analysis highlighting similarities and differences
- **FR-062**: Deep comparison MUST perform multi-dimensional analysis (arguments, methodology, evidence, conclusions)

**Connections Pipeline:**
> 📖 **Strategy Details**: See [Connections Pipeline](./Mode-Based Pipeline Architecture.md#3-connections-pipeline-connections) for rule-based strategies and example output format

- **FR-063**: Connections pipeline MUST use rule-based heuristics (no embeddings) for relationship discovery
- **FR-064**: System MUST identify connection types: prerequisites, follow-ups, similar themes, same author, complementary
- **FR-065**: System MUST provide confidence scores for each connection
- **FR-066**: System MUST provide explanations for why connections were identified

**Timeline Pipeline Stages:**
> 📖 **Graph Algorithms**: See [Timeline Pipeline](./Mode-Based Pipeline Architecture.md#4-timeline-pipeline-timeline) for dependency graph construction and topological sort approach

- **FR-067**: Timeline pipeline MUST perform semantic retrieval to find all relevant videos
- **FR-068**: Timeline pipeline MUST build dependency graph using prerequisite relationships
- **FR-069**: Timeline pipeline MUST perform topological sort respecting prerequisites
- **FR-070**: Timeline pipeline MUST group videos by difficulty level (foundational, core, advanced)
- **FR-071**: Timeline pipeline MUST format output as structured learning path study

**Gap Analysis Pipeline Stages:**
> 📖 **Coverage Analysis**: See [Gap Analysis Pipeline](./Mode-Based Pipeline Architecture.md#5-gap-analysis-pipeline-gaps) for concept extraction and coverage comparison methodology

- **FR-072**: Gap analysis pipeline MUST find all videos relevant to specified domain
- **FR-073**: Gap analysis pipeline MUST extract key concepts from video summaries
- **FR-074**: Gap analysis pipeline MUST analyze coverage compared to typical domain curriculum
- **FR-075**: Gap analysis pipeline MUST categorize concepts as well-covered, partially-covered, or missing
- **FR-076**: Gap analysis pipeline MUST provide recommendations for addressing gaps

**Study Creation:**
- **FR-077**: System MUST format pipeline results as markdown study documents
- **FR-078**: Study documents MUST include metadata (sources, execution time, parameters)
- **FR-079**: Study documents MUST include citations with video titles and timestamps
- **FR-080**: Saved studies MUST be searchable via context selector

**Error Handling:**
- **FR-081**: System MUST display user-friendly error messages when operations fail
- **FR-082**: System MUST handle LLM unavailability with clear status messages
- **FR-083**: System MUST handle database errors without losing user input
- **FR-084**: System MUST provide error recovery options (retry, cancel, report)

### Key Entities

> 📖 **Implementation Guide**: See [Service Layer Architecture](./Mode-Based Pipeline Architecture.md#service-layer-architecture) and [Implementation Roadmap](./Mode-Based Pipeline Architecture.md#implementation-roadmap) for technical implementation details

- **Mode**: Represents interaction paradigm (Chat Mode or Agent Mode)
  - Attributes: name, UI configuration, available operations
  - Relationships: contains multiple pipelines or operations

- **Pipeline**: Represents deterministic workflow for structured tasks
  - Attributes: name, stages, depth variants, execution parameters
  - Relationships: belongs to Agent Mode, produces Study
  - Types: Analysis, Comparison, Connections, Timeline, Gap Analysis

- **Study**: Represents saved analysis or conversation document
  - Attributes: title, content (markdown), sources (video references), metadata (themes, chunk count, execution time), creation date
  - Relationships: created by Pipeline or Chat conversation, searchable via Context Selector

- **Context**: Represents attached information for Chat Mode interactions
  - Attributes: attached items (videos/studies), summaries, timestamps
  - Relationships: attached to conversation, can include multiple Videos or Studies

- **Pipeline Stage**: Represents individual step within pipeline execution
  - Attributes: name, status (pending/in-progress/completed/failed), progress percentage, details
  - Relationships: belongs to Pipeline, executes sequentially or in parallel

- **Connection**: Represents relationship between videos
  - Attributes: source video, target video, connection type (prerequisite/follow-up/similar/complementary), confidence score, explanation
  - Relationships: links two Videos, discovered by Connections Pipeline

- **Learning Path**: Represents ordered sequence of videos for topic mastery
  - Attributes: topic, ordered videos, difficulty groupings (foundational/core/advanced), prerequisite relationships
  - Relationships: contains multiple Videos in specific order, created by Timeline Pipeline

- **Knowledge Gap**: Represents identified missing or weak areas in library
  - Attributes: domain, well-covered concepts, partially-covered concepts, missing concepts, recommendations
  - Relationships: analyzed from multiple Videos, created by Gap Analysis Pipeline

---

## Review & Acceptance Checklist

### Content Quality
- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

### Requirement Completeness
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous  
- [x] Success criteria are measurable
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

---

## Execution Status

- [x] User description parsed
- [x] Key concepts extracted
- [x] Ambiguities marked
- [x] User scenarios defined
- [x] Requirements generated
- [x] Entities identified
- [x] Review checklist passed

---

## Success Criteria

> 📖 **Complete Criteria**: See [Success Criteria](./Mode-Based Pipeline Architecture.md#success-criteria) in architecture document for full list of architecture, UX, and technical goals

### User Experience Metrics
- Users can complete retrieval + context attachment in Chat Mode within 3 clicks
- Agent Mode pipelines show progress updates within 1 second of stage transitions
- Standard depth analysis completes within 10 seconds for typical queries
- Mode switching preserves user state (context, history) appropriately

### System Performance Metrics
- Chat Mode responses begin streaming within 2 seconds
- Agent Mode pipelines parallelize independent LLM calls (measured by total time < sum of call times)
- Context selector search returns results within 1 second for libraries with 100+ videos
- Pipeline progress tree updates reflect actual execution state with <500ms latency

### Architecture Simplification Metrics
- Reduction in service layer files from baseline
- Single LLM model handles all operations (no tier switching)
- Pipeline execution paths are deterministic (same inputs → same stages)
- Error messages are user-actionable (not technical stack traces)

### Feature Completeness Metrics
- All 10 chat operations supported (retrieval, CRUD, exploration, conversation, save study, and 5 commands)
- All 6 agent commands functional (/analyze, /compare, /connections, /timeline, /gaps, with depth variants)
- Studies created from both modes are searchable and viewable
- Connection pipeline identifies all 5 relationship types with explanations
