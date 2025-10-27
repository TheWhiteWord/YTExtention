# Phase 0: Research & Technical Decisions

**Feature**: Phase 8 - Conversational Chat RAG  
**Date**: 2025-10-27

---

## Research Tasks Completed

### 1. YouTube Transcript Extraction

**Decision**: Use `youtube-transcript` npm library OR YouTube Data API v3 with captions endpoint

**Rationale**:
- **youtube-transcript library**: 
  - Lightweight, no API key required
  - Fetches auto-generated and manual captions
  - Works client-side with CORS proxy or server-side
  - Limitation: May break if YouTube changes HTML structure
  
- **YouTube Data API v3 captions**:
  - Official API, more stable
  - Requires API key (quota limits: 10,000 units/day)
  - Returns structured caption tracks with timing
  - Limitation: Requires OAuth for private videos

**Selected Approach**: Reuse existing `YouTubeExtractor.extractTranscript()` method (content-scripts/YouTubeExtractor.js)
- ✅ ALREADY IMPLEMENTED: DOM-based extraction from YouTube's transcript panel
- Supports multiple languages, auto-generated and manual captions
- No external library needed - pure DOM manipulation
- Alternative: `youtube-transcript` npm library available as fallback if DOM method breaks

**Alternatives Considered**:
- Manual HTML parsing: Too brittle, high maintenance
- Third-party caption services: Privacy concerns, cost, latency

---

### 2. Ollama Streaming SSE (Server-Sent Events)

**Decision**: Use Ollama's `/api/chat` endpoint with `stream: true` parameter

**Rationale**:
- Ollama natively supports SSE streaming via `/api/chat` endpoint
- Returns newline-delimited JSON chunks: `{"message": {"content": "token"}, "done": false}`
- Simple fetch API with `ReadableStream` processing in vanilla JS
- No WebSocket complexity, works in Chrome extension environment

**Implementation Pattern**:
```javascript
async function* streamChat(prompt, model = 'qwen3:4b') {
  const response = await fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      stream: true,
      options: { num_ctx: 8192 }
    })
  });
  
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    const chunk = decoder.decode(value);
    const lines = chunk.split('\n').filter(Boolean);
    
    for (const line of lines) {
      const json = JSON.parse(line);
      if (json.message?.content) {
        yield json.message.content;
      }
    }
  }
}
```

**Alternatives Considered**:
- WebSocket: More complex, not supported by Ollama API
- Long polling: Higher latency, inefficient

---

### 3. RAG Context Building Strategy

**Decision**: Token-aware context truncation with chunk prioritization

**Rationale**:
- Ollama models have context limits (4096 default, 8192-16384 extended)
- Must fit: system prompt (~500 tokens) + conversation history (~1000) + video chunks (~6000) + response space (~700)
- Prioritize: Re-ranked top-5 chunks > full chunk text > metadata only

**Token Estimation Strategy**:
- ~4 characters per token (English text average)
- Count tokens before building final prompt
- Truncate least relevant chunks if over budget

**Context Template**:
```
System: You are a helpful assistant answering questions about the user's YouTube video library. 
Cite sources by number (e.g., "According to Source 1..."). Be conversational and friendly.

Context from video library:
[Source 1] Video: "Neural Networks Explained" by 3Blue1Brown
Chunk 3/15 (similarity: 0.87): "Backpropagation uses the chain rule to compute gradients..."

[Source 2] Video: "Gradient Descent Tutorial" by StatQuest
Chunk 7/12 (similarity: 0.82): "The chain rule allows us to..."

Conversation history:
User: explain backpropagation
AI: Backpropagation is a fundamental algorithm...

Current question: can you give me a code example in Python?
```

**Alternatives Considered**:
- Fixed-length chunks: Wastes tokens, may cut mid-sentence
- Summary-only context: Loses detail, degrades answer quality
- No prioritization: May include irrelevant chunks

---

### 4. Re-Ranking Model Selection

**Decision**: Start with `qwen3:4b` (already loaded), optimize later if needed

**Rationale**:
- **Single-model strategy**: qwen3:4b handles both chat and re-ranking
- **Simpler deployment**: No additional ~1-2GB model download
- **Acceptable latency**: Target <1s for re-ranking 10 chunks (measure first)
- **Optimization path**: If >1s, test qwen3:2b (~700ms target) or qwen3:1b (~500ms)

**Re-Ranking Prompt Template**:
```
Score the relevance of this text to the query on a scale of 0-100.
Query: "{user question}"
Text: "{chunk text}"
Return only a number.
```

**Measurement Plan**:
- Benchmark qwen3:4b with 10 chunks (real-world test)
- If latency >1s: Download and test qwen3:2b
- If still >1s: Fallback to qwen3:1b or disable re-ranking

**Alternatives Considered**:
- Dedicated re-ranking model (bge-reranker): Requires separate deployment, complexity
- Cross-encoder (sentence-transformers): Not supported by Ollama
- No re-ranking: Degrades answer quality (semantic search alone is imprecise)

---

### 5. Conversation History Summarization

**Decision**: Reuse existing `Summarizer` service with sliding window strategy

**Rationale**:
- Existing `Summarizer.js` already integrated with Ollama
- Proven to work for video content summarization
- Sliding window: Keep last 3 messages full, summarize older messages
- Token budget: ~500 tokens for summary (leaves 6000 for video context)

**Summarization Trigger**:
- Message count ≥ 10: Summarize messages 1-7, keep 8-10 full
- Token budget exceeded: Incrementally summarize oldest messages

**Summary Prompt Template**:
```
Summarize this conversation history in under 200 words, preserving key topics and user intent:

User: explain backpropagation
AI: Backpropagation is a fundamental algorithm in neural networks...
User: can you give me a code example?
AI: Here's a Python example using NumPy...
[...5 more exchanges]

Summary:
```

**Alternatives Considered**:
- No summarization: Conversation limited to ~6 messages (poor UX)
- Full history: Exceeds token budget, forces smaller video context
- Manual truncation: Loses important context, degrades follow-up quality

---

### 6. IndexedDB Schema Extension

**Decision**: Add 3 new object stores to existing YouTubeCollections database (v4)

**New Stores**:

1. **conversations**
   - Key: `sessionId` (UUID)
   - Indexes: `createdAt`, `status` (active/archived)
   - Fields: `sessionId`, `createdAt`, `messageCount`, `status`, `lastMessageAt`

2. **messages**
   - Key: `messageId` (UUID)
   - Indexes: `sessionId`, `timestamp`
   - Fields: `messageId`, `sessionId`, `senderType` (user/ai), `content`, `timestamp`, `tokenCount`, `sources` (array of source refs)

3. **transcriptChunks**
   - Key: Composite (`videoId`, `chunkNumber`)
   - Indexes: `videoId`, `extractionDate`
   - Fields: `videoId`, `chunkNumber`, `transcriptText`, `startTimestamp`, `endTimestamp`, `embedding` (Float32Array[768]), `extractionDate`

**Migration Strategy**:
```javascript
// In idb-compat.js or dedicated migration
const request = indexedDB.open('YouTubeCollections', 4);

request.onupgradeneeded = (event) => {
  const db = event.target.result;
  
  if (event.oldVersion < 4) {
    // Create conversations store
    const conversationsStore = db.createObjectStore('conversations', { keyPath: 'sessionId' });
    conversationsStore.createIndex('createdAt', 'createdAt');
    conversationsStore.createIndex('status', 'status');
    
    // Create messages store
    const messagesStore = db.createObjectStore('messages', { keyPath: 'messageId' });
    messagesStore.createIndex('sessionId', 'sessionId');
    messagesStore.createIndex('timestamp', 'timestamp');
    
    // Create transcriptChunks store
    const transcriptStore = db.createObjectStore('transcriptChunks', { keyPath: ['videoId', 'chunkNumber'] });
    transcriptStore.createIndex('videoId', 'videoId');
    transcriptStore.createIndex('extractionDate', 'extractionDate');
  }
};
```

**Alternatives Considered**:
- Separate database: Adds complexity, harder to query across stores
- Embed in videoEntries: Violates normalization, bloats existing records
- LocalStorage: Too small, no structured queries, no transactions

---

### 7. Metadata Soft Boosting Algorithm

**Decision**: Multiplicative boost with tunable parameters

**Algorithm**:
```javascript
function applyMetadataBoosting(baseScore, video, queryContext) {
  let boostedScore = baseScore;
  
  // Category match: +20%
  if (queryContext.relatedCategories.includes(video.category)) {
    boostedScore *= 1.2;
  }
  
  // Tag matches: +10% per tag (max +30%)
  const matchingTags = video.tags.filter(tag => 
    queryContext.relatedTags.includes(tag)
  );
  boostedScore *= (1 + Math.min(matchingTags.length * 0.1, 0.3));
  
  // Collection relevance: +15%
  if (queryContext.activeCollection && 
      video.collectionId === queryContext.activeCollection) {
    boostedScore *= 1.15;
  }
  
  return boostedScore;
}
```

**Rationale**:
- Soft boost: Doesn't override semantic similarity (still primary signal)
- Tunable: Multipliers can be adjusted based on testing
- Composable: Multiple boosts stack multiplicatively
- Bounded: Max boost ~1.76x (all boosts applied)

**Tuning Plan**:
- Start with conservative multipliers (20%, 10%, 15%)
- Test with real queries and measure precision/recall
- Adjust based on user feedback and relevance metrics

**Alternatives Considered**:
- Additive boost: Harder to tune, can overwhelm semantic scores
- Hard filtering: Reduces recall, may miss relevant cross-category results
- No boosting: Ignores valuable metadata signals

---

### 8. Progress Indicator Implementation

**Decision**: State-driven UI updates with phase transitions

**Phases**:
1. **Embedding** (50-100ms): "🔍 Searching your library..."
2. **Search + Re-rank** (200-1000ms): "📚 Finding relevant videos..."
3. **Streaming** (10-15s): "✨ Crafting answer..." → streaming tokens

**Implementation**:
```javascript
class ProgressIndicator {
  constructor(messageElement) {
    this.element = messageElement;
    this.phase = null;
  }
  
  showPhase(phase) {
    this.phase = phase;
    const messages = {
      embedding: '🔍 Searching your library...',
      search: '📚 Finding relevant videos...',
      streaming: '✨ Crafting answer...'
    };
    
    this.element.textContent = messages[phase];
    this.element.classList.add('ai-message', 'loading');
  }
  
  hide() {
    this.element.classList.remove('loading');
  }
}
```

**Rationale**:
- Gives user visibility into processing stages
- Reduces perceived latency (progress vs. dead air)
- Helps diagnose issues (stuck at which phase?)
- Minimal implementation: CSS + text updates

**Alternatives Considered**:
- Single spinner: No visibility into progress
- Percentage bar: Misleading (AI is non-deterministic)
- No indicator: Poor UX, feels frozen

---

## Summary of Technical Decisions

| Area | Decision | Key Rationale |
|------|----------|---------------|
| Transcript Extraction | youtube-transcript library | No API key, client-side capable, public videos |
| Streaming | Ollama SSE `/api/chat` | Native support, simple fetch API, vanilla JS |
| Context Building | Token-aware truncation | Fits within 8192 token budget, prioritizes relevance |
| Re-Ranking | qwen3:4b (single model) | Already loaded, <1s target, optimize later if needed |
| Conversation Summary | Reuse Summarizer.js | Proven service, sliding window, 500 token budget |
| IndexedDB Schema | Add 3 stores (v4 migration) | Clean normalization, efficient queries |
| Metadata Boosting | Multiplicative soft boost | Preserves semantic primacy, tunable, composable |
| Progress Indicators | State-driven phases | User visibility, perceived performance |

---

## Open Questions for Implementation

1. **Transcript chunking granularity**: Sentence-level vs. paragraph-level?
   - **Recommendation**: Start with ~30-second segments (~200-300 words), tune based on answer quality

2. **Re-ranking cache**: Cache re-ranked results for same query?
   - **Recommendation**: Yes, session-scoped cache (Map), clears on new conversation

3. **Error recovery for streaming**: Retry logic vs. fail-fast?
   - **Recommendation**: Fail-fast with user-facing retry button (simpler, clearer UX)

4. **Transcript storage limit**: Max chunks per video?
   - **Recommendation**: No hard limit initially, monitor IndexedDB size (~50MB quota typical)

---

**Next Steps**: Proceed to Phase 1 (Design & Contracts)
