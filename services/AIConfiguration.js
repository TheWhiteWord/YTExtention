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
   * Thinking (reasoning) policy per task type — spec 010 model policy.
   *
   * The system runs on a small local LLM (recommended Qwen ~4B). Thinking
   * greatly improves hard reasoning/assembly tasks but adds latency, so it is
   * reserved for the steps that need it:
   *   - summary synthesis (chapter + final): the core output; quality matters
   *     most here, so the assembly steps think (cheap per-chunk extraction does
   *     not — it runs many times).
   *   - analysis / extraction (JSON theme/clustering, exploration): reasoning
   *     helps structure.
   *   - category / tags / chat / rerank: fast, latency-sensitive, no reasoning
   *     needed → thinking off.
   *
   * Hardcoded by design (not user-exposed). A caller may still override per
   * call via options.thinkingMode.
   */
  thinkingPolicy: {
    summary:       false, // per-chunk extraction is cheap; synthesis steps opt in below
    'summary.synthesis': true,
    category:      false,
    tags:          false,
    analysis:      true,
    extraction:    true,
    exploration:   true,
    chat:          false,
    rerank:        false
  },

  /** Resolve whether a task should use thinking mode. */
  thinkingForTask(taskType) {
    if (taskType in this.thinkingPolicy) return this.thinkingPolicy[taskType];
    return false;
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
 * Resolve the model for a task type against the ACTIVE provider profile
 * (spec 010 Model Policy): one chat workhorse the user configures. No
 * hardcoded model names — the endpoint is provider-agnostic, so we cannot
 * guess a valid model id. If the user has not chosen a model, fail loud
 * rather than silently pick one that may not exist on their endpoint.
 * @param {string} [taskType] - 'summary', 'category', 'tags', etc. (passed for
 *   future per-task override hooks; resolution is single-source today)
 * @returns {Promise<string>} model id for generation calls
 * @throws {Error} when no model is configured
 */
export async function resolveTaskModel(_taskType = 'general') {
  const profile = await getActiveProfile();
  if (!profile.model) {
    throw new Error(
      'No AI model configured. Open Settings → AI Endpoint and choose a Chat Model, then save.'
    );
  }
  return profile.model;
}

/**
 * Resolve both the model and the thinking mode for a task in one call, so
 * every generation site stays consistent with the spec 010 model policy.
 * @param {string} [taskType] - task key from AIConfig.thinkingPolicy
 *   ('summary','analysis','extraction','exploration','category','tags','chat',
 *    'rerank','summary.synthesis'). Defaults to 'general' (thinking off).
 * @returns {Promise<{model: string, thinkingMode: 'on'|'off'}>}
 * @throws {Error} when no model is configured (see resolveTaskModel)
 */
export async function resolveTaskCall(taskType = 'general') {
  const model = await resolveTaskModel(taskType);
  const thinkingMode = AIConfig.thinkingForTask(taskType) ? 'on' : 'off';
  return { model, thinkingMode };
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
  getTimeout,
  shouldRetry,
  validateVideoData
};
