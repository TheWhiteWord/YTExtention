// EndpointHealthMonitor.js - Auto-reconnecting AI endpoint monitoring service
// Provides continuous availability monitoring with exponential backoff retry logic

import { getAIStatusCache, setAIStatusCache } from './AIStatusCache.js';
import { aiClient } from './AIClient.js';
import { AIConfig, shouldRetry } from './AIConfiguration.js';
import { concurrencyManager } from './ConcurrencyManager.js';

/**
 * EndpointHealthMonitor - Auto-reconnecting AI endpoint availability monitor
 * 
 * Features:
 * - Continuous heartbeat monitoring (default: 30s intervals)
 * - Exponential backoff retry on disconnection (1s → 2s → 4s → 8s → 16s → 30s max)
 * - Event emission for status changes (connected, disconnected, reconnecting)
 * - Integration with shared AIStatusCache
 * - Graceful handling of concurrent AI operations
 * - Adaptive monitoring (faster checks during operations, slower when idle)
 * 
 * Usage:
 *   const service = new EndpointHealthMonitor();
 *   service.addEventListener('connected', ({ data }) => {
 *     console.log('AI endpoint connected:', data.models);
 *   });
 *   service.addEventListener('disconnected', ({ data }) => {
 *     console.warn('AI endpoint disconnected:', data.reason);
 *   });
 *   await service.start();
 */
class EndpointHealthMonitor {
  constructor(options = {}) {
    this.config = {
      // Monitoring intervals (milliseconds)
      heartbeatInterval: options.heartbeatInterval || AIConfig.monitoring.heartbeatInterval,
      fastHeartbeatInterval: options.fastHeartbeatInterval || AIConfig.monitoring.fastHeartbeatInterval,
      
      // Retry configuration
      initialRetryDelay: options.initialRetryDelay || AIConfig.retry.initialDelay,
      maxRetryDelay: options.maxRetryDelay || AIConfig.retry.maxDelay,
      maxConsecutiveFailures: options.maxConsecutiveFailures || AIConfig.retry.maxConsecutiveFailures,
      
      // Connection settings
      baseUrl: options.baseUrl || '',  // '' => resolve via active provider profile
      timeout: options.timeout || AIConfig.ollama.healthCheckTimeout,
      
      // Feature flags
      // autoStart defaults to FALSE: a monitor must never poll the network as a side effect of
      // being imported (that makes unit tests hit a live endpoint and leaves a dangling setInterval
      // that keeps Node alive). The real boot path (background.js) calls .start() explicitly.
      // Opt in only with autoStart: true where an auto-running monitor is actually wanted.
      autoStart: options.autoStart === true,
      emitEvents: options.emitEvents !== false,
      syncCache: options.syncCache !== false
    };

    this.state = {
      // Connection status
      connected: false,
      lastChecked: null,
      lastConnected: null,
      lastDisconnected: null,
      
      // Monitoring state
      isMonitoring: false,
      heartbeatTimer: null,
      retryTimer: null,
      
      // Retry logic
      consecutiveFailures: 0,
      currentRetryDelay: this.config.initialRetryDelay,
      retryAttempt: 0,
      isRetrying: false,
      
      // Available models
      models: [],
      recommendedModel: null,
      
      // Performance metrics
      latency: null,
      healthScore: 1.0,
      
      // Active operations tracking
      activeOperations: 0,
      isActiveMode: false
    };

    this.listeners = new Map(); // eventType -> Set<callback>
    this.analytics = {
      totalChecks: 0,
      successfulChecks: 0,
      failedChecks: 0,
      totalReconnections: 0,
      averageLatency: 0,
      uptime: 0,
      startTime: null
    };

    // Hydrate from cache
    this.hydrateFromCache();

    // Auto-start if configured
    if (this.config.autoStart) {
      this.start().catch(error => {
        console.error('[EndpointHealthMonitor] Auto-start failed:', error);
      });
    }
  }

  /**
   * Start monitoring AI endpoint availability with heartbeat
   * @returns {Promise<void>}
   */
  async start() {
    if (this.state.isMonitoring) {
      console.log('[EndpointHealthMonitor] Already monitoring');
      return;
    }

    console.log('[EndpointHealthMonitor] Starting availability monitoring...');
    this.state.isMonitoring = true;
    this.analytics.startTime = Date.now();

    // Perform initial check
    await this.performHealthCheck();

    // Start heartbeat monitoring
    this.startHeartbeat();

    this.emit('monitoring-started', {
      connected: this.state.connected,
      models: this.state.models,
      heartbeatInterval: this.config.heartbeatInterval
    });
  }

  /**
   * Stop monitoring (cleanup timers)
   * @returns {void}
   */
  stop() {
    if (!this.state.isMonitoring) {
      return;
    }

    console.log('[EndpointHealthMonitor] Stopping availability monitoring...');

    // Clear timers
    this.clearTimers();

    this.state.isMonitoring = false;
    this.state.isRetrying = false;

    // Calculate uptime
    if (this.analytics.startTime) {
      this.analytics.uptime = Date.now() - this.analytics.startTime;
    }

    this.emit('monitoring-stopped', {
      analytics: this.getAnalytics()
    });
  }

  /**
   * Perform health check and update status
   * @private
   * @returns {Promise<Object>} Check result
   */
  async performHealthCheck() {
    const checkId = `check_${Date.now()}`;
    const startTime = performance.now();

    this.analytics.totalChecks++;

    // Check concurrency status first — if LLM is busy, don't probe the endpoint
    // (a busy model would make the health check fail, causing "AI offline" false positives)
    const concurrencyStatus = concurrencyManager.getStatus();
    if (concurrencyStatus.state === 'busy') {
      console.log(`[EndpointHealthMonitor] ⏳ Health check ${checkId} skipped — AI busy (queue: ${concurrencyStatus.queueLength})`);
      this.emit('busy', { queue: concurrencyStatus.queueLength, checkId });
      return {
        success: true,
        connected: true,
        status: 'busy',
        queue: concurrencyStatus.queueLength,
        checkId
      };
    }

    try {
      console.log(`[EndpointHealthMonitor] Health check ${checkId}...`);

      // Universal model list (OpenAI format); legacy getTags fallback for old mocks
      let models;
      if (typeof aiClient.listModels === 'function') {
        const { models: list } = await aiClient.listModels({ timeout: this.config.timeout });
        models = (list || []).map(m => m.id || m.name);
      } else {
        const data = await aiClient.getTags({ timeout: this.config.timeout });
        models = (data.models || []).map(m => m.name);
      }

      const endTime = performance.now();
      const latency = endTime - startTime;

      // Update state - connection successful
      this.updateStateOnSuccess(models, latency);

      // Reset retry logic
      this.resetRetryState();

      this.analytics.successfulChecks++;
      this.updateAverageLatency(latency);

      console.log(`[EndpointHealthMonitor] ✅ Health check ${checkId} passed (${Math.round(latency)}ms, ${models.length} models)`);

      return {
        success: true,
        connected: true,
        models,
        latency,
        checkId
      };

    } catch (error) {
      // Update state - connection failed
      this.updateStateOnFailure(error);

      this.analytics.failedChecks++;

      console.error(`[EndpointHealthMonitor] ❌ Health check ${checkId} failed:`, error.message);

      // Attempt auto-reconnect if not already retrying
      if (!this.state.isRetrying && shouldRetry(this.state.consecutiveFailures)) {
        this.scheduleReconnect();
      }

      return {
        success: false,
        connected: false,
        error: error.message,
        checkId
      };
    }
  }

  /**
   * Update state on successful health check
   * @private
   */
  updateStateOnSuccess(models, latency) {
    const wasConnected = this.state.connected;
    const now = Date.now();

    this.state.connected = true;
    this.state.lastChecked = now;
    this.state.lastConnected = now;
    this.state.models = models;
    this.state.latency = latency;
    this.state.healthScore = this.calculateHealthScore(latency);
    this.state.recommendedModel = this.selectRecommendedModel(models);

    // Sync to shared cache
    if (this.config.syncCache) {
      setAIStatusCache({
        connected: true,
        lastChecked: now,
        models,
        healthScore: this.state.healthScore,
        recommendedModel: this.state.recommendedModel,
        source: 'EndpointHealthMonitor'
      });
    }

    // Emit connection event if state changed
    if (!wasConnected) {
      console.log('[EndpointHealthMonitor] 🎉 AI endpoint connected');
      this.analytics.totalReconnections++;
      
      this.emit('connected', {
        models,
        recommendedModel: this.state.recommendedModel,
        latency,
        healthScore: this.state.healthScore,
        reconnection: this.state.retryAttempt > 0
      });
    }
  }

  /**
   * Update state on failed health check
   * @private
   */
  updateStateOnFailure(error) {
    const wasConnected = this.state.connected;
    const now = Date.now();

    this.state.connected = false;
    this.state.lastChecked = now;
    this.state.consecutiveFailures++;
    this.state.healthScore = 0;

    // Sync to shared cache
    if (this.config.syncCache) {
      setAIStatusCache({
        connected: false,
        lastChecked: now,
        models: [],
        healthScore: 0,
        recommendedModel: null,
        source: 'EndpointHealthMonitor'
      });
    }

    // Emit disconnection event if state changed
    if (wasConnected) {
      this.state.lastDisconnected = now;
      console.warn('[EndpointHealthMonitor] ⚠️ AI endpoint disconnected');
      
      this.emit('disconnected', {
        reason: error.message,
        consecutiveFailures: this.state.consecutiveFailures,
        willRetry: this.state.consecutiveFailures <= this.config.maxConsecutiveFailures
      });
    }
  }

  /**
   * Schedule auto-reconnect with exponential backoff
   * @private
   */
  scheduleReconnect() {
    if (this.state.isRetrying) {
      return; // Already retrying
    }

    // Check if exceeded max failures
    if (!shouldRetry(this.state.consecutiveFailures)) {
      console.error('[EndpointHealthMonitor] 🛑 Max consecutive failures reached, suspending auto-reconnect');
      this.emit('reconnect-suspended', {
        consecutiveFailures: this.state.consecutiveFailures,
        maxFailures: this.config.maxConsecutiveFailures
      });
      return;
    }

    this.state.isRetrying = true;
    this.state.retryAttempt++;

    // Calculate backoff delay using THIS instance's retry configuration
    // (not the global AIConfig default — callers legitimately override
    // initialRetryDelay/maxRetryDelay for fast tests and tight environments).
    const rawDelay = this.config.initialRetryDelay *
      Math.pow(AIConfig.retry.backoffMultiplier, this.state.retryAttempt - 1);
    const delay = Math.min(rawDelay, this.config.maxRetryDelay);
    this.state.currentRetryDelay = delay;

    console.log(`[EndpointHealthMonitor] 🔄 Scheduling reconnect attempt #${this.state.retryAttempt} in ${delay}ms`);

    this.emit('reconnecting', {
      attempt: this.state.retryAttempt,
      delay,
      consecutiveFailures: this.state.consecutiveFailures
    });

    // Schedule retry
    this.state.retryTimer = setTimeout(async () => {
      try {
        await this.performHealthCheck();
      } catch (error) {
        console.error('[EndpointHealthMonitor] Reconnect attempt failed:', error);
      } finally {
        this.state.isRetrying = false;
      }
    }, delay);
  }

  /**
   * Reset retry state after successful connection
   * @private
   */
  resetRetryState() {
    this.state.consecutiveFailures = 0;
    this.state.currentRetryDelay = this.config.initialRetryDelay;
    this.state.retryAttempt = 0;
    this.state.isRetrying = false;

    // Clear retry timer if exists
    if (this.state.retryTimer) {
      clearTimeout(this.state.retryTimer);
      this.state.retryTimer = null;
    }
  }

  /**
   * Start heartbeat monitoring
   * @private
   */
  startHeartbeat() {
    const interval = this.state.isActiveMode 
      ? this.config.fastHeartbeatInterval 
      : this.config.heartbeatInterval;

    this.state.heartbeatTimer = setInterval(async () => {
      if (!this.state.isRetrying) {
        await this.performHealthCheck();
      }
    }, interval);

    console.log(`[EndpointHealthMonitor] Heartbeat started (${interval}ms interval)`);
  }

  /**
   * Clear all timers
   * @private
   */
  clearTimers() {
    if (this.state.heartbeatTimer) {
      clearInterval(this.state.heartbeatTimer);
      this.state.heartbeatTimer = null;
    }

    if (this.state.retryTimer) {
      clearTimeout(this.state.retryTimer);
      this.state.retryTimer = null;
    }
  }

  /**
   * Notify service of active AI operation (switches to fast heartbeat)
   */
  notifyOperationStart() {
    this.state.activeOperations++;

    if (!this.state.isActiveMode && this.state.activeOperations > 0) {
      this.state.isActiveMode = true;
      
      // Restart heartbeat with faster interval
      if (this.state.isMonitoring) {
        this.clearTimers();
        this.startHeartbeat();
        console.log('[EndpointHealthMonitor] Switched to active mode (faster heartbeat)');
      }
    }
  }

  /**
   * Notify service of completed AI operation
   */
  notifyOperationEnd() {
    this.state.activeOperations = Math.max(0, this.state.activeOperations - 1);

    if (this.state.isActiveMode && this.state.activeOperations === 0) {
      this.state.isActiveMode = false;
      
      // Restart heartbeat with normal interval
      if (this.state.isMonitoring) {
        this.clearTimers();
        this.startHeartbeat();
        console.log('[EndpointHealthMonitor] Switched to idle mode (normal heartbeat)');
      }
    }
  }

  /**
   * Public API: Check if AI endpoint is currently available
   * @returns {boolean}
   */
  isAvailable() {
    // Hydrate from cache if unknown
    if (this.state.connected === null) {
      this.hydrateFromCache();
    }

    return this.state.connected === true && 
           this.state.models.length > 0 &&
           this.state.healthScore >= 0.5;
  }

  /**
   * Public API: Get current status
   * @returns {Object}
   */
  getStatus() {
    return {
      connected: this.state.connected,
      lastChecked: this.state.lastChecked ? new Date(this.state.lastChecked).toISOString() : null,
      lastConnected: this.state.lastConnected ? new Date(this.state.lastConnected).toISOString() : null,
      lastDisconnected: this.state.lastDisconnected ? new Date(this.state.lastDisconnected).toISOString() : null,
      models: this.state.models,
      recommendedModel: this.state.recommendedModel,
      latency: this.state.latency,
      healthScore: this.state.healthScore,
      isMonitoring: this.state.isMonitoring,
      isRetrying: this.state.isRetrying,
      retryAttempt: this.state.retryAttempt,
      consecutiveFailures: this.state.consecutiveFailures,
      activeOperations: this.state.activeOperations,
      isActiveMode: this.state.isActiveMode
    };
  }

  /**
   * Public API: Get analytics
   * @returns {Object}
   */
  getAnalytics() {
    const uptime = this.analytics.startTime 
      ? (this.state.isMonitoring ? Date.now() : this.analytics.uptime) - this.analytics.startTime
      : 0;

    const reliability = this.analytics.totalChecks > 0
      ? this.analytics.successfulChecks / this.analytics.totalChecks
      : 0;

    return {
      totalChecks: this.analytics.totalChecks,
      successfulChecks: this.analytics.successfulChecks,
      failedChecks: this.analytics.failedChecks,
      totalReconnections: this.analytics.totalReconnections,
      averageLatency: this.analytics.averageLatency,
      reliability,
      uptime
    };
  }

  /**
   * Public API: Force immediate health check
   * @returns {Promise<Object>}
   */
  async forceCheck() {
    console.log('[EndpointHealthMonitor] Force check requested');
    return await this.performHealthCheck();
  }

  /**
   * Public API: Manually trigger reconnect attempt
   * @returns {Promise<void>}
   */
  async reconnect() {
    console.log('[EndpointHealthMonitor] Manual reconnect requested');
    
    // Reset retry state
    this.resetRetryState();
    
    // Perform check
    await this.performHealthCheck();
  }

  /**
   * Event system
   */

  /**
   * Add event listener
   * @param {string} eventType - Event type (connected, disconnected, reconnecting, etc.)
   * @param {Function} callback - Callback function
   */
  addEventListener(eventType, callback) {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType).add(callback);
  }

  /**
   * Remove event listener
   * @param {string} eventType - Event type
   * @param {Function} callback - Callback function
   */
  removeEventListener(eventType, callback) {
    if (this.listeners.has(eventType)) {
      this.listeners.get(eventType).delete(callback);
    }
  }

  /**
   * Emit event to listeners and DOM
   * @private
   */
  emit(eventType, data) {
    const event = {
      type: eventType,
      timestamp: Date.now(),
      data,
      source: 'EndpointHealthMonitor'
    };

    // Emit to registered listeners
    if (this.listeners.has(eventType)) {
      this.listeners.get(eventType).forEach(callback => {
        try {
          callback(event);
        } catch (error) {
          console.error(`[EndpointHealthMonitor] Event listener error (${eventType}):`, error);
        }
      });
    }

    // Emit DOM event if enabled (browser environment)
    if (this.config.emitEvents && typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') {
      try {
        const domEvent = new CustomEvent(`ollama-${eventType}`, { detail: event });
        document.dispatchEvent(domEvent);
      } catch (error) {
        if (process && process.env && process.env.NODE_ENV !== 'production') {
          console.warn(`[EndpointHealthMonitor] Failed to dispatch ${eventType} event:`, error.message);
        }
      }
    }

    // Console log for Node.js environment
    if (typeof document === 'undefined') {
      console.log(`📡 AI Event [${eventType}]:`, data);
    }
  }

  /**
   * Helper methods
   */

  /**
   * Hydrate state from shared cache
   * @private
   */
  hydrateFromCache() {
    const cached = getAIStatusCache();
    if (!cached) {
      return;
    }

    // Check cache freshness
    const cacheAge = cached.lastChecked ? Date.now() - cached.lastChecked : Infinity;
    if (cacheAge > AIConfig.cache.ttl) {
      return; // Cache too old
    }

    this.state.connected = cached.connected;
    this.state.lastChecked = cached.lastChecked;
    this.state.models = cached.models;
    this.state.healthScore = cached.healthScore;
    this.state.recommendedModel = cached.recommendedModel;

    if (cached.connected) {
      this.state.lastConnected = cached.lastChecked;
    }

    console.log('[EndpointHealthMonitor] Hydrated from cache:', {
      connected: cached.connected,
      models: cached.models.length,
      cacheAge: Math.round(cacheAge / 1000) + 's'
    });
  }

  /**
   * Select recommended model from available models
   * @private
   */
  selectRecommendedModel(models) {
    if (!models || models.length === 0) return null;
    // Suggest the first non-embedding model — endpoint-agnostic (no hardcoded
    // vendor names). The user still makes the final choice in Settings.
    const nonEmbed = models.find(m => !/embed/i.test(m));
    return nonEmbed || models[0];
  }

  /**
   * Calculate health score based on latency
   * @private
   */
  calculateHealthScore(latency) {
    // Excellent: < 1000ms = 1.0
    // Good: 1000-2000ms = 0.8
    // Fair: 2000-3000ms = 0.6
    // Poor: 3000-5000ms = 0.4
    // Bad: > 5000ms = 0.2

    if (latency < 1000) return 1.0;
    if (latency < 2000) return 0.8;
    if (latency < 3000) return 0.6;
    if (latency < 5000) return 0.4;
    return 0.2;
  }

  /**
   * Update average latency metric
   * @private
   */
  updateAverageLatency(latency) {
    const total = this.analytics.averageLatency * (this.analytics.successfulChecks - 1);
    this.analytics.averageLatency = (total + latency) / this.analytics.successfulChecks;
  }
}

export { EndpointHealthMonitor };
