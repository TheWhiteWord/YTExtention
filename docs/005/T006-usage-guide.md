# T006 Quick Reference: Using the Embedding Field

## Basic Usage

### Creating a Video Entry with Embedding

```javascript
import { VideoEntryRepository } from './models/VideoEntryRepository.js';

const repo = new VideoEntryRepository();

// Generate embedding (will be done by EmbeddingService in T004)
const embedding = new Float32Array(768);
// ... populate embedding with actual values ...

// Create video entry with embedding
await repo.create({
  youtubeId: 'abc123',
  title: 'My Video',
  url: 'https://youtube.com/watch?v=abc123',
  aiInsights: {
    summary: 'Video summary here'
  },
  embedding: embedding  // NEW: Add embedding field
});
```

### Creating a Video Entry WITHOUT Embedding

```javascript
// Embedding field is optional (defaults to null)
await repo.create({
  youtubeId: 'xyz789',
  title: 'Another Video',
  url: 'https://youtube.com/watch?v=xyz789',
  // embedding field omitted - will be null
});
```

### Updating a Video Entry with Embedding

```javascript
// Add embedding to existing video
await repo.update(videoEntryId, {
  embedding: embedding  // Add or update embedding
});

// Update keeps existing embedding if not provided
await repo.update(videoEntryId, {
  title: 'Updated Title'
  // embedding not changed
});
```

### Retrieving Videos with Embeddings

```javascript
// Get all videos (embeddings included if present)
const allVideos = await repo.getAll();

// Filter videos that have embeddings
const videosWithEmbeddings = allVideos.filter(v => v.embedding !== null);

// Get specific video by ID (embedding included)
const video = await repo.findById(videoEntryId);
if (video.embedding) {
  console.log('Video has 768-dimensional embedding');
}
```

## Validation

The `_validateEmbedding()` method automatically validates embeddings on create/update:

```javascript
// ✅ Valid: null or undefined
embedding: null

// ✅ Valid: Float32Array with 768 dimensions
embedding: new Float32Array(768)

// ❌ Invalid: Wrong type
embedding: [0, 1, 2, ...]  // Array instead of Float32Array
// Error: "Embedding must be Float32Array or null"

// ❌ Invalid: Wrong dimensions
embedding: new Float32Array(512)  // Not 768
// Error: "Embedding must be 768 dimensions, got 512"

// ❌ Invalid: NaN or Infinity values
embedding[100] = NaN
// Error: "Invalid embedding value at index 100: NaN"
```

## Storage Format

- **Type**: Float32Array
- **Dimensions**: 768 (embeddinggemma:latest model output)
- **Size**: 3,072 bytes (768 × 4 bytes per float)
- **Database**: Stored directly in IndexedDB (natively supported)
- **Default**: null (for videos without embeddings)

## Integration with Phase 7 Services

### With EmbeddingService (T004)

```javascript
import { EmbeddingService } from '../services/EmbeddingService.js';
import { VideoEntryRepository } from './models/VideoEntryRepository.js';

// Generate embedding from summary
const summary = 'Video about Python decorators...';
const embedding = await EmbeddingService.generateEmbedding(summary);

// Save video with embedding
const repo = new VideoEntryRepository();
await repo.create({
  // ... video fields ...
  embedding: embedding  // Auto-validated
});
```

### With AICoordinator (T007)

```javascript
// AICoordinator will automatically:
// 1. Generate summary
// 2. Generate embedding from summary
// 3. Store both in VideoEntry

const results = await AICoordinator.processVideo(videoData, progressCallback);
// results.aiInsights.embedding will be Float32Array[768] or null
```

### With EmbeddingStore (T005)

```javascript
import { EmbeddingStore } from '../services/EmbeddingStore.js';

// Search for similar videos by embedding
const queryEmbedding = new Float32Array(768);
// ... populate query embedding ...

const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
// Results include videos with embeddings and similarity scores
```

## Common Patterns

### Check if Video Has Embedding

```javascript
if (video.embedding && video.embedding.length === 768) {
  console.log('Video has valid embedding');
}
```

### Count Videos with Embeddings

```javascript
const videos = await repo.getAll();
const embeddedCount = videos.filter(v => v.embedding !== null).length;
console.log(`${embeddedCount}/${videos.length} videos have embeddings`);
```

### Backfill Script Pattern (T009)

```javascript
// Find videos needing embeddings
const videos = await repo.getAll();
const needsEmbedding = videos.filter(v => 
  v.aiInsights?.summary && !v.embedding
);

// Generate and save embeddings
for (const video of needsEmbedding) {
  const embedding = await EmbeddingService.generateEmbedding(video.aiInsights.summary);
  if (embedding) {
    await repo.update(video.videoEntryId, { embedding });
  }
}
```

## Performance Considerations

- **Validation**: ~1ms per embedding (768 iterations to check finite values)
- **Storage**: +3 KB per video with embedding
- **Retrieval**: Float32Array preserved (no deserialization overhead)
- **Memory**: 768 × 4 bytes = 3,072 bytes per embedding in memory

## Troubleshooting

### Error: "Embedding must be Float32Array or null"

**Cause**: Passed a regular Array instead of Float32Array  
**Fix**: Convert to Float32Array:
```javascript
const embedding = new Float32Array(arrayOfNumbers);
```

### Error: "Embedding must be 768 dimensions"

**Cause**: Wrong embedding size (not from embeddinggemma:latest)  
**Fix**: Use embeddinggemma:latest model which outputs 768 dimensions

### Error: "Invalid embedding value at index X"

**Cause**: Embedding contains NaN or Infinity  
**Fix**: Check embedding generation logic, ensure finite values

### Embedding Not Persisting

**Cause**: IndexedDB transaction failed  
**Fix**: Check browser console for errors, verify database is open

## Browser Testing

To verify in Chrome DevTools:

1. Open DevTools → Application → IndexedDB
2. Navigate to: YouTubeCollections → videoEntries
3. Find a video entry
4. Look for `embedding` field:
   - Should be `Float32Array` type
   - Should show length: 768
   - Should have numeric values

## Notes

- Embedding field is validated on both create and update operations
- Null embeddings are valid (videos without AI processing)
- Float32Array is natively supported by IndexedDB (no serialization)
- Database version remains v3 (no migration needed)
- Field can be added/updated independently of other fields

---

**For more details**: See `docs/T006-implementation-summary.md`
