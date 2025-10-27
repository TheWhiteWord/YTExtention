# Phase 8: Conversational Chat RAG - Design Document

**Version**: 1.0.0 Draft  
**Created**: October 27, 2025  
**Status**: Design Phase - For Discussion

## Table of Contents
1. [Executive Summary](#executive-summary)
2. [Architecture Overview](#architecture-overview)
3. [Core Components](#core-components)
4. [Data Flow & Processing](#data-flow--processing)
5. [UI/UX Design](#uiux-design)
6. [Source Attribution](#source-attribution)
7. [Conversation History & Branching](#conversation-history--branching)
8. [Integration Points](#integration-points)
9. [Implementation Phases](#implementation-phases)
10. [Open Questions](#open-questions)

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

## Core Components

### 1. ChatService (NEW)
**Location**: `services/ChatService.js`

**Responsibilities**:
- Orchestrate RAG pipeline (retrieve → augment → generate)
- Stream chat responses from Ollama
- Build prompts from retrieved context
- Handle conversation history

**Key Methods**:
```javascript
class ChatService {
  /**
   * Ask a question and get streaming response
   * @param {string} question - User's natural language question
   * @param {Object} options - Query options
   * @param {string} options.sessionId - Conversation session ID
   * @param {number} options.topK - Number of videos to retrieve (default: 5)
   * @param {number} options.minSimilarity - Similarity threshold (default: 0.3)
   * @param {Function} options.onChunk - Callback for streaming chunks
   * @returns {Promise<ChatResponse>}
   */
  async askQuestion(question, options = {}) {}
  
  /**
   * Build RAG context from retrieved videos
   * @param {Array} retrievedVideos - Top-K similar videos with chunks
   * @param {string} question - User question
   * @returns {string} - Formatted context prompt
   */
  buildRAGContext(retrievedVideos, question) {}
  
  /**
   * Stream chat response from Ollama
   * @param {string} prompt - Full RAG prompt (context + question)
   * @param {Function} onChunk - Callback for each response chunk
   * @returns {Promise<string>} - Complete response
   */
  async streamChatResponse(prompt, onChunk) {}
}
```

**Example Usage**:
```javascript
const chatService = new ChatService();

const response = await chatService.askQuestion(
  "explain backpropagation using chain rule",
  {
    sessionId: 'session_123',
    topK: 5,
    minSimilarity: 0.4,
    onChunk: (chunk) => {
      chatUI.appendText(chunk); // Real-time rendering
    }
  }
);

// response = {
//   answer: "Backpropagation is...",
//   sources: [
//     { videoId, title, chunkIndex, similarityScore },
//     ...
//   ],
//   sessionId: 'session_123',
//   queryId: 'query_456',
//   processingTime: 3245
// }
```

### 2. RAGService (NEW)
**Location**: `services/RAGService.js`

**Responsibilities**:
- Build context from retrieved videos
- Format prompt templates for chat models
- Manage context window limits (e.g., max 4096 tokens)

**Key Methods**:
```javascript
class RAGService {
  /**
   * Build context string from retrieved videos
   * @param {Array} retrievedVideos - Videos with matched chunks
   * @param {number} maxTokens - Max context length (default: 3000)
   * @returns {string} - Formatted context
   */
  buildContext(retrievedVideos, maxTokens = 3000) {
    let context = "# Relevant Video Content\n\n";
    
    for (const { video, matchedChunk, matchedChunkIndex, similarityScore } of retrievedVideos) {
      context += `## Source ${i + 1}: ${video.title}\n`;
      context += `**Channel**: ${video.channelTitle}\n`;
      context += `**Relevance**: ${(similarityScore * 100).toFixed(0)}%\n\n`;
      context += `${matchedChunk}\n\n`;
      context += `---\n\n`;
    }
    
    return this.truncateToTokenLimit(context, maxTokens);
  }
  
  /**
   * Generate chat prompt with RAG context
   * @param {string} context - Retrieved video content
   * @param {string} question - User question
   * @param {Array} conversationHistory - Previous messages
   * @returns {string} - Full prompt
   */
  buildPrompt(context, question, conversationHistory = []) {
    return `
You are a helpful AI assistant answering questions based on the user's YouTube video library.

${context}

## Conversation History
${conversationHistory.map(msg => `${msg.role}: ${msg.content}`).join('\n')}

## User Question
${question}

## Instructions
- Answer using ONLY information from the sources above
- Cite sources by number (e.g., "According to Source 2...")
- If sources don't contain relevant info, say "I don't have enough information in your library"
- Be concise but comprehensive
- Use markdown formatting for readability
    `.trim();
  }
}
```

### 3. ChatUI (NEW)
**Location**: `lib/ChatUI.js`

**Responsibilities**:
- Render chat interface in sidepanel
- Handle user input and message submission
- Stream response rendering (token-by-token)
- Display source attributions
- Manage conversation sessions

**UI Structure**:
```html
<div class="chat-container">
  <!-- Header -->
  <div class="chat-header">
    <h3>Chat with Your Library</h3>
    <button class="new-chat-btn">New Conversation</button>
  </div>
  
  <!-- Messages Area (scrollable) -->
  <div class="chat-messages" id="chatMessages">
    <!-- Message bubbles rendered here -->
  </div>
  
  <!-- Input Area (fixed bottom) -->
  <div class="chat-input-container">
    <textarea 
      id="chatInput" 
      placeholder="Ask a question about your videos..."
      rows="2"
    ></textarea>
    <button id="sendChatBtn" class="btn-primary">Send</button>
  </div>
</div>
```

**Message Rendering**:
```javascript
class ChatUI {
  /**
   * Render user message
   */
  renderUserMessage(text) {
    const messageEl = document.createElement('div');
    messageEl.className = 'chat-message user-message';
    messageEl.innerHTML = `
      <div class="message-content">${this.escapeHtml(text)}</div>
      <div class="message-timestamp">${this.formatTime(new Date())}</div>
    `;
    this.messagesContainer.appendChild(messageEl);
    this.scrollToBottom();
  }
  
  /**
   * Render AI message with streaming
   */
  async renderAIMessageStreaming(onChunk) {
    const messageEl = document.createElement('div');
    messageEl.className = 'chat-message ai-message';
    messageEl.innerHTML = `
      <div class="message-content" id="streamingContent"></div>
      <div class="message-sources" id="messageSources"></div>
      <div class="message-timestamp">${this.formatTime(new Date())}</div>
    `;
    this.messagesContainer.appendChild(messageEl);
    
    const contentEl = messageEl.querySelector('#streamingContent');
    let fullText = '';
    
    // Stream chunks
    await onChunk((chunk) => {
      fullText += chunk;
      contentEl.innerHTML = this.markdownToHtml(fullText) + '<span class="cursor">▋</span>';
      this.scrollToBottom();
    });
    
    // Remove cursor when complete
    contentEl.innerHTML = this.markdownToHtml(fullText);
  }
  
  /**
   * Render source attributions below message
   */
  renderSources(sources) {
    const sourcesEl = document.getElementById('messageSources');
    
    sourcesEl.innerHTML = `
      <div class="sources-header">Sources (${sources.length})</div>
      <div class="sources-list">
        ${sources.map((source, i) => `
          <div class="source-item" data-video-id="${source.videoId}">
            <span class="source-number">${i + 1}</span>
            <div class="source-details">
              <div class="source-title">${source.title}</div>
              <div class="source-meta">
                ${source.channelTitle} • 
                Chunk ${source.chunkIndex + 1}/${source.totalChunks} • 
                ${(source.similarityScore * 100).toFixed(0)}% match
              </div>
            </div>
            <button class="source-preview-btn" data-video-id="${source.videoId}">
              👁️ Preview
            </button>
          </div>
        `).join('')}
      </div>
    `;
    
    // Attach event listeners for preview buttons
    sourcesEl.querySelectorAll('.source-preview-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const videoId = e.target.dataset.videoId;
        this.showVideoPreview(videoId);
      });
    });
  }
}
```

### 4. Enhanced UserQueryRepository
**Location**: `models/UserQueryRepository.js` (EXISTS - needs extension)

**New Fields for Chat Context**:
```javascript
{
  queryId: 'query_123',
  sessionId: 'session_456',
  userInput: 'explain backpropagation',
  
  // NEW: Conversation context
  conversationContext: {
    messageIndex: 3,           // Position in conversation
    parentQueryId: 'query_120', // Previous message (for threading)
    branchPoint: null,          // If branched, original queryId
    contextVideos: ['vid1', 'vid2'] // Videos used in context
  },
  
  // NEW: Response metadata
  response: {
    answer: '...',
    sources: [
      {
        videoId: 'vid1',
        title: '...',
        chunkIndex: 2,
        chunkText: '...',
        similarityScore: 0.87
      }
    ],
    model: 'qwen3:4b',
    streamingEnabled: true,
    tokensGenerated: 342
  },
  
  // Existing fields...
  intent: 'learn',
  createdAt: '2025-10-27T...',
  respondedAt: '2025-10-27T...'
}
```

**New Methods**:
```javascript
class UserQueryRepository {
  /**
   * Get conversation thread (all queries in session, ordered)
   */
  async getConversationThread(sessionId) {
    const queries = await this.getBySession(sessionId);
    
    // Build tree structure for branching support
    return this.buildConversationTree(queries);
  }
  
  /**
   * Create branch point (fork conversation)
   */
  async createBranch(originalQueryId, newQuestion) {
    const original = await this.findById(originalQueryId);
    
    const branchedQuery = await this.create({
      sessionId: original.sessionId,
      userInput: newQuestion,
      intent: original.intent,
      conversationContext: {
        messageIndex: original.conversationContext.messageIndex + 1,
        parentQueryId: originalQueryId,
        branchPoint: originalQueryId // Mark as branch
      }
    });
    
    return branchedQuery;
  }
}
```

---

## Data Flow & Processing

### Complete RAG Pipeline

```
┌─────────────────────────────────────────────────────────────┐
│ 1. USER INPUT                                                │
│ "explain backpropagation using chain rule"                   │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. EMBEDDING GENERATION (EmbeddingService)                   │
│ - Generate 768-dim embedding for query                       │
│ - Time: ~70ms                                                 │
│ - Model: embeddinggemma:latest                               │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. SEMANTIC SEARCH (EmbeddingStore)                          │
│ - Compare query embedding against all video chunks           │
│ - Find top-K videos (default K=5)                            │
│ - Return best-matching chunk per video                       │
│ - Time: ~100-200ms for 1000 videos × 15 chunks               │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. CONTEXT BUILDING (RAGService)                             │
│ - Extract matched chunks from top-K videos                   │
│ - Format as markdown context (sources 1-5)                   │
│ - Include video metadata (title, channel, relevance)         │
│ - Truncate to fit model context window (max ~3000 tokens)    │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 5. PROMPT GENERATION (RAGService)                            │
│ - System prompt: "Answer using only these sources..."        │
│ - Context: Retrieved video chunks                            │
│ - Conversation history: Previous 3-5 messages                │
│ - User question: Current query                               │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 6. STREAMING RESPONSE (ChatService + OllamaAPIClient)        │
│ - POST to Ollama /api/generate with stream=true              │
│ - Parse SSE chunks as they arrive                            │
│ - Emit chunks to UI for real-time rendering                  │
│ - Time: 5-15 seconds for 300-500 tokens                      │
│ - Model: qwen3:4b (or user preference)                       │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 7. RESPONSE RENDERING (ChatUI)                               │
│ - Stream tokens into message bubble                          │
│ - Parse markdown (bold, lists, code blocks)                  │
│ - Render source attributions below answer                    │
│ - Enable source preview (click to see full video)            │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 8. PERSISTENCE (UserQueryRepository)                         │
│ - Save query + response to IndexedDB                         │
│ - Link to session for conversation history                   │
│ - Store source attributions for provenance                   │
└─────────────────────────────────────────────────────────────┘
```

### Performance Targets
- **Query Embedding**: <100ms (Phase 7 validated: ~70ms)
- **Semantic Search**: <200ms for 15K chunks (Phase 7 validated: ~100-200ms)
- **Context Building**: <50ms (string concatenation)
- **Streaming Start**: <1s (time to first token)
- **Full Response**: 5-15s (depends on answer length)
- **Total Time to Answer**: <16 seconds worst case

---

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

#### 3. **Conversation Branching (Future)**
```
Hover over any AI message:
  ↓
Show "↪️ Branch from here" button
  ↓
Click → Fork conversation at that point
  ↓
New session created with shared history up to branch point
```

#### 4. **New Conversation**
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

---

## Source Attribution

### Why It Matters
- **Trust**: Users see exactly where answers come from
- **Verification**: Click through to watch source videos
- **Discovery**: Find related content in library
- **Debugging**: Understand why AI gave specific answer

### Attribution Data Structure

Each AI response includes:
```javascript
{
  answer: "Backpropagation uses chain rule...",
  sources: [
    {
      videoId: 'vid_123',
      videoEntryId: 'entry_456',
      title: 'Neural Network Fundamentals',
      channelTitle: '3Blue1Brown',
      thumbnailUrl: 'https://...',
      
      // Matched chunk details
      chunkIndex: 2,          // 0-based index
      chunkText: 'Backpropagation applies chain rule to compute gradients...',
      totalChunks: 15,
      
      // Similarity score
      similarityScore: 0.87,  // 0.0-1.0
      
      // Video metadata
      publishedAt: '2023-05-12T...',
      durationSeconds: 1200,
      canonicalUrl: 'https://youtube.com/watch?v=abc123'
    },
    // ... more sources
  ],
  
  // Aggregated metrics
  totalSourcesUsed: 3,
  averageSimilarity: 0.82,
  coverageScore: 0.91  // How well sources cover the question
}
```

### Rendering Sources

**Compact View** (below each message):
```html
<div class="message-sources">
  <div class="sources-header">📚 Sources (3)</div>
  <div class="sources-list">
    <div class="source-item">
      <span class="source-number">1</span>
      <div class="source-details">
        <div class="source-title">Neural Network Fundamentals</div>
        <div class="source-meta">3Blue1Brown • 87% match</div>
      </div>
      <button class="source-preview-btn">👁️</button>
    </div>
    <!-- More sources... -->
  </div>
</div>
```

**Expanded View** (modal on click):
```html
<div class="source-modal">
  <div class="source-header">
    <img src="thumbnail.jpg" class="source-thumbnail" />
    <div>
      <h3>Neural Network Fundamentals</h3>
      <p>3Blue1Brown • Published May 12, 2023 • 20:00</p>
    </div>
  </div>
  
  <div class="source-chunk">
    <div class="chunk-label">Matched Section (Chunk 3/15)</div>
    <div class="chunk-text">
      Backpropagation applies the chain rule to compute gradients...
    </div>
  </div>
  
  <div class="source-actions">
    <button class="btn-primary">▶️ Watch on YouTube</button>
    <button class="btn-secondary">✏️ Edit Entry</button>
  </div>
</div>
```

### Citation in Answers

AI will cite sources using **inline references**:
```
"According to Source 1, backpropagation uses the chain rule to compute 
gradients by propagating errors backward through the network."
```

**Prompt Engineering for Citations**:
```javascript
const systemPrompt = `
You are answering based on the user's video library. 
ALWAYS cite your sources using "Source 1", "Source 2", etc.

Example:
"According to Source 1, neural networks use activation functions..."
"Source 2 explains that convolutional layers extract spatial features..."

If sources conflict, mention both:
"Source 1 suggests X, while Source 2 proposes Y..."
`;
```

---

## Conversation History & Branching

### Session Management

**Session Lifecycle**:
```
User opens Chat tab
    ↓
Check for active session in localStorage
    ↓
    ├─ Found: Resume existing conversation
    │  Load messages from UserQueryRepository
    │  Display full conversation history
    │
    └─ Not Found: Create new session
       Generate sessionId: 'session_' + timestamp + '_' + random
       Show welcome message
       Save sessionId to localStorage
```

**Session Persistence**:
```javascript
// localStorage key
'ytextension_chat_activeSession' → 'session_123'

// IndexedDB (UserQueryRepository)
{
  sessionId: 'session_123',
  queries: [
    { queryId: 'query_1', userInput: '...', response: {...} },
    { queryId: 'query_2', userInput: '...', response: {...} },
    // ...
  ]
}
```

### Conversation Context Window

**Problem**: Including full conversation history in every prompt exceeds context limits

**Solution**: Sliding context window
```javascript
class ChatService {
  buildConversationContext(sessionId, maxMessages = 5) {
    const queries = await this.userQueryRepo.getBySession(sessionId);
    
    // Take last N messages
    const recentQueries = queries.slice(-maxMessages);
    
    // Format as conversation history
    const history = recentQueries.flatMap(q => [
      { role: 'user', content: q.userInput },
      { role: 'assistant', content: q.response.answer }
    ]);
    
    return history;
  }
}
```

**Context Window Strategy**:
- **Short conversations** (<5 messages): Include all history
- **Long conversations** (>5 messages): Include last 5 + session summary
- **Very long** (>20 messages): Generate conversation summary, include last 3 messages

### Branching (Future Enhancement)

**Use Case**: User wants to explore alternative answers
```
Conversation:
1. User: "explain backpropagation"
2. AI: "Backpropagation is..."
3. User: "show me Python code"
4. AI: "Here's an example..."
   ↓
   User clicks "↪️ Branch" on message 2
   ↓
   New conversation starts at message 2
   ↓
5. User: "compare backprop to other methods"
6. AI: "Compared to gradient descent..."
```

**Data Structure**:
```javascript
{
  queryId: 'query_5',
  sessionId: 'session_123_branch_1',  // New session for branch
  conversationContext: {
    messageIndex: 3,
    parentQueryId: 'query_2',  // Where branch started
    branchPoint: 'query_2',
    sharedHistory: ['query_1', 'query_2']  // Messages before branch
  }
}
```

**UI for Branching**:
```html
<!-- Hover over any AI message -->
<div class="message-actions">
  <button class="branch-btn" title="Start new conversation from here">
    ↪️ Branch
  </button>
  <button class="copy-btn">📋 Copy</button>
  <button class="regenerate-btn">🔄 Regenerate</button>
</div>
```

---

## Integration Points

### 1. **With Phase 7 (Semantic Search)**
- ✅ Already implemented: `EmbeddingService.generateEmbedding()`
- ✅ Already implemented: `EmbeddingStore.findSimilar()`
- 🆕 Extension: Return matched chunk text along with video
- 🆕 Extension: Support context window truncation

**Changes Needed**:
```javascript
// EmbeddingStore.findSimilar() enhancement
static async findSimilar(queryEmbedding, topK, minSimilarity) {
  // ... existing logic ...
  
  return topResults.map(result => ({
    ...result,
    matchedChunk: video.chunkTexts[result.matchedChunkIndex],  // ✅ Already returned
    totalChunks: video.chunkEmbeddings.length  // ✅ Already returned
  }));
}
```

### 2. **With UserQueryRepository**
- ✅ Already implemented: Session management, query storage
- 🆕 Extension: Add `conversationContext` field
- 🆕 Extension: Add `response.sources` field

**Schema Migration**:
```javascript
// Update existing queries to include new fields
async migrateToV4() {
  const queries = await this.getAll();
  
  for (const query of queries) {
    if (!query.conversationContext) {
      query.conversationContext = {
        messageIndex: 0,
        parentQueryId: null,
        branchPoint: null,
        contextVideos: []
      };
    }
    
    if (!query.response.sources) {
      query.response.sources = [];
    }
    
    await this.update(query.queryId, query);
  }
}
```

### 3. **With Sidepanel UI**
- ✅ Tab structure already exists (Library, Collections, Settings)
- 🆕 Add **Chat** tab
- 🆕 Add tab routing logic
- 🆕 Add chat stylesheet

**Implementation**:
```javascript
// sidepanel.js - Add chat tab
function initializeChatTab() {
  const chatTab = document.getElementById('chatTab');
  const chatPane = document.getElementById('chatPane');
  
  chatTab.addEventListener('click', () => {
    setActiveTab('chat');
    chatUI.initialize();
  });
}

// sidepanel.html - Add chat tab
<div class="sidepanel-tabs">
  <button class="sidepanel-tab active" data-tab="library">Library</button>
  <button class="sidepanel-tab" data-tab="collections">Collections</button>
  <button class="sidepanel-tab" data-tab="settings">Settings</button>
  <button class="sidepanel-tab" data-tab="chat">Chat</button> <!-- NEW -->
</div>
```

### 4. **With OllamaAPIClient**
- ✅ Already implemented: `generate()` method
- 🆕 Extension: Add streaming support
- 🆕 Extension: Parse SSE (Server-Sent Events)

**Streaming Implementation**:
```javascript
// OllamaAPIClient.js - Add streaming method
async generateStreaming(model, prompt, options = {}) {
  const url = getOllamaUrl('generate');
  
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: true,  // Enable streaming
      options: {
        temperature: options.temperature || 0.7
      }
    })
  });
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  
  // Parse SSE stream
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  
  let fullResponse = '';
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    const chunk = decoder.decode(value);
    const lines = chunk.split('\n').filter(line => line.trim());
    
    for (const line of lines) {
      try {
        const data = JSON.parse(line);
        
        if (data.response) {
          fullResponse += data.response;
          
          // Emit chunk to callback
          if (options.onChunk) {
            options.onChunk(data.response);
          }
        }
        
        if (data.done) {
          return fullResponse;
        }
      } catch (e) {
        console.warn('Failed to parse SSE line:', line);
      }
    }
  }
  
  return fullResponse;
}
```

### 5. **With PreviewModal (Phase 4)**
- ✅ Already implemented: Video preview with metadata
- 🆕 Enhancement: Highlight matched chunk when opening from chat
- 🆕 Enhancement: Show "Used in conversation" badge

**Example**:
```javascript
// Open preview from chat source
function openSourcePreview(source) {
  previewModal.populate({
    metadata: {
      title: source.title,
      channelTitle: source.channelTitle,
      // ... other metadata
    },
    highlightedChunk: {
      index: source.chunkIndex,
      text: source.chunkText
    },
    chatContext: {
      queryId: currentQueryId,
      similarityScore: source.similarityScore
    }
  });
  
  previewModal.open();
}
```

---

## Implementation Phases

### Phase 8.1: Core RAG Pipeline (Week 1)
**Goal**: Basic question-answering without UI

**Tasks**:
1. ✅ Implement `RAGService` (context building, prompt generation)
2. ✅ Extend `OllamaAPIClient` with streaming support
3. ✅ Implement `ChatService` (orchestrate RAG pipeline)
4. ✅ Add integration tests (mock Ollama responses)
5. ✅ Document API contracts

**Deliverable**: Can ask questions via console, get answers with sources
```javascript
const chatService = new ChatService();
const response = await chatService.askQuestion('explain backpropagation');
console.log(response.answer);
console.log(response.sources);
```

### Phase 8.2: Chat UI (Week 2)
**Goal**: Interactive chat interface in sidepanel

**Tasks**:
1. ✅ Implement `ChatUI` component
2. ✅ Add Chat tab to sidepanel
3. ✅ Implement message rendering (user/AI bubbles)
4. ✅ Implement streaming response rendering
5. ✅ Add input handling (textarea, send button)
6. ✅ Add session management (new chat, resume chat)

**Deliverable**: Users can chat in sidepanel, see streaming responses

### Phase 8.3: Source Attribution (Week 3)
**Goal**: Show sources, enable preview

**Tasks**:
1. ✅ Implement source rendering (compact view)
2. ✅ Add source preview integration (PreviewModal)
3. ✅ Add source highlighting in preview
4. ✅ Implement citation parsing (detect "Source 1" references)
5. ✅ Add source metadata display (similarity, chunk info)

**Deliverable**: Users can see and preview sources for each answer

### Phase 8.4: Conversation History (Week 4)
**Goal**: Persistent conversations, context retention

**Tasks**:
1. ✅ Extend `UserQueryRepository` schema (conversationContext)
2. ✅ Implement conversation loading on tab open
3. ✅ Implement session persistence (localStorage)
4. ✅ Add conversation context to prompts
5. ✅ Implement "New Chat" flow
6. ✅ Add conversation history UI (show past chats)

**Deliverable**: Conversations persist, context maintained across messages

### Phase 8.5: Polish & Testing (Week 5)
**Goal**: Production-ready, well-tested

**Tasks**:
1. ✅ Add error handling (Ollama offline, no results, etc.)
2. ✅ Add loading states (skeleton screens)
3. ✅ Implement retry logic for failed requests
4. ✅ Add comprehensive tests (unit + integration + e2e)
5. ✅ Add performance monitoring (query latency, token usage)
6. ✅ Update documentation (README, API docs)

**Deliverable**: Stable, tested, documented chat feature

### Phase 8.6: Advanced Features (Future)
**Goal**: Conversation branching, advanced interactions

**Tasks** (deferred to future iterations):
- [ ] Conversation branching UI
- [ ] Regenerate answer button
- [ ] Copy answer to clipboard
- [ ] Export conversation as markdown
- [ ] Share conversation (public link)
- [ ] Voice input (Web Speech API)
- [ ] Multi-modal search (transcripts, captions)

---

## Open Questions

### 1. **Model Selection for Chat**
**Question**: Which Ollama model should we use for chat responses?

**Options**:
- `qwen3:4b` - Current default, good balance of speed and quality
- `qwen3:7b` - Better quality, slower
- `llama3:8b` - Longer context window, slower
- User preference setting?

**Recommendation**: 
- Default: `qwen3:4b` (fast, good quality)
- Advanced setting: Let users choose model in Settings tab
- Auto-fallback: If selected model unavailable, try smaller model

### 2. **Context Window Management**
**Question**: How many videos/chunks should we include in context?

**Trade-offs**:
- **More context** = Better answers, but slower generation and higher token usage
- **Less context** = Faster, but might miss relevant info

**Current Limits** (qwen3:4b):
- Max context: 4096 tokens
- Reserve for conversation history: ~500 tokens
- Available for video chunks: ~3000 tokens
- Avg chunk size: ~600 tokens
- **Realistic limit: 4-5 video chunks**

**Recommendation**:
- Default `topK=5` (5 videos)
- Take best-matching chunk from each video
- If total exceeds 3000 tokens, truncate least relevant chunks
- Add setting: "Context size" (Low/Medium/High)

### 3. **Conversation History Depth**
**Question**: How many previous messages should we include in prompts?

**Options**:
- **All messages**: Best context, but exceeds limits in long conversations
- **Last N messages**: Fixed window (e.g., last 5 messages)
- **Summarized history**: Generate summary of conversation, include last 3 messages

**Recommendation**:
- Start with **last 5 messages** (10 turns: 5 user + 5 AI)
- Monitor token usage
- If conversation >10 messages, generate summary and include last 3

### 4. **Source Ranking**
**Question**: Should we rank sources by similarity or relevance?

**Current**: EmbeddingStore returns sources sorted by similarity score

**Alternative**: Re-rank by relevance after retrieval
- Use lightweight LLM to score relevance to question
- Potentially expensive (adds latency)

**Recommendation**: 
- Keep similarity-based ranking (simple, fast)
- Future: Add re-ranking as optional setting (Advanced mode)

### 5. **Streaming vs Non-Streaming**
**Question**: Should streaming be default, or user preference?

**Trade-offs**:
- **Streaming**: Better UX (immediate feedback), more complex code
- **Non-streaming**: Simpler, but feels slower

**Recommendation**:
- Default: **Streaming enabled**
- Add setting: "Enable streaming responses" (checkbox in Settings)
- Graceful fallback: If streaming fails, retry without streaming

### 6. **Branching UI Complexity**
**Question**: Should we implement branching in Phase 8, or defer?

**Pros of including**:
- Powerful feature for exploring alternative answers
- Differentiates from basic chatbots

**Cons**:
- Complex UI (tree visualization)
- Complex data model (graph instead of linear)
- Might confuse users

**Recommendation**: **Defer to Phase 8.6** (Advanced Features)
- Focus on core chat experience first
- Gather user feedback
- Iterate on branching if users request it

### 7. **Ollama Model Download**
**Question**: Should we auto-download chat models if missing?

**Scenario**:
```
User clicks Chat tab
  ↓
Check if qwen3:4b is installed
  ↓
NOT INSTALLED → Show banner:
  "Chat model not installed. Download now? (520 MB)"
  [Download] [Choose Different Model]
```

**Recommendation**:
- **Don't auto-download** (respects user bandwidth/storage)
- **Detect and prompt** with clear instructions
- Provide `ollama pull qwen3:4b` command to copy
- Show progress if Ollama supports it (API limitation)

### 8. **Error Handling Strategies**
**Question**: What happens when semantic search returns 0 results?

**Scenarios**:
1. **No videos in library** → "You haven't saved any videos yet. Start building your library!"
2. **No matches above threshold** → "I couldn't find relevant videos in your library for this question."
3. **Ollama offline** → "Ollama is not running. Please start Ollama to use chat."
4. **Streaming error** → Retry without streaming, or show error message

**Recommendation**:
- Implement **graceful degradation** for each scenario
- Show actionable error messages (not just "Error")
- Add "Retry" button for transient failures

### 9. **Token Usage Tracking**
**Question**: Should we track and display token usage?

**Use Cases**:
- Performance monitoring
- Cost estimation (if using cloud LLMs in future)
- User transparency

**Recommendation**:
- **Track internally** (log to console)
- **Display in Settings tab** (optional, for power users)
  - "Total queries: 42"
  - "Avg tokens per query: 1,234"
  - "Total tokens this session: 52,000"

### 10. **Multi-Language Support**
**Question**: Should chat support non-English queries?

**Current State**: 
- Embeddings work with any language (embeddinggemma is multilingual)
- Chat models (qwen3) support multiple languages

**Recommendation**:
- **No special handling needed** (works out of the box)
- Test with non-English videos in library
- Document: "Chat works with any language your videos are in"

---

## Next Steps

### Discussion Priorities
1. **Model Selection** (Question 1) - Impacts performance and quality
2. **Context Window Management** (Question 2) - Core to RAG design
3. **Streaming Default** (Question 5) - UX decision
4. **Error Handling** (Question 8) - Critical for production readiness

### Pre-Implementation Tasks
1. **Validate Phase 7 foundation**
   - Confirm multi-chunk embeddings working as expected
   - Test semantic search with real queries
   - Benchmark performance with 1000+ videos

2. **Design approval**
   - Review this document
   - Agree on component architecture
   - Confirm UI/UX approach

3. **Create implementation spec**
   - Break down Phase 8.1-8.5 into granular tasks
   - Define API contracts (RAGService, ChatService, ChatUI)
   - Create JSON schemas for new data structures

### Success Metrics
- **Latency**: <16s from question to complete answer (99th percentile)
- **Relevance**: >70% of answers cite relevant sources (user feedback)
- **Adoption**: >50% of active users try chat within first week
- **Retention**: >30% of users who try chat use it >3 times

---

## Appendix

### A. Terminology
- **RAG**: Retrieval-Augmented Generation (retrieve context, augment prompt, generate answer)
- **Embedding**: 768-dimensional vector representing semantic meaning
- **Chunk**: Text segment (~2500 chars) from video summary
- **Session**: Conversation thread with unique ID
- **Branch**: Forked conversation starting from previous message
- **Source Attribution**: Showing which videos contributed to answer

### B. Related Documents
- `specs/005-semantic-search-foundation/` - Phase 7 implementation
- `models/UserQueryRepository.js` - Existing query storage
- `services/EmbeddingService.js` - Embedding generation
- `services/EmbeddingStore.js` - Semantic search
- `lib/PreviewModal.js` - Video preview component

### C. External References
- [Ollama API Docs](https://github.com/ollama/ollama/blob/main/docs/api.md)
- [LangChain RAG Tutorial](https://python.langchain.com/docs/use_cases/question_answering/)
- [ChromaDB Multi-Query](https://docs.trychroma.com/guides#query-planning)
- [Google Gemma Cookbook - RAG](https://ai.google.dev/gemma/docs/cookbook)

---

**Document Status**: Draft for discussion  
**Next Review**: After initial feedback  
**Approval Required**: Architecture, UI/UX, Implementation plan
