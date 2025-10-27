# Service Contracts: Phase 8 - Conversational Chat RAG

**Feature**: Conversational Chat Interface  
**Date**: 2025-10-27

---

## Overview

This document defines the public API contracts for all new services introduced in Phase 8. Each contract specifies:
- Method signature (inputs, outputs)
- Validation rules
- Error conditions
- Performance guarantees (from NFRs)

These contracts will be validated by contract tests before implementation.

---

## 1. ChatService

**Purpose**: Orchestrates the RAG pipeline from user query to AI response

### 1.1 `askQuestion(question, options)`

**Description**: Main entry point for processing user questions

**Signature**:
```javascript
async askQuestion(question, options = {})
```

**Input Parameters**:
| Parameter | Type | Required | Description | Constraints |
|-----------|------|----------|-------------|-------------|
| `question` | String | Yes | User's natural language question | Min 1 char, max 1000 chars |
| `options` | Object | No | Configuration options | See options schema below |

**Options Schema**:
```javascript
{
  sessionId: String | null,      // Existing session ID for follow-ups
  onProgress: Function | null,   // Callback(phase: string) for progress updates
  onStreamChunk: Function | null, // Callback(chunk: string) for streaming tokens
  model: String,                 // Default: 'qwen3:4b'
  temperature: Number,           // Default: 0.7 (0.0-1.0)
  topK: Number                   // Default: 5 (3-10)
}
```

**Returns**: `Promise<ChatResponse>`
```javascript
{
  messageId: String,             // UUID of AI message
  sessionId: String,             // Session ID (new or existing)
  answer: String,                // Complete AI response text
  sources: Array<Source>,        // Video sources cited
  conversationContext: Array<Message>, // Messages used in context
  metadata: {
    latency: Number,             // Total time (ms)
    tokenCount: Number,          // Estimated tokens in answer
    model: String                // Model used
  }
}
```

**Source Schema**:
```javascript
{
  videoId: String,               // YouTube video ID
  title: String,                 // Video title
  channelTitle: String,          // Channel name
  chunkNumber: Number,           // Which chunk matched
  chunkType: String,             // 'summary' | 'transcript'
  chunkText: String,             // Matched chunk content
  score: Number,                 // Similarity score (0-1)
  reRankScore: Number,           // Re-ranking score (0-100)
  timestamp: Number | null       // Video timestamp (seconds) for transcripts
}
```

**Error Conditions**:
| Error | Condition | HTTP Status Equivalent |
|-------|-----------|------------------------|
| `ValidationError` | Invalid question (empty, too long) | 400 |
| `OllamaOfflineError` | Ollama service unreachable | 503 |
| `NoVideosError` | User has no videos in library | 404 |
| `NoMatchesError` | No semantic matches above threshold (0.7) | 404 |
| `StreamingError` | SSE stream failed mid-response | 500 |

**Performance Guarantees**:
- Initial token latency: <3s (NFR-004)
- Total latency: <20s 99th percentile (FR-006)
- Follow-up with transcript: <25s (NFR-005)

**Side Effects**:
- Creates new conversation if `sessionId === null`
- Saves user message to IndexedDB
- Saves AI response to IndexedDB
- May trigger transcript extraction (follow-ups only)

---

### 1.2 `regenerateAnswer(messageId, options)`

**Description**: Regenerate AI response for existing question

**Signature**:
```javascript
async regenerateAnswer(messageId, options = {})
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `messageId` | String (UUID) | Yes | Original AI message to regenerate |
| `options` | Object | No | Same as `askQuestion` options |

**Returns**: `Promise<ChatResponse>` (same as `askQuestion`)

**Behavior**:
- Reuses semantic search results from original query (no re-embedding)
- Varies temperature for different phrasing
- Replaces original message in-place (marks as `regeneratedFrom`)

**Error Conditions**:
- `NotFoundError`: messageId doesn't exist
- `InvalidMessageError`: messageId is not an AI message

---

### 1.3 `startNewConversation()`

**Description**: Archive current conversation and start fresh session

**Signature**:
```javascript
async startNewConversation()
```

**Returns**: `Promise<String>` - New sessionId (UUID)

**Side Effects**:
- Sets current conversation `status = 'archived'`
- Generates new UUID for new session
- Clears in-memory conversation context

---

## 2. RAGService

**Purpose**: Context building and prompt generation for RAG pipeline

### 2.1 `buildContext(sources, maxTokens)`

**Description**: Format video chunks as context for AI prompt

**Signature**:
```javascript
buildContext(sources, maxTokens = 6000)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `sources` | Array<Source> | Yes | Re-ranked top-K sources |
| `maxTokens` | Number | No | Max tokens for context | Default: 6000 |

**Returns**: `String` - Formatted context block

**Format**:
```
Context from video library:

[Source 1] Video: "Title" by Channel
Chunk 3/15 (summary, similarity: 0.87): "Content..."

[Source 2] Video: "Title" by Channel  
Chunk 2/8 (transcript @ 2:34, similarity: 0.82): "Content..."
```

**Behavior**:
- Prioritizes highest-scored sources first
- Truncates individual chunks if needed to fit token budget
- Includes metadata (title, channel, chunk number, score, timestamp)

---

### 2.2 `buildPrompt(context, question, conversationHistory)`

**Description**: Generate complete prompt for Ollama chat

**Signature**:
```javascript
buildPrompt(context, question, conversationHistory = [])
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `context` | String | Yes | Formatted video context from `buildContext()` |
| `question` | String | Yes | Current user question |
| `conversationHistory` | Array<Message> | No | Last N messages (default: last 5 or summarized) |

**Returns**: `String` - Complete prompt

**Structure**:
```
System: You are a helpful assistant answering questions about the user's YouTube video library.
Cite sources by number (e.g., "According to Source 1...").
Be conversational and friendly. If you don't know, say so.

{context}

Conversation history:
User: {previous question}
AI: {previous answer}
...

Current question: {question}
```

**Token Budget**:
- System prompt: ~500 tokens
- Context: ~6000 tokens (input param)
- Conversation history: ~1000 tokens (or summary)
- Total: ~7500 tokens (leaves 700 for response)

---

### 2.3 `applyMetadataBoosting(scores, queryContext)`

**Description**: Apply soft boost to similarity scores based on metadata

**Signature**:
```javascript
applyMetadataBoosting(scores, queryContext)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `scores` | Array<{videoId, score}> | Yes | Base similarity scores |
| `queryContext` | QueryContext | Yes | Extracted query intent |

**Returns**: `Array<{videoId, score, boostedScore}>` - Boosted scores

**Boosting Algorithm** (FR-022):
- Category match: +20% (`boostedScore *= 1.2`)
- Tag matches: +10% per tag, max +30% (`boostedScore *= (1 + min(0.1 * n, 0.3))`)
- Active collection: +15% (`boostedScore *= 1.15`)

---

## 3. ReRankingService

**Purpose**: Improve source relevance using LLM scoring

### 3.1 `reRank(query, candidates, topK)`

**Description**: Re-rank top candidates for improved precision

**Signature**:
```javascript
async reRank(query, candidates, topK = 5)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `query` | String | Yes | User question |
| `candidates` | Array<Source> | Yes | Top-N from semantic search (default: 10) |
| `topK` | Number | No | How many to return | Default: 5, range: 3-10 |

**Returns**: `Promise<Array<Source>>` - Re-ranked top-K sources (includes `reRankScore` field)

**Performance Guarantee**: <1s latency (NFR-003, FR-021)

**Model**: `qwen3:4b` (same as chat model, single-model strategy)

**Prompt Template**:
```
Score the relevance of this text to the query on a scale of 0-100.
Query: "{query}"
Text: "{chunk text}"
Return only a number.
```

**Error Conditions**:
- `OllamaOfflineError`: Ollama unreachable
- `TimeoutError`: Re-ranking exceeds 1s threshold

---

## 4. TranscriptExtractor

**Purpose**: Fetch and chunk video transcripts with embeddings

### 4.1 `extractTranscript(videoId)`

**Description**: Fetch transcript for video and chunk with timestamps

**Signature**:
```javascript
async extractTranscript(videoId)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `videoId` | String | Yes | YouTube video ID |

**Returns**: `Promise<Array<TranscriptChunk>>` - Chunked transcript segments

**Chunk Schema** (see data-model.md):
```javascript
{
  videoId: String,
  chunkNumber: Number,
  transcriptText: String,        // ~200-300 words
  startTimestamp: Number,        // Seconds
  endTimestamp: Number,          // Seconds
  embedding: Float32Array | null, // Will be generated separately
  extractionDate: Number,        // Unix timestamp
  language: String               // ISO 639-1 code
}
```

**Chunking Strategy**:
- ~30-second segments (~75 words at 150 WPM)
- Preserve sentence boundaries
- 5-10 word overlap between chunks

**Error Conditions**:
- `TranscriptNotAvailableError`: Video has no captions
- `YouTubeAPIError`: Fetch failed
- `ParsingError`: Transcript format unrecognized

**Performance**: <5s for typical 10-minute video (NFR-005 allows 5s for extraction)

---

### 4.2 `generateEmbeddings(transcriptChunks)`

**Description**: Generate embeddings for all transcript chunks

**Signature**:
```javascript
async generateEmbeddings(transcriptChunks)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `transcriptChunks` | Array<TranscriptChunk> | Yes | Chunks without embeddings |

**Returns**: `Promise<Array<TranscriptChunk>>` - Same chunks with `embedding` field populated

**Performance**: ~70ms per chunk (reuse EmbeddingService, NFR-001)

**Behavior**:
- Uses existing `EmbeddingService.generateEmbedding()`
- Processes chunks sequentially (Ollama API limitation)
- Normalizes embeddings (L2 norm = 1.0)

---

## 5. ConversationManager

**Purpose**: Manage conversation state and history

### 5.1 `createConversation()`

**Description**: Start new conversation session

**Signature**:
```javascript
async createConversation()
```

**Returns**: `Promise<Conversation>` - New conversation object with sessionId

**Side Effects**:
- Generates UUID v4 for sessionId
- Saves to IndexedDB `conversations` store
- Sets `status = 'active'`, `messageCount = 0`

---

### 5.2 `addMessage(sessionId, senderType, content, sources)`

**Description**: Add message to conversation

**Signature**:
```javascript
async addMessage(sessionId, senderType, content, sources = [])
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `sessionId` | String (UUID) | Yes | Parent conversation |
| `senderType` | String | Yes | 'user' or 'ai' |
| `content` | String | Yes | Message text |
| `sources` | Array<Source> | No | Sources (AI messages only) |

**Returns**: `Promise<Message>` - Saved message object

**Side Effects**:
- Saves to IndexedDB `messages` store
- Updates `conversation.messageCount` (+1)
- Updates `conversation.lastMessageAt` to now

**Validation**:
- Enforces alternating user/AI messages
- AI messages can have sources, user messages cannot

---

### 5.3 `getConversationHistory(sessionId, maxMessages)`

**Description**: Retrieve conversation messages with optional summarization

**Signature**:
```javascript
async getConversationHistory(sessionId, maxMessages = 10)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `sessionId` | String (UUID) | Yes | Conversation to retrieve |
| `maxMessages` | Number | No | Max messages to return | Default: 10 |

**Returns**: `Promise<Array<Message>>` - Messages (may include summary as synthetic message)

**Behavior** (FR-014):
- If conversation has <10 messages: Return all
- If conversation has ≥10 messages: 
  - Summarize messages 1-7 using `Summarizer.js`
  - Return summary as synthetic message + messages 8-10 full

**Token Budget**: Summary constrained to ~500 tokens (NFR-009)

---

### 5.4 `archiveConversation(sessionId)`

**Description**: Mark conversation as archived

**Signature**:
```javascript
async archiveConversation(sessionId)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `sessionId` | String (UUID) | Yes | Conversation to archive |

**Returns**: `Promise<void>`

**Side Effects**:
- Updates `conversation.status = 'archived'`
- Does NOT delete messages (preserved for history)

---

## 6. ChatUI

**Purpose**: Render chat interface and handle user interactions

### 6.1 `renderUserMessage(text)`

**Description**: Display user message bubble

**Signature**:
```javascript
renderUserMessage(text)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `text` | String | Yes | User question |

**Returns**: `HTMLElement` - User message bubble

**HTML Structure**:
```html
<div class="message user-message">
  <div class="message-content">{text}</div>
  <div class="message-timestamp">{time}</div>
</div>
```

---

### 6.2 `renderAIMessageStreaming(onChunk)`

**Description**: Display AI message bubble with streaming support

**Signature**:
```javascript
renderAIMessageStreaming(onChunk)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `onChunk` | Function | Yes | Callback for each token chunk |

**Returns**: `Object` - Controller with `appendChunk()`, `finish()`, `showError()` methods

**Usage**:
```javascript
const aiMessage = chatUI.renderAIMessageStreaming();
for await (const chunk of chatService.streamResponse(...)) {
  aiMessage.appendChunk(chunk);
}
aiMessage.finish(sources);
```

---

### 6.3 `renderSources(sources)`

**Description**: Display source attribution cards

**Signature**:
```javascript
renderSources(sources)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `sources` | Array<Source> | Yes | Video sources to display |

**Returns**: `HTMLElement` - Sources container

**HTML Structure**:
```html
<div class="sources-container">
  <div class="sources-header">📚 Sources (3):</div>
  <div class="source-card">
    <div class="source-number">1</div>
    <div class="source-content">
      <div class="source-title">Video Title</div>
      <div class="source-meta">Channel • Chunk 3/15 • 87% match</div>
      <button class="preview-btn">👁️ Preview</button>
    </div>
  </div>
  ...
</div>
```

---

### 6.4 `showProgressIndicator(phase)`

**Description**: Display search progress indicator

**Signature**:
```javascript
showProgressIndicator(phase)
```

**Input Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `phase` | String | Yes | 'embedding' \| 'search' \| 'streaming' |

**Phase Messages** (FR-023):
- `embedding`: "🔍 Searching your library..."
- `search`: "📚 Finding relevant videos..."
- `streaming`: "✨ Crafting answer..."

**Returns**: `HTMLElement` - Progress indicator

---

## Error Types

All services throw typed errors for consistent handling:

```javascript
class ValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

class OllamaOfflineError extends Error {
  constructor() {
    super('Ollama service is not running');
    this.name = 'OllamaOfflineError';
    this.recoverable = true;
  }
}

class NoVideosError extends Error {
  constructor() {
    super('No videos in library');
    this.name = 'NoVideosError';
    this.userMessage = 'Sorry, but I couldn\'t find any saved videos...';
  }
}

class NoMatchesError extends Error {
  constructor(threshold) {
    super(`No matches above threshold ${threshold}`);
    this.name = 'NoMatchesError';
    this.threshold = threshold;
  }
}

class StreamingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StreamingError';
    this.recoverable = true; // Can retry
  }
}

class TranscriptNotAvailableError extends Error {
  constructor(videoId) {
    super(`Transcript not available for ${videoId}`);
    this.name = 'TranscriptNotAvailableError';
    this.videoId = videoId;
    this.fallback = 'summary-only'; // Use summary chunks instead
  }
}
```

---

## Contract Test Checklist

Each contract above MUST have a corresponding test file in `tests/contract/`:

- [ ] `ChatService.contract.test.js`
- [ ] `RAGService.contract.test.js`
- [ ] `ReRankingService.contract.test.js`
- [ ] `TranscriptExtractor.contract.test.js`
- [ ] `ConversationManager.contract.test.js`
- [ ] `ChatUI.contract.test.js`

Tests MUST verify:
1. Method signatures match spec
2. Input validation rules enforced
3. Output schemas match spec
4. Error types thrown correctly
5. Performance guarantees met (mocked Ollama for speed)

---

**Next**: Generate quickstart.md with integration test scenarios
