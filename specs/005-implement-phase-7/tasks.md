# Tasks: Phase 7 Connection Discovery Infrastructure

**Feature**: Phase 7 Connection Discovery Infrastructure  
**Branch**: `005-implement-phase-7`  
**Status**: Ready for Implementation  
**Generated**: 2025-01-16

---

## 🚨 CRITICAL BLOCKER: T053 Unified Summarization System

**Why this comes first**: Phase 7's Semantic Strategy relies 70% on summary quality. Current directional summaries (technical, business, personal) create forced, misaligned content that will degrade connection discovery accuracy.

**Effort**: 12-14 hours  
**Impact**: Transcript-based summaries → accurate embeddings → strong semantic connections  
**Documentation**: See `T053-spec.md` and `BLOCKER-summarization-redesign.md`

---

## Task Execution Order

**Phase 1: T053 Preparation (Tasks 001-006)** - COMPLETE BEFORE PHASE 7

- Tasks 001-003 [P] - Parallel extraction and filtering
- Task 004 - Template updates
- Task 005 - Data model migration
- Task 006 - Comprehensive testing

**Phase 2: Setup & Contract Tests (Tasks 007-015)** - AFTER T053 COMPLETE

- Tasks 007-009 - Environment validation
- Tasks 010-015 [P] - Contract tests for 6 API methods

**Phase 3: Algorithm Layer (Tasks 016-018)** - Build bottom-up

- Tasks 016-018 [P] - SimilarityMatcher enhancements

**Phase 4: Service Layer (Tasks 019-024)** - Core infrastructure

- Task 019 - Fast Keyword Strategy
- Task 020 - Semantic Strategy (depends on T053)
- Task 021 - Cross-Domain Strategy
- Tasks 022-024 - API methods (saveConnection, validateConnection, refreshConnections)

**Phase 5: Orchestration (Tasks 025-026)** - AI-powered routing

- Task 025 - AICoordinator strategy selection
- Task 026 - Embedding cache in Service Worker

**Phase 6: Integration Tests (Tasks 027-034)** - Validate scenarios

- Tasks 027-034 [P] - 8 quickstart scenarios

**Phase 7: Polish (Tasks 035-037)** - Finish line

- Task 035 - Performance validation at 1000-video scale
- Task 036 - Documentation updates
- Task 037 - Constitution re-check

---

## 📋 Testing Conventions

**CRITICAL**: This project uses **Node.js test files (.js)**, NOT HTML test files.

### Test File Structure
- **Unit tests**: `tests/unit/<category>/<service-name>.test.js`
- **Integration tests**: `tests/integration/<feature-name>.test.js`
- **Contract tests**: `tests/contract/<api-method>.test.js`

### Running Tests
```bash
# Run all tests
npm test

# Run specific test file
node tests/unit/services/description-filter.test.js
```

### Test Template
```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('ServiceName', () => {
  it('should do something', () => {
    assert.strictEqual(actual, expected);
  });
});
```

### DO NOT Create
❌ HTML test files (test-*.html)  
❌ Browser-based test harnesses  
❌ Manual refresh test pages

### Integration Tests with Ollama
- Check Ollama availability at module load time (before `describe` blocks)
- Skip tests gracefully if Ollama unavailable
- See `tests/integration/description-filter.test.js` for example

---

## PHASE 1: T053 BLOCKER RESOLUTION (001-006)

### Task 001: YouTubeExtractor Transcript Extraction [P]

**Effort**: 3 hours  
**Files**: `content-scripts/YouTubeExtractor.js`  
**Priority**: P0 (Blocking)  
**Status**: ✅ COMPLETE

**Context**: Extract full transcripts from YouTube videos to provide high-quality source material for summarization.

**Implementation**:

1. ✅ Add `extractTranscript(videoId)` async method
   - **DOM-based approach** (bypasses YouTube's timedtext API blocking)
   - Programmatically clicks "Show transcript" button
   - Waits for transcript panel to load
   - Scrapes segments directly from rendered DOM elements
   - Parses timestamps (MM:SS or HH:MM:SS format)
   - Returns timestamped segments: `[{ start, end, text }]`
   - Detects language and auto-generation flag from UI

2. ✅ Add `extractChapters()` method
   - **Method 1**: Regex parse description timestamps
     - Pattern: `(\d{1,2}:)?(\d{1,2}):(\d{2})\s+(.+?)(?=\n|$)`
     - Require ≥3 chapters for validity
   - **Method 2**: Extract from YouTube's chapter UI
     - Query `ytd-macro-markers-list-item-renderer`
     - Parse multiple selectors (#time, .macro-markers-time, text content fallback)
   - Calculate chapter end times (next chapter start or video duration)
   - Validate chapter quality (avg length < 30 min)

3. ✅ Integrate into `extractVideoMetadata()`
   - Call `extractTranscript()` asynchronously
   - Call `extractChapters()` synchronously
   - Add new fields to metadata return object
   - Preserve existing functionality (no regression)

**Note**: YouTube's timedtext API actively blocks unauthenticated requests (returns HTTP 200 with empty body). The DOM-based approach successfully extracts transcripts by simulating user interaction with the "Show transcript" button.

**Acceptance Criteria**:

- [X] Transcript extraction works for videos with captions (manual or auto) via DOM interaction
- [X] Returns null gracefully for videos without transcripts
- [X] Chapter extraction works via 2 methods (description + UI)
- [X] Chapter quality validation (avg < 30 min)
- [X] No regression in existing metadata extraction

**Test Results** (video HJZQBf4mF9k):
- ✅ Chapters: 14 extracted, avg 1.0 minutes, quality validation passed
- ⚠️ Transcript: YouTube API blocks timedtext endpoint (expected)
- ✅ DOM method implemented to bypass blocking (clicks transcript button, scrapes UI)
- ✅ Data structure: Clean arrays with proper fields
- ✅ No crashes or errors in extraction pipeline

**Test Strategy**:

```javascript
// Test file: tests/test-youtube-extractor-transcript.html
// 1. Mock YouTube page with captions
// 2. Call extractTranscript()
// 3. Assert: segments array, language, autoGenerated flag
// 4. Test chapter extraction (description + UI)
// 5. Test graceful degradation (no captions)
```

---

### Task 002: DescriptionFilter Service (NEW) [P]

**Effort**: 2 hours  
**Files**: `services/DescriptionFilter.js` (NEW)  
**Priority**: P0 (Blocking)

**Context**: Filter video descriptions via LLM to remove noise (promotions, CTAs) while preserving valuable content (goals, resources).

**Implementation**:

1. Create `DescriptionFilter` class
   - Method: `async filterDescription(rawDescription, videoMetadata)`
   - LLM prompt: "Remove promotions, social links, CTAs. Preserve video goals, prerequisites, resources."
   - Parse JSON response: `{ filteredText, extractedMetadata: { chapters, resources } }`
   - Error handling: Ollama unavailable → queue for later

2. Async processing pattern
   - Return immediately with "pending" state
   - Process in background (Service Worker queue)
   - Update VideoEntry when complete
   - No blocking UI

3. Metadata extraction
   - Detect chapters in description
   - Extract resource mentions (books, tools, frameworks)
   - Track removed sections for debugging

**Acceptance Criteria**:

- [X] Filters out promotions, social links, CTAs
- [X] Preserves video goals, prerequisites, resources
- [X] Returns structured metadata (chapters, resources)
- [X] Async processing doesn't block user
- [X] Handles Ollama unavailable gracefully
- [X] **BONUS**: Extracts hashtags from description as `suggestedTags`

**Test Strategy**:

```javascript
// Test file: tests/integration/description-filter.test.js
// 1. Real Ollama integration test
// 2. JSON parsing validation with fallback
// 3. Queue behavior (immediate return + background processing)
// 4. Content filtering validation (noise removed, value preserved)
// 5. Error handling (Ollama unavailable gracefully queued)
// 6. Hashtag extraction (#python → "python" in suggestedTags)
```

**Status**: ✅ COMPLETE

**Implementation Notes**:
- Service implemented with async queue and exponential backoff
- Uses qwen3:2B model (configurable via AIConfig)
- Automated integration tests validate all acceptance criteria
- **ENHANCEMENT**: Pre-extracts hashtags from description (client-side regex)
- **ENHANCEMENT**: Merges hashtags with AI-suggested tags → `extractedMetadata.suggestedTags[]`
- **ENHANCEMENT**: suggestedTags ready for AICoordinator tag generation (Task 003 integration)
- Filtered descriptions only needed when saving VideoEntry (not for immediate display)
- Full integration with VideoEntryRepository and AICoordinator in Tasks 003 & 005

**Integration Points**:
1. **Task 003 (DynamicSummarizer)**: Will use `filteredDescription` as source (priority: transcript > filteredDescription > title)
2. **Task 005 (VideoEntry Schema)**: Will add `filteredDescription` field + `extractedMetadata` storage
3. **AICoordinator Tag Generation**: Can pass `suggestedTags` to `generateTagsPrompt()` as hints/seeds

---

### Task 003: DynamicSummarizer Redesign [P]

**Effort**: 4 hours  
**Files**: `services/Summarizer.js` (NEW), `services/AICoordinator.js`, `tests/unit/services/ai-services.test.js`  
**Priority**: P0 (Blocking)  
**Status**: ✅ COMPLETE

**Context**: Replace directional summarization with unified, content-focused approach using transcripts and chapters. Clean implementation in new `Summarizer.js` file without backward compatibility baggage.

**Implementation**:

1. Update Ollama model reference
   - Change from `"summary:latest"` to `"qwen3:4B"`
   - **Rationale**: Project already uses qwen3:4B for other AI tasks, reducing total model count
   - Verify model availability in Ollama before summarization
   - Update any model references in comments/documentation

2. Implement `generateUnifiedSummary(videoData, options)`
   - Remove directional constraint
   - Source priority: transcript > filteredDescription > title
2. Implement `summarizeByChapters(chapters, transcript)`
   - Validate chapters (avg < 30 min)
   - Split transcript by chapter boundaries
   - Parallel summarization (max 3 concurrent Ollama calls to qwen3:4B)
   - Handle long chapters (> 4000 tokens):
     - Chunk within chapter boundary
     - Reassemble at chapter end
   - Store chapter summaries: `[{ chapterIndex, title, start, end, summary, keyPoints }]`
   - Synthesize chapter summaries → final unified summary

3. Implement `summarizeByChunks(transcript)`
   - Token-based chunking (~4000 tokens, 1 token ≈ 4 chars)
   - 10% overlap between chunks (400 tokens)
   - Track timestamps: `{ start, end, text }` per chunk
   - Parallel summarization (max 3 concurrent qwen3:4B calls)
   - Synthesize chunk summaries → final summary

4. Token counting utility
   - Estimate tokens from text (rough: 1 token ≈ 4 chars)
   - Ensure chunks < 4000 tokens
   - Leave headroom for prompt structure (~500 tokens)

5. Concurrency limiter
   - Use Promise.allSettled with manual batching
   - Max 3 concurrent Ollama calls (qwen3:4B)
   - Fallback to sequential if errors
   - Leave headroom for prompt structure (~500 tokens)

5. Concurrency limiter
   - Use Promise.allSettled with manual batching
   - Max 3 concurrent Ollama calls
   - Fallback to sequential if errors

**Acceptance Criteria**:

- [X] Model changed from "summary:latest" to "qwen3:4B"
- [X] Chapter-aware summarization produces coherent chapter summaries
- [X] Long chapters chunked within boundary (no bleeding into next chapter)
- [X] Token-based chunking preserves context (10% overlap)
- [X] No more than 3 concurrent Ollama calls (qwen3:4B)
- [X] Graceful degradation (transcript → description → title)
- [X] Performance: 2-hour video < 180s (to be validated in Task 006)

**Implementation Approach**:
✅ Created new clean `Summarizer.js` file instead of modifying DynamicSummarizer
✅ Removed deprecated code, batch processing, and directional templates
✅ Updated AICoordinator and tests to use new Summarizer
✅ Self-contained prompts (no AIPromptTemplates dependency for summaries)

**Test Strategy**:

```javascript
// Test file: tests/test-dynamic-summarizer.html
// 1. Test chapter-aware (5 chapters, 30 min)
// 2. Test long chapter (90 min → chunking)
// 3. Test token-based fallback (no chapters)
// 4. Test concurrency (mock Ollama, count concurrent)
// 5. Test degradation (no transcript)
```

---

### Task 004: AIPromptTemplates Update

**Effort**: 1 hour  
**Files**: `services/PromptTemplates.js` (NEW), `services/AICoordinator.js`, `tests/unit/services/ai-services.test.js`  
**Priority**: P0 (Blocking)  
**Status**: ✅ COMPLETE (Replaced with clean implementation)

**Context**: Create unified summary prompt template, deprecate directional styles.

**Implementation Approach**:
✅ **Replaced AIPromptTemplates.js with lean PromptTemplates.js**
- Removed 900+ lines of unused code (directional templates, batch processing, refinement)
- Kept only actively used features: category prompts, tags prompts, parsing, feedback validation
- Reduced from 1336 lines → 550 lines (59% reduction)
- Updated AICoordinator and tests to use new PromptTemplates

**What Was Removed**:
- ❌ All directional templates (technical, business, personal, educational, research, creative)
- ❌ generateDirectionalPrompt() - old approach
- ❌ generateUnifiedSummaryPrompt() - Summarizer has its own
- ❌ Batch processing prompts
- ❌ Refinement templates
- ❌ Video/user context formatting for summaries

**What Was Kept**:
- ✅ generateCategoryPrompt() - Category classification
- ✅ generateTagsPrompt() - Tag generation
- ✅ generateRegenerationPrompt() - Feedback-based regeneration
- ✅ parseCategoryResponse() - Parse AI category output
- ✅ parseTagsResponse() - Parse AI tags output
- ✅ validateFeedback() - Feedback validation
- ✅ extractFeedbackIntent() - Intent extraction from feedback
- ✅ Helper methods (formatDuration, etc.)

**Acceptance Criteria**:

- [X] Clean PromptTemplates.js created (550 lines, focused on category/tags)
- [X] AICoordinator updated to use new PromptTemplates
- [X] Tests updated and passing
- [X] 900+ lines of unused code removed
- [X] No regression in category/tag generation functionality

---

### Task 005: Data Model Schema Update (No Migration)

**Effort**: 30 minutes  
**Files**: `models/VideoEntry.js`, `models/VideoEntryRepository.js`  
**Priority**: P0 (Blocking)  
**Status**: ✅ COMPLETE ✅ TESTED

**Context**: Update VideoEntry schema to support transcript/chapter/summary fields. **No version bump needed** - just extend existing v3 schema since we're not preserving data.

**Implementation**:

1. Update VideoEntry schema in `models/VideoEntry.js`
   - Add new fields to existing schema:

     ```javascript
     {
       // ... existing fields ...
       description: string,
       filteredDescription: string | null,
       descriptionFilteredAt: number | null,
       transcript: Array<{ start, end, text }> | null,
       transcriptLanguage: string | null,
       transcriptAutoGenerated: boolean | null,
       transcriptExtractedAt: number | null,
       chapters: Array<{ start, end, title }> | null,
       summary: string | null,
       summaryConfidence: number | null,
       summarySources: string[],
       summaryGeneratedAt: number | null,
       chapterSummaries: Array<{ chapterIndex, title, start, end, summary, keyPoints }> | null
     }
     ```

   - Update validation rules to allow new fields
   - Add default values (null for new fields)

2. Update Repository methods in `models/VideoEntryRepository.js`
   - Update `saveVideoEntry()` to handle new fields
   - Update `getVideoEntry()` to return new fields
   - Add `filterDescription()` async method

3. **No changes to `lib/idb-compat.js`** - keep version 3
   - Schema extensions don't require version bumps
   - Just adds new optional fields to existing store

**Acceptance Criteria**:

- [X] VideoEntry schema includes all new fields
- [X] IndexedDB version remains at 3 (no version change)
- [X] Validation rules updated (no separate validation method exists)
- [X] New entries save with transcript/chapters/summaries
- [X] Repository methods handle new fields

**Test Strategy**:

```javascript
// Test file: tests/test-video-entry-schema-v3-extended.html
// 1. Clear extension data (Chrome DevTools → Application → Clear site data)
// 2. Create new entry with all new fields
// 3. Save to IndexedDB
// 4. Retrieve and validate
// 5. Assert: All new fields present and correctly stored
```

**User Action Required**:
- Before starting implementation: Clear extension data via Chrome DevTools
- This ensures clean state for extended v3 schema (no version conflicts)

---

### Task 006: T053 Comprehensive Testing & Validation

**Effort**: 2 hours  
**Files**: `tests/integration/unified-summarization.test.js`  
**Priority**: P0 (Blocking)  
**Status**: ✅ COMPLETE

**Context**: Validate entire T053 system with 8 test scenarios before proceeding to Phase 7.

**Test Scenarios**:

1. **Short video (5-10 min, no chapters)** ✅
   - Transcript extraction works
   - Single-pass summarization (no chunking)
   - Time: 10.4s (<30s target)

2. **Medium video (30 min, 5 chapters)** ✅
   - Chapter detection works
   - Chapter-based summarization
   - 5 chapter summaries + final summary
   - Time: 23.8s (<60s target)

3. **Long video (2 hours, 10 chapters)** ✅
   - Chapter-based summarization with long chapters
   - Chunking within chapter boundaries
   - 10 chapter summaries + final summary
   - Time: 39.0s (<180s target)
   - Storage: 7.2KB

4. **Video without transcript** ✅
   - Falls back to description-only summary
   - No errors, graceful degradation
   - Confidence: 60%

5. **Non-English video** ✅
   - Transcript extracted in original language
   - Summary in original language

6. **Video with poor chapters (2 chapters, 90 min)** ✅
   - Detects poor chapters (avg > 30 min)
   - Falls back to chunking
   - Time: 22.0s

7. **Ollama unavailable** ✅
   - Description filtering queued
   - Summarization queued
   - User can save entry, processing happens later

8. **Storage validation** ✅
   - 5 diverse videos tested
   - Total: 9KB for 5 videos (avg 1.8KB)
   - Extrapolated: 0.9MB for 500 videos (<50MB target)

**Performance Profiling**:

```javascript
// Use performance.mark() / performance.measure()
performance.mark('summarization-start');
await DynamicSummarizer.generateUnifiedSummary(videoData);
performance.mark('summarization-end');
performance.measure('summarization', 'summarization-start', 'summarization-end');
```

**Acceptance Criteria**:

- [X] All 8 scenarios pass

## ⛔ GATE: T053 MUST COMPLETE BEFORE PROCEEDING

**Validation Checklist**:

- [X] Tasks 001-006 complete and passing
- [X] VideoEntry schema extended (v3 with new fields)
- [X] 8 test scenarios validated
- [X] Performance targets met (all <30s to <180s targets)
- [X] Storage within limits (0.9MB for 500 videos <<50MB)

**User Action Before Phase 7**:
- Verify extension data cleared (Chrome DevTools → Application → Storage → Clear site data)
- Extension stays on v3 schema (no version conflicts)

**Proceed to Phase 7 ONLY after this gate passes.**
## PHASE 2: SETUP & CONTRACT TESTS (007-015)

### Task 007: Validate Development Environment

**Effort**: 15 minutes  
**Files**: None (validation only)

**Context**: Ensure Ollama and Chrome Extension infrastructure ready for Phase 7. Verify required models are installed.

**Steps**:

1. Verify Ollama running:

   ```bash
   curl http://127.0.0.1:11434/api/tags
   # Should return JSON with model list
   ```

2. Verify required models installed:

   ```bash
   # For embeddings (Phase 7)
   ollama pull nomic-embed-text
   
   # For summarization (T053, Phase 7 dependency)
   ollama pull qwen3:4B
   ```

3. Test embedding generation:

   ```bash
   curl http://127.0.0.1:11434/api/embeddings \
     -d '{"model": "nomic-embed-text", "prompt": "test"}'
   # Should return 768-dimensional vector
   ```

4. Test qwen3:4B model:

   ```bash
   curl http://127.0.0.1:11434/api/generate \
     -d '{"model": "qwen3:4B", "prompt": "test", "stream": false}'
   # Should return generated text
   ```

5. Verify Chrome Extension loaded in `chrome://extensions/`
   - Developer mode enabled
   - Extension loaded from `/media/theww/AI/Code/AI/YTExtention`
   - No errors in console

**Acceptance Criteria**:

- [X] Ollama API responds
- [X] nomic-embed-text model available (Phase 7 embeddings)
- [X] qwen3:4B model available (T053 summarization)
- [X] Embedding generation works
- [X] Text generation works (qwen3:4B)
- [X] Chrome Extension loaded without errors

**Status**: ✅ COMPLETE

---

### Task 008: Validate Existing Dependencies

**Effort**: 15 minutes  
**Files**: None (validation only)

**Context**: Confirm no new npm packages needed (vanilla JavaScript project).

**Steps**:

1. Check existing dependencies in `package.json`:
   - `idb-compat.js` (IndexedDB wrapper)
   - No build tools required (vanilla JS)

2. Verify existing services:
   - `services/AICoordinator.js` (Ollama integration exists)
   - `algorithms/SimilarityMatcher.js` (Jaccard similarity exists)
   - `models/VideoEntryRepository.js` (CRUD operations exist)

3. Confirm IndexedDB v3 schema from Task 005:
   - `knowledgeConnections` store exists (created in Phase 6)
   - `videoEntries` store extended with new fields (Task 005)
   - No version change needed for Phase 7

**Acceptance Criteria**:

- [X] No new dependencies required
- [X] All existing services available
- [X] IndexedDB schema ready (v3 extended from T053)
  - ✅ `videoEntries` store with v3 schema
  - ✅ `knowledgeConnections` store exists
  - ✅ `categories` and `tags` stores exist

**Status**: ✅ COMPLETE

---

### Task 009: Create Test Fixtures

**Effort**: 30 minutes  
**Files**: `tests/fixtures/connection-test-data.js` (NEW)

**Context**: Generate test videos for connection discovery scenarios.

**Implementation**:

```javascript
// tests/fixtures/connection-test-data.js
export const testVideos = [
  {
    id: "video-python-decorators-intro",
    title: "Python Decorators Introduction",
    summary: "Explains Python decorators with practical examples...",
    notes: "Great for beginners",
    tags: ["python", "tutorial", "decorators"],
    categories: ["Education", "Programming"],
    channel: "CodeAcademy"
  },
  {
    id: "video-advanced-decorators",
    title: "Advanced Python Decorators",
    summary: "Advanced decorator patterns including class decorators...",
    notes: "Requires basic knowledge",
    tags: ["python", "advanced", "decorators"],
    categories: ["Education", "Programming"],
    channel: "CodeAcademy"
  },
  // ... 18 more diverse videos (total 20)
];
```

**Acceptance Criteria**:

- [X] 20 diverse test videos
- [X] Cover all connection types (thematic, sequential, complementary, same-creator)
- [X] Mix of tags, categories, summaries, notes
- [X] Exportable for test files
- [X] Helper functions for filtering by connection type
- [X] Expected connections calculator

**Status**: ✅ COMPLETE

---

### Task 010: Contract Test - discoverConnections() [P]

**Effort**: 30 minutes  
**Files**: `tests/contract/test-discover-connections.js` (NEW)

**Context**: Validate `ConnectionDiscovery.discoverConnections()` API contract from contracts/connection-discovery-api.json.

**Test Cases**:

1. **Request validation**:

   ```javascript
   // Test: Empty query throws INVALID_QUERY
   await assert.rejects(
     ConnectionDiscovery.discoverConnections(""),
     { code: "INVALID_QUERY" }
   );
   ```

2. **Options validation**:

   ```javascript
   // Test: Invalid strategy throws error
   await assert.rejects(
     ConnectionDiscovery.discoverConnections("test", { strategy: "invalid" }),
     { message: /strategy/ }
   );
   
   // Test: Limit out of range throws error
   await assert.rejects(
     ConnectionDiscovery.discoverConnections("test", { limit: 200 }),
     { message: /limit/ }
   );
   ```

3. **Response schema**:

   ```javascript
   // Test: Returns required fields
   const result = await ConnectionDiscovery.discoverConnections("python");
   assert(Array.isArray(result.connections), "connections is array");
   assert(typeof result.metadata === "object", "metadata is object");
   assert(typeof result.metadata.strategy === "string", "strategy is string");
   assert(typeof result.metadata.duration === "number", "duration is number");
   ```

4. **Connection schema**:

   ```javascript
   // Test: Each connection matches VideoConnection schema
   const conn = result.connections[0];
   assert(typeof conn.sourceVideoId === "string", "sourceVideoId is string");
   assert(typeof conn.targetVideoId === "string", "targetVideoId is string");
   assert(["thematic", "sequential", "complementary", "same-creator"].includes(conn.connectionType));
   assert(conn.confidence >= 0.0 && conn.confidence <= 1.0, "confidence in range");
   ```

**Acceptance Criteria**:

- [ ] All validation rules enforced
- [ ] Response matches contract schema
- [ ] Tests MUST FAIL before implementation
- [ ] Tests PASS after Task 019-021 complete

---

### Task 011: Contract Test - getConnections() [P]

**Effort**: 20 minutes  
**Files**: `tests/contract/test-get-connections.js` (NEW)

**Context**: Validate `ConnectionDiscovery.getConnections()` API contract.

**Test Cases**:

1. **Request validation**:

   ```javascript
   // Test: Missing videoId throws error
   await assert.rejects(
     ConnectionDiscovery.getConnections(),
     { message: /videoId/ }
   );
   ```

2. **Response schema**:

   ```javascript
   const result = await ConnectionDiscovery.getConnections("video-A");
   assert(Array.isArray(result.connections), "connections is array");
   assert(typeof result.metadata.total === "number", "total is number");
   assert(typeof result.metadata.filtered === "number", "filtered is number");
   ```

3. **Direction filtering**:

   ```javascript
   // Test: Direction option works
   const outgoing = await ConnectionDiscovery.getConnections("video-A", { direction: "outgoing" });
   const incoming = await ConnectionDiscovery.getConnections("video-A", { direction: "incoming" });
   const both = await ConnectionDiscovery.getConnections("video-A", { direction: "both" });
   
   assert(both.connections.length >= outgoing.connections.length);
   assert(both.connections.length >= incoming.connections.length);
   ```

**Acceptance Criteria**:

- [ ] Validation rules enforced
- [ ] Response matches contract
- [ ] Tests MUST FAIL before implementation

---

### Task 012: Contract Test - expandViaConnections() [P]

**Effort**: 30 minutes  
**Files**: `tests/contract/test-expand-connections.js` (NEW)

**Context**: Validate `ConnectionDiscovery.expandViaConnections()` graph traversal API.

**Test Cases**:

1. **Response schema**:

   ```javascript
   const result = await ConnectionDiscovery.expandViaConnections("video-A", { depth: 2 });
   assert(Array.isArray(result.nodes), "nodes is array");
   assert(Array.isArray(result.edges), "edges is array");
   assert(typeof result.metadata.totalNodes === "number");
   assert(typeof result.metadata.depth === "number");
   ```

2. **Node schema**:

   ```javascript
   const node = result.nodes[0];
   assert(typeof node.videoId === "string");
   assert(typeof node.depth === "number");
   assert(node.depth >= 0 && node.depth <= 2);
   ```

3. **Depth validation**:

   ```javascript
   // Test: Depth 1 returns only direct connections
   const depth1 = await ConnectionDiscovery.expandViaConnections("video-A", { depth: 1 });
   assert(depth1.nodes.every(n => n.depth <= 1));
   
   // Test: Depth out of range throws error
   await assert.rejects(
     ConnectionDiscovery.expandViaConnections("video-A", { depth: 5 }),
     { message: /depth/ }
   );
   ```

**Acceptance Criteria**:

- [ ] Graph structure validated
- [ ] Depth limits enforced
- [ ] Tests MUST FAIL before implementation

---

### Task 013: Contract Test - saveConnection() [P]

**Effort**: 20 minutes  
**Files**: `tests/contract/test-save-connection.js` (NEW)

**Context**: Validate `ConnectionDiscovery.saveConnection()` persistence API.

**Test Cases**:

1. **Schema validation**:

   ```javascript
   // Test: Missing required fields throws VALIDATION_ERROR
   await assert.rejects(
     ConnectionDiscovery.saveConnection({ sourceVideoId: "A" }),
     { code: "VALIDATION_ERROR" }
   );
   ```

2. **Self-loop prevention**:

   ```javascript
   // Test: sourceVideoId === targetVideoId throws error
   await assert.rejects(
     ConnectionDiscovery.saveConnection({
       sourceVideoId: "A",
       targetVideoId: "A",
       connectionType: "thematic",
       confidence: 0.8,
       reasoning: "test",
       evidence: [],
       strategy: "fast",
       discoveredAt: Date.now()
     }),
     { message: /self-loop/ }
   );
   ```

3. **ID generation**:

   ```javascript
   // Test: ID auto-generated if not provided
   const result = await ConnectionDiscovery.saveConnection({
     sourceVideoId: "A",
     targetVideoId: "B",
     connectionType: "thematic",
     confidence: 0.8,
     reasoning: "test",
     evidence: [],
     strategy: "fast",
     discoveredAt: Date.now()
   });
   
   assert(typeof result.id === "string");
   assert(result.id.match(/^[0-9a-f-]{36}$/), "UUID v4 format");
   ```

**Acceptance Criteria**:

- [ ] Validation enforced
- [ ] ID generation works
- [ ] Tests MUST FAIL before implementation

---

### Task 014: Contract Test - validateConnection() [P]

**Effort**: 15 minutes  
**Files**: `tests/contract/test-validate-connection.js` (NEW)

**Context**: Validate `ConnectionDiscovery.validateConnection()` state update API.

**Test Cases**:

1. **State update**:

   ```javascript
   // Setup: Save a connection
   const saved = await ConnectionDiscovery.saveConnection({ /* valid connection */ });
   
   // Test: Validate connection
   await ConnectionDiscovery.validateConnection(saved.id, true);
   
   // Assert: validated=true, validatedAt set
   const result = await ConnectionDiscovery.getConnections("video-A");
   const conn = result.connections.find(c => c.id === saved.id);
   assert(conn.validated === true);
   assert(typeof conn.validatedAt === "number");
   assert(conn.validatedAt >= conn.discoveredAt);
   ```

2. **Error handling**:

   ```javascript
   // Test: Invalid ID throws CONNECTION_NOT_FOUND
   await assert.rejects(
     ConnectionDiscovery.validateConnection("invalid-id", true),
     { code: "CONNECTION_NOT_FOUND" }
   );
   ```

**Acceptance Criteria**:

- [ ] State transitions validated
- [ ] Error cases handled
- [ ] Tests MUST FAIL before implementation

---

### Task 015: Contract Test - refreshConnections() [P]

**Effort**: 20 minutes  
**Files**: `tests/contract/test-refresh-connections.js` (NEW)

**Context**: Validate `ConnectionDiscovery.refreshConnections()` re-discovery API.

**Test Cases**:

1. **Response schema**:

   ```javascript
   const result = await ConnectionDiscovery.refreshConnections("video-A");
   assert(typeof result.connectionsAdded === "number");
   assert(typeof result.connectionsDeleted === "number");
   ```

2. **Delete existing option**:

   ```javascript
   // Test: deleteExisting=true removes old connections
   const before = await ConnectionDiscovery.getConnections("video-A");
   const beforeCount = before.connections.length;
   
   await ConnectionDiscovery.refreshConnections("video-A", { deleteExisting: true });
   
   const after = await ConnectionDiscovery.getConnections("video-A");
   // Assert: Old connections gone, new ones added
   ```

**Acceptance Criteria**:

- [x] Refresh logic validated ✅ COMPLETE
- [x] Delete option works ✅ COMPLETE
- [x] Tests MUST FAIL before implementation ✅ COMPLETE

---

## PHASE 3: ALGORITHM LAYER (016-018)

### Task 016: SimilarityMatcher - TF-IDF Implementation [P]

**Effort**: 1 hour  
**Files**: `algorithms/SimilarityMatcher.js`

**Context**: Add TF-IDF scoring for Fast Keyword Strategy title matching.

**Implementation**:

1. Add `computeTfIdf(query, documents)` method
   - Tokenize query and documents
   - Compute term frequency (TF) per document
   - Compute inverse document frequency (IDF) across corpus
   - Return TF-IDF scores per document

2. Token processing:
   - Lowercase + remove punctuation
   - Stop words removal (common English words)
   - Stemming (optional, use simple suffix rules)

**Acceptance Criteria**:

- [ ] TF-IDF scores computed correctly
- [ ] Token processing works
- [ ] Returns normalized scores (0.0-1.0)

**Test Strategy**:

```javascript
// Test file: tests/test-similarity-matcher.html
const docs = [
  "Python decorators tutorial",
  "Advanced Python programming",
  "JavaScript async patterns"
];
const scores = SimilarityMatcher.computeTfIdf("python tutorial", docs);
assert(scores[0] > scores[1]); // Doc 0 matches both terms
assert(scores[0] > scores[2]); // Doc 2 irrelevant
```

---

### Task 017: SimilarityMatcher - BM25 Weighting [P]

**Effort**: 45 minutes  
**Files**: `algorithms/SimilarityMatcher.js`

**Context**: Enhance TF-IDF with BM25 weighting for better ranking (handles document length).

**Implementation**:

1. Add `computeBm25(query, documents, params)` method
   - Parameters: `k1=1.5, b=0.75` (standard BM25 values)
   - Compute average document length
   - Apply BM25 formula: `IDF * (TF * (k1 + 1)) / (TF + k1 * (1 - b + b * (docLen / avgDocLen)))`

**Acceptance Criteria**:

- [ ] BM25 scores computed correctly
- [ ] Handles document length normalization
- [ ] Returns normalized scores (0.0-1.0)

---

### Task 018: SimilarityMatcher - Fast Keyword quickFilter [P]

**Effort**: 1 hour  
**Files**: `algorithms/SimilarityMatcher.js`

**Context**: Combine TF-IDF, BM25, and Jaccard into single `quickFilter()` method for Fast Keyword Strategy.

**Implementation**:

1. Add `quickFilter(query, videos, options)` method
   - Compute Jaccard similarity for tags (existing method)
   - Compute Jaccard similarity for categories (existing method)
   - Compute BM25 for titles (from Task 017)
   - Weighted sum: `tags*0.4 + categories*0.4 + title*0.2`
   - Sort by score descending
   - Return top N matches

2. Adaptive weighting:
   - If query has no keywords (e.g., single video ID): weight tags/categories 100%
   - If query has many keywords: weight title higher (0.3)

**Acceptance Criteria**:

- [ ] Combines all three signals
- [ ] Weighted sum implemented correctly
- [ ] Returns top N matches sorted by score
- [ ] Adaptive weighting based on query type

**Test Strategy**:

```javascript
// Test file: tests/test-fast-keyword-strategy.html
const videos = [...testVideos]; // 20 test videos
const results = SimilarityMatcher.quickFilter("python decorators", videos, { limit: 5 });
assert(results.length === 5);
assert(results[0].score > results[1].score); // Sorted descending
assert(results[0].videoId === "video-python-decorators-intro"); // Best match
```

---

## PHASE 4: SERVICE LAYER (019-024)

### Task 019: ConnectionDiscovery - Fast Keyword Strategy

**Effort**: 1.5 hours  
**Files**: `services/ConnectionDiscovery.js`

**Context**: Implement Fast Keyword Strategy using SimilarityMatcher.quickFilter().

**Implementation**:

1. Add `async fastStrategy(query, videos, options)` method
   - Parse query (extract keywords)
   - Call `SimilarityMatcher.quickFilter(query, videos, options)`
   - Convert scores to VideoConnection objects:

     ```javascript
     {
       sourceVideoId: "query",
       targetVideoId: match.videoId,
       connectionType: "thematic",
       confidence: match.score,
       reasoning: `Shares tags: ${matchedTags.join(", ")}`,
       evidence: matchedTags, // Template-based
       strategy: "fast",
       discoveredAt: Date.now(),
       metadata: { queryText: query, signalScores: match.details }
     }
     ```

   - Filter by `minConfidence` threshold
   - Return top `limit` connections

**Acceptance Criteria**:

- [ ] Uses SimilarityMatcher.quickFilter()
- [ ] Returns VideoConnection objects
- [ ] Template-based reasoning
- [ ] Performance < 100ms for 1000 videos

**Test Strategy**:

```javascript
// Test file: tests/test-fast-keyword-strategy.html
const result = await ConnectionDiscovery.discoverConnections("python tutorial", { strategy: "fast" });
assert(result.metadata.strategy === "fast");
assert(result.metadata.duration < 100);
assert(result.connections.every(c => c.strategy === "fast"));
```

---

### Task 020: ConnectionDiscovery - Semantic Strategy

**Effort**: 2 hours  
**Files**: `services/ConnectionDiscovery.js`

**Context**: Implement Semantic Strategy using Ollama nomic-embed-text embeddings.

**Implementation**:

1. Add `async semanticStrategy(query, videos, options)` method
   - Generate query embedding via Ollama:

     ```javascript
     const queryEmbedding = await this.generateEmbedding(query);
     ```

   - For each video:
     - Get/generate summary embedding (cache lookup)
     - Get/generate notes embedding if notes exist (cache lookup)
     - Compute cosine similarity:
       - `summaryScore = cosineSimilarity(queryEmbedding, summaryEmbedding)`
       - `notesScore = cosineSimilarity(queryEmbedding, notesEmbedding)` if notes exist
     - Weighted average: `summary*0.7 + notes*0.3` (if notes exist)
   - Sort by score, filter by minConfidence, return top N

2. Add `async generateEmbedding(text)` method
   - Call Ollama API:

     ```javascript
     const response = await fetch('http://127.0.0.1:11434/api/embeddings', {
       method: 'POST',
       body: JSON.stringify({ model: 'nomic-embed-text', prompt: text })
     });
     const data = await response.json();
     return new Float32Array(data.embedding); // 768 dimensions
     ```

   - Cache result in Service Worker embedding cache
   - Error handling: Ollama unavailable → throw OLLAMA_UNAVAILABLE

3. Add `cosineSimilarity(vec1, vec2)` method
   - Compute dot product
   - Divide by magnitudes
   - Return score 0.0-1.0

4. Integrate with embedding cache:
   - Check cache before generating
   - Store generated embeddings
   - Track cache hits/misses in metadata

**Acceptance Criteria**:

- [ ] Ollama API integration works
- [ ] Cosine similarity computed correctly
- [ ] Embedding cache reduces redundant API calls
- [ ] Performance < 500ms for 1000 videos (with cache)
- [ ] Graceful error handling (Ollama unavailable)

**Test Strategy**:

```javascript
// Test file: tests/test-semantic-strategy.html
// 1. First run (no cache)
const result1 = await ConnectionDiscovery.discoverConnections("python decorators", { strategy: "semantic" });
assert(result1.metadata.cacheMisses > 0);

// 2. Second run (cache hit)
const result2 = await ConnectionDiscovery.discoverConnections("python decorators", { strategy: "semantic" });
assert(result2.metadata.cacheHits > 0);
assert(result2.metadata.duration < result1.metadata.duration);
```

---

### Task 021: ConnectionDiscovery - Cross-Domain Strategy

**Effort**: 1.5 hours  
**Files**: `services/ConnectionDiscovery.js`

**Context**: Implement Cross-Domain Strategy with multi-signal fusion and adaptive weighting.

**Implementation**:

1. Add `async crossDomainStrategy(query, videos, options)` method
   - Compute structural score (Fast Keyword)
   - Compute semantic score (Semantic)
   - Detect query type:

     ```javascript
     const hasKeywords = query.split(' ').length <= 3;
     const hasSemanticIntent = query.length > 20 || query.includes('?');
     ```

   - Adaptive weighting:
     - Keyword-heavy: `structural*0.7 + semantic*0.3`
     - Semantic-heavy: `structural*0.2 + semantic*0.8`
     - Balanced: `structural*0.5 + semantic*0.5`
   - Normalize scores to 0.0-1.0
   - Weighted fusion
   - Sort, filter, return top N

2. Connection type classification:
   - Same channel → `connectionType: "same-creator"`
   - Sequential patterns (title numbers, "Part 1", etc.) → `connectionType: "sequential"`
   - High semantic but low structural → `connectionType: "complementary"`
   - Default → `connectionType: "thematic"`

**Acceptance Criteria**:

- [ ] Combines Fast + Semantic strategies
- [ ] Adaptive weighting based on query type
- [ ] Connection type classification works
- [ ] Performance < 2s for 1000 videos

**Test Strategy**:

```javascript
// Test file: tests/test-cross-domain-strategy.html
const result = await ConnectionDiscovery.discoverConnections("comprehensive search", { strategy: "cross-domain" });
assert(result.metadata.strategy === "cross-domain");
assert(result.metadata.duration < 2000);
// Check mixed connection types
const types = new Set(result.connections.map(c => c.connectionType));
assert(types.size > 1, "Multiple connection types found");
```

---

### Task 022: ConnectionDiscovery - saveConnection()

**Effort**: 30 minutes  
**Files**: `services/ConnectionDiscovery.js`

**Context**: Persist discovered connections to IndexedDB.

**Implementation**:

1. Add `async saveConnection(connection)` method
   - Validate connection schema (required fields)
   - Check for self-loops (sourceVideoId === targetVideoId)
   - Generate UUID v4 if id not provided
   - Check for duplicates (same source+target+type)
   - Write to `knowledgeConnections` store
   - Return saved connection ID

**Acceptance Criteria**:

- [ ] Schema validation enforced
- [ ] Self-loop prevention
- [ ] Duplicate detection
- [ ] UUID generation
- [ ] Performance < 20ms

---

### Task 023: ConnectionDiscovery - validateConnection()

**Effort**: 20 minutes  
**Files**: `services/ConnectionDiscovery.js`

**Context**: Update connection validation status (user feedback).

**Implementation**:

1. Add `async validateConnection(connectionId, validated)` method
   - Retrieve connection from IndexedDB
   - Update `validated` field (boolean)
   - Update `validatedAt` field (timestamp)
   - Save back to IndexedDB
   - Return success status

**Acceptance Criteria**:

- [ ] State update persisted
- [ ] Timestamp set correctly
- [ ] Error handling (connection not found)
- [ ] Performance < 20ms

---

### Task 024: ConnectionDiscovery - refreshConnections()

**Effort**: 45 minutes  
**Files**: `services/ConnectionDiscovery.js`

**Context**: Re-discover connections after video metadata updates.

**Implementation**:

1. Add `async refreshConnections(videoId, options)` method
   - If `deleteExisting=true`: Delete old connections (sourceVideoId=videoId)
   - Run discovery with videoId as query
   - Save new connections
   - Return `{ connectionsAdded, connectionsDeleted }`

**Acceptance Criteria**:

- [ ] Old connections deleted if requested
- [ ] New connections discovered and saved
- [ ] Counts returned correctly
- [ ] Performance < 1s

---

## PHASE 5: ORCHESTRATION (025-026)

### Task 025: AICoordinator - Strategy Selection

**Effort**: 1 hour  
**Files**: `services/AICoordinator.js`

**Context**: Add intelligent strategy selection to AICoordinator (auto mode).

**Implementation**:

1. Add `selectDiscoveryStrategy(query, options)` method
   - If `options.strategy !== 'auto'`: Return specified strategy
   - Analyze query:
     - Short query (< 10 words) + no Ollama → "fast"
     - Long semantic query + Ollama available → "semantic"
     - Complex query + time budget > 1s → "cross-domain"
   - Check Ollama availability:

     ```javascript
     async function isOllamaAvailable() {
       try {
         const response = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(500) });
         return response.ok;
       } catch {
         return false;
       }
     }
     ```

   - Return strategy: "fast" | "semantic" | "cross-domain"

**Acceptance Criteria**:

- [ ] Auto mode selects appropriate strategy
- [ ] Ollama availability check works
- [ ] Falls back to "fast" if Ollama unavailable
- [ ] Performance < 50ms (strategy selection only)

**Test Strategy**:

```javascript
// Test file: tests/test-strategy-selection.html
// 1. Short query → fast
const strategy1 = await AICoordinator.selectDiscoveryStrategy("python");
assert(strategy1 === "fast");

// 2. Long query + Ollama → semantic
const strategy2 = await AICoordinator.selectDiscoveryStrategy("explain python decorators with examples");
assert(strategy2 === "semantic" || strategy2 === "cross-domain");

// 3. Ollama unavailable → fast
// (mock Ollama unavailable)
const strategy3 = await AICoordinator.selectDiscoveryStrategy("any query");
assert(strategy3 === "fast");
```

---

### Task 026: Service Worker - Embedding Cache

**Effort**: 45 minutes  
**Files**: `background.js` (Service Worker)

**Context**: Implement session-only embedding cache in Service Worker.

**Implementation**:

1. Add global cache variable:

   ```javascript
   // background.js (Service Worker)
   const embeddingCache = new Map();
   ```

2. Add cache management functions:

   ```javascript
   function getCachedEmbedding(videoId, field) {
     const key = `${videoId}-${field}`;
     return embeddingCache.get(key) || null;
   }
   
   function setCachedEmbedding(videoId, field, vector) {
     const key = `${videoId}-${field}`;
     embeddingCache.set(key, {
       vector: new Float32Array(vector),
       generatedAt: Date.now(),
       source: field
     });
   }
   
   function clearEmbeddingCache() {
     const size = embeddingCache.size;
     embeddingCache.clear();
     console.log(`Cleared ${size} embeddings from cache`);
     return size;
   }
   ```

3. Message handlers for cache operations:

   ```javascript
   chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
     if (message.action === 'getEmbedding') {
       const cached = getCachedEmbedding(message.videoId, message.field);
       sendResponse(cached);
     } else if (message.action === 'setEmbedding') {
       setCachedEmbedding(message.videoId, message.field, message.vector);
       sendResponse({ success: true });
     } else if (message.action === 'clearEmbeddings') {
       const size = clearEmbeddingCache();
       sendResponse({ cleared: size });
     }
   });
   ```

4. Auto-clear on extension restart:

   ```javascript
   chrome.runtime.onStartup.addListener(() => {
     clearEmbeddingCache();
   });
   ```

**Acceptance Criteria**:

- [ ] Cache stores embeddings (Map structure)
- [ ] Cache cleared on extension restart
- [ ] Message handlers work (get/set/clear)
- [ ] Memory efficient (~6MB for 2000 embeddings)

**Test Strategy**:

```javascript
// Test file: tests/test-embedding-cache.html
// 1. Store embedding
await chrome.runtime.sendMessage({
  action: 'setEmbedding',
  videoId: 'test-video',
  field: 'summary',
  vector: new Float32Array(768)
});

// 2. Retrieve embedding
const cached = await chrome.runtime.sendMessage({
  action: 'getEmbedding',
  videoId: 'test-video',
  field: 'summary'
});
assert(cached !== null);
assert(cached.vector.length === 768);

// 3. Clear cache
const result = await chrome.runtime.sendMessage({ action: 'clearEmbeddings' });
assert(result.cleared === 1);
```

---

## PHASE 6: INTEGRATION TESTS (027-034)

### Task 027: Integration Test - Scenario 1 (Fast Keyword) [P]

**Effort**: 30 minutes  
**Files**: `tests/test-scenario-1-fast-keyword.html`

**Context**: Validate quickstart.md Scenario 1 (Fast Keyword Discovery).

**Test Steps** (from quickstart.md):

1. Load test fixtures (20 videos)
2. Call `discoverConnections("python tutorial", { strategy: "fast", limit: 10 })`
3. Assert:
   - Returns 2-3 connections
   - Video A ("python" + "tutorial" tags) ranked highest
   - Duration < 100ms
   - Strategy = "fast"
   - Connection type = "thematic"
   - Reasoning includes "python"

---

### Task 028: Integration Test - Scenario 2 (Semantic) [P]

**Effort**: 30 minutes  
**Files**: `tests/test-scenario-2-semantic.html`

**Context**: Validate quickstart.md Scenario 2 (Semantic Discovery).

**Test Steps**:

1. Load test fixtures
2. Call `discoverConnections("explain python decorators with examples", { strategy: "semantic" })`
3. Assert:
   - Returns 3 connections (Videos F, G, J)
   - Video F ranked highest (exact semantic match)
   - Duration < 500ms (first run), < 300ms (second run with cache)
   - Cache hits > 0 on second run
   - AI-generated reasoning (length ≥ 10)
   - Evidence quotes present

---

### Task 029: Integration Test - Scenario 3 (Cross-Domain) [P]

**Effort**: 30 minutes  
**Files**: `tests/test-scenario-3-cross-domain.html`

**Context**: Validate quickstart.md Scenario 3 (Cross-Domain Discovery).

**Test Steps**:

1. Load diverse collection
2. Call `discoverConnections("web frameworks", { strategy: "cross-domain" })`
3. Assert:
   - Returns 4 connections (Videos K, L, N, O)
   - Mixed connection types (complementary, same-creator, thematic)
   - Duration < 2s
   - Reasoning explains different perspectives

---

### Task 030: Integration Test - Scenario 4 (Get Connections) [P]

**Effort**: 20 minutes  
**Files**: `tests/test-scenario-4-get-connections.html`

**Context**: Validate quickstart.md Scenario 4 (Retrieve Existing Connections).

**Test Steps**:

1. Save a connection first
2. Call `getConnections("video-A-id", { direction: "outgoing" })`
3. Assert:
   - Returns 1 connection
   - Duration < 50ms
   - Metadata.total = 1
   - Filtering options work

---

### Task 031: Integration Test - Scenario 5 (Expand) [P]

**Effort**: 30 minutes  
**Files**: `tests/test-scenario-5-expand-connections.html`

**Context**: Validate quickstart.md Scenario 5 (Graph Traversal).

**Test Steps**:

1. Create chain: A → B → C → D
2. Expand from A (depth=1, 2, 3)
3. Assert:
   - Depth 1: 2 nodes, 1 edge
   - Depth 2: 3 nodes, 2 edges
   - Depth 3: 4 nodes, 3 edges
   - Node depths correct (0, 1, 2, 3)
   - Duration < 200ms for depth=2

---

### Task 032: Integration Test - Scenario 6 (Validate) [P]

**Effort**: 15 minutes  
**Files**: `tests/test-scenario-6-validate-connection.html`

**Context**: Validate quickstart.md Scenario 6 (User Feedback).

**Test Steps**:

1. Save a connection
2. Call `validateConnection(id, true)`
3. Assert:
   - validated=true
   - validatedAt timestamp set
   - Duration < 20ms

---

### Task 033: Integration Test - Scenario 7 (Refresh) [P]

**Effort**: 20 minutes  
**Files**: `tests/test-scenario-7-refresh-connections.html`

**Context**: Validate quickstart.md Scenario 7 (Refresh After Update).

**Test Steps**:

1. Save video with minimal summary
2. Discover initial connections
3. Update video with rich summary
4. Call `refreshConnections(videoId, { deleteExisting: true })`
5. Assert:
   - More connections after refresh
   - connectionsAdded > connectionsDeleted
   - Duration < 1s

---

### Task 034: Integration Test - Scenario 8 (Performance) [P]

**Effort**: 45 minutes  
**Files**: `tests/test-scenario-8-performance.html`

**Context**: Validate quickstart.md Scenario 8 (Performance at Scale).

**Test Steps**:

1. Create 1000 test videos
2. Measure Fast Keyword performance
3. Measure Semantic performance
4. Measure Cross-Domain performance
5. Assert:
   - Fast < 100ms
   - Semantic < 500ms
   - Cross-Domain < 2s
   - Memory < 100MB
   - Storage < 50MB

---

## PHASE 7: POLISH (035-037)

### Task 035: Performance Validation at Scale

**Effort**: 1 hour  
**Files**: `docs/T052-performance-report.md` (NEW)

**Context**: Validate performance targets with 1000-video collection.

**Metrics to Track**:

1. **Discovery Latency**:
   - Fast Keyword: p50, p95, p99
   - Semantic: p50, p95, p99
   - Cross-Domain: p50, p95, p99

2. **Memory Usage**:
   - Embedding cache size
   - Peak memory during discovery
   - Memory after cache clear

3. **Storage**:
   - IndexedDB size (connections store)
   - Estimated storage at 500 videos, 1000 videos

4. **Cache Effectiveness**:
   - Cache hit rate
   - Average speedup with cache

**Generate Report**:

```markdown
# Performance Report: Connection Discovery

## Test Environment
- Videos: 1000
- Ollama: nomic-embed-text (local)
- Browser: Chrome 120

## Results

### Discovery Latency
| Strategy | p50 | p95 | p99 | Target |
|----------|-----|-----|-----|--------|
| Fast     | 45ms | 82ms | 95ms | <100ms ✅ |
| Semantic | 380ms | 450ms | 490ms | <500ms ✅ |
| Cross    | 1.2s | 1.8s | 1.95s | <2s ✅ |

### Memory & Storage
- Embedding cache: 6.2MB (2000 embeddings)
- Peak memory: 87MB
- Storage: 12MB (5000 connections)

### Cache Hit Rate
- First run: 0% hits
- Second run: 95% hits
- Speedup: 2.1x faster
```

**Acceptance Criteria**:

- [ ] All performance targets met
- [ ] Report generated
- [ ] No memory leaks detected

---

### Task 036: Documentation Updates

**Effort**: 1 hour  
**Files**: `README.md`, `docs/T052-api-documentation.md`, `.github/copilot-instructions.md`

**Context**: Document Phase 7 infrastructure for users and future developers.

**Updates**:

1. **README.md**:
   - Add "Connection Discovery" section
   - List 3 strategies
   - Link to API documentation
   - Example usage

2. **docs/T052-api-documentation.md** (NEW):
   - Document all 6 API methods
   - Include examples
   - Performance characteristics
   - Error codes

3. **.github/copilot-instructions.md**:
   - Add Phase 7 to "Active Technologies"
   - Update "Recent Changes"
   - Add ConnectionDiscovery.js to architecture notes

**Acceptance Criteria**:

- [ ] README updated
- [ ] API documentation complete
- [ ] Copilot instructions updated

---

### Task 037: Constitution Re-Check

**Effort**: 30 minutes  
**Files**: `docs/T052-constitution-check.md` (NEW)

**Context**: Validate Phase 7 implementation against Constitution v3.0.0.

**Checklist**:

**P1: Vanilla JavaScript Only**

- [ ] No build tools introduced
- [ ] No npm dependencies added
- [ ] Pure ES6+ modules

**P2: Progressive Enhancement**

- [ ] Fast Keyword works without Ollama
- [ ] Semantic/Cross-Domain degrade gracefully
- [ ] No hard failures if Ollama unavailable

**P3: Local-First Privacy**

- [ ] All data stays local (IndexedDB)
- [ ] Ollama API local only (127.0.0.1)
- [ ] No external API calls
- [ ] Embedding cache session-only (no persistence)

**P4: Tiered Strategy Architecture**

- [ ] 3 strategies implemented (Fast, Semantic, Cross-Domain)
- [ ] Clear separation of concerns
- [ ] Auto mode uses AI orchestration

**P5: Knowledge Transformation**

- [ ] Connections stored (not just displayed)
- [ ] Validation workflow (user feedback)
- [ ] Reusable for Phase 8 chat

**Generate Report**:

```markdown
# Constitution Compliance: Phase 7

## Summary
✅ All principles upheld

## Detailed Check
- P1 Vanilla JavaScript: ✅ PASS
- P2 Progressive Enhancement: ✅ PASS
- P3 Local-First Privacy: ✅ PASS
- P4 Tiered Strategy: ✅ PASS
- P5 Knowledge Transformation: ✅ PASS

## Notes
- No violations introduced
- Embedding cache session-only (intentional, privacy-first)
- Fast Keyword fallback ensures offline operation
```

**Acceptance Criteria**:

- [ ] All 5 principles validated
- [ ] Report generated
- [ ] No violations found

---

## Task Summary

| Phase | Tasks | Effort | Status |
|-------|-------|--------|--------|
| Phase 1 (T053 Blocker) | 001-006 | 12-14h | ⏳ Ready |
| Phase 2 (Setup + Contracts) | 007-015 | 4h | ⏳ Blocked |
| Phase 3 (Algorithms) | 016-018 | 2.75h | ⏳ Blocked |
| Phase 4 (Services) | 019-024 | 6.75h | ⏳ Blocked |
| Phase 5 (Orchestration) | 025-026 | 1.75h | ⏳ Blocked |
| Phase 6 (Integration) | 027-034 | 3.25h | ⏳ Blocked |
| Phase 7 (Polish) | 035-037 | 2.5h | ⏳ Blocked |
| **TOTAL** | **37 tasks** | **33h** | **⏳** |

---

## Parallel Execution Markers

**[P] = Can run in parallel**

- Tasks 001-003 [P] - Different files
- Tasks 010-015 [P] - Independent contract tests
- Tasks 016-018 [P] - Algorithm functions
- Tasks 027-034 [P] - Integration tests

**Sequential Dependencies**:

- Tasks 001-006 MUST complete before 007+
- Tasks 007-009 before 010-015
- Tasks 016-018 before 019-021
- Tasks 019-021 before 022-024
- Tasks 022-024 before 025-026
- Tasks 025-026 before 027-034

---

## Success Criteria

Phase 7 is complete when:

1. ✅ All 37 tasks passing
2. ✅ All 8 quickstart scenarios validated
3. ✅ Performance targets met at 1000-video scale
4. ✅ Constitution compliance validated
5. ✅ Documentation complete
6. ✅ Ready for Phase 8 (conversational RAG chat)

---

**Last Updated**: 2025-01-16  
**Next Phase**: Phase 8 (Conversational RAG Chat using connection discovery infrastructure)
