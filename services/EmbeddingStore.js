// EmbeddingStore.js - Query-time similarity search for semantic video retrieval
// Uses dot product or cosine similarity to find related videos
// Supports Phase 8 conversational RAG chat by building relevant context

import { VideoEntryRepository } from '../models/VideoEntryRepository.js';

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
    // Validate queryEmbedding
    if (!(queryEmbedding instanceof Float32Array) || queryEmbedding.length !== 768) {
      throw new Error('Query embedding must be Float32Array of length 768');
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
    
    // Filter videos with embeddings (support both chunk and video-level embeddings)
    let videosWithEmbeddings = allVideos.filter(v => {
      // Check for chunk embeddings (Phase 7 multi-chunk strategy)
      const hasChunkEmbeddings = v.chunkEmbeddings && 
        Array.isArray(v.chunkEmbeddings) && 
        v.chunkEmbeddings.length > 0;
      
      // Check for video-level embedding (T007 implementation - stored at TOP LEVEL, not in aiInsights)
      const hasVideoEmbedding = v.embedding && 
        (v.embedding instanceof Float32Array || Array.isArray(v.embedding)) &&
        v.embedding.length === 768;
      
      if (hasChunkEmbeddings || hasVideoEmbedding) {
        console.log(`[EmbeddingStore] ✅ Video "${v.title}" has embedding (chunks: ${hasChunkEmbeddings}, video: ${hasVideoEmbedding})`);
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
            if (cached && cached.chunkEmbeddings) {
              return { ...video, chunkEmbeddings: cached.chunkEmbeddings };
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
    
    // Compute similarities: Handle both chunk embeddings and video-level embeddings
    const results = videosWithEmbeddings.map(video => {
      let bestSimilarity = -1;
      let bestChunkIndex = 0;
      let matchedChunk = '';
      let totalChunks = 0;
      
      // Strategy 1: Multi-chunk embeddings (Phase 7 design)
      if (video.chunkEmbeddings && Array.isArray(video.chunkEmbeddings) && video.chunkEmbeddings.length > 0) {
        totalChunks = video.chunkEmbeddings.length;
        
        for (let i = 0; i < video.chunkEmbeddings.length; i++) {
          const chunkEmbedding = video.chunkEmbeddings[i];
          if (!(chunkEmbedding instanceof Float32Array)) continue;
          
          const similarity = this.computeSimilarity(queryEmbedding, chunkEmbedding, true);
          if (similarity > bestSimilarity) {
            bestSimilarity = similarity;
            bestChunkIndex = i;
          }
        }
        
        matchedChunk = video.chunkTexts?.[bestChunkIndex] || '';
      }
      // Strategy 2: Single video-level embedding (T007 implementation - stored at top level)
      else if (video.embedding) {
        totalChunks = 1;
        let embedding = video.embedding;
        
        // Convert Array to Float32Array if needed
        if (Array.isArray(embedding)) {
          embedding = new Float32Array(embedding);
        }
        
        if (embedding instanceof Float32Array && embedding.length === 768) {
          bestSimilarity = this.computeSimilarity(queryEmbedding, embedding, true);
          matchedChunk = video.aiInsights?.summary?.substring(0, 200) || video.description?.substring(0, 200) || '';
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
    const totalChunks = videosWithEmbeddings.reduce((sum, v) => {
      if (v.chunkEmbeddings && Array.isArray(v.chunkEmbeddings)) {
        return sum + v.chunkEmbeddings.length;
      }
      return sum + 1; // Video-level embedding counts as 1 chunk
    }, 0);
    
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
  async searchSummaries(query, topK = 5) {
    const startTime = performance.now();
    
    // Generate query embedding if string provided
    let queryEmbedding;
    if (typeof query === 'string') {
      if (!this.embeddingService) {
        // Fallback for tests or if not injected (try dynamic import only if not in SW)
        try {
          const { EmbeddingService } = await import('./EmbeddingService.js');
          this.embeddingService = EmbeddingService;
        } catch (e) {
          throw new Error('EmbeddingService not available and dynamic import failed');
        }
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
    
    // Filter videos with summary embeddings
    const videosWithEmbeddings = allVideos.filter(v => 
      v.embedding && (v.embedding instanceof Float32Array || Array.isArray(v.embedding)) && v.embedding.length === 768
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
        description: video.description,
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
        try {
          const { EmbeddingService } = await import('./EmbeddingService.js');
          this.embeddingService = EmbeddingService;
        } catch (e) {
          throw new Error('EmbeddingService not available and dynamic import failed');
        }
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
    
    // Flatten all sections from all videos
    const allSections = [];
    for (const video of allVideos) {
      if (video.sections && Array.isArray(video.sections)) {
        for (const section of video.sections) {
          if (section.embedding && (section.embedding instanceof Float32Array || Array.isArray(section.embedding)) && section.embedding.length === 768) {
            allSections.push({
              videoId: video.videoEntryId,  // Use videoEntryId (internal UUID) not youtubeId
              videoTitle: video.title,
              sectionNumber: section.sectionNumber,
              sectionTitle: section.sectionTitle,
              sectionText: section.text,
              embedding: Array.isArray(section.embedding) ? new Float32Array(section.embedding) : section.embedding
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
      
      return {
        videoId: section.videoId,
        videoTitle: section.videoTitle,
        sectionNumber: section.sectionNumber,
        sectionTitle: section.sectionTitle,
        sectionText: section.sectionText,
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
        try {
          const { EmbeddingService } = await import('./EmbeddingService.js');
          this.embeddingService = EmbeddingService;
        } catch (e) {
          throw new Error('EmbeddingService not available and dynamic import failed');
        }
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
    
    // Filter chunks with embeddings
    const chunksWithEmbeddings = allChunks.filter(chunk =>
      chunk.embedding && (chunk.embedding instanceof Float32Array || Array.isArray(chunk.embedding)) && chunk.embedding.length === 768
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
        return this.searchSections(query, topK);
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
  async openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('YouTubeCollections', 9);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}
