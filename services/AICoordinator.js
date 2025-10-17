// AICoordinator.js - AI Service Orchestration for YouTube Knowledge Shelf
// Coordinates existing AI services (DynamicSummarizer, ConnectionDiscovery, etc.) 
// for enhanced UI integration without modifying core AI functionality

import { DynamicSummarizer } from './DynamicSummarizer.js';
import { ConnectionDiscoverySystem } from './ConnectionDiscovery.js';
import { AIPromptTemplates } from './AIPromptTemplates.js';
import { getOllamaStatusCache, setOllamaStatusCache } from './OllamaStatusCache.js';

/**
 * AICoordinator - Orchestrates existing AI services for UI integration
 * 
 * Core Principle: Enhance, Don't Replace
 * - Preserves all existing AI service functionality
 * - Provides simplified UI-focused interfaces 
 * - Coordinates multiple AI services for complex operations
 * - Manages AI availability detection and graceful degradation
 */
class AICoordinator {
  constructor() {
    this.services = {
      summarizer: new DynamicSummarizer(),
      connectionDiscovery: new ConnectionDiscoverySystem(),
      promptTemplates: new AIPromptTemplates()
    };
    
    this.availability = {
      ollama: null,           // null = unknown, true = available, false = unavailable
      lastChecked: null,
      models: [],
      preferredModel: 'qwen3:4B'
    };

    this.hydrateAvailabilityFromCache();
    
    this.processingQueue = new Map();  // Track ongoing AI operations
    this.cache = new Map();            // Cache recent AI results
    this.maxCacheSize = 100;
    
    // Initialize availability check
    this.checkOllamaAvailability();
  }

  /**
   * Orchestrate complete AI processing for a video entry
   * Coordinates multiple AI services for comprehensive analysis
   */
  async processVideoEntry(videoData, options = {}) {
    const processingId = this.generateProcessingId();
    
    try {
      // Emit processing started event
      this.emitProcessingEvent(processingId, 'processing', {
        videoEntryId: videoData.videoEntryId,
        progress: 0
      });

      const results = {
        processingId,
        videoEntryId: videoData.videoEntryId,
        aiInsights: {},
        connections: {},
        processingMetadata: {
          startTime: Date.now(),
          services: [],
          errors: []
        }
      };

      // Check AI availability first
      if (!await this.isAIAvailable()) {
        throw new Error('AI services unavailable - Ollama not connected');
      }

      let progress = 10;
      this.updateProgress(processingId, progress);

      // Phase 1: Generate AI insights using existing DynamicSummarizer
      if (options.generateInsights !== false) {
        try {
          const insightPromises = this.generateAllInsights(videoData, options);
          results.aiInsights = await insightPromises;
          results.processingMetadata.services.push('DynamicSummarizer');
          
          progress = 60;
          this.updateProgress(processingId, progress);
        } catch (error) {
          console.error('AI insight generation failed:', error);
          results.processingMetadata.errors.push({
            service: 'DynamicSummarizer',
            error: error.message
          });
        }
      }

      // Phase 2: Discover connections using existing ConnectionDiscovery
      if (options.discoverConnections !== false) {
        try {
          const connectionResult = await this.services.connectionDiscovery.discoverConnections({
            sourceVideoId: videoData.videoEntryId,
            maxSuggestions: options.maxConnections || 5,
            minConfidence: options.minConnectionConfidence || 0.6
          });
          
          results.connections = this.formatConnectionsForUI(connectionResult);
          results.processingMetadata.services.push('ConnectionDiscovery');
          
          progress = 90;
          this.updateProgress(processingId, progress);
        } catch (error) {
          console.error('Connection discovery failed:', error);
          results.processingMetadata.errors.push({
            service: 'ConnectionDiscovery', 
            error: error.message
          });
        }
      }

      // Finalize processing
      results.processingMetadata.endTime = Date.now();
      results.processingMetadata.duration = results.processingMetadata.endTime - results.processingMetadata.startTime;
      
      progress = 100;
      this.updateProgress(processingId, progress);

      // Cache results for future use
      this.cacheResult(videoData.videoEntryId, results);

      // Emit completion event
      this.emitProcessingEvent(processingId, 'complete', results);

      return results;

    } catch (error) {
      console.error('AI processing failed:', error);
      
      // Emit error event
      this.emitProcessingEvent(processingId, 'error', {
        error: error.message,
        videoEntryId: videoData.videoEntryId
      });
      
      throw error;
    } finally {
      // Clean up processing queue
      this.processingQueue.delete(processingId);
    }
  }

  /**
   * Generate all directional insights using existing DynamicSummarizer
   * Leverages existing AI architecture without modification
   */
  async generateAllInsights(videoData, options = {}) {
    const insights = {
      directionalSummaries: {},
      confidence: 0,
      processingStatus: 'complete',
      lastProcessed: new Date().toISOString(),
      ollamaModel: this.availability.preferredModel,
      promptVersion: this.services.promptTemplates.getVersion()
    };

    // Use existing directional summary system
    const directions = options.directions || [
      'technical', 'educational', 'business', 'research', 'personal', 'creative'
    ];

    const summaryPromises = directions.map(async (direction) => {
      try {
        const context = {
          direction,
          temperature: options.temperature || 0.7,
          maxTokens: options.maxTokens || 500,
          userContext: options.userContext || {}
        };

        const result = await this.services.summarizer.generateSummary(
          videoData, 
          context, 
          { model: this.availability.preferredModel }
        );

        return {
          direction,
          summary: result.summary,
          confidence: result.confidence
        };
      } catch (error) {
        console.error(`Failed to generate ${direction} summary:`, error);
        return {
          direction,
          summary: 'Summary generation failed',
          confidence: 0
        };
      }
    });

    const summaryResults = await Promise.all(summaryPromises);
    
    // Aggregate results
    let totalConfidence = 0;
    let successCount = 0;

    summaryResults.forEach(result => {
      insights.directionalSummaries[result.direction] = result.summary;
      if (result.confidence > 0) {
        totalConfidence += result.confidence;
        successCount++;
      }
    });

    // Calculate overall confidence
    insights.confidence = successCount > 0 ? totalConfidence / successCount : 0;

    return insights;
  }

  hydrateAvailabilityFromCache() {
    const cached = getOllamaStatusCache();
    if (!cached) {
      return;
    }

    this.availability.ollama = cached.connected;
    this.availability.lastChecked = cached.lastChecked
      ? new Date(cached.lastChecked).toISOString()
      : this.availability.lastChecked;
    this.availability.models = cached.models.length > 0 ? cached.models : this.availability.models;

    if (cached.recommendedModel) {
      this.availability.preferredModel = cached.recommendedModel;
    }
  }

  /**
   * Process conversational AI query (Tier 3 functionality)
   * Coordinates multiple services for natural language understanding
   */
  async processConversationalQuery(userInput, context = {}) {
    const sessionId = context.sessionId || this.generateSessionId();
    
    try {
      if (!await this.isAIAvailable()) {
        return this.generateOfflineResponse(userInput, context);
      }

      // Analyze user intent using existing prompt system
      const intent = await this.analyzeUserIntent(userInput, context);
      
      // Generate response based on intent
      const response = await this.generateContextualResponse(userInput, intent, context);
      
      // Find relevant videos using existing systems
      const relevantVideos = await this.findRelevantVideos(userInput, context);

      return {
        sessionId,
        userInput,
        intent: intent.type,
        response: {
          answer: response.answer,
          relevantVideos: relevantVideos.map(v => v.videoEntryId),
          suggestedQueries: response.suggestedQueries,
          confidence: response.confidence,
          processingTime: response.processingTime
        },
        context: {
          ...context,
          aiModel: this.availability.preferredModel,
          promptVersion: this.services.promptTemplates.getVersion()
        }
      };

    } catch (error) {
      console.error('Conversational query processing failed:', error);
      return this.generateErrorResponse(userInput, error, context);
    }
  }

  /**
   * Get processing status for ongoing AI operations
   */
  getProcessingStatus(processingId) {
    return this.processingQueue.get(processingId) || { status: 'unknown' };
  }

  /**
   * Check and update Ollama availability
   */
  async checkOllamaAvailability() {
    try {
      const response = await fetch('http://127.0.0.1:11434/api/tags', {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
      });

      if (response.ok) {
        const data = await response.json();
        
        this.availability.ollama = true;
        this.availability.models = data.models?.map(m => m.name) || [];
        this.availability.lastChecked = new Date().toISOString();
        
        // Update preferred model if needed
        if (this.availability.models.length > 0 && 
            !this.availability.models.includes(this.availability.preferredModel)) {
          this.availability.preferredModel = this.availability.models[0];
        }

        setOllamaStatusCache({
          connected: true,
          lastChecked: Date.now(),
          models: this.availability.models,
          healthScore: 1,
          recommendedModel: this.availability.preferredModel,
          source: 'AICoordinator'
        });

        // Emit availability event
        this.emitOllamaEvent(true, this.availability.models);
        
        return true;
      } else {
        throw new Error(`Ollama API error: ${response.status}`);
      }
    } catch (error) {
      console.error('Ollama availability check failed:', error);
      
      this.availability.ollama = false;
      this.availability.models = [];
      this.availability.lastChecked = new Date().toISOString();

      setOllamaStatusCache({
        connected: false,
        lastChecked: Date.now(),
        models: [],
        healthScore: 0,
        recommendedModel: null,
        source: 'AICoordinator'
      });
      
      // Emit unavailability event
      this.emitOllamaEvent(false, [], error.message);
      
      return false;
    }
  }

  /**
   * Check if AI services are currently available
   */
  async isAIAvailable() {
    // Check cached status first
    if (this.availability.ollama !== null && this.availability.lastChecked) {
      const cacheAge = Date.now() - new Date(this.availability.lastChecked).getTime();
      if (cacheAge < 30000) { // 30 second cache
        return this.availability.ollama;
      }
    }

    // Attempt to hydrate from shared cache if local cache stale or unknown
    const sharedCache = getOllamaStatusCache();
    if (sharedCache && sharedCache.lastChecked) {
      const sharedAge = Date.now() - sharedCache.lastChecked;
      if (sharedAge < 30000) {
        this.availability.ollama = sharedCache.connected;
        this.availability.models = sharedCache.models;
        this.availability.lastChecked = new Date(sharedCache.lastChecked).toISOString();
        if (sharedCache.recommendedModel) {
          this.availability.preferredModel = sharedCache.recommendedModel;
        }
        return sharedCache.connected;
      }
    }
    
    // Refresh availability status
    return await this.checkOllamaAvailability();
  }

  /**
   * Get current tier status based on AI availability
   */
  async getTierStatus() {
    const isAIAvailable = await this.isAIAvailable();
    
    return {
      currentTier: isAIAvailable ? 3 : 1, // Full features if AI available, basic otherwise
      availableTiers: isAIAvailable ? [1, 2, 3] : [1],
      aiStatus: {
        connected: isAIAvailable,
        models: this.availability.models,
        preferredModel: this.availability.preferredModel,
        lastChecked: this.availability.lastChecked
      },
      capabilities: {
        tier1: ['video-capture', 'search', 'collections', 'manual-tagging'],
        tier2: isAIAvailable ? ['ai-insights', 'smart-summaries', 'connections'] : [],
        tier3: isAIAvailable ? ['conversational-queries', 'learning-paths'] : []
      }
    };
  }

  // Helper Methods

  generateProcessingId() {
    return 'ai_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  generateSessionId() {
    return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  updateProgress(processingId, progress) {
    const status = this.processingQueue.get(processingId) || {};
    status.progress = progress;
    this.processingQueue.set(processingId, status);
    
    this.emitProcessingEvent(processingId, 'progress', { progress });
  }

  formatConnectionsForUI(connectionResult) {
    return {
      relatedVideos: connectionResult.suggestions.map(s => s.targetVideoId),
      similarityScores: connectionResult.suggestions.reduce((acc, s) => {
        acc[s.targetVideoId] = s.confidence * s.strength / 10;
        return acc;
      }, {}),
      learningPath: {
        prerequisites: connectionResult.suggestions
          .filter(s => s.connectionType === 'leads-to')
          .map(s => s.targetVideoId),
        nextSteps: connectionResult.suggestions
          .filter(s => s.connectionType === 'follows-from')
          .map(s => s.targetVideoId)
      },
      discoveryMetadata: connectionResult.discoveryMetadata
    };
  }

  cacheResult(videoEntryId, results) {
    // Simple LRU cache implementation
    if (this.cache.size >= this.maxCacheSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    
    this.cache.set(videoEntryId, {
      ...results,
      cachedAt: Date.now()
    });
  }

  getCachedResult(videoEntryId, maxAge = 3600000) { // 1 hour default
    const cached = this.cache.get(videoEntryId);
    if (cached && (Date.now() - cached.cachedAt) < maxAge) {
      return cached;
    }
    return null;
  }

  // Intent Analysis and Response Generation

  async analyzeUserIntent(userInput, context) {
    const intentPrompt = `
Analyze the user's intent from this query: "${userInput}"

Context: ${JSON.stringify(context, null, 2)}

Classify the intent as one of:
- search: Find specific videos
- learn: Educational questions  
- explore: Browse and discover
- analyze: Deep analysis request
- connect: Find relationships

Respond with JSON: { "type": "intent", "confidence": 0.8, "parameters": {} }
`;

    try {
      const response = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.availability.preferredModel,
          prompt: intentPrompt,
          stream: false,
          options: { temperature: 0.3 }
        })
      });

      const result = await response.json();
      return JSON.parse(result.response);
    } catch (error) {
      console.error('Intent analysis failed:', error);
      return { type: 'search', confidence: 0.5, parameters: {} };
    }
  }

  async generateContextualResponse(userInput, intent, context) {
    const responsePrompt = `
Generate a helpful response to this user query: "${userInput}"

Intent: ${intent.type}
Context: ${JSON.stringify(context, null, 2)}

Provide:
1. A helpful answer
2. 3 suggested follow-up questions
3. Confidence in the response

Keep responses concise and actionable.
`;

    try {
      const startTime = performance.now();
      
      const response = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.availability.preferredModel,
          prompt: responsePrompt,
          stream: false,
          options: { temperature: 0.7 }
        })
      });

      const result = await response.json();
      const processingTime = performance.now() - startTime;

      return {
        answer: result.response,
        suggestedQueries: this.extractSuggestedQueries(result.response),
        confidence: 0.8,
        processingTime
      };
    } catch (error) {
      console.error('Response generation failed:', error);
      return {
        answer: "I'm having trouble processing your query right now. Please try a simpler search.",
        suggestedQueries: ["Search videos", "Browse collections", "Get help"],
        confidence: 0.3,
        processingTime: 0
      };
    }
  }

  async findRelevantVideos(userInput, context) {
    // This would integrate with existing video search functionality
    // For now, return empty array - would connect to VideoEntryRepository
    return [];
  }

  extractSuggestedQueries(responseText) {
    // Simple extraction of suggested questions
    const suggestions = [];
    const lines = responseText.split('\n');
    
    lines.forEach(line => {
      if (line.includes('?') && line.length < 100) {
        suggestions.push(line.trim().replace(/^\d+\.\s*/, ''));
      }
    });
    
    return suggestions.slice(0, 3);
  }

  generateOfflineResponse(userInput, context) {
    return {
      sessionId: context.sessionId || this.generateSessionId(),
      userInput,
      intent: 'search',
      response: {
        answer: "AI features are currently unavailable. You can still search your video collection and browse your saved content.",
        relevantVideos: [],
        suggestedQueries: [
          "Search my videos", 
          "Browse collections", 
          "View recent videos"
        ],
        confidence: 0.5,
        processingTime: 0
      },
      context: {
        ...context,
        offline: true,
        tierAvailable: 1
      }
    };
  }

  generateErrorResponse(userInput, error, context) {
    return {
      sessionId: context.sessionId || this.generateSessionId(),
      userInput,
      intent: 'error',
      response: {
        answer: `Sorry, I encountered an error: ${error.message}. Please try again or use basic search functionality.`,
        relevantVideos: [],
        suggestedQueries: [
          "Try a simpler query",
          "Search videos",
          "Browse collections"
        ],
        confidence: 0,
        processingTime: 0
      },
      context: {
        ...context,
        error: error.message
      }
    };
  }

  // Event Emission (for UI integration)

  emitProcessingEvent(processingId, status, data = {}) {
    const eventData = {
      processingId,
      status,
      timestamp: Date.now(),
      ...data
    };
    
    // Emit to document for UI components to listen (browser environment)
    if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') {
      try {
        const event = new CustomEvent('ai-processing-update', { detail: eventData });
        document.dispatchEvent(event);
      } catch (error) {
        // JSDOM environment may have issues with CustomEvent - log and continue
        if (process && process.env && process.env.NODE_ENV !== 'production') {
          console.warn('[AICoordinator] Failed to dispatch processing event:', error.message);
        }
      }
    }
    
    // Also store in processing queue for polling
    this.processingQueue.set(processingId, {
      status,
      ...data,
      lastUpdate: Date.now()
    });
    
    // Console output for Node.js environment
    if (typeof document === 'undefined') {
      console.log('📡 AI Processing Event:', eventData);
    }
  }

  emitOllamaEvent(connected, models = [], error = null) {
    const eventData = {
      connected,
      models,
      error,
      timestamp: Date.now(),
      lastChecked: this.availability.lastChecked
    };
    
    if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') {
      try {
        const event = new CustomEvent('ollama-status-update', { detail: eventData });
        document.dispatchEvent(event);
      } catch (error) {
        // JSDOM environment may have issues with CustomEvent - log and continue
        if (process && process.env && process.env.NODE_ENV !== 'production') {
          console.warn('[AICoordinator] Failed to dispatch Ollama event:', error.message);
        }
      }
    }
    
    // Console output for Node.js environment
    if (typeof document === 'undefined') {
      console.log('📡 Ollama Status Event:', eventData);
    }
  }
}

export { AICoordinator };