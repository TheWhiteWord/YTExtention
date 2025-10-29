// RAGService.js - Retrieval-Augmented Generation Context Building
// Phase 8: Conversational Chat RAG + Agentic Knowledge Synthesis (Phase 8.3)

import { OllamaAPIClient } from './OllamaAPIClient.js';
import { EmbeddingService } from './EmbeddingService.js';
import { EmbeddingStore } from './EmbeddingStore.js';
import { ModelTierManager } from './ModelTierManager.js';
import { ToolCallingAgent } from './ToolCallingAgent.js';

/**
 * RAGService - Context Building and Prompt Generation for RAG Pipeline
 * 
 * Responsibilities:
 * - Format video chunks into context for AI prompts
 * - Apply metadata soft boosting (categories, tags, collections)
 * - Build prompts with conversation history
 * - Token budget management (8192 total, 6000 for context)
 * 
 * Phase 8.3 (Agentic Knowledge Synthesis):
 * - Adaptive query classification (SIMPLE_LOOKUP, CONCEPTUAL_OVERVIEW, SYNTHESIS)
 * - Tiered model selection (Depth 1/2/3: qwen3:4B/7b, qwen3:14B)
 * - Multi-level embedding retrieval (summary/section/chunk)
 * - VRAM-aware model management (lazy loading, unloading)
 * 
 * Boosting Algorithm (FR-022):
 * - Category match: +20% (multiplicative)
 * - Tag matches: +10% per tag, max +30%
 * - Collection match: +15%
 * - All boosts stack multiplicatively
 * 
 * Contract: specs/008-agentic-knowledge-synthesis/contracts/rag-service.contract.md
 */
class RAGService {
  constructor() {
    this.defaultMaxTokens = 6000; // Context budget (leaves 2192 for system + history + response)
    this.charsPerToken = 4; // Rough estimate for English text
    this.categoryBoost = 0.2; // +20%
    this.tagBoostPerTag = 0.1; // +10% per tag
    this.maxTagBoost = 0.3; // Max +30%
    this.collectionBoost = 0.15; // +15%
  }

  /**
   * Build context from video sources for AI prompt
   * Formats sources with metadata, prioritizes by score, truncates to token budget
   * 
   * @param {Array<Source>} sources - Re-ranked video sources
   * @param {Number} maxTokens - Maximum tokens for context (default: 6000)
   * @returns {String} Formatted context block
   */
  buildContext(sources, maxTokens = this.defaultMaxTokens) {
    if (!sources || !Array.isArray(sources) || sources.length === 0) {
      return 'No relevant context found in video library.';
    }

    // Sort by reRankScore if available (0-100), otherwise by score (0-1)
    // Both higher is better
    const sortedSources = [...sources].sort((a, b) => {
      const scoreA = a.reRankScore || a.score || 0;
      const scoreB = b.reRankScore || b.score || 0;
      return scoreB - scoreA;
    });

    let context = 'Context from video library:\n\n';
    let currentTokens = this._estimateTokens(context);
    const maxContextTokens = maxTokens;

    // Add sources until token budget exhausted
    for (let i = 0; i < sortedSources.length; i++) {
      const source = sortedSources[i];
      const sourceBlock = this._formatSource(source, i + 1);
      const sourceTokens = this._estimateTokens(sourceBlock);

      // Check if adding this source would exceed budget
      if (currentTokens + sourceTokens > maxContextTokens) {
        console.log(`📊 RAGService: Token budget reached at source ${i + 1}/${sortedSources.length} (${currentTokens}/${maxContextTokens} tokens)`);
        break;
      }

      context += sourceBlock + '\n\n';
      currentTokens += sourceTokens;
    }

    return context.trim();
  }

  /**
   * Build complete prompt for Ollama chat
   * Includes system instructions, context, conversation history, and current question
   * 
   * @param {String} context - Formatted context from buildContext()
   * @param {String} question - Current user question
   * @param {Array<Message>} conversationHistory - Last N messages (default: last 5 or summarized)
   * @returns {String} Complete prompt for Ollama
   */
  buildPrompt(context, question, conversationHistory = []) {
    // System instructions
    let prompt = `/no_think

You are a helpful AI assistant answering questions about the user's YouTube video library.

Your task:
- Answer the user's question using ONLY the context provided below
- Cite sources by number when referencing information (e.g., "According to Source 1...")
- Be conversational and friendly in your responses
- If the context doesn't contain enough information to answer fully, say so clearly
- Do not make up information that isn't in the sources

`;

    // Add context
    prompt += `${context}\n\n`;

    // Add conversation history if present
    if (conversationHistory && conversationHistory.length > 0) {
      prompt += 'Conversation history:\n';
      for (const msg of conversationHistory) {
        if (msg.senderType === 'user') {
          prompt += `User: ${msg.content}\n`;
        } else if (msg.senderType === 'ai') {
          prompt += `AI: ${msg.content}\n`;
        }
      }
      prompt += '\n';
    }

    // Add current question
    prompt += `Current question: ${question}\n\n`;
    prompt += 'Answer:';

    return prompt;
  }

  /**
   * Apply metadata soft boosting to similarity scores
   * Multiplicative boost based on category, tags, and collection matches
   * 
   * @param {Array<Object>} scores - Base similarity scores [{videoId, score, category, tags, collectionId}]
   * @param {QueryContext} queryContext - Query intent and metadata
   * @returns {Array<Object>} Boosted scores [{videoId, score, boostedScore, ...}]
   */
  applyMetadataBoosting(scores, queryContext) {
    if (!scores || !Array.isArray(scores)) {
      throw new Error('Scores must be an array');
    }

    if (!queryContext || typeof queryContext !== 'object') {
      throw new Error('QueryContext must be an object');
    }

    return scores.map(scoreObj => {
      let boostedScore = scoreObj.score;

      // Category boost (+20%)
      if (queryContext.relatedCategories && 
          Array.isArray(queryContext.relatedCategories) &&
          scoreObj.category &&
          queryContext.relatedCategories.includes(scoreObj.category)) {
        boostedScore *= (1 + this.categoryBoost);
      }

      // Tag boost (+10% per tag, max +30%)
      if (queryContext.relatedTags && 
          Array.isArray(queryContext.relatedTags) &&
          scoreObj.tags &&
          Array.isArray(scoreObj.tags)) {
        const matchingTags = scoreObj.tags.filter(tag => 
          queryContext.relatedTags.includes(tag)
        );
        const tagBoost = Math.min(
          matchingTags.length * this.tagBoostPerTag,
          this.maxTagBoost
        );
        boostedScore *= (1 + tagBoost);
      }

      // Collection boost (+15%)
      if (queryContext.activeCollection &&
          scoreObj.collectionId &&
          scoreObj.collectionId === queryContext.activeCollection) {
        boostedScore *= (1 + this.collectionBoost);
      }

      return {
        ...scoreObj,
        boostedScore
      };
    });
  }

  // ==================== PRIVATE HELPER METHODS ====================

  /**
   * Classify user query into one of three complexity tiers (Phase 8.3)
   * 
   * Uses fast Depth 1 model (qwen3:4B) to analyze query intent.
   * Classification based on query structure and semantic indicators.
   * 
   * @param {string} userQuery - User's natural language question
   * @returns {Promise<{tier: number, retrievalLevel: string, model: string}>}
   * 
   * Classification patterns:
   * - SIMPLE_LOOKUP: "What videos discuss X?" → Tier 1, summary search
   * - CONCEPTUAL_OVERVIEW: "What is X?" → Tier 2, section search
   * - SYNTHESIS: "Compare X across videos" → Tier 3, chunk search
   * 
   * @example
   * const classification = await RAGService.classifyQuery("What is gerontocracy?");
   * // Returns: { tier: 2, retrievalLevel: 'section', model: 'qwen3:8B' }
   */
  static async classifyQuery(userQuery) {
    if (!userQuery || typeof userQuery !== 'string') {
      throw new Error('userQuery must be non-empty string');
    }
    
    console.log(`🤖 RAG: Classifying query: "${userQuery}"`);
    
    try {
      // Ensure Depth 1 model is loaded for classification
      await ModelTierManager.ensureModelLoaded(1);
      
      // Classification prompt
      const classificationPrompt = `/no_think

Classify this user query into ONE category only.

Categories:
- SIMPLE_LOOKUP: User wants to list or find videos about a topic
  Examples: "What videos discuss X?", "Which videos mention Y?", "Find videos about Z"
  
- CONCEPTUAL_OVERVIEW: User wants to understand or explain a specific concept
  Examples: "What is X?", "Explain Y", "Define Z", "Tell me about A"
  
- SYNTHESIS: User wants to compare, synthesize, or create new understanding
  Examples: "Compare X across videos", "How do videos discuss Y?", "Create study about Z", "Synthesize insights on A"

Query: "${userQuery}"

Respond with ONLY the category name (SIMPLE_LOOKUP, CONCEPTUAL_OVERVIEW, or SYNTHESIS).`;
      
      const ollamaClient = new OllamaAPIClient();
      const response = await ollamaClient.generate('qwen3:4B', classificationPrompt, {
        temperature: 0,
        maxTokens: 10,
        think: false
      });
      
      // Strip <think> tags if present (belt-and-suspenders with think: false)
      let rawResponse = response.response.trim();
      rawResponse = rawResponse.replace(/<THINK>[\s\S]*?<\/THINK>/gi, '').trim();
      
      const category = rawResponse.toUpperCase();
      console.log(`🤖 RAG: Classified as: ${category}`);
      
      return this._mapCategoryToTier(category);
      
    } catch (error) {
      console.warn(`⚠️ RAG: Classification failed, using heuristic fallback - ${error.message}`);
      return this._classifyQueryHeuristic(userQuery);
    }
  }
  
  /**
   * Execute query with adaptive retrieval depth (Phase 8.3)
   * 
   * Main entry point for RAG queries. Automatically classifies query,
   * retrieves relevant sources, generates response, and manages models.
   * 
   * @param {string} userQuery - User's natural language question
   * @param {number|null} forceTier - Optional: Force specific tier (1/2/3) for Power Mode
   * @param {Array} conversationHistory - Previous messages for context (optional)
   * @returns {Promise<{response: string, tier: number, model: string, retrievalLevel: string, sources: Array, executionTime: number}>}
   * 
   * @example
   * // Automatic tier selection
   * const result = await RAGService.executeWithAdaptiveDepth("What is gerontocracy?");
   * // Uses Depth 2, searches sections, returns detailed explanation
   * 
   * @example
   * // Power Mode (force Depth 3)
   * const result = await RAGService.executeWithAdaptiveDepth("What videos discuss power?", 3);
   * // Uses Depth 3 even though query is simple
   */
  static async executeWithAdaptiveDepth(userQuery, forceTier = null, conversationHistory = [], onProgress = null) {
    const startTime = Date.now();
    
    console.log(`🤖 RAG: Starting query execution`);
    console.log(`🤖 RAG: Query: "${userQuery}"`);
    console.log(`🤖 RAG: Force tier: ${forceTier || 'none (auto)'}`);
    
    try {
      // Step 1: Determine tier
      if (onProgress) onProgress('classifying');
      
      let tierConfig;
      if (forceTier) {
        // Power Mode: Force specific tier
        if (![1, 2, 3].includes(forceTier)) {
          throw new Error(`Invalid forceTier: ${forceTier}. Must be 1, 2, or 3.`);
        }
        tierConfig = this._getTierConfig(forceTier);
        console.log(`🤖 RAG: Forced to Tier ${forceTier} (Power Mode)`);
      } else {
        // Auto-classify
        tierConfig = await this.classifyQuery(userQuery);
        console.log(`🤖 RAG: Auto-classified to Tier ${tierConfig.tier}`);
      }
      
      const { tier, retrievalLevel, model } = tierConfig;
      
      // Step 2: Ensure model is loaded
      if (onProgress) onProgress('loading-model');
      console.log(`🤖 RAG: Loading model ${model}...`);
      await ModelTierManager.ensureModelLoaded(tier);
      
      // Step 3: Generate query embedding
      if (onProgress) onProgress('searching');
      console.log(`🤖 RAG: Generating query embedding...`);
      const queryEmbedding = await EmbeddingService.generateEmbedding(userQuery);
      if (!queryEmbedding) {
        throw new Error('Failed to generate query embedding');
      }
      
      // Normalize query embedding
      const normalizedQuery = EmbeddingService.normalize(queryEmbedding);
      
      // Step 4: Retrieve relevant sources
      console.log(`🤖 RAG: Searching ${retrievalLevel} level (tier ${tier})...`);
      const sources = await this._retrieveSources(normalizedQuery, retrievalLevel, tier);
      
      // Check for empty database
      if (sources.length === 0) {
        const executionTime = Date.now() - startTime;
        return {
          response: "No videos saved yet. Save some YouTube videos to start building your knowledge base.",
          tier,
          model,
          retrievalLevel,
          sources: [],
          executionTime
        };
      }
      
      // Step 5: Generate response
      if (onProgress) onProgress('generating');
      console.log(`🤖 RAG: Generating response with ${model}...`);
      const responseData = await this._generateResponse(userQuery, sources, model, retrievalLevel, conversationHistory);
      
      // Step 6: Unload Depth 3 model if used
      if (tier === 3) {
        console.log(`🤖 RAG: Unloading Depth 3 model to free VRAM...`);
        await ModelTierManager.unloadModel(3);
      }
      
      const executionTime = Date.now() - startTime;
      console.log(`✅ RAG: Query completed in ${executionTime}ms`);
      
      return {
        response: responseData.response,
        tier,
        model,
        retrievalLevel,
        sources,
        executionTime,
        studyId: responseData.studyId || null  // Include studyId if study was created
      };
      
    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Handle Ollama offline
      if (error.message.includes('ECONNREFUSED') || error.message.includes('fetch failed')) {
        console.error(`❌ RAG: Ollama not reachable`);
        throw new Error("Ollama isn't running. Start it with: ollama serve");
      }
      
      // Handle model unavailable (try fallback)
      if (error.message.includes('model') && forceTier === null) {
        console.warn(`⚠️ RAG: Model unavailable, attempting fallback...`);
        const fallbackTier = tierConfig?.tier === 3 ? 2 : 1;
        return await this.executeWithAdaptiveDepth(userQuery, fallbackTier);
      }
      
      console.error(`❌ RAG: Query failed - ${error.message}`);
      throw error;
    }
  }
  
  // Alias for contract compatibility
  static async executeQuery(userQuery, forceTier = null) {
    return this.executeWithAdaptiveDepth(userQuery, forceTier);
  }

  // ==================== PRIVATE HELPER METHODS ====================
  
  /**
   * Map classification category to tier configuration
   * 
   * @param {string} category - SIMPLE_LOOKUP | CONCEPTUAL_OVERVIEW | SYNTHESIS
   * @returns {{tier: number, retrievalLevel: string, model: string}}
   * @private
   */
  static _mapCategoryToTier(category) {
    switch (category) {
      case 'SIMPLE_LOOKUP':
        return { tier: 1, retrievalLevel: 'summary', model: 'qwen3:4B' };
      
      case 'CONCEPTUAL_OVERVIEW':
        return { tier: 2, retrievalLevel: 'section', model: 'qwen3:8B' };
      
      case 'SYNTHESIS':
        return { tier: 3, retrievalLevel: 'chunk', model: 'qwen3:14B' };
      
      default:
        console.warn(`⚠️ RAG: Unknown category "${category}", defaulting to Tier 2`);
        return { tier: 2, retrievalLevel: 'section', model: 'qwen3:8B' };
    }
  }
  
  /**
   * Heuristic-based query classification (fallback when LLM unavailable)
   * 
   * @param {string} query - User query
   * @returns {{tier: number, retrievalLevel: string, model: string}}
   * @private
   */
  static _classifyQueryHeuristic(query) {
    const lowerQuery = query.toLowerCase();
    
    // Synthesis indicators
    const synthKeywords = ['compare', 'synthesize', 'create study', 'across videos', 'how do videos', 'all videos'];
    if (synthKeywords.some(kw => lowerQuery.includes(kw))) {
      console.log('🤖 RAG: Heuristic → SYNTHESIS');
      return { tier: 3, retrievalLevel: 'chunk', model: 'qwen3:14B' };
    }
    
    // Simple lookup indicators
    const listKeywords = ['what videos', 'which videos', 'find videos', 'list videos', 'show videos'];
    if (listKeywords.some(kw => lowerQuery.includes(kw))) {
      console.log('🤖 RAG: Heuristic → SIMPLE_LOOKUP');
      return { tier: 1, retrievalLevel: 'summary', model: 'qwen3:4B' };
    }
    
    // Default to conceptual overview
    console.log('🤖 RAG: Heuristic → CONCEPTUAL_OVERVIEW (default)');
    return { tier: 2, retrievalLevel: 'section', model: 'qwen3:8B' };
  }
  
  /**
   * Get tier configuration by number
   * 
   * @param {number} tier - 1, 2, or 3
   * @returns {{tier: number, retrievalLevel: string, model: string}}
   * @private
   */
  static _getTierConfig(tier) {
    switch (tier) {
      case 1:
        return { tier: 1, retrievalLevel: 'summary', model: 'qwen3:4B' };
      case 2:
        return { tier: 2, retrievalLevel: 'section', model: 'qwen3:8B' };
      case 3:
        return { tier: 3, retrievalLevel: 'chunk', model: 'qwen3:14B' };
      default:
        throw new Error(`Invalid tier: ${tier}`);
    }
  }
  
  /**
   * Retrieve relevant sources from appropriate embedding level
   * 
   * @param {Float32Array} queryEmbedding - Normalized query embedding
   * @param {string} retrievalLevel - 'summary' | 'section' | 'chunk'
   * @param {number} tier - 1, 2, or 3 (determines topK)
   * @returns {Promise<Array>} Sorted sources with scores
   * @private
   */
  static async _retrieveSources(queryEmbedding, retrievalLevel, tier) {
    // TopK varies by tier (more depth = more sources)
    const topK = tier === 1 ? 5 : (tier === 2 ? 10 : 15);
    
    switch (retrievalLevel) {
      case 'summary':
        return await EmbeddingStore.searchSummaries(queryEmbedding, topK);
      
      case 'section':
        return await EmbeddingStore.searchSections(queryEmbedding, topK);
      
      case 'chunk':
        return await EmbeddingStore.searchChunks(queryEmbedding, topK);
      
      default:
        throw new Error(`Invalid retrievalLevel: ${retrievalLevel}`);
    }
  }
  
  /**
   * Generate response using LLM with retrieved context
   * 
   * @param {string} userQuery - Original user question
   * @param {Array} sources - Retrieved sources (videos/sections/chunks)
   * @param {string} model - Model name to use
   * @param {string} retrievalLevel - 'summary' | 'section' | 'chunk'
   * @param {Array} conversationHistory - Previous messages for context
   * @returns {Promise<string>} Generated response
   * @private
   */
  static async _generateResponse(userQuery, sources, model, retrievalLevel, conversationHistory = []) {
    // For chunk level (tier 3), use tool-calling agent for synthesis
    if (retrievalLevel === 'chunk') {
      const agent = new ToolCallingAgent();
      const result = await agent.executeQuery(userQuery, 3);
      // Return both response and studyId (if study was created)
      return {
        response: result.response,
        studyId: result.studyId || null
      };
    }
    
    // For summary/section levels, use standard RAG
    // Format sources into context
    const context = this._formatSourcesToContext(sources, retrievalLevel);
    
    // Build prompt with conversation history
    let prompt = `/no_think

You are a helpful research assistant. Use the following sources to answer the user's question.

SOURCES:
${context}

`;

    // Add conversation history if present
    if (conversationHistory && conversationHistory.length > 0) {
      prompt += 'Conversation history:\n';
      for (const msg of conversationHistory) {
        if (msg.senderType === 'user') {
          prompt += `User: ${msg.content}\n`;
        } else if (msg.senderType === 'ai') {
          prompt += `AI: ${msg.content}\n`;
        }
      }
      prompt += '\n';
    }

    prompt += `USER QUESTION: ${userQuery}

Provide a clear, well-structured answer. Reference specific sources when relevant (e.g., "According to Video 1...").
If sources don't fully answer the question, say so honestly.`;
    
    const ollamaClient = new OllamaAPIClient();
    const response = await ollamaClient.generate(model, prompt, {
      temperature: 0.7,
      maxTokens: 1000,
      think: false
    });
    
    // Return just response string (no studyId for non-agentic tiers)
    return { response: response.response, studyId: null };
  }
  
  /**
   * Format retrieved sources into readable context string
   * 
   * @param {Array} sources - Retrieved sources
   * @param {string} level - 'summary' | 'section' | 'chunk'
   * @returns {string} Formatted context
   * @private
   */
  static _formatSourcesToContext(sources, level) {
    if (sources.length === 0) {
      return '(No sources found)';
    }
    
    switch (level) {
      case 'summary':
        // searchSummaries returns: { videoId, videoTitle, score }
        // We need to display title and summary text
        return sources.map((src, i) => 
          `[Video ${i + 1}] ${src.videoTitle || src.title || 'Untitled'}\n${src.summary ? src.summary.slice(0, 500) + '...' : src.summaryText ? src.summaryText.slice(0, 500) + '...' : '(No summary available)'}`
        ).join('\n\n');
      
      case 'section':
        return sources.map((src, i) => 
          `[Source ${i + 1}] ${src.videoTitle} - ${src.sectionTitle}\n${src.sectionText || src.text || '(No text)'}`
        ).join('\n\n');
      
      case 'chunk':
        return sources.map((src, i) => {
          const timestamp = `${Math.floor(src.startTimestamp / 60)}:${String(Math.floor(src.startTimestamp % 60)).padStart(2, '0')}`;
          return `[Chunk ${i + 1}] ${src.videoTitle || 'Video'} @ ${timestamp}\n${src.transcriptText}`;
        }).join('\n\n');
      
      default:
        return sources.map((src, i) => `[Source ${i + 1}] ${JSON.stringify(src)}`).join('\n\n');
    }
  }

  // ==================== PHASE 8.0 HELPER METHODS ====================

  /**
   * Format a single source for context
   * @private
   */
  _formatSource(source, sourceNumber) {
    // Always display the original similarity score (0-1 scale) for readability
    // Even if reRankScore is present, show the base similarity score
    const displayScore = (source.score || 0).toFixed(2);

    let formatted = `[Source ${sourceNumber}] Video: "${source.title}" by ${source.channelTitle}\n`;
    
    // Add chunk metadata
    if (source.chunkNumber !== undefined && source.chunkNumber !== null) {
      formatted += `Chunk ${source.chunkNumber + 1}`;
    } else {
      formatted += 'Full summary';
    }

    // Add chunk type
    if (source.chunkType) {
      formatted += ` (${source.chunkType}`;
    }

    // Add timestamp for transcripts
    if (source.chunkType === 'transcript' && source.timestamp !== null && source.timestamp !== undefined) {
      const time = this._formatTimestamp(source.timestamp);
      formatted += ` @ ${time}`;
    }

    // Close parenthesis and add similarity score
    if (source.chunkType) {
      formatted += `, similarity: ${displayScore})`;
    } else {
      formatted += ` (similarity: ${displayScore})`;
    }

    formatted += `: "${source.chunkText}"`;

    return formatted;
  }

  /**
   * Format timestamp in HH:MM:SS or MM:SS
   * @private
   */
  _formatTimestamp(seconds) {
    if (typeof seconds !== 'number' || seconds < 0) {
      return '0:00';
    }

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    } else {
      return `${minutes}:${secs.toString().padStart(2, '0')}`;
    }
  }

  /**
   * Estimate token count from text (rough: ~4 chars per token)
   * @private
   */
  _estimateTokens(text) {
    if (!text || typeof text !== 'string') {
      return 0;
    }
    return Math.ceil(text.length / this.charsPerToken);
  }
}

export { RAGService };
