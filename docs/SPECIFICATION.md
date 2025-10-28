# Feature Specification: Agentic Knowledge Synthesis System

## Feature Overview

### What This Feature Does
Transform the YouTube video collection extension from a simple chat-over-videos tool into an **agentic knowledge synthesis engine** that helps users organize philosophical and existential knowledge, discover hidden connections between ideas, and iteratively build structured "study documents" that evolve with their understanding.

### Why It Matters
Users accumulate dozens or hundreds of videos discussing complex, interconnected concepts (e.g., societal collapse, gerontocracy, power dynamics, civilizational cycles). Current systems allow users to:
- ❌ Find "which video talked about gerontocracy" (shallow retrieval)
- ❌ Get vague answers like "Source 1 discusses power" (no specifics)

This feature enables users to:
- ✅ Synthesize knowledge across 10+ videos into coherent frameworks
- ✅ Discover hidden connections ("gerontocracy emerges in megacity phase")
- ✅ Generate and iteratively refine study documents (markdown essays)
- ✅ Expand knowledge by searching YouTube for related content
- ✅ Build a personal knowledge graph of concepts and relationships

**Core Use Case**: A user watching philosophical content about society wants to synthesize their understanding of "power dynamics" across multiple videos, discover how different theories connect, save their synthesis as a study document, and continue expanding it as they watch more videos.

### Success Criteria
1. **Adaptive Retrieval**: System automatically selects appropriate retrieval depth (summary vs. section vs. transcript chunk) based on query complexity
2. **Synthesis Quality**: AI can compare perspectives across 5+ videos, identify contradictions, and extract specific quotes with timestamps
3. **Tool Execution**: Research agent successfully executes multi-step tool sequences (search → extract → compare → save study)
4. **Study Document Management**: Users can create, append to, and export markdown study documents with proper source attribution
5. **Performance**: Simple lookups remain fast (<3s), complex synthesis completes within 30s
6. **Storage Efficiency**: Multi-level embeddings (summary + sections + transcripts) fit within IndexedDB constraints

---

## Problem Statement

### Current Limitations

#### 1. Truncation Loss (8000 char limit)
**Problem**: `EmbeddingService.js` truncates summaries to 8000 characters before embedding generation:
```javascript
const MAX_TEXT_LENGTH = 8000;
if (text.length > MAX_TEXT_LENGTH) {
  text = text.slice(0, MAX_TEXT_LENGTH); // Loses 40-70% of long summaries
}
```

**Impact**: 
- Long-form content (lectures, documentaries) loses critical information
- Only first 8000 chars are searchable; later insights invisible
- No granular retrieval (can't pinpoint specific sections)

**Example**: A 15,000-character summary about societal collapse theories loses all discussion of "gerontocracy" if it appears after character 8000.

#### 2. Shallow RAG Context
**Problem**: `ChatService.askQuestion()` retrieves entire video summaries (3000+ chars each) as context, but AI can only provide vague overviews:

```
User: "What were the 3 key ideas from monotheism?"
AI: "Source 1 discusses monotheism's impact on society."
```

**Root Cause**:
- Summaries are abstractions (already compressed from transcripts)
- AI receives 15K chars of summaries but no precise details
- Context window filled with broad overviews, not specific facts
- No timestamps or verbatim quotes available

#### 3. Single-Model Limitations
**Problem**: Using Qwen3:4B for all tasks limits capability:
- ❌ No tool-calling ability (or untested accuracy)
- ❌ Cannot orchestrate multi-step research
- ❌ Weak at cross-video synthesis
- ❌ Cannot build complex knowledge structures

**Need**: Tiered model architecture where simpler tasks use fast models, complex synthesis uses capable models with tool-calling.

#### 4. No Knowledge Capture
**Problem**: Users have insights during conversations but cannot:
- Save synthesis as persistent documents
- Iterate on understanding over time
- Build concept maps of relationships
- Export knowledge for external use (Obsidian, Notion)

---

## User Stories

### Primary User: "Alex the Philosophy Student"
**Background**: Alex watches 50+ hours/month of philosophical content (Jordan Peterson, Academy of Ideas, contrapoints). Struggles to keep track of interconnected ideas about power, society, and human nature.

**Current Workflow**:
1. Watches video about gerontocracy
2. Asks extension: "What is gerontocracy?"
3. Gets vague answer: "Source 3 discusses elderly control"
4. Manually rewatches video to find specific timestamp
5. Takes notes in separate document
6. Loses track of connections between videos

**Desired Workflow**:
1. Asks: "Explain gerontocracy"
2. Gets: "Gerontocracy means rule by the elderly (Source 3, 14:30). The speaker argues elderly control society through property & stocks, exploiting youth as labor."
3. Asks: "How does this relate to civilizational decline?"
4. Gets: "Gerontocracy emerges in Spangler's 'megacity' phase (Source 2, 18:32) because elderly accumulate power as society abstracts from reality."
5. Asks: "Create a study document synthesizing power theories"
6. Receives: Markdown document with framework comparison, citations, contradictions
7. Continues iterating: "Add section on economic financialization"

---

### User Story 1: Adaptive Retrieval Based on Query Complexity

**As a** user asking questions about my video library  
**I want** the system to automatically adjust retrieval depth (fast summary search vs. deep transcript chunk search)  
**So that** simple lookups are fast and complex questions get comprehensive answers

**Acceptance Criteria**:
- [ ] Query "What videos discuss X?" → Searches summary embeddings only (fast)
- [ ] Query "What is gerontocracy?" → Searches section embeddings for precision
- [ ] Query "Compare power theories across all videos" → Searches transcript chunks for exact quotes
- [ ] Follow-up questions automatically drill into previously discussed videos
- [ ] System logs which retrieval strategy was used (for debugging)

**Example Flows**:
```
# Simple lookup (Depth 1: Summary search)
User: "What videos discuss society collapse?"
System: Searches summary embeddings (5ms)
AI: "I found 3 videos: Secret History #2, #3, #4"

# Factual question (Depth 2: Section search)
User: "What is gerontocracy?"
System: Searches section embeddings (20ms)
AI: "Gerontocracy means rule by the elderly (Source 3, section 4)..."

# Complex synthesis (Depth 3: Transcript chunks + multi-step)
User: "Compare how videos discuss power"
System: 
  1. Search summaries → Top 10 videos
  2. Search sections within videos → 25 relevant sections
  3. Extract transcript chunks → 15 precise quotes
AI: "I found 3 frameworks: 1) Class-based (elite-middle-worker)..."
```

**Note**: Manual depth override (e.g., `/deep` command) is not included in initial implementation - depth selection is fully automatic.

---

### User Story 2: Multi-Level Chunking for Precision Retrieval

**As a** user with long-form video content  
**I want** the system to chunk and embed summaries at multiple levels (summary, sections, transcript)  
**So that** I can retrieve precise quotes with timestamps, not just vague overviews

**Acceptance Criteria**:
- [ ] Videos saved with 3 embedding levels:
  - **Level 1**: Full summary embedding (8K chars, fast broad search)
  - **Level 2**: Section embeddings (2K chars each, 5-10 per video, focused search)
  - **Level 3**: Transcript chunk embeddings (500 chars each, 30-sec segments, precise search)
- [ ] All embeddings stored in IndexedDB with proper schema versioning
- [ ] Retrieval can query any level independently or hierarchically
- [ ] Transcript chunks include timestamps for citation
- [ ] Section boundaries determined by semantic coherence (not arbitrary splits)

**Data Model**:
```javascript
// VideoEntry (existing, extended)
{
  youtubeId: 'abc123',
  summary: '15000 chars...',
  embedding: Float32Array[768], // Level 1: Full summary (truncated to 8K)
  sections: [                   // Level 2: NEW
    {
      sectionNumber: 0,
      sectionTitle: 'Introduction',
      text: '2000 chars...',
      embedding: Float32Array[768],
      startChar: 0,
      endChar: 2000
    },
    // ... 5-10 sections per video
  ]
}

// TranscriptChunk (existing, add embedding field)
{
  videoId: 'abc123',
  chunkNumber: 0,
  transcriptText: '500 chars...',
  embedding: Float32Array[768],  // Level 3: NEW
  startTimestamp: 0,
  endTimestamp: 30
}
```

**Semantic Section Chunking**:
- Use heuristic-based rules (paragraph breaks + character limits) for speed and simplicity
- Leverage existing YouTube chapter data when available to determine section boundaries
- Target 2000 chars per section (flexible: 1500-2500 allowed)
- Each section gets auto-generated descriptive title using LLM analysis (e.g., "Gerontocracy Definition", "Economic Decline Indicators")
- Avoid mid-sentence splits

**Storage Impact**:
- Current: 1 embedding per video × 768 floats × 100 videos = ~300KB
- Proposed: (1 summary + 7 sections + 40 transcript chunks) × 768 floats × 100 videos = ~14MB
- **Acceptable**: IndexedDB supports 50MB+ per origin

---

### User Story 3: Tool-Calling Research Agent

**As a** user asking complex research questions  
**I want** an AI agent that can orchestrate multi-step tool sequences  
**So that** I can get synthesized answers that compare perspectives, find connections, and generate study documents

**Acceptance Criteria**:
- [ ] Agent classifies query intent (simple lookup vs. synthesis vs. research)
- [ ] Agent can execute tool sequences:
  - `semantic_search` → `get_detailed_chunks` → `compare_perspectives` → `create_study`
- [ ] Tool results passed back to agent for reasoning
- [ ] Agent explains its reasoning: "I searched X, found Y, now extracting Z"
- [ ] Agent handles tool failures gracefully (fallback strategies)
- [ ] Tool execution logged for debugging

**Core Tools** (Phase 8.5 MVP):
```javascript
KNOWLEDGE_TOOLS = {
  // Retrieval tools
  semantic_search: {
    description: "Search video library by semantic similarity",
    parameters: {
      query: "string",
      topK: "number (default: 5)",
      level: "'summary' | 'section' | 'transcript'"
    }
  },
  
  get_detailed_chunks: {
    description: "Get precise transcript chunks for specific videos/topic",
    parameters: {
      videoIds: "string[]",
      topic: "string",
      topK: "number"
    }
  },
  
  compare_perspectives: {
    description: "Compare how different videos discuss same topic",
    parameters: {
      topic: "string",
      videoIds: "string[]",
      aspects: "string[] (optional)"
    }
  },
  
  // Study document tools
  create_study: {
    description: "Create new markdown study document",
    parameters: {
      title: "string",
      content: "string (markdown)",
      sourceVideoIds: "string[]",
      tags: "string[]"
    }
  },
  
  append_to_study: {
    description: "Append content to existing study",
    parameters: {
      studyId: "string",
      content: "string (markdown)",
      sourceVideoIds: "string[]"
    }
  }
}
```

**Example Tool Sequence**:
```
User: "Compare power theories across all videos and create study"

Agent reasoning:
1. "This requires cross-video synthesis, not simple lookup"
2. Tool: semantic_search("power dynamics", topK=10, level="summary")
   → Returns: 10 video IDs
3. Tool: get_detailed_chunks(videoIds=[...], topic="power structures", topK=20)
   → Returns: 20 chunks with timestamps
4. Tool: compare_perspectives(topic="power", videoIds=[...])
   → Returns: Framework comparison
5. Tool: create_study(title="Power Dynamics Synthesis", content="...", ...)
   → Returns: Study ID

Agent response: "I analyzed 10 videos and identified 3 frameworks...
I've created a study document: 'Power Dynamics Synthesis' with 
detailed comparisons and citations. Would you like to explore
contradictions or search YouTube for more perspectives?"
```

**Note**: Tool execution strategy (sequential vs. parallel) will be determined based on VRAM availability and model memory footprint during performance testing. System must operate within 16GB VRAM constraint using quantized Ollama models.

---

### User Story 4: Study Document Management

**As a** user building knowledge over time  
**I want** to create, iterate, and organize study documents  
**So that** I can capture my synthesis and evolve my understanding

**Acceptance Criteria**:
- [ ] Create study documents with markdown formatting
- [ ] Studies automatically link to source videos (with clickable YouTube URLs)
- [ ] Append to existing studies ("Add section on economic decline")
- [ ] View all studies in sidepanel with search/filter
- [ ] Export studies to markdown files (download)
- [ ] Studies track version history (who changed what, when)
- [ ] Studies can be tagged and categorized

**Data Model**:
```javascript
class Study {
  studyId: string;          // UUID
  title: string;            // "Power Dynamics Synthesis"
  content: string;          // Markdown text
  sourceVideoIds: string[]; // Videos cited
  tags: string[];           // ["philosophy", "society"]
  createdDate: number;      // Timestamp
  lastModified: number;
  version: number;          // Increments on each edit
  changeHistory: [          // Track iterations
    {
      timestamp: number,
      operation: 'create' | 'append' | 'edit',
      contentLength: number,
      videosAdded: string[]
    }
  ]
}
```

**UI Components**:
- **Studies Tab** in sidepanel (next to Chat, Videos)
- **Study Card**: Title, excerpt, source count, last modified
- **Study Viewer**: Full markdown rendering with source links
- **Edit Button**: Opens study in edit mode (append/modify)
- **Export Button**: Downloads `.md` file

**Markdown Format** (exported):
```markdown
# Power Dynamics Synthesis

*Created: 2025-10-15*
*Last Modified: 2025-10-20*
*Version: 3*

## Sources

- [Secret History #2: How Societies Collapse](https://youtube.com/watch?v=...)
- [Secret History #3: Death by Gerontocracy](https://youtube.com/watch?v=...)

---

## Framework Comparison

### 1. Class-Based Power (Videos #2, #3)

Power flows through finance-intelligence-religion nexus...

> "The elite use middle class as rent seekers" (Source 2, 28:15)

### 2. Generational Power (Video #3)

Elderly control via property & stocks...

> "Gerontocracy uses young people for prisons and wars" (32:40)

## Key Connections

Gerontocracy emerges in megacity phase because elderly accumulate
power as society abstracts from reality (Source 2, 18:32).
```

**Note**: Studies are single-user owned. One user creates and edits their own studies. Multi-user collaborative editing is not included in initial implementation.

---

### User Story 5: Tiered Model Architecture

**As a** user with limited compute resources  
**I want** the system to use lightweight models for simple tasks and powerful models only when needed  
**So that** I get fast responses for common queries while maintaining synthesis quality

**Acceptance Criteria**:
- [ ] **Depth 1** (Qwen3:4B): Fast lookups, embedding generation, simple Q&A (<3s)
- [ ] **Depth 2** (Qwen2.5:7B): Adaptive retrieval, re-ranking, tool-calling (<10s)
- [ ] **Depth 3** (Qwen2.5:14B): Deep synthesis, study generation, complex tool orchestration (<30s)
- [ ] Models lazy-loaded (only when needed)
- [ ] User can see which model is being used (transparency)
- [ ] User can request "Power Mode" on per-query basis to force Depth 3 for specific queries

**Model Selection Logic**:
```javascript
class AgenticOrchestrator {
  async classifyQuery(userQuery) {
    // Use Depth 1 (4B) to classify intent
    const intent = await this.fastModel.classify(userQuery);
    
    switch(intent) {
      case 'SIMPLE_LOOKUP':
        return 'depth1'; // 4B
      case 'CONCEPTUAL_OVERVIEW':
        return 'depth2'; // 7B
      case 'SYNTHESIS':
      case 'RESEARCH_EXPANSION':
        return 'depth3'; // 14B
    }
  }
}
```

**Note**: Model-task assignments will be determined through performance testing with real available models, considering settings like thinking mode and temperature. Do not make assumptions about model capabilities.

**VRAM Budget** (16GB total available):
- Depth 1 (4B quantized): ~3GB (always loaded)
- Depth 2 (7B quantized): ~5GB (loaded on-demand)
- Depth 3 (14B quantized): ~9GB (loaded on-demand, unloaded after use)
- **Peak**: ~14GB (fits within 16GB VRAM constraint)

**Performance Targets**:
- Depth 1: 50 tokens/sec (instant responses)
- Depth 2: 10-15 tokens/sec (acceptable for retrieval)
- Depth 3: 3-5 tokens/sec (acceptable for synthesis, streamed)

**Note**: Three-tier architecture only (Depth 1: 4B, Depth 2: 7B, Depth 3: 14B). No intermediate Depth 2.5 tier.

---

## Non-Functional Requirements

### Performance
- **Simple Queries**: <3 seconds end-to-end (Depth 1)
- **Retrieval Queries**: <10 seconds (Depth 2)
- **Synthesis Queries**: <30 seconds (Depth 3)
- **Video Save Time**: <2 minutes (including multi-level embedding generation)
- **Model Load Time**: <5 seconds for Depth 2, <15 seconds for Depth 3

### Storage
- **IndexedDB Usage**: <50MB per 100 videos (including all embedding levels)
- **Study Documents**: <10MB per 100 studies (markdown is lightweight)
- **Total Extension Size**: <100MB installed

### Reliability
- **Graceful Degradation**: If Depth 3 model unavailable, fall back to Depth 2
- **Tool Failure Handling**: If tool times out, agent continues with available data
- **IndexedDB Failures**: Automatic retry with exponential backoff
- **Ollama Offline**: Clear error message with recovery instructions

### Usability
- **Transparency**: User sees which model is active ("Thinking with Qwen 7B...")
- **Progress Feedback**: Multi-step tool execution shows progress ("Searching 10 videos... Extracting chunks... Comparing...")
- **Error Messages**: Human-readable, actionable ("Ollama isn't running. Start it with: ollama serve")

### Compatibility
- **Ollama Versions**: Support Ollama 0.11.10+ (embeddings API)
- **Browser Support**: Chrome 120+, Edge 120+ (Manifest V3)
- **Model Compatibility**: Qwen3:4B (Depth 1), Qwen2.5:7B (Depth 2), Qwen2.5:14B (Depth 3)
- **Hardware**: 16GB VRAM minimum for full three-tier capability

---

## Out of Scope (Future Phases)

### Phase 9 Features (Not in Phase 8.5)
- ❌ Knowledge graph visualization (D3.js concept maps)
- ❌ YouTube search and auto-save from chat
- ❌ Spaced repetition flashcards
- ❌ Voice interface (whisper.cpp)
- ❌ Multi-user collaboration on studies
- ❌ Export to Obsidian/Notion APIs
- ❌ Automated concept extraction (building graph automatically)

### Why These Are Out of Scope
- **Focus**: Phase 8.5 establishes foundation (tool-calling, chunking, studies)
- **Complexity**: Knowledge graph requires UI work (D3.js) and graph algorithms
- **Dependencies**: YouTube search requires new Chrome APIs and OAuth
- **Timeline**: 2-3 weeks for Phase 8.5 vs. 2-3 months for full vision

---

## Technical Constraints

### Must Use (Existing Stack)
- **Language**: Vanilla JavaScript ES6+ (no TypeScript, no build tools)
- **Environment**: Chrome Extension Manifest V3
- **Storage**: IndexedDB (via `idb-compat.js` wrapper)
- **AI**: Local Ollama (no cloud APIs)
- **Architecture**: Service-oriented (existing `services/` pattern)

### Must Avoid
- **External APIs**: No OpenAI, Anthropic, Google (privacy concern)
- **npm Build Process**: User must be able to edit-reload instantly
- **Heavy Libraries**: No React, Vue, Angular (vanilla JS only)

---

## Development Philosophy: Clean Slate Over Compatibility

### **CRITICAL**: No Backward Compatibility Required

This extension is **in active development** with no deployed users or production data. Therefore:

**❌ DO NOT implement**:
- Migration scripts for old schema versions
- Wrapper functions to support legacy data formats
- Compatibility layers for deprecated APIs
- Data transformation pipelines for existing entries
- Versioning logic to handle multiple schema generations

**✅ INSTEAD, implement**:
- **Direct schema replacement**: Update IndexedDB schema from v3 → v4 directly, drop old tables if needed
- **Clean slate approach**: Delete existing test data and rebuild with new structure
- **Simple, straightforward code**: Write the ideal implementation without legacy constraints
- **Modern patterns only**: Use latest best practices without worrying about old code

### Rationale

**Current State**:
- Extension not deployed to Chrome Web Store
- No real user data exists (only development test entries)
- Developer (me) is sole user and can easily regenerate test data
- Code is evolving rapidly during feature development

**Consequences of Over-Engineering Backward Compatibility**:
1. **Code bloat**: Migration logic that runs once and never again
2. **Technical debt**: Wrapper functions that obscure actual business logic
3. **Maintenance burden**: Supporting multiple code paths for non-existent legacy users
4. **Slower development**: Extra work for zero user benefit
5. **Reduced clarity**: New contributors confused by "why is this wrapped?"

### Implementation Guidelines

#### ✅ Good: Direct Schema Evolution
```javascript
// Clean implementation
async function setupDatabase(db, oldVersion, newVersion) {
  // Drop old stores completely
  if (db.objectStoreNames.contains('videoEntries')) {
    db.deleteObjectStore('videoEntries');
  }
  
  // Create new schema from scratch
  const videoStore = db.createObjectStore('videoEntries', {
    keyPath: 'youtubeId'
  });
  
  videoStore.createIndex('sections', 'sections', { multiEntry: true });
  // ... clean, modern schema
}
```

#### ❌ Bad: Over-Engineered Migration
```javascript
// Avoid this complexity
async function migrateV3ToV4(db) {
  const oldEntries = await db.getAll('videoEntries');
  
  for (const entry of oldEntries) {
    // Wrap old data in new format
    entry.sections = transformSummaryToSections(entry.summary);
    entry.embedding_v4 = await recomputeEmbedding(entry.summary);
    entry.legacy_embedding = entry.embedding; // Keep old for fallback
    // ... 50 lines of transformation logic
  }
  
  // ... versioning wrapper functions
}
```

#### ✅ Good: Simple Service Refactoring
```javascript
// services/EmbeddingService.js
export class EmbeddingService {
  static async generateMultiLevelEmbeddings(text) {
    // Clean implementation of new behavior
    const sections = await this.chunkText(text);
    return await Promise.all(sections.map(s => this.embed(s)));
  }
}
```

#### ❌ Bad: Compatibility Wrappers
```javascript
// Avoid this
export class EmbeddingServiceV4 extends EmbeddingServiceV3 {
  async generateEmbedding(text, options = {}) {
    if (options.useLegacyMode) {
      return super.generateEmbedding(text); // Old v3 behavior
    }
    
    // New v4 behavior with fallback
    try {
      return await this.generateMultiLevelEmbeddings(text);
    } catch (error) {
      console.warn('Falling back to v3...');
      return super.generateEmbedding(text);
    }
  }
}
```

### When Breaking Changes Are Acceptable

Given development status, these are **acceptable and encouraged**:

1. **Schema changes**: Drop and recreate IndexedDB stores
2. **API changes**: Rename functions, change signatures without deprecation warnings
3. **Data loss**: Test data can be regenerated (real user data doesn't exist yet)
4. **Removed features**: Delete unused code paths immediately
5. **Refactoring**: Rewrite services from scratch if needed for clarity

### Exception: Keep What's Actually Used

**Only preserve existing code if**:
- It's actively used in current workflows (e.g., video save pipeline)
- It's well-tested and works correctly
- Refactoring would add complexity without benefit

**Example**: Keep `ChatService.askQuestion()` because it works, but feel free to completely rewrite its internals for multi-level retrieval.

### Post-Deployment Strategy

**When extension is deployed** (future Phase 10+):
- **Then** add versioning and migrations
- **Then** implement compatibility layers
- **Then** write data transformation scripts

**But not before there are actual users to protect.**

---

### Summary: Favor Simplicity Over Premature Compatibility

- **Current phase**: Active development, no users, evolving architecture
- **Goal**: Clean, maintainable codebase that implements ideal solution
- **Guideline**: Write code as if starting fresh, not maintaining legacy system
- **Result**: Faster development, clearer code, easier onboarding for future contributors

---

## Clarifications & Design Decisions

All design questions have been resolved:

### ✅ Resolved Decisions

1. **Semantic Chunking Strategy**: Use heuristic-based rules (paragraph breaks + char limits) for speed and simplicity. Leverage existing YouTube chapter data when available.

2. **Tool-Calling Model Choice**: Performance-tested approach - do not make assumptions about model capabilities. Test with real available models considering settings like thinking mode and temperature.

3. **Section Title Generation**: Auto-generate titles using LLM analysis for precision (accepting speed trade-off).

4. **Parallel Tool Execution**: Strategy depends on VRAM availability and model memory footprint. System must operate within 16GB VRAM using quantized Ollama models. Determined during performance testing.

5. **Manual Retrieval Override**: Fully automatic depth selection only. No manual `/deep` commands in initial implementation.

6. **Study Collaboration**: Single-user owned. One user creates and edits their own studies. No multi-user collaborative editing.

7. **Depth 2.5 Model**: No. Three-tier architecture only: Depth 1 (4B), Depth 2 (7B), Depth 3 (14B).

8. **Export Format**: Markdown (.md) only. No PDF or HTML export in initial implementation.

9. **Power Mode**: Per-query toggle. User explicitly requests "power mode" for each query that needs it. Not session-persistent or permanently saved.

---

## Success Metrics

### Quantitative
- **Retrieval Precision**: 90%+ of queries return relevant sources (measured by user ratings)
- **Synthesis Quality**: 80%+ of multi-step tool sequences complete successfully
- **Performance**: 95% of Depth 1 queries <3s, 90% of Depth 3 queries <30s
- **Storage Efficiency**: <50MB IndexedDB usage per 100 videos

### Qualitative
- **User Satisfaction**: Users report "I can finally keep track of my ideas"
- **Study Usage**: 50%+ of users create at least 1 study document
- **Tool Adoption**: Users understand and use follow-up questions effectively

### Validation Methods
- **Unit Tests**: Tool execution, chunking logic, model selection
- **Integration Tests**: Full user flows (query → tools → study creation)
- **Performance Tests**: Latency benchmarks for each depth
- **User Testing**: Alex (philosophy student) completes key workflows

---

## Appendix: Example Conversation Flows

### Flow 1: Simple Lookup → Deep Synthesis
```
User: "What videos discuss gerontocracy?"

[Depth 1: Qwen3:4B, Summary search, 2s]
AI: "I found 2 videos:
  - Secret History #3: Death by Gerontocracy
  - Secret History #2: How Societies Collapse (briefly mentions it)"

User: "Tell me more about gerontocracy"

[Depth 2: Qwen2.5:7B, Section search, 8s]
AI: "Gerontocracy means rule by the elderly. The speaker in 
Source 1 argues that elderly people control society through 
property ownership and stock holdings. Young people are 
biologically conditioned to obey elders, making resistance 
difficult. (Source 1, section 4)"

User: "How does this relate to civilizational decline?"

[Depth 3: Qwen2.5:14B, Multi-step research, 25s]
Tools executed:
  1. semantic_search("civilizational decline", topK=5)
  2. get_detailed_chunks(videoIds=[...], topic="lifecycle theory")
  3. compare_perspectives(topic="decline + gerontocracy", videoIds=[...])

AI: "I found a key connection: Gerontocracy emerges in Spangler's 
'megacity' phase (Source 2, 18:32). As civilizations reach terminal 
decline, they become increasingly abstract and detached from reality. 
This environment allows elderly elites to consolidate power because:

1. Wealth accumulation (property, stocks) favors those who've lived longer
2. Young people lack the resources to challenge established hierarchies
3. Birth rate decline means fewer young people to contest elder dominance

The speaker in Source 3 predicts that within 40-50 years, this system 
will collapse under its own weight when pension funds go insolvent 
and youth populations become too small to sustain elder dependence.

Would you like me to create a study document exploring this connection?"

User: "Yes, create study"

[Study created: "Gerontocracy and Civilizational Decline.md"]
AI: "I've created 'Gerontocracy and Civilizational Decline.md' 
with detailed analysis and citations. You can view it in the 
Studies tab."
```

### Flow 2: Iterative Study Building
```
User: "Create study on power dynamics"

[Depth 3: Research mode, 30s]
Tools: semantic_search → get_detailed_chunks → compare_perspectives → create_study

AI: "I've created 'Power Dynamics Frameworks.md' comparing 3 theories:
  1. Class-based (elite-middle-worker hierarchy)
  2. Generational (elderly control via assets)
  3. Systemic evolution (capitalism phases)

The study includes 15 citations with timestamps."

[User reviews study, watches more videos]

User: "Add section on how financialization enables gerontocracy"

[Depth 2: Append mode, 15s]
Tools: get_detailed_chunks(topic="financialization + elderly") → append_to_study

AI: "I've added a new section 'Economic Mechanisms of Elder Control' 
analyzing how stock market gains disproportionately benefit asset 
holders (the elderly) while young people face housing crises and debt. 
Updated version 2 with 3 new sources."
```

---

## References

### Existing Documentation
- `specs/007-phase-8-conversational/` - Current chat system
- `specs/005-semantic-search-foundation/` - Embedding architecture
- `PHASE-8-DESIGN-UPDATES.md` - RAG system analysis
- `docs/007/entry samples/summaries_samples.md` - Real summary examples

### External Resources
- [LangChain RAG Tutorial](https://python.langchain.com/docs/tutorials/rag/) - Multi-level retrieval patterns
- [LlamaIndex Agentic RAG](https://docs.llamaindex.ai/en/stable/examples/agent/agentic_rag/) - Tool-calling agents
- [Ollama Tool Calling Docs](https://ollama.com/blog/tool-support) - Tool schema format

---

**Document Version**: 2.0  
**Last Updated**: 2025-10-28  
**Status**: All clarifications resolved - Ready for implementation planning
