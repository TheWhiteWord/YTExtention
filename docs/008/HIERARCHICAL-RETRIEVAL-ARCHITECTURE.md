# Hierarchical Retrieval Architecture for Agentic Knowledge Synthesis

**Date**: October 29, 2025  
**Status**: Architectural Specification  
**Context**: Phase 008 - Improving study synthesis quality through better data retrieval

---

## Executive Summary

Current implementation retrieves only **~3% of available video content** for synthesis, resulting in shallow, generic studies. This document specifies a hierarchical retrieval architecture that leverages the full power of our multi-level embedding system (summaries → sections → chunks) to deliver rich, contextually-grounded analysis.

---

## Problem Statement

### Current System Behavior

**Query**: "Compare power dynamics across videos and create a study"

**Execution Flow**:
```
1. semantic_search(query: "power dynamics", level: "section")
   → Returns 4 sections with summaries
   
2. compare_perspectives(videoIds: [4 videos])
   → ❌ DISCARDS section summaries
   → Calls get_detailed_chunks(topK: 3)
   → Retrieves 3 random chunks per video = 12 chunks total
   
3. create_study(content: generated from 12 chunks)
   → Shallow synthesis from minimal context
```

**Data Coverage**:
- Available: 4 videos × ~60 chunks/video = **240 chunks** (4 hours of content)
- Retrieved: 4 videos × 3 chunks = **12 chunks** (6-12 minutes)
- **Coverage: ~3%** 📉

**Study Quality Issues**:
- Generic statements lacking depth
- Missing cross-video connections
- No acknowledgment of video-specific terminology
- Summaries unused despite being semantically matched
- Context fragmentation (isolated 30-second snippets)

---

## Core Architectural Insights

### 1. **Information Hierarchy is Critical**

Our embedding system has three levels, each serving a distinct purpose:

| Level | Granularity | Purpose | Current Usage |
|-------|-------------|---------|---------------|
| **Video Summary** | Entire video (1hr) | Broad discovery, attribution | ✅ Discovery only |
| **Section Summary** | 10-20 min segment | Thematic structure, context | ❌ Retrieved but discarded |
| **Transcript Chunk** | 30-60 seconds | Specific evidence, quotes | ✅ Random sampling |

**Problem**: We skip the middle layer (sections), jumping from discovery to evidence without thematic context.

### 2. **Sections Are the Atomic Unit of Analysis**

**Current thinking**: "4 videos to compare"  
**Correct thinking**: "8-10 sections across videos to synthesize"

**Example**:
```
Video: "Secret History #3: Death by Gerontocracy"
  ├─ Section 1: Introduction (0:00-5:00)
  ├─ Section 2: Economic Inequality (5:00-25:00)  ← Relevant to query
  ├─ Section 3: Historical Context (25:00-35:00)
  ├─ Section 4: Pension Systems (35:00-45:00)     ← Relevant to query
  └─ Section 5: Conclusion (45:00-60:00)
```

**Implication**: A single video may contribute **multiple perspectives** on the same topic through different sections.

### 3. **Query Refinement Must Cascade**

**Current approach**: Same query at all levels
```
Query: "power dynamics"
  → Summary search: "power dynamics"
  → Section search: "power dynamics"  
  → Chunk search: "power dynamics"
```

**Problem**: Generic query yields generic chunks unrelated to section-specific context.

**Proposed approach**: Query evolves with understanding
```
Query: "power dynamics"
  ↓
Section found: "Economic Inequality via Pension Systems"
  Summary: "elderly elites control pension funds..."
  ↓
Refined query: "elderly pension control wealth inequality gerontocracy"
  ↓
Chunk search: Targets pension mechanism specifics, not generic power mentions
```

**Result**: Chunks are contextually aligned with the section's actual discussion.

### 4. **Chunks Need Contextual Windows**

**Linguistic reality**: Ideas span multiple chunks

```
Timeline:
[Chunk 46]: "...discussing economic theory..."
[Chunk 47]: "...which brings us to the core issue..."
[Chunk 48]: "Old rich people are the problem because..." ← TARGET (0.92 match)
[Chunk 49]: "...they want their pensions and there's..."
[Chunk 50]: "...no money in the pension fund for you..."
[Chunk 51]: "...this creates intergenerational conflict..."
```

**Current retrieval**: Chunk 48 only → Incomplete thought  
**Proposed retrieval**: Chunks 46-51 → Complete argument with setup, evidence, and conclusion

**Context window strategy**: For each target chunk, retrieve ±2 surrounding chunks

---

## Proposed Architecture

### High-Level Flow

```
┌─────────────────────────────────────────────────────────────┐
│ PHASE 1: DISCOVERY (Video + Section Level)                  │
├─────────────────────────────────────────────────────────────┤
│ Input:  User query ("power dynamics")                       │
│ Action: semantic_search(level: 'section', topK: 10)        │
│ Output: 8-10 sections across 3-4 videos with summaries     │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ PHASE 2: CONTEXTUALIZATION (Section-Guided Retrieval)      │
├─────────────────────────────────────────────────────────────┤
│ For each section:                                           │
│   1. Extract key terms from section summary                 │
│   2. Build contextual query: base query + section terms    │
│   3. Prepare for targeted chunk retrieval                   │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ PHASE 3: EVIDENCE GATHERING (Contextual Chunk Retrieval)   │
├─────────────────────────────────────────────────────────────┤
│ For each section:                                           │
│   1. Search chunks within section using contextual query    │
│   2. Identify top 5 target chunks (highest relevance)       │
│   3. Expand each target with ±2 context window             │
│   4. Aggregate: 5 targets × 5 chunks = 25 chunks/section   │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ PHASE 4: SYNTHESIS (Multi-Level Context)                   │
├─────────────────────────────────────────────────────────────┤
│ AI receives hierarchical data:                              │
│   • Video metadata (attribution, sources)                   │
│   • Section summaries (thematic structure)                  │
│   • Chunk chains (detailed evidence with context)           │
│                                                             │
│ AI generates:                                               │
│   • Cross-section theme analysis                            │
│   • Evidence-grounded comparisons                           │
│   • Video-specific terminology and concepts                 │
│   • Rich, contextualized study                              │
└─────────────────────────────────────────────────────────────┘
```

---

## Data Structure Specification

### Phase 1 Output: Section Discovery

```javascript
{
  "sections": [
    {
      // VIDEO LEVEL (Attribution)
      "youtubeId": "0g3yo1DjiLM",
      "videoTitle": "Secret History #3: Death by Gerontocracy",
      "channelTitle": "Predictive History",
      
      // SECTION LEVEL (Thematic Context)
      "sectionNumber": 2,
      "sectionTitle": "Economic Inequality",
      "sectionSummary": "This section explores how elderly elites accumulate resources through pension system control, creating intergenerational wealth disparity...",
      "timeRange": "5:00-25:00",
      
      // METADATA
      "relevanceScore": 0.89,
      "embedding": Float32Array[768]  // For semantic chunk search
    },
    {
      "youtubeId": "0g3yo1DjiLM",  // SAME VIDEO
      "videoTitle": "Secret History #3: Death by Gerontocracy",
      "sectionNumber": 4,
      "sectionTitle": "Pension System Mechanics",  // DIFFERENT THEME
      "sectionSummary": "Details the structural mechanisms by which pension funds are manipulated...",
      "timeRange": "35:00-45:00",
      "relevanceScore": 0.82
    },
    // ... more sections from other videos
  ]
}
```

### Phase 2 Output: Contextual Queries

```javascript
{
  "contextualQueries": [
    {
      "sectionId": "0g3yo1DjiLM-section-2",
      "originalQuery": "power dynamics",
      "sectionTerms": ["elderly elites", "pension control", "intergenerational", "wealth disparity"],
      "expandedQuery": "power dynamics elderly pension control wealth inequality intergenerational",
      "searchStrategy": "semantic_similarity_to_section"
    }
  ]
}
```

### Phase 3 Output: Evidence Chains

```javascript
{
  "evidenceChains": [
    {
      "targetChunk": {
        "chunkNumber": 48,
        "text": "Old rich people are the problem because they want their pensions and there's no money in the pension fund for you",
        "timestamp": 2142,  // 35:42
        "formattedTime": "35:42",
        "relevanceScore": 0.92
      },
      "contextBefore": [
        {
          "chunkNumber": 46,
          "text": "When we examine the economic structure, we see clear patterns emerging...",
          "timestamp": 2082
        },
        {
          "chunkNumber": 47,
          "text": "This brings us to the core issue of resource allocation across generations...",
          "timestamp": 2112
        }
      ],
      "contextAfter": [
        {
          "chunkNumber": 49,
          "text": "This demographic imbalance creates a crisis where current workers cannot sustain the system...",
          "timestamp": 2172
        },
        {
          "chunkNumber": 50,
          "text": "The result is a structural inequality that perpetuates elite power...",
          "timestamp": 2202
        }
      ],
      "contextSpan": "2082-2232",  // 2.5 minutes of continuous context
      "parentSection": 2
    }
  ]
}
```

### Phase 4 Input: Complete Hierarchical Context

```javascript
{
  "topic": "power dynamics",
  "perspectives": [
    {
      // VIDEO LEVEL
      "videoId": "0g3yo1DjiLM",
      "videoTitle": "Secret History #3: Death by Gerontocracy",
      "channelTitle": "Predictive History",
      "videoUrl": "https://youtube.com/watch?v=0g3yo1DjiLM",
      
      // SECTION LEVEL
      "sectionTheme": "Economic Inequality",
      "sectionNumber": 2,
      "sectionTimeRange": "5:00-25:00",
      "sectionSummary": "This section explores how elderly elites...",
      
      // CHUNK LEVEL
      "evidenceChains": [
        {
          "targetChunk": {...},
          "contextBefore": [...],
          "contextAfter": [...],
          "contextSpan": "35:42-37:12"
        },
        // ... 4 more evidence chains from this section
      ],
      
      // METRICS
      "chunksAnalyzed": 25,  // 5 targets × 5 chunks per target
      "coverageMinutes": 12.5  // 25 chunks × 30 seconds
    },
    {
      "videoId": "0g3yo1DjiLM",  // SAME VIDEO
      "sectionTheme": "Pension System Mechanics",  // DIFFERENT SECTION
      "evidenceChains": [...]
    },
    // ... more perspectives from other videos/sections
  ],
  
  // AGGREGATE METRICS
  "videosAnalyzed": 3,
  "sectionsAnalyzed": 8,
  "totalChunksRetrieved": 200,  // 8 sections × 25 chunks
  "totalCoverageMinutes": 100,  // ~1.5 hours from 4 hours available
  "coveragePercentage": 42  // 42% vs current 3%
}
```

---

## Implementation Strategy

### Phase 1: Core Refactor (Immediate)

**Goal**: Make sections the atomic unit of analysis

**Changes**:
1. Modify `compare_perspectives` to preserve section results from `semantic_search`
2. Iterate over sections (not videos) for chunk retrieval
3. Pass section summaries through to synthesis

**Files**:
- `services/ToolCallingAgent.js` - `_toolComparePerspectives()`

**Impact**: 
- Sections now visible to AI
- Multiple perspectives per video enabled
- Study structure aligns with video content organization

### Phase 2: Query Refinement (Enhancement)

**Goal**: Context-aware chunk retrieval

**Changes**:
1. Extract key terms from section summaries
2. Expand base query with section-specific terminology
3. Search chunks using contextual query

**Methods to implement**:
```javascript
_extractKeyTermsFromSummary(summaryText)  // NLP-based term extraction
_buildContextualQuery(baseQuery, sectionTerms)  // Query expansion
_searchChunksInSection(videoId, sectionNumber, query, topK)  // Scoped search
```

**Impact**:
- Chunks align with section's actual content
- Video-specific terminology captured
- Higher relevance scores for retrieved chunks

### Phase 3: Context Windows (Quality)

**Goal**: Complete thoughts, not fragments

**Changes**:
1. For each target chunk, retrieve ±2 surrounding chunks
2. Present chunks as continuous context chains
3. Maintain timestamp ranges for complete thoughts

**Methods to implement**:
```javascript
_expandChunkWithContext(chunkId, contextWindow)  // Get surrounding chunks
_buildEvidenceChain(targetChunk, beforeChunks, afterChunks)  // Structure context
```

**Impact**:
- AI reads complete arguments
- Setup → Evidence → Conclusion flow preserved
- Reduces hallucination (more context = better grounding)

### Phase 4: Synthesis Optimization (Future)

**Goal**: Guide AI toward deeper analysis

**Changes**:
1. Update system prompt with hierarchical data explanation
2. Add synthesis templates (cross-section comparison patterns)
3. Implement multi-pass synthesis (themes → connections → implications)

**Impact**:
- Studies have clear analytical structure
- Cross-video connections explicitly identified
- Contradictions and complementary ideas highlighted

---

## Expected Improvements

### Quantitative

| Metric | Current | Proposed | Improvement |
|--------|---------|----------|-------------|
| Data coverage | 3% | 40-50% | **15× increase** |
| Chunks per query | 12 | 150-200 | **15× increase** |
| Sections analyzed | 0 (discarded) | 8-10 | **∞ increase** |
| Context per chunk | 1 chunk | 5 chunks | **5× increase** |
| Study length | ~500 tokens | ~2000+ tokens | **4× increase** |

### Qualitative

**Current studies**:
- Generic statements
- Shallow comparisons
- Missing video-specific details
- No thematic progression
- Isolated quotes

**Expected studies**:
- Video-specific terminology used
- Section-based thematic structure
- Cross-section pattern analysis
- Complete arguments with context
- Evidence chains supporting claims
- Contradictions identified
- Complementary ideas synthesized

---

## Technical Considerations

### Cognitive Load Distribution

**Principle**: Reserve AI compute for understanding, not housekeeping

The AI model should focus its inference capacity on content analysis and synthesis, not on:
- Data transformations (YouTube ID ↔ Internal UUID conversion)
- Validation logic (checking required fields, data types)
- Structural operations (sorting, filtering, grouping)
- Formatting tasks (timestamp conversion, URL construction)

**Implementation Strategy**:
1. **Programmatic preprocessing**: Handle all ID conversions, data normalization, and structural transformations in code before sending to AI
2. **Simplified prompts**: Avoid multi-step procedural instructions; provide clean, ready-to-analyze data structures
3. **Offload mechanical tasks**: When complexity can be handled programmatically, do it in code rather than prompting the AI
4. **AI focus areas**: Reserve model capacity for tasks requiring semantic understanding:
   - Cross-section theme synthesis
   - Perspective comparison and contradiction analysis
   - Evidence-grounded reasoning
   - Study narrative generation

**Example - ID Conversion**:
```javascript
// ❌ BAD: Burdening AI with transformation logic
"Given these video IDs, convert them to internal UUIDs using the mapping..."

// ✅ GOOD: Transparent conversion in code
const internalIds = await this._convertYouTubeIdsToUUIDs(youtubeIds);
// AI receives clean data with both IDs already resolved
```

**Benefits**:
- Faster inference (AI not wasting tokens on procedural logic)
- Better results (AI focuses on semantic understanding)
- Easier debugging (transformation logic in code, not prompt)
- Simpler prompts (clear data structures instead of multi-step instructions)

**Note**: For subtasks requiring semantic understanding (like query refinement from section summaries), consider whether the complexity justifies using a secondary model or if programmatic approaches (keyword extraction, TF-IDF, etc.) suffice. Balance sophistication with simplicity.

### Context Window Management

**14B Model Limits**:
- ~8K token context window
- Need to fit: system prompt + section summaries + chunk chains + AI response
- Strategy: Prioritize high-relevance chunks, summarize low-relevance context

**Token Budget** (estimated):
```
System prompt:          500 tokens (simplified, procedural logic removed)
Section summaries:      2000 tokens (8 sections × 250 tokens)
Evidence chains:        4000 tokens (8 sections × 500 tokens)
AI response space:      1500 tokens
Total:                  8000 tokens ✅
```

### Performance Implications

**Retrieval time**:
- Current: 12 chunks → ~300ms
- Proposed: 200 chunks → ~2-3 seconds
- Acceptable tradeoff for 15× more data

**LLM inference time**:
- Context size increase: 2× (more data)
- Generation time increase: ~20-30%
- Total query time: 60s → 75s (still acceptable)

### Backward Compatibility

**Non-breaking changes**:
- Existing tools continue to work
- New parameters are optional
- Gradual rollout possible

**Migration path**:
1. Deploy Phase 1 (sections preserved)
2. Test study quality improvements
3. Deploy Phase 2 (query refinement)
4. Deploy Phase 3 (context windows)
5. Monitor and optimize

---

## Success Criteria

### Must Have (Phase 1)
- ✅ Section summaries appear in AI context
- ✅ Multiple sections from same video can be analyzed
- ✅ Studies reference section-specific themes

### Should Have (Phase 2)
- ✅ Chunks retrieved use contextual queries
- ✅ Video-specific terminology appears in studies
- ✅ Higher relevance scores for retrieved chunks

### Nice to Have (Phase 3)
- ✅ Evidence chains show complete thoughts
- ✅ Studies include setup → evidence → conclusion flows
- ✅ Timestamp ranges cover continuous context

### Quality Benchmarks
- Study length: > 1500 tokens (current: ~500)
- Cross-references: ≥ 3 per section (current: 0-1)
- Specific quotes: ≥ 2 per section with context (current: 1 isolated)
- Thematic structure: Clear section-based organization (current: flat list)

---

## Next Steps

1. **Review & Approve**: Validate architectural decisions
2. **Implement Phase 1**: Core refactor (sections as atomic units)
3. **Test Study Quality**: Generate studies, compare before/after
4. **Iterate**: Refine based on actual performance
5. **Deploy Phase 2**: Query refinement cascade
6. **Deploy Phase 3**: Context window expansion

---

## Appendix: Code Skeleton

### Proposed `_toolComparePerspectives` Signature

```javascript
/**
 * Compare perspectives across videos using hierarchical retrieval
 * 
 * Architecture:
 * 1. Discover relevant sections (not just videos)
 * 2. For each section, refine query based on section content
 * 3. Retrieve contextual chunks (target + surrounding context)
 * 4. Build perspectives with video → section → evidence hierarchy
 * 
 * @param {Object} params
 * @param {string} params.topic - Topic to compare
 * @param {Array<string>} params.videoIds - Optional video IDs to constrain search
 * @returns {Promise<Object>} Hierarchical perspectives with complete context
 */
async _toolComparePerspectives(params) {
  const { topic, videoIds } = params;
  
  // Phase 1: Discovery (section-level search)
  const sectionResults = await this._discoverRelevantSections(topic, videoIds);
  
  // Phase 2: Contextualization (query refinement per section)
  const contextualQueries = this._buildContextualQueries(topic, sectionResults);
  
  // Phase 3: Evidence gathering (chunks with context windows)
  const perspectives = [];
  for (let i = 0; i < sectionResults.length; i++) {
    const section = sectionResults[i];
    const query = contextualQueries[i];
    
    const evidenceChains = await this._retrieveEvidenceChains(
      section,
      query,
      topK: 5,
      contextWindow: 2
    );
    
    perspectives.push({
      // Video level
      videoId: section.youtubeId,
      videoTitle: section.videoTitle,
      channelTitle: section.channelTitle,
      
      // Section level
      sectionTheme: section.sectionTitle,
      sectionSummary: section.text,
      sectionTimeRange: section.timeRange,
      
      // Chunk level
      evidenceChains: evidenceChains
    });
  }
  
  return {
    topic,
    videosAnalyzed: new Set(perspectives.map(p => p.videoId)).size,
    sectionsAnalyzed: perspectives.length,
    perspectives
  };
}
```

---

**Document Status**: Specification Complete  
**Next Action**: Implementation Planning & Approval
