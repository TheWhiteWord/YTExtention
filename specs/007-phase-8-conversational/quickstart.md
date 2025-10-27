# Quickstart Guide: Phase 8 - Conversational Chat RAG

**Feature**: Conversational Chat Interface  
**Date**: 2025-10-27  
**Estimated Time**: 30 minutes

---

## Prerequisites

1. **Ollama running locally**:
   ```bash
   ollama serve
   ```

2. **Required models installed**:
   ```bash
   ollama pull qwen3:4b           # Chat model (~2.5GB)
   ollama pull embeddinggemma     # Embedding model (Phase 7)
   ```

3. **Chrome extension loaded**:
   - Navigate to `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked"
   - Select repository root folder

4. **Test data**:
   - At least 5 videos saved in library with embeddings (from Phase 7)
   - Videos should cover related topics for meaningful connections

---

## Integration Test Scenarios

### Scenario 1: First Question in New Conversation

**Goal**: Validate end-to-end RAG pipeline for initial query

**Steps**:

1. **Open sidepanel**:
   - Click extension icon while on any YouTube page
   - OR click "Open side panel" from extension popup
   
2. **Navigate to Chat tab**:
   - Click "Chat" tab in sidepanel header
   - Verify empty chat area with welcome message

3. **Ask first question**:
   ```
   Type: "explain backpropagation in neural networks"
   Press Enter or click Send
   ```

4. **Observe progress indicators** (FR-023):
   - Phase 1: "🔍 Searching your library..." (~100ms)
   - Phase 2: "📚 Finding relevant videos..." (~500ms)
   - Phase 3: "✨ Crafting answer..." (streaming begins)

5. **Verify streaming response** (FR-005):
   - AI message bubble appears
   - Text appears token-by-token in real-time
   - Streaming completes within 20 seconds (FR-006)

6. **Verify source attribution** (FR-007, FR-008):
   - Sources section appears below answer
   - Shows 3-5 source cards
   - Each card displays:
     - Source number (1, 2, 3...)
     - Video title
     - Channel name
     - Chunk number (e.g., "Chunk 3/15")
     - Similarity score (e.g., "87% match")
     - Preview button

7. **Verify answer quality** (NFR-007):
   - Answer cites sources by number (e.g., "According to Source 1...")
   - Answer is coherent and relevant
   - Sources are actually relevant to the question

**Expected Result**: ✅ PASS if all steps complete successfully within 20s

**Debug Checklist**:
- [ ] Ollama running? (`curl http://127.0.0.1:11434`)
- [ ] Videos have embeddings? (Check IndexedDB `videoEntries` → `embedding` field)
- [ ] Console errors? (Check DevTools console)
- [ ] Network errors? (Check DevTools Network tab for Ollama requests)

---

### Scenario 2: Follow-Up Question with Conversation Context

**Goal**: Validate conversation history and automatic transcript search

**Steps**:

1. **Continue from Scenario 1** (must have active conversation)

2. **Ask follow-up question** (references previous context):
   ```
   Type: "can you give me a code example in Python?"
   Press Enter
   ```

3. **Observe automatic transcript search** (FR-045):
   - Progress indicators appear again
   - System searches BOTH summaries AND transcripts
   - May take up to 25 seconds if transcript needs extraction (NFR-005)

4. **Verify conversation context** (FR-013):
   - AI understands "that" refers to backpropagation (from Q1)
   - Answer builds on previous answer
   - Sources may overlap with previous sources

5. **Verify transcript-level detail**:
   - If video has transcript, source shows timestamp (e.g., "@ 2:34")
   - Answer may include more specific details than summary-only search

**Expected Result**: ✅ PASS if follow-up maintains context and completes <25s

**Edge Case**: If no transcripts available (FR-046):
- System should fall back to summary-only search
- AI may mention: "I searched the available summaries. For more detail, transcript data would help..."

---

### Scenario 3: Source Preview Interaction

**Goal**: Validate PreviewModal integration with source cards

**Steps**:

1. **From Scenario 1 or 2**, click "👁️ Preview" on Source 1

2. **Verify PreviewModal opens** (FR-009, FR-010):
   - Modal overlays chat interface
   - Shows full video metadata (title, channel, description, etc.)
   - Highlights matched chunk in context

3. **Verify action buttons** (FR-011):
   - "Watch on YouTube" button present
   - "Edit Entry" button present

4. **Click "Watch on YouTube"**:
   - Opens new tab to YouTube video
   - (Transcript sources) Seeks to timestamp of matched chunk

5. **Close modal**:
   - Click X or outside modal
   - Returns to chat interface

**Expected Result**: ✅ PASS if PreviewModal displays correctly and actions work

---

### Scenario 4: Starting New Conversation

**Goal**: Validate conversation archival and session management

**Steps**:

1. **From active conversation** (Scenario 1 or 2), click "New Chat" button

2. **Verify confirmation dialog** (FR-015):
   - Shows: "Start new conversation? Current chat will be saved."
   - Cancel button available
   - Confirm button available

3. **Click Confirm**

4. **Verify new session** (FR-017):
   - Chat area clears
   - Welcome message reappears
   - Previous conversation saved (check IndexedDB `conversations` store)
   - Old conversation status = 'archived'

5. **Ask question in new session**:
   ```
   Type: "what is gradient descent?"
   ```

6. **Verify isolation** (FR-012):
   - New conversation has new sessionId
   - Does NOT reference previous conversation context
   - Starts fresh semantic search

**Expected Result**: ✅ PASS if new conversation isolated from previous

---

### Scenario 5: Message Actions (Copy & Regenerate)

**Goal**: Validate message interaction features

**Steps**:

1. **From any conversation**, hover over AI message bubble

2. **Verify action buttons appear** (FR-026, FR-027):
   - "📋 Copy" button
   - "🔄 Regenerate" button

3. **Click "📋 Copy"**:
   - Verify answer text copied to clipboard
   - Paste into text editor to confirm

4. **Click "🔄 Regenerate"**:
   - Progress indicators appear
   - New answer generates with different phrasing (FR-028)
   - Same sources used (no re-embedding)
   - Original message replaced in-place (FR-029)

**Expected Result**: ✅ PASS if copy works and regeneration produces different answer

---

### Scenario 6: No Videos in Library (Edge Case)

**Goal**: Validate graceful error handling

**Steps**:

1. **Clear all videos** from library (or test in empty extension instance)

2. **Navigate to Chat tab**

3. **Ask any question**:
   ```
   Type: "explain neural networks"
   ```

4. **Verify friendly error message** (FR-033, NFR-011):
   - Shows: "Sorry, but I couldn't find any saved videos in your library yet..."
   - Suggests next steps: "Would you like to start by saving some YouTube videos?"
   - No technical jargon

**Expected Result**: ✅ PASS if error message is helpful and actionable

---

### Scenario 7: Ollama Offline (Edge Case)

**Goal**: Validate Ollama availability detection

**Steps**:

1. **Stop Ollama**:
   ```bash
   # Kill Ollama process or just close the terminal running it
   ```

2. **Navigate to Chat tab**

3. **Ask any question**

4. **Verify offline detection** (FR-031):
   - Shows: "⚠️ Ollama is not running. Please start Ollama to use chat."
   - Provides command: `$ ollama serve`
   - "Check Again" button available

5. **Restart Ollama**:
   ```bash
   ollama serve
   ```

6. **Click "Check Again"**:
   - System retries connection
   - Chat becomes available

**Expected Result**: ✅ PASS if offline state detected and recovery works

---

### Scenario 8: No Relevant Matches (Edge Case)

**Goal**: Validate semantic search threshold enforcement

**Steps**:

1. **Ask question unrelated to library** (assuming library is about coding/tech):
   ```
   Type: "what are the best recipes for chocolate cake?"
   ```

2. **Verify no-matches error** (FR-034):
   - Shows: "Hmm, I couldn't find relevant videos in your library for this question..."
   - Suggests: "Would you like to try rephrasing your question?"
   - OR: "Or maybe the videos you need aren't saved yet?"

**Expected Result**: ✅ PASS if graceful message shown (no technical error)

---

### Scenario 9: Very Long Conversation (Edge Case)

**Goal**: Validate conversation summarization

**Steps**:

1. **Start new conversation**

2. **Ask 12 questions** (exceeding 10-message threshold):
   ```
   Q1: "explain backpropagation"
   Q2: "what is gradient descent?"
   Q3: "how do neural networks learn?"
   Q4: "what is overfitting?"
   Q5: "explain dropout regularization"
   Q6: "what are activation functions?"
   Q7: "compare ReLU and sigmoid"
   Q8: "what is batch normalization?"
   Q9: "explain convolutional neural networks"
   Q10: "what are recurrent neural networks?"
   Q11: "compare LSTM and GRU"
   Q12: "what is attention mechanism?"
   ```

3. **After Q10**, verify conversation summarization triggered (FR-014):
   - Check DevTools console for "Summarizing conversation history..." log
   - Conversation.summary field populated in IndexedDB

4. **On Q11 and Q12**, verify context management:
   - AI still maintains context from earlier questions
   - Summarized history + last 3 messages used in prompt
   - Token budget respected (~1000 tokens for history, NFR-009)

**Expected Result**: ✅ PASS if conversation continues smoothly past 10 messages

---

### Scenario 10: Mobile/Narrow Screen (Responsive UI)

**Goal**: Validate responsive layout

**Steps**:

1. **Resize browser window** to narrow width (e.g., 400px)

2. **Navigate to Chat tab**

3. **Verify responsive layout** (FR-054, FR-055):
   - Single-column design
   - Source cards stack vertically
   - Input textarea auto-expands (max 5 lines, FR-053)
   - No horizontal scroll

4. **Ask question and verify**:
   - Message bubbles adapt to narrow width
   - Sources remain readable
   - Buttons accessible

**Expected Result**: ✅ PASS if UI remains usable on narrow screens

---

## Performance Validation

Run these tests with DevTools Performance tab recording:

### Test 1: Initial Question Latency

**Steps**:
1. Start performance recording
2. Ask question: "explain backpropagation"
3. Stop recording when streaming begins

**Metrics** (from NFRs):
- [ ] Embedding generation: <100ms (NFR-001)
- [ ] Semantic search: <200ms (NFR-002)
- [ ] Re-ranking: <1s (NFR-003)
- [ ] First token: <3s (NFR-004)
- [ ] Total: <20s 99th percentile (FR-006)

**How to measure**:
- Check console logs with timestamps (add logging in services)
- Use Performance API: `performance.now()` at each phase

---

### Test 2: Follow-Up with Transcript Extraction

**Steps**:
1. Ask initial question (summary-only)
2. Start performance recording
3. Ask follow-up: "can you give a code example?"
4. Stop recording when streaming completes

**Metrics**:
- [ ] Transcript extraction: <5s (from NFR-005 budget)
- [ ] Total: <25s (NFR-005)

---

### Test 3: Re-Ranking Latency

**Steps**:
1. Mock 10 candidate sources
2. Call `ReRankingService.reRank()`
3. Measure time

**Metric**:
- [ ] Re-ranking 10 chunks: <1s (NFR-003, FR-021)

**Fallback Plan**: If >1s, document in plan to test qwen3:2b or qwen3:1b

---

## Quality Validation

### Test 1: Source Relevance (Manual Review)

**Steps**:
1. Ask 10 diverse questions
2. For each answer, manually review top 3 sources
3. Rate relevance: Highly Relevant (HR), Somewhat Relevant (SR), Not Relevant (NR)

**Success Criteria** (NFR-007):
- [ ] ≥80% of answers cite HR sources

**Example Questions**:
- "explain backpropagation"
- "what is gradient descent?"
- "how do neural networks learn?"
- "what are activation functions?"
- "explain convolutional neural networks?"
- [... 5 more related to your library content]

---

### Test 2: Error Rate Monitoring

**Steps**:
1. Ask 20 questions across 3 conversations
2. Count failures (errors, timeouts, incorrect responses)

**Success Criteria** (NFR-008):
- [ ] <5% error rate (<1 failure in 20 queries)

**Log Errors**:
- OllamaOfflineError
- StreamingError
- TimeoutError
- ValidationError

---

## Debugging Tips

### Common Issues

**1. "No sources found" despite videos in library**
- Check: Do videos have embeddings? (IndexedDB `videoEntries` → `embedding` field)
- Fix: Run Phase 7 embedding generation on all videos

**2. Streaming hangs/never completes**
- Check: Ollama service running? (`curl http://127.0.0.1:11434/api/chat`)
- Check: Console errors in DevTools
- Fix: Restart Ollama, check qwen3:4b model installed

**3. Transcript extraction fails**
- Check: Video has captions? (YouTube player CC button)
- Check: Console logs for TranscriptNotAvailableError
- Expected: System should fall back to summary-only (FR-046)

**4. Conversation context lost**
- Check: IndexedDB `messages` store has all messages with correct `sessionId`
- Check: ConversationManager.getConversationHistory() returns history
- Fix: Verify message save logic

**5. Progress indicators stuck**
- Check: Which phase stuck? (embedding, search, streaming)
- Check: DevTools Network tab for failed Ollama requests
- Fix: Add timeout logic to each phase

---

## Acceptance Checklist

Run all 10 scenarios above and check:

**Core Functionality**:
- [ ] Scenario 1: First question works end-to-end
- [ ] Scenario 2: Follow-up maintains context
- [ ] Scenario 3: Source preview integration works
- [ ] Scenario 4: New conversation isolation works
- [ ] Scenario 5: Message actions (copy, regenerate) work

**Edge Cases**:
- [ ] Scenario 6: No videos error is friendly
- [ ] Scenario 7: Ollama offline detection works
- [ ] Scenario 8: No matches error is helpful
- [ ] Scenario 9: Long conversation summarization works
- [ ] Scenario 10: Responsive UI on narrow screens

**Performance**:
- [ ] Initial question <20s (99th percentile)
- [ ] Follow-up with transcript <25s
- [ ] Re-ranking <1s

**Quality**:
- [ ] ≥80% answers cite relevant sources
- [ ] <5% error rate across 20 queries

**Constitution Alignment**:
- [ ] P1: Vanilla JS, instant edit-reload works
- [ ] P2: Works without AI (degrades gracefully)
- [ ] P3: All processing local via Ollama
- [ ] P4: Tiers (summary → transcript) work naturally
- [ ] P5: Transforms videos into queryable knowledge

---

## Next Steps

After quickstart validation:

1. **Document findings**:
   - Performance bottlenecks
   - UX friction points
   - Edge cases not covered

2. **Create tasks.md** (Phase 2):
   - Break down implementation into ordered tasks
   - Mark parallelizable tasks [P]
   - Estimate effort per task

3. **Begin implementation** (Phase 4):
   - TDD: Write contract tests first
   - Implement services
   - Wire up UI
   - Validate with quickstart scenarios

---

**Status**: Ready for /tasks command to generate tasks.md
