/**
 * ReRankingService - LLM-based re-ranking for improved source relevance
 * 
 * Purpose: Improve precision of semantic search results by using LLM to score
 * each candidate chunk's relevance to the user's query. This addresses the
 * limitation that embedding similarity alone can miss semantic nuances.
 * 
 * Strategy (from research.md decision #4):
 * - Use qwen3:4B (same model as chat) for single-model simplicity
 * - Score each candidate 0-100 via simple prompt
 * - Target <1s latency for 10 items (NFR-006)
 * - Fallback to original embedding scores if Ollama fails
 * 
 * Usage:
 *   const service = new ReRankingService();
 *   const reRanked = await service.reRank(query, candidates, 5);
 */

import { AIClient } from './AIClient.js';
import { AIConfig } from './AIConfiguration.js';
import { resolveTaskCall } from './AIConfiguration.js';

class ReRankingService {
  constructor(options = {}) {
    this.aiClient = options.aiClient || new AIClient();
    this.model = options.model || null; // null → resolved from active profile at call time
    this.timeout = options.timeout || 10000; // 10s total budget for 10 items
    this.perItemTimeout = options.perItemTimeout || 1500; // 1.5s max per item
    this.debug = options.debug || false;
  }

  /**
   * Re-rank candidates using LLM scoring
   * 
   * @param {string} query - User's question
   * @param {Array<Source>} candidates - Top-N from semantic search (typically 10)
   * @param {number} topK - How many to return (3-10, default 5)
   * @returns {Promise<Array<Source>>} - Re-ranked top-K sources with reRankScore field
   * 
   * @throws {OllamaOfflineError} - Ollama unreachable
   * @throws {TimeoutError} - Re-ranking exceeds 1s threshold
   * @throws {ValidationError} - Invalid inputs
   */
  async reRank(query, candidates, topK = 5) {
    // Input validation
    if (!query || typeof query !== 'string') {
      throw new ValidationError('query must be non-empty string');
    }

    if (!Array.isArray(candidates)) {
      throw new ValidationError('candidates must be array');
    }

    if (candidates.length === 0) {
      return [];
    }

    if (typeof topK !== 'number' || topK < 1 || topK > 10) {
      throw new ValidationError('topK must be number 1-10');
    }

    if (this.debug) {
      console.log(`[ReRankingService] Re-ranking ${candidates.length} candidates, returning top ${topK}`);
    }

    // Performance tracking
    const startTime = performance.now();

    try {
      // Score each candidate
      const scoredCandidates = await this._scoreAllCandidates(query, candidates);

      // Sort by re-rank score (descending)
      scoredCandidates.sort((a, b) => b.reRankScore - a.reRankScore);

      // Return top-K
      const topResults = scoredCandidates.slice(0, Math.min(topK, scoredCandidates.length));

      const latency = performance.now() - startTime;
      if (this.debug) {
        console.log(`[ReRankingService] Re-ranking complete in ${latency.toFixed(0)}ms`);
      }

      // Warn if exceeds performance target
      if (latency > this.timeout) {
        console.warn(`[ReRankingService] Re-ranking latency ${latency.toFixed(0)}ms exceeds ${this.timeout}ms target`);
      }

      return topResults;

    } catch (error) {
      // Fallback: Return original candidates sorted by embedding score
      if (this.debug) {
        console.error('[ReRankingService] Re-ranking failed, using fallback:', error.message);
      }

      // Sort by original embedding score
      const fallbackResults = [...candidates]
        .map(c => ({ ...c, reRankScore: c.score * 100 })) // Convert 0-1 to 0-100 scale
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.min(topK, candidates.length));

      return fallbackResults;
    }
  }

  /**
   * Score all candidates sequentially (within timeout)
   * Sequential processing is more reliable than parallel for LLM calls
   * @private
   */
  async _scoreAllCandidates(query, candidates) {
    const results = [];
    const startTime = performance.now();

    for (let i = 0; i < candidates.length; i++) {
      const elapsedTime = performance.now() - startTime;
      const remainingTime = this.timeout - elapsedTime;

      // Stop if we're running out of time
      if (remainingTime < 100) { // Need at least 100ms for scoring
        if (this.debug) {
          console.warn(`[ReRankingService] Timeout approaching, using fallback for remaining ${candidates.length - i} candidates`);
        }
        
        // Add remaining candidates with embedding scores
        for (let j = i; j < candidates.length; j++) {
          results.push({
            ...candidates[j],
            reRankScore: candidates[j].score * 100
          });
        }
        break;
      }

      // Score this candidate with remaining time budget
      const scored = await this._scoreCandidate(query, candidates[i], i, remainingTime);
      results.push(scored);
    }

    return results;
  }

  /**
   * Score a single candidate using LLM
   * @private
   */
  async _scoreCandidate(query, candidate, index, timeoutMs = null) {
    const timeout = timeoutMs || this.perItemTimeout;
    const prompt = this._buildScoringPrompt(query, candidate.chunkText);

    try {
      // Resolve model from the active profile when none was injected.
      const model = this.model || (await resolveTaskCall('rerank')).model;
      const response = await this.aiClient.generate(model, prompt, {
        temperature: 0.0, // Deterministic scoring
        maxTokens: 10,    // Just need a number 0-100
        stream: false,
        timeout: timeout,
        thinkingMode: 'off' // scoring is a tiny direct answer; no reasoning needed
      });

      // Parse score from response (expect "85" or "Score: 85")
      const score = this._parseScore(response.content);

      if (this.debug && index < 3) {
        console.log(`[ReRankingService] Candidate ${index}: score=${score}/100 (original=${(candidate.score * 100).toFixed(0)})`);
      }

      return {
        ...candidate,
        reRankScore: score
      };

    } catch (error) {
      // On error, use original embedding score as fallback
      if (this.debug) {
        console.warn(`[ReRankingService] Scoring failed for candidate ${index}, using embedding score:`, error.message);
      }

      return {
        ...candidate,
        reRankScore: candidate.score * 100 // Convert 0-1 to 0-100
      };
    }
  }

  /**
   * Build scoring prompt for LLM
   * @private
   */
  _buildScoringPrompt(query, chunkText) {
    // Add /no_think directive at the beginning (like Summarizer.js pattern)
    return `/no_think Score: How relevant is this text to the query? (0-100)
Query: ${query}
Text: ${chunkText}`;
  }

  /**
   * Parse score from LLM response
   * @private
   */
  _parseScore(responseText) {
    // With think:false, response should be clean - just extract first number
    const match = responseText.match(/\d+/);
    
    if (!match) {
      if (this.debug) {
        console.warn('[ReRankingService] Could not parse score from:', responseText.substring(0, 100));
      }
      return 50; // Default middle score
    }

    const score = parseInt(match[0], 10);

    // Clamp to 0-100 range
    return Math.max(0, Math.min(100, score));
  }

  /**
   * Re-rank sections by relevance to topic
   * 
   * @param {Array<Section>} sections - Sections with embedding scores
   * @param {string} topic - User's query/topic
   * @returns {Promise<Array<Section>>} - Re-ranked sections with reRankScore
   * 
   * Section format:
   * {
   *   videoId: string,
   *   sectionNumber: number,
   *   sectionTitle: string,
   *   text: string,
   *   embedding: Float32Array[768],
   *   score: number  // Original embedding similarity score
   * }
   */
  async reRankSections(sections, topic) {
    if (!Array.isArray(sections) || sections.length === 0) {
      return [];
    }

    if (!topic || typeof topic !== 'string') {
      throw new ValidationError('topic must be non-empty string');
    }

    // Map sections to candidates with chunkText field expected by reRank()
    const candidates = sections.map(section => ({
      ...section,
      chunkText: section.text || section.sectionTitle || ''
    }));

    // Use base reRank method
    const reRanked = await this.reRank(topic, candidates, sections.length);

    // Remove temporary chunkText field and return
    return reRanked.map(({ chunkText, ...section }) => section);
  }

  /**
   * Re-rank transcript chunks by relevance to topic
   * 
   * @param {Array<TranscriptChunk>} chunks - Chunks with embedding scores
   * @param {string} topic - User's query/topic
   * @returns {Promise<Array<TranscriptChunk>>} - Re-ranked chunks with reRankScore
   * 
   * Chunk format:
   * {
   *   videoId: string,
   *   chunkNumber: number,
   *   transcriptText: string,
   *   startTimestamp: number,
   *   endTimestamp: number,
   *   embedding: Float32Array[768],
   *   score: number  // Original embedding similarity score
   * }
   */
  async reRankChunks(chunks, topic) {
    if (!Array.isArray(chunks) || chunks.length === 0) {
      return [];
    }

    if (!topic || typeof topic !== 'string') {
      throw new ValidationError('topic must be non-empty string');
    }

    // Map chunks to candidates with chunkText field expected by reRank()
    const candidates = chunks.map(chunk => ({
      ...chunk,
      chunkText: chunk.transcriptText || ''
    }));

    // Use base reRank method
    const reRanked = await this.reRank(topic, candidates, chunks.length);

    // Remove temporary chunkText field and return
    return reRanked.map(({ chunkText, ...chunk }) => chunk);
  }

  /**
   * Set debug mode
   */
  setDebug(enabled) {
    this.debug = enabled;
  }

  /**
   * Set timeout for re-ranking
   */
  setTimeout(ms) {
    this.timeout = ms;
  }

  /**
   * Set model for re-ranking
   */
  setModel(model) {
    this.model = model;
  }
}

/**
 * Custom error types
 */
class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

class OllamaOfflineError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OllamaOfflineError';
  }
}

class TimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TimeoutError';
  }
}

// Export service and errors
export { ReRankingService, ValidationError, OllamaOfflineError, TimeoutError };
