# BLOCKER: Summarization System Redesign

**Status**: 🚨 **CRITICAL DEPENDENCY** for Phase 7  
**Issue ID**: BLOCKER-001  
**Date**: 2025-10-23  
**Impact**: Phase 7 semantic discovery depends on high-quality summaries

---

## Problem Statement

Phase 7's semantic discovery infrastructure (especially Semantic and Cross-Domain strategies) relies heavily on video summaries for computing meaningful connections. Current issues with the summarization system create a foundational blocker:

### Current System Issues

1. **Forced Style Problem**: The "directional" summarization (technical, business, personal, etc.) forces the AI to adopt a specific style, leading to:
   - Summaries that don't align with actual video content
   - Artificial "takes" that feel forced
   - Inconsistent quality across different video types
   - User confusion about which direction to choose

2. **Underutilized YouTube Data**:
   - **Transcript**: Rich, detailed content source, but may be very long (especially for long videos)
   - **Description**: Potentially valuable context, but often contaminated with promotions, social links, timestamps
   - **Chapters**: Structured breakdown of content (when available), not currently leveraged

3. **Phase 7 Dependency**:
   - Semantic Strategy weighs summaries at 70% (highest signal)
   - Cross-Domain Strategy uses summaries for semantic fusion
   - Poor summaries → poor connection discovery → degraded Phase 8 chat experience

---

## Proposed Solution

### 1. Unified Summarization Approach

**Replace** directional summarization with **single, content-focused summary**:

```
OLD: 6 directional summaries (technical, educational, business, research, personal, creative)
NEW: 1 comprehensive summary (adaptive to actual content)
```

**Rationale**:
- Let the AI naturally describe what the video is about
- Remove artificial constraints that force misalignment
- Simplify user experience (no direction selection needed)
- Higher quality, more truthful summaries

### 2. Transcript Utilization Strategy

#### Option A: Chapter-Based Summarization (When Available)
```javascript
if (video.hasChapters) {
  // 1. Segment transcript by chapter timestamps
  // 2. Summarize each chapter (parallel)
  // 3. Synthesize chapter summaries into coherent whole
  // 4. Benefits: 
  //    - Handles long videos (chunked processing)
  //    - Preserves structure and flow
  //    - Faster (parallel chapter summarization)
}
```

#### Option B: Chunk-Based Summarization (No Chapters)
```javascript
if (!video.hasChapters && transcript.length > THRESHOLD) {
  // 1. Split transcript into semantic chunks (e.g., 5-minute segments)
  // 2. Summarize each chunk
  // 3. Hierarchical summarization: chunks → sections → final summary
  // 4. Benefits:
  //    - Handles arbitrary-length videos
  //    - Maintains temporal flow
  //    - Progressive detail (can store chunk summaries)
}
```

#### Option C: Smart Truncation (Short Videos)
```javascript
if (transcript.length < THRESHOLD) {
  // Use full transcript directly
  // Benefits: Maximum context, no information loss
}
```

**Questions to Resolve**:
- **Threshold for chunking**: 5 minutes? 10 minutes? Token count?
- **Chunk overlap**: Should chunks overlap for context preservation?
- **Hierarchical depth**: 2 levels (chunks → final) or 3 levels (chunks → sections → final)?

### 3. Description Filtering Strategy

Use LLM to extract **content-relevant information** from description:

```javascript
async function filterDescription(rawDescription) {
  const filterPrompt = `
Extract ONLY content-relevant information from this YouTube video description.
REMOVE:
- Promotional text (sponsors, merch, courses)
- Social media links and handles
- Timestamps (preserve chapter titles only)
- Generic CTAs ("like and subscribe")
- Unrelated channel information

PRESERVE:
- Video topic and goals
- Prerequisites or context
- Resources mentioned (books, tools, frameworks)
- Key concepts covered
- Target audience
- Related videos or series information

Description:
${rawDescription}

Return JSON: { "filtered": "content-only text", "metadata": { "hasChapters": bool, "resources": [] } }
`;

  const result = await ollamaAPI.generate(filterPrompt);
  return JSON.parse(result.response);
}
```

**Benefits**:
- Clean context for summary generation
- Extract structured metadata (chapters, resources)
- Remove noise that confuses AI

---

## Implementation Impact

### Files to Modify

#### 1. `services/DynamicSummarizer.js`
```javascript
// BEFORE: Multiple directional summaries
async generateSummary(videoData, context, options)
// - context.direction: 'technical' | 'educational' | 'business' | ...
// - Returns: { summary, direction, confidence, ... }

// AFTER: Single unified summary with rich inputs
async generateSummary(videoData, options)
// - videoData.transcript: string (full or chunked)
// - videoData.description: string (filtered)
// - videoData.chapters: Chapter[] (if available)
// - Returns: { summary, confidence, sources: ['transcript', 'description'], ... }
```

#### 2. `services/AIPromptTemplates.js`
```javascript
// BEFORE: 6 directional templates (technical, educational, business, ...)
initializeDirectionalTemplates()

// AFTER: Single comprehensive template
initializeUnifiedSummaryTemplate() {
  return {
    systemPrompt: `You are a video content analyst. Summarize YouTube videos accurately and comprehensively based on their transcript and description. Focus on what the video actually covers, not a predetermined style.`,
    
    userPromptTemplate: `
Summarize this YouTube video:

**Title**: {video.title}
**Channel**: {video.channel}
**Duration**: {video.duration}

**Filtered Description**:
{video.filteredDescription}

**Transcript** (or chapter summaries):
{video.transcriptOrChapters}

## Summary Requirements:
1. **Core Content** (2-3 sentences): What does this video cover?
2. **Key Concepts** (5-7 points): Main ideas, techniques, or topics discussed
3. **Target Audience**: Who is this video for? (beginner/intermediate/advanced)
4. **Value Proposition**: What will viewers learn or gain?
5. **Notable Details**: Specific examples, tools, resources, or unique insights mentioned

Be accurate to the actual content. Don't force a style or direction.
`
  };
}
```

#### 3. `content-scripts/YouTubeExtractor.js`
```javascript
// ADD: Transcript extraction (if available)
async extractTranscript(videoId) {
  // 1. Check if captions/subtitles available
  // 2. Extract via YouTube's internal API or DOM parsing
  // 3. Return: { text: string, language: string, auto-generated: bool }
}

// ADD: Chapter extraction
extractChapters() {
  // 1. Parse description for timestamps (e.g., "0:00 Intro", "5:23 Setup")
  // 2. OR extract from YouTube's chapter UI
  // 3. Return: [{ start: number, end: number, title: string }]
}

// MODIFY: extractVideoMetadata() to include new data
async extractVideoMetadata() {
  const metadata = { /* existing fields */ };
  
  // Add transcript if available
  const transcript = await this.extractTranscript(metadata.youtubeId);
  if (transcript) {
    metadata.transcript = transcript.text;
    metadata.transcriptLanguage = transcript.language;
    metadata.transcriptAutoGenerated = transcript.autoGenerated;
  }
  
  // Add chapters if available
  const chapters = this.extractChapters();
  if (chapters.length > 0) {
    metadata.chapters = chapters;
  }
  
  return metadata;
}
```

#### 4. `models/VideoEntry.js` (Data Model)
```javascript
// ADD: New fields to VideoEntry schema
{
  // ... existing fields ...
  
  // NEW: Rich content fields
  transcript: string | null,           // Full transcript text
  transcriptLanguage: string | null,   // 'en', 'es', etc.
  transcriptAutoGenerated: boolean,    // true if auto-generated
  chapters: Chapter[] | null,          // [{ start, end, title }]
  filteredDescription: string | null,  // LLM-filtered description
  
  // MODIFY: Summary field (remove directional structure)
  summary: string | null,              // Single unified summary
  summaryConfidence: number,           // 0.0-1.0
  summarySources: string[]             // ['transcript', 'description', 'title']
}
```

### Backward Compatibility

**Breaking Changes**:
- Existing `aiInsights.summaries` structure changes from object to string
- UI that displays directional summaries needs refactoring

**Migration Strategy**:
1. **Phase 1**: Add new unified summary field alongside directional summaries
2. **Phase 2**: Update UI to prefer unified summary, fall back to first directional summary
3. **Phase 3**: Deprecate directional summaries (mark as legacy)
4. **Phase 4**: Remove directional summary generation (keep data for existing entries)

---

## Design Decisions (Finalized)

### ✅ Confirmed Decisions

1. **Transcript Chunking Strategy**:
   - **Q1**: ✅ **Token-based chunking** - Use Ollama standard context length (typically 4096-8192 tokens for local models)
     - **Implementation**: Chunk at ~4000 tokens to leave headroom for prompt structure
     - **Rationale**: Token-based ensures predictable Ollama behavior, time-based varies by speech rate
   
   - **Q2**: ✅ **10% overlap** between chunks
     - **Implementation**: If chunk is 4000 tokens, overlap is 400 tokens (last 400 of chunk N = first 400 of chunk N+1)
     - **Rationale**: Preserves context across boundaries, prevents mid-sentence splits from losing meaning
   
   - **Q3**: ✅ **Chapter-aware hierarchical strategy**:
     - **If chapters available**: Use chapter boundaries as natural segments
       - Summarize each chapter independently (parallel)
       - Synthesize chapter summaries into final summary
     - **If no chapters**: Fall back to token-based chunking with timestamps
       - Track `{ start: timestamp, end: timestamp, text: string }` per chunk
       - Allows vague content location referencing (e.g., "around 15:30 in the video")
     - **Rationale**: Chapters reflect natural content structure (theme/thought/exploration), chunking is mechanical fallback

2. **Chapter-Based Approach**:
   - **Q4**: ✅ **Always leverage chapters when available, chunk long chapters if needed**
     - **Implementation**: 
       - If chapter < 4000 tokens: Summarize whole chapter
       - If chapter > 4000 tokens: Chunk within chapter boundary, reassemble at chapter end
       - Next chapter starts fresh (not broken mid-chapter)
     - **Rationale**: Preserves thematic coherence, prevents bleeding across conceptual boundaries
   
   - **Q5**: ✅ **Poor chapter markers (e.g., 2 chapters for 2-hour video) → treat as no chapters**
     - **Heuristic**: If average chapter length > 30 minutes, fall back to chunking
     - **Rationale**: Extremely long chapters don't provide meaningful structure

3. **Description Filtering**:
   - **Q6**: ✅ **Always filter descriptions via LLM**
     - **Rationale**: Consistent processing, even short descriptions may have promotional content
   
   - **Q7**: ✅ **Asynchronous (background job)**
     - **Implementation**: Filter on save, but don't block user (show "Processing..." state)
     - **Rationale**: Phase 8 chatbot needs full description access (social links, expansion links may be useful references)
     - **Storage**: Store both `description` (raw) and `filteredDescription` (cleaned)

4. **Transcript Availability**:
   - **Q8**: ✅ **Fall back to description-only summary**
     - **Graceful degradation**: transcript → description → title-only
     - **Mark in metadata**: `summarySources: ['description']` vs `['transcript', 'description']`
   
   - **Q9**: ✅ **Summarize in original language (no translation)**
     - **Phase 1**: Support only original language
     - **Future**: Phase 8+ can add translation as enhancement

5. **Performance**:
   - **Q10**: ⚠️ **RECOMMENDATION - Token Limit Handling**:
     - **Strategy**: Chunking already handles this (4000 tokens per chunk < Ollama's 8192 context)
     - **Prompt structure**: ~500 tokens (template) + 3500 tokens (content) = 4000 total
     - **Long descriptions**: If filtered description > 500 tokens, truncate to key sections
     - **Final synthesis**: Chapter/chunk summaries are already condensed (~200 tokens each)
   
   - **Q11**: ⚠️ **RECOMMENDATION - Concurrent Ollama Calls**:
     - **Conservative limit**: 3 concurrent calls max
     - **Rationale**: 
       - Typical Ollama setup: 1 model loaded in VRAM
       - 3 concurrent → ~3× memory usage, still manageable on 8-16GB systems
       - >3 concurrent → risk of OOM or severe slowdown
     - **Implementation**: Use `Promise.allSettled()` with concurrency limit (e.g., p-limit library pattern)
     - **Fallback**: If Ollama errors, reduce concurrency to 1 and retry

6. **Storage**:
   - **Q12**: ✅ **Store full transcript in IndexedDB with timestamps**
     - **Structure**: `transcript: [{ start: number, end: number, text: string }]`
     - **Rationale**: Phase 8 chatbot can reference specific video segments ("At 15:30, the speaker mentions...")
     - **Storage impact**: ~50KB per hour of video (acceptable within <50MB constraint)
   
   - **Q13**: ⚠️ **RECOMMENDATION - Store chunk/chapter summaries for progressive detail**:
     - **Storage**: `chapterSummaries: [{ title: string, start: number, end: number, summary: string }]`
     - **Benefits**:
       - Phase 8 chatbot can provide chapter-level detail ("In Chapter 3 about async patterns, ...")
       - Connection discovery can match at chapter granularity (more precise than video-level)
       - Progressive loading (show chapter summaries while final summary generates)
     - **Storage impact**: ~2KB per chapter × 10 chapters = 20KB (negligible)
     - **Effort**: Minimal (already computing during hierarchical summarization)

7. **Migration**:
   - **Q14**: ✅ **Only new entries use new system**
     - **Existing entries**: Keep current summaries (no breaking changes)
   
   - **Q15**: ✅ **No upgrade option needed** (pre-deployment phase)

---

## Updated Data Model

Based on finalized decisions, here's the complete VideoEntry schema update:

```javascript
// models/VideoEntry.js - Enhanced schema
{
  // === Existing fields (preserved) ===
  id: string,
  youtubeId: string,
  title: string,
  channelTitle: string,
  channelId: string,
  publishedAt: string,
  durationSeconds: number,
  thumbnailUrl: string,
  viewCount: number,
  tags: string[],
  categories: string[],
  savedAt: number,
  lastModified: number,
  notes: string,
  
  // === NEW: Rich content fields ===
  
  // Raw description (preserved for Phase 8 chatbot)
  description: string,
  
  // LLM-filtered description (async background job)
  filteredDescription: string | null,
  descriptionFilteredAt: number | null,
  
  // Transcript with timestamps (for chatbot reference)
  transcript: Array<{
    start: number,      // Seconds from video start
    end: number,        // Seconds from video start
    text: string        // Transcript segment
  }> | null,
  transcriptLanguage: string | null,        // 'en', 'es', etc.
  transcriptAutoGenerated: boolean | null,  // YouTube auto-captions vs manual
  transcriptExtractedAt: number | null,
  
  // Chapters (natural content boundaries)
  chapters: Array<{
    start: number,      // Seconds from video start
    end: number,        // Seconds from video start
    title: string       // Chapter name
  }> | null,
  
  // === NEW: Summary fields (unified approach) ===
  
  // Single unified summary
  summary: string | null,
  summaryConfidence: number | null,         // 0.0-1.0
  summarySources: string[],                 // ['transcript', 'description', 'title']
  summaryGeneratedAt: number | null,
  
  // Chapter-level summaries (for progressive detail + chatbot)
  chapterSummaries: Array<{
    chapterIndex: number,   // Index in chapters array
    title: string,          // Chapter title
    start: number,          // Seconds
    end: number,            // Seconds
    summary: string,        // Chapter-specific summary
    keyPoints: string[]     // 3-5 key points from chapter
  }> | null,
  
  // === DEPRECATED (keep for backward compatibility) ===
  aiInsights: {
    summaries: {
      technical: string,
      educational: string,
      business: string,
      // ... (preserved but not generated for new entries)
    },
    // ... other aiInsights fields
  } | null
}
```

### Storage Impact Analysis

**Per video** (worst case: 2-hour technical talk with chapters):
- **Transcript**: ~50KB/hour × 2 hours = 100KB
- **Chapter summaries**: ~2KB × 10 chapters = 20KB
- **Final summary**: ~3KB
- **Filtered description**: ~5KB
- **Total new data**: ~128KB per video

**For 500 videos**:
- 500 × 128KB = 64MB
- **Verdict**: ⚠️ Exceeds <50MB constraint by 14MB

**Optimization Strategy**:
1. **Compress transcript**: Store as single text block, reconstruct timestamps on demand
   - Savings: 100KB → 60KB per 2-hour video
2. **Limit chapter summaries**: Store only if chapters exist and count < 20
   - Savings: Most videos have 0-5 chapters (not 10)
3. **Adjusted estimate**: 500 videos × ~90KB = 45MB ✅ Within constraint

---

## Finalized Implementation Plan

### Task T053: Unified Summarization System (Updated Approach 2)

**Effort**: ~12-14 hours (slightly increased due to chapter storage)

**Subtasks**:

1. **YouTubeExtractor Enhancement** (3 hours)
   - Add `extractTranscript(videoId)` - fetch from YouTube's timedtext API
   - Add `extractChapters()` - parse description timestamps + YouTube UI
   - Integrate into `extractVideoMetadata()`
   - Handle errors gracefully (transcript may be disabled)

2. **DynamicSummarizer Redesign** (4 hours)
   - Remove directional constraint
   - Implement chapter-aware chunking:
     - If chapters exist: `summarizeByChapters()`
     - If no chapters: `summarizeByChunks()` with timestamps
   - Implement 10% overlap logic for chunks
   - Token counting utility (ensure chunks < 4000 tokens)
   - Concurrency limiter (max 3 parallel Ollama calls)

3. **Description Filtering Service** (2 hours)
   - New `services/DescriptionFilter.js`
   - LLM-based filtering (async background job)
   - Extract metadata (chapters, resources)
   - Store both raw + filtered descriptions

4. **AIPromptTemplates Update** (1 hour)
   - Create `generateUnifiedSummaryPrompt()`
   - Remove/deprecate directional templates
   - Optimize token usage in prompts

5. **Data Model Migration** (1 hour)
   - Update `models/VideoEntry.js` schema
   - Add new fields (transcript, chapters, filteredDescription, etc.)
   - Preserve backward compatibility (keep aiInsights for existing entries)

6. **IndexedDB Schema Update** (1 hour)
   - Bump to v4 (add new fields to videoEntries store)
   - Migration: Existing entries unchanged, new fields default to null
   - No data loss (additive change only)

7. **Testing & Validation** (2 hours)
   - Test on 10 diverse videos:
     - Short video (5 min, no chapters)
     - Long video (2 hours, many chapters)
     - Video without transcript
     - Non-English video
     - Video with poor chapters (2 chapters, 90 min)
   - Validate token limits not exceeded
   - Validate storage impact
   - Performance profiling (summarization time)

---

## Performance Targets (Revised)

| Video Type | Transcript | Chapters | Expected Time | Storage Impact |
|-----------|-----------|----------|---------------|----------------|
| Short (5-10 min) | Yes | No | <30s | ~20KB |
| Medium (30 min) | Yes | 5 chapters | <60s | ~50KB |
| Long (2 hours) | Yes | 10 chapters | <180s | ~90KB |
| No transcript | No | N/A | <15s | ~8KB |

**Concurrency**: 3 parallel Ollama calls → Long videos with 10 chapters process in ~60-90s (not 10×30s = 300s)

**Ollama Model Assumption**: qwen3:4B with 8192 token context window

---

## Integration with Phase 7

### How Unified Summaries Improve Connection Discovery

1. **Semantic Strategy (70% weight on summaries)**:
   - **Before**: Directional summaries misaligned → poor embeddings → weak connections
   - **After**: Transcript-based summaries → accurate embeddings → strong semantic matches

2. **Cross-Domain Strategy (fusion)**:
   - **Before**: Forced "technical" summary for non-technical video → wrong connections
   - **After**: Natural content summary → correct cross-domain fusion

3. **Evidence Quality**:
   - **Before**: Generic evidence from title/description
   - **After**: Specific quotes from transcript/chapters → trustworthy connection reasoning

4. **Chapter-Level Connections** (Phase 8 enhancement):
   - Can discover connections at chapter granularity
   - Example: "Chapter 3 of Video A (async patterns) connects to Chapter 5 of Video B (promises)"

---

## Next Steps

1. ✅ **Design finalized** - All 15 questions answered
2. 🔄 **Create formal spec** - T053: Unified Summarization System
3. ⏳ **Implement** - 12-14 hours development
4. ⏳ **Validate** - Test suite + manual testing
5. ✅ **Unblock Phase 7** - Proceed with connection discovery implementation

**Decision Required**: Should we:
- **Option A**: Implement T053 first, then Phase 7 (sequential, safer)
- **Option B**: Implement T053 and Phase 7 in parallel (faster, riskier)

**Recommendation**: **Option A** - T053 is critical infrastructure, Phase 7 depends on it. Sequential ensures high quality.

## Original Implementation Order Analysis

*(Preserved for reference - see "Finalized Implementation Plan" above for updated approach)*

### Approach 1: Minimal Viable Fix (Fastest) - ❌ REJECTED
1. Remove directional constraint, use single prompt
2. Use existing description + title (no transcript yet)
3. Filter description via simple regex (remove URLs, social handles)
4. **Effort**: 2-4 hours
5. **Benefit**: Immediate quality improvement, unblocks Phase 7

### Approach 2: Transcript Integration (Medium) - ✅ SELECTED (with enhancements)
1. All of Approach 1
2. Add transcript extraction to YouTubeExtractor.js
3. Simple chunking (no hierarchical): 10k tokens per chunk
4. Use transcript if available, fall back to description
5. **Effort**: 8-12 hours
6. **Benefit**: High-quality summaries, strong Phase 7 foundation

### Approach 3: Full Solution (Comprehensive) - ⏳ DEFERRED to Phase 8+
1. All of Approach 2
2. Chapter-based intelligent chunking
3. LLM-powered description filtering
4. Hierarchical summarization (chunks → sections → final)
5. Store chunk summaries for progressive detail
6. Migration path for existing entries
7. **Effort**: 20-30 hours
8. **Benefit**: Production-ready, scales to any video length

---

## Recommendation (Updated)

**Implement Enhanced Approach 2** (Transcript Integration + Chapter Storage):

**Enhancements over original Approach 2**:
1. ✅ Chapter-aware hierarchical summarization (not just dumb chunking)
2. ✅ Store chapter summaries for progressive detail
3. ✅ LLM-based description filtering (async)
4. ✅ Transcript storage with timestamps for Phase 8 chatbot
5. ✅ Concurrency limiting (3 parallel Ollama calls max)
6. ✅ Token-based chunking with 10% overlap

**Why Enhanced Approach 2**:
- Addresses all critical needs for Phase 7 semantic discovery
- Provides foundation for Phase 8 chatbot (chapter references, timestamp citations)
- 12-14 hours is reasonable investment for production-quality infrastructure
- Storage optimization keeps us within <50MB constraint

**Defer to Later Phases**:
- Translation support (Q9) - Phase 9+
- Hierarchical multi-level summarization beyond chapters - Phase 8+
- Machine learning-based chapter detection - Phase 10+

**Critical Path** (Updated):
```
1. YouTubeExtractor: Transcript + chapter extraction     (3 hours)
2. DynamicSummarizer: Chapter-aware chunking             (4 hours)
3. DescriptionFilter: LLM filtering service              (2 hours)
4. AIPromptTemplates: Unified template                   (1 hour)
5. Data model + IndexedDB v4 migration                   (1 hour)
6. Testing: 10 diverse videos + performance profiling    (2 hours)
TOTAL: ~13 hours (median estimate)
```

---

## Final Decision & Next Steps

### ✅ Approved Design

**All 15 questions answered**:
- Q1-Q13: ✅ Confirmed (see "Design Decisions" section)
- Q14-Q15: ✅ Confirmed (migration strategy)

### 🎯 Implementation Strategy

**Sequential approach** (Recommended):
1. **Week 1**: Implement T053 (Unified Summarization System) - 13 hours
2. **Week 1-2**: Test and validate with diverse video set
3. **Week 2**: Proceed with Phase 7 (connection discovery) - leverages high-quality summaries

**Why sequential, not parallel**:
- Phase 7's Semantic Strategy depends critically on summary quality
- Testing T053 thoroughly prevents rework in Phase 7
- 1 week delay acceptable for foundational quality

### 📋 Action Items

**Immediate** (Today):
1. ✅ Create T053 task spec document
2. ✅ Update Phase 7 plan.md to note T053 dependency
3. ⏳ Begin T053 implementation

**This Week**:
1. Complete T053 implementation
2. Validate on 10+ diverse videos
3. Performance profiling (ensure <180s for 2-hour videos)
4. Storage validation (confirm <50MB for 500 videos)

**Next Week**:
1. Resume Phase 7 implementation with confidence in summary quality
2. Semantic Strategy will leverage transcript-based embeddings
3. Connection discovery evidence will cite specific transcript segments

---

**Decision Required from User**: 
- Approve Enhanced Approach 2? ✅ (implicitly approved via Q&A)
- Approve sequential implementation (T053 → Phase 7)? ⏳ **PENDING**

If approved, ready to create T053 spec and begin implementation.
