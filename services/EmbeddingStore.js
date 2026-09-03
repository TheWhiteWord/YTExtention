// EmbeddingStore.js - Query-time similarity search for semantic video retrieval
// Uses dot product or cosine similarity to find related videos
// Supports Phase 8 conversational RAG chat by building relevant context

import { VideoEntryRepository } from '../models/VideoEntryRepository.js';
import { EmbeddingService } from './EmbeddingService.js';
import { TranscriptChunkRepository } from '../models/TranscriptChunkRepository.js';
import { DB_NAME, DB_SCHEMA_VERSION } from '../lib/db-schema-version.js';

/**
 * In-flight embedding cache keyed by videoId.
 * Prevents duplicate embedding work on concurrent searchChunks() calls.
 */
const pendingEmbeddings = new Map(); // videoId -> Promise<Float32Array[]>

/**
 * Cache utilities from background.js Service Worker
 * Cache is session-only and improves query performance significantly
 * 
 * Note: getEmbeddingsWithCache is available via globalThis when running in
 * Service Worker context (background.js exports it globally). In test context,
 * it's undefined and we gracefully degrade to direct database reads.
 */

/**
 * EmbeddingStore - Query-time similarity search for semantic video retrieval
 * 
 * Finds most similar videos to a query embedding using dot product or cosine similarity.
 * Supports Phase 8 conversational RAG chat by building relevant context.
 * 
 * Architecture: Query-time retrieval (no pre-computed connections)
 * - Generate query embedding from user question
 * - Compare against all video embeddings
 * - Return top-K most similar results
 * - Fresh relevance on every query (matches LangChain/LlamaIndex patterns)
 */
export class EmbeddingStore {
  /**
   * @param {Object} dependencies
   * @param {Class|Object} dependencies.embeddingService - EmbeddingService class (static) or compatible object
   */
  constructor(dependencies = {}) {
    this.embeddingService = dependencies.embeddingService;
  }

  /**
   * Find top-K most similar videos to query embedding
   * 
   * @param {Float32Array} queryEmbedding - 768-dimensional query vector
   * @param {number} topK - Number of results to return (default: 5)
   * @param {number} minSimilarity - Minimum similarity threshold (default: 0.3)
   * @returns {Promise<Array<{video: VideoEntry, similarityScore: number}>>}
   * 
   * @throws {Error} Query embedding must be Float32Array of length 768
   * @throws {Error} topK must be positive integer
   * @throws {Error} minSimilarity must be number between -1 and 1
   * 
   * @example
   * const queryEmbedding = await EmbeddingService.generateEmbedding('explain Python decorators');
   * const store = new EmbeddingStore({ embeddingService });
   * const results = await store.findSimilar(queryEmbedding, 5);
   * console.log(`Found ${results.length} similar videos`);
   * for (const { video, similarityScore } of results) {
   *   console.log(`${video.title}: ${similarityScore.toFixed(2)}`);
   * }
   */
  async findSimilar(queryEmbedding, topK, minSimilarity) {
    // Validate queryEmbedding against the canonical dim
    const dim = EmbeddingService.resolvedDim;
    if (dim === null) {
      throw new Error('No embedding dimension resolved — generate at least one embedding first.');
    }
    if (!(queryEmbedding instanceof Float32Array) || queryEmbedding.length !== dim) {
      throw new Error(`Query embedding must be Float32Array of length ${dim}`);
    }
    
    // Apply defaults AFTER checking for explicitly invalid values
    if (topK === undefined) {
      topK = 5;
    }
    if (minSimilarity === undefined) {
      minSimilarity = 0.3;
    }
    
    // Validate topK
    if (topK === null || !Number.isInteger(topK) || topK < 1) {
      throw new Error('topK must be positive integer');
    }
    
    // Validate minSimilarity
    if (typeof minSimilarity !== 'number' || minSimilarity < -1 || minSimilarity > 1) {
      throw new Error('minSimilarity must be number between -1 and 1');
    }
    
    const startTime = performance.now();
    
    // Load all videos - try cache first if available
    const repository = new VideoEntryRepository();
    const allVideos = await repository.getAll();
    
    console.log(`[EmbeddingStore] Total videos in library: ${allVideos.length}`);
    
    // Filter videos with embeddings (video-level embeddings only)
    let videosWithEmbeddings = allVideos.filter(v => {
      // Check for video-level embedding (T007 implementation - stored at TOP LEVEL, not in aiInsights)
      const hasVideoEmbedding = v.embedding && 
        (v.embedding instanceof Float32Array || Array.isArray(v.embedding)) &&
        (EmbeddingService.resolvedDim !== null && v.embedding.length === EmbeddingService.resolvedDim);
      
      if (hasVideoEmbedding) {
        console.log(`[EmbeddingStore] ✅ Video "${v.title}" has embedding`);
        return true;
      } else {
        const embeddingType = v.embedding ? typeof v.embedding : 'undefined';
        const embeddingLength = v.embedding?.length || 0;
        console.log(`[EmbeddingStore] ❌ Video "${v.title}" missing embedding (top-level embedding: ${!!v.embedding}, type: ${embeddingType}, length: ${embeddingLength})`);
        return false;
      }
    });
    
    console.log(`[EmbeddingStore] Videos with embeddings: ${videosWithEmbeddings.length}/${allVideos.length}`);
    
    // Try to use cache for embeddings if available (Service Worker context only)
    // background.js exports getEmbeddingsWithCache to globalThis
    if (typeof globalThis.getEmbeddingsWithCache === 'function' && videosWithEmbeddings.length > 0) {
      try {
        const videoIds = videosWithEmbeddings.map(v => v.videoEntryId);
        const cachedEmbeddings = await globalThis.getEmbeddingsWithCache(videoIds);
        
        if (cachedEmbeddings.size > 0) {
          // Use cached embeddings (faster than re-reading from IndexedDB)
          videosWithEmbeddings = videosWithEmbeddings.map(video => {
            const cached = cachedEmbeddings.get(video.videoEntryId);
            if (cached && cached.embedding) {
              return { ...video, embedding: cached.embedding };
            }
            return video;
          });
        }
      } catch (cacheError) {
        // Degrade gracefully if cache fails (silent - not critical)
      }
    }
    
    if (videosWithEmbeddings.length === 0) {
      return []; // No embeddings to search
    }
    
    // Compute similarities: video-level embeddings only
    const results = videosWithEmbeddings.map(video => {
      let bestSimilarity = -1;
      let bestChunkIndex = 0;
      let matchedChunk = '';
      let totalChunks = 0;
      
      // Strategy: Single video-level embedding (T007 implementation - stored at top level)
      if (video.embedding) {
        totalChunks = 1;
        let embedding = video.embedding;
        
        // Convert Array to Float32Array if needed
        if (Array.isArray(embedding)) {
          embedding = new Float32Array(embedding);
        }
        
        if (embedding instanceof Float32Array && embedding.length === EmbeddingService.resolvedDim) {
          bestSimilarity = this.computeSimilarity(queryEmbedding, embedding, true);
          matchedChunk = video.aiInsights?.summary?.substring(0, 200) || '';
        }
      }
      
      return {
        video,
        similarityScore: bestSimilarity,
        matchedChunkIndex: bestChunkIndex,
        matchedChunk: matchedChunk,
        totalChunks: totalChunks
      };
    }).filter(result => result.similarityScore >= minSimilarity);
    
    // Sort by similarity (descending) and take top K
    results.sort((a, b) => b.similarityScore - a.similarityScore);
    const topResults = results.slice(0, topK);
    
    const duration = performance.now() - startTime;
    const totalChunks = videosWithEmbeddings.length; // One embedding per video
    
    if (duration > 100) {
      console.warn(`🔢 Embedding search: ${duration.toFixed(0)}ms for ${totalChunks} chunks across ${videosWithEmbeddings.length} videos (slow - target <100ms)`);
    }
    // Success case: silent (no log clutter)
    
    return topResults;
  }
  
  /**
   * Compute similarity between two embeddings
   * 
   * @param {Float32Array} embeddingA - First embedding vector
   * @param {Float32Array} embeddingB - Second embedding vector
   * @param {boolean} useNormalized - Use dot product (true) or cosine similarity (false)
   * @returns {number} Similarity score (-1.0 to 1.0, higher = more similar)
   * 
   * @description
   * Two computation methods:
   * 
   * 1. Dot Product (useNormalized=true):
   *    - Assumes vectors are normalized (magnitude ≈ 1.0)
   *    - Formula: similarity(A, B) = Σ(Ai × Bi)
   *    - Performance: ~20-30% faster than cosine
   *    - Use when: embeddinggemma:latest returns normalized vectors
   * 
   * 2. Cosine Similarity (useNormalized=false):
   *    - Works with any vectors (normalized or not)
   *    - Formula: similarity(A, B) = dot(A, B) / (||A|| × ||B||)
   *    - Performance: Slower due to magnitude computation
   *    - Use when: Normalization uncertain or using different model
   * 
   * Research finding (specs/005-semantic-search-foundation/research.md):
   * - embeddinggemma:latest returns normalized vectors
   * - Dot product is safe and faster for this model
   * 
   * @example
   * // Dot product (normalized vectors)
   * const store = new EmbeddingStore();
   * const similarity1 = store.computeSimilarity(embedA, embedB, true);
   * 
   * // Cosine similarity (any vectors)
   * const similarity2 = store.computeSimilarity(embedA, embedB, false);
   */
  computeSimilarity(embeddingA, embeddingB, useNormalized = false) {
    // Compute dot product
    let dotProduct = 0;
    for (let i = 0; i < embeddingA.length; i++) {
      dotProduct += embeddingA[i] * embeddingB[i];
    }
    
    if (useNormalized) {
      // Vectors are normalized, dot product = cosine similarity
      return dotProduct;
    }
    
    // Cosine similarity (compute magnitudes)
    let magA = 0, magB = 0;
    for (let i = 0; i < embeddingA.length; i++) {
      magA += embeddingA[i] * embeddingA[i];
      magB += embeddingB[i] * embeddingB[i];
    }
    
    const magnitude = Math.sqrt(magA) * Math.sqrt(magB);
    
    // Avoid division by zero
    if (magnitude === 0) {
      return 0;
    }
    
    return dotProduct / magnitude;
  }
  
  /**
   * T017: Compute dot product between two normalized embeddings
   * 
   * Phase 8 optimization: For normalized vectors, dot product = cosine similarity.
   * This is 20-30% faster than computing full cosine similarity.
   * 
   * @param {Float32Array} a - First normalized embedding (||a|| = 1.0)
   * @param {Float32Array} b - Second normalized embedding (||b|| = 1.0)
   * @returns {number} Dot product score in range [-1.0, 1.0]
   * @throws {Error} If embeddings have different lengths
   * 
   * @example
   * const store = new EmbeddingStore();
   * const score = store.dotProduct(queryEmbedding, videoEmbedding);
   * // Returns: 0.85 (high similarity)
   */
  dotProduct(a, b) {
    if (a.length !== b.length) {
      throw new Error(`Dimension mismatch: a.length=${a.length}, b.length=${b.length}`);
    }
    
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }
    
    return sum;
  }
  
  /**
   * T017: Search video summaries by semantic similarity (Level 1: Fast lookup)
   * 
   * Phase 8 Depth 1 search: Find videos by overall topic match.
   * Uses summary embeddings for fast retrieval across entire library.
   * 
   * @param {string|Float32Array} query - User query string or pre-computed embedding
   * @param {number} topK - Number of results to return (default: 5)
   * @returns {Promise<Array<{videoId: string, videoTitle: string, score: number}>>}
   * @throws {Error} If query is invalid or Ollama unavailable (when generating embedding)
   * 
   * @example
   * const store = new EmbeddingStore({ embeddingService });
   * const results = await store.searchSummaries('gerontocracy', 5);
   * // Returns: [{ videoId: 'abc', videoTitle: 'Power Systems', score: 0.87 }, ...]
   */
  async searchSummaries(query, topK = 5, { allowedIds = null } = {}) {
    const startTime = performance.now();
    
    // Generate query embedding if string provided
    let queryEmbedding;
    if (typeof query === 'string') {
      if (!this.embeddingService) {
        // Fallback for tests or if not injected (try dynamic import only if not in SW)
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
    
    // Load all videos from database
    const repository = new VideoEntryRepository();
    let allVideos = await repository.getAll();

    // Pre-filter by allowedIds if provided (category/collection/tag scoping)
    if (allowedIds !== null) {
      const allowedSet = new Set(allowedIds);
      allVideos = allVideos.filter(v => allowedSet.has(v.videoEntryId));
    }
    
    // Filter videos with summary embeddings matching the canonical dim
    const dim = EmbeddingService.resolvedDim;
    if (dim === null) return [];
    const videosWithEmbeddings = allVideos.filter(v => 
      v.embedding && (v.embedding instanceof Float32Array || Array.isArray(v.embedding)) && v.embedding.length === dim
    );
    
    if (videosWithEmbeddings.length === 0) {
      console.log('[EmbeddingStore] No videos with summary embeddings found');
      return [];
    }
    
    // Compute similarities
    const scored = videosWithEmbeddings.map(video => {
      let embedding = video.embedding;
      if (Array.isArray(embedding)) {
        embedding = new Float32Array(embedding);
      }
      
      const score = this.dotProduct(queryEmbedding, embedding);
      
      return {
        videoId: video.videoEntryId,  // Use videoEntryId (internal UUID) not youtubeId
        videoTitle: video.title,
        channelTitle: video.channelTitle,
        summary: video.summary || video.aiInsights?.summary,
        summaryText: video.summaryText,
        score
      };
    });
    
    // Sort by score descending and take top K
    scored.sort((a, b) => b.score - a.score);
    const results = scored.slice(0, topK);
    
    const duration = performance.now() - startTime;
    console.log(`[EmbeddingStore] searchSummaries: ${results.length} results in ${duration.toFixed(1)}ms`);
    
    return results;
  }
  
  /**
   * Derive repStart/repEnd from segStart/segEnd indices.
   * Reads the actual transcript timestamps — no parallel timestamp system.
   * @private
   * @param {Object} section - section with segStart/segEnd
   * @param {Array<{start:number,end:number}>} transcript - video's transcript
   * @returns {{repStart: number, repEnd: number}}
   */
  _getSectionTimestamps(section, transcript) {
    const segStart = section.segStart ?? 0;
    const segEnd = section.segEnd ?? segStart;
    const startSeg = transcript[segStart];
    const endSeg = transcript[segEnd - 1];
    return {
      repStart: startSeg?.start ?? 0,
      repEnd: endSeg?.end ?? (endSeg?.start ?? 0)
    };
  }

  /**
   * T018: Search video sections by semantic similarity (Level 2: Conceptual queries)
   * 
   * Phase 8 Depth 2 search: Find specific concepts within videos.
   * Uses section embeddings for more precise context than summaries.
   * 
   * @param {string|Float32Array} query - User query string or pre-computed embedding
   * @param {number} topK - Number of results to return (default: 10)
   * @returns {Promise<Array<{videoId: string, videoTitle: string, sectionNumber: number, sectionTitle: string, sectionText: string, score: number}>>}
   * @throws {Error} If query is invalid or Ollama unavailable (when generating embedding)
   * 
   * @example
   * const store = new EmbeddingStore({ embeddingService });
   * const results = await store.searchSections('what is gerontocracy', 10);
   * // Returns: [{ videoId: 'abc', sectionNumber: 2, sectionTitle: 'Definition', sectionText: '...', score: 0.92 }, ...]
   */
  async searchSections(query, topK = 10) {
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
    
    // Load all videos from database
    const repository = new VideoEntryRepository();
    const allVideos = await repository.getAll();
    
    // Flatten all sections from all videos matching the canonical dim
    const dim = EmbeddingService.resolvedDim;
    if (dim === null) return [];
    const allSections = [];
    for (const video of allVideos) {
      if (video.sections && Array.isArray(video.sections)) {
        for (const section of video.sections) {
          if (section.embedding && (section.embedding instanceof Float32Array || Array.isArray(section.embedding)) && section.embedding.length === dim) {
            // NOTE: The persisted section shape (from buildSectionsArtifact) uses
            // `chapterIndex` and `title`, NOT `sectionNumber`/`sectionTitle`.
            // Adapt here so searchSections reads what's actually persisted.
            allSections.push({
              videoId: video.videoEntryId,  // Use videoEntryId (internal UUID) not youtubeId
              videoTitle: video.title,
              sectionNumber: section.chapterIndex,
              sectionTitle: section.title,
              sectionText: section.text,
              segStart: section.segStart ?? 0,
              segEnd: section.segEnd ?? section.segStart ?? 0,
              embedding: Array.isArray(section.embedding) ? new Float32Array(section.embedding) : section.embedding,
              _transcript: video.transcript || []  // carry for timestamp derivation
            });
          }
        }
      }
    }
    
    if (allSections.length === 0) {
      console.log('[EmbeddingStore] No sections with embeddings found');
      return [];
    }
    
    // Compute similarities
    const scored = allSections.map(section => {
      const score = this.dotProduct(queryEmbedding, section.embedding);
      const timestamps = this._getSectionTimestamps(section, section._transcript);

      return {
        videoId: section.videoId,
        videoTitle: section.videoTitle,
        sectionNumber: section.sectionNumber,
        sectionTitle: section.sectionTitle,
        sectionText: section.sectionText,
        repStart: timestamps.repStart,
        repEnd: timestamps.repEnd,
        score
      };
    });
    
    // Sort by score descending and take top K
    scored.sort((a, b) => b.score - a.score);
    const results = scored.slice(0, topK);
    
    const duration = performance.now() - startTime;
    console.log(`[EmbeddingStore] searchSections: ${results.length} results from ${allSections.length} sections in ${duration.toFixed(1)}ms`);
    
    return results;
  }

  /**
   * T018 (redesigned): Search sections by semantic similarity, pool section scores
   * to a video score (max-pool default, mean-pool available), surface the matched
   * section + its transcript window for deep-link / jump-to-player (D4).
   *
   * Pooling strategies:
   * - 'max':  video score = max section score (precision — matches the specific section)
   * - 'mean': video score = mean section score (broader thematic recall)
   *
   * @param {string|Float32Array} query - User query string or pre-computed embedding
   * @param {number} topK - Number of video results to return (default: 10)
   * @param {{ strategy?: 'max' |'mean' }} [options] - Pooling strategy (default: 'max')
   * @returns {Promise<Array<{videoId: string, videoTitle: string, score: number, matchedSection: {sectionIndex: number, sectionTitle: string, sectionText: string, repStart: number, repEnd: number, score: number}, transcript: Array<{start: number, end: number, text: string}>}>>}
   */
  async searchSectionsPooled(query, topK = 10, { strategy = 'max' } = {}) {
    const startTime = performance.now();

    // Reuse searchSections for scoring (already reads the right persisted fields)
    const sectionHits = await this.searchSections(query, Infinity); // get all scored sections

    if (sectionHits.length === 0) {
      return [];
    }

    // Group sections by videoId
    const byVideo = new Map();
    for (const hit of sectionHits) {
      if (!byVideo.has(hit.videoId)) {
        byVideo.set(hit.videoId, { videoTitle: hit.videoTitle, sections: [] });
      }
      byVideo.get(hit.videoId).sections.push(hit);
    }

    // Pool per video
    const pooled = [];
    for (const [videoId, { videoTitle, sections }] of byVideo) {
      const scores = sections.map(s => s.score);
      let score;
      if (strategy === 'mean') {
        score = scores.reduce((a, b) => a + b, 0) / scores.length;
      } else {
        // 'max' default
        score = Math.max(...scores);
      }

      // Best-scoring section is the matched section
      const matchedSection = sections.reduce((best, s) => (s.score > best.score ? s : best), sections[0]);

      // Slice transcript for the matched section's [repStart, repEnd) window
      const transcript = await this._sliceTranscript(videoId, matchedSection.repStart, matchedSection.repEnd);

      pooled.push({
        videoId,
        videoTitle,
        score,
        matchedSection: {
          sectionIndex: matchedSection.sectionNumber,
          sectionTitle: matchedSection.sectionTitle,
          sectionText: matchedSection.sectionText,
          repStart: matchedSection.repStart,
          repEnd: matchedSection.repEnd,
          score: matchedSection.score
        },
        transcript
      });
    }

    // Sort by pooled score descending and take top K
    pooled.sort((a, b) => b.score - a.score);
    const results = pooled.slice(0, topK);

    const duration = performance.now() - startTime;
    console.log(`[EmbeddingStore] searchSectionsPooled: ${results.length} results from ${sectionHits.length} sections (${strategy} pool) in ${duration.toFixed(1)}ms`);

    return results;
  }

  /**
   * Slice a video's transcript for segments whose start falls in [repStart, repEnd).
   * Used to deliver the verbatim span + timestamp for jump-to-player (D4 depth step).
   * @private
   * @param {string} videoId
   * @param {number} repStart
   * @param {number} repEnd
   * @returns {Promise<Array<{start: number, end: number, text: string}>>}
   */
  async _sliceTranscript(videoId, repStart, repEnd) {
    try {
      const repository = new VideoEntryRepository();
      const video = await repository.findById(videoId);
      if (!video || !video.transcript || !Array.isArray(video.transcript)) {
        return [];
      }
      return video.transcript
        .filter(seg => seg.start >= repStart && seg.start < repEnd)
        .map(seg => ({ start: seg.start, end: seg.end ?? (seg.start + (seg.duration || 0)), text: seg.text }));
    } catch (e) {
      return [];
    }
  }
  
  /**
   * T019: Search transcript chunks by semantic similarity (Level 3: Precise synthesis)
   * 
   * Phase 8 Depth 3 search: Find exact quotes and timestamps.
   * Uses chunk embeddings for precise extraction with video timestamps.
   * 
   * @param {string|Float32Array} query - User query string or pre-computed embedding
   * @param {number} topK - Number of results to return (default: 15)
   * @returns {Promise<Array<{videoId: string, chunkNumber: number, transcriptText: string, startTimestamp: number, endTimestamp: number, score: number}>>}
   * @throws {Error} If query is invalid or Ollama unavailable (when generating embedding)
   * 
   * @example
   * const store = new EmbeddingStore({ embeddingService });
   * const results = await store.searchChunks('define gerontocracy', 15);
   * // Returns: [{ videoId: 'abc', chunkNumber: 5, transcriptText: '...', startTimestamp: 150, endTimestamp: 180, score: 0.94 }, ...]
   */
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
    
    // Sort by score descending and take top K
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
        if (!this.embeddingService) {
          this.embeddingService = EmbeddingService;
        }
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
  
  /**
   * Unified search interface with level selection
   * 
   * @param {string|Float32Array} query - User query string or embedding
   * @param {number} topK - Number of results to return
   * @param {string} level - Search level: 'summary', 'section', or 'chunk'
   * @returns {Promise<Array>} Search results at specified level
   * @throws {Error} If level is invalid
   * 
   * @example
   * const store = new EmbeddingStore({ embeddingService });
   * const results = await store.search('gerontocracy', 10, 'section');
   */
  async search(query, topK, level) {
    const validLevels = ['summary', 'section', 'chunk'];
    if (!validLevels.includes(level)) {
      throw new Error(`Invalid search level: ${level}. Must be one of: ${validLevels.join(', ')}`);
    }
    
    switch (level) {
      case 'summary':
        return this.searchSummaries(query, topK);
      case 'section':
        // D4: section-first search, pooled to video score (max default), with matched section + transcript window.
        return this.searchSectionsPooled(query, topK);
      case 'chunk':
        return this.searchChunks(query, topK);
      default:
        throw new Error(`Invalid search level: ${level}`);
    }
  }
  
  /**
   * Open IndexedDB database (helper for chunk search)
   * @private
   */

  /**
   * Open IndexedDB database (helper for chunk search)
   * @private
   */
  async openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_SCHEMA_VERSION);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}
