# Contract: EmbeddingService

**Service**: `services/EmbeddingService.js`  
**Purpose**: Generate and normalize embeddings for multi-level content (summary, sections, chunks)

---

## API: generateMultiLevelEmbeddings

### Purpose
Generate embeddings at all three levels for a video: summary, sections, and transcript chunks.

### Signature
```javascript
static async generateMultiLevelEmbeddings(videoData) -> {
  summaryEmbedding: Float32Array[768],
  sectionEmbeddings: Float32Array[768][],
  chunkEmbeddings: Float32Array[768][]
}
```

### Input
```javascript
videoData = {
  summary: string,              // 5000-15000 chars
  sections: [                   // Pre-chunked sections
    { text: string }
  ],
  transcriptChunks: [           // Pre-chunked transcripts
    { transcriptText: string }
  ]
}
```

### Output
```javascript
{
  summaryEmbedding: Float32Array[768],  // Normalized
  sectionEmbeddings: [                  // Same order as input sections
    Float32Array[768],
    Float32Array[768]
  ],
  chunkEmbeddings: [                    // Same order as input chunks
    Float32Array[768],
    Float32Array[768]
  ]
}
```

### Preconditions
- `videoData.summary` is non-empty string
- `videoData.sections` has 3-15 items
- `videoData.transcriptChunks` has at least 1 item
- Ollama is running and reachable at http://127.0.0.1:11434
- `embeddinggemma` model is available in Ollama

### Postconditions
- All embeddings are Float32Array of length 768
- All embeddings are normalized (||v|| = 1.0 ± 0.0001)
- Embeddings are in same order as input arrays

### Error Conditions
- **OllamaUnavailable**: Ollama server not reachable → throw Error
- **ModelNotFound**: embeddinggemma not pulled → throw Error
- **EmbeddingFailed**: API returns non-768 dimension → throw Error

---

## API: normalize

### Purpose
Normalize an embedding vector to unit length (for cosine similarity optimization).

### Signature
```javascript
static normalize(embedding: number[] | Float32Array) -> Float32Array[768]
```

### Input
- `embedding`: Array of 768 numbers

### Output
- `Float32Array[768]` where ||output|| = 1.0

### Preconditions
- `embedding.length === 768`
- Not all values are zero (would cause division by zero)

### Postconditions
- Result is Float32Array
- Magnitude is 1.0 (within floating-point precision)

### Error Conditions
- **InvalidLength**: embedding.length !== 768 → throw Error
- **ZeroVector**: All values are 0 → throw Error

---

## Contract Tests

### Test 1: Generate multi-level embeddings for complete video
```javascript
// Input
const videoData = {
  summary: "A 10000-character summary about gerontocracy...",
  sections: [
    { text: "Introduction section (2000 chars)..." },
    { text: "Main concepts section (1800 chars)..." }
  ],
  transcriptChunks: [
    { transcriptText: "First 30 seconds of transcript..." },
    { transcriptText: "Next 30 seconds..." }
  ]
};

// Action
const result = await EmbeddingService.generateMultiLevelEmbeddings(videoData);

// Assert
expect(result.summaryEmbedding).toBeInstanceOf(Float32Array);
expect(result.summaryEmbedding.length).toBe(768);
expect(magnitude(result.summaryEmbedding)).toBeCloseTo(1.0, 4);

expect(result.sectionEmbeddings.length).toBe(2);
expect(result.sectionEmbeddings[0]).toBeInstanceOf(Float32Array);
expect(magnitude(result.sectionEmbeddings[0])).toBeCloseTo(1.0, 4);

expect(result.chunkEmbeddings.length).toBe(2);
expect(result.chunkEmbeddings[0]).toBeInstanceOf(Float32Array);
expect(magnitude(result.chunkEmbeddings[0])).toBeCloseTo(1.0, 4);
```

### Test 2: Normalization produces unit vectors
```javascript
// Input
const rawEmbedding = new Array(768).fill(0).map(() => Math.random());

// Action
const normalized = EmbeddingService.normalize(rawEmbedding);

// Assert
expect(normalized).toBeInstanceOf(Float32Array);
expect(normalized.length).toBe(768);

const mag = Math.sqrt(normalized.reduce((sum, val) => sum + val**2, 0));
expect(mag).toBeCloseTo(1.0, 6);
```

### Test 3: Error on Ollama unavailable
```javascript
// Arrange
mockFetch.mockRejectedValue(new Error('ECONNREFUSED'));

// Act & Assert
await expect(
  EmbeddingService.generateMultiLevelEmbeddings(videoData)
).rejects.toThrow('Ollama server not reachable');
```

### Test 4: Error on invalid embedding dimension
```javascript
// Arrange
mockOllamaAPI.embed.mockResolvedValue(new Array(512).fill(0));  // Wrong dimension

// Act & Assert
await expect(
  EmbeddingService.generateMultiLevelEmbeddings(videoData)
).rejects.toThrow('Expected 768-dimensional embedding');
```
