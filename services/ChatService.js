/**
 * ChatService - Main orchestrator for conversational RAG pipeline
 * 
 * Orchestrates the full RAG pipeline from user query to AI response:
 * 1. Generate query embedding (EmbeddingService)
 * 2. Semantic search (EmbeddingStore.searchSimilar)
 * 3. Metadata boosting (RAGService.applyMetadataBoosting)
 * 4. Re-ranking (ReRankingService.reRank)
 * 5. Context building (RAGService.buildContext)
 * 6. Streaming response (OllamaAPIClient /api/chat SSE)
 * 
 * Contract: specs/007-phase-8-conversational/contracts/service-contracts.md
 * 
 * Features:
 * - Progressive enhancement (summary → transcript for follow-ups)
 * - Streaming responses with progress callbacks
 * - Conversation context management
 * - Error handling with graceful degradation
 * - Performance tracking
 * 
 * Version: 1.0.0
 * Target: Chrome Extension MV3, Vanilla JavaScript
 */

import { EmbeddingService } from './EmbeddingService.js';
import { EmbeddingStore } from './EmbeddingStore.js';
import { RAGService } from './RAGService.js';
import { ReRankingService } from './ReRankingService.js';
import { OllamaAPIClient } from './OllamaAPIClient.js';
import { ConversationManager } from '../lib/ConversationManager.js';
import { VideoEntryRepository } from '../models/VideoEntryRepository.js';
import { CategoryRepository } from '../models/CategoryRepository.js';
import { TagRepository } from '../models/TagRepository.js';
import { CollectionRepository } from '../models/CollectionRepository.js';

/**
 * Custom error classes
 */
class ValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

class OllamaOfflineError extends Error {
  constructor(message = 'Ollama service is not running') {
    super(message);
    this.name = 'OllamaOfflineError';
    this.recoverable = true;
  }
}

class NoVideosError extends Error {
  constructor(message = 'No videos in library') {
    super(message);
    this.name = 'NoVideosError';
    this.userMessage = "Sorry, but I couldn't find any saved videos in your library yet. Try saving some videos first!";
  }
}

class NoMatchesError extends Error {
  constructor(threshold = 0.7, message = null) {
    super(message || `No matches above threshold ${threshold}`);
    this.name = 'NoMatchesError';
    this.threshold = threshold;
    this.userMessage = "I couldn't find any videos in your library that match your question. Try asking about a different topic or adding more videos.";
  }
}

class StreamingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StreamingError';
    this.recoverable = true; // Can retry
  }
}

class NotFoundError extends Error {
  constructor(message, resourceType) {
    super(message);
    this.name = 'NotFoundError';
    this.resourceType = resourceType;
  }
}

class InvalidMessageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidMessageError';
  }
}

/**
 * ChatService - Main RAG orchestrator
 */
class ChatService {
  constructor(options = {}) {
    // Service dependencies
    this.ollamaClient = options.ollamaClient || new OllamaAPIClient();
    this.ragService = options.ragService || new RAGService();
    this.reRankingService = options.reRankingService || new ReRankingService();
    this.conversationManager = options.conversationManager || new ConversationManager();
    
    // Repositories
    this.videoRepository = new VideoEntryRepository();
    this.categoryRepository = new CategoryRepository();
    this.tagRepository = new TagRepository();
    this.collectionRepository = new CollectionRepository();
    
    // Configuration
    this.chatModel = options.chatModel || 'qwen3:4B';
    this.defaultTemperature = options.temperature || 0.7;
    this.topK = options.topK || 5;
    this.minSimilarity = options.minSimilarity || 0.3; // Lowered from 0.7 for better recall
    this.candidatesForReRank = options.candidatesForReRank || 10;
    this.debug = options.debug || false;
    
    // State
    this.currentSessionId = null;
    this.abortController = null;
  }

  /**
   * Main entry point: Ask a question and get AI-generated answer
   * 
   * @param {string} question - User's natural language question
   * @param {Object} options - Configuration options
   * @param {string} options.sessionId - Existing session ID for follow-ups
   * @param {Function} options.onProgress - Callback(phase: string) for progress updates
   * @param {Function} options.onStreamChunk - Callback(chunk: string) for streaming tokens
   * @param {string} options.model - Model to use (default: 'qwen3:4b')
   * @param {number} options.temperature - Temperature (0-1, default: 0.7)
   * @param {number} options.topK - Top-K results (3-10, default: 5)
   * @returns {Promise<ChatResponse>}
   * 
   * @throws {ValidationError} - Invalid question (empty, too long)
   * @throws {OllamaOfflineError} - Ollama service unreachable
   * @throws {NoVideosError} - User has no videos in library
   * @throws {NoMatchesError} - No semantic matches above threshold
   * @throws {StreamingError} - SSE stream failed mid-response
   */
  async askQuestion(question, options = {}) {
    const startTime = performance.now();
    
    // === PHASE 1: INPUT VALIDATION ===
    this._validateQuestion(question);
    
    const {
      sessionId = null,
      onProgress = null,
      onStreamChunk = null,
      model = this.chatModel,
      temperature = this.defaultTemperature,
      topK = this.topK
    } = options;
    
    // === PHASE 2: CHECK PREREQUISITES ===
    // Check Ollama availability
    const isOllamaAvailable = await this.ollamaClient.isAvailable({ timeout: 2000 });
    if (!isOllamaAvailable) {
      throw new OllamaOfflineError('Ollama is not running. Please start Ollama to use the chat feature.');
    }
    
    // Check video library
    const allVideos = await this.videoRepository.getAll();
    if (!allVideos || allVideos.length === 0) {
      throw new NoVideosError();
    }
    
    // === PHASE 3: SESSION MANAGEMENT ===
    let activeSessionId = sessionId;
    if (!activeSessionId) {
      const conversation = await this.conversationManager.createConversation({
        startedFrom: 'chat',
        firstQuestion: question.substring(0, 100)
      });
      activeSessionId = conversation.sessionId;
    }
    
    this.currentSessionId = activeSessionId;
    
    // Save user message
    const userMessage = await this.conversationManager.addMessage(
      activeSessionId,
      'user',
      question
    );
    
    try {
      // === PHASE 4: GENERATE QUERY EMBEDDING ===
      if (onProgress) onProgress('embedding');
      
      if (this.debug) {
        console.log('[ChatService] Generating query embedding...');
      }
      
      const queryEmbedding = await EmbeddingService.generateEmbedding(question);
      if (!queryEmbedding) {
        throw new Error('Failed to generate query embedding');
      }
      
      // === PHASE 5: SEMANTIC SEARCH ===
      if (onProgress) onProgress('search');
      
      if (this.debug) {
        console.log('[ChatService] Searching video library...');
      }
      
      const searchResults = await EmbeddingStore.findSimilar(
        queryEmbedding,
        this.candidatesForReRank,
        this.minSimilarity
      );
      
      if (!searchResults || searchResults.length === 0) {
        throw new NoMatchesError(this.minSimilarity);
      }
      
      // === PHASE 6: METADATA BOOSTING ===
      const queryContext = await this._buildQueryContext(question, activeSessionId);
      
      // Convert search results to format expected by metadata boosting
      const scoresForBoosting = searchResults.map(result => ({
        videoId: result.video.youtubeId,
        score: result.similarityScore,
        category: result.video.category,
        tags: result.video.tags,
        collectionId: result.video.collectionId || null
      }));
      
      const boostedScores = this.ragService.applyMetadataBoosting(scoresForBoosting, queryContext);
      
      // Merge boosted scores back into search results
      const boostedResults = searchResults.map((result, index) => ({
        ...result,
        boostedScore: boostedScores[index].boostedScore
      }));
      
      // Sort by boosted score
      boostedResults.sort((a, b) => b.boostedScore - a.boostedScore);
      
      // === PHASE 7: RE-RANKING ===
      if (this.debug) {
        console.log(`[ChatService] Re-ranking top ${boostedResults.length} candidates...`);
      }
      
      // Convert to Source format for re-ranking
      const candidates = boostedResults.map(result => ({
        videoId: result.video.youtubeId,
        title: result.video.title,
        channelTitle: result.video.channelTitle,
        chunkNumber: result.matchedChunkIndex,
        chunkType: 'summary', // Phase 8 Tier 2: Summary only (no transcripts yet)
        chunkText: result.matchedChunk,
        score: result.similarityScore,
        timestamp: null // No timestamps for summary chunks
      }));
      
      const reRankedSources = await this.reRankingService.reRank(
        question,
        candidates,
        topK
      );
      
      if (this.debug) {
        console.log(`[ChatService] Re-ranked to top ${reRankedSources.length} sources`);
      }
      
      // === PHASE 8: BUILD CONTEXT ===
      const context = this.ragService.buildContext(reRankedSources, 6000);
      
      // Get conversation history
      const conversationHistory = await this.conversationManager.getConversationHistory(
        activeSessionId,
        10 // Last 10 messages or summary
      );
      
      // Filter to only user/ai messages (exclude synthetic summary messages)
      const relevantHistory = conversationHistory.filter(msg => 
        msg.senderType === 'user' || msg.senderType === 'ai'
      );
      
      const prompt = this.ragService.buildPrompt(context, question, relevantHistory);
      
      if (this.debug) {
        console.log('[ChatService] Prompt length:', prompt.length, 'chars');
      }
      
      // === PHASE 9: STREAMING RESPONSE ===
      if (onProgress) onProgress('streaming');
      
      if (this.debug) {
        console.log('[ChatService] Streaming response from Ollama...');
      }
      
      const answerText = await this._streamResponse(prompt, {
        model,
        temperature,
        onStreamChunk
      });
      
      // === PHASE 10: SAVE AI RESPONSE ===
      const aiMessage = await this.conversationManager.addMessage(
        activeSessionId,
        'ai',
        answerText,
        reRankedSources
      );
      
      // === PHASE 11: BUILD RESPONSE ===
      const totalLatency = performance.now() - startTime;
      
      const response = {
        messageId: aiMessage.messageId,
        sessionId: activeSessionId,
        answer: answerText,
        sources: reRankedSources,
        conversationContext: relevantHistory,
        metadata: {
          latency: Math.round(totalLatency),
          tokenCount: this._estimateTokens(answerText),
          model: model
        }
      };
      
      if (this.debug) {
        console.log(`[ChatService] ✅ Complete in ${totalLatency.toFixed(0)}ms`);
      }
      
      return response;
      
    } catch (error) {
      // Clean up on error
      if (this.debug) {
        console.error('[ChatService] ❌ Error:', error);
      }
      
      // Re-throw known error types
      if (error instanceof ValidationError ||
          error instanceof OllamaOfflineError ||
          error instanceof NoVideosError ||
          error instanceof NoMatchesError ||
          error instanceof StreamingError) {
        throw error;
      }
      
      // Wrap unknown errors
      throw new Error(`Chat service error: ${error.message}`);
    }
  }

  /**
   * Regenerate answer for existing question
   * Reuses semantic search results, varies temperature for different phrasing
   * 
   * @param {string} messageId - Original AI message to regenerate
   * @param {Object} options - Same as askQuestion options
   * @returns {Promise<ChatResponse>}
   * 
   * @throws {NotFoundError} - messageId doesn't exist
   * @throws {InvalidMessageError} - messageId is not an AI message
   */
  async regenerateAnswer(messageId, options = {}) {
    // Get original message
    const allMessages = await this.conversationManager.repository.getAllMessages();
    const originalMessage = allMessages.find(m => m.messageId === messageId);
    
    if (!originalMessage) {
      throw new NotFoundError(`Message ${messageId} not found`, 'message');
    }
    
    if (originalMessage.senderType !== 'ai') {
      throw new InvalidMessageError('Can only regenerate AI messages');
    }
    
    // Get the user question that preceded this AI message
    const sessionMessages = await this.conversationManager.getConversationHistory(
      originalMessage.sessionId,
      100 // Get all messages
    );
    
    // Find the user message immediately before this AI message
    const messageIndex = sessionMessages.findIndex(m => m.messageId === messageId);
    if (messageIndex <= 0) {
      throw new Error('Cannot find user question for this AI message');
    }
    
    const userQuestion = sessionMessages[messageIndex - 1].content;
    
    // Regenerate with slightly higher temperature for variation
    const regenerateOptions = {
      ...options,
      sessionId: originalMessage.sessionId,
      temperature: (options.temperature || this.defaultTemperature) + 0.1
    };
    
    // Ask the same question again (will get different answer due to temperature)
    const response = await this.askQuestion(userQuestion, regenerateOptions);
    
    // Mark the new message as regenerated
    const newMessage = await this.conversationManager.repository.getMessage(response.messageId);
    newMessage.regeneratedFrom = messageId;
    await this.conversationManager.repository.saveMessage(newMessage);
    
    return response;
  }

  /**
   * Start new conversation
   * Archives current conversation and starts fresh session
   * 
   * @returns {Promise<string>} - New sessionId (UUID)
   */
  async startNewConversation() {
    // Archive current conversation if exists
    if (this.currentSessionId) {
      await this.conversationManager.archiveConversation(this.currentSessionId);
      if (this.debug) {
        console.log('[ChatService] Archived conversation:', this.currentSessionId);
      }
    }
    
    // Create new conversation
    const conversation = await this.conversationManager.createConversation({
      startedFrom: 'new_chat_button'
    });
    
    this.currentSessionId = conversation.sessionId;
    
    if (this.debug) {
      console.log('[ChatService] Started new conversation:', conversation.sessionId);
    }
    
    return conversation.sessionId;
  }

  /**
   * Abort current streaming request
   */
  abortCurrentRequest() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
      
      if (this.debug) {
        console.log('[ChatService] Aborted current request');
      }
    }
  }

  // ==================== PRIVATE HELPER METHODS ====================

  /**
   * Validate question input
   * @private
   */
  _validateQuestion(question) {
    if (!question || typeof question !== 'string') {
      throw new ValidationError('question must be non-empty string', 'question');
    }
    
    const trimmed = question.trim();
    
    if (trimmed.length === 0) {
      throw new ValidationError('question cannot be empty', 'question');
    }
    
    if (trimmed.length > 1000) {
      throw new ValidationError('question cannot exceed 1000 characters', 'question');
    }
  }

  /**
   * Build query context for metadata boosting
   * @private
   */
  async _buildQueryContext(queryText, sessionId) {
    // Get conversation history to detect follow-ups
    const conversationHistory = await this.conversationManager.getConversationHistory(sessionId, 5);
    const isFollowUp = conversationHistory.length > 0;
    
    // Extract simple keywords (future: use LLM for better topic extraction)
    const detectedTopics = this._extractKeywords(queryText);
    
    // Get all categories and tags for matching
    const allCategories = await this.categoryRepository.getAll();
    const allTags = await this.tagRepository.getAll();
    
    // Match categories (case-insensitive substring match)
    const relatedCategories = allCategories
      .filter(cat => {
        const catName = cat.name.toLowerCase();
        const query = queryText.toLowerCase();
        return query.includes(catName) || catName.includes(query);
      })
      .map(cat => cat.name);
    
    // Match tags (case-insensitive substring match)
    const relatedTags = allTags
      .filter(tag => {
        const tagName = tag.name.toLowerCase();
        const query = queryText.toLowerCase();
        return query.includes(tagName) || tagName.includes(query);
      })
      .map(tag => tag.name);
    
    // Get active collection (if any - future feature)
    const activeCollection = null; // TODO: Implement collection filtering
    
    return {
      queryText,
      detectedTopics,
      relatedTags,
      relatedCategories,
      activeCollection,
      conversationContext: conversationHistory,
      isFollowUp
    };
  }

  /**
   * Extract simple keywords from query
   * @private
   */
  _extractKeywords(text) {
    // Remove common stop words
    const stopWords = new Set([
      'what', 'is', 'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'up', 'about', 'into', 'through', 'during', 'before',
      'after', 'above', 'below', 'between', 'under', 'again', 'further', 'then', 'once',
      'here', 'there', 'when', 'where', 'why', 'how', 'all', 'both', 'each', 'few', 'more',
      'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so',
      'than', 'too', 'very', 'can', 'will', 'just', 'should', 'now', 'do', 'does', 'did',
      'me', 'my', 'you', 'your', 'i'
    ]);
    
    // Extract words (alphanumeric + hyphen)
    const words = text.toLowerCase().match(/[a-z0-9-]+/g) || [];
    
    // Filter stop words and short words
    const keywords = words.filter(word => 
      !stopWords.has(word) && word.length > 2
    );
    
    // Return unique keywords
    return [...new Set(keywords)];
  }

  /**
   * Stream response from Ollama
   * @private
   */
  async _streamResponse(prompt, options = {}) {
    const {
      model = this.chatModel,
      temperature = this.defaultTemperature,
      onStreamChunk = null
    } = options;
    
    // Create abort controller for this request
    this.abortController = new AbortController();
    
    try {
      const response = await fetch(`${this.ollamaClient.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'user', content: prompt }
          ],
          stream: true,
          think: false,
          options: {
            temperature
          }
        }),
        signal: this.abortController.signal
      });
      
      if (!response.ok) {
        throw new StreamingError(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';
      let inThinkBlock = false;  // Track if we're inside <think> tags
      
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          break;
        }
        
        // Decode chunk
        const chunk = decoder.decode(value, { stream: true });
        
        // Parse SSE format (newline-delimited JSON)
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (!line.trim()) continue;
          
          try {
            const data = JSON.parse(line);
            
            // /api/generate uses 'response' field, /api/chat uses 'message.content'
            const token = data.response || data.message?.content;
            
            if (token) {
              fullResponse += token;
              
              // Filter thinking tags in real-time for streaming display
              let displayToken = token;
              
              // Check for opening think tag
              if (token.includes('<think>')) {
                inThinkBlock = true;
                displayToken = token.split('<think>')[0];  // Only show content before tag
              }
              
              // Check for closing think tag
              if (token.includes('</think>')) {
                inThinkBlock = false;
                const parts = token.split('</think>');
                displayToken = parts[1] || '';  // Only show content after tag
              }
              
              // Stream callback (skip content inside think blocks)
              if (onStreamChunk && !inThinkBlock && displayToken) {
                onStreamChunk(displayToken);
              }
            }
            
            // Check for completion
            if (data.done) {
              break;
            }
          } catch (parseError) {
            console.warn('[ChatService] Failed to parse SSE line:', line);
          }
        }
      }
      
      if (!fullResponse) {
        throw new StreamingError('Received empty response from Ollama');
      }
      
      // Clean thinking tags (defensive measure for older Ollama versions)
      // With think=false API parameter, Qwen3 should not output <think> blocks
      // Remove all <think>...</think> blocks including empty ones and surrounding whitespace
      fullResponse = fullResponse
        .replace(/<think>[\s\S]*?<\/think>\s*/gi, '')
        .trim();
      
      return fullResponse;
      
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new StreamingError('Request was aborted');
      }
      
      if (error instanceof StreamingError) {
        throw error;
      }
      
      throw new StreamingError(`Streaming failed: ${error.message}`);
      
    } finally {
      this.abortController = null;
    }
  }

  /**
   * Estimate token count (rough: 1 token ≈ 4 chars)
   * @private
   */
  _estimateTokens(text) {
    if (!text) return 0;
    return Math.ceil(text.length / 4);
  }

  /**
   * Set debug mode
   */
  setDebug(enabled) {
    this.debug = enabled;
  }
}

// Export service and error classes
export {
  ChatService,
  ValidationError,
  OllamaOfflineError,
  NoVideosError,
  NoMatchesError,
  StreamingError,
  NotFoundError,
  InvalidMessageError
};
