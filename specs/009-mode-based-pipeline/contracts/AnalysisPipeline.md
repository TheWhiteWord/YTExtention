# Analysis Pipeline Contract

**Service**: AnalysisPipeline  
**Location**: `/services/pipelines/AnalysisPipeline.js`  
**Purpose**: Execute /analyze, /compare, and /gaps commands with depth variants

---

## Class Interface

```javascript
class AnalysisPipeline {
  constructor(dependencies) {
    // dependencies: { 
    //   embeddingStore, 
    //   embeddingService,
    //   videoEntryRepo, 
    //   transcriptChunkRepo,
    //   ollamaClient 
    // }
  }

  /**
   * Execute analysis pipeline
   * @param {string} mode - "analyze" | "compare" | "gaps"
   * @param {object} params - Mode-specific parameters
   * @param {Function} onProgress - Progress callback
   * @returns {Promise<AnalysisResult>}
   */
  async execute(mode, params, onProgress)
}
```

---

## Mode: "analyze"

### Input Parameters

```javascript
{
  mode: "analyze",
  topic: string,              // Required if videoIds not provided
  videoIds: [string] | null,  // Optional explicit video list
  depth: "quick" | "standard" | "deep",  // Default: "standard"
}
```

### Execution Stages

**Quick Depth** (2 LLM calls, ~5 seconds):
1. Broad Retrieval (summary-level)
2. Synthesis (direct)

**Standard Depth** (7 LLM calls, ~10 seconds):
1. Broad Retrieval (summary-level)
2. LLM Filtering
3. Focused Retrieval (section-level with query refinement)
4. Synthesis (single-pass)

**Deep Depth** (30 LLM calls, ~20 seconds):
1. Broad Retrieval (summary-level)
2. LLM Filtering
3. Focused Retrieval (section-level with query refinement)
4. Deep Retrieval (chunk-level with validation)
5. Theme Organization
6. Theme Analysis (parallel)
7. Final Synthesis

### Output Contract

```javascript
{
  type: "analysis",
  status: "completed" | "failed",
  result: {
    title: string,        // Generated from topic
    content: string,      // Markdown with citations
    sources: [videoId],   // Videos analyzed
    metadata: {
      pipelineType: "analysis",
      depth: string,
      executionTime: number,
      parameters: { topic, videoIds },
      chunkCount: number,
      themes: [string] | null,  // Only for deep depth
      llmCalls: number
    }
  },
  stages: [
    { 
      name: "Broad Retrieval", 
      status: "completed", 
      details: "Found 10 videos (0.76 avg relevance)",
      duration: 1200 
    },
    // ... more stages
  ]
}
```

---

## Mode: "compare"

### Input Parameters

```javascript
{
  mode: "compare",
  videoIds: [string],  // Required, 2+ videos
  topic: string,       // Required focus topic
  depth: "quick" | "standard" | "deep",  // Default: "standard"
}
```

### Execution Stages

**Quick Depth** (1 LLM call, ~3 seconds):
1. Extract (summary-only)
2. Direct Comparison

**Standard Depth** (N+2 LLM calls, ~10 seconds, N=video count):
1. Extract (sections)
2. Individual Analysis (parallel, one per video)
3. Comparative Synthesis

**Deep Depth** (2N+6 LLM calls, ~20 seconds):
1. Extract (sections + chunks)
2. Individual Deep Analysis (parallel, 2 calls per video)
3. Cross-Video Analysis (4 dimensional comparisons)
4. Synthesis (deep integration)

### Output Contract

```javascript
{
  type: "comparison",
  status: "completed" | "failed",
  result: {
    title: string,  // "Comparison: {topic}"
    content: string,  // Markdown with sections:
                     // - Overview
                     // - Per-video summaries
                     // - Similarities
                     // - Differences
                     // - Synthesis (deep only: dimensions)
    sources: [videoId],
    metadata: {
      pipelineType: "comparison",
      depth: string,
      executionTime: number,
      parameters: { videoIds, topic },
      comparisonDimensions: [string] | null,  // Deep only
      llmCalls: number
    }
  }
}
```

---

## Mode: "gaps"

### Input Parameters

```javascript
{
  mode: "gaps",
  domain: string,  // Required (e.g., "web development")
  depth: "quick" | "standard" | "deep",  // Default: "standard"
}
```

### Execution Stages

**Standard Depth** (N+1 LLM calls, ~10-15 seconds):
1. Find Domain Videos (embedding search)
2. Extract Concepts (parallel, one per video)
3. Analyze Coverage

**Deep Depth** (adds concept clustering):
1. Find Domain Videos
2. Extract Concepts
3. Cluster Concepts (group related concepts)
4. Analyze Coverage (per cluster)
5. Generate Recommendations

### Output Contract

```javascript
{
  type: "gaps",
  status: "completed" | "failed",
  result: {
    title: string,  // "Knowledge Gap Analysis: {domain}"
    content: string,  // Markdown with sections:
                     // - Well Covered (%)
                     // - Partially Covered (%)
                     // - Missing Topics (%)
                     // - Recommendations
    sources: [videoId],
    metadata: {
      pipelineType: "gaps",
      depth: string,
      executionTime: number,
      parameters: { domain },
      coverage: {
        wellCovered: { concepts: [string], percentage: number },
        partiallyCovered: { concepts: [{name, suggestion}], percentage: number },
        missing: { concepts: [{name, priority}], percentage: number }
      },
      llmCalls: number
    }
  }
}
```

---

## Progress Callback Contract

Called after each stage completion:

```javascript
onProgress({
  pipelineId: string,
  mode: "analyze" | "compare" | "gaps",
  depth: string,
  currentStage: {
    id: string,
    name: string,
    status: "in-progress" | "completed" | "failed",
    progress: number,  // 0-100
    details: string    // Human-readable status
  },
  allStages: [Stage],
  elapsedTime: number
})
```

---

## Error Handling

| Error Code | Trigger | Recovery |
|------------|---------|----------|
| `NO_VIDEOS_FOUND` | Retrieval finds 0 videos | Suggest broader topic |
| `INSUFFICIENT_VIDEOS_FOR_COMPARISON` | <2 videos provided | Request more videos |
| `LLM_UNAVAILABLE` | Ollama not responding | Retry or queue for later |
| `STAGE_TIMEOUT` | Stage exceeds limit | Cancel, partial results |
| `INSUFFICIENT_CONTENT` | Videos lack transcripts | Warn, continue with available |

---

## Private Methods

```javascript
// Broad Retrieval (Stage 1)
async _broadRetrieval(topic: string): Promise<{videoId, relevance, aspect}[]>

// LLM Filtering (Stage 2)
async _filterRelevant(videos: Video[], topic: string): Promise<FilteredVideo[]>

// Focused Retrieval (Stage 3)
async _focusedRetrieval(videos: FilteredVideo[], topic: string): Promise<{videoId, sections}[]>

// Deep Retrieval (Stage 4, deep only)
async _deepRetrieval(sections: Section[], topic: string): Promise<{videoId, section, chunks}[]>

// Synthesis variants
async _synthesizeSingle(content: any[], topic: string): Promise<string>  // Standard
async _synthesizeMulti(content: any[], topic: string): Promise<string>   // Deep

// Comparison-specific
async _extractVideoContent(videoIds: string[], topic: string, depth: string): Promise<VideoContent[]>
async _analyzeIndividual(videoContent: VideoContent): Promise<string>
async _comparePerspectives(analyses: string[], topic: string): Promise<string>

// Gap analysis-specific
async _findDomainVideos(domain: string): Promise<Video[]>
async _extractConcepts(video: Video): Promise<string[]>
async _analyzeCoverage(concepts: string[], domain: string): Promise<CoverageAnalysis>
```

---

## Performance Targets

| Depth | LLM Calls | Target Time | Max Time |
|-------|-----------|-------------|----------|
| Quick | 1-2 | 5s | 10s |
| Standard | 7-10 | 10s | 20s |
| Deep | 25-35 | 20s | 40s |

**Optimization**:
- Parallelize per-video LLM calls using Promise.all()
- Cache embedding lookups
- Reuse section searches within same video

---

## Testing Entry Points

```javascript
describe('AnalysisPipeline - Analyze Mode', () => {
  it('should complete quick analysis in <10 seconds', async () => {
    const start = Date.now();
    const result = await pipeline.execute("analyze", {
      topic: "machine learning",
      depth: "quick"
    }, jest.fn());
    expect(Date.now() - start).toBeLessThan(10000);
    expect(result.status).toBe("completed");
  });

  it('should emit progress updates for each stage', async () => {
    const updates = [];
    await pipeline.execute("analyze", {
      topic: "neural networks",
      depth: "standard"
    }, (update) => updates.push(update));
    expect(updates.length).toBeGreaterThanOrEqual(4); // 4 stages minimum
  });
});

describe('AnalysisPipeline - Compare Mode', () => {
  it('should handle 3+ videos in comparison', async () => {
    const result = await pipeline.execute("compare", {
      videoIds: ["v1", "v2", "v3"],
      topic: "backpropagation",
      depth: "standard"
    }, jest.fn());
    expect(result.result.sources.length).toBe(3);
  });
});

describe('AnalysisPipeline - Gaps Mode', () => {
  it('should identify coverage percentages', async () => {
    const result = await pipeline.execute("gaps", {
      domain: "web development",
      depth: "standard"
    }, jest.fn());
    const coverage = result.result.metadata.coverage;
    expect(coverage.wellCovered.percentage + 
           coverage.partiallyCovered.percentage + 
           coverage.missing.percentage).toBeCloseTo(100);
  });
});
```

---

## Example Usage

```javascript
const pipeline = new AnalysisPipeline({
  embeddingStore,
  embeddingService,
  videoEntryRepo,
  transcriptChunkRepo,
  ollamaClient
});

// Standard analysis
const result = await pipeline.execute("analyze", {
  topic: "neural networks",
  depth: "standard"
}, (progress) => {
  console.log(`Stage: ${progress.currentStage.name} - ${progress.currentStage.details}`);
});

console.log(result.result.title);
console.log(result.result.content);  // Markdown study

// Deep comparison
const compareResult = await pipeline.execute("compare", {
  videoIds: ["video-1", "video-2", "video-3"],
  topic: "machine learning approaches",
  depth: "deep"
}, (progress) => {
  updateProgressUI(progress);
});

// Gap analysis
const gapResult = await pipeline.execute("gaps", {
  domain: "data science",
  depth: "standard"
}, (progress) => {
  console.log(`${progress.currentStage.progress}% complete`);
});
```
