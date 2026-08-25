// AIConfiguration.js - Centralized configuration for AI services
// Provides single source of truth for AI connection settings, timeouts, retry logic, and model preferences
//
// Since 010: connection settings resolve through the active ProviderProfile
// (services/ProviderProfile.js). The static ollama.* values remain as
// pre-profile defaults so existing callers behave identically until a profile
// is saved.

import { getActiveProfile } from './ProviderProfile.js';

/**
 * AIConfiguration - Centralized AI service configuration
 * 
 * Purpose: Eliminate hardcoded values scattered across AI services
 * Benefits:
 * - Single source of truth for all AI settings
 * - Easy to modify settings without code changes
 * - Consistent timeouts and retry logic across services
 */
export const AIConfig = {
  /**
   * Ollama API connection settings (pre-010 defaults; superseded by the
   * active provider profile when one is stored)
   */
  ollama: {
    baseUrl: 'http://127.0.0.1:11434',
    
    apiEndpoints: {
      tags: '/api/tags',
      generate: '/api/generate',
      embeddings: '/api/embeddings',
      chat: '/api/chat'  // Native tool calling API (added July 2024)
    },
    
    // Request timeouts (milliseconds)
    timeout: 120000,          // Default timeout for API requests (120 seconds)
    healthCheckTimeout: 3000, // Timeout for availability checks
    
    // Generation settings
    defaultTemperature: 0.7,
    streamEnabled: false      // Streaming responses disabled by default
  },

  /**
   * Retry and reconnection settings
   */
  retry: {
    initialDelay: 1000,           // 1s initial retry delay
    maxDelay: 30000,              // 30s max retry delay
    maxConsecutiveFailures: 10,   // Max failures before suspending auto-reconnect
    backoffMultiplier: 2          // Exponential backoff multiplier
  },

  /**
   * Cache settings
   */
  cache: {
    ttl: 30000,                   // 30s cache TTL
    maxSize: 100,                 // Max cached items
    maxAge: 3600000               // 1 hour max age for processing results
  },

  /**
   * Monitoring settings
   */
  monitoring: {
    heartbeatInterval: 30000,      // 30s normal heartbeat
    fastHeartbeatInterval: 10000,  // 10s fast heartbeat during operations
    checkInterval: 60000           // 1 minute model availability check
  },

  /**
   * Model preferences by task type
   * Used by AIModelSelector for intelligent routing
   */
  models: {
    // Summary generation
    summary: {
      preferred: 'qwen3:4B',
      alternatives: ['qwen3:8B'],
      minSize: '4B',
      temperature: 0.7
    },
    
    // Category classification
    category: {
      preferred: 'qwen3:4B',
      alternatives: ['qwen3:8B', 'qwen3:14B'],
      minSize: '4B',
      temperature: 0.4
    },
    
    // Tag generation
    tags: {
      preferred: 'qwen3:2B',
      alternatives: ['qwen3:4B'],
      minSize: '2B',
      temperature: 0.5
    },
    
    // Embeddings
    embeddings: {
      preferred: 'nomic-embed-text',
      alternatives: ['mxbai-embed-large'],
      minSize: null
    },
    
    // Thinking/reasoning tasks
    thinking: {
      preferred: 'qwen3-4B-thinking',
      alternatives: ['qwen3:14B', 'qwen3:8B'],
      minSize: '8B',
      temperature: 0.3
    },
    
    // General purpose
    general: {
      preferred: 'qwen3:4B',
      alternatives: ['qwen3:8B', 'qwen3:2B'],
      minSize: '4B',
      temperature: 0.7
    },
    
    // Fallback for refused content
    fallback: {
      preferred: 'Lexi',
      alternatives: [],
      minSize: null,
      temperature: 0.8
    }
  },

  /**
   * Processing limits
   */
  limits: {
    maxConcurrentProcessing: 5,   // Max concurrent AI operations
    maxVideoTitleLength: 200,      // Max video title length
    maxVideoDescriptionLength: 10000, // Max description length
    maxTagsPerVideo: 20,           // Max tags per video
    maxBatchSize: 10               // Max videos in batch processing
  },

  /**
   * Prompt configuration
   */
  prompts: {
    version: '2.0.0',              // Current prompt template version
    maxTokens: 1200,               // Default max tokens
    contextWindowSize: 4096        // Model context window
  }
};

/**
 * Get full AI API URL for an endpoint, resolving against the ACTIVE provider
 * profile. Async since 010: reads chrome.storage (cached after first read).
 * @param {string} endpoint - Endpoint name ('tags', 'generate', 'embeddings', 'chat')
 * @returns {Promise<string>} Full URL on the active provider's origin
 */
export async function getOllamaUrl(endpoint) {
  const profile = await getActiveProfile();
  const path = AIConfig.ollama.apiEndpoints[endpoint];
  if (!path) {
    throw new Error(`Unknown Ollama endpoint: ${endpoint}`);
  }
  return `${profile.baseUrl}${path}`;
}

/**
 * Calculate retry delay with exponential backoff
 * @param {number} attemptNumber - Current retry attempt (1-based)
 * @returns {number} Delay in milliseconds
 */
export function calculateRetryDelay(attemptNumber) {
  const delay = AIConfig.retry.initialDelay * Math.pow(AIConfig.retry.backoffMultiplier, attemptNumber - 1);
  return Math.min(delay, AIConfig.retry.maxDelay);
}

/**
 * Get model preferences for a task type
 * @param {string} taskType - Task type ('summary', 'category', 'tags', etc.)
 * @returns {Object} Model preferences
 */
export function getModelPreferences(taskType) {
  const preferences = AIConfig.models[taskType];
  if (!preferences) {
    console.warn(`Unknown task type: ${taskType}, using general preferences`);
    return AIConfig.models.general;
  }
  return preferences;
}

/**
 * Resolve the model for a task type against the ACTIVE provider profile
 * (spec 010 Model Policy): one chat workhorse today; per-task overrides may
 * be added here later without caller changes.
 * @param {string} [taskType] - 'summary', 'category', 'tags', etc.
 * @returns {Promise<string>} model id for generation calls
 */
export async function resolveTaskModel(taskType = 'general') {
  const profile = await getActiveProfile();
  if (profile.model) return profile.model;
  // Profile has no model chosen: fall back to legacy task preference table
  const prefs = getModelPreferences(taskType);
  return prefs?.preferred || AIConfig.models.general.preferred;
}

/**
 * Get timeout for a specific operation type
 * @param {string} operationType - Operation type ('health', 'generate', 'default')
 * @returns {number} Timeout in milliseconds
 */
export function getTimeout(operationType = 'default') {
  switch (operationType) {
    case 'health':
      return AIConfig.ollama.healthCheckTimeout;
    case 'generate':
      return AIConfig.ollama.timeout;
    default:
      return AIConfig.ollama.timeout;
  }
}

/**
 * Check if retry should be attempted
 * @param {number} consecutiveFailures - Number of consecutive failures
 * @returns {boolean} True if should retry
 */
export function shouldRetry(consecutiveFailures) {
  return consecutiveFailures < AIConfig.retry.maxConsecutiveFailures;
}

/**
 * Validate video data against configuration limits
 * @param {Object} videoData - Video data to validate
 * @returns {Object} Validation result { valid: boolean, errors: string[] }
 */
export function validateVideoData(videoData) {
  const errors = [];
  
  if (videoData.title && videoData.title.length > AIConfig.limits.maxVideoTitleLength) {
    errors.push(`Title exceeds maximum length of ${AIConfig.limits.maxVideoTitleLength} characters`);
  }
  
  if (videoData.description && videoData.description.length > AIConfig.limits.maxVideoDescriptionLength) {
    errors.push(`Description exceeds maximum length of ${AIConfig.limits.maxVideoDescriptionLength} characters`);
  }
  
  if (videoData.tags && videoData.tags.length > AIConfig.limits.maxTagsPerVideo) {
    errors.push(`Tags exceed maximum of ${AIConfig.limits.maxTagsPerVideo} tags`);
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

// Export for testing
export const __testing__ = {
  AIConfig,
  getOllamaUrl,
  calculateRetryDelay,
  getModelPreferences,
  getTimeout,
  shouldRetry,
  validateVideoData
};
