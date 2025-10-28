# Phase 8 Design  
**Date**: October 27, 2025  
**Status**: Approved Decisions  


---
---

## Executive Summary

Phase 8 transforms the YouTube Knowledge Shelf from a **passive library** into an **interactive knowledge assistant**. Users will ask natural language questions and receive AI-generated answers synthesized from their video collection, with full source attribution and conversation context.

### Key Goals
- **Natural Language Queries**: Ask questions like "explain backpropagation in neural networks"
- **Semantic Search**: Use Phase 7's multi-chunk embeddings to find relevant video segments
- **Context-Aware RAG**: Synthesize answers from top-K similar videos (not just keyword matching)
- **Source Attribution**: Show which videos/chunks contributed to each answer
- **Conversation History**: Thread-based conversations with context retention
- **Streaming Responses**: Real-time AI response rendering for better UX

### Out of Scope (Future Phase)
- **Natural language video management** ("save this video about React") → Deferred to UI restructure phase
- **Voice input/output** → Future enhancement
- **Conversation branching** → Removed from scope (unnecessary complexity)

### Progressive Enhancement (Post-MVP)
- **Multi-modal search expansion** - AI-driven progressive deepening:
  - Initial answer uses summary chunks (fast, <16s)
  - AI can offer: "Would you like me to look at the actual video transcript for more detail?"
  - User approves → System searches transcripts/captions (slower, more precise)
  - Example: "Can you expand on backpropagation specifically?" → AI searches within previously cited videos
  - Requires: Transcript extraction (YouTube API), chunked transcript embeddings

---

## Architecture Overview

### High-Level Flow

```
User Question
    ↓
EmbeddingService.generateEmbedding(query)
    ↓
EmbeddingStore.findSimilar(queryEmbedding, topK=5)
    ↓
RAGService.buildContext(topVideos)
    ↓
ChatService.streamResponse(context + query)
    ↓
ChatUI.renderStreaming(responseChunks)
    ↓
UserQueryRepository.save(query, response, sources)
```

### Key Architectural Decisions

#### 1. **RAG Pattern: Query-Time Retrieval**
- **Retrieve** relevant videos using semantic search (Phase 7 foundation)
- **Augment** user query with video summaries/chunks
- **Generate** answer using Ollama chat model

**Why this pattern?**
- Matches modern RAG systems (LangChain, LlamaIndex)
- Fresh relevance on every query (no stale pre-computed answers)
- Simple to implement (no vector databases, just IndexedDB + cosine similarity)

#### 2. **Multi-Chunk Strategy for Precision**
- Phase 7 stores ~15 chunks per video (each chunk embedded separately)
- Query matches against **all chunks** across all videos
- Return **best-matching chunk per video** for context building
- Enables finding specific explanations, not just holistic topics

**Example**:
```
Query: "explain backpropagation using chain rule"
↓
Find top-5 matching chunks:
1. Video A, Chunk 3: "Backpropagation applies chain rule..." (score: 0.87)
2. Video B, Chunk 7: "Chain rule derivatives in neural nets..." (score: 0.82)
3. Video C, Chunk 2: "Gradient descent and backprop..." (score: 0.78)
↓
Build context from these 3 chunks + video metadata
```

#### 3. **Streaming for Responsiveness**
- Ollama supports SSE (Server-Sent Events) streaming
- Display AI response token-by-token as it generates
- Better UX than "loading spinner for 10 seconds"

**Search Progress Indicators**:
- Show **micro-status updates** during processing:
  - Phase 1: "🔍 Searching your library..." (embedding generation)
  - Phase 2: "📚 Finding relevant videos..." (semantic search)
  - Phase 3: "✨ Crafting answer..." (streaming begins)
- Small, non-intrusive spinner in chat bubble
- User always knows what's happening (no dead air)

#### 4. **Session-Based Conversation History**
- Each chat session gets unique `sessionId`
- Multiple queries in same session share context
- Enable conversation branching (future: fork at any message)

---
#### 5. **Source Re-Ranking for Quality**
- Initial semantic search returns top-10 candidates
- Use LLM (Ollama) to **re-rank** these candidates for relevance
- Return top-5 re-ranked sources for context building
- Improves precision of sources cited in answers

## UI/UX Design

### Tab Structure
Add **"Chat"** tab to existing sidepanel tabs:

```
┌─────────────────────────────────────────────────┐
│ [ Library ] [ Collections ] [ Settings ] [Chat]│ ← NEW TAB
└─────────────────────────────────────────────────┘
```

### Chat Tab Layout

```
┌───────────────────────────────────────────────────┐
│ Chat with Your Library          [New Chat] [•••] │ ← Header
├───────────────────────────────────────────────────┤
│                                                   │
│  👤 User:                                         │
│  explain backpropagation using chain rule         │
│                                                   │
│  🤖 AI:                                           │
│  Backpropagation is a fundamental algorithm in    │
│  neural networks that uses the **chain rule** to  │
│  compute gradients. According to Source 1, it     │
│  works by...                                      │
│                                                   │
│  📚 Sources (3):                                  │
│  ┌─────────────────────────────────────────────┐ │
│  │ 1 Neural Network Fundamentals               │ │
│  │   3Blue1Brown • Chunk 3/15 • 87% match      │ │
│  │   [👁️ Preview]                              │ │
│  ├─────────────────────────────────────────────┤ │
│  │ 2 Backprop Math Explained                   │ │
│  │   StatQuest • Chunk 7/12 • 82% match        │ │
│  │   [👁️ Preview]                              │ │
│  └─────────────────────────────────────────────┘ │
│                                                   │
│  👤 User:                                         │
│  can you give me a code example in Python?        │
│                                                   │
│  🤖 AI: [Streaming...▋]                          │
│                                                   │
│                                                   │ ← Scroll area
├───────────────────────────────────────────────────┤
│ ┌─────────────────────────────────────────────┐ │
│ │ Ask a question about your videos...         │ │ ← Input
│ │                                             │ │
│ └─────────────────────────────────────────────┘ │
│                                    [Send] [🎤]  │ ← Actions
└───────────────────────────────────────────────────┘
```

### Interaction Patterns

#### 1. **Sending a Message**
1. User types question in textarea
2. Press Enter (or click Send)
3. Message appears immediately as user bubble
4. AI bubble appears with loading spinner
5. Streaming begins - text appears token by token
6. Sources render below completed answer
7. Input clears, ready for next question

#### 2. **Source Preview**
```
Click "👁️ Preview" on any source:
  ↓
Open PreviewModal (reuse Phase 4 component)
  ↓
Show video metadata + matched chunk highlighted
  ↓
Option to "Watch on YouTube" or "Edit Entry"
```

#### 3. **New Conversation**
```
Click "New Chat" button:
  ↓
Confirm: "Start new conversation? Current chat will be saved."
  ↓
Create new sessionId
  ↓
Clear chat UI, show welcome message
```

### Mobile Responsiveness
- Single-column layout (already optimized in `sidepanel.html`)
- Input textarea auto-expands (max 5 lines)
- Source cards stack vertically on narrow screens
- Swipe left on message to see timestamp/actions


## ✅ APPROVED DECISIONS

### 1. Model Selection ✅
**Decision**: 
- **Default**: `qwen3:4b` (already in use, good balance)
- **User choice**: Settings tab allows 8b, 14b for high-end systems
- **Auto-download**: 4b auto-downloads (core), larger models show as recommendations
- **Context extension**: Leverage Ollama's `num_ctx` parameter to exceed 4096 tokens

**Action Items**:
- [ ] Research Ollama API options: `num_ctx`, structured outputs, thinking mode
- [ ] Benchmark on 8GB vs 16GB VRAM systems
- [ ] Test extended context windows (8192, 16384 tokens)

### 2. Context Window Management ✅  
**Decision**: **Quality over speed** (user preference)
- Default `topK=5` (5 videos)
- Extend context using `num_ctx` (test 8192, 16384 on 16GB VRAM)
- **No user settings** - design makes optimal decision
- Accept slower responses (10-20s) for better quality

**Token Allocation** (8192 tokens):
- Conversation history: ~1000 tokens
- Video chunks: ~6000 tokens (up to 10 chunks)
- System prompt: ~500 tokens
- Reserved for response: ~700 tokens

### 3. Conversation History Depth ✅
**Decision**: Sliding window with summarization
- <10 messages: Include all history
- ≥10 messages: Summarize messages 1-7, include last 3 full
- **Reuse existing `Summarizer` service** (clean integration)

### 4. Source Re-ranking ✅
**Decision**: **Always enabled** for quality
- Semantic search → top-10 candidates
- Re-rank with LLM (start with `qwen3:4b`, optimize if needed)
- Return top-5 re-ranked sources
- **No user setting** - always on for best experience
- Target latency: <1s for 10 chunks

**Model Strategy**:
- **Start**: Use `qwen3:4b` (already loaded, no extra model)
- **If latency >1s**: Test `qwen3:2b` (~500ms target)
- **If still slow**: Fall back to `qwen3:1b` (fastest)
- **Benefit**: Simpler (one model), measure before optimizing

**Action Items**:
- [ ] Benchmark `qwen3:4b` for re-ranking (10 chunks, measure latency)
- [ ] If >1s, test `qwen3:2b` and `qwen3:1b` as fallbacks
- [ ] Only auto-download additional models if 4b proves too slow

### 5. Streaming Responses ✅
**Decision**: **Always enabled**
- No user toggle (design decision for UX)
- Graceful error handling (don't retry non-streaming)
- Progress indicators: "🔍 Searching...", "✨ Crafting answer..."

### 6. Branching UI ❌ 
**Decision**: **REMOVED FROM SCOPE**
### 7. Ollama Model Download ✅
**Decision**: Minimal auto-download, optimize later
- **Auto-download** (first use):
  - `qwen3:4b` - Chat AND re-ranking model (~2.5GB)
  - Total: ~2.5GB (single model strategy)
- **Conditional download** (only if 4b too slow for re-ranking):
  - `qwen3:2b` - Faster re-ranking (~1.5GB)
  - `qwen3:1b` - Fastest re-ranking (~1GB)
- **Recommended** (user choice in Settings):
  - `qwen3:8b` for 16GB VRAM (~5GB)
  - `qwen3:14b` for high-end (~8GB)dels
- **Auto-download** (first use):
  - `qwen3:4b` - Chat model (~2.5GB)
  - `qwen3:1b` or `2b` - Re-ranking (~1GB)
  - Total: ~3.5GB
- **Recommended** (user choice):
  - `qwen3:8b` for 16GB VRAM (~5GB)
  - `qwen3:14b` for high-end (~8GB)

### 8. Error Handling ✅
**Decision**: **Conversational, helpful messages**

**Examples**:

```
No videos in library:
🤖: "Sorry, but I couldn't find any saved videos in your library yet. 
     Would you like to start by saving some YouTube videos? 
     Just click the extension icon while watching a video!"

No matches:
🤖: "Hmm, I couldn't find relevant videos in your library for this question. 
     Would you like to try rephrasing your question? Or maybe the videos 
     you need aren't saved yet?"

Ollama offline:
⚠️: "Ollama is not running. Please start Ollama to use chat.
     
     Run this command:
     $ ollama serve
     
     [Check Again]"

Streaming error:
❌: "Something went wrong while generating the answer.
     This usually means Ollama encountered an issue.
     
     [Try Again] [Report Issue]"
```

**Principles**:
- Conversational tone (AI speaks like helpful assistant)
- Actionable (always suggest next steps)
- Informal language (friendly, not technical)
- No blame (never "you did X wrong")

### 9. Token Usage Tracking ✅
**Decision**: **Not user-facing**
- Internal logging only (`console.log` in dev mode)
- No UI display
- Helps optimize performance

### 10. Multi-Language Support ✅
**Decision**: **English priority**, no special handling
- Works out-of-box (embeddinggemma, qwen3 are multilingual)
- Test with English first
- Document as "should work" for other languages

---

## 🆕 NEW FEATURES TO ADD

### Progressive Multi-Modal Search (Post-MVP)
**Concept**: AI-driven progressive deepening

**Flow**:
```
User: "explain backpropagation"
↓
AI searches summaries → Answers (fast, <16s)
↓
AI offers: "Would you like me to look at the actual video transcript for more detail?"
↓
User: "yes, expand on chain rule"
↓
AI searches transcripts of previously cited videos → Detailed answer
```

**Implementation**:
- Phase 8 MVP: Summary search only
- Future: Add transcript search on-demand
- Requires: YouTube API transcript extraction, chunked transcript embeddings

**Action Items**:
- [ ] Design AI phrasing for "dive deeper" offers
- [ ] Research transcript extraction (YouTube API vs third-party)
- [ ] Plan transcript chunking strategy

### Search Progress Indicators
**Requirements**:
- Micro-status updates during processing
- Small, non-intrusive spinners
- Clear phase communication

**Phases**:
1. "🔍 Searching your library..." (embedding generation: ~70ms)
2. "📚 Finding relevant videos..." (semantic search: ~100-200ms)
3. "✨ Crafting answer..." (streaming begins)

**UX**:
- Show in AI message bubble before streaming
- Replace with answer content when streaming starts
- User always knows what's happening

### Message Actions (No Branching)
**Simple Actions**:
```html
<div class="message-actions">
  <button class="copy-btn">📋 Copy</button>
  <button class="regenerate-btn">🔄 Regenerate</button>
</div>
```

**Regenerate Behavior**:
- Reuses same semantic search results (no re-embedding)
- Varies temperature for different answer
- Replaces message in-place
- No branching complexity

---

## 🔬 RESEARCH NEEDED

### Ollama API Capabilities
- [ ] **Extended context**: Test `num_ctx=8192` and `num_ctx=16384`
- [ ] **Structured outputs**: Improve citation accuracy?
- [ ] **Thinking mode**: Trade speed for reasoning quality?
### Re-ranking Model Selection
- [ ] **Phase 1**: Benchmark `qwen3:4b` for re-ranking
  - Measure latency (10 chunks, target: <1s)
  - Assess quality (relevance accuracy)
  - Check VRAM usage (ensure no OOM on 8GB systems)
- [ ] **Phase 2** (only if 4b >1s): Test smaller models
  - Benchmark `qwen3:2b` (target: <700ms)
  - Benchmark `qwen3:1b` (target: <500ms)
  - Compare quality vs speed trade-off
- [ ] **Decision**: Use 4b if <1s, otherwise smallest model that meets quality bar
- [ ] Speed measurement (target: <500ms for 10 chunks)
- [ ] VRAM usage (ensure works on 8GB systems)

### Conversation Summarization
- [ ] Test existing `Summarizer` service with conversation history
- [ ] Token budget for summaries (~500 tokens max)
- [ ] Quality of summarized context (does it preserve important details?)

---

## ✅ FINAL DESIGN DECISIONS

### Metadata-Aided Search ✅ DECIDED
**Decision**: **Hybrid approach with soft boosting** (Option D)
- Use tags/categories/collections as **soft boost** to similarity scores
- **No user-facing controls** - AI uses metadata automatically
- Keeps UI simple, no decision burden on user
- Improves precision without filtering out relevant results

**Implementation**:
```javascript
// Pseudo-code for soft boosting
const baseScore = cosineSimilarity(queryEmbedding, videoEmbedding);

// Apply metadata boosts (multiplicative)
let boostedScore = baseScore;

// Category match: +20% boost
if (videoCategory matches queryContext) {
  boostedScore *= 1.2;
}

// Tag match: +10% boost per matching tag (max +30%)
const matchingTags = intersection(videoTags, queryRelatedTags);
boostedScore *= (1 + Math.min(matchingTags.length * 0.1, 0.3));

// Collection relevance: +15% boost if in active collection
if (video in activeCollection) {
  boostedScore *= 1.15;
}

return boostedScore;
```

**Key Principles**:
- Semantic similarity is primary signal (base score)
- Metadata provides secondary boost (doesn't override)
- No hard filtering (all videos remain searchable)
- AI-driven, invisible to user

**Action Items**:
- [ ] Implement soft boost algorithm in `EmbeddingStore`
- [ ] Extract query context (detect topics/categories from question)
- [ ] Tune boost multipliers (test with real queries)

### Progressive Multi-Modal Phrasing ✅ DECIDED
**Decision**: AI-generated offers with slight informal tone

**Phrasing Guidelines**:
- **Tone**: Slightly informal, helpful, not pushy
- **Frequency**: Always offer (after every answer)
- **Wording**: Acknowledge uncertainty ("see if I can find more detail")
- **Variety**: AI generates variations based on examples (not locked templates)

**Example Phrases** (AI generates from these patterns):
```
✅ "Would you like me to look at the actual video transcript and see if I can find more detail?"
✅ "I can dig deeper into Source 1's explanation if you'd like. Want me to check the full video?"
✅ "Want to expand on the chain rule explanation from Source 1?"
✅ "Shall I search the video transcripts to see if there's more on this topic?"
```

**UI Placement**: **In chat as answer text** (not separate button)
```
🤖 AI Answer:
"Backpropagation uses the chain rule to compute gradients...
(full answer here)

Would you like me to look at the actual video transcript 
and see if I can find more detail? 🔍"

[User can respond: "yes" / "expand on X" / ask new question]
```

**Implementation**:
- AI appends offer to every answer (part of system prompt)
- User responds naturally ("yes", "no thanks", "expand on X")
- ChatService detects intent → triggers transcript search if approved
- If deeper search fails, wording acknowledges: "I checked, but couldn't find additional details in the transcript"

**Action Items**:
- [ ] Add offer phrasing to system prompt template
- [ ] Implement intent detection (is user approving deeper search?)
- [ ] Design fallback messages (if transcript search yields no new info)

---
## 📋 Summary of Final Architecture

**Principles Established**:
- **Quality over speed** (user priority)
- **Design makes decisions** (minimal user settings)
- **Conversational tone** (AI as helpful assistant)
- **Progressive enhancement** (MVP → advanced features)
- **Invisible intelligence** (metadata boosting works behind the scenes)
- **Humble AI** (acknowledges uncertainty in offers)

---

**Document Status**: ✅ **APPROVED - All Decisions Finalized**  
**Next Review**: After research phase (Ollama API, re-ranking benchmarks, soft boost testing)  
**Ready for**: Implementation spec creation (Phase 8.1)
