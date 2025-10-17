// OllamaDetection.js - Advanced AI Availability Monitoring Service
// Provides real-time Ollama detection, health monitoring, and graceful degradation
// Designed to work standalone or integrate with AICoordinator

import { getOllamaStatusCache, setOllamaStatusCache } from './OllamaStatusCache.js';

/**
 * OllamaDetection Service - Enhanced AI availability monitoring
 * 
 * Features:
 * - Real-time connection monitoring with configurable intervals
 * - Model capability detection and compatibility checking
 * - Performance benchmarking and health scoring  
 * - Automatic reconnection with exponential backoff
 * - Event-driven status notifications
 * - Graceful degradation strategies
 * - Connection statistics and analytics
 */
class OllamaDetection {
  constructor(options = {}) {
    this.config = {
      // Connection settings
      baseUrl: options.baseUrl || 'http://127.0.0.1:11434',
      timeout: options.timeout || 5000,
      retryAttempts: options.retryAttempts || 3,
      
      // Monitoring intervals (milliseconds)
      quickCheckInterval: options.quickCheckInterval || 30000,   // 30s for active monitoring
      backgroundInterval: options.backgroundInterval || 300000, // 5m for background
      healthCheckInterval: options.healthCheckInterval || 120000, // 2m for health checks
      
      // Performance thresholds
      maxResponseTime: options.maxResponseTime || 3000,
      minHealthScore: options.minHealthScore || 0.7,
      
      // Feature detection
      requiredModels: options.requiredModels || ['qwen3:4B'],
      preferredModels: options.preferredModels || ['qwen3:4B', 'qwen3:8B', 'qwen3:2B'],
      
      // Auto-start monitoring
      autoStart: options.autoStart !== false
    };
    
    this.state = {
      // Connection status
      connected: null,              // null = unknown, true = connected, false = disconnected
      lastChecked: null,
      lastConnected: null,
      connectionAttempts: 0,
      consecutiveFailures: 0,
      
      // Available models and capabilities
      models: [],
      modelCapabilities: new Map(), // Model name -> capability info
      recommendedModel: null,
      
      // Performance metrics
      responseTime: null,
      healthScore: 1.0,
      performanceHistory: [],
      
      // Monitoring state
      isMonitoring: false,
      monitoringMode: 'background',  // 'active' | 'background' | 'suspended'
      intervals: {
        quickCheck: null,
        background: null,
        healthCheck: null
      }
    };
    
    this.listeners = new Set();
    this.analytics = {
      totalChecks: 0,
      successfulChecks: 0,
      totalDowntime: 0,
      connectionSessions: [],
      errorCounts: new Map()
    };
    
    this.readyPromise = null;

    this.hydrateFromCache();

    // Initialize monitoring or perform an initial check for baseline status
    if (this.config.autoStart) {
      this.readyPromise = this.startMonitoring().catch((error) => {
        console.error('OllamaDetection failed to start monitoring:', error);
        this.readyPromise = null;
      });
    } else {
      this.readyPromise = this.performComprehensiveCheck().catch((error) => {
        console.warn('OllamaDetection initial check failed:', error.message);
        this.readyPromise = null;
      });
    }
  }

  /**
   * Start continuous monitoring with intelligent intervals
   */
  async startMonitoring(mode = 'background') {
    if (this.state.isMonitoring) {
      console.log('🔄 Ollama monitoring already active');
      return;
    }

    console.log(`🚀 Starting Ollama monitoring in ${mode} mode...`);
    this.state.isMonitoring = true;
    this.state.monitoringMode = mode;
    
    // Initial health check
    await this.performComprehensiveCheck();
    
    // Set up monitoring intervals based on mode
    this.setupMonitoringIntervals(mode);
    
    this.emit('monitoring-started', {
      mode,
      connected: this.state.connected,
      config: this.getPublicConfig()
    });
  }

  /**
   * Stop all monitoring activities
   */
  stopMonitoring() {
    if (!this.state.isMonitoring) {
      return;
    }

    console.log('⏹️ Stopping Ollama monitoring...');
    
    // Clear all intervals
    Object.values(this.state.intervals).forEach(interval => {
      if (interval) clearInterval(interval);
    });
    
    this.state.intervals = { quickCheck: null, background: null, healthCheck: null };
    this.state.isMonitoring = false;
    
    this.emit('monitoring-stopped', {
      uptime: this.getUptime(),
      analytics: this.getAnalytics()
    });
  }

  getLastCheckedTimestamp() {
    if (!this.state.lastChecked) {
      return null;
    }

    if (typeof this.state.lastChecked === 'number') {
      return this.state.lastChecked;
    }

    const parsed = Date.parse(this.state.lastChecked);
    return Number.isNaN(parsed) ? null : parsed;
  }

  isConnectionStale(maxAge = this.config.quickCheckInterval) {
    const lastCheck = this.getLastCheckedTimestamp();
    if (!lastCheck) {
      return true;
    }
    return (Date.now() - lastCheck) > maxAge;
  }

  hydrateFromCache() {
    const cached = getOllamaStatusCache();
    if (!cached) {
      return;
    }

    this.state.connected = cached.connected;
    if (cached.lastChecked) {
      this.state.lastChecked = cached.lastChecked;
      if (cached.connected) {
        this.state.lastConnected = cached.lastChecked;
      }
    }

    if (Array.isArray(cached.models) && cached.models.length > 0) {
      this.state.models = cached.models;
    }

    if (typeof cached.healthScore === 'number') {
      this.state.healthScore = cached.healthScore;
    }

    if (cached.recommendedModel) {
      this.state.recommendedModel = cached.recommendedModel;
    }
  }

  syncCache(source = 'OllamaDetection') {
    const lastChecked = this.getLastCheckedTimestamp() || Date.now();
    setOllamaStatusCache({
      connected: Boolean(this.state.connected),
      lastChecked,
      models: this.state.models,
      healthScore: this.state.healthScore,
      recommendedModel: this.state.recommendedModel,
      source
    });
  }

  async ensureStatusFresh(maxAge = this.config.quickCheckInterval) {
    try {
      if (!this.state.lastChecked) {
        this.hydrateFromCache();
      }

      if (!this.state.lastChecked) {
        if (this.readyPromise) {
          await this.readyPromise;
        } else {
          this.readyPromise = this.performComprehensiveCheck();
          await this.readyPromise;
        }
        return;
      }

      const lastCheck = this.getLastCheckedTimestamp();
      if (!lastCheck || (Date.now() - lastCheck) > maxAge) {
        await this.performComprehensiveCheck();
      }
    } catch (error) {
      console.warn('OllamaDetection status refresh failed:', error.message);
    }
  }

  /**
   * Perform comprehensive Ollama detection and capability analysis
   */
  async performComprehensiveCheck() {
    const checkId = `check_${Date.now()}`;
    console.log(`🔍 Starting comprehensive Ollama check [${checkId}]...`);
    
    const startTime = performance.now();
    let checkResult = {
      id: checkId,
      timestamp: new Date().toISOString(),
      connected: false,
      models: [],
      responseTime: null,
      healthScore: 0,
      capabilities: {},
      errors: []
    };

    try {
      this.analytics.totalChecks++;
      this.state.connectionAttempts++;

      // Step 1: Basic connectivity check
      const connectivityResult = await this.checkBasicConnectivity();
      checkResult.connected = connectivityResult.connected;
      checkResult.responseTime = connectivityResult.responseTime;

      if (!connectivityResult.connected) {
        throw new Error(connectivityResult.error);
      }

      // Step 2: Model discovery and analysis
      const modelResult = await this.discoverModels();
      checkResult.models = modelResult.models;
      checkResult.capabilities = modelResult.capabilities;
      
      // Step 3: Health assessment
      checkResult.healthScore = this.calculateHealthScore(checkResult);
      
      // Update state with successful check
      this.updateStateFromCheck(checkResult);
      
      console.log(`✅ Ollama check completed [${checkId}] - ${checkResult.models.length} models, health: ${Math.round(checkResult.healthScore * 100)}%`);
      
      this.analytics.successfulChecks++;
      this.state.consecutiveFailures = 0;
      
      this.emit('check-completed', checkResult);
      
      return checkResult;

    } catch (error) {
      const endTime = performance.now();
      checkResult.responseTime = endTime - startTime;
      checkResult.errors.push(error.message);
      checkResult.healthScore = 0;
      
      console.error(`❌ Ollama check failed [${checkId}]:`, error.message);
      
      // Update state with failed check
      this.updateStateFromFailedCheck(error);
      
      this.emit('check-failed', { ...checkResult, error: error.message });
      
      return checkResult;
    }
  }

  /**
   * Basic connectivity test with timeout and retries
   */
  async checkBasicConnectivity() {
    const startTime = performance.now();
    
    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        console.log(`🔌 Testing Ollama connectivity (attempt ${attempt}/${this.config.retryAttempts})...`);
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);
        
        const response = await fetch(`${this.config.baseUrl}/api/tags`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        const endTime = performance.now();
        const responseTime = endTime - startTime;

        if (response.ok) {
          return {
            connected: true,
            responseTime,
            attempt,
            status: response.status
          };
        } else {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

      } catch (error) {
        const endTime = performance.now();
        const responseTime = endTime - startTime;
        
        if (attempt === this.config.retryAttempts) {
          return {
            connected: false,
            responseTime,
            attempt,
            error: this.categorizeError(error)
          };
        }
        
        // Wait before retry (exponential backoff)
        await this.delay(Math.min(1000 * Math.pow(2, attempt - 1), 5000));
      }
    }
  }

  /**
   * Discover available models and analyze capabilities
   */
  async discoverModels() {
    try {
      const response = await fetch(`${this.config.baseUrl}/api/tags`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(this.config.timeout)
      });

      if (!response.ok) {
        throw new Error(`Model discovery failed: HTTP ${response.status}`);
      }

      const data = await response.json();
      const models = data.models?.map(m => m.name) || [];
      
      console.log(`📋 Discovered ${models.length} Ollama models:`, models.slice(0, 3));
      
      // Analyze model capabilities
      const capabilities = await this.analyzeModelCapabilities(models);
      
      return {
        models,
        capabilities,
        recommendedModel: this.selectRecommendedModel(models),
        compatibleModels: this.findCompatibleModels(models)
      };

    } catch (error) {
      console.error('Model discovery failed:', error);
      return {
        models: [],
        capabilities: {},
        recommendedModel: null,
        compatibleModels: []
      };
    }
  }

  /**
   * Analyze capabilities of discovered models
   */
  async analyzeModelCapabilities(models) {
    const capabilities = {};
    
    for (const modelName of models.slice(0, 10)) { // Limit analysis to prevent overload
      try {
        capabilities[modelName] = {
          name: modelName,
          size: this.estimateModelSize(modelName),
          type: this.categorizeModelType(modelName),
          performance: this.estimatePerformance(modelName),
          recommended: this.config.preferredModels.includes(modelName),
          compatible: this.isModelCompatible(modelName)
        };
      } catch (error) {
        console.warn(`Failed to analyze model ${modelName}:`, error.message);
        capabilities[modelName] = {
          name: modelName,
          error: error.message,
          compatible: false
        };
      }
    }
    
    return capabilities;
  }

  /**
   * Calculate overall health score based on multiple factors
   */
  calculateHealthScore(checkResult) {
    let score = 0;
    
    // Base connectivity (40%)
    if (checkResult.connected) {
      score += 0.4;
    }
    
    // Response time (20%)
    if (checkResult.responseTime && checkResult.responseTime < this.config.maxResponseTime) {
      const timeScore = Math.max(0, 1 - (checkResult.responseTime / this.config.maxResponseTime));
      score += 0.2 * timeScore;
    }
    
    // Model availability (30%)
    const modelScore = Math.min(1, checkResult.models.length / 3); // 3+ models = full score
    score += 0.3 * modelScore;
    
    // Compatibility (10%)
    const compatibleModels = checkResult.models.filter(m => this.isModelCompatible(m));
    if (compatibleModels.length > 0) {
      score += 0.1;
    }
    
    return Math.min(1, score);
  }

  /**
   * Update internal state from successful check
   */
  updateStateFromCheck(checkResult) {
    const wasConnected = this.state.connected;
    const timestampMs = Date.parse(checkResult.timestamp) || Date.now();
    
    this.state.connected = true;
    this.state.lastChecked = timestampMs;
    this.state.lastConnected = timestampMs;
    this.state.models = checkResult.models;
    this.state.responseTime = checkResult.responseTime;
    this.state.healthScore = checkResult.healthScore;
    this.state.recommendedModel = this.selectRecommendedModel(checkResult.models);
    
    // Update performance history
    this.addPerformanceRecord(checkResult);
    
    // Update model capabilities cache
    Object.entries(checkResult.capabilities).forEach(([model, capability]) => {
      this.state.modelCapabilities.set(model, capability);
    });
    
    // Emit connection event if state changed
    if (!wasConnected) {
      this.recordConnectionSession('connected');
      this.emit('connected', {
        models: this.state.models,
        recommendedModel: this.state.recommendedModel,
        healthScore: this.state.healthScore,
        responseTime: this.state.responseTime,
        lastChecked: new Date(timestampMs).toISOString()
      });
    }

    this.syncCache();
  }

  /**
   * Update internal state from failed check
   */
  updateStateFromFailedCheck(error) {
    const wasConnected = this.state.connected;
    
    this.state.connected = false;
    this.state.lastChecked = Date.now();
    this.state.consecutiveFailures++;
    this.state.healthScore = 0;
    
    // Track error analytics
    const errorType = this.categorizeError(error);
    this.analytics.errorCounts.set(errorType, (this.analytics.errorCounts.get(errorType) || 0) + 1);
    
    // Emit disconnection event if state changed
    if (wasConnected) {
      this.recordConnectionSession('disconnected');
      this.emit('disconnected', {
        error: error.message,
        consecutiveFailures: this.state.consecutiveFailures,
        errorType,
        lastChecked: new Date(this.state.lastChecked).toISOString()
      });
    }

    this.syncCache();
  }

  /**
   * Setup monitoring intervals based on mode
   */
  setupMonitoringIntervals(mode) {
    // Clear existing intervals
    Object.values(this.state.intervals).forEach(interval => {
      if (interval) clearInterval(interval);
    });

    if (mode === 'active') {
      // Frequent checks for active usage
      this.state.intervals.quickCheck = setInterval(() => {
        this.performQuickCheck();
      }, this.config.quickCheckInterval);
      
      console.log(`⚡ Active monitoring: ${this.config.quickCheckInterval}ms intervals`);
      
    } else if (mode === 'background') {
      // Less frequent checks for background monitoring
      this.state.intervals.background = setInterval(() => {
        this.performQuickCheck();
      }, this.config.backgroundInterval);
      
      console.log(`🔋 Background monitoring: ${this.config.backgroundInterval}ms intervals`);
    }
    
    // Always run health checks
    this.state.intervals.healthCheck = setInterval(() => {
      this.performHealthCheck();
    }, this.config.healthCheckInterval);
  }

  /**
   * Perform quick connectivity check (lightweight)
   */
  async performQuickCheck() {
    try {
      const startTime = performance.now();
      
      const response = await fetch(`${this.config.baseUrl}/api/tags`, {
        method: 'HEAD', // Use HEAD for minimal data transfer
        signal: AbortSignal.timeout(this.config.timeout)
      });
      
      const endTime = performance.now();
      const responseTime = endTime - startTime;
      
      if (response.ok) {
        if (!this.state.connected) {
          // Reconnected - perform full check
          await this.performComprehensiveCheck();
        } else {
          // Update response time
          this.state.responseTime = responseTime;
          this.state.lastChecked = Date.now();
          this.syncCache('OllamaDetection-quick');
        }
      } else {
        throw new Error(`HTTP ${response.status}`);
      }

    } catch (error) {
      if (this.state.connected) {
        console.warn('⚠️ Quick check failed, performing full verification...');
        await this.performComprehensiveCheck();
      }
    }
  }

  /**
   * Perform periodic health assessment
   */
  async performHealthCheck() {
    if (!this.state.connected) {
      return; // Skip health check if not connected
    }

    try {
      const healthData = {
        timestamp: new Date().toISOString(),
        responseTime: this.state.responseTime,
        modelCount: this.state.models.length,
        consecutiveFailures: this.state.consecutiveFailures,
        uptime: this.getUptime()
      };

      // Calculate current health score
      const healthScore = this.calculateCurrentHealth(healthData);
      this.state.healthScore = healthScore;

      // Emit health update
      this.emit('health-update', {
        ...healthData,
        healthScore,
        status: healthScore >= this.config.minHealthScore ? 'healthy' : 'degraded'
      });

      // Adjust monitoring if health is poor
      if (healthScore < this.config.minHealthScore && this.state.monitoringMode === 'background') {
        console.log('⚠️ Poor health detected, switching to active monitoring');
        this.setupMonitoringIntervals('active');
        this.state.monitoringMode = 'active';
      }

    } catch (error) {
      console.error('Health check failed:', error);
    }
  }

  /**
   * Public API methods
   */

  // Get current status
  getStatus() {
    const toISO = (value) => (value ? new Date(value).toISOString() : null);
    return {
      connected: this.state.connected,
      lastChecked: toISO(this.state.lastChecked),
      lastConnected: toISO(this.state.lastConnected),
      models: this.state.models,
      recommendedModel: this.state.recommendedModel,
      healthScore: this.state.healthScore,
      responseTime: this.state.responseTime,
      isMonitoring: this.state.isMonitoring,
      monitoringMode: this.state.monitoringMode
    };
  }

  // Get available models with capabilities
  getModels() {
    return {
      all: this.state.models,
      recommended: this.state.recommendedModel,
      compatible: this.state.models.filter(m => this.isModelCompatible(m)),
      capabilities: Object.fromEntries(this.state.modelCapabilities)
    };
  }

  // Get analytics and statistics
  getAnalytics() {
    const uptime = this.getUptime();
    const reliability = this.analytics.totalChecks > 0 
      ? this.analytics.successfulChecks / this.analytics.totalChecks 
      : 0;

    return {
      uptime,
      reliability,
      totalChecks: this.analytics.totalChecks,
      successfulChecks: this.analytics.successfulChecks,
      consecutiveFailures: this.state.consecutiveFailures,
      averageResponseTime: this.calculateAverageResponseTime(),
      errorBreakdown: Object.fromEntries(this.analytics.errorCounts),
      connectionSessions: this.analytics.connectionSessions.length
    };
  }

  // Check if AI is currently available for use
  isAIAvailable() {
    if (this.state.connected === null) {
      this.hydrateFromCache();
    }

    return this.state.connected && 
      !this.isConnectionStale(this.config.healthCheckInterval) &&
      this.state.healthScore >= this.config.minHealthScore &&
      this.state.models.length > 0;
  }

  // Get degradation strategy for UI
  getDegradationStrategy() {
    if (this.state.connected === null) {
      this.hydrateFromCache();
    }

    if (this.state.connected === null) {
      return { tier: 2, strategy: 'pending-check', reason: 'Awaiting initial status check' };
    }

    if (this.isAIAvailable()) {
      return { tier: 3, strategy: 'full-ai', reason: 'AI fully available' };
    } else if (this.state.connected && this.state.models.length > 0) {
      return { tier: 2, strategy: 'limited-ai', reason: 'AI available but degraded performance' };
    } else if (this.state.connected) {
      return { tier: 1, strategy: 'basic-only', reason: 'Connected but no compatible models' };
    } else {
      return { tier: 1, strategy: 'offline-mode', reason: 'Ollama service unavailable' };
    }
  }

  /**
   * Event system
   */
  
  addEventListener(eventType, callback) {
    this.listeners.add({ eventType, callback });
  }

  removeEventListener(eventType, callback) {
    this.listeners.forEach(listener => {
      if (listener.eventType === eventType && listener.callback === callback) {
        this.listeners.delete(listener);
      }
    });
  }

  emit(eventType, data) {
    const event = {
      type: eventType,
      timestamp: Date.now(),
      data
    };

    // Emit to registered listeners
    this.listeners.forEach(listener => {
      if (listener.eventType === eventType) {
        try {
          listener.callback(event);
        } catch (error) {
          console.error(`Event listener error for ${eventType}:`, error);
        }
      }
    });

    // Emit DOM event for UI integration (browser environment)
    if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') {
      try {
        const domEvent = new CustomEvent(`ollama-${eventType}`, { detail: event });
        document.dispatchEvent(domEvent);
      } catch (error) {
        // JSDOM environment may have issues with CustomEvent - log and continue
        if (process && process.env && process.env.NODE_ENV !== 'production') {
          console.warn(`[OllamaDetection] Failed to dispatch ${eventType} event:`, error.message);
        }
      }
    }

    // Console log for Node.js environment
    if (typeof document === 'undefined') {
      console.log(`📡 Ollama Event [${eventType}]:`, data);
    }
  }

  /**
   * Helper methods
   */

  selectRecommendedModel(models) {
    // Prefer models from config
    for (const preferred of this.config.preferredModels) {
      if (models.includes(preferred)) {
        return preferred;
      }
    }
    
    // Fallback to first compatible model
    const compatible = models.filter(m => this.isModelCompatible(m));
    return compatible.length > 0 ? compatible[0] : models[0] || null;
  }

  isModelCompatible(modelName) {
    // Basic compatibility check - can be enhanced
    const compatiblePatterns = [
      /llama3?\.\d+/i,
      /qwen\d*/i,
      /mistral/i,
      /codellama/i
    ];
    
    return compatiblePatterns.some(pattern => pattern.test(modelName));
  }

  findCompatibleModels(models) {
    return models.filter(m => this.isModelCompatible(m));
  }

  estimateModelSize(modelName) {
    // Simple size estimation based on name patterns
    if (modelName.includes('70b')) return 'large';
    if (modelName.includes('13b') || modelName.includes('14b')) return 'medium';
    if (modelName.includes('7b') || modelName.includes('8b')) return 'small';
    if (modelName.includes('3b') || modelName.includes('1b')) return 'tiny';
    return 'unknown';
  }

  categorizeModelType(modelName) {
    if (modelName.includes('code')) return 'coding';
    if (modelName.includes('instruct')) return 'instruction';
    if (modelName.includes('chat')) return 'conversational';
    if (modelName.includes('embed')) return 'embedding';
    return 'general';
  }

  estimatePerformance(modelName) {
    const size = this.estimateModelSize(modelName);
    const sizeScores = { tiny: 0.3, small: 0.6, medium: 0.8, large: 1.0, unknown: 0.5 };
    return sizeScores[size] || 0.5;
  }

  categorizeError(error) {
    if (error.name === 'AbortError' || error.message.includes('timeout')) {
      return 'timeout';
    } else if (error.message.includes('Failed to fetch') || error.message.includes('ECONNREFUSED')) {
      return 'connection-refused';
    } else if (error.message.includes('HTTP 5')) {
      return 'server-error';
    } else if (error.message.includes('HTTP 4')) {
      return 'client-error';
    } else {
      return 'unknown';
    }
  }

  calculateCurrentHealth(healthData) {
    // Simplified health calculation for periodic checks
    let health = 1.0;
    
    if (healthData.responseTime > this.config.maxResponseTime) {
      health -= 0.3;
    }
    
    if (healthData.consecutiveFailures > 0) {
      health -= Math.min(0.5, healthData.consecutiveFailures * 0.1);
    }
    
    return Math.max(0, health);
  }

  addPerformanceRecord(checkResult) {
    this.state.performanceHistory.push({
      timestamp: checkResult.timestamp,
      responseTime: checkResult.responseTime,
      healthScore: checkResult.healthScore,
      modelCount: checkResult.models.length
    });

    // Keep only recent records (last 100)
    if (this.state.performanceHistory.length > 100) {
      this.state.performanceHistory = this.state.performanceHistory.slice(-100);
    }
  }

  calculateAverageResponseTime() {
    if (this.state.performanceHistory.length === 0) return null;
    
    const total = this.state.performanceHistory.reduce((sum, record) => sum + record.responseTime, 0);
    return total / this.state.performanceHistory.length;
  }

  recordConnectionSession(eventType) {
    const now = Date.now();
    
    if (eventType === 'connected') {
      this.analytics.connectionSessions.push({
        startTime: now,
        endTime: null
      });
    } else if (eventType === 'disconnected' && this.analytics.connectionSessions.length > 0) {
      const lastSession = this.analytics.connectionSessions[this.analytics.connectionSessions.length - 1];
      if (lastSession && !lastSession.endTime) {
        lastSession.endTime = now;
        this.analytics.totalDowntime += now - lastSession.startTime;
      }
    }
  }

  getUptime() {
    if (!this.state.lastConnected) return 0;
    
    const sessions = this.analytics.connectionSessions.filter(s => s.startTime);
    if (sessions.length === 0) return 0;
    
    const totalUptime = sessions.reduce((total, session) => {
      const endTime = session.endTime || Date.now();
      return total + (endTime - session.startTime);
    }, 0);
    
    return totalUptime;
  }

  getPublicConfig() {
    return {
      baseUrl: this.config.baseUrl,
      timeout: this.config.timeout,
      quickCheckInterval: this.config.quickCheckInterval,
      backgroundInterval: this.config.backgroundInterval,
      preferredModels: this.config.preferredModels
    };
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export { OllamaDetection };