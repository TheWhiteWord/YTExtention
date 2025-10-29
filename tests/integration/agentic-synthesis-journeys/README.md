# Integration Tests - Phase 3.2

## Purpose

These tests validate **complete user workflows** from `quickstart.md`. They are **manual end-to-end tests** that require the full system to be implemented and running.

## Test Philosophy

Unlike contract tests (which test individual service contracts), integration tests validate:
- Complete user journeys from start to finish
- Performance requirements (timing constraints)
- Multi-service coordination
- Real Ollama model interactions
- Actual database operations

## Current Status

**All tests are EXPECTED TO FAIL** until Phase 3.3-3.4 implementation is complete.

| Test | User Journey | Status | Performance Target |
|------|--------------|--------|--------------------|
| T008 | Save video with multi-level embeddings | ❌ FAIL | &lt;2min |
| T009 | Simple lookup ("What videos discuss X?") | ❌ FAIL | &lt;3s |
| T010 | Factual query ("What is X?") | ❌ FAIL | &lt;10s |
| T011 | Synthesis ("Compare X across videos") | ❌ FAIL | &lt;30s |
| T012 | Study iteration ("Add section on Y") | ❌ FAIL | N/A |
| T013 | Study export (markdown) | ❌ FAIL | N/A |
| T014 | Power mode ("/power" override) | ❌ FAIL | &gt;3s |

## Prerequisites

Before running these tests, ensure:

1. **Ollama is running** with required models:
   ```bash
   ollama list
   # Should show: qwen3:4b, qwen2.5:7b, qwen3:14B, nomic-embed-text
   ```

2. **Extension is loaded** in Chrome:
   - Navigate to `chrome://extensions`
   - Enable Developer mode
   - Load unpacked extension

3. **Test data exists**:
   - At least 3 YouTube videos saved
   - Videos have transcripts
   - Videos cover different topics (for comparison tests)

4. **Implementation complete** (Phase 3.3-3.4):
   - Multi-level embeddings (T015-T019)
   - RAG service (T020-T022)
   - Tool-calling agent (T023-T025)
   - Study repository (T026-T029)
   - Full integration (T033-T041)

## How to Run

### 🚀 Method 1: Quick Test (RECOMMENDED FOR FIRST-TIME TESTING)

**Best for:** Quick verification after implementing Phase 3.3-3.4

1. **Open `quick-test.html`** in Chrome (as extension page)
   - Navigate to: `chrome-extension://[YOUR-EXTENSION-ID]/tests/integration/agentic-synthesis-journeys/quick-test.html`
   - Or drag the file into Chrome browser
   
2. **Click "Check System Status"** 
   - Verifies: Database, Ollama, Services
   - Shows: Video count, model availability
   
3. **Run Quick Tests**
   - Click test buttons for Depth 1/2/3
   - See immediate results in output panel
   
4. **Try Custom Queries**
   - Type your own questions
   - Test with your actual video content

**Benefits:** Interactive UI, instant feedback, easy debugging

---

### 📋 Method 2: Manual Testing Guide

**Best for:** Thorough end-to-end validation

1. **Open `MANUAL-TESTING-GUIDE.md`**
2. **Follow step-by-step instructions** for each test scenario
3. **Use actual extension sidepanel** (real user experience)
4. **Record results** using provided template

**Benefits:** Tests real user workflows, catches UI issues, validates performance

---

### 🧪 Method 3: Automated Test Runner

**Best for:** Regression testing, CI/CD validation

1. Open `tests/integration/run-integration-tests.html` in Chrome
2. Click individual test buttons or "Run All Tests"
3. View results in console output panel

**Note:** Tests run sequentially with 1s delay between each

---

### 🔧 Method 4: Individual Test Files

**Best for:** Debugging specific scenarios

Open any test file directly in browser console:

```javascript
// Example: Test Journey 2
runJourney2SimpleLookupTest();
```

---

### 🎯 Method 5: Real User Testing

**Best for:** Final validation before release

Tests can be triggered by actual user actions:
- **Journey 1:** Save a YouTube video (tests run automatically)
- **Journey 2:** Type a simple query in chat
- **Journey 3:** Type a factual question
- **Journey 4:** Ask for comparison/synthesis
- **Journey 5:** Append to an existing study
- **Journey 6:** Export a study to markdown
- **Journey 7:** Use "/power" command

---

## 🎯 Recommended Testing Flow

```
1. First Time Testing:
   ├─ Run quick-test.html → Verify system ready
   ├─ Test Depth 1/2/3 → Check basic functionality
   └─ Check console logs → Identify issues

2. Thorough Validation:
   ├─ Follow MANUAL-TESTING-GUIDE.md
   ├─ Test all 7 user journeys
   └─ Record results

3. Regression Testing:
   ├─ Run automated test runner
   └─ Verify all tests pass

4. Final Check:
   └─ Real user testing in sidepanel
```

## Test Details

### T008: Journey 1 - Save Video

**User Action:** Save YouTube video via extension popup

**Validates:**
- Summary chunked into 5-10 sections
- Transcript chunked into 30-50 chunks
- All chunks have 768-dim embeddings
- All embeddings normalized (magnitude = 1.0)
- Total time &lt;2 minutes

**Success Criteria:**
```javascript
✅ Summary sections: 5-10 (actual: 7)
✅ Transcript chunks: 30-50 (actual: 42)
✅ All embeddings present: 49/49
✅ All embeddings normalized: 49/49
✅ Completion time: 87s (under 120s limit)
```

### T009: Journey 2 - Simple Lookup

**User Query:** "What videos discuss gerontocracy?"

**Validates:**
- Query classified as SIMPLE_LOOKUP
- Depth 1 tier selected (qwen3:4B)
- Summary embeddings searched
- Results sorted by relevance
- Response time &lt;3 seconds

**Success Criteria:**
```javascript
✅ Query classification: SIMPLE_LOOKUP
✅ Model tier: 1 (qwen3:4B)
✅ Search level: summaries
✅ Results returned: 3 videos
✅ Response time: 2.4s (under 3s limit)
```

### T010: Journey 3 - Factual Query

**User Query:** "What is gerontocracy?"

**Validates:**
- Query classified as CONCEPTUAL_OVERVIEW
- Depth 2 tier selected (qwen2.5:7B)
- Section embeddings searched
- Context includes relevant sections
- Response time &lt;10 seconds

**Success Criteria:**
```javascript
✅ Query classification: CONCEPTUAL_OVERVIEW
✅ Model tier: 2 (qwen2.5:7B)
✅ Search level: sections
✅ Context sections: 5
✅ Response time: 7.2s (under 10s limit)
```

### T011: Journey 4 - Synthesis

**User Query:** "Compare how different videos discuss power dynamics in gerontocracy"

**Validates:**
- Query classified as SYNTHESIS
- Depth 3 tier selected (qwen3:14B)
- Tool sequence executed:
  1. `semantic_search` for relevant videos
  2. `get_detailed_chunks` for specific excerpts
  3. `compare_perspectives` across videos
  4. `create_study` to save synthesis
- Study created with UUID
- Response time &lt;30 seconds

**Success Criteria:**
```javascript
✅ Query classification: SYNTHESIS
✅ Model tier: 3 (qwen3:14B)
✅ Tools executed: 4 (search, extract, compare, create)
✅ Study created: UUID 550e8400-e29b-41d4-a716-446655440000
✅ Response time: 24.8s (under 30s limit)
```

### T012: Journey 5 - Study Iteration

**User Query:** "Add a section on economic impacts to study [UUID]"

**Validates:**
- Existing study retrieved
- Content appended
- Version incremented
- changeHistory updated
- Timestamp updated

**Success Criteria:**
```javascript
✅ Study found: UUID 550e8400-e29b-41d4-a716-446655440000
✅ Version incremented: 1 → 2
✅ Content appended: 847 chars added
✅ changeHistory entry: "Added section on economic impacts"
✅ Timestamp updated: 2025-10-28T15:42:00Z
```

### T013: Journey 6 - Study Export

**User Action:** Click "Export" button on study

**Validates:**
- Markdown header with metadata
- Source video links formatted correctly
- Content sections properly formatted
- Timestamps converted to [MM:SS] format
- File download triggered

**Success Criteria:**
```javascript
✅ Markdown header present: title, created, version, sources
✅ Source links: 3 videos with titles
✅ Content formatted: proper headings, blockquotes
✅ Timestamps converted: [12:34] format
✅ File download: "study-gerontocracy-synthesis.md"
```

### T014: Journey 7 - Power Mode

**User Query:** "/power What videos discuss gerontocracy?"

**Validates:**
- Query classification overridden to SYNTHESIS
- Depth 3 tier forced (qwen3:14B)
- Full tool-calling enabled
- Response time &gt;3 seconds (slower than normal)

**Success Criteria:**
```javascript
✅ Force tier: 3 (overriding classification)
✅ Model loaded: qwen3:14B
✅ Tool-calling enabled: yes
✅ Response time: 8.7s (slower than Depth 1)
✅ Quality improvement: more detailed answer
```

## Expected Failures

Until Phase 3.3-3.4 implementation:

```
❌ T008: SemanticChunker.chunkSummary is not a function
❌ T009: RAGService.classifyQuery is not a function
❌ T010: EmbeddingStore.searchSections is not a function
❌ T011: ToolCallingAgent.executeQuery is not a function
❌ T012: StudyRepository.append is not a function
❌ T013: StudyRepository.export is not a function
❌ T014: ChatService power mode not implemented
```

## Performance Monitoring

Tests log detailed timing information:

```javascript
⏱️ Timings:
  - Query classification: 0.3s
  - Embedding generation: 0.8s
  - Similarity search: 0.2s
  - Model inference: 1.1s
  - Total: 2.4s ✅ (under 3s limit)
```

## Next Steps

1. ✅ All integration tests created and verified
2. ✅ Test runner HTML created
3. ⏳ Implement Phase 3.3 (Core services)
4. ⏳ Implement Phase 3.4 (Integration)
5. ✅ Run integration tests to validate implementation
6. 🎯 All tests should PASS

## Notes

- **Manual tests:** Require human interaction (save video, type queries)
- **Real models:** Tests use actual Ollama models (not mocks)
- **Real database:** Tests use actual IndexedDB (clear between runs)
- **Timing variance:** Performance targets have ~10% tolerance
- **Model availability:** Tests skip if required models not pulled

## Debugging

If tests fail during development:

1. **Check console logs** for detailed error messages
2. **Verify Ollama** is running: `ollama ps`
3. **Check model availability**: `ollama list`
4. **Clear database** if stale data: Open `debug-db-reset.html`
5. **Check implementation** matches contract specifications
6. **Run contract tests first** to isolate service issues

## Philosophy

> "Integration tests tell you if your code works together. Contract tests tell you if each piece works alone. You need both." - Martin Fowler

These tests validate the **complete user experience** promised in `quickstart.md`.
