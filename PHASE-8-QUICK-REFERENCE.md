# Phase 8: Conversational Chat RAG - Quick Reference

**Status**: ✅ Design Approved - Ready for Implementation  
**Last Updated**: October 27, 2025

---

## 🎯 Core Design Principles

1. **Quality over speed** - Accept 10-20s responses for better answers
2. **Design makes decisions** - Minimal user settings, optimal defaults
3. **Conversational tone** - AI as helpful assistant, informal & friendly
4. **Progressive enhancement** - MVP first, advanced features later
5. **Invisible intelligence** - Smart features work behind the scenes
6. **Humble AI** - Acknowledges uncertainty when appropriate

---

## 🏗️ Architecture Stack

```
User Question
    ↓
1. Generate query embedding (EmbeddingService) ~70ms
    ↓
2. Semantic search (EmbeddingStore) ~100-200ms
    ↓  
3. Metadata soft boost (tags/categories/collections)
    ↓
4. Re-rank top-10 results (qwen3:1b or 2b) ~500ms
    ↓
5. Build context from top-5 (RAGService)
    ↓
6. Add conversation history (last 5 msgs, or summarized if >10)
    ↓
7. Stream response (ChatService + qwen3:4b) ~10-15s
    ↓
8. Offer progressive deepening (in-chat, AI-generated)
    ↓
9. Save to UserQueryRepository
```

**Total Time**: <20s from question to answer

---

## 🔧 Key Technologies

- **Chat Model**: `qwen3:4b` (default), 8b/14b (optional)
- **Re-ranking Model**: `qwen3:4b` (start here), 2b/1b (fallback if >1s latency)
- **Embedding Model**: `embeddinggemma:latest` (Phase 7)
- **Context Window**: Extended via `num_ctx` (8192-16384 tokens)
- **Streaming**: SSE (Server-Sent Events), always enabled
- **Storage**: IndexedDB via UserQueryRepository

**Single-Model Strategy**: Use 4b for both chat and re-ranking initially. Only download smaller models (2b/1b) if re-ranking latency exceeds 1s. Simpler setup, measure before optimizing.

---

## 📦 New Components

### 1. RAGService
**Purpose**: Context building and prompt generation

**Key Methods**:
- `buildContext(videos, maxTokens)` - Format video chunks as context
- `buildPrompt(context, question, history)` - Generate full prompt
- `truncateToTokenLimit(text, limit)` - Smart truncation
- `applyMetadataBoosting(results)` - Soft boost by tags/categories

### 2. ChatService  
**Purpose**: RAG pipeline orchestration

**Key Methods**:
- `askQuestion(question, options)` - Main entry point
- `streamChatResponse(prompt, onChunk)` - Streaming handler
- `buildConversationContext(sessionId)` - History management
- `detectProgressiveIntent(userResponse)` - Detect "dive deeper" approval

### 3. ChatUI
**Purpose**: Interactive chat interface

**Key Methods**:
- `renderUserMessage(text)` - User bubble
- `renderAIMessageStreaming(onChunk)` - AI bubble with streaming
- `renderSources(sources)` - Source attribution cards
- `showProgressIndicator(phase)` - Search status
- `handleProgressiveOffer(response)` - Parse AI's deepening offer

### 4. ReRankingService (NEW)
**Purpose**: Improve source relevance

**Key Methods**:
- `reRank(query, candidates, topK)` - Re-rank top candidates
- `scoreRelevance(query, chunk)` - LLM-based scoring
- `selectReRankingModel()` - Choose 1b vs 2b based on VRAM

---

## 🎨 UI Components

### Progress Indicators
```
Phase 1: "🔍 Searching your library..." (embedding + search)
Phase 2: "📚 Finding relevant videos..." (re-ranking)  
Phase 3: "✨ Crafting answer..." (streaming begins)
```

### Message Actions (on hover)
```html
<div class="message-actions">
  <button class="copy-btn">📋 Copy</button>
  <button class="regenerate-btn">🔄 Regenerate</button>
</div>
```

### Progressive Deepening Offer (in-chat)
```
🤖: "(answer content)

Would you like me to look at the actual video transcript 
and see if I can find more detail? 🔍"
```

---

## 🧮 Algorithm: Metadata Soft Boosting

```javascript
// Pseudo-code
function boostWithMetadata(baseScore, video, queryContext) {
  let boostedScore = baseScore;
  
  // Category match: +20%
  if (video.category in queryContext.relatedCategories) {
    boostedScore *= 1.2;
  }
  
  // Tag matches: +10% per tag (max +30%)
  const matchingTags = intersection(video.tags, queryContext.relatedTags);
  boostedScore *= (1 + Math.min(matchingTags.length * 0.1, 0.3));
  
  // Collection relevance: +15%
  if (video.collection === queryContext.activeCollection) {
    boostedScore *= 1.15;
  }
  
  return boostedScore;
}
```

**Tuning**:
- Test with real queries
- Adjust multipliers based on precision/recall
- Monitor for over-fitting to metadata

---

## 💬 Error Messages (Conversational Tone)

### No videos in library
```
🤖: "Sorry, but I couldn't find any saved videos in your library yet. 
     Would you like to start by saving some YouTube videos? 
     Just click the extension icon while watching a video!"
```

### No matches above threshold
```
🤖: "Hmm, I couldn't find relevant videos in your library for this question. 
     Would you like to try rephrasing your question? Or maybe the videos 
     you need aren't saved yet?"
```

### Ollama offline
```
⚠️: "Ollama is not running. Please start Ollama to use chat.
     
     Run this command:
     $ ollama serve
     
     [Check Again]"
```

### Streaming error
```
❌: "Something went wrong while generating the answer.
     This usually means Ollama encountered an issue.
     
     [Try Again] [Report Issue]"
```

---

## 📊 Token Allocation (8192 tokens)

| Component | Tokens | Notes |
|-----------|--------|-------|
| System prompt | ~500 | Instructions, rules, citation format |
| Conversation history | ~1000 | Last 5 messages (or summarized) |
| Video context | ~6000 | Top-5 re-ranked chunks (~1200 each) |
| Reserved for answer | ~700 | AI response space |

**Overflow Strategy**: If context exceeds 6000 tokens, truncate least relevant chunks (keep top 3 minimum)

---

## 🔬 Research Tasks (This Week)

### Ollama API
- [ ] Test `num_ctx=8192` and `num_ctx=16384` on 16GB VRAM
- [ ] Investigate structured outputs (improve citation accuracy?)
- [ ] Evaluate thinking mode (if available)
### Re-ranking Model
- [ ] **Phase 1**: Benchmark `qwen3:4b` for re-ranking
  - Latency: 10 chunks (target: <1s)
  - Quality: Manual relevance assessment
  - VRAM: Monitor usage on 8GB systems
- [ ] **Phase 2** (conditional): Test smaller models only if 4b >1s
  - `qwen3:2b`: Target <700ms
  - `qwen3:1b`: Target <500ms
  - Compare quality degradation vs speed gain
- [ ] **Decision**: Keep 4b if <1s, otherwise use smallest model meeting quality bar
  - VRAM: Ensure works on 8GB systems
- [ ] Select final model for auto-download

### Conversation Summarization
- [ ] Test existing `Summarizer` with conversation history
- [ ] Validate token budget (~500 tokens for summary)
- [ ] Check quality of summarized context

### Metadata Boosting
- [ ] Implement soft boost algorithm
- [ ] Tune multipliers with test queries
- [ ] Measure precision/recall improvement

---

## 🚀 Roadmap

### Future: Advanced Features
- Progressive multi-modal search (transcript deepening)
- Export conversation as markdown
- Conversation search
## ✅ Ready-to-Code Checklist

---

## 🎯 Success Metrics

- **Latency**: <20s from question to answer (99th percentile)
- **Quality**: >80% of answers cite highly relevant sources
- **Error Rate**: <5% of queries fail with errors

---

## 📚 Related Documents

- `PHASE-8-DESIGN-UPDATES.md` - Approved decisions and changelog
- `specs/005-semantic-search-foundation/` - Phase 7 foundation
- `models/UserQueryRepository.js` - Existing query storage
- `services/EmbeddingService.js` - Embedding generation (Phase 7)
- `services/EmbeddingStore.js` - Semantic search (Phase 7)

---
