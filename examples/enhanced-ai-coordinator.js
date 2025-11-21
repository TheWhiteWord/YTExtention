// Enhanced AICoordinator Integration Example with OllamaDetection
// Shows how to integrate the new OllamaDetection service with existing AICoordinator

import { AICoordinator } from '../services/archive/AICoordinator.js';
import { OllamaDetection } from '../services/OllamaDetection.js';

/**
 * Enhanced AI Coordinator that uses dedicated OllamaDetection service
 * This example shows how to integrate the new service with existing functionality
 */
class EnhancedAICoordinator extends AICoordinator {
  constructor(options = {}) {
    super();
    
    // Replace built-in Ollama detection with dedicated service
    this.ollamaDetection = new OllamaDetection({
      autoStart: false, // We'll control when to start
      quickCheckInterval: options.quickCheckInterval || 30000,
      backgroundInterval: options.backgroundInterval || 300000,
      preferredModels: options.preferredModels || ['qwen3:4B', 'qwen3:8B'],
      ...options.ollamaConfig
    });
    
    // Set up event forwarding
    this.setupOllamaEventForwarding();
    
    console.log('🔗 Enhanced AI Coordinator initialized with dedicated Ollama detection');
  }

  /**
   * Enhanced AI availability checking using OllamaDetection
   */
  async isAIAvailable() {
    // Use the dedicated detection service instead of built-in method
    return this.ollamaDetection.isAIAvailable();
  }

  /**
   * Enhanced tier status with detailed AI information
   */
  async getTierStatus() {
    const ollamaStatus = this.ollamaDetection.getStatus();
    const ollamaModels = this.ollamaDetection.getModels();
    const degradationStrategy = this.ollamaDetection.getDegradationStrategy();
    
    return {
      currentTier: degradationStrategy.tier,
      availableTiers: this.getAvailableTiers(degradationStrategy.tier),
      aiStatus: {
        connected: ollamaStatus.connected,
        models: ollamaStatus.models,
        preferredModel: ollamaStatus.recommendedModel,
        lastChecked: ollamaStatus.lastChecked,
        healthScore: ollamaStatus.healthScore,
        responseTime: ollamaStatus.responseTime,
        monitoringActive: ollamaStatus.isMonitoring
      },
      capabilities: this.getTierCapabilities(degradationStrategy.tier),
      degradationStrategy: {
        strategy: degradationStrategy.strategy,
        reason: degradationStrategy.reason,
        tier: degradationStrategy.tier
      },
      analytics: this.ollamaDetection.getAnalytics()
    };
  }

  /**
   * Start AI coordination with intelligent monitoring
   */
  async startCoordination(options = {}) {
    console.log('🚀 Starting enhanced AI coordination...');
    
    const mode = options.monitoringMode || 'background';
    
    // Start Ollama monitoring
    await this.ollamaDetection.startMonitoring(mode);
    
    // Perform initial comprehensive check
    const initialStatus = await this.ollamaDetection.performComprehensiveCheck();
    
    console.log(`✅ AI coordination started - Tier ${initialStatus.connected ? '2/3' : '1'} available`);
    
    return {
      started: true,
      initialStatus,
      monitoringMode: mode,
      tierStatus: await this.getTierStatus()
    };
  }

  /**
   * Stop AI coordination and monitoring
   */
  stopCoordination() {
    console.log('⏹️ Stopping AI coordination...');
    
    this.ollamaDetection.stopMonitoring();
    
    return {
      stopped: true,
      finalAnalytics: this.ollamaDetection.getAnalytics()
    };
  }

  /**
   * Enhanced video processing with better AI availability handling
   */
  async processVideoEntry(videoData, options = {}) {
    try {
      // Check AI availability with detailed status
      const degradationStrategy = this.ollamaDetection.getDegradationStrategy();
      
      if (degradationStrategy.tier < 2) {
        console.log(`⚠️ AI processing limited: ${degradationStrategy.reason}`);
        
        // Return graceful degradation result
        return this.createDegradedResult(videoData, degradationStrategy);
      }

      // Update preferred model from detection service
      const ollamaModels = this.ollamaDetection.getModels();
      if (ollamaModels.recommended) {
        this.availability.preferredModel = ollamaModels.recommended;
      }

      // Proceed with normal processing using parent class method
      const result = await super.processVideoEntry(videoData, options);
      
      // Enhance result with detection analytics
      result.aiMetadata = {
        ...result.aiMetadata,
        ollamaStatus: this.ollamaDetection.getStatus(),
        degradationStrategy,
        processingTier: degradationStrategy.tier
      };
      
      return result;

    } catch (error) {
      console.error('Enhanced video processing failed:', error);
      
      // Check if error is due to AI unavailability
      const isAIError = !this.ollamaDetection.isAIAvailable();
      
      if (isAIError) {
        console.log('🔄 AI became unavailable, switching to degraded mode...');
        return this.createDegradedResult(videoData, this.ollamaDetection.getDegradationStrategy());
      }
      
      throw error;
    }
  }

  /**
   * Enhanced conversational query with AI status awareness
   */
  async processConversationalQuery(userInput, context = {}) {
    const degradationStrategy = this.ollamaDetection.getDegradationStrategy();
    
    if (degradationStrategy.tier < 3) {
      console.log(`⚠️ Conversational AI limited: ${degradationStrategy.reason}`);
      
      // Provide enhanced offline response with specific reason
      return this.createEnhancedOfflineResponse(userInput, context, degradationStrategy);
    }

    try {
      // Use recommended model from detection service
      const ollamaModels = this.ollamaDetection.getModels();
      if (ollamaModels.recommended) {
        this.availability.preferredModel = ollamaModels.recommended;
      }

      // Proceed with normal conversational processing
      const result = await super.processConversationalQuery(userInput, context);
      
      // Enhance with AI status information
      result.aiMetadata = {
        ollamaStatus: this.ollamaDetection.getStatus(),
        processingTier: degradationStrategy.tier,
        modelUsed: this.availability.preferredModel
      };
      
      return result;

    } catch (error) {
      console.error('Enhanced conversational query failed:', error);
      
      // Auto-fallback on AI errors
      if (!this.ollamaDetection.isAIAvailable()) {
        return this.createEnhancedOfflineResponse(userInput, context, this.ollamaDetection.getDegradationStrategy());
      }
      
      throw error;
    }
  }

  /**
   * Set up event forwarding from OllamaDetection to maintain compatibility
   */
  setupOllamaEventForwarding() {
    // Forward connection events
    this.ollamaDetection.addEventListener('connected', (event) => {
      this.availability.ollama = true;
      this.availability.models = event.data.models;
      this.availability.lastChecked = new Date().toISOString();
      this.availability.preferredModel = event.data.recommendedModel;
      
      this.emitOllamaEvent(true, event.data.models);
      
      console.log('🟢 Ollama connected via enhanced detection');
    });

    this.ollamaDetection.addEventListener('disconnected', (event) => {
      this.availability.ollama = false;
      this.availability.models = [];
      this.availability.lastChecked = new Date().toISOString();
      
      this.emitOllamaEvent(false, [], event.data.error);
      
      console.log('🔴 Ollama disconnected via enhanced detection');
    });

    // Forward health updates
    this.ollamaDetection.addEventListener('health-update', (event) => {
      console.log(`💚 Ollama health: ${Math.round(event.data.healthScore * 100)}% (${event.data.status})`);
      
      // Emit custom health event
      this.emitProcessingEvent('health-update', 'info', {
        healthScore: event.data.healthScore,
        status: event.data.status,
        responseTime: event.data.responseTime,
        uptime: event.data.uptime
      });
    });

    // Forward check completion events
    this.ollamaDetection.addEventListener('check-completed', (event) => {
      console.log(`✅ Ollama check completed - ${event.data.models.length} models available`);
    });

    this.ollamaDetection.addEventListener('check-failed', (event) => {
      console.log(`❌ Ollama check failed: ${event.data.error}`);
    });
  }

  /**
   * Create degraded processing result for lower tiers
   */
  createDegradedResult(videoData, degradationStrategy) {
    const processingId = this.generateProcessingId();
    
    return {
      processingId,
      videoEntryId: videoData.videoEntryId,
      aiInsights: {
        directionalSummaries: {
          basic: 'AI processing unavailable. Video saved for future analysis when AI becomes available.'
        },
        confidence: 0,
        processingStatus: 'degraded',
        lastProcessed: new Date().toISOString(),
        ollamaModel: null,
        promptVersion: null
      },
      connections: {
        relatedVideos: [],
        similarityScores: {},
        learningPath: { prerequisites: [], nextSteps: [] }
      },
      processingMetadata: {
        startTime: Date.now(),
        endTime: Date.now(),
        duration: 0,
        services: [],
        errors: [],
        degradationStrategy,
        tier: degradationStrategy.tier
      },
      aiMetadata: {
        degraded: true,
        reason: degradationStrategy.reason,
        strategy: degradationStrategy.strategy,
        ollamaStatus: this.ollamaDetection.getStatus()
      }
    };
  }

  /**
   * Create enhanced offline response with AI status details
   */
  createEnhancedOfflineResponse(userInput, context, degradationStrategy) {
    return {
      sessionId: context.sessionId || this.generateSessionId(),
      userInput,
      intent: 'search',
      response: {
        answer: `AI conversational features are currently ${degradationStrategy.reason.toLowerCase()}. You can still use basic search and collection features. AI capabilities will be restored automatically when Ollama becomes available.`,
        relevantVideos: [],
        suggestedQueries: [
          "Search my videos", 
          "Browse collections", 
          "View recent videos",
          "Check AI status"
        ],
        confidence: 0.5,
        processingTime: 0
      },
      context: {
        ...context,
        degraded: true,
        degradationStrategy,
        aiStatus: this.ollamaDetection.getStatus(),
        tierAvailable: degradationStrategy.tier
      }
    };
  }

  /**
   * Helper methods for enhanced functionality
   */

  getAvailableTiers(currentTier) {
    const tiers = [1]; // Basic always available
    if (currentTier >= 2) tiers.push(2); // AI enhanced
    if (currentTier >= 3) tiers.push(3); // Conversational
    return tiers;
  }

  getTierCapabilities(currentTier) {
    const capabilities = {
      tier1: ['video-capture', 'search', 'collections', 'manual-tagging'],
      tier2: currentTier >= 2 ? ['ai-insights', 'smart-summaries', 'connections', 'auto-tagging'] : [],
      tier3: currentTier >= 3 ? ['conversational-queries', 'learning-paths', 'knowledge-synthesis'] : []
    };
    
    return capabilities;
  }

  /**
   * Get comprehensive AI status for UI integration
   */
  getComprehensiveAIStatus() {
    const ollamaStatus = this.ollamaDetection.getStatus();
    const ollamaModels = this.ollamaDetection.getModels();
    const analytics = this.ollamaDetection.getAnalytics();
    const degradation = this.ollamaDetection.getDegradationStrategy();
    
    return {
      // Current status
      connected: ollamaStatus.connected,
      available: this.ollamaDetection.isAIAvailable(),
      tier: degradation.tier,
      strategy: degradation.strategy,
      reason: degradation.reason,
      
      // Model information
      models: {
        total: ollamaStatus.models.length,
        available: ollamaStatus.models,
        recommended: ollamaStatus.recommendedModel,
        compatible: ollamaModels.compatible
      },
      
      // Performance metrics
      performance: {
        healthScore: ollamaStatus.healthScore,
        responseTime: ollamaStatus.responseTime,
        reliability: analytics.reliability,
        uptime: analytics.uptime
      },
      
      // Monitoring status
      monitoring: {
        active: ollamaStatus.isMonitoring,
        mode: ollamaStatus.monitoringMode,
        lastChecked: ollamaStatus.lastChecked
      },
      
      // Usage statistics
      statistics: {
        totalChecks: analytics.totalChecks,
        successfulChecks: analytics.successfulChecks,
        consecutiveFailures: analytics.consecutiveFailures,
        errorBreakdown: analytics.errorBreakdown
      }
    };
  }
}

/**
 * Usage Examples
 */

// Example 1: Basic enhanced coordinator usage
async function basicEnhancedUsage() {
  const coordinator = new EnhancedAICoordinator({
    preferredModels: ['qwen3:4B', 'qwen3:8B'],
    ollamaConfig: {
      quickCheckInterval: 30000,
      backgroundInterval: 300000
    }
  });
  
  // Start coordination with active monitoring
  const startResult = await coordinator.startCoordination({ monitoringMode: 'active' });
  console.log('Coordination started:', startResult);
  
  // Get comprehensive status
  const status = coordinator.getComprehensiveAIStatus();
  console.log('AI Status:', status);
  
  // Process a video with enhanced AI handling
  const videoData = { 
    videoEntryId: 'test123', 
    title: 'Test Video',
    description: 'Test description'
  };
  
  const result = await coordinator.processVideoEntry(videoData);
  console.log('Processing result:', result);
  
  return coordinator;
}

// Example 2: Event-driven UI integration
function setupEnhancedEventHandling(coordinator) {
  // Listen for AI status changes
  coordinator.ollamaDetection.addEventListener('connected', (event) => {
    console.log('🟢 AI Connected - Enable Tier 2/3 features');
    // Update UI to show AI features
  });
  
  coordinator.ollamaDetection.addEventListener('disconnected', (event) => {
    console.log('🔴 AI Disconnected - Fallback to Tier 1');
    // Update UI to hide AI features
  });
  
  coordinator.ollamaDetection.addEventListener('health-update', (event) => {
    const health = Math.round(event.data.healthScore * 100);
    console.log(`💚 AI Health: ${health}%`);
    // Update health indicator in UI
  });
}

export { 
  EnhancedAICoordinator, 
  basicEnhancedUsage, 
  setupEnhancedEventHandling 
};