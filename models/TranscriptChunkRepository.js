/**
 * TranscriptChunkRepository.js - Phase 8 Conversational Chat
 * ===========================================================
 * 
 * Manages transcript chunks with embeddings for semantic search.
 * Stores chunked video transcripts (~30-second segments) with
 * 768-dimensional embeddings for follow-up question answering.
 * 
 * Database: IndexedDB v5, store: transcriptChunks
 * Key: Composite [videoId, chunkNumber]
 * 
 * Version: 1.0.0 - Phase 8 Implementation
 * Target: Chrome Extension MV3, Vanilla JavaScript
 */

import { BaseRepository } from './BaseRepository.js';

export class TranscriptChunkRepository extends BaseRepository {
  constructor() {
    super('YouTubeCollections', 10); // Phase 8: Added optimization indexes (v9) → v10 (studies migration)
  }

  /**
   * Setup transcriptChunks store (called by BaseRepository)
   * 
   * @private
   * @override
   */
  _setupStores(db, oldVersion, newVersion) {
    // Store creation handled by VideoEntryRepository._setupDatabase()
    // This is a no-op since we share the same database
    // Just verify the store exists
    if (!db.objectStoreNames.contains('transcriptChunks')) {
      console.warn('⚠️ transcriptChunks store not found - should be created by VideoEntryRepository');
    }
  }

  /**
   * T031: Save individual transcript chunk with embedding
   * Validates Float32Array[768] and ensures normalized vectors
   * 
   * @param {Object} chunk - Chunk object with embedding
   * @returns {Promise<TranscriptChunk>} Saved chunk
   * 
   * @example
   * await repo.saveChunk({
   *   videoId: 'abc123',
   *   chunkNumber: 0,
   *   transcriptText: 'Welcome to this video...',
   *   embedding: Float32Array[768],
   *   startTimestamp: 0,
   *   endTimestamp: 30,
   *   extractionDate: Date.now()
   * });
   */
  async saveChunk(chunk) {
    if (!chunk || typeof chunk !== 'object') {
      throw this._createError('saveChunk', 'chunk must be an object');
    }

    // T031: Validate chunk structure with embedding
    this._validateChunk(chunk);
    
    // T031: Ensure embedding is normalized (unit vector)
    if (chunk.embedding) {
      const norm = this._calculateNorm(chunk.embedding);
      if (Math.abs(norm - 1.0) > 0.01) {
        throw this._createError('saveChunk', `Embedding not normalized (||v|| = ${norm.toFixed(4)}, expected 1.0)`);
      }
    }

    return this._executeWithRetry('saveChunk', async () => {
      const db = await this.getDatabase();
      await db.put('transcriptChunks', chunk);
      return chunk;
    }, chunk);
  }

  /**
   * Save transcript chunks for a video (bulk insert with transaction)
   * T031: Extended to validate embeddings on each chunk
   * 
   * @param {string} videoId - YouTube video ID
   * @param {Array<TranscriptChunk>} chunks - Array of chunk objects
   * @returns {Promise<number>} Number of chunks saved
   * 
   * @example
   * await repo.saveChunks('abc123', [
   *   { videoId: 'abc123', chunkNumber: 0, transcriptText: '...', embedding: Float32Array[768], ... },
   *   { videoId: 'abc123', chunkNumber: 1, transcriptText: '...', embedding: Float32Array[768], ... }
   * ]);
   */
  async saveChunks(videoId, chunks) {
    if (!videoId || typeof videoId !== 'string') {
      throw this._createError('saveChunks', 'videoId is required and must be string');
    }
    
    if (!Array.isArray(chunks) || chunks.length === 0) {
      throw this._createError('saveChunks', 'chunks must be non-empty array');
    }

    return this._executeWithRetry('saveChunks', async () => {
      const db = await this.getDatabase();
      
      // T031: Use idb-compat wrapper's put method for each chunk
      for (const chunk of chunks) {
        // Validate chunk structure
        this._validateChunk(chunk);
        
        // Ensure composite key matches
        if (chunk.videoId !== videoId) {
          throw this._createError('saveChunks', `Chunk videoId mismatch: expected ${videoId}, got ${chunk.videoId}`);
        }
        
        // T031: Ensure embedding is normalized if present
        if (chunk.embedding) {
          const norm = this._calculateNorm(chunk.embedding);
          if (Math.abs(norm - 1.0) > 0.01) {
            throw this._createError('saveChunks', `Chunk ${chunk.chunkNumber} embedding not normalized (||v|| = ${norm.toFixed(4)})`);
          }
        }
        
        await db.put('transcriptChunks', chunk);
      }
      
      this._log('saveChunks', `Saved ${chunks.length} chunks for video ${videoId}`);
      return chunks.length;
    }, chunks);
  }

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

  /**
   * Get all transcript chunks for a video
   * 
   * @param {string} videoId - YouTube video ID
   * @returns {Promise<Array<TranscriptChunk>>} Chunks ordered by chunkNumber
   * 
   * @example
   * const chunks = await repo.getChunksByVideoId('abc123');
   * console.log(`Video has ${chunks.length} transcript chunks`);
   */
  async getChunksByVideoId(videoId) {
    if (!videoId || typeof videoId !== 'string') {
      throw this._createError('getChunksByVideoId', 'videoId is required');
    }

    const db = await this.getDatabase();
    
    try {
      const chunks = await db.getAllFromIndex('transcriptChunks', 'videoId', videoId);
      
      // Sort by chunk number (ascending)
      chunks.sort((a, b) => a.chunkNumber - b.chunkNumber);
      
      this._log('getChunksByVideoId', `Retrieved ${chunks.length} chunks for video ${videoId}`);
      return chunks;
      
    } catch (error) {
      this._handleError('getChunksByVideoId', error, { videoId });
    }
  }

  /**
   * Get specific chunk with embedding
   * 
   * @param {string} videoId - YouTube video ID
   * @param {number} chunkNumber - Chunk sequence number (0-indexed)
   * @returns {Promise<TranscriptChunk|null>} Chunk with Float32Array embedding
   * 
   * @example
   * const chunk = await repo.getChunkWithEmbedding('abc123', 5);
   * if (chunk && chunk.embedding) {
   *   console.log('Embedding:', chunk.embedding.length); // 768
   * }
   */
  async getChunkWithEmbedding(videoId, chunkNumber) {
    if (!videoId || typeof videoId !== 'string') {
      throw this._createError('getChunkWithEmbedding', 'videoId is required');
    }
    
    if (typeof chunkNumber !== 'number' || chunkNumber < 0) {
      throw this._createError('getChunkWithEmbedding', 'chunkNumber must be non-negative number');
    }

    const db = await this.getDatabase();
    
    try {
      // Use composite key for direct lookup
      const chunk = await db.get('transcriptChunks', [videoId, chunkNumber]);
      
      if (!chunk) {
        this._log('getChunkWithEmbedding', `Chunk not found: ${videoId}[${chunkNumber}]`);
        return null;
      }
      
      // Verify embedding exists
      if (!chunk.embedding || !(chunk.embedding instanceof Float32Array)) {
        console.warn(`⚠️ Chunk ${videoId}[${chunkNumber}] missing valid embedding`);
      }
      
      return chunk;
      
    } catch (error) {
      this._handleError('getChunkWithEmbedding', error, { videoId, chunkNumber });
    }
  }

  /**
   * Delete all chunks for a video (cascade delete)
   * Called when video is removed from library
   * 
   * @param {string} videoId - YouTube video ID
   * @returns {Promise<number>} Number of chunks deleted
   * 
   * @example
   * const deleted = await repo.deleteChunks('abc123');
   * console.log(`Deleted ${deleted} transcript chunks`);
   */
  async deleteChunks(videoId) {
    if (!videoId || typeof videoId !== 'string') {
      throw this._createError('deleteChunks', 'videoId is required');
    }

    return this._executeWithRetry('deleteChunks', async () => {
      const db = await this.getDatabase();
      
      // Get all chunks first to count
      const chunks = await this.getChunksByVideoId(videoId);
      
      if (chunks.length === 0) {
        this._log('deleteChunks', `No chunks to delete for video ${videoId}`);
        return 0;
      }
      
      // Delete each chunk (composite key requires individual deletes)
      const tx = db.transaction(['transcriptChunks'], 'readwrite');
      const store = tx.objectStore('transcriptChunks');
      
      for (const chunk of chunks) {
        await store.delete([videoId, chunk.chunkNumber]);
      }
      
      await tx.done;
      
      this._log('deleteChunks', `Deleted ${chunks.length} chunks for video ${videoId}`);
      return chunks.length;
    });
  }

  /**
   * Check if video has transcript chunks
   * 
   * @param {string} videoId - YouTube video ID
   * @returns {Promise<boolean>} True if chunks exist
   */
  async hasTranscript(videoId) {
    const chunks = await this.getChunksByVideoId(videoId);
    return chunks.length > 0;
  }

  /**
   * Get count of chunks for video
   * 
   * @param {string} videoId - YouTube video ID
   * @returns {Promise<number>} Number of chunks
   */
  async getChunkCount(videoId) {
    const chunks = await this.getChunksByVideoId(videoId);
    return chunks.length;
  }

  /**
   * Update chunk embedding (after embedding generation)
   * 
   * @param {string} videoId - YouTube video ID
   * @param {number} chunkNumber - Chunk number
   * @param {Float32Array} embedding - 768-dimensional embedding vector
   * @returns {Promise<TranscriptChunk>} Updated chunk
   */
  async updateEmbedding(videoId, chunkNumber, embedding) {
    if (!(embedding instanceof Float32Array)) {
      throw this._createError('updateEmbedding', 'embedding must be Float32Array');
    }
    for (let i = 0; i < embedding.length; i++) {
      if (!isFinite(embedding[i])) {
        throw this._createError('updateEmbedding', `embedding has non-finite value at index ${i}`);
      }
    }

    return this._executeWithRetry('updateEmbedding', async () => {
      const db = await this.getDatabase();
      
      const chunk = await this.getChunkWithEmbedding(videoId, chunkNumber);
      if (!chunk) {
        throw this._createError('updateEmbedding', `Chunk not found: ${videoId}[${chunkNumber}]`);
      }
      
      chunk.embedding = embedding;
      
      await db.put('transcriptChunks', chunk);
      
      this._log('updateEmbedding', `Updated embedding for ${videoId}[${chunkNumber}]`);
      return chunk;
    }, { videoId, chunkNumber, embedding });
  }

  /**
   * Get statistics about stored transcripts
   * 
   * @returns {Promise<Object>} Statistics object
   */
  async getStats() {
    const db = await this.getDatabase();
    
    try {
      const allChunks = await db.getAll('transcriptChunks');
      
      const videoIds = new Set(allChunks.map(c => c.videoId));
      const withEmbeddings = allChunks.filter(c => c.embedding instanceof Float32Array);
      
      const stats = {
        totalChunks: allChunks.length,
        totalVideos: videoIds.size,
        chunksWithEmbeddings: withEmbeddings.length,
        averageChunksPerVideo: videoIds.size > 0 ? allChunks.length / videoIds.size : 0,
        languages: [...new Set(allChunks.map(c => c.language).filter(Boolean))],
        oldestExtraction: allChunks.length > 0 
          ? Math.min(...allChunks.map(c => c.extractionDate)) 
          : null,
        newestExtraction: allChunks.length > 0 
          ? Math.max(...allChunks.map(c => c.extractionDate)) 
          : null
      };
      
      return stats;
      
    } catch (error) {
      this._handleError('getStats', error);
    }
  }

  /**
   * Validate chunk structure (internal helper)
   * 
   * @private
   * @param {Object} chunk - Chunk to validate
   * @throws {Error} If validation fails
   */
  _validateChunk(chunk) {
    if (!chunk.videoId || typeof chunk.videoId !== 'string') {
      throw new Error('Chunk must have valid videoId');
    }
    
    if (typeof chunk.chunkNumber !== 'number' || chunk.chunkNumber < 0) {
      throw new Error('Chunk must have non-negative chunkNumber');
    }
    
    if (!chunk.transcriptText || typeof chunk.transcriptText !== 'string') {
      throw new Error('Chunk must have transcriptText string');
    }
    
    if (chunk.transcriptText.length < 50) {
      throw new Error('transcriptText must be at least 50 characters');
    }
    
    if (chunk.transcriptText.length > 1000) {
      throw new Error('transcriptText cannot exceed 1000 characters');
    }
    
    if (typeof chunk.startTimestamp !== 'number' || chunk.startTimestamp < 0) {
      throw new Error('startTimestamp must be non-negative number');
    }
    
    if (typeof chunk.endTimestamp !== 'number' || chunk.endTimestamp <= chunk.startTimestamp) {
      throw new Error('endTimestamp must be greater than startTimestamp');
    }
    
    if (!chunk.extractionDate || typeof chunk.extractionDate !== 'number') {
      throw new Error('extractionDate must be timestamp');
    }
    
    // T031: Embedding validation (must be Float32Array if present)
    if (chunk.embedding !== null && chunk.embedding !== undefined) {
      if (!(chunk.embedding instanceof Float32Array)) {
        throw new Error('embedding must be Float32Array or null');
      }
      
      // T031: Validate values (no NaN or Infinity)
      for (let i = 0; i < chunk.embedding.length; i++) {
        if (!isFinite(chunk.embedding[i])) {
          throw new Error(`Invalid value in embedding at index ${i}: ${chunk.embedding[i]}`);
        }
      }
    }
  }

  /**
   * T031: Calculate vector norm (for embedding normalization validation)
   * 
   * @param {Float32Array} vector - Vector to calculate norm for
   * @returns {number} Euclidean norm
   * @private
   */
  _calculateNorm(vector) {
    let sumSquares = 0;
    for (let i = 0; i < vector.length; i++) {
      sumSquares += vector[i] * vector[i];
    }
    return Math.sqrt(sumSquares);
  }
}
