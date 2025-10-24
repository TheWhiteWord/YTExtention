# Quickstart: Semantic Search Foundation

**Feature**: 005-semantic-search-foundation  
**Date**: 2025-10-24  
**Purpose**: Validate end-to-end semantic search functionality

## Prerequisites

- Ollama installed and running locally (http://127.0.0.1:11434)
- embeddinggemma:latest  model installed: `ollama pull embeddinggemma:latest `
- Chrome extension loaded in developer mode
- Node.js installed (for tests)

## Quick Validation Steps

### Step 1: Verify Ollama Availability

```bash
# Test Ollama API
curl http://127.0.0.1:11434/api/embeddings \
  -d '{
    "model": "embeddinggemma:latest ",
    "prompt": "test embedding"
  }'

# Expected: JSON response with 768-dimensional embedding array
```

**Success Criteria**: ✅ Returns JSON with `embedding` field containing 768 numbers

---

### Step 2: Save Video with Embedding Generation

**Action**: 
1. Navigate to any YouTube video
2. Open extension sidepanel
3. Click "Save Video" button
4. Wait for AI processing to complete

**Expected Behavior**:
- Progress indicator shows "Generating embedding..." stage
- Video saves successfully
- Console log: "Generated 768-dimensional embedding"

**Validation**:
```javascript
// Open browser console, run:
const db = await indexedDB.open('YouTubeCollections', 3);
const tx = db.transaction('videoEntries', 'readonly');
const videos = await tx.objectStore('videoEntries').getAll();
const latestVideo = videos[videos.length - 1];

console.log('Has embedding:', latestVideo.embedding instanceof Float32Array);
console.log('Embedding dimensions:', latestVideo.embedding?.length);
```

**Success Criteria**: 
- ✅ `Has embedding: true`
- ✅ `Embedding dimensions: 768`

---

### Step 3: Test Normalization Check

**Action**: Check if embeddinggemma:latest  returns normalized vectors

**Validation**:
```javascript
// In browser console:
import { EmbeddingService } from './services/EmbeddingService.js';

const embedding = await EmbeddingService.generateEmbedding('test text');
const isNormalized = EmbeddingService.checkNormalization(embedding);

console.log('Vectors are normalized:', isNormalized);
```

**Success Criteria**: 
- ✅ `Vectors are normalized: true`
- ✅ Console shows magnitude ≈ 1.0 (within 0.99-1.01)

---

### Step 4: Test Semantic Search

**Action**: Find similar videos using query embedding

**Validation**:
```javascript
// In browser console:
import { EmbeddingService } from './services/EmbeddingService.js';
import { EmbeddingStore } from './services/EmbeddingStore.js';

// Generate query embedding
const queryEmbedding = await EmbeddingService.generateEmbedding('explain Python decorators');

// Search for similar videos
const startTime = performance.now();
const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
const duration = performance.now() - startTime;

console.log(`Found ${results.length} similar videos in ${duration.toFixed(1)}ms`);
for (const { video, similarityScore } of results) {
  console.log(`- ${video.title}: ${similarityScore.toFixed(3)}`);
}
```

**Success Criteria**:
- ✅ Returns 0-5 results (depending on collection size)
- ✅ Results sorted by similarity score (highest first)
- ✅ Duration < 100ms
- ✅ Similarity scores between 0.0 and 1.0

---

### Step 5: Test Backfill Script

**Prerequisites**: Have some existing videos with summaries but no embeddings

**Action**:
```bash
# Run backfill script
npm run backfill-embeddings

# Or manually:
node scripts/backfill-embeddings.js
```

**Expected Output**:
```
Found 15 videos needing embeddings
Progress: 10/15
Progress: 15/15
Complete: 15 succeeded, 0 failed
```

**Validation**:
```javascript
// Check that all videos with summaries now have embeddings
const db = await indexedDB.open('YouTubeCollections', 3);
const tx = db.transaction('videoEntries', 'readonly');
const videos = await tx.objectStore('videoEntries').getAll();

const withSummary = videos.filter(v => v.summary);
const withEmbedding = videos.filter(v => v.embedding);

console.log(`Videos with summary: ${withSummary.length}`);
console.log(`Videos with embedding: ${withEmbedding.length}`);
```

**Success Criteria**:
- ✅ All videos with summaries now have embeddings
- ✅ Progress logged every 10 videos
- ✅ No fatal errors (script completes)

---

### Step 6: Test Graceful Degradation (Ollama Offline)

**Action**:
1. Stop Ollama: `pkill ollama` or close Ollama app
2. Try to save a new video

**Expected Behavior**:
- Video save completes successfully
- Console warning: "Embedding generation failed (Ollama unavailable?)"
- Video saved without embedding (`embedding: null`)

**Validation**:
```javascript
const latestVideo = videos[videos.length - 1];
console.log('Video saved:', !!latestVideo.id);
console.log('Has embedding:', latestVideo.embedding !== null);
```

**Success Criteria**:
- ✅ `Video saved: true`
- ✅ `Has embedding: false`
- ✅ No errors thrown
- ✅ Other video metadata saved correctly

**Restart Ollama**: `ollama serve` before continuing

---

### Step 7: Test Performance (1000 Videos)

**Prerequisites**: Collection with ~1000 videos with embeddings

**Action**:
```javascript
// Performance test
const iterations = 10;
const durations = [];

for (let i = 0; i < iterations; i++) {
  const queryEmbedding = await EmbeddingService.generateEmbedding(`test query ${i}`);
  const startTime = performance.now();
  const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
  const duration = performance.now() - startTime;
  durations.push(duration);
}

const avgDuration = durations.reduce((a, b) => a + b, 0) / iterations;
const maxDuration = Math.max(...durations);

console.log(`Average: ${avgDuration.toFixed(1)}ms`);
console.log(`Max: ${maxDuration.toFixed(1)}ms`);
console.log(`Target: <100ms`);
```

**Success Criteria**:
- ✅ Average duration < 100ms
- ✅ Max duration < 150ms (allowing for outliers)
- ✅ If normalized vectors: Average < 50ms (dot product optimization)

---

### Step 8: Run Integration Tests

**Action**:
```bash
# Run all integration tests
npm test

# Or specific test file:
node --test tests/integration/embedding-search.test.js
```

**Expected Output**:
```
✓ should generate embedding when saving video with summary
✓ should find semantically similar videos
✓ should complete search in <100ms for 100 videos
✓ should handle Ollama unavailability gracefully
✓ should verify embeddinggemma:latest  normalization
✓ should cache embeddings in Service Worker
✓ should sort results by similarity score
✓ should filter by minSimilarity threshold

8 tests passed
```

**Success Criteria**:
- ✅ All 8 integration tests pass
- ✅ No test failures or errors
- ✅ Performance tests meet targets

---

## Troubleshooting

### Issue: "Embedding must be Float32Array of length 768"

**Cause**: Ollama not running or embeddinggemma:latest  not installed

**Fix**:
```bash
# Start Ollama
ollama serve

# Install model
ollama pull embeddinggemma:latest 

# Verify
ollama list | grep embeddinggemma:latest 
```

---

### Issue: Search takes >100ms

**Possible Causes**:
1. Vectors not normalized (using slower cosine similarity)
2. Cache not working (loading from database each time)
3. Large collection (>2000 videos)

**Debug**:
```javascript
// Check normalization
const embedding = await EmbeddingService.generateEmbedding('test');
EmbeddingService.checkNormalization(embedding); // Should be true

// Check cache
console.log('Cache size:', embeddingCache.size); // In Service Worker context

// Check collection size
const videos = await db.getAll('videoEntries');
console.log('Total videos:', videos.length);
console.log('With embeddings:', videos.filter(v => v.embedding).length);
```

---

### Issue: "No embeddings found" when searching

**Possible Causes**:
1. Videos saved before embedding feature (need backfill)
2. All videos saved while Ollama offline
3. Embeddings not persisted correctly

**Fix**:
```bash
# Run backfill script
npm run backfill-embeddings

# Or manually regenerate embeddings for all videos with summaries
```

---

## Success Summary

Feature is fully functional when:

- ✅ Videos save with embeddings (768 dimensions)
- ✅ embeddinggemma:latest  returns normalized vectors
- ✅ Semantic search finds relevant videos
- ✅ Search completes in <100ms for 1000 videos
- ✅ Backfill script works for existing videos
- ✅ Graceful degradation when Ollama offline
- ✅ All integration tests pass
- ✅ Performance targets met

**Next Step**: Phase 8 - Build conversational chat interface using `EmbeddingStore.findSimilar()` for context retrieval

---

## Quick Reference

**Ollama API**:
```bash
# Generate embedding
curl http://127.0.0.1:11434/api/embeddings \
  -d '{"model": "embeddinggemma:latest ", "prompt": "your text here"}'
```

**IndexedDB Inspection**:
```javascript
// Open database
const db = await indexedDB.open('YouTubeCollections', 3);

// Get all videos
const tx = db.transaction('videoEntries', 'readonly');
const videos = await tx.objectStore('videoEntries').getAll();

// Check embeddings
videos.forEach(v => {
  console.log(`${v.title}: ${v.embedding ? '✓' : '✗'}`);
});
```

**Performance Check**:
```javascript
// Test search speed
const start = performance.now();
const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
console.log(`Search: ${(performance.now() - start).toFixed(1)}ms`);
```

---

**End of Quickstart**
