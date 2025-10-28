# Contract: AdaptiveRetrieval (RAGService)

**Service**: `services/RAGService.js`  
**Purpose**: Adaptive query classification and multi-tier retrieval depth selection

---

## API: executeQuery

### Purpose
Automatically classify query complexity and execute appropriate retrieval strategy (Depth 1/2/3).

### Signature
```javascript
static async executeQuery(userQuery, forceTier = null) -> QueryResponse
```

### Input
```javascript
{
  userQuery: string,           // User's natural language question
  forceTier: number | null     // Optional: Force specific tier (1/2/3) for "Power Mode"
}
```

### Output
```javascript
{
  response: string,            // AI-generated answer
  tier: number,                // 1/2/3 (which model was used)
  model: string,               // Model name (e.g., 'qwen2.5:14b')
  retrievalLevel: string,      // 'summary' | 'section' | 'chunk'
  sources: [                   // Retrieved sources
    {
      videoId: string,
      title: string,
      score: number,
      // ... level-specific fields
    }
  ],
  executionTime: number        // Milliseconds
}
```

### Preconditions
- `userQuery` is non-empty string
- If `forceTier` provided, must be 1, 2, or 3
- Depth 1 model (qwen3:4b) is loaded and reachable
- At least 1 video exists in database

### Postconditions
- Response contains synthesized answer referencing sources
- Tier matches query complexity (or forceTier if provided)
- Sources are sorted by relevance score
- Depth 3 model unloaded after query if used

### Error Conditions
- **ModelUnavailable**: Required tier model not available → fallback to lower tier
- **OllamaOffline**: Ollama not reachable → throw Error
- **EmptyDatabase**: No videos to search → return "No videos saved yet"

---

## API: classifyQuery

### Purpose
Determine query intent and appropriate retrieval tier (internal helper).

### Signature
```javascript
static async classifyQuery(userQuery) -> { tier, retrievalLevel, model }
```

### Input
- `userQuery`: string

### Output
```javascript
{
  tier: number,                // 1 (simple), 2 (conceptual), 3 (synthesis)
  retrievalLevel: string,      // 'summary' | 'section' | 'chunk'
  model: string                // Model name for this tier
}
```

### Classification Rules
- **Tier 1 (SIMPLE_LOOKUP)**: Contains "what videos", "which videos", "list videos" → summary search
- **Tier 2 (CONCEPTUAL_OVERVIEW)**: Contains "what is", "explain", "define" → section search
- **Tier 3 (SYNTHESIS)**: Contains "compare", "synthesize", "create study", "how do videos" → chunk search

### Preconditions
- Depth 1 model (4B) is loaded for LLM-based classification

### Postconditions
- Returns one of three tiers
- Default to Tier 2 if uncertain

---

## Contract Tests

### Test 1: Simple lookup uses Depth 1
```javascript
// Act
const result = await RAGService.executeQuery("What videos discuss gerontocracy?");

// Assert
expect(result.tier).toBe(1);
expect(result.model).toBe('qwen3:4b');
expect(result.retrievalLevel).toBe('summary');
expect(result.sources.length).toBeGreaterThan(0);
expect(result.response).toContain('video');
expect(result.executionTime).toBeLessThan(3000);  // <3s requirement
```

### Test 2: Factual query uses Depth 2
```javascript
// Act
const result = await RAGService.executeQuery("What is gerontocracy?");

// Assert
expect(result.tier).toBe(2);
expect(result.model).toBe('qwen3:8B');
expect(result.retrievalLevel).toBe('section');
expect(result.response).toContain('gerontocracy');
expect(result.executionTime).toBeLessThan(10000);  // <10s requirement
```

### Test 3: Synthesis query uses Depth 3
```javascript
// Act
const result = await RAGService.executeQuery("Compare power theories across all videos");

// Assert
expect(result.tier).toBe(3);
expect(result.model).toBe('qwen2.5:14b');
expect(result.retrievalLevel).toBe('chunk');
expect(result.sources.length).toBeGreaterThan(5);  // Multi-video synthesis
expect(result.response).toContain('framework' or 'compare' or 'theory');
expect(result.executionTime).toBeLessThan(30000);  // <30s requirement
```

### Test 4: Force tier overrides classification
```javascript
// Act
const result = await RAGService.executeQuery("What videos discuss X?", 3);  // Force Power Mode

// Assert
expect(result.tier).toBe(3);
expect(result.model).toBe('qwen2.5:14b');
// Even though query is simple, uses Depth 3 because forced
```

### Test 5: Depth 3 unloaded after query
```javascript
// Arrange
const modelTierManager = new ModelTierManager();

// Act
await RAGService.executeQuery("Compare theories", null);  // Triggers Depth 3

// Assert
await wait(100);  // Allow unload to complete
const loadedModels = await modelTierManager.getLoadedModels();
expect(loadedModels).not.toContain('qwen2.5:14b');
expect(loadedModels).toContain('qwen3:4b');  // Depth 1 still loaded
```

### Test 6: Fallback on model unavailable
```javascript
// Arrange
mockOllama.modelExists.mockResolvedValue(false);  // Depth 3 not available

// Act
const result = await RAGService.executeQuery("Compare theories");  // Needs Depth 3

// Assert
expect(result.tier).toBe(2);  // Fell back to Depth 2
expect(result.response).toContain('Using faster model');
```

### Test 7: Empty database returns graceful message
```javascript
// Arrange
await clearDatabase();

// Act
const result = await RAGService.executeQuery("What is gerontocracy?");

// Assert
expect(result.response).toContain('No videos saved yet');
expect(result.sources).toEqual([]);
```
