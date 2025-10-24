/**
 * EmbeddingService - Generate 768-dimensional semantic embeddings via Ollama
 * 
 * Uses embeddinggemma model for text embedding generation.
 * Requires Ollama v0.11.10+ for the /api/embeddings endpoint.
 * Supports query-time semantic search for Phase 8 conversational chat.
 * 
 * Contract: specs/005-semantic-search-foundation/contracts/EmbeddingService.contract.json
 */

import { OllamaAPIClient } from './OllamaAPIClient.js';

const MODEL_NAME = 'embeddinggemma';
const MAX_TEXT_LENGTH = 8000;
const EMBEDDING_DIMENSIONS = 768;

// Use OllamaAPIClient which handles API calls correctly
const ollamaClient = new OllamaAPIClient();

export class EmbeddingService {
  /**
   * Generate embedding vector from input text
   * 
   * @param {string} text - Text to embed (video summary, query, etc.)
   * @returns {Promise<Float32Array|null>} 768-dimensional embedding or null on failure
   * @throws {Error} If input is invalid (empty string or non-string)
   * 
   * @example
   * const embedding = await EmbeddingService.generateEmbedding('Python decorators...');
   * if (embedding) {
   *   console.log('Generated 768-dim embedding');
   * } else {
   *   console.warn('Embedding generation failed');
   * }
   */
  static async generateEmbedding(text) {
    // Validate input
    if (!text || typeof text !== 'string') {
      throw new Error('Text must be non-empty string');
    }
    
    // Truncate if needed
    if (text.length > MAX_TEXT_LENGTH) {
      console.warn(`🔢 Embedding: Text truncated from ${text.length} to ${MAX_TEXT_LENGTH} chars`);
      text = text.slice(0, MAX_TEXT_LENGTH);
    }
    
    try {
      // Use OllamaAPIClient.embeddings() method
      const data = await ollamaClient.embeddings(MODEL_NAME, text);
      
      // Validate response
      if (!data.embedding || !Array.isArray(data.embedding)) {
        throw new Error('Invalid embedding response from Ollama');
      }
      
      const embeddingArray = data.embedding;
      
      if (embeddingArray.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(`Invalid embedding dimensions: expected ${EMBEDDING_DIMENSIONS}, got ${embeddingArray.length}`);
      }
      
      // Convert to Float32Array
      const embedding = new Float32Array(embeddingArray);
      
      // Validate values
      for (let i = 0; i < embedding.length; i++) {
        if (!isFinite(embedding[i])) {
          throw new Error(`Invalid value at index ${i}: ${embedding[i]}`);
        }
      }
      
      return embedding;
      
    } catch (error) {
      console.warn(`❌ Embedding: Generation failed - ${error.message}`);
      return null; // Graceful degradation
    }
  }
  
  /**
   * Generate embeddings with automatic chunking (one-call convenience method)
   * 
   * @param {string} text - Full text to chunk and embed
   * @param {number} maxChunkSize - Maximum characters per chunk (default: 2500)
   * @returns {Promise<{embeddings: Float32Array[], chunks: string[]}>}
   * 
   * @example
   * const {embeddings, chunks} = await EmbeddingService.generateEmbeddingsWithChunking(summary);
   */
  static async generateEmbeddingsWithChunking(text, maxChunkSize = 2500) {
    const chunks = this.chunkText(text, maxChunkSize);
    const embeddings = await this.generateEmbeddingsForChunks(chunks);
    return { embeddings, chunks };
  }
  
  /**
   * Split text into chunks at sentence boundaries (Google RAG pattern)
   * 
   * @param {string} text - Full text to chunk
   * @param {number} maxChunkSize - Maximum characters per chunk (default: 2500)
   * @returns {string[]} Array of text chunks
   * 
   * @example
   * const chunks = EmbeddingService.chunkText("Long text...", 2500);
   */
  static chunkText(text, maxChunkSize = 2500) {
    if (!text || typeof text !== 'string') {
      throw new Error('Text must be a non-empty string');
    }

    if (text.length <= maxChunkSize) {
      return [text]; // Already fits in one chunk
    }

    // Split into sentences using simple regex (period/exclamation/question + space)
    const sentences = text.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [text];
    
    const chunks = [];
    let currentChunk = '';

    for (const sentence of sentences) {
      const trimmed = sentence.trim();
      
      // If adding this sentence would exceed limit, start new chunk
      if (currentChunk && (currentChunk.length + trimmed.length + 1 > maxChunkSize)) {
        chunks.push(currentChunk.trim());
        currentChunk = trimmed;
      } else {
        currentChunk += (currentChunk ? ' ' : '') + trimmed;
      }
    }

    // Add final chunk
    if (currentChunk.trim()) {
      chunks.push(currentChunk.trim());
    }

    const avgChunkSize = Math.round(text.length / chunks.length);
    console.log(`🔢 Embedding: Split ${text.length} chars → ${chunks.length} chunks (avg ${avgChunkSize} chars/chunk)`);
    
    return chunks.length > 0 ? chunks : [text];
  }
  
  /**
   * Generate embeddings for multiple text chunks (multi-embedding strategy)
   * 
   * @param {string[]} chunks - Array of text chunks
   * @returns {Promise<Float32Array[]>} Array of embeddings (null for failures)
   * 
   * @example
   * const chunks = ["First chunk", "Second chunk"];
   * const embeddings = await generateEmbeddingsForChunks(chunks);
   * // Returns: [Float32Array(768), Float32Array(768)]
   */
  static async generateEmbeddingsForChunks(chunks) {
    if (!Array.isArray(chunks) || chunks.length === 0) {
      console.error('🔢 Embedding: Invalid input - chunks must be non-empty array');
      return [];
    }

    console.log(`🔢 Embedding: Generating ${chunks.length} chunk embeddings...`);
    const startTime = Date.now();

    const embeddings = [];
    let successCount = 0;
    
    for (let i = 0; i < chunks.length; i++) {
      const embedding = await this.generateEmbedding(chunks[i]);
      embeddings.push(embedding);
      
      if (embedding !== null) {
        successCount++;
      } else {
        console.warn(`🔢 Embedding: Failed chunk ${i + 1}/${chunks.length}`);
      }
    }

    const elapsed = Date.now() - startTime;
    console.log(`🔢 Embedding: Generated ${successCount}/${chunks.length} embeddings in ${elapsed}ms (${Math.round(elapsed / chunks.length)}ms/chunk)`);

    return embeddings;
  }
  
  /**
   * Check if embedding model returns normalized vectors
   * 
   * Normalized vectors have magnitude ≈ 1.0, which allows using dot product
   * instead of cosine similarity (20-30% faster).
   * 
   * @param {Float32Array} embedding - Embedding to check
   * @returns {boolean} true if magnitude ≈ 1.0 (± 0.01)
   * 
   * @example
   * const embedding = await EmbeddingService.generateEmbedding(text);
   * if (embedding) {
   *   const isNormalized = EmbeddingService.checkNormalization(embedding);
   *   console.log(`Use ${isNormalized ? 'dot product' : 'cosine similarity'}`);
   * }
   */
  static checkNormalization(embedding) {
    let sumSquares = 0;
    for (let i = 0; i < embedding.length; i++) {
      sumSquares += embedding[i] * embedding[i];
    }
    const magnitude = Math.sqrt(sumSquares);
    
    const isNormalized = Math.abs(magnitude - 1.0) < 0.01;
    console.log(`🔢 Embedding: magnitude=${magnitude.toFixed(4)}, normalized=${isNormalized}`);
    
    return isNormalized;
  }
}
