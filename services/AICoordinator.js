// AICoordinator.js - AI Service Orchestration for YouTube Knowledge Shelf
// Coordinates existing AI services (DynamicSummarizer, ConnectionDiscovery, etc.) 
// for enhanced UI integration without modifying core AI functionality

import { DynamicSummarizer } from './DynamicSummarizer.js';
import { ConnectionDiscoverySystem } from './ConnectionDiscovery.js';
import { AIPromptTemplates } from './AIPromptTemplates.js';
import { AIModelSelector } from './AIModelSelector.js';
import { getOllamaStatusCache, setOllamaStatusCache } from './OllamaStatusCache.js';
import { ollamaClient } from './OllamaAPIClient.js';
import { AIConfig } from './AIConfiguration.js';

/**
 * AICoordinator - Orchestrates existing AI services for UI integration
 * 
 * Core Principle: Enhance, Don't Replace
 * - Preserves all existing AI service functionality
 * - Provides simplified UI-focused interfaces 
 * - Coordinates multiple AI services for complex operations
 * - Manages AI availability detection and graceful degradation
 * - Sequential processing pipeline: metadata → summary → category → tags
 */
class AICoordinator {
  constructor() {
    this.services = {
      summarizer: new DynamicSummarizer(),
      connectionDiscovery: new ConnectionDiscoverySystem(),
      promptTemplates: new AIPromptTemplates(),
      modelSelector: new AIModelSelector()
    };
    
    this.availability = {
      ollama: null,           // null = unknown, true = available, false = unavailable
      lastChecked: null,
      models: [],
      preferredModel: AIConfig.models.general.preferred
    };

    this.hydrateAvailabilityFromCache();
    
    this.processingQueue = new Map();  // Track ongoing AI operations
    this.cache = new Map();            // Cache recent AI results
    this.maxCacheSize = AIConfig.cache.maxSize;
    
    // Initialize availability check
    this.checkOllamaAvailability();
  }

  /**
   * Process video with sequential AI pipeline: metadata → summary → category → tags
   * NEW ARCHITECTURE: Context accumulation for better results
   * 
   * @param {Object} videoData - Video metadata (youtubeId, title, channelTitle, description, etc.)
   * @param {Object} options - Processing options
   * @param {Function} options.onProgress - Progress callback (progress, stage, data)
   * @param {boolean} options.generateSummary - Generate AI summary (default: true)
   * @param {boolean} options.generateCategory - Generate category (default: true)
   * @param {boolean} options.generateTags - Generate tags (default: true)
   * @param {boolean} options.discoverConnections - Discover connections (default: false)
   * @param {string[]} options.existingCategories - Existing categories for preference
   * @param {string[]} options.existingTags - Existing tags for deduplication
   * @param {string} options.guidance - User guidance for AI processing
   * @returns {Promise<Object>} Processing results with aiInsights
   */
  async processVideo(videoData, options = {}) {
    const processingId = this.generateProcessingId();
    const startTime = Date.now();
    
    try {
      // Track processing status
      this.processingQueue.set(processingId, {
        status: 'processing',
        progress: 0,
        stage: 'initializing',
        videoId: videoData.youtubeId
      });

      // Emit processing started event
      this.emitProcessingEvent(processingId, 'processing', {
        videoId: videoData.youtubeId,
        progress: 0,
        stage: 'initializing'
      });

      if (options.onProgress) {
        options.onProgress(0, 'initializing', { videoId: videoData.youtubeId });
      }

      const results = {
        processingId,
        videoId: videoData.youtubeId,
        aiInsights: {
          summary: null,
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0,
          processingStatus: 'pending',
          lastProcessed: null,
          ollamaModel: null,
          promptVersion: this.services.promptTemplates.getVersion(),
          errorMessage: null
        },
        processingMetadata: {
          startTime,
          endTime: null,
          duration: null,
          stages: [],
          errors: [],
          modelsUsed: []
        }
      };

      // Check AI availability first
      if (!await this.isAIAvailable()) {
        results.aiInsights.processingStatus = 'offline';
        results.aiInsights.errorMessage = 'Ollama not available - AI processing skipped';
        results.processingMetadata.endTime = Date.now();
        results.processingMetadata.duration = results.processingMetadata.endTime - startTime;
        
        this.emitProcessingEvent(processingId, 'offline', results);
        return results;
      }

      // Sequential processing pipeline with context accumulation
      const context = {
        summary: null,
        category: null,
        tags: []
      };

      let totalConfidence = 0;
      let successfulSteps = 0;

      // STEP 1: Generate Summary (20-50% progress)
      if (options.generateSummary !== false) {
        try {
          this.updateProgress(processingId, 20, 'generating-summary');
          if (options.onProgress) {
            options.onProgress(20, 'generating-summary', {});
          }

          const summaryResult = await this.generateSummary(videoData, options, processingId);
          
          if (summaryResult.success) {
            context.summary = summaryResult.summary;
            results.aiInsights.summary = summaryResult.summary;
            results.processingMetadata.modelsUsed.push(summaryResult.model);
            totalConfidence += summaryResult.confidence;
            successfulSteps++;
            
            results.processingMetadata.stages.push({
              stage: 'summary',
              success: true,
              model: summaryResult.model,
              duration: summaryResult.duration
            });
          } else {
            results.processingMetadata.errors.push({
              stage: 'summary',
              error: summaryResult.error
            });
            
            results.processingMetadata.stages.push({
              stage: 'summary',
              success: false,
              error: summaryResult.error
            });
          }

          this.updateProgress(processingId, 50, 'summary-complete');
          if (options.onProgress) {
            options.onProgress(50, 'summary-complete', { summary: context.summary });
          }
        } catch (error) {
          console.error('Summary generation failed:', error);
          results.processingMetadata.errors.push({
            stage: 'summary',
            error: error.message
          });
        }
      }

      // STEP 2: Generate Category (50-70% progress) - Uses summary context
      if (options.generateCategory !== false) {
        try {
          this.updateProgress(processingId, 50, 'generating-category');
          if (options.onProgress) {
            options.onProgress(50, 'generating-category', {});
          }

          const categoryResult = await this.generateCategory(videoData, context, options, processingId);
          
          if (categoryResult.success) {
            context.category = categoryResult.category;
            results.aiInsights.suggestedCategory = categoryResult.category;
            results.processingMetadata.modelsUsed.push(categoryResult.model);
            totalConfidence += categoryResult.confidence;
            successfulSteps++;
            
            results.processingMetadata.stages.push({
              stage: 'category',
              success: true,
              model: categoryResult.model,
              duration: categoryResult.duration
            });
          } else {
            results.processingMetadata.errors.push({
              stage: 'category',
              error: categoryResult.error
            });
            
            results.processingMetadata.stages.push({
              stage: 'category',
              success: false,
              error: categoryResult.error
            });
          }

          this.updateProgress(processingId, 70, 'category-complete');
          if (options.onProgress) {
            options.onProgress(70, 'category-complete', { category: context.category });
          }
        } catch (error) {
          console.error('Category generation failed:', error);
          results.processingMetadata.errors.push({
            stage: 'category',
            error: error.message
          });
        }
      }

      // STEP 3: Generate Tags (70-90% progress) - Uses summary + category context
      if (options.generateTags !== false) {
        try {
          this.updateProgress(processingId, 70, 'generating-tags');
          if (options.onProgress) {
            options.onProgress(70, 'generating-tags', {});
          }

          const tagsResult = await this.generateTags(videoData, context, options, processingId);
          
          if (tagsResult.success) {
            context.tags = tagsResult.tags;
            results.aiInsights.generatedTags = tagsResult.tags;
            results.processingMetadata.modelsUsed.push(tagsResult.model);
            totalConfidence += tagsResult.confidence;
            successfulSteps++;
            
            results.processingMetadata.stages.push({
              stage: 'tags',
              success: true,
              model: tagsResult.model,
              duration: tagsResult.duration
            });
          } else {
            results.processingMetadata.errors.push({
              stage: 'tags',
              error: tagsResult.error
            });
            
            results.processingMetadata.stages.push({
              stage: 'tags',
              success: false,
              error: tagsResult.error
            });
          }

          this.updateProgress(processingId, 90, 'tags-complete');
          if (options.onProgress) {
            options.onProgress(90, 'tags-complete', { tags: context.tags });
          }
        } catch (error) {
          console.error('Tag generation failed:', error);
          results.processingMetadata.errors.push({
            stage: 'tags',
            error: error.message
          });
        }
      }

      // Calculate overall confidence
      if (successfulSteps > 0) {
        results.aiInsights.confidence = totalConfidence / successfulSteps;
        results.aiInsights.processingStatus = 'complete';
      } else {
        results.aiInsights.confidence = 0;
        results.aiInsights.processingStatus = 'error';
        results.aiInsights.errorMessage = 'All processing steps failed';
      }

      results.aiInsights.lastProcessed = new Date().toISOString();
      results.aiInsights.ollamaModel = results.processingMetadata.modelsUsed.join(', ');

      // Finalize processing
      results.processingMetadata.endTime = Date.now();
      results.processingMetadata.duration = results.processingMetadata.endTime - startTime;
      
      this.updateProgress(processingId, 100, 'complete');
      if (options.onProgress) {
        options.onProgress(100, 'complete', results);
      }

      // Cache results for future use
      this.cacheResult(videoData.youtubeId, results);

      // Emit completion event
      this.emitProcessingEvent(processingId, 'complete', results);

      return results;

    } catch (error) {
      console.error('AI processing failed:', error);
      
      const errorResult = {
        processingId,
        videoId: videoData.youtubeId,
        aiInsights: {
          summary: null,
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0,
          processingStatus: 'error',
          errorMessage: error.message,
          lastProcessed: new Date().toISOString(),
          ollamaModel: null,
          promptVersion: this.services.promptTemplates.getVersion()
        },
        processingMetadata: {
          startTime,
          endTime: Date.now(),
          duration: Date.now() - startTime,
          stages: [],
          errors: [{ stage: 'overall', error: error.message }],
          modelsUsed: []
        }
      };
      
      // Emit error event
      this.emitProcessingEvent(processingId, 'error', errorResult);
      
      if (options.onProgress) {
        options.onProgress(0, 'error', { error: error.message });
      }
      
      return errorResult;
    } finally {
      // Clean up processing queue
      this.processingQueue.delete(processingId);
    }
  }

  /**
   * Generate summary using appropriate model
   * @private
   */
  async generateSummary(videoData, options, processingId) {
    const startTime = Date.now();
    
    try {
      // Select appropriate model for summary task
      const modelSelection = await this.services.modelSelector.selectModel('summary', {
        contentLength: videoData.description?.length || 0
      });

      // Generate prompt using directional prompt system
      const direction = options.preferredDirection || 'technical';
      const prompt = this.services.promptTemplates.generateDirectionalPrompt(
        videoData,
        direction,
        { guidance: options.guidance }
      );

      // Call Ollama API
      const response = await this.callOllamaGenerate(modelSelection.model, prompt);
      
      // Parse and validate response
      const summary = response.trim();
      
      if (!summary || summary.length < 10) {
        throw new Error('Summary too short or empty');
      }

      return {
        success: true,
        summary,
        model: modelSelection.model,
        confidence: 0.85,
        duration: Date.now() - startTime
      };
    } catch (error) {
      console.error('Summary generation failed:', error);
      return {
        success: false,
        error: error.message,
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Generate category using appropriate model and context
   * @private
   */
  async generateCategory(videoData, context, options, processingId) {
    const startTime = Date.now();
    
    try {
      // Select appropriate model for category task
      const modelSelection = await this.services.modelSelector.selectModel('category');

      // Generate prompt with context from summary
      const prompt = this.services.promptTemplates.generateCategoryPrompt(videoData, {
        summary: context.summary,
        existingCategories: options.existingCategories || [],
        guidance: options.guidance
      });

      // Call Ollama API
      const response = await this.callOllamaGenerate(modelSelection.model, prompt);
      
      // Parse and validate category
      const category = this.services.promptTemplates.parseCategoryResponse(response);

      return {
        success: true,
        category,
        model: modelSelection.model,
        confidence: 0.85,
        duration: Date.now() - startTime
      };
    } catch (error) {
      console.error('Category generation failed:', error);
      return {
        success: false,
        error: error.message,
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Generate tags using appropriate model and accumulated context
   * @private
   */
  async generateTags(videoData, context, options, processingId) {
    const startTime = Date.now();
    
    try {
      // Select appropriate model for tags task
      const modelSelection = await this.services.modelSelector.selectModel('tags');

      // Extract suggestedTags from videoData if available (from DescriptionFilter)
      const suggestedTags = videoData.extractedMetadata?.suggestedTags || 
                           videoData.filteredMetadata?.suggestedTags || 
                           [];

      // Generate prompt with full context from summary + category + suggestedTags
      const prompt = this.services.promptTemplates.generateTagsPrompt(videoData, {
        summary: context.summary,
        category: context.category,
        suggestedTags: suggestedTags, // Hashtags from description (hints, not required)
        userTags: options.userTags || [], // User's manual tags (MUST include)
        existingTags: options.existingTags || [],
        maxTags: options.maxTags || 8,
        guidance: options.guidance
      });

      // Call Ollama API
      const response = await this.callOllamaGenerate(modelSelection.model, prompt);
      
      // Parse and validate tags
      const tags = this.services.promptTemplates.parseTagsResponse(response, options.maxTags || 20);

      return {
        success: true,
        tags,
        model: modelSelection.model,
        confidence: 0.85,
        duration: Date.now() - startTime
      };
    } catch (error) {
      console.error('Tag generation failed:', error);
      return {
        success: false,
        error: error.message,
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Call Ollama generate API
   * @private
   */
  async callOllamaGenerate(model, prompt, options = {}) {
    const result = await ollamaClient.generate(model, prompt, {
      temperature: options.temperature || AIConfig.ollama.defaultTemperature,
      maxTokens: options.maxTokens,
      timeout: options.timeout
    });
    
    return result.response;
  }

  /**
   * LEGACY METHOD: Orchestrate complete AI processing for a video entry
   * Coordinates multiple AI services for comprehensive analysis
   * @deprecated Use processVideo() for new sequential pipeline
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
      const data = await ollamaClient.getTags({
        timeout: AIConfig.ollama.healthCheckTimeout
      });
      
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
      if (cacheAge < AIConfig.cache.ttl) {
        return this.availability.ollama;
      }
    }

    // Attempt to hydrate from shared cache if local cache stale or unknown
    const sharedCache = getOllamaStatusCache();
    if (sharedCache && sharedCache.lastChecked) {
      const sharedAge = Date.now() - sharedCache.lastChecked;
      if (sharedAge < AIConfig.cache.ttl) {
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

  updateProgress(processingId, progress, stage = null) {
    const status = this.processingQueue.get(processingId) || {};
    status.progress = progress;
    if (stage) {
      status.stage = stage;
    }
    this.processingQueue.set(processingId, status);
    
    this.emitProcessingEvent(processingId, 'progress', { progress, stage });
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
      const response = await this.callOllamaGenerate(
        this.availability.preferredModel,
        intentPrompt,
        { temperature: 0.3 }
      );
      return JSON.parse(response);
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
      
      const response = await this.callOllamaGenerate(
        this.availability.preferredModel,
        responsePrompt,
        { temperature: 0.7 }
      );
      
      const processingTime = performance.now() - startTime;

      return {
        answer: response,
        suggestedQueries: this.extractSuggestedQueries(response),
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