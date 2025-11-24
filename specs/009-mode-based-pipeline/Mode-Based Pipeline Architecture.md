# Mode-Based Pipeline Architecture
**Date:** 2025-10-30  
**Status:** ✅ Architecture Design Complete  
**Branch:** 008-agentic-knowledge-synthesis

---

## 📋 Table of Contents

1. [Core Philosophy](#core-philosophy)
2. [Architecture Overview](#architecture-overview)
3. [Mode System](#mode-system)
4. [Pipeline Catalog](#pipeline-catalog)
5. [Retrieval Strategy](#retrieval-strategy)
6. [Service Layer Architecture](#service-layer-architecture)
7. [UI/UX Design](#uiux-design)
8. [Implementation Roadmap](#implementation-roadmap)
9. [Migration Strategy](#migration-strategy)

---

## 🎯 Core Philosophy

### The Problem We're Solving

The current system has become **over-engineered** with:
- Multiple LLM tiers (4B, 8B, 14B) requiring complex model management
- Runtime tool-calling with 5+ tools and schema validation overhead
- Multiple orchestration layers (AICoordinator → ChatService → RAGService → ToolCallingAgent)
- 3-4 LLM calls per query with unclear value from complexity

### Our Insight

**"The 4B model is capable enough because the data is all there. Most tasks are just putting it together in a meaningful way."**

The system should:
- Use **ONE model** (qwen3:4B) for simplicity
- Execute **deterministic pipelines** instead of runtime tool selection
- Make **structured LLM calls** within pipelines (not fewer calls, but purposeful ones)
- Provide **task-oriented modes** where users explicitly choose their interaction pattern

### Design Principles

1. **Simplicity over flexibility** - Fixed pipelines beat runtime tool discovery
2. **Structured complexity** - More LLM calls when they add depth, not when they add coordination overhead
3. **Explainable operations** - Users see progress trees and understand what's happening
4. **Mode-based interaction** - Different modes for different user intents (chat vs structured tasks)

---

## 🏗️ Architecture Overview

### High-Level Flow

```
User Input
    ↓
Mode Detection (Chat Mode vs Agent Mode)
    ↓
    ├─→ CHAT MODE: PipelineOrchestrator.executeChat()
    │   ├─→ Detect Intent (1 LLM call)
    │   └─→ Execute: Retrieval | CRUD | Exploration | Conversation | Save Study
    │
    └─→ AGENT MODE: PipelineOrchestrator.executeAgent()
        ├─→ Parse Command (/analyze, /compare, /connections, /timeline, /gaps)
        └─→ Execute Pipeline with Progress Callbacks
            ├─→ Multi-stage adaptive retrieval
            ├─→ Structured LLM calls (analysis, synthesis, refinement)
            └─→ Format + Save as Study
```

### Component Hierarchy

```
┌─────────────────────────────────────────────────────┐
│              PipelineOrchestrator                   │
│  (Single entry point, replaces ChatService,         │
│   ToolCallingAgent, AICoordinator)                  │
└─────────────────┬───────────────────────────────────┘
                  │
        ┌─────────┴─────────┐
        │                   │
   Chat Mode          Agent Mode
        │                   │
   ┌────┴────┐         ┌────┴──────────────┐
   │         │         │                   │
Retrieval  CRUD    Pipelines:         Pipelines:
Explore    Conv.   /analyze          /connections
SaveStudy          /compare          /timeline
                   /gaps
```

### Technology Stack

- **Single Model:** qwen3:4B (no tier management)
- **Embedding Model:** embeddinggemma (768-dim vectors)
- **Database:** IndexedDB v8 (YouTubeCollections database)
  - Stores: videoEntries, transcriptChunks, studies, categories, tags, collections, knowledgeConnections, conversations, userQueries, toolExecutions
- **Discovery Engine:** ConnectionDiscovery.js (rule-based heuristics)
- **Semantic Search:** EmbeddingStore.js (cosine similarity)

---

## 🎨 Mode System

### MODE 1: CHAT MODE

**Purpose:** Free-form interaction with library + conversational AI  
**Interface:** Existing ChatUI with command palette overlay  
**Streaming:** Yes (token-by-token responses)  
**Context:** Optional (user-attached via commands)

#### Available Operations

##### 1. Conversational (No Library)
```
User: "Explain recursion"
AI: [General knowledge response, no library interaction]
```

##### 2. Retrieval (Find Context)
```
User: "Find videos about backpropagation"
AI: [Shows 8 video cards with "Add Context" buttons]

User: [Clicks "Add Context" on 2 videos]
Context Bar: [📹 2 videos attached] [Clear]

User: "How do these relate to neural networks?"
AI: [Conversational response using attached summaries]
```

##### 3. CRUD Operations (Natural Language → DB)

**Video Context:** Can be specified explicitly by ID, or selected from retrieval results

```
User: "Tag video X as 'tutorial'"
AI: ✅ Tagged "Video Title" as 'tutorial'

User: "Add this to my Learning collection"
AI: ✅ Added to Learning collection

User: "Update notes: 'Great explanation of closures'"
AI: ✅ Notes updated
```

**With Retrieval Context:**
```
User: "Find videos from 3Blue1Brown"
AI: [Shows 3 video cards with "Add Context" buttons]

User: [Clicks "Add Context" on 2 videos]
Context Bar: [📹 2 videos attached] [Clear]

User: "Tag these as 'mathematics'"
AI: ✅ Tagged 2 videos as 'mathematics'
    - Linear Algebra
    - Neural Networks Visualized

User: "Delete the first one from my library"
AI: ⚠️  Are you sure you want to delete "Linear Algebra"?
    This will remove the video and all associated data.
User: "Yes"
AI: ✅ Video deleted from library
```

##### 4. Exploration (Query + Present Results)
```
User: "Show me videos I haven't watched in a while"
AI: Found 12 unwatched videos from last month:
    [Shows cards with "Watch" and "Add Context" buttons]

User: "What topics am I missing?"
AI: Based on your library, you have:
    - Lots of: JavaScript, React (40%)
    - Some: CSS, Databases (30%)
    - Missing: Testing, DevOps, Security

User: "Recommend something new"
AI: Based on what you've watched, try:
    [3 video cards with reasoning]
```

##### 5. Save Conversation as Study
```
User: "Save this as a study"
AI: What should I title this study?
User: "Understanding Closures"
AI: ✅ Study created: "Understanding Closures"
    📊 Based on conversation (12 messages, 0 video sources)
```

#### Chat Mode Commands

```
/context [video-id]              - Attach video summary as context
/context transcript [video-id]   - Attach full transcript as context
/context study [study-id]        - Attach study as context
/clear-context                   - Remove all attached context
/save-study [title]              - Save conversation as study
/help                            - Show available commands
```

---

### MODE 2: AGENT MODE

**Purpose:** Execute structured analysis pipelines with visible progress  
**Interface:** Command palette + progress tree + result viewer (new UI)  
**Streaming:** No (progress tree updates instead)  
**Context:** Automatic (pipeline retrieves from library)

#### Available Commands

| Command | Purpose | Output |
|---------|---------|--------|
| `/analyze [topic]` | Auto-retrieve videos, analyze topic | Study document |
| `/analyze [video-ids] [topic]` | Analyze specific videos | Study document |
| `/compare [video-ids] [topic]` | Compare videos on topic (emphasizes differences) | Comparison study |
| `/connections [video-id]` | Discover related videos (prerequisites, follow-ups, similar) | Connection map |
| `/timeline [topic]` | Generate learning path with ordering | Learning path study |
| `/gaps [domain]` | Identify missing concepts in library | Gap analysis report |

#### Depth Control

All analysis commands (`/analyze`, `/compare`, `/gaps`) support optional depth flag:

```
/analyze "power theory" --depth=quick
→ Summary + section-level search only (~5 LLM calls, 5 seconds)

/analyze "power theory"
→ Default/standard depth (~15 LLM calls, 10 seconds)

/analyze "power theory" --depth=deep
→ Multi-stage adaptive retrieval + multi-pass synthesis (~30 LLM calls, 20 seconds)
```

---

## 🔄 Pipeline Catalog

### 1. ANALYSIS Pipeline (`/analyze`)

**Trigger:** `/analyze [topic]` or `/analyze [video-ids] [topic]`  
**Dependencies:** Retrieval (if no video-ids provided)  
**Output:** Structured analysis document → optionally saved as study

#### Standard Depth (Default)

```
Stage 1: BROAD RETRIEVAL (Summary-level)
├─ Generate embedding for topic
├─ Search summaries (topK=10)
├─ LLM: "Are these videos relevant?" (1 call)
│  → Filter to topK=5 confirmed relevant
│  → Extract: What aspect of topic does each cover?
└─ Output: {videoId, relevanceScore, aspect}

Stage 2: FOCUSED RETRIEVAL (Hybrid Section + Chunk)
├─ For each video from Stage 1:
│  ├─ LLM: "Given this summary and aspect, refine the query" (5 calls parallel)
│  │  → Generates video-specific query refinement
│  │  → Example: "power" → "soft power and influence tactics"
│  ├─ Generate embedding for refined query
│  ├─ Search sections in THIS video (topK=3 per video)
│  └─ [NEW] For top section, fetch top 3 transcript chunks (Level 3)
│     → Provides exact quotes and specific terminology
└─ Output: {videoId, sections[], chunks[], refinedContext}

Stage 3: SYNTHESIS (Single-pass)
├─ Collect all sections and chunks from Stage 2
├─ LLM: "Analyze these sections about [topic]" (1 call)
│  → Prompt includes: topic, sections, specific transcript quotes
│  → Output: Structured analysis with citations and timestamped quotes
└─ Output: Analysis text with references and evidence

Stage 4: FORMAT & DISPLAY
├─ Render analysis in result viewer
├─ Show metadata: sources, chunk count, themes
└─ Offer: [View Results] [Save as Study]

Total: ~7 LLM calls, ~10 seconds
```

#### Deep Depth (`--depth=deep`)

```
Stage 1: BROAD RETRIEVAL (Same as standard)

Stage 2: FOCUSED RETRIEVAL (Same as standard)

Stage 3: DEEP RETRIEVAL (Chunk-level) [NEW]
├─ For each section from Stage 2:
│  ├─ Search chunks in THIS section (topK=5 per section)
│  └─ LLM: "Is this chunk relevant?" (15 calls parallel)
│     → Binary yes/no classification
│     → Extract: Key quote, timestamp, relevance reason
└─ Output: {videoId, section, chunks[], quotes[]}

Stage 4: SYNTHESIS (Multi-pass) [ENHANCED]
├─ Pass 1: Organize findings
│  └─ LLM: "Group these chunks by theme" (1 call)
│     → Output: {theme1: [chunks], theme2: [chunks], ...}
├─ Pass 2: Analyze each theme
│  └─ LLM: "Analyze theme X across videos" (N calls parallel, one per theme)
│     → Output: Analysis paragraph per theme
└─ Pass 3: Final synthesis
   └─ LLM: "Combine theme analyses into coherent study" (1 call)
      → Output: Complete study document with themes + conclusions

Total: ~30 LLM calls (parallelized), ~20 seconds
```

#### Quick Depth (`--depth=quick`)

```
Stage 1: BROAD RETRIEVAL (Same as standard)

Stage 2: SYNTHESIS (Direct)
├─ Use only summary-level information
├─ LLM: "Based on these video summaries, analyze [topic]" (1 call)
└─ Output: High-level analysis

Total: ~2 LLM calls, ~5 seconds
```

---

### 2. COMPARISON Pipeline (`/compare`)

**Trigger:** `/compare [video-ids] [topic]` or `/compare [video-ids] [topic] --depth=deep`  
**Dependencies:** None (requires explicit video-ids)  
**Output:** Comparison study highlighting differences + similarities

#### Standard Depth (Default)

```
Stage 1: EXTRACT (No retrieval, videos specified)
├─ For each video:
│  ├─ Get summary
│  └─ Search sections relevant to topic (topK=3)
└─ Output: {videoId, title, sections[]}

Stage 2: INDIVIDUAL ANALYSIS
├─ For each video:
│  └─ LLM: "How does this video approach [topic]?" (N calls parallel)
│     → Output: Per-video perspective summary
└─ Output: {videoId, perspective}

Stage 3: COMPARATIVE SYNTHESIS
├─ LLM: "Compare these perspectives on [topic]" (1 call)
│  → Input: All perspective summaries
│  → Output: 
│     - Common themes across videos
│     - Unique perspectives per video
│     - Contradictions or disagreements
│     - Complementary aspects
└─ Output: Comparison analysis

Stage 4: FORMAT
└─ Markdown with sections:
   - Overview
   - Per-video summaries
   - Similarities
   - Differences
   - Synthesis

Total: ~N+2 LLM calls (where N = number of videos)
```

#### Deep Depth (`--depth=deep`)

```
Stage 1: EXTRACT (Enhanced)
├─ For each video:
│  ├─ Get summary
│  ├─ Search sections relevant to topic (topK=5)
│  └─ For each section:
│     └─ Search chunks (topK=5 per section)
└─ Output: {videoId, title, sections[], chunks[]}

Stage 2: INDIVIDUAL DEEP ANALYSIS
├─ For each video:
│  ├─ LLM: "Extract key arguments/claims on [topic]" (N calls parallel)
│  │  → Output: Per-video arguments list with evidence
│  └─ LLM: "What methodology/approach does this use?" (N calls parallel)
│     → Output: Per-video methodology summary
└─ Output: {videoId, arguments[], methodology, perspective}

Stage 3: CROSS-VIDEO ANALYSIS (Multi-dimensional)
├─ Dimension 1: Arguments
│  └─ LLM: "Compare arguments across videos" (1 call)
│     → Output: Argument alignment matrix
├─ Dimension 2: Methodology
│  └─ LLM: "Compare methodologies" (1 call)
│     → Output: Methodological differences
├─ Dimension 3: Evidence
│  └─ LLM: "Compare evidence quality and types" (1 call)
│     → Output: Evidence comparison
└─ Dimension 4: Conclusions
   └─ LLM: "Compare final conclusions" (1 call)
      → Output: Conclusion divergence/convergence

Stage 4: SYNTHESIS (Deep integration)
├─ LLM: "Synthesize all dimensions into coherent comparison" (1 call)
│  → Input: All dimensional analyses
│  → Output:
│     - Common ground (where videos agree)
│     - Divergent views (where videos disagree)
│     - Complementary insights (videos filling gaps for each other)
│     - Contradictions (irreconcilable differences)
│     - Meta-analysis (which approach is more comprehensive)
└─ Output: Deep comparison analysis

Stage 5: FORMAT (Enhanced)
└─ Markdown with sections:
   - Executive Summary
   - Individual Video Analyses (detailed)
   - Dimensional Comparisons
     - Arguments Comparison
     - Methodology Comparison
     - Evidence Comparison
     - Conclusions Comparison
   - Synthesis & Recommendations
   - Visual Matrix (text-based comparison table)

Total: ~2N+6 LLM calls (e.g., 3 videos = 12 calls), ~15-20 seconds
```

#### Quick Depth (`--depth=quick`)

```
Stage 1: EXTRACT (Summary-only)
├─ For each video:
│  └─ Get summary only (no section search)
└─ Output: {videoId, title, summary}

Stage 2: DIRECT COMPARISON
├─ LLM: "Compare these video summaries on [topic]" (1 call)
│  → Input: All summaries
│  → Output: High-level comparison
└─ Output: Quick comparison

Stage 3: FORMAT (Minimal)
└─ Markdown with sections:
   - Quick Overview
   - Main Similarities
   - Main Differences

Total: ~1 LLM call, ~3 seconds
```

---

### 3. CONNECTIONS Pipeline (`/connections`)

**Trigger:** `/connections [video-id]`  
**Dependencies:** ConnectionDiscovery.js (rule-based system)  
**Output:** Connection map grouped by relationship type

#### Strategy: Rule-Based (No Embeddings)

**Why?** We want **typed relationships** (prerequisite vs sequel vs similar) and **explainable connections**.

#### Flow

```
Stage 1: Load Source Video
├─ Fetch video metadata from VideoEntryRepository
└─ Output: {videoId, title, tags, category, description, channelTitle}

Stage 2: Get Candidates
├─ Fetch all other videos from library
└─ Output: candidate[]

Stage 3: Run ConnectionDiscovery Strategies (Parallel)
├─ Thematic Analysis
│  └─ Jaccard/Cosine similarity on title, description, tags
├─ Sequential Analysis
│  └─ Detect "Part 2", numbering, difficulty progression
├─ Author Analysis
│  └─ Same channel + topical overlap
├─ Complementary Analysis
│  └─ Different skill levels, theoretical vs practical
└─ User Pattern Analysis
   └─ Temporal (saved within same week), co-occurrence

Stage 4: Filter & Rank
├─ Combine confidence scores from all strategies
├─ Filter to confidence > 0.6
└─ Group by connection type

Stage 5: Format Results
└─ Output by type:
   ├─ Prerequisites (leads-to)
   ├─ Follow-ups (follows-from)
   ├─ Similar Themes (thematic-similarity)
   ├─ Same Author (same-author)
   └─ Complementary (complementary)

Stage 6: [Optional] Save as Study
└─ Format as markdown: "Connection Map for [Video Title]"

Total: 0 LLM calls, ~2-5 seconds (pure computation)
```

#### Example Output

```
Connection Map for "Neural Networks Basics"

Prerequisites (3):
  1. Linear Algebra Fundamentals (0.87 confidence)
     → Reason: Beginner → Intermediate progression
  2. Python for Data Science (0.82 confidence)
     → Reason: Required skill, same author
  3. Calculus Review (0.78 confidence)
     → Reason: Complementary - provides math foundation

Follow-ups (5):
  1. Deep Learning with PyTorch - Part 2 (0.95 confidence)
     → Reason: Sequential numbering, same author
  2. Convolutional Neural Networks (0.88 confidence)
     → Reason: Advanced progression, builds on concepts

Similar Themes (7):
  1. Backpropagation Explained (0.84 confidence)
     → Reason: 5 shared tags, same domain
```

---

### 4. TIMELINE Pipeline (`/timeline`)

**Trigger:** `/timeline [topic]`  
**Dependencies:** EmbeddingStore (semantic search) + ConnectionDiscovery (ordering)  
**Output:** Learning path study with ordered sequence

#### Strategy: Hybrid (Embedding Search + Graph Ordering)

**Why?** We need **semantic discovery** (find all relevant videos) + **structural ordering** (prerequisites, progression).

#### Flow

```
Stage 1: SEMANTIC RETRIEVAL (Embedding-based)
├─ Generate embedding for topic
├─ Search summaries (topK=20)
├─ Filter to high relevance (score > 0.7)
└─ Output: relevantVideos[]

Stage 2: STRUCTURE DETECTION (ConnectionDiscovery + Transcript Analysis)
├─ For each video pair:
│  ├─ Run sequential analysis (detect prerequisites)
│  ├─ Assess difficulty level (beginner/intermediate/advanced)
│  └─ [NEW] Analyze transcript usage patterns
│     → Introductory language ("The definition is...") vs Assumed knowledge ("As we know...")
│     → Refines ordering based on actual content depth
├─ Build directed graph: video → prerequisites
└─ Output: dependencyGraph

Stage 3: PATH GENERATION (Graph Algorithms)
├─ Topological sort (respecting prerequisites)
├─ Group by difficulty level
├─ Order by detected sequence (Part 1 → Part 2)
└─ Output: orderedSequence {foundational[], core[], advanced[]}

Stage 4: LLM REFINEMENT (Optional)
├─ LLM: "Review this learning path, suggest improvements" (1 call)
│  → Input: Ordered sequence with titles
│  → Output: Reordering suggestions, missing topics
└─ Output: refinedSequence

Stage 5: FORMAT AS STUDY
└─ Markdown with sections:
   - How to Use This Path
   - Stage 1: Foundational (Start Here)
   - Stage 2: Core Concepts
   - Stage 3: Advanced Topics
   - Missing Links (Optional)

Total: 1 LLM call (optional refinement), ~8-12 seconds
```

#### Example Output

```
Learning Path: Machine Learning

## How to Use This Path
Start from the top and work your way down. Each section builds on previous knowledge.

## Stage 1: Mathematical Foundations (Start Here)
1. Linear Algebra Basics [Watch] [Summary]
   Why first: Provides matrix operations needed for everything else
   
2. Calculus Review [Watch] [Summary]
   Why next: Derivatives used in gradient descent

## Stage 2: Core Machine Learning
4. Introduction to Machine Learning [Watch] [Summary]
   Prerequisites: ✓ Stage 1 complete
   
5. Neural Networks Basics [Watch] [Summary]
   Prerequisites: ✓ Linear Algebra, ✓ Calculus

## Stage 3: Deep Learning Frameworks
7. PyTorch Fundamentals [Watch] [Summary]
   Prerequisites: ✓ Stage 2 complete

## Missing Links (Optional)
Consider finding videos on:
- Optimization Algorithms (not covered in your library)
- Regularization Techniques (mentioned but no dedicated video)
```

---

### 5. GAP ANALYSIS Pipeline (`/gaps`)

**Trigger:** `/gaps [domain]`  
**Dependencies:** Semantic search + LLM analysis  
**Output:** Knowledge gap report

#### Flow

```
Stage 1: FIND DOMAIN VIDEOS (Embedding-based)
├─ Generate embedding for domain (e.g., "web development")
├─ Search summaries (topK=50, higher to capture all relevant)
├─ Filter to relevance > 0.6
└─ Output: domainVideos[]

Stage 2: EXTRACT CONCEPTS (LLM + Terminology Scan)
├─ For each video:
│  ├─ LLM: "Extract key concepts from this summary" (N calls parallel)
│  │  → Output: concepts[] per video
│  └─ [NEW] Scan transcript chunks for technical terminology
│     → Regex/Keyword match against domain glossary or extracted terms
│     → Distinguishes "mentioned" vs "explained in depth"
├─ Deduplicate and merge concepts
└─ Output: allConcepts[]

Stage 3: ANALYZE COVERAGE (LLM)
├─ LLM: "Given these concepts, analyze coverage for [domain]" (1 call)
│  → Input: allConcepts, domain
│  → Prompt: "Compare to typical [domain] curriculum"
│  → Output:
│     - Well-covered concepts (60%+)
│     - Partially-covered concepts (20-60%)
│     - Missing concepts (gaps)
└─ Output: coverageAnalysis

Stage 4: FORMAT REPORT
└─ Markdown with sections:
   - Well Covered (%)
   - Partially Covered (%)
   - Missing Topics (%)
   - Recommendations

Total: ~N+1 LLM calls, ~10-15 seconds
```

#### Example Output

```
Knowledge Gap Analysis: Web Development

## Well Covered (60%)
✅ HTML/CSS Basics (18 videos)
✅ JavaScript Fundamentals (22 videos)
✅ React Components (15 videos)

## Partially Covered (30%)
⚠️ State Management (only 2 videos)
   Suggestion: Look for Redux, Context API, Zustand
⚠️ APIs (REST covered, GraphQL missing)
   Suggestion: Look for GraphQL tutorials

## Missing Topics (10%)
❌ Testing (no videos on Jest/Testing Library)
❌ Performance Optimization
❌ Security Best Practices

## Recommendations
Based on your current library, prioritize:
1. Testing fundamentals (critical gap)
2. State management deep-dive (strengthen weak area)
3. Security basics (foundational knowledge)
```

---

## 🔍 Retrieval Strategy

### Shared Component: ContextSelector

**Purpose:** Universal search/selection interface used by both Chat and Agent modes  
**Implementation:** Modal-based (full-screen overlay)  
**Searchable Types:** Videos + Studies

#### Architecture

```javascript
class ContextSelector {
  constructor() {
    this.selectedItems = [];
    this.searchType = 'videos'; // 'videos', 'studies', 'both'
  }
  
  // Show modal, return selected items
  async show(query, type = 'videos') {
    // Opens modal with search bar
    // Shows results as cards with selection UI
    // Returns Promise<selectedItems[]>
  }
  
  // Add item to context (Chat Mode)
  addToContext(item) {
    this.selectedItems.push(item);
    this.updateContextBar(); // Shows [📹 2 videos attached]
  }
  
  // Get final selection (Agent Mode)
  getSelection() {
    return this.selectedItems;
  }
}
```

#### Usage Patterns

**In Chat Mode:**
```
User: "Find videos about backpropagation"
→ System opens ContextSelector modal
→ User sees 8 video cards, clicks "Add Context" on 2 videos
→ Modal closes, context bar shows [📹 2 videos attached]
→ User asks follow-up question, AI uses attached context
```

**In Agent Mode:**
```
User: /analyze [no topic specified]
→ System opens ContextSelector modal
→ User searches, selects 3 videos, clicks "Continue"
→ Modal closes, pipeline executes with selected videos
```

**In Agent Mode (with topic):**
```
User: /analyze "backpropagation"
→ Pipeline auto-retrieves videos, no modal needed
→ Shows progress: "Found 8 videos (0.78 avg)"
```

#### Modal UI Design

```
┌────────────────────────────────────────────────────┐
│ Select Context                             [Close] │
├────────────────────────────────────────────────────┤
│ Search: [backpropagation..................] [🔍]  │
│ Type: ○ Videos  ○ Studies  ● Both                 │
├────────────────────────────────────────────────────┤
│                                                    │
│ ┌──────────────────────┐  ┌──────────────────────┐│
│ │ [Thumbnail]          │  │ [Thumbnail]          ││
│ │ Video Title          │  │ Video Title          ││
│ │ Channel • 0.82 score │  │ Channel • 0.78 score ││
│ │ [Add Context] ✓      │  │ [Add Context]        ││
│ └──────────────────────┘  └──────────────────────┘│
│                                                    │
│ ┌──────────────────────┐  ┌──────────────────────┐│
│ │ 📄 Study              │  │ [Thumbnail]          ││
│ │ Power Theory Synthesis│  │ Video Title          ││
│ │ 3 sources • 24 chunks │  │ Channel • 0.75 score ││
│ │ [Add Context]        │  │ [Add Context]        ││
│ └──────────────────────┘  └──────────────────────┘│
│                                                    │
├────────────────────────────────────────────────────┤
│ Selected: 1 video              [Clear] [Continue] │
└────────────────────────────────────────────────────┘
```

---

## 🧩 Service Layer Architecture

### Current Architecture (To Remove)

```
services/
  ❌ ToolCallingAgent.js          (5 tools, runtime selection)
  ❌ ModelTierManager.js          (3-tier model management)
  ❌ AICoordinator.js             (multi-service orchestration)
  ❌ ChatService.js               (complex RAG with tier selection)
  ⚠️  ReRankingService.js         (optional - remove if 4B suffices)
```

**Why Remove?**
- ToolCallingAgent: Runtime tool discovery unnecessary with fixed pipelines
- ModelTierManager: Only using 4B, no tier management needed
- AICoordinator: Replaced by PipelineOrchestrator
- ChatService: Too complex, replaced by ChatPipeline
- ReRankingService: May not be needed if prompt engineering is good

---

### New Architecture (To Create)

```
services/
  ✅ PipelineOrchestrator.js      (Main entry point, mode router)
  
  pipelines/
    ✅ AnalysisPipeline.js        (Handles /analyze, /compare, /gaps)
    ✅ ConnectionsPipeline.js     (Handles /connections)
    ✅ TimelinePipeline.js        (Handles /timeline)
    ✅ ChatPipeline.js            (Handles conversational responses)
  
  (Keep these, simplified)
  ✅ RAGService.js                (Keep only: buildContext, buildPrompt, formatSource)
  ✅ EmbeddingService.js          (No changes)
  ✅ EmbeddingStore.js            (No changes)
  ✅ OllamaAPIClient.js           (No changes)
  ✅ ConnectionDiscovery.js       (No changes)
```

---

### PipelineOrchestrator.js (Entry Point)

**Responsibility:** Detect mode → Route to appropriate pipeline → Handle responses

**Key Methods:**

```
executeChat(userMessage, context)
  → Detect intent (RETRIEVAL | CRUD | EXPLORATION | CONVERSATION | SAVE_STUDY)
  → Execute appropriate action
  → Return result

executeAgent(command, options)
  → Parse command (/analyze, /compare, /connections, /timeline, /gaps)
  → Select pipeline
  → Execute with progress callbacks
  → Return result

Private methods:
  _detectChatIntent(userMessage, context) → LLM classification
  _executeRetrieval(params) → Video/study search
  _executeCRUD(params) → Metadata updates
  _executeExploration(params) → Library queries
  _saveConversationAsStudy(history, title) → Study creation
  _parseCommand(commandString) → Extract command + params
```

---

### AnalysisPipeline.js

**Responsibility:** Execute `/analyze`, `/compare`, `/gaps` commands

**Key Methods:**

```
execute(intent, options)
  → Determine depth (quick | standard | deep)
  → Run multi-stage retrieval
  → Synthesize analysis
  → Format result
  → Return { type: 'analysis', data: {...} }

Private methods:
  _broadRetrieval(topic) → Summary-level search + LLM filtering
  _focusedRetrieval(videos, topic) → Section-level search with refinement
  _deepRetrieval(sections, topic) → Chunk-level search with validation
  _synthesizeSingle(chunks, topic) → Single-pass synthesis
  _synthesizeMulti(chunks, topic) → Multi-pass thematic synthesis
  _formatAnalysis(analysis, sources) → Markdown with citations
```

---

### ConnectionsPipeline.js

**Responsibility:** Execute `/connections [video-id]` command

**Key Methods:**

```
execute(videoId, options)
  → Load source video
  → Get all candidates
  → Run ConnectionDiscovery strategies
  → Group by connection type
  → Return { type: 'connection-map', data: {...} }

Private methods:
  _groupByType(suggestions) → Group into prerequisites, followups, similar, etc.
```

---

### TimelinePipeline.js

**Responsibility:** Execute `/timeline [topic]` command

**Key Methods:**

```
execute(topic, options)
  → Semantic retrieval (find all relevant videos)
  → Build dependency graph (ConnectionDiscovery)
  → Topological sort (respect prerequisites)
  → LLM refinement (optional suggestions)
  → Format as study
  → Return { type: 'timeline-complete', data: {...} }

Private methods:
  _buildDependencyGraph(videos) → Graph with prerequisites
  _topologicalSort(graph) → Ordered sequence
  _groupByDifficulty(sorted) → foundational, core, advanced
  _assessDifficulty(video) → beginner | intermediate | advanced
  _refinePath(topic, sequence) → LLM suggestions
  _formatAsStudy(topic, sequence) → Markdown learning path
```

---

### ChatPipeline.js

**Responsibility:** Handle conversational responses in Chat Mode

**Key Methods:**

```
execute(userMessage, context)
  → Build prompt with optional context
  → Generate response (streaming)
  → Return { type: 'chat-response', text: response }

Private methods:
  _buildPrompt(question, context) → System + context + history + user
  _formatHistory(messages) → Conversation formatting
```

---

## 🎨 UI/UX Design

### Mode Switching

**Location:** Top of sidepanel  
**Design:** Toggle button

```
┌────────────────────────────────────────┐
│  [Chat Mode] ⇄ [Agent Mode]      [⚙] │
├────────────────────────────────────────┤
│                                        │
│  (Mode-specific UI below)              │
│                                        │
└────────────────────────────────────────┘
```

**Persistence:** Save mode preference to `localStorage`

---

### Chat Mode UI

**Existing:** `sidepanel.html` Chat tab  
**Changes:**

1. **Command Palette Overlay**
   - Detect `/` prefix → Show autocomplete dropdown
   - Suggest: /context, /clear-context, /save-study, /help

2. **Context Indicator Bar**
   ```
   ┌────────────────────────────────────────┐
   │ Context: [📹 Video A] [📹 Video B]    │
   │          [📄 Study: Power Theory]     │
   │                            [Clear All]│
   └────────────────────────────────────────┘
   ```

3. **Add Context Button**
   - On retrieval results, show "[Add Context]" button per card
   - Clicking adds to context bar

4. **Save Study Prompt**
   - After 10+ messages, show subtle prompt: "Save as study?"
   - Or wait for `/save-study` command

---

### Agent Mode UI

**New Tab:** Add "Agent" tab to sidepanel  
**Components:**

#### 1. Command Input

```
┌────────────────────────────────────────┐
│ Command:                               │
│ > /analyze "power theory" --depth=deep│
│                                        │
│ [Execute]  [History ▾]  [Help]        │
└────────────────────────────────────────┘
```

- **Command History Dropdown:** Show last 10 commands
- **Help Button:** Show command reference modal

#### 2. Progress Tree

```
┌────────────────────────────────────────┐
│ Executing: ANALYSIS Pipeline (Deep)    │
│ Elapsed: 12.3s                         │
├────────────────────────────────────────┤
│ ✅ 1. Broad Retrieval                  │
│    └─ Found 10 videos (0.76 avg)      │
│ ✅ 2. LLM Filtering                    │
│    └─ Confirmed 6 relevant videos     │
│ ✅ 3. Focused Retrieval                │
│    └─ Retrieved 18 sections           │
│ ✅ 4. Deep Retrieval                   │
│    └─ Validated 34 chunks             │
│ ✅ 5. Theme Organization               │
│    └─ Identified 4 themes             │
│ ⏳ 6. Synthesize Analysis (67%)        │
│    └─ Analyzing theme 3/4...          │
│ ⬜ 7. Final Synthesis                  │
│ ⬜ 8. Format Study                     │
└────────────────────────────────────────┘
```

**Features:**
- ✅ Completed steps (green checkmark)
- ⏳ In-progress steps (animated spinner + progress %)
- ⬜ Pending steps (gray)
- Indented details (video count, themes found, etc.)
- Real-time updates via progress callbacks

#### 3. Result Viewer

```
┌────────────────────────────────────────┐
│ ✅ Analysis Complete                   │
├────────────────────────────────────────┤
│ Topic: Power Theory                    │
│ Sources: 6 videos, 34 chunks           │
│ Themes: 4 identified                   │
│ Depth: Deep analysis                   │
│ Time: 18.7 seconds                     │
│                                        │
│ [View Full Study]  [Save as Study]    │
│                                        │
│ Preview:                               │
│ ┌────────────────────────────────────┐ │
│ │ # Power Theory Analysis            │ │
│ │                                    │ │
│ │ ## Theme 1: Institutional Power    │ │
│ │ Analysis shows that...             │ │
│ │ [Read more...]                     │ │
│ └────────────────────────────────────┘ │
└────────────────────────────────────────┘
```

**Actions:**
- **View Full Study:** Open in study viewer (existing `study-viewer.html`)
- **Save as Study:** Prompt for title/tags, save to StudyRepository

---

### ContextSelector Modal (Shared)

**Used by:** Both Chat and Agent modes  
**Design:** Full-screen modal overlay

```
┌──────────────────────────────────────────────────────┐
│ Select Context                               [Close] │
├──────────────────────────────────────────────────────┤
│ Search: [machine learning................] [🔍]     │
│ Filter: ● Videos  ○ Studies  ○ Both                 │
│ Sort: ○ Relevance  ● Recency  ○ Title               │
├──────────────────────────────────────────────────────┤
│                                                      │
│ Results (8)                                          │
│                                                      │
│ ┌────────────────────┐  ┌────────────────────┐     │
│ │ [Thumbnail]        │  │ [Thumbnail]        │     │
│ │ Neural Networks    │  │ Backpropagation    │     │
│ │ 3Blue1Brown        │  │ StatQuest          │     │
│ │ Score: 0.87        │  │ Score: 0.82        │     │
│ │ [✓ Selected]       │  │ [Select]           │     │
│ └────────────────────┘  └────────────────────┘     │
│                                                      │
│ ┌────────────────────┐  ┌────────────────────┐     │
│ │ 📄 STUDY           │  │ [Thumbnail]        │     │
│ │ ML Foundations     │  │ Deep Learning      │     │
│ │ 5 sources          │  │ Andrej Karpathy    │     │
│ │ Score: 0.79        │  │ Score: 0.75        │     │
│ │ [Select]           │  │ [Select]           │     │
│ └────────────────────┘  └────────────────────┘     │
│                                                      │
│ (Scroll for more...)                                │
│                                                      │
├──────────────────────────────────────────────────────┤
│ Selected: 1 video, 0 studies     [Clear] [Continue] │
└──────────────────────────────────────────────────────┘
```

**Features:**
- Unified search for videos + studies
- Filter toggle (videos only, studies only, both)
- Checkmark on selected items
- "Continue" button finalizes selection

---

## 🗺️ Implementation Roadmap

### Phase 1: Foundation (Week 1)

**Goal:** Core refactor - remove complexity, create orchestrator

#### Tasks:
1. **Archive old services** (don't delete, move to `services/archive/`)
   - [ ] `ToolCallingAgent.js` → `services/archive/`
   - [ ] `ModelTierManager.js` → `services/archive/`
   - [ ] `AICoordinator.js` → `services/archive/`
   - [ ] `ChatService.js` → `services/archive/`

2. **Create PipelineOrchestrator**
   - [ ] Create `services/PipelineOrchestrator.js`
   - [ ] Implement `executeChat()` method
   - [ ] Implement `executeAgent()` method
   - [ ] Implement `_detectChatIntent()` with 4B model
   - [ ] Implement `_parseCommand()` for agent commands

3. **Simplify RAGService**
   - [ ] Remove tier management code
   - [ ] Keep only: `buildContext()`, `buildPrompt()`, `_formatSource()`
   - [ ] Update to use only qwen3:4B

4. **Test orchestrator**
   - [ ] Unit test intent detection
   - [ ] Unit test command parsing
   - [ ] Integration test with mock pipelines

---

### Phase 2: Chat Mode Pipelines (Week 2)

**Goal:** Implement all Chat Mode functionality

#### Tasks:
1. **Create ChatPipeline**
   - [ ] Create `services/pipelines/ChatPipeline.js`
   - [ ] Implement conversational response (streaming)
   - [ ] Implement context attachment handling
   - [ ] Test with/without context

2. **Implement Retrieval**
   - [ ] Update `PipelineOrchestrator._executeRetrieval()`
   - [ ] Integrate with EmbeddingStore
   - [ ] Add study search capability
   - [ ] Return video/study cards

3. **Implement CRUD Operations**
   - [ ] Update `PipelineOrchestrator._executeCRUD()`
   - [ ] Handle tag operations (add/remove)
   - [ ] Handle collection operations
   - [ ] Handle notes updates
   - [ ] Test with VideoEntryRepository

4. **Implement Exploration**
   - [ ] Update `PipelineOrchestrator._executeExploration()`
   - [ ] "Unwatched old" query
   - [ ] "Missing topics" analysis
   - [ ] "Recommendations" logic
   - [ ] Test with library queries

5. **Implement Save Study**
   - [ ] Update `PipelineOrchestrator._saveConversationAsStudy()`
   - [ ] Format conversation as markdown
   - [ ] Save to StudyRepository (no source videos)
   - [ ] Test study creation

---

### Phase 3: Agent Mode Pipelines (Week 3-4)

**Goal:** Implement all Agent Mode commands

#### Tasks:
1. **Create AnalysisPipeline (Standard Depth)**
   - [ ] Create `services/pipelines/AnalysisPipeline.js`
   - [ ] Implement Stage 1: Broad Retrieval
   - [ ] Implement Stage 2: Focused Retrieval
   - [ ] Implement Stage 3: Synthesis (single-pass)
   - [ ] Implement progress callbacks
   - [ ] Test with sample queries

2. **Enhance AnalysisPipeline (Depth Variants)**
   - [ ] Implement `--depth=quick` (summary-only)
   - [ ] Implement `--depth=deep` (multi-stage + multi-pass)
   - [ ] Add depth parameter parsing
   - [ ] Test all 3 depth levels

3. **Create ConnectionsPipeline**
   - [ ] Create `services/pipelines/ConnectionsPipeline.js`
   - [ ] Integrate ConnectionDiscovery.js
   - [ ] Implement `_groupByType()` method
   - [ ] Format results as connection map
   - [ ] Test with sample videos

4. **Create TimelinePipeline**
   - [ ] Create `services/pipelines/TimelinePipeline.js`
   - [ ] Implement semantic retrieval (Stage 1)
   - [ ] Implement dependency graph (Stage 2)
   - [ ] Implement topological sort (Stage 3)
   - [ ] Implement LLM refinement (Stage 4)
   - [ ] Format as learning path study
   - [ ] Test with sample topics

5. **Extend AnalysisPipeline for /gaps**
   - [ ] Add gap analysis mode
   - [ ] Implement concept extraction
   - [ ] Implement coverage analysis
   - [ ] Format as gap report
   - [ ] Test with sample domains

6. **Implement /compare variant**
   - [ ] Add comparison mode to AnalysisPipeline
   - [ ] Implement standard depth (per-video + synthesis)
   - [ ] Implement deep depth (multi-dimensional analysis)
   - [ ] Implement quick depth (summary-only)
   - [ ] Format as comparison study
   - [ ] Test all depth variants with video sets

---

### Phase 4: UI Implementation (Week 5)

**Goal:** Build mode-specific UIs

#### Tasks:
1. **Mode Switching**
   - [ ] Add toggle button to sidepanel
   - [ ] Implement mode state management
   - [ ] Persist mode to localStorage
   - [ ] Test mode switching

2. **Chat Mode Enhancements**
   - [ ] Add command palette overlay
   - [ ] Implement context indicator bar
   - [ ] Add "Add Context" buttons to retrieval results
   - [ ] Implement `/save-study` prompt
   - [ ] Test all chat commands

3. **Agent Mode UI**
   - [ ] Create Agent tab in sidepanel
   - [ ] Build command input component
   - [ ] Build progress tree component
   - [ ] Build result viewer component
   - [ ] Implement command history dropdown
   - [ ] Add help modal
   - [ ] Test all agent commands

4. **ContextSelector Modal**
   - [ ] Create modal component (overlay)
   - [ ] Implement search functionality
   - [ ] Add video/study filtering
   - [ ] Implement selection UI (checkboxes)
   - [ ] Wire to both Chat and Agent modes
   - [ ] Test selection workflow

---

### Phase 5: Integration & Polish (Week 6)

**Goal:** Wire everything together, test end-to-end

#### Tasks:
1. **Wire PipelineOrchestrator to UI**
   - [ ] Connect Chat Mode UI → `executeChat()`
   - [ ] Connect Agent Mode UI → `executeAgent()`
   - [ ] Implement progress callbacks
   - [ ] Test all user flows

2. **Study Creation Integration**
   - [ ] Test study creation from Agent Mode results
   - [ ] Test study creation from Chat Mode conversations
   - [ ] Verify studies appear in study viewer
   - [ ] Test study search in ContextSelector

3. **Error Handling**
   - [ ] Add error boundaries to UI
   - [ ] Handle LLM failures gracefully
   - [ ] Handle DB errors
   - [ ] Show user-friendly error messages

4. **Performance Optimization**
   - [ ] Parallelize LLM calls where possible
   - [ ] Add caching for embeddings
   - [ ] Optimize DB queries
   - [ ] Test with large libraries (100+ videos)

5. **Documentation**
   - [ ] Update README with new architecture
   - [ ] Create user guide for modes
   - [ ] Document all agent commands
   - [ ] Add JSDoc comments to all new services

6. **Testing**
   - [ ] End-to-end test: Chat Mode (all operations)
   - [ ] End-to-end test: Agent Mode (all commands)
   - [ ] End-to-end test: Mode switching
   - [ ] End-to-end test: Study creation & retrieval
   - [ ] User acceptance testing

---

## 📦 Migration Strategy

### Backward Compatibility

**Goal:** Don't break existing functionality during migration

#### Strategy:
1. **Keep old services during Phase 1-2**
   - Archive but don't delete
   - PipelineOrchestrator can coexist with old system
   - Test new system in parallel

2. **Feature flag for beta testing**
   - Add `usePipelineArchitecture` flag in settings
   - Default: false (use old system)
   - Beta testers: true (use new system)
   - Allow easy toggle for comparison

3. **Gradual cutover**
   - Phase 1-2: Build new system
   - Phase 3-4: Beta test with flag enabled
   - Phase 5: Default to new system
   - Phase 6: Remove old services

---

### Data Migration

**Good news:** No database schema changes needed!

- IndexedDB v8 schema (YouTubeCollections database) remains unchanged
- All stores compatible:
  - **videoEntries**: Video metadata + embeddings (768-dim Float32Array)
  - **transcriptChunks**: Chunked transcripts with embeddings
  - **studies**: User-created study documents
  - **categories**: Video categorization
  - **tags**: Video tagging system
  - **collections**: User-defined collections
  - **knowledgeConnections**: Video-to-video relationships
  - **conversations**: Chat history for studies
  - **userQueries**: Query logging for analytics
  - **toolExecutions**: Pipeline execution logs
- Only service layer is changing, not data layer
- Existing embeddings and connections remain valid

---

### Rollback Plan

If new architecture has critical issues:

1. **Immediate rollback**
   - Set feature flag to false
   - Old services still in `services/archive/`
   - Move them back to `services/`

2. **Partial rollback**
   - Keep some pipelines, revert others
   - E.g., keep Chat Mode new, revert Agent Mode

3. **Fix forward**
   - Prefer fixing issues over reverting
   - Use beta flag to limit impact

---

## 🎉 Success Criteria

### Architecture Goals

- ✅ Single model (qwen3:4B) for all operations
- ✅ No multi-tier management complexity
- ✅ No runtime tool-calling overhead
- ✅ Deterministic pipelines with visible progress
- ✅ Structured LLM calls that add depth

### User Experience Goals

- ✅ Clear mode separation (chat vs structured tasks)
- ✅ Visible progress for long operations
- ✅ Explainable results (connection reasons, theme groupings)
- ✅ Faster responses (parallelized LLM calls)
- ✅ Richer studies (multi-stage analysis)

### Technical Goals

- ✅ Reduced codebase complexity (~30% fewer lines)
- ✅ Fewer service dependencies (1 orchestrator vs 4 coordinators)
- ✅ Easier to test (fixed pipelines vs dynamic tool selection)
- ✅ Easier to extend (add new pipeline vs add new tool + schemas)

---

## 🔮 Future Enhancements (Post-MVP)

### 1. Custom Pipeline Builder (Power User Mode)
- UI to define custom pipelines
- Chain existing pipelines
- Save/share custom workflows

### 2. Pipeline Templates
- Pre-built templates: "Research Report", "Comparison Study", "Learning Path"
- One-click execution with parameter prompts

### 3. Study-to-Study Connections
- ConnectionDiscovery for studies (not just videos)
- Build "study graphs" showing knowledge evolution

### 4. Collaborative Studies
- Share studies with other users
- Merge insights from multiple perspectives

### 5. Advanced Visualizations
- Knowledge graphs (video → concept → study)
- Timeline visualizations (when concepts were learned)
- Gap heatmaps (visual representation of coverage)

---

## 📝 Summary

This architecture represents a **fundamental simplification** of the system:

**Before:**
- 3 LLM tiers, runtime model selection
- 5 tools with JSON schemas, runtime tool calling
- 4 orchestration layers (Coordinator → ChatService → RAGService → ToolAgent)
- 3-4 LLM calls per query (coordination overhead)
- Unclear when/why different models are used

**After:**
- 1 LLM (qwen3:4B) for everything
- 5 pipelines with fixed flows
- 1 orchestrator (PipelineOrchestrator)
- 2-30 LLM calls per query (depends on depth, all purposeful)
- Clear: Chat Mode vs Agent Mode, each command has visible steps

**The Key Insight:**
> "We don't need tool-calling when we know the steps ahead of time. We need pipelines."

This architecture embraces **simplicity** while maintaining **depth** through structured, multi-stage processing. 