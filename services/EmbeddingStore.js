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
   * const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
   * console.log(`Found ${results.length} similar videos`);
   * for (const { video, similarityScore } of results) {
   *   console.log(`${video.title}: ${similarityScore.toFixed(2)}`);
   * }
   */
  static async findSimilar(queryEmbedding, topK, minSimilarity) {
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
    
    // Filter videos with chunk embeddings (multi-chunk strategy)
    let videosWithEmbeddings = allVideos.filter(v => 
      v.chunkEmbeddings && 
      Array.isArray(v.chunkEmbeddings) && 
      v.chunkEmbeddings.length > 0
    );
    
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
    
    // Compute similarities: For each video, find best-matching chunk
    const results = videosWithEmbeddings.map(video => {
      // Find chunk with highest similarity to query
      let bestSimilarity = -1;
      let bestChunkIndex = 0;
      
      for (let i = 0; i < video.chunkEmbeddings.length; i++) {
        const chunkEmbedding = video.chunkEmbeddings[i];
        if (!(chunkEmbedding instanceof Float32Array)) continue;
        
        const similarity = this._dotProduct(queryEmbedding, chunkEmbedding);
        if (similarity > bestSimilarity) {
          bestSimilarity = similarity;
          bestChunkIndex = i;
        }
      }
      
      return {
        video,
        similarityScore: bestSimilarity,
        matchedChunkIndex: bestChunkIndex,
        matchedChunk: video.chunkTexts?.[bestChunkIndex] || '',
        totalChunks: video.chunkEmbeddings.length
      };
    }).filter(result => result.similarityScore >= minSimilarity);
    
    // Sort by similarity (descending) and take top K
    results.sort((a, b) => b.similarityScore - a.similarityScore);
    const topResults = results.slice(0, topK);
    
    const duration = performance.now() - startTime;
    const totalChunks = videosWithEmbeddings.reduce((sum, v) => sum + v.chunkEmbeddings.length, 0);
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
   * const similarity1 = EmbeddingStore.computeSimilarity(embedA, embedB, true);
   * 
   * // Cosine similarity (any vectors)
   * const similarity2 = EmbeddingStore.computeSimilarity(embedA, embedB, false);
   */
  static computeSimilarity(embeddingA, embeddingB, useNormalized = false) {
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
}
