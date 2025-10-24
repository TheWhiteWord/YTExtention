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
      console.warn(`Text truncated from ${text.length} to ${MAX_TEXT_LENGTH} chars`);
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
      console.warn('Embedding generation failed (Ollama unavailable?):', error.message);
      return null; // Graceful degradation
    }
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
    console.log(`Embedding magnitude: ${magnitude.toFixed(4)} (normalized: ${isNormalized})`);
    
    return isNormalized;
  }
}
