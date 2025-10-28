# Contract: EmbeddingStore

**Service**: `services/EmbeddingStore.js`  
**Purpose**: Multi-level semantic search across summaries, sections, and transcript chunks

---

## API: search

### Purpose
Search video library at specified depth level (summary/section/chunk).

### Signature
```javascript
static async search(query, topK = 10, level = 'summary') -> SearchResult[]
```

### Input
```javascript
{
  query: string,              // User query or embedding
  topK: number,               // Number of results to return
  level: 'summary' | 'section' | 'chunk'
}
```

### Output
```javascript
[
  {
    videoId: string,
    score: number,           // 0.0-1.0 (cosine similarity)
    
    // If level === 'summary'
    videoTitle: string,
    
    // If level === 'section'
    sectionNumber: number,
    sectionTitle: string,
    sectionText: string,
    
    // If level === 'chunk'
    chunkNumber: number,
    transcriptText: string,
    startTimestamp: number,
    endTimestamp: number
  }
]
```

### Preconditions
- `query` is non-empty string
- `topK` is positive integer
- `level` is one of: 'summary', 'section', 'chunk'
- Ollama is reachable (for query embedding generation)
- Database contains at least 1 video with embeddings

### Postconditions
- Results sorted by score descending
- Returns at most `topK` results
- All scores are in range [0.0, 1.0]
- All referenced videoIds exist in database

### Error Conditions
- **OllamaUnavailable**: Cannot generate query embedding → throw Error
- **InvalidLevel**: level not in allowed values → throw Error
- **EmptyDatabase**: No videos with embeddings → return []

---

## API: dotProduct

### Purpose
Compute dot product between two normalized embedding vectors (equivalent to cosine similarity).

### Signature
```javascript
static dotProduct(a: Float32Array, b: Float32Array) -> number
```

### Input
- `a`, `b`: Float32Array[768] (normalized embeddings)

### Output
- Number in range [-1.0, 1.0] (for normalized vectors, typically 0.0-1.0 for similar content)

### Preconditions
- `a.length === b.length === 768`
- Both vectors are normalized

### Postconditions
- Result is in range [-1.0, 1.0]

### Error Conditions
- **DimensionMismatch**: a.length !== b.length → throw Error

---

## Contract Tests

### Test 1: Search summaries returns top-K results
```javascript
// Arrange
await saveTestVideo({ youtubeId: 'abc', summary: 'Gerontocracy is rule by elderly' });
await saveTestVideo({ youtubeId: 'def', summary: 'Democracy is rule by the people' });
await saveTestVideo({ youtubeId: 'ghi', summary: 'Gerontocracy causes economic stagnation' });

// Act
const results = await EmbeddingStore.search('gerontocracy', 2, 'summary');

// Assert
expect(results.length).toBe(2);
expect(results[0].videoId).toBe('abc');  // Highest similarity
expect(results[0].score).toBeGreaterThan(0.7);
expect(results[1].videoId).toBe('ghi');
expect(results[0].score).toBeGreaterThan(results[1].score);  // Descending order
```

### Test 2: Search sections returns precise context
```javascript
// Arrange
await saveTestVideo({
  youtubeId: 'abc',
  sections: [
    { sectionNumber: 0, sectionTitle: 'Intro', text: 'This video discusses power...' },
    { sectionNumber: 1, sectionTitle: 'Gerontocracy', text: 'Gerontocracy means rule by elderly...' }
  ]
});

// Act
const results = await EmbeddingStore.search('what is gerontocracy', 1, 'section');

// Assert
expect(results.length).toBe(1);
expect(results[0].sectionNumber).toBe(1);
expect(results[0].sectionTitle).toBe('Gerontocracy');
expect(results[0].sectionText).toContain('rule by elderly');
```

### Test 3: Search chunks returns timestamps
```javascript
// Arrange
await saveTestVideo({
  youtubeId: 'abc',
  transcriptChunks: [
    { chunkNumber: 0, transcriptText: 'Welcome to the video', startTimestamp: 0, endTimestamp: 30 },
    { chunkNumber: 1, transcriptText: 'Gerontocracy is defined as...', startTimestamp: 30, endTimestamp: 60 }
  ]
});

// Act
const results = await EmbeddingStore.search('define gerontocracy', 1, 'chunk');

// Assert
expect(results.length).toBe(1);
expect(results[0].chunkNumber).toBe(1);
expect(results[0].startTimestamp).toBe(30);
expect(results[0].endTimestamp).toBe(60);
expect(results[0].transcriptText).toContain('defined as');
```

### Test 4: Dot product computes correctly
```javascript
// Arrange
const a = new Float32Array(768).fill(1/Math.sqrt(768));  // Unit vector [1/√768, 1/√768, ...]
const b = new Float32Array(768).fill(1/Math.sqrt(768));  // Identical

// Act
const similarity = EmbeddingStore.dotProduct(a, b);

// Assert
expect(similarity).toBeCloseTo(1.0, 6);  // Perfect similarity
```

### Test 5: Empty database returns empty results
```javascript
// Arrange
await clearDatabase();

// Act
const results = await EmbeddingStore.search('any query', 10, 'summary');

// Assert
expect(results).toEqual([]);
```

### Test 6: Invalid level throws error
```javascript
// Act & Assert
await expect(
  EmbeddingStore.search('query', 10, 'invalid-level')
).rejects.toThrow('Invalid search level');
```
