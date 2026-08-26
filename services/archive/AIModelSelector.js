// AIModelSelector.js - Model Selection and Routing Service
// Routes AI tasks to appropriate Ollama models based on task type, content, and availability

import { aiClient } from '../AIClient.js';
import { AIConfig } from '../AIConfiguration.js';

/**
 * AIModelSelector - Intelligent model selection for different AI tasks
 * 
 * Task-Specific Model Selection:
 * - Summary: qwen3:4B 
 * - Category: qwen3:4B (best for classification)
 * - Tags: qwen3:2B (fast, sufficient for tag generation)
 * - Embeddings: nomic-embed-text (specialized embedding model)
 * - Fallback: Lexi (uncensored, for content that other models refuse)
 * 
 * Features:
 * - Model availability checking
 * - Automatic fallback chains
 * - User-configurable model preferences
 * - Performance-based routing
 */
class AIModelSelector {
  constructor(options = {}) {
    this.availableModels = [];
    this.lastChecked = null;
    this.checkInterval = options.checkInterval || AIConfig.monitoring.checkInterval;
    
    // Use default preferences from configuration
    this.defaultPreferences = AIConfig.models;
    
    // User-configured preferences (override defaults)
    this.userPreferences = options.userPreferences || {};
    
    // Model performance tracking
    this.performanceStats = new Map();
    
    // Initialize availability check
    this.checkModelAvailability();
  }

  /**
   * Select the best model for a given task
   * @param {string} taskType - Type of task (summary, category, tags, embeddings, etc.)
   * @param {Object} context - Additional context for selection (content length, complexity, etc.)
   * @returns {Promise<Object>} Selected model info with rationale
   */
  async selectModel(taskType, context = {}) {
    // Ensure we have fresh availability data
    await this.ensureAvailability();
    
    if (this.availableModels.length === 0) {
      throw new Error('No Ollama models available - please check Ollama service');
    }
    
    // Get preference chain (user preferences override defaults)
    const preferenceChain = this.getPreferenceChain(taskType);
    
    // Find first available model in preference chain
    const selectedModel = this.findFirstAvailable(preferenceChain);
    
    if (!selectedModel) {
      // No preferred models available, use any available model
      const fallbackModel = this.selectFallbackModel(taskType);
      return {
        model: fallbackModel,
        taskType,
        reason: 'fallback',
        message: `Preferred models unavailable, using fallback: ${fallbackModel}`,
        preferenceChain,
        available: this.availableModels
      };
    }
    
    // Apply context-based optimization
    const optimizedModel = this.optimizeModelSelection(selectedModel, taskType, context);
    
    return {
      model: optimizedModel,
      taskType,
      reason: 'preferred',
      message: `Selected ${optimizedModel} for ${taskType} task`,
      preferenceChain,
      available: this.availableModels
    };
  }

  /**
   * Select model with fallback for refused content
   * @param {string} taskType - Type of task
   * @param {Object} context - Additional context
   * @param {Error} previousError - Error from previous attempt (optional)
   * @returns {Promise<Object>} Selected model with fallback info
   */
  async selectWithFallback(taskType, context = {}, previousError = null) {
    try {
      // If this is a retry due to refusal, use fallback chain
      if (previousError && this.isRefusalError(previousError)) {
        const fallbackModel = this.findFirstAvailable(this.defaultPreferences.fallback);
        
        if (fallbackModel) {
          return {
            model: fallbackModel,
            taskType,
            reason: 'content_refusal',
            message: `Content refused by standard model, using uncensored fallback: ${fallbackModel}`,
            previousError: previousError.message,
            isFallback: true
          };
        }
      }
      
      // Normal selection
      return await this.selectModel(taskType, context);
      
    } catch (error) {
      console.error('Model selection failed:', error);
      throw new Error(`Model selection failed: ${error.message}`);
    }
  }

  /**
   * Get model preference chain for a task type
   * @param {string} taskType - Type of task
   * @returns {string[]} Array of model names in preference order
   */
  getPreferenceChain(taskType) {
    // User preferences override defaults
    if (this.userPreferences[taskType]) {
      return Array.isArray(this.userPreferences[taskType]) 
        ? this.userPreferences[taskType]
        : [this.userPreferences[taskType].preferred, ...this.userPreferences[taskType].alternatives];
    }
    
    // Archived: default preference chain used to come from getModelPreferences,
    // which was removed in spec 010 (single-model policy). Fall back to empty.
    const prefs = { preferred: this.userPreferences?.default?.preferred || null, alternatives: [] };
    return [prefs.preferred, ...(prefs.alternatives || [])].filter(Boolean);
  }

  /**
   * Find first available model from preference chain
   * @param {string[]} preferenceChain - Array of model names in preference order
   * @returns {string|null} First available model name or null
   */
  findFirstAvailable(preferenceChain) {
    for (const modelName of preferenceChain) {
      if (this.isModelAvailable(modelName)) {
        return modelName;
      }
    }
    return null;
  }

  /**
   * Check if a specific model is available
   * @param {string} modelName - Name of model to check
   * @returns {boolean} True if model is available
   */
  isModelAvailable(modelName) {
    return this.availableModels.some(model => 
      this.matchesModelName(model, modelName)
    );
  }

  /**
   * Match model names (handles version suffixes and aliases)
   * @param {string} availableModel - Model name from Ollama
   * @param {string} requestedModel - Model name requested
   * @returns {boolean} True if models match
   */
  matchesModelName(availableModel, requestedModel) {
    // Exact match
    if (availableModel === requestedModel) {
      return true;
    }
    
    // Handle version suffixes (e.g., qwen3:4B matches qwen3:4b)
    const normalizedAvailable = availableModel.toLowerCase();
    const normalizedRequested = requestedModel.toLowerCase();
    
    if (normalizedAvailable === normalizedRequested) {
      return true;
    }
    
    // Do NOT match base names with different versions
    // qwen3:4B and qwen3:8B are different models
    return false;
  }

  /**
   * Select fallback model when preferred models unavailable
   * @param {string} taskType - Type of task
   * @returns {string} Fallback model name
   */
  selectFallbackModel(taskType) {
    // Try to find a suitable model based on task requirements
    const sizeRequirements = {
      summary: ['large', 'medium', 'small'],
      category: ['medium', 'large', 'small'],
      tags: ['small', 'medium', 'large'],
      embeddings: ['embedding', 'medium', 'small'],
      thinking: ['large', 'medium'],
      general: ['medium', 'small', 'large']
    };
    
    const requirements = sizeRequirements[taskType] || sizeRequirements.general;
    
    for (const sizeCategory of requirements) {
      const model = this.findModelBySize(sizeCategory);
      if (model) {
        return model;
      }
    }
    
    // Last resort: return first available model
    return this.availableModels[0];
  }

  /**
   * Find model by size category
   * @param {string} sizeCategory - 'small', 'medium', 'large', or 'embedding'
   * @returns {string|null} Model name or null
   */
  findModelBySize(sizeCategory) {
    const sizePatterns = {
      small: /[12]b/i,
      medium: /[4-8]b/i,
      large: /[1-2][0-9]b/i,
      embedding: /embed/i
    };
    
    const pattern = sizePatterns[sizeCategory];
    if (!pattern) {
      return null;
    }
    
    const match = this.availableModels.find(model => pattern.test(model));
    return match || null;
  }

  /**
   * Optimize model selection based on context
   * @param {string} model - Initially selected model
   * @param {string} taskType - Type of task
   * @param {Object} context - Additional context
   * @returns {string} Optimized model name
   */
  optimizeModelSelection(model, taskType, context) {
    // If content is short and task is simple, consider downgrading to faster model
    if (context.contentLength && context.contentLength < 500 && taskType === 'tags') {
      const fasterModel = this.findModelBySize('small');
      if (fasterModel && fasterModel !== model) {
        console.log(`Optimizing: Using faster model ${fasterModel} for short content`);
        return fasterModel;
      }
    }
    
    // If content is complex or long, consider upgrading to more capable model
    if (context.complexity === 'high' || (context.contentLength && context.contentLength > 5000)) {
      if (taskType === 'summary' || taskType === 'thinking') {
        const largerModel = this.findModelBySize('large');
        if (largerModel && largerModel !== model) {
          console.log(`Optimizing: Using larger model ${largerModel} for complex content`);
          return largerModel;
        }
      }
    }
    
    return model;
  }

  /**
   * Check model availability by querying Ollama API
   * @returns {Promise<boolean>} True if check successful
   */
  async checkModelAvailability() {
    try {
      // Prefer the universal model list; fall back to legacy getTags mocks
      let modelIds = null;
      if (typeof aiClient.listModels === 'function') {
        const { models } = await aiClient.listModels({ timeout: AIConfig.ollama.healthCheckTimeout });
        modelIds = (models || []).map(m => m.id || m.name);
      } else {
        const data = await aiClient.getTags({ timeout: AIConfig.ollama.healthCheckTimeout });
        modelIds = (data.models || []).map(m => m.name);
      }

      this.availableModels = modelIds.filter(Boolean);
      this.lastChecked = Date.now();
      
      console.log(`✅ AIModelSelector: Found ${this.availableModels.length} models:`, this.availableModels);
      return true;
    } catch (error) {
      console.error('❌ Model availability check failed:', error.message);
      this.availableModels = [];
      this.lastChecked = Date.now();
      return false;
    }
  }

  /**
   * Ensure model availability data is fresh
   * @returns {Promise<void>}
   */
  async ensureAvailability() {
    if (!this.lastChecked || (Date.now() - this.lastChecked) > this.checkInterval) {
      await this.checkModelAvailability();
    }
  }

  /**
   * Check if error indicates content refusal
   * @param {Error} error - Error from model
   * @returns {boolean} True if error indicates refusal
   */
  isRefusalError(error) {
    if (!error || !error.message) {
      return false;
    }
    
    const refusalPatterns = [
      /cannot.*assist/i,
      /not.*appropriate/i,
      /policy.*prohibit/i,
      /refuse/i,
      /inappropriate/i,
      /harmful/i
    ];
    
    return refusalPatterns.some(pattern => pattern.test(error.message));
  }

  /**
   * Update user preferences for model selection
   * @param {string} taskType - Type of task
   * @param {string[]} modelPreferences - Ordered array of model names
   */
  setUserPreference(taskType, modelPreferences) {
    if (!Array.isArray(modelPreferences) || modelPreferences.length === 0) {
      throw new Error('Model preferences must be a non-empty array');
    }
    
    this.userPreferences[taskType] = modelPreferences;
    console.log(`Updated user preference for ${taskType}:`, modelPreferences);
  }

  /**
   * Get current user preferences
   * @returns {Object} User preferences object
   */
  getUserPreferences() {
    return { ...this.userPreferences };
  }

  /**
   * Reset user preferences to defaults
   * @param {string} taskType - Specific task type to reset, or null for all
   */
  resetPreferences(taskType = null) {
    if (taskType) {
      delete this.userPreferences[taskType];
      console.log(`Reset preferences for ${taskType} to defaults`);
    } else {
      this.userPreferences = {};
      console.log('Reset all preferences to defaults');
    }
  }

  /**
   * Get available models list
   * @returns {string[]} Array of available model names
   */
  getAvailableModels() {
    return [...this.availableModels];
  }

  /**
   * Get default preferences for all task types
   * @returns {Object} Default preferences object
   */
  getDefaultPreferences() {
    return JSON.parse(JSON.stringify(this.defaultPreferences));
  }

  /**
   * Track performance metrics for a model
   * @param {string} modelName - Name of model
   * @param {number} duration - Processing duration in ms
   * @param {boolean} success - Whether task succeeded
   */
  recordPerformance(modelName, duration, success) {
    if (!this.performanceStats.has(modelName)) {
      this.performanceStats.set(modelName, {
        totalCalls: 0,
        successfulCalls: 0,
        totalDuration: 0,
        averageDuration: 0,
        successRate: 0
      });
    }
    
    const stats = this.performanceStats.get(modelName);
    stats.totalCalls++;
    if (success) {
      stats.successfulCalls++;
    }
    stats.totalDuration += duration;
    stats.averageDuration = stats.totalDuration / stats.totalCalls;
    stats.successRate = stats.successfulCalls / stats.totalCalls;
    
    this.performanceStats.set(modelName, stats);
  }

  /**
   * Get performance statistics for a model
   * @param {string} modelName - Name of model
   * @returns {Object|null} Performance stats or null
   */
  getPerformanceStats(modelName) {
    return this.performanceStats.get(modelName) || null;
  }

  /**
   * Get all performance statistics
   * @returns {Map} Performance stats for all models
   */
  getAllPerformanceStats() {
    return new Map(this.performanceStats);
  }

  /**
   * Clear performance statistics
   * @param {string} modelName - Specific model to clear, or null for all
   */
  clearPerformanceStats(modelName = null) {
    if (modelName) {
      this.performanceStats.delete(modelName);
    } else {
      this.performanceStats.clear();
    }
  }
}

export { AIModelSelector };
