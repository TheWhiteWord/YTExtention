/**
 * OllamaPrerequisiteChecker.js - Prerequisite Detection & Setup Guidance Service
 * 
 * Purpose: Simple, focused service for checking if Ollama is available and guiding users
 * through setup if missing. Designed for extension startup and save workflow validation.
 * 
 * Features:
 * - Startup detection (blocking check on extension load)
 * - Auto-reconnect with exponential backoff
 * - Setup guide modal integration
 * - Real-time status indicator updates
 * - Event-driven status notifications
 * 
 * Differences from OllamaDetection:
 * - Simpler, focused on prerequisite checking (not comprehensive monitoring)
 * - Designed for UI integration (status indicators, setup modals)
 * - Blocking detection on startup (ensures status known before save)
 * - Auto-reconnect optimized for user workflow (not background monitoring)
 */

import { getOllamaStatusCache, setOllamaStatusCache } from './OllamaStatusCache.js';

class OllamaPrerequisiteChecker {
  constructor(options = {}) {
    this.config = {
      baseUrl: options.baseUrl || 'http://127.0.0.1:11434',
      timeout: options.timeout || 3000,
      retryAttempts: options.retryAttempts || 3,
      
      // Auto-reconnect settings (exponential backoff)
      reconnectEnabled: options.reconnectEnabled !== false,
      reconnectBaseDelay: options.reconnectBaseDelay || 5000,  // Start at 5s
      reconnectMaxDelay: options.reconnectMaxDelay || 60000,   // Cap at 60s
      reconnectMaxAttempts: options.reconnectMaxAttempts || 10, // Give up after 10 attempts
      
      // Event callbacks for UI integration
      onStatusChange: options.onStatusChange || null,
      onReconnected: options.onReconnected || null,
      onSetupRequired: options.onSetupRequired || null,
      
      // Auto-start detection on initialization
      autoStart: options.autoStart !== false
    };
    
    this.state = {
      // Connection status
      status: 'unknown',  // 'unknown' | 'checking' | 'connected' | 'disconnected' | 'reconnecting'
      connected: null,    // Boolean connection state
      lastChecked: null,
      lastError: null,
      
      // Reconnection tracking
      reconnectAttempt: 0,
      reconnectTimeout: null,
      reconnectDelay: this.config.reconnectBaseDelay,
      
      // Available models (basic info)
      models: [],
      hasCompatibleModels: false
    };
    
    this.listeners = new Set();
    this.readyPromise = null;
    
    // Initialize from cache
    this._hydrateFromCache();
    
    // Auto-start detection if enabled
    if (this.config.autoStart) {
      this.readyPromise = this.checkAvailability();
    }
  }
  
  /**
   * Check if Ollama is available (main public API)
   * Returns: Promise<boolean>
   */
  async checkAvailability() {
    this._updateStatus('checking');
    
    try {
      const result = await this._performCheck();
      
      if (result.connected) {
        this._handleConnected(result);
        return true;
      } else {
        this._handleDisconnected(result.error);
        return false;
      }
      
    } catch (error) {
      console.error('[OllamaPrerequisite] Check failed:', error.message);
      this._handleDisconnected(error);
      return false;
    }
  }
  
  /**
   * Get current status (synchronous)
   */
  getStatus() {
    return {
      status: this.state.status,
      connected: this.state.connected,
      lastChecked: this.state.lastChecked,
      lastError: this.state.lastError,
      models: this.state.models,
      hasCompatibleModels: this.state.hasCompatibleModels,
      reconnectAttempt: this.state.reconnectAttempt,
      isReconnecting: this.state.status === 'reconnecting'
    };
  }
  
  /**
   * Check if Ollama is currently available (synchronous, uses cache)
   */
  isAvailable() {
    // If unknown, hydrate from cache
    if (this.state.connected === null) {
      this._hydrateFromCache();
    }
    
    return this.state.connected === true && 
           this.state.status === 'connected' &&
           !this._isStatusStale();
  }
  
  /**
   * Check if user needs setup guidance
   */
  needsSetup() {
    return !this.isAvailable() && this.state.status === 'disconnected';
  }
  
  /**
   * Start auto-reconnect attempts (exponential backoff)
   */
  startReconnect() {
    if (!this.config.reconnectEnabled) {
      console.log('[OllamaPrerequisite] Auto-reconnect disabled');
      return;
    }
    
    if (this.state.reconnectTimeout) {
      console.log('[OllamaPrerequisite] Reconnect already in progress');
      return;
    }
    
    if (this.state.reconnectAttempt >= this.config.reconnectMaxAttempts) {
      console.log('[OllamaPrerequisite] Max reconnect attempts reached, giving up');
      this._emit('reconnect-failed', {
        attempts: this.state.reconnectAttempt,
        reason: 'max_attempts_reached'
      });
      return;
    }
    
    this._updateStatus('reconnecting');
    this.state.reconnectAttempt++;
    
    console.log(`[OllamaPrerequisite] Starting reconnect attempt ${this.state.reconnectAttempt}/${this.config.reconnectMaxAttempts} in ${this.state.reconnectDelay}ms`);
    
    this._emit('reconnecting', {
      attempt: this.state.reconnectAttempt,
      delay: this.state.reconnectDelay
    });
    
    this.state.reconnectTimeout = setTimeout(async () => {
      this.state.reconnectTimeout = null;
      
      const success = await this.checkAvailability();
      
      if (success) {
        console.log('[OllamaPrerequisite] Reconnected successfully!');
        this._resetReconnectState();
        
        // Notify UI
        if (this.config.onReconnected) {
          this.config.onReconnected({ attempt: this.state.reconnectAttempt });
        }
        
        this._emit('reconnected', {
          attempt: this.state.reconnectAttempt
        });
        
      } else {
        // Exponential backoff: double the delay (with max cap)
        this.state.reconnectDelay = Math.min(
          this.state.reconnectDelay * 2,
          this.config.reconnectMaxDelay
        );
        
        // Schedule next attempt
        this.startReconnect();
      }
    }, this.state.reconnectDelay);
  }
  
  /**
   * Stop auto-reconnect attempts
   */
  stopReconnect() {
    if (this.state.reconnectTimeout) {
      clearTimeout(this.state.reconnectTimeout);
      this.state.reconnectTimeout = null;
      console.log('[OllamaPrerequisite] Reconnect stopped');
      
      this._emit('reconnect-stopped', {
        attempt: this.state.reconnectAttempt
      });
    }
  }
  
  /**
   * Show setup guide modal (requires sidepanel integration)
   */
  showSetupGuide() {
    console.log('[OllamaPrerequisite] Showing setup guide...');
    
    if (this.config.onSetupRequired) {
      this.config.onSetupRequired({
        status: this.state.status,
        error: this.state.lastError
      });
    }
    
    this._emit('setup-required', {
      status: this.state.status,
      error: this.state.lastError
    });
  }
  
  /**
   * Get setup instructions (for UI display)
   */
  getSetupInstructions() {
    return {
      title: 'Ollama Setup Required',
      description: 'This extension requires Ollama to be running for AI features.',
      steps: [
        {
          number: 1,
          title: 'Install Ollama',
          description: 'Download and install Ollama from ollama.ai',
          action: { type: 'link', url: 'https://ollama.ai/download' }
        },
        {
          number: 2,
          title: 'Start Ollama',
          description: 'Make sure Ollama is running in the background',
          action: { type: 'command', command: 'ollama serve' }
        },
        {
          number: 3,
          title: 'Download Models',
          description: 'Install recommended models for video analysis',
          action: { type: 'command', command: 'ollama pull qwen3:4B' }
        },
        {
          number: 4,
          title: 'Verify Connection',
          description: 'Click "Check Again" to verify Ollama is running',
          action: { type: 'button', label: 'Check Again', callback: 'retry' }
        }
      ],
      troubleshooting: [
        'Make sure Ollama is running on port 11434 (default)',
        'Check firewall settings allow localhost connections',
        'Try restarting Ollama if connection fails',
        'Verify Ollama is properly installed: ollama --version'
      ]
    };
  }
  
  /**
   * Add event listener
   */
  addEventListener(eventType, callback) {
    this.listeners.add({ eventType, callback });
    return () => this.removeEventListener(eventType, callback);
  }
  
  /**
   * Remove event listener
   */
  removeEventListener(eventType, callback) {
    this.listeners.forEach(listener => {
      if (listener.eventType === eventType && listener.callback === callback) {
        this.listeners.delete(listener);
      }
    });
  }
  
  /**
   * Cleanup (stop reconnect, clear listeners)
   */
  destroy() {
    this.stopReconnect();
    this.listeners.clear();
    console.log('[OllamaPrerequisite] Service destroyed');
  }
  
  // ========== PRIVATE METHODS ==========
  
  /**
   * Perform actual Ollama connectivity check with retries
   */
  async _performCheck() {
    const startTime = Date.now();
    let lastError = null;
    
    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);
        
        const response = await fetch(`${this.config.baseUrl}/api/tags`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        const models = data.models?.map(m => m.name) || [];
        const responseTime = Date.now() - startTime;
        
        return {
          connected: true,
          models,
          responseTime,
          timestamp: Date.now()
        };
        
      } catch (error) {
        lastError = error;
        
        // Don't retry if it's a timeout and we're on the last attempt
        if (attempt === this.config.retryAttempts) {
          break;
        }
        
        // Wait before retry (linear backoff: 500ms, 1000ms, 1500ms)
        await this._delay(attempt * 500);
      }
    }
    
    // All retries failed
    return {
      connected: false,
      error: this._categorizeError(lastError),
      timestamp: Date.now()
    };
  }
  
    /**
   * Handle successful connection
   */
  _handleConnected(result) {
    const wasDisconnected = this.state.connected !== true; // null or false = not connected
    
    this.state.connected = true;
    this.state.lastChecked = result.timestamp;
    this.state.lastConnected = result.timestamp;
    this.state.models = result.models;
    this.state.hasCompatibleModels = this._checkModelCompatibility(result.models);
    
    this._updateStatus('connected');
    this._syncCache();
    this._resetReconnectState();
    
    // Emit status change
    if (this.config.onStatusChange) {
      this.config.onStatusChange({ connected: true, models: result.models });
    }
    
    this._emit('status-changed', {
      connected: true,
      models: result.models,
      hasCompatibleModels: this.state.hasCompatibleModels
    });
    
    // Emit connected event only if state changed (was not connected before)
    if (wasDisconnected) {
      this._emit('connected', {
        models: result.models,
        hasCompatibleModels: this.state.hasCompatibleModels,
        responseTime: result.responseTime
      });
    }
  }
  
  /**
   * Handle disconnection
   */
  _handleDisconnected(error) {
    const wasConnected = this.state.connected === true;
    
    this.state.connected = false;
    this.state.lastChecked = Date.now();
    this.state.lastError = typeof error === 'string' ? error : error?.message || 'Unknown error';
    this.state.models = [];
    this.state.hasCompatibleModels = false;
    
    this._updateStatus('disconnected');
    this._syncCache();
    
    // Emit status change
    if (this.config.onStatusChange) {
      this.config.onStatusChange({ connected: false, error: this.state.lastError });
    }
    
    this._emit('status-changed', {
      connected: false,
      error: this.state.lastError
    });
    
    // Emit disconnected event only if state changed
    if (wasConnected) {
      this._emit('disconnected', {
        error: this.state.lastError
      });
      
      // Trigger setup guide if callback provided
      if (this.config.onSetupRequired) {
        this.config.onSetupRequired({
          error: this.state.lastError,
          status: 'disconnected'
        });
      }
    }
    
    // Auto-start reconnect attempts
    if (this.config.reconnectEnabled) {
      this.startReconnect();
    }
  }
  
  /**
   * Update status and emit event
   */
  _updateStatus(newStatus) {
    const oldStatus = this.state.status;
    this.state.status = newStatus;
    
    if (oldStatus !== newStatus) {
      this._emit('status-updated', {
        oldStatus,
        newStatus,
        timestamp: Date.now()
      });
    }
  }
  
  /**
   * Emit event to listeners
   */
  _emit(eventType, data) {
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
          console.error(`[OllamaPrerequisite] Event listener error for ${eventType}:`, error);
        }
      }
    });
    
    // Emit DOM event for UI integration (browser environment)
    if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') {
      try {
        const domEvent = new CustomEvent(`ollama-prerequisite-${eventType}`, { detail: event });
        document.dispatchEvent(domEvent);
      } catch (error) {
        // Ignore DOM event errors (JSDOM environment)
      }
    }
  }
  
  /**
   * Hydrate state from cache
   */
  _hydrateFromCache() {
    const cached = getOllamaStatusCache();
    if (!cached) {
      return;
    }
    
    this.state.connected = cached.connected;
    this.state.lastChecked = cached.lastChecked;
    this.state.models = cached.models || [];
    this.state.hasCompatibleModels = this._checkModelCompatibility(this.state.models);
    
    // Set status based on cache
    if (this.state.connected) {
      this.state.status = this._isStatusStale() ? 'unknown' : 'connected';
    } else {
      this.state.status = 'disconnected';
    }
  }
  
  /**
   * Sync state to cache
   */
  _syncCache() {
    setOllamaStatusCache({
      connected: this.state.connected,
      lastChecked: this.state.lastChecked,
      models: this.state.models,
      healthScore: this.state.connected ? 1.0 : 0,
      source: 'OllamaPrerequisiteChecker'
    });
  }
  
  /**
   * Check if cached status is stale (>30s old)
   */
  _isStatusStale() {
    if (!this.state.lastChecked) {
      return true;
    }
    
    const ageMs = Date.now() - this.state.lastChecked;
    return ageMs > 30000; // 30 seconds
  }
  
  /**
   * Check if models include compatible ones
   */
  _checkModelCompatibility(models) {
    const compatiblePatterns = [
      /qwen3?/i,
      /llama3?/i,
      /mistral/i,
      /codellama/i
    ];
    
    return models.some(model => 
      compatiblePatterns.some(pattern => pattern.test(model))
    );
  }
  
  /**
   * Categorize error for user-friendly messages
   */
  _categorizeError(error) {
    if (!error) {
      return 'Unknown error';
    }
    
    const message = error.message || String(error);
    
    if (error.name === 'AbortError' || message.includes('timeout')) {
      return 'Connection timeout - Ollama may not be running';
    } else if (message.includes('Failed to fetch') || message.includes('ECONNREFUSED')) {
      return 'Connection refused - Ollama is not running on localhost:11434';
    } else if (message.includes('HTTP 5')) {
      return 'Ollama server error - Try restarting Ollama';
    } else if (message.includes('HTTP 4')) {
      return 'Invalid request - Check Ollama version compatibility';
    } else {
      return `Connection failed: ${message}`;
    }
  }
  
  /**
   * Reset reconnection state
   */
  _resetReconnectState() {
    this.state.reconnectAttempt = 0;
    this.state.reconnectDelay = this.config.reconnectBaseDelay;
    
    if (this.state.reconnectTimeout) {
      clearTimeout(this.state.reconnectTimeout);
      this.state.reconnectTimeout = null;
    }
  }
  
  /**
   * Delay helper
   */
  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export { OllamaPrerequisiteChecker };
