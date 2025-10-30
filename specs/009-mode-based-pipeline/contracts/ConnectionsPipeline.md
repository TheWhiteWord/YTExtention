# Connections Pipeline Contract

**Service**: ConnectionsPipeline  
**Location**: `/services/pipelines/ConnectionsPipeline.js`  
**Purpose**: Execute /connections command to discover video relationships

---

## Class Interface

```javascript
class ConnectionsPipeline {
  constructor(dependencies) {
    // dependencies: { 
    //   connectionDiscovery,  // Existing service
    //   videoEntryRepo
    // }
  }

  /**
   * Execute connections discovery pipeline
   * @param {string} videoId - Source video ID
   * @param {Function} onProgress - Progress callback
   * @returns {Promise<ConnectionsResult>}
   */
  async execute(videoId, onProgress)
}
```

---

## Input Parameters

```javascript
{
  videoId: string  // Required, must exist in library
}
```

---

## Execution Stages

**All stages are computational (0 LLM calls):**

1. **Load Source Video** (~50ms)
   - Fetch video metadata from VideoEntryRepository
   - Validate video exists

2. **Get Candidates** (~100ms)
   - Fetch all other videos from library
   - Filter out source video

3. **Run Discovery Strategies** (~2-5 seconds, parallel)
   - Thematic Analysis (Jaccard/Cosine similarity on metadata)
   - Sequential Analysis (detect "Part 2", numbering, progression)
   - Author Analysis (same channel + topical overlap)
   - Complementary Analysis (different skill levels, theory vs practice)
   - User Pattern Analysis (temporal, co-occurrence)

4. **Filter & Rank** (~100ms)
   - Combine confidence scores from all strategies
   - Filter to confidence > 0.6
   - Group by connection type

5. **Format Results** (~50ms)
   - Organize by type (prerequisites, follow-ups, similar, etc.)
   - Sort by confidence within each type
   - Generate human-readable reasons

---

## Output Contract

```javascript
{
  type: "connections",
  status: "completed" | "failed",
  result: {
    title: string,  // "Connection Map for {videoTitle}"
    content: string,  // Markdown formatted connection map
    sources: [videoId],  // Just the source video
    metadata: {
      pipelineType: "connections",
      executionTime: number,
      parameters: { videoId },
      sourceVideo: {
        id: string,
        title: string,
        channelTitle: string
      },
      totalConnections: number,
      byType: {
        prerequisites: number,
        followUps: number,
        similar: number,
        sameAuthor: number,
        complementary: number
      }
    },
    connectionMap: {
      prerequisites: [
        {
          videoId: string,
          title: string,
          channelTitle: string,
          confidence: number,
          reason: string,  // e.g., "Beginner → Intermediate progression"
          discoveryMethod: string  // Which strategy found it
        }
      ],
      followUps: [/* same structure */],
      similar: [/* same structure */],
      sameAuthor: [/* same structure */],
      complementary: [/* same structure */]
    }
  }
}
```

### Content Markdown Format

```markdown
# Connection Map for "{Video Title}"

## Prerequisites (N)
Help you prepare for this video:
1. **{Title}** ({Confidence} confidence)
   - Channel: {Channel}
   - Why: {Reason}
   - Watch: [Link]

## Follow-ups (N)
Where to go next:
...

## Similar Themes (N)
Related content:
...

## From Same Creator (N)
More from {Channel}:
...

## Complementary (N)
Different perspectives:
...

## Insights
- Total connections found: N
- Strongest relationship: {Type} to "{Title}" ({Confidence})
- Recommendation: Start with {Title} if new to topic
```

---

## Progress Callback Contract

```javascript
onProgress({
  pipelineId: string,
  mode: "connections",
  currentStage: {
    id: string,
    name: string,
    status: "in-progress" | "completed",
    progress: number,  // 0-100
    details: string
  },
  allStages: [
    { name: "Load Source Video", status: "completed", details: "Loaded: {title}" },
    { name: "Get Candidates", status: "completed", details: "Found N videos" },
    { name: "Run Discovery", status: "in-progress", progress: 40, details: "Thematic analysis..." },
    { name: "Filter & Rank", status: "pending" },
    { name: "Format Results", status: "pending" }
  ],
  elapsedTime: number
})
```

---

## Error Handling

| Error Code | Trigger | Recovery |
|------------|---------|----------|
| `VIDEO_NOT_FOUND` | videoId doesn't exist in library | Show error, suggest search |
| `EMPTY_LIBRARY` | <2 videos in library total | Inform user, suggest adding videos |
| `NO_CONNECTIONS_FOUND` | All confidence scores < 0.6 | Return empty groups with explanation |
| `DISCOVERY_STRATEGY_FAILED` | One strategy throws error | Log, continue with other strategies |

---

## Private Methods

```javascript
// Load and validate source video
async _loadSourceVideo(videoId: string): Promise<Video>

// Get all candidate videos (library - source)
async _getCandidates(sourceVideoId: string): Promise<Video[]>

// Run individual discovery strategies (delegated to ConnectionDiscovery service)
_runThematicAnalysis(source: Video, candidates: Video[]): Promise<Connection[]>
_runSequentialAnalysis(source: Video, candidates: Video[]): Promise<Connection[]>
_runAuthorAnalysis(source: Video, candidates: Video[]): Promise<Connection[]>
_runComplementaryAnalysis(source: Video, candidates: Video[]): Promise<Connection[]>
_runUserPatternAnalysis(source: Video, candidates: Video[]): Promise<Connection[]>

// Combine and rank
_filterAndRank(allConnections: Connection[]): Promise<RankedConnection[]>

// Group by type
_groupByType(connections: RankedConnection[]): Promise<ConnectionMap>

// Format as markdown
_formatMarkdown(map: ConnectionMap, source: Video): string
```

---

## Performance Targets

| Library Size | Target Time | Max Time |
|--------------|-------------|----------|
| <50 videos | 2s | 5s |
| 50-100 videos | 3s | 8s |
| 100+ videos | 5s | 15s |

**Optimization**:
- Run all 5 discovery strategies in parallel using Promise.all()
- Cache video metadata lookups
- Skip strategies if confidence already saturated (>10 high-confidence connections)

---

## Testing Entry Points

```javascript
describe('ConnectionsPipeline', () => {
  it('should find connections for video with clear prerequisites', async () => {
    // Given: Video "Neural Networks Part 2" in library with "Part 1"
    const result = await pipeline.execute("video-part-2", jest.fn());
    
    expect(result.status).toBe("completed");
    expect(result.result.connectionMap.prerequisites.length).toBeGreaterThan(0);
    expect(result.result.connectionMap.prerequisites[0].title).toContain("Part 1");
  });

  it('should handle video with no connections gracefully', async () => {
    // Given: Unique video with no related content
    const result = await pipeline.execute("unique-video", jest.fn());
    
    expect(result.status).toBe("completed");
    expect(result.result.metadata.totalConnections).toBe(0);
    expect(result.result.content).toContain("no strong connections");
  });

  it('should identify same-author connections', async () => {
    // Given: 5 videos from same channel
    const result = await pipeline.execute("video-from-prolific-author", jest.fn());
    
    expect(result.result.connectionMap.sameAuthor.length).toBeGreaterThanOrEqual(4);
  });

  it('should emit progress for each stage', async () => {
    const updates = [];
    await pipeline.execute("any-video", (update) => updates.push(update));
    
    expect(updates.length).toBeGreaterThanOrEqual(5); // 5 stages
    expect(updates[updates.length - 1].currentStage.status).toBe("completed");
  });

  it('should complete within performance target', async () => {
    const start = Date.now();
    await pipeline.execute("any-video", jest.fn());
    const duration = Date.now() - start;
    
    expect(duration).toBeLessThan(15000); // Max time for any library size
  });
});
```

---

## Example Usage

```javascript
const pipeline = new ConnectionsPipeline({
  connectionDiscovery,
  videoEntryRepo
});

// Find connections for a video
const result = await pipeline.execute("video-123", (progress) => {
  console.log(`[${progress.currentStage.name}] ${progress.currentStage.details}`);
  // Example output:
  // [Load Source Video] Loaded: "Neural Networks Basics"
  // [Get Candidates] Found 47 videos
  // [Run Discovery] Thematic analysis complete (12 connections)
  // [Filter & Rank] Filtered to 8 high-confidence connections
  // [Format Results] Complete
});

console.log(result.result.title); 
// "Connection Map for Neural Networks Basics"

console.log(result.result.connectionMap.prerequisites.length);
// 3

console.log(result.result.content);
// Full markdown connection map

// Check for specific connection types
if (result.result.connectionMap.followUps.length > 0) {
  console.log("Recommended next videos:");
  result.result.connectionMap.followUps.forEach(conn => {
    console.log(`- ${conn.title} (${conn.confidence} confidence)`);
    console.log(`  Reason: ${conn.reason}`);
  });
}

// Save as study
if (result.result.metadata.totalConnections > 0) {
  await studyRepo.create({
    title: result.result.title,
    content: result.result.content,
    sources: result.result.sources,
    metadata: result.result.metadata
  });
}
```

---

## Constitutional Alignment

**P1 (Simplicity)**: ✅ Pure computational pipeline, no LLM complexity  
**P3 (Local-First)**: ✅ No external API calls, uses existing ConnectionDiscovery service  
**P4 (Tiered Strategy)**: ✅ Works with any library size, graceful degradation  
**P5 (Knowledge Transformation)**: ✅ Makes implicit video relationships explicit and navigable

---

## Integration Notes

1. **ConnectionDiscovery Service**: This pipeline wraps the existing `ConnectionDiscovery.js` service - no changes to discovery algorithms needed, just new pipeline interface.

2. **Caching Strategy**: Results could be cached per video, invalidated when:
   - New videos added to library
   - Source video metadata updated
   - Other videos' metadata updated

3. **UI Integration**: Connection map can be displayed as:
   - Interactive graph visualization
   - Filterable list by type
   - Cards with "Watch Next" buttons
   - Embedded in video detail view

4. **Future Enhancements**:
   - Persist connections to `knowledgeConnections` store for fast retrieval
   - Add "verify connection" user feedback (thumbs up/down)
   - Use feedback to adjust confidence thresholds over time
   - Build full knowledge graph across all videos
