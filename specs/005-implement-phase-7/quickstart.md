# Quickstart: Connection Discovery Infrastructure

**Feature**: Phase 7 Connection Discovery Infrastructure  
**Purpose**: Validate connection discovery API through test scenarios  
**Prerequisites**: Chrome Extension loaded, Ollama running (for Semantic/Cross-Domain tests)

---

## Test Scenarios

### Scenario 1: Fast Keyword Discovery (No AI)

**Goal**: Discover connections using tags/categories/titles only (works without Ollama)

**Setup**:
```javascript
// Open browser extension sidepanel
// Ensure 5+ videos exist with shared tags
// Example collection:
// - Video A: tags=["python", "tutorial"], categories=["Education"]
// - Video B: tags=["python", "advanced"], categories=["Education"]
// - Video C: tags=["javascript", "tutorial"], categories=["Education"]
// - Video D: tags=["python", "testing"], categories=["Programming"]
// - Video E: tags=["java", "basics"], categories=["Education"]
```

**Test Steps**:
1. Open browser console
2. Import connection discovery service:
   ```javascript
   const { ConnectionDiscovery } = await import('/services/ConnectionDiscovery.js');
   ```

3. Discover connections with Fast Keyword strategy:
   ```javascript
   const result = await ConnectionDiscovery.discoverConnections("python tutorial", {
     strategy: "fast",
     limit: 10,
     minConfidence: 0.5
   });
   
   console.log(`Found ${result.connections.length} connections`);
   console.log(`Strategy: ${result.metadata.strategy}`);
   console.log(`Duration: ${result.metadata.duration}ms`);
   ```

**Expected Results**:
- ✅ Returns 2-3 connections (Videos A, B, D)
- ✅ Video A ranked highest (tags="python"+"tutorial", category="Education")
- ✅ Video B second (tags="python"+"advanced")
- ✅ Video C excluded (no "python" tag)
- ✅ Duration < 100ms
- ✅ Strategy = "fast"
- ✅ Each connection has:
  - `connectionType` = "thematic"
  - `confidence` between 0.5-1.0
  - `reasoning` = template-based (e.g., "Shares tags: python, tutorial")
  - `evidence` = list of matching tags/categories

**Validation**:
```javascript
// Check first connection
const conn = result.connections[0];
assert(conn.sourceVideoId === "query", "Source is query");
assert(conn.targetVideoId === "video-A-id", "Target is Video A");
assert(conn.connectionType === "thematic", "Type is thematic");
assert(conn.confidence >= 0.5, "Confidence above threshold");
assert(conn.strategy === "fast", "Used Fast Keyword strategy");
assert(conn.reasoning.includes("python"), "Reasoning mentions shared tag");
```

---

### Scenario 2: Semantic Discovery (AI-Powered)

**Goal**: Discover connections using summary embeddings (requires Ollama)

**Setup**:
```javascript
// Ensure Ollama running: curl http://127.0.0.1:11434/api/tags
// Ensure 5+ videos with rich summaries
// Example collection:
// - Video F: summary="Explains Python decorators with practical examples..."
// - Video G: summary="Advanced decorator patterns including class decorators..."
// - Video H: summary="Introduction to React hooks for state management..."
// - Video I: summary="Python generators and iterators tutorial..."
// - Video J: summary="Decorator design pattern in object-oriented programming..."
```

**Test Steps**:
1. Import service:
   ```javascript
   const { ConnectionDiscovery } = await import('/services/ConnectionDiscovery.js');
   ```

2. Discover semantic connections:
   ```javascript
   const result = await ConnectionDiscovery.discoverConnections(
     "explain python decorators with examples",
     {
       strategy: "semantic",
       limit: 10,
       minConfidence: 0.6
     }
   );
   
   console.log(`Found ${result.connections.length} connections`);
   console.log(`Cache hits: ${result.metadata.cacheHits}`);
   console.log(`Cache misses: ${result.metadata.cacheMisses}`);
   console.log(`Duration: ${result.metadata.duration}ms`);
   ```

3. Verify embedding cache:
   ```javascript
   // Run same query again (should use cache)
   const result2 = await ConnectionDiscovery.discoverConnections(
     "python decorators tutorial",
     { strategy: "semantic" }
   );
   
   console.log(`Cache hits (2nd run): ${result2.metadata.cacheHits}`);
   assert(result2.metadata.cacheHits > 0, "Cache used on second run");
   assert(result2.metadata.duration < result.metadata.duration, "Faster with cache");
   ```

**Expected Results**:
- ✅ Returns 3 connections (Videos F, G, J)
- ✅ Video F ranked highest (exact semantic match)
- ✅ Video G second (related concepts: "advanced decorators")
- ✅ Video J third (decorator pattern, different domain)
- ✅ Video H excluded (React, not Python)
- ✅ Video I excluded (generators, different concept)
- ✅ Duration < 500ms (first run), < 300ms (second run with cache)
- ✅ Strategy = "semantic"
- ✅ Each connection has:
  - `reasoning` = AI-generated (1-2 sentences)
  - `evidence` = quotes from summaries
  - `confidence` based on cosine similarity

**Validation**:
```javascript
const conn = result.connections[0];
assert(conn.strategy === "semantic", "Used Semantic strategy");
assert(conn.reasoning.length >= 10, "Has AI-generated reasoning");
assert(conn.evidence.length > 0, "Has evidence quotes");
assert(conn.evidence[0].includes("decorator"), "Evidence relevant to query");
```

---

### Scenario 3: Cross-Domain Discovery (Exploration Mode)

**Goal**: Discover non-obvious connections across multiple signals

**Setup**:
```javascript
// Ensure diverse collection with:
// - Videos with similar tags but different content
// - Videos with different tags but similar content
// - Videos from same channel
// Example collection:
// - Video K: tags=["python", "web"], summary="Flask web framework tutorial"
// - Video L: tags=["javascript", "web"], summary="Express.js server tutorial"
// - Video M: tags=["python", "testing"], summary="Pytest testing framework"
// - Video N: tags=["python", "web"], summary="Django REST API tutorial", channel="Code Academy"
// - Video O: tags=["python", "api"], summary="Building REST APIs with Flask", channel="Code Academy"
```

**Test Steps**:
1. Import service:
   ```javascript
   const { ConnectionDiscovery } = await import('/services/ConnectionDiscovery.js');
   ```

2. Discover cross-domain connections:
   ```javascript
   const result = await ConnectionDiscovery.discoverConnections("web frameworks", {
     strategy: "cross-domain",
     limit: 10,
     minConfidence: 0.4
   });
   
   console.log(`Found ${result.connections.length} connections`);
   console.log(`Duration: ${result.metadata.duration}ms`);
   ```

**Expected Results**:
- ✅ Returns 4 connections (Videos K, L, N, O)
- ✅ Video K ranked high (tags="web", summary mentions "Flask")
- ✅ Video L ranked high despite "javascript" tag (semantic: "web framework")
- ✅ Video N and O grouped (same channel + web/API topics)
- ✅ Video M excluded (testing, not web)
- ✅ Duration < 2s
- ✅ Strategy = "cross-domain"
- ✅ Mixed connection types:
  - Video K → Video L: `connectionType` = "complementary" (different languages, same domain)
  - Video N → Video O: `connectionType` = "same-creator" (same channel)
  - Video K → Video N: `connectionType` = "thematic" (both Flask/Django web)

**Validation**:
```javascript
const complementaryConn = result.connections.find(
  c => c.connectionType === "complementary"
);
assert(complementaryConn, "Found complementary connection");
assert(
  complementaryConn.reasoning.includes("different") || 
  complementaryConn.reasoning.includes("perspective"),
  "Reasoning explains different perspective"
);
```

---

### Scenario 4: Get Existing Connections

**Goal**: Retrieve pre-computed connections from IndexedDB

**Setup**:
```javascript
// Save a connection first
const { ConnectionDiscovery } = await import('/services/ConnectionDiscovery.js');

await ConnectionDiscovery.saveConnection({
  sourceVideoId: "video-A-id",
  targetVideoId: "video-B-id",
  connectionType: "thematic",
  confidence: 0.85,
  reasoning: "Both explain Python basics",
  evidence: ["Source: intro to Python", "Target: Python fundamentals"],
  strategy: "semantic",
  discoveredAt: Date.now()
});
```

**Test Steps**:
1. Get connections for Video A:
   ```javascript
   const result = await ConnectionDiscovery.getConnections("video-A-id", {
     direction: "outgoing"
   });
   
   console.log(`Found ${result.connections.length} existing connections`);
   console.log(`Metadata:`, result.metadata);
   ```

2. Test filtering:
   ```javascript
   // Filter by connection type
   const thematicOnly = await ConnectionDiscovery.getConnections("video-A-id", {
     connectionTypes: ["thematic"]
   });
   
   // Filter by confidence
   const highConfidence = await ConnectionDiscovery.getConnections("video-A-id", {
     minConfidence: 0.8
   });
   ```

**Expected Results**:
- ✅ Returns 1 connection (saved above)
- ✅ Duration < 50ms (indexed query)
- ✅ `metadata.total` = 1
- ✅ `metadata.filtered` = 1 (no filtering)
- ✅ Filtered queries return subset of results

**Validation**:
```javascript
assert(result.connections.length === 1, "Retrieved saved connection");
assert(result.connections[0].id, "Has connection ID");
assert(result.connections[0].sourceVideoId === "video-A-id", "Correct source");
```

---

### Scenario 5: Expand via Connections (Graph Traversal)

**Goal**: Traverse connection graph to find related videos

**Setup**:
```javascript
// Create a chain: Video A → Video B → Video C → Video D
const { ConnectionDiscovery } = await import('/services/ConnectionDiscovery.js');

await ConnectionDiscovery.saveConnection({
  sourceVideoId: "video-A",
  targetVideoId: "video-B",
  connectionType: "sequential",
  confidence: 0.9,
  reasoning: "Part 2 of series",
  evidence: [],
  strategy: "fast",
  discoveredAt: Date.now()
});

await ConnectionDiscovery.saveConnection({
  sourceVideoId: "video-B",
  targetVideoId: "video-C",
  connectionType: "sequential",
  confidence: 0.85,
  reasoning: "Part 3 of series",
  evidence: [],
  strategy: "fast",
  discoveredAt: Date.now()
});

await ConnectionDiscovery.saveConnection({
  sourceVideoId: "video-C",
  targetVideoId: "video-D",
  connectionType: "sequential",
  confidence: 0.8,
  reasoning: "Part 4 of series",
  evidence: [],
  strategy: "fast",
  discoveredAt: Date.now()
});
```

**Test Steps**:
1. Expand from Video A (depth=1):
   ```javascript
   const result1 = await ConnectionDiscovery.expandViaConnections("video-A", {
     depth: 1
   });
   
   console.log(`Depth 1: ${result1.nodes.length} nodes, ${result1.edges.length} edges`);
   ```

2. Expand from Video A (depth=2):
   ```javascript
   const result2 = await ConnectionDiscovery.expandViaConnections("video-A", {
     depth: 2
   });
   
   console.log(`Depth 2: ${result2.nodes.length} nodes, ${result2.edges.length} edges`);
   ```

3. Expand from Video A (depth=3, max 100 nodes):
   ```javascript
   const result3 = await ConnectionDiscovery.expandViaConnections("video-A", {
     depth: 3,
     maxNodes: 100
   });
   
   console.log(`Depth 3: ${result3.nodes.length} nodes, ${result3.edges.length} edges`);
   ```

**Expected Results**:
- ✅ Depth 1: 2 nodes (A, B), 1 edge (A→B)
- ✅ Depth 2: 3 nodes (A, B, C), 2 edges (A→B, B→C)
- ✅ Depth 3: 4 nodes (A, B, C, D), 3 edges (A→B, B→C, C→D)
- ✅ Node metadata includes depth:
  - Video A: `depth=0` (source)
  - Video B: `depth=1`
  - Video C: `depth=2`
  - Video D: `depth=3`
- ✅ Duration < 200ms for depth=2

**Validation**:
```javascript
const result = result3;
assert(result.nodes.length === 4, "Found 4 nodes");
assert(result.edges.length === 3, "Found 3 edges");
assert(result.metadata.depth === 3, "Reached depth 3");
assert(result.nodes[0].depth === 0, "Source has depth 0");
assert(result.nodes[3].depth === 3, "Leaf has depth 3");
```

---

### Scenario 6: Validate Connection (User Feedback)

**Goal**: Mark a connection as validated by user

**Setup**:
```javascript
// Save a connection
const { ConnectionDiscovery } = await import('/services/ConnectionDiscovery.js');

const saved = await ConnectionDiscovery.saveConnection({
  sourceVideoId: "video-X",
  targetVideoId: "video-Y",
  connectionType: "thematic",
  confidence: 0.75,
  reasoning: "Both about machine learning",
  evidence: [],
  strategy: "semantic",
  discoveredAt: Date.now()
});

console.log(`Saved connection ID: ${saved.id}`);
```

**Test Steps**:
1. Validate connection (user confirms):
   ```javascript
   await ConnectionDiscovery.validateConnection(saved.id, true);
   ```

2. Retrieve connection to verify:
   ```javascript
   const result = await ConnectionDiscovery.getConnections("video-X");
   const conn = result.connections[0];
   
   console.log(`Validated: ${conn.validated}`);
   console.log(`Validated at: ${new Date(conn.validatedAt).toISOString()}`);
   ```

3. Reject a connection:
   ```javascript
   await ConnectionDiscovery.validateConnection(saved.id, false);
   ```

**Expected Results**:
- ✅ After validation: `validated=true`, `validatedAt` is timestamp
- ✅ After rejection: `validated=false`, `validatedAt` updated
- ✅ Duration < 20ms per validation

**Validation**:
```javascript
assert(conn.validated === true, "Connection validated");
assert(conn.validatedAt > 0, "Has validation timestamp");
assert(conn.validatedAt >= conn.discoveredAt, "Validated after discovery");
```

---

### Scenario 7: Refresh Connections (After Metadata Update)

**Goal**: Re-discover connections after video metadata changes

**Setup**:
```javascript
// Save a video with minimal summary
const { VideoEntryRepository } = await import('/models/VideoEntryRepository.js');
const { ConnectionDiscovery } = await import('/services/ConnectionDiscovery.js');

await VideoEntryRepository.saveVideoEntry({
  id: "video-Z",
  title: "Python basics",
  summary: "Short summary",
  notes: "",
  tags: ["python"],
  categories: ["Education"]
});

// Discover initial connections
const initial = await ConnectionDiscovery.discoverConnections("video-Z", {
  strategy: "semantic"
});
console.log(`Initial connections: ${initial.connections.length}`);
```

**Test Steps**:
1. Update video with rich summary:
   ```javascript
   await VideoEntryRepository.updateVideoEntry("video-Z", {
     summary: "Comprehensive Python basics tutorial covering variables, data types, control flow, functions, and object-oriented programming concepts with practical examples.",
     notes: "Great for beginners. Covers all fundamentals."
   });
   ```

2. Refresh connections:
   ```javascript
   const refreshResult = await ConnectionDiscovery.refreshConnections("video-Z", {
     strategy: "semantic",
     deleteExisting: true
   });
   
   console.log(`Added: ${refreshResult.connectionsAdded}`);
   console.log(`Deleted: ${refreshResult.connectionsDeleted}`);
   ```

3. Verify new connections:
   ```javascript
   const updated = await ConnectionDiscovery.getConnections("video-Z");
   console.log(`Updated connections: ${updated.connections.length}`);
   ```

**Expected Results**:
- ✅ Initial connections: 1-2 (based on "python" tag only)
- ✅ After refresh: 5-10 connections (semantic matching improved)
- ✅ `connectionsAdded` > `connectionsDeleted`
- ✅ Duration < 1s

**Validation**:
```javascript
assert(
  updated.connections.length > initial.connections.length,
  "More connections after enrichment"
);
assert(
  updated.connections.some(c => c.confidence > 0.7),
  "Higher confidence connections found"
);
```

---

### Scenario 8: Performance Validation

**Goal**: Validate performance targets at scale

**Setup**:
```javascript
// Create 1000 test videos
const { VideoEntryRepository } = await import('/models/VideoEntryRepository.js');
const { ConnectionDiscovery } = await import('/services/ConnectionDiscovery.js');

for (let i = 0; i < 1000; i++) {
  await VideoEntryRepository.saveVideoEntry({
    id: `test-video-${i}`,
    title: `Video ${i}`,
    summary: `Summary for video ${i} about topic ${i % 10}`,
    tags: [`tag-${i % 20}`, `category-${i % 5}`],
    categories: [`cat-${i % 10}`]
  });
}
```

**Test Steps**:
1. Measure Fast Keyword performance:
   ```javascript
   const start1 = performance.now();
   const result1 = await ConnectionDiscovery.discoverConnections("tag-5", {
     strategy: "fast"
   });
   const duration1 = performance.now() - start1;
   console.log(`Fast Keyword: ${duration1}ms for ${result1.metadata.totalScored} videos`);
   ```

2. Measure Semantic performance:
   ```javascript
   const start2 = performance.now();
   const result2 = await ConnectionDiscovery.discoverConnections("topic 5 summary", {
     strategy: "semantic"
   });
   const duration2 = performance.now() - start2;
   console.log(`Semantic: ${duration2}ms for ${result2.metadata.totalScored} videos`);
   ```

3. Measure Cross-Domain performance:
   ```javascript
   const start3 = performance.now();
   const result3 = await ConnectionDiscovery.discoverConnections("comprehensive search", {
     strategy: "cross-domain"
   });
   const duration3 = performance.now() - start3;
   console.log(`Cross-Domain: ${duration3}ms for ${result3.metadata.totalScored} videos`);
   ```

**Expected Results**:
- ✅ Fast Keyword: < 100ms (target met)
- ✅ Semantic: < 500ms (target met)
- ✅ Cross-Domain: < 2s (target met)
- ✅ Memory: < 100MB (check Chrome Task Manager)
- ✅ Storage: < 50MB (check IndexedDB via DevTools)

**Validation**:
```javascript
assert(duration1 < 100, "Fast Keyword within 100ms");
assert(duration2 < 500, "Semantic within 500ms");
assert(duration3 < 2000, "Cross-Domain within 2s");
```

---

## Success Criteria

All scenarios must pass with these criteria:

| Scenario | Performance Target | Functionality Check |
|----------|-------------------|---------------------|
| 1. Fast Keyword | < 100ms | Returns correct matches, template reasoning |
| 2. Semantic | < 500ms | Returns semantic matches, AI reasoning, cache working |
| 3. Cross-Domain | < 2s | Mixed connection types, fusion logic |
| 4. Get Connections | < 50ms | Indexed query, filtering works |
| 5. Expand Connections | < 200ms | Graph traversal, correct depth |
| 6. Validate Connection | < 20ms | State update persisted |
| 7. Refresh Connections | < 1s | New connections after update |
| 8. Performance | See above | Targets met at 1000-video scale |

---

## Next Steps After Validation

Once all scenarios pass:

1. ✅ Phase 7 infrastructure complete
2. ✅ Ready for Phase 8 integration (conversational RAG chat)
3. ✅ Update `.github/copilot-instructions.md` with new services
4. ✅ Document API in project README

## Troubleshooting

**Ollama not available**:
- Run: `curl http://127.0.0.1:11434/api/tags`
- If fails: Start Ollama service
- If succeeds but semantic fails: Check nomic-embed-text model installed

**Performance degradation**:
- Clear embedding cache: `chrome.storage.local.clear()`
- Check Chrome Task Manager for memory usage
- Reduce `limit` option to return fewer results

**Connection not saved**:
- Check IndexedDB schema via DevTools → Application → Storage
- Validate connection object against schema
- Check console for validation errors
