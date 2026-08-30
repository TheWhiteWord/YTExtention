/**
 * EmbeddingService - Generate 768-dimensional semantic embeddings via Ollama
 * 
 * Uses embeddinggemma model for text embedding generation.
 * Requires Ollama v0.11.10+ for the /api/embeddings endpoint.
 * Supports query-time semantic search for Phase 8 conversational chat.
 * 
 * Contract: specs/005-semantic-search-foundation/contracts/EmbeddingService.contract.json
 */

import { aiClient } from './AIClient.js';
import { getActiveProfile } from './ProviderProfile.js';

// Resolve the embeddings model from the active provider profile (spec 015).
// The embed model is REQUIRED: the Settings UI validates it before save, so an
// empty value here is a genuine misconfiguration (the user must name the model
// used for embeddings — local stacks that expose one mixed endpoint need the
// model named, and naming it removes any dimension surprise at embed time).
// The ONLY loud failure is "no endpoint configured" (baseUrl unset) — but an
// empty embedModel is an equally-loud misconfiguration, not an auto-detect hint.
async function resolveEmbedModel() {
  const profile = await getActiveProfile();
  if (!profile.baseUrl) {
    throw new Error(
      'No AI endpoint configured. Open Settings → AI Endpoint and set the base URL, then save.'
    );
  }
  if (!profile.embedModel) {
    throw new Error(
      'No embeddings model configured. Open Settings → AI Connection and set the Embeddings Model (required), then save.'
    );
  }
  return profile.embedModel;
}
const MAX_TEXT_LENGTH = 8000;

// Universal AI client handles API calls for all providers (spec 010)

export class EmbeddingService {
  static cache = new Map();
  static maxCacheSize = 100;
  // Actual embedding dimension, recorded on first successful call so a later
  // call returning a different length can be flagged (model/dimension changed
  // for the configured embed model — see Work Item 2 re-index flow in spec 015).
  static _resolvedDimensions = null;

  /**
   * Generate a simple hash for text to use as cache key
   * @param {string} text 
   * @returns {string}
   */
  static _hashText(text) {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return hash.toString();
  }

  /**
   * Generate embedding vector from input text
   * 
   * @param {string} text - Text to embed (video summary, query, etc.)
   * @returns {Promise<Float32Array|null>} embedding vector (dimension = configured model) or null on failure
   * @throws {Error} If input is invalid (empty string or non-string) or no embed model configured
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
    
    // Resolve the embed model BEFORE the generation try/catch so a
    // configuration error (no endpoint) surfaces loud instead of being
    // swallowed and returned as a silent null.
    const model = await resolveEmbedModel();

    // Check cache
    const cacheKey = this._hashText(text);
    if (this.cache.has(cacheKey)) {
      // LRU: Move to end
      const cached = this.cache.get(cacheKey);
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, cached);
      return cached;
    }
    
    try {
      // aiClient.embeddings() handles the API call (OpenAI format); an empty
      // model string is omitted by aiClient so the endpoint uses its default.
      const data = await aiClient.embeddings(model, text);
      
      // Validate response — accept ANY real vector length (providers differ).
      if (!data.embedding || !Array.isArray(data.embedding) || data.embedding.length === 0) {
        throw new Error('Invalid embedding response from endpoint');
      }
      
      const embeddingArray = data.embedding;
      
      // Record the actual dimension once; do not reject other lengths.
      if (this._resolvedDimensions === null) {
        this._resolvedDimensions = embeddingArray.length;
      }
      
      // Convert to Float32Array
      const embedding = new Float32Array(embeddingArray);
      
      // Validate values
      for (let i = 0; i < embedding.length; i++) {
        if (!isFinite(embedding[i])) {
          throw new Error(`Invalid value at index ${i}: ${embedding[i]}`);
        }
      }
      
      // Update cache
      if (this.cache.size >= this.maxCacheSize) {
        const firstKey = this.cache.keys().next().value;
        this.cache.delete(firstKey);
      }
      this.cache.set(cacheKey, embedding);
      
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
    
    return isNormalized;
  }
  
  /**
   * Generate embeddings at all three levels for a video
   * 
   * Phase 8 multi-level embedding strategy:
   * - Level 1 (Summary): Full video summary embedding for fast lookup
   * - Level 2 (Sections): Semantic sections for conceptual queries
   * - Level 3 (Chunks): Precise transcript chunks for deep synthesis
   * 
   * @param {Object} videoData - Video content to embed
   * @param {string} videoData.summary - 5000-15000 char AI-generated summary
   * @param {Array<{text: string}>} videoData.sections - Pre-chunked semantic sections (3-15 items)
   * @param {Array<{transcriptText: string}>} videoData.transcriptChunks - Pre-chunked transcripts (30-sec segments)
   * @returns {Promise<{summaryEmbedding: Float32Array, sectionEmbeddings: Float32Array[], chunkEmbeddings: Float32Array[]}>}
   * @throws {Error} If videoData is invalid, Ollama unavailable, or embedding generation fails
   * 
   * @example
   * const videoData = {
   *   summary: "Long summary about gerontocracy...",
   *   sections: [
   *     { text: "Introduction to gerontocracy..." },
   *     { text: "Economic mechanisms..." }
   *   ],
   *   transcriptChunks: [
   *     { transcriptText: "Welcome to this exploration..." },
   *     { transcriptText: "The term gerontocracy..." }
   *   ]
   * };
   * 
   * const embeddings = await EmbeddingService.generateMultiLevelEmbeddings(videoData);
   * // Returns: { summaryEmbedding: Float32Array[768], sectionEmbeddings: [...], chunkEmbeddings: [...] }
   */
  static async generateMultiLevelEmbeddings(videoData) {
    // Validate input
    if (!videoData || typeof videoData !== 'object') {
      throw new Error('videoData must be an object');
    }
    
    if (!videoData.summary || typeof videoData.summary !== 'string') {
      throw new Error('videoData.summary must be non-empty string');
    }
    
    if (!Array.isArray(videoData.sections) || videoData.sections.length < 1) {
      throw new Error('videoData.sections must have at least 1 item');
    }
    
    // Optional: transcriptChunks (may be empty if no transcript available)
    const hasTranscriptChunks = Array.isArray(videoData.transcriptChunks) && videoData.transcriptChunks.length > 0;
    
    const startTime = Date.now();

    // Log the effective embed model once for the whole run (spec 015):
    // the configured name, which is now required at save time.
    const profile = await getActiveProfile();
    console.log(`🔢 Embedding: using embed model ${profile.embedModel}`);

    try {
      // Level 1: Summary embedding
      console.log('🔢 Level 1: Generating summary embedding...');
      const summaryEmbedding = await this.generateEmbedding(videoData.summary);
      if (!summaryEmbedding) {
        throw new Error('Failed to generate summary embedding');
      }
      
      // Normalize summary embedding
      const normalizedSummary = this.normalize(summaryEmbedding);
      
      // Level 2: Section embeddings
      console.log(`🔢 Level 2: Generating ${videoData.sections.length} section embeddings...`);
      const sectionEmbeddings = [];
      for (let i = 0; i < videoData.sections.length; i++) {
        const section = videoData.sections[i];
        if (!section.text || typeof section.text !== 'string') {
          throw new Error(`Section ${i} has invalid text field`);
        }
        
        const embedding = await this.generateEmbedding(section.text);
        if (!embedding) {
          throw new Error(`Failed to generate embedding for section ${i}`);
        }
        
        sectionEmbeddings.push(this.normalize(embedding));
      }
      
      // Level 3: Chunk embeddings (only if transcript chunks exist)
      const chunkEmbeddings = [];
      if (hasTranscriptChunks) {
        console.log(`🔢 Level 3: Generating ${videoData.transcriptChunks.length} chunk embeddings...`);
        for (let i = 0; i < videoData.transcriptChunks.length; i++) {
          const chunk = videoData.transcriptChunks[i];
          if (!chunk.transcriptText || typeof chunk.transcriptText !== 'string') {
            throw new Error(`Chunk ${i} has invalid transcriptText field`);
          }
          
          const embedding = await this.generateEmbedding(chunk.transcriptText);
          if (!embedding) {
            throw new Error(`Failed to generate embedding for chunk ${i}`);
          }
          
          chunkEmbeddings.push(this.normalize(embedding));
        }
      } else {
        console.log('🔢 Level 3: Skipping chunk embeddings (no transcript chunks provided)');
      }
      
      const elapsed = Date.now() - startTime;
      
      return {
        summaryEmbedding: normalizedSummary,
        sectionEmbeddings,
        chunkEmbeddings
      };
      
    } catch (error) {
      console.error(`❌ Multi-level embedding: Generation failed - ${error.message}`);
      
      // Re-throw with context
      if (error.message.includes('ECONNREFUSED') || error.message.includes('fetch failed')) {
        throw new Error('Ollama server not reachable - ensure Ollama is running at http://127.0.0.1:11434');
      }
      
      if (error.message.includes('model') || error.message.includes('embeddinggemma')) {
        throw new Error('Embeddings model not found on the configured endpoint — verify the Embeddings Model name in Settings → AI Endpoint.');
      }
      
      throw error;
    }
  }
  
  /**
   * Normalize an embedding vector to unit length
   * 
   * For normalized vectors (||v|| = 1.0), cosine similarity = dot product.
   * This optimization makes similarity search 20-30% faster.
   * 
   * @param {number[]|Float32Array} embedding - Raw embedding vector (768 dimensions)
   * @returns {Float32Array} Normalized embedding where ||v|| = 1.0
   * @throws {Error} If embedding is invalid (wrong length or zero vector)
   * 
   * @example
   * const rawEmbedding = await aiClient.embed(text);
   * const normalized = EmbeddingService.normalize(rawEmbedding);
   * // Now: dotProduct(normalized, query) === cosineSimilarity(rawEmbedding, rawQuery)
   */
  static normalize(embedding) {
    // Validate input
    if (!embedding || (!Array.isArray(embedding) && !(embedding instanceof Float32Array))) {
      throw new Error('Embedding must be array or Float32Array');
    }
    
    // Warn (do not throw) on a dimension change — mixing vectors from
    // different models is a consistency concern handled elsewhere (spec 015).
    if (this._resolvedDimensions && embedding.length !== this._resolvedDimensions) {
      console.warn(`🔢 Embedding: dimension mismatch — expected ${this._resolvedDimensions}, got ${embedding.length}`);
    }
    
    // Compute magnitude
    let sumSquares = 0;
    for (let i = 0; i < embedding.length; i++) {
      sumSquares += embedding[i] * embedding[i];
    }
    
    const magnitude = Math.sqrt(sumSquares);
    
    // Check for zero vector
    if (magnitude === 0 || !isFinite(magnitude)) {
      throw new Error('Zero vector cannot be normalized');
    }
    
    // Normalize to unit vector
    const normalized = new Float32Array(embedding.length);
    for (let i = 0; i < embedding.length; i++) {
      normalized[i] = embedding[i] / magnitude;
    }
    
    return normalized;
  }
}
