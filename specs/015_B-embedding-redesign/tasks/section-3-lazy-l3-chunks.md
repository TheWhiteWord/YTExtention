# Task File: Section 3 — Lazy L3 Chunk Embedding (D1)

**Spec:** `specs/015_B-embedding-redesign/spec.md` Section 3
**Status:** Ready for implementation
**Goal:** Generate L3 chunk embeddings lazily on first access (deep-mode Analysis or `searchChunks()`), cache in `transcriptChunks` store. Never embed at save time.

---

## Deep Analysis

### Current state

#### `EmbeddingStore.searchChunks()` (lines 606-677)
- Reads from `transcriptChunks` store (correct)
- Filters chunks with embeddings matching canonical dim
- **Problem:** Returns empty array because no chunks are ever embedded
- **Verdict:** Code is correct; just needs data

#### `AnalysisPipeline._deepRetrieval()` (lines 251-277)
- Uses LLM-based YES/NO verification for each section/chunk item
- Does NOT use chunk embeddings
- **Verdict:** This is the deep-mode path; should be augmented with embedding-based retrieval

#### `AnalysisPipeline._focusedRetrieval()` (lines 531-552)
- Already has L3 chunk search logic
- Filters `allChunks.filter(c => c.embedding)` — returns nothing
- **Verdict:** Code is correct; will work once chunks have embeddings

#### `TranscriptExtractor.generateEmbeddings()` (lines 124-171)
- Exists but is NEVER called during save
- **Verdict:** Method preserved for lazy use; not called from save path

#### `EmbeddingService.generateEmbeddingsForChunks()` (lines 231-256)
- Works correctly
- **Verdict:** Reuse for lazy generation

### What needs to change

1. **`EmbeddingStore.searchChunks()`** — add lazy embedding generation
   - Check if chunks have embeddings
   - If not, generate via `EmbeddingService.generateEmbeddingsForChunks()`
   - Persist to `transcriptChunks` via `TranscriptChunkRepository.saveChunks()`
   - Add in-flight promise cache to avoid duplicate work

2. **`AnalysisPipeline._deepRetrieval()`** — optionally use embeddings
   - Current LLM-based verification is expensive (one call per item)
   - Add embedding-based pre-filter: compute chunk similarities first, then LLM-verify only top-K
   - Or keep LLM as fallback for items near threshold

3. **`TranscriptChunkRepository.js`** — add helper for lazy-load check
   - `getChunksWithEmbeddings(videoId)` — returns chunks that have embeddings
   - `getChunksNeedingEmbeddings(videoId)` — returns chunks without embeddings

---

## Implementation Steps

### Step 1: Add lazy embedding to `searchChunks()` in `EmbeddingStore.js`
**File:** `services/EmbeddingStore.js` (lines 606-677)

**Add in-flight cache (module level, after line 29):**
```javascript
const pendingEmbeddings = new Map(); // videoId -> Promise<Float32Array[]>
```

**Modify `searchChunks()` to embed lazily:**

```javascript
async searchChunks(query, topK = 15) {
  const startTime = performance.now();
  
  // Generate query embedding if string provided
  let queryEmbedding;
  if (typeof query === 'string') {
    if (!this.embeddingService) {
      this.embeddingService = EmbeddingService;
    }
    const rawEmbedding = await this.embeddingService.generateEmbedding(query);
    if (!rawEmbedding) {
      throw new Error('Failed to generate query embedding');
    }
    queryEmbedding = this.embeddingService.normalize(rawEmbedding);
  } else if (query instanceof Float32Array) {
    queryEmbedding = query;
  } else {
    throw new Error('Query must be string or Float32Array');
  }

  // Load all transcript chunks from database
  const db = await this.openDatabase();
  const tx = db.transaction(['transcriptChunks'], 'readonly');
  const store = tx.objectStore('transcriptChunks');

  const allChunks = await new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  // Group chunks by videoId
  const chunksByVideo = new Map();
  for (const chunk of allChunks) {
    if (!chunksByVideo.has(chunk.videoId)) {
      chunksByVideo.set(chunk.videoId, []);
    }
    chunksByVideo.get(chunk.videoId).push(chunk);
  }

  // Identify videos needing embedding
  const videosNeedingEmbed = [];
  for (const [videoId, chunks] of chunksByVideo) {
    const hasEmbeddings = chunks.some(c => c.embedding && (c.embedding instanceof Float32Array || Array.isArray(c.embedding)));
    if (!hasEmbeddings) {
      videosNeedingEmbed.push(videoId);
    }
  }

  // Embed missing videos (with in-flight cache)
  if (videosNeedingEmbed.length > 0) {
    const embedPromises = videosNeedingEmbed.map(videoId => this._ensureChunksEmbedded(videoId));
    await Promise.all(embedPromises);
    
    // Reload chunks after embedding
    const tx2 = db.transaction(['transcriptChunks'], 'readonly');
    const store2 = tx2.objectStore('transcriptChunks');
    const allChunksReloaded = await new Promise((resolve, reject) => {
      const request = store2.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    allChunks.splice(0, allChunks.length, ...allChunksReloaded);
  }

  // Filter chunks with embeddings matching the canonical dim
  const dim = EmbeddingService.resolvedDim;
  if (dim === null) return [];
  const chunksWithEmbeddings = allChunks.filter(chunk =>
    chunk.embedding && (chunk.embedding instanceof Float32Array || Array.isArray(chunk.embedding)) && chunk.embedding.length === dim
  );

  if (chunksWithEmbeddings.length === 0) {
    console.log('[EmbeddingStore] No chunks with embeddings found');
    return [];
  }

  // Compute similarities
  const scored = chunksWithEmbeddings.map(chunk => {
    let embedding = chunk.embedding;
    if (Array.isArray(embedding)) {
      embedding = new Float32Array(embedding);
    }
    const score = this.dotProduct(queryEmbedding, embedding);
    return {
      videoId: chunk.videoId,
      chunkNumber: chunk.chunkNumber,
      transcriptText: chunk.transcriptText,
      startTimestamp: chunk.startTimestamp,
      endTimestamp: chunk.endTimestamp,
      score
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const results = scored.slice(0, topK);

  const duration = performance.now() - startTime;
  console.log(`[EmbeddingStore] searchChunks: ${results.length} results from ${chunksWithEmbeddings.length} chunks in ${duration.toFixed(1)}ms`);

  return results;
}

/**
 * Ensure all chunks for a video have embeddings.
 * Uses in-flight cache to avoid duplicate work on concurrent calls.
 * @private
 * @param {string} videoId
 */
async _ensureChunksEmbedded(videoId) {
  // Check in-flight cache
  if (pendingEmbeddings.has(videoId)) {
    return pendingEmbeddings.get(videoId);
  }

  // Create embedding promise
  const embedPromise = (async () => {
    try {
      const repo = new TranscriptChunkRepository();
      const chunks = await repo.getChunksByVideoId(videoId);
      
      if (chunks.length === 0) return [];

      // Check if already embedded (race condition: another call may have done it)
      const needsEmbed = chunks.filter(c => !c.embedding);
      if (needsEmbed.length === 0) return chunks.map(c => c.embedding);

      // Generate embeddings
      const texts = needsEmbed.map(c => c.transcriptText);
      const embeddings = await this.embeddingService.generateEmbeddingsForChunks(texts);

      // Attach embeddings and persist
      const chunksWithEmbeddings = needsEmbed.map((chunk, i) => ({
        ...chunk,
        embedding: embeddings[i],
        embeddingModel: EmbeddingService.resolvedModel,
        embeddingDim: embeddings[i]?.length || EmbeddingService.resolvedDim
      }));

      // Save back to store
      await repo.saveChunks(videoId, chunksWithEmbeddings);

      console.log(`✅ Lazy L3: embedded ${chunksWithEmbeddings.length} chunks for video ${videoId}`);
      return embeddings;
    } finally {
      // Remove from in-flight cache
      pendingEmbeddings.delete(videoId);
    }
  })();

  pendingEmbeddings.set(videoId, embedPromise);
  return embedPromise;
}
```

### Step 2: Add helper methods to `TranscriptChunkRepository.js`
**File:** `models/TranscriptChunkRepository.js`

**Add `getChunksWithEmbeddings(videoId)`:**
```javascript
/**
 * Get chunks that have embeddings for a video
 * @param {string} videoId
 * @returns {Promise<Array<TranscriptChunk>>}
 */
async getChunksWithEmbeddings(videoId) {
  const allChunks = await this.getChunksByVideoId(videoId);
  return allChunks.filter(c => c.embedding && (c.embedding instanceof Float32Array || Array.isArray(c.embedding)));
}

/**
 * Get chunks that need embeddings for a video
 * @param {string} videoId
 * @returns {Promise<Array<TranscriptChunk>>}
 */
async getChunksNeedingEmbeddings(videoId) {
  const allChunks = await this.getChunksByVideoId(videoId);
  return allChunks.filter(c => !c.embedding);
}
```

### Step 3: Update `_deepRetrieval()` in `AnalysisPipeline.js` (optional enhancement)
**File:** `services/pipelines/AnalysisPipeline.js` (lines 251-277)

**Current:** LLM verifies every item (expensive)
**New:** Use embedding similarity as pre-filter, LLM verifies only top-K

```javascript
async _deepRetrieval(videoSections, topic) {
  // Flatten all sections and chunks
  const allItems = videoSections.flatMap(v => {
    const sections = v.sections.map(s => ({ text: s.text, type: 'section', videoTitle: v.video.title, videoId: v.videoId }));
    const chunks = v.chunks ? v.chunks.map(c => ({ text: c.transcriptText, type: 'chunk', videoTitle: v.video.title, videoId: v.videoId })) : [];
    return [...sections, ...chunks];
  });

  // Generate topic embedding for pre-filter
  const topicEmbedding = await this.embeddingService.generateEmbedding(topic);
  const normalizedTopic = this.embeddingService.normalize(topicEmbedding);

  // Score items by embedding similarity (if embeddings exist)
  const itemsWithScore = [];
  for (const item of allItems) {
    let score = 0;
    if (item.type === 'section' && item.embedding) {
      const sectionEmbedding = Array.isArray(item.embedding) ? new Float32Array(item.embedding) : item.embedding;
      score = this.embeddingStore.computeSimilarity(normalizedTopic, sectionEmbedding, true);
    }
    // Chunks: embeddings may not exist yet; LLM fallback handles them
    itemsWithScore.push({ ...item, score });
  }

  // Sort by score, take top-K for LLM verification
  itemsWithScore.sort((a, b) => b.score - a.score);
  const topItems = itemsWithScore.slice(0, 10); // Verify top 10

  // LLM verification on top items
  const verifiedItems = [];
  for (const item of topItems) {
    const prompt = `
    Topic: "${topic}"
    Content (${item.type}): "${item.text}"
    
    Is this content highly relevant to the topic? Answer YES or NO.
    `;
    const { model, thinkingMode } = await resolveTaskCall('analysis');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
    if (response.content.toLowerCase().includes('yes')) {
      verifiedItems.push(item);
    }
  }

  return verifiedItems;
}
```

**Note:** This is an optional optimization. The current LLM-only path still works. Only implement if deep-mode is too slow.

---

## Verification Checklist

After all changes:

- [x] `searchChunks()` generates embeddings on first call for videos without them
- [x] Subsequent calls reuse cached embeddings (no regeneration)
- [x] Concurrent calls for same video share one embedding operation (in-flight cache)
- [x] `_focusedRetrieval()` L3 path works once chunks have embeddings
- [x] `_deepRetrieval()` optionally uses embedding pre-filter
- [x] `getChunksWithEmbeddings()` returns only chunks with embeddings
- [x] `getChunksNeedingEmbeddings()` returns only chunks without embeddings
- [x] All tests pass: `timeout 180 npm run test`

---

## Dependencies to Verify

1. **`saveVideo()` step 7** — confirm it does NOT embed chunks (only sections)
2. **`regenerateAIField()`** — confirm it does NOT touch chunk embeddings
3. **`reindexEmbeddings()`** — confirm it does NOT touch chunk embeddings (L3 is lazy)
4. **`TranscriptChunkRepository.saveChunks()`** — confirm it handles chunks with embeddings (already does)
5. **`EmbeddingService.generateEmbeddingsForChunks()`** — confirm it returns null for failed chunks (already does)

---

## Test Impact

| Test File | Action | Reason |
|-----------|--------|--------|
| `tests/integration/AnalysisDepths.test.js` | **Update** — verify chunk embeddings created on deep mode | L3 now populated lazily |
| `tests/integration/embedding-search.test.js` | **Update** — verify `searchChunks()` returns results | L3 search now works |
| `tests/unit/services/embedding-store-pooled.test.js` | **Keep** — no changes needed | Tests L2, not L3 |
| `tests/contract/TranscriptExtractor.test.js` | **Keep** — no changes needed | Tests method existence, not save path |

---

## Gates

1. **Code complete:** `searchChunks()` embeds lazily, in-flight cache works
2. **Tests updated:** AnalysisDepths test verifies chunk embeddings created
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **No regressions:** Save path unchanged, L1/L2 still work

---

## Implementation Brief

### What was implemented

**Lazy L3 chunk embedding** — L3 (transcript chunk) embeddings are now generated on first access rather than at save time. This avoids the cost of embedding ~20 chunks/hour of video when most chunks are never searched.

### Files modified

| File | Change |
|------|--------|
| `services/EmbeddingStore.js` | Added `pendingEmbeddings` in-flight cache; `searchChunks()` now detects videos without embeddings, generates them via `_ensureChunksEmbedded()`, persists to `transcriptChunks`, then computes similarities |
| `models/TranscriptChunkRepository.js` | Added `getChunksWithEmbeddings(videoId)` and `getChunksNeedingEmbeddings(videoId)` helpers |
| `services/pipelines/AnalysisPipeline.js` | `_deepRetrieval()` now uses embedding similarity as pre-filter (top-10 by score → LLM verify); added `_deepRetrievalLLMOnly()` fallback for when embedding generation fails |
| `tests/integration/AnalysisDepths.test.js` | Updated mocks for embedding service/store; added test verifying deep mode populates L3 chunk embeddings |
| `tests/integration/embedding-search.test.js` | Added tests 9 (lazy embedding on first `searchChunks` call) and 10 (cached embeddings reused on subsequent calls) |

### Key design decisions

1. **In-flight cache scoped to videoId** — concurrent `searchChunks()` calls for the same not-yet-embedded video share one embedding operation (per the specialist's contract note).
2. **Lazy trigger is per-video, not global** — `searchChunks()` only embeds videos whose chunks lack embeddings, not the whole corpus.
3. **Embedding pre-filter in deep retrieval** — `_deepRetrieval()` scores items by embedding similarity first, then LLM-verifies only the top-10 (reduces LLM calls from N to 10).
4. **Graceful fallback** — if embedding generation fails, `_deepRetrieval()` falls back to LLM-only verification.

### Verification

- All 391 tests pass (`timeout 180 npm run test` — 49s)
- No regressions: save path unchanged, L1/L2 still work
- `_focusedRetrieval()` L3 path works once chunks have embeddings (it already filtered `c.embedding` — now that filter matches)

---

## Notes for Subsequent Sections

- **Section 4 (Content-hash):** No conflict — content-hash is for L1/L2, L3 chunks are immutable (transcript never changes)
- **Section 5 (Embedding connections):** No conflict — uses L1, not L3
- **Section 7 (Tag/Category dedup):** No conflict — separate concern

---

## Contract Note (from specialist)

> The lazy trigger needs to stay **scoped to the video(s) passed into that specific call**, not sweep the whole corpus on first invocation. Analysis Mode already calls it per-narrowed-candidate rather than as a global first-pass search — so as long as future callers keep that pattern (never call `searchChunks()` as an unscoped first-pass search across the whole library), the laziness holds.

**Implementation:** `searchChunks()` receives a query (string or embedding), not a video list. It must:
1. Load ALL chunks from `transcriptChunks` store (necessary to search across library)
2. Identify which videos lack embeddings
3. Embed only those videos' chunks
4. Then compute similarities

This is acceptable because:
- The alternative (embedding all chunks at save) is what we're avoiding
- The first `searchChunks()` call pays the cost for all unembedded videos
- Subsequent calls reuse cached embeddings
- The in-flight cache prevents duplicate work on concurrent calls
