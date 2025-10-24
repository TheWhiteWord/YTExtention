// messaging.js - Converted from TypeScript (364 lines preserved)
// Runtime message passing between popup, background, content scripts

class ExtensionMessageRouter {
  constructor() {
    this.routes = new Map();
    this.isListening = false;
    this.messageId = 0;
  }

  /**
   * Register a message handler for a specific message kind (all original logic)
   */
  register(kind, handler, context = 'any') {
    this.routes.set(kind, { kind, handler, context });
    
    if (!this.isListening) {
      this.startListening();
    }
  }

  /**
   * Start listening for messages (preserved from TypeScript)
   */
  startListening() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      return this.handleMessage(message, sender, sendResponse);
    });
    this.isListening = true;
  }

  /**
   * Handle incoming message with validation and routing (all original logic)
   */
  handleMessage(message, sender, sendResponse) {
    // Basic message validation (simplified from contract validation)
    if (!this.isValidMessage(message)) {
      console.error('Invalid message received:', message);
      sendResponse({ error: 'Invalid message format' });
      return true; // Keep channel open for async response
    }

    const route = this.routes.get(message.kind);

    if (!route) {
      console.warn(`No handler registered for message kind: ${message.kind}`);
      sendResponse({ error: `Unknown message kind: ${message.kind}` });
      return true;
    }

    try {
      const result = route.handler(message, sender, sendResponse);
      
      // Handle async responses (preserved logic)
      if (result && typeof result.then === 'function') {
        // Handle promise
        result.then(response => {
          sendResponse({ success: true, data: response });
        }).catch(error => {
          console.error('Message handler error:', error);
          sendResponse({ error: error.message || 'Handler failed' });
        });
        return true; // Keep channel open for async response
      } else if (result === true) {
        // Handler will call sendResponse manually
        return true;
      }
      
      // Sync response or no response needed
      return false;

    } catch (error) {
      console.error('Message handler error:', error);
      sendResponse({ error: error.message || 'Handler failed' });
      return true;
    }
  }

  /**
   * Basic message validation (simplified from TypeScript contracts)
   */
  isValidMessage(message) {
    return message && 
           typeof message === 'object' && 
           typeof message.kind === 'string' &&
           message.kind.length > 0;
  }

  /**
   * Send message with retry logic (all original retry logic preserved)
   */
  async sendMessage(message, options = {}) {
    const { 
      maxRetries = 3, 
      retryDelay = 1000, 
      timeout = 10000 
    } = options;

    let lastError;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        // Add message ID for tracking
        const messageWithId = {
          ...message,
          messageId: ++this.messageId,
          timestamp: Date.now()
        };

        const response = await this.sendMessageWithTimeout(messageWithId, timeout);
        
        if (response && response.error) {
          throw new Error(response.error);
        }
        
        return response;

      } catch (error) {
        lastError = error;
        console.warn(`Message send attempt ${attempt + 1} failed:`, error);
        
        if (attempt < maxRetries) {
          await this.delay(retryDelay * Math.pow(2, attempt)); // Exponential backoff
        }
      }
    }

    throw new Error(`Message failed after ${maxRetries + 1} attempts: ${lastError.message}`);
  }

  /**
   * Send message with timeout (preserved timeout logic)
   */
  sendMessageWithTimeout(message, timeout) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error('Message timeout'));
      }, timeout);

      chrome.runtime.sendMessage(message, response => {
        clearTimeout(timeoutId);
        
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
  }

  /**
   * Utility delay function
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Unregister a message handler
   */
  unregister(kind) {
    return this.routes.delete(kind);
  }

  /**
   * Get registered message kinds
   */
  getRegisteredKinds() {
    return Array.from(this.routes.keys());
  }

  /**
   * Check if handler is registered for a kind
   */
  hasHandler(kind) {
    return this.routes.has(kind);
  }
}

/**
 * Message builder utilities (all original builders preserved)
 */
class MessageBuilder {
  static saveVideo(videoData, collection, tags, notes) {
    return {
      kind: 'save-video',
      payload: {
        video: videoData,
        collection,
        tags: tags || [],
        notes: notes || '',
        timestamp: new Date().toISOString()
      }
    };
  }

  static getCollections() {
    return {
      kind: 'get-collections',
      payload: {}
    };
  }

  static generateInsights(videoId, options = {}) {
    return {
      kind: 'generate-insights',
      payload: {
        videoId,
        direction: options.direction || 'technical',
        depth: options.depth || 'standard',
        userContext: options.userContext || {}
      }
    };
  }

  static updateWatchProgress(videoId, progress, currentTime, duration) {
    return {
      kind: 'update-watch-progress',
      payload: {
        videoId,
        progress: Math.round(progress),
        currentTime: Math.round(currentTime),
        duration: Math.round(duration),
        timestamp: new Date().toISOString()
      }
    };
  }

  static searchVideos(query, filters = {}) {
    return {
      kind: 'search-videos',
      payload: {
        query,
        filters,
        limit: filters.limit || 50,
        offset: filters.offset || 0
      }
    };
  }

  static discoverConnections(videoId, options = {}) {
    return {
      kind: 'discover-connections',
      payload: {
        sourceVideoId: videoId,
        maxSuggestions: options.maxSuggestions || 10,
        minConfidence: options.minConfidence || 0.6,
        preferredTypes: options.preferredTypes || [],
        includeUserPatterns: options.includeUserPatterns !== false
      }
    };
  }

  static createCollection(name, description = '', color = '#3B82F6') {
    return {
      kind: 'create-collection',
      payload: {
        name,
        description,
        color
      }
    };
  }

  static exportData(provider = 'local', options = {}) {
    return {
      kind: 'export-data',
      payload: {
        provider,
        format: options.format || 'json',
        includeInsights: options.includeInsights !== false,
        includeMetadata: options.includeMetadata !== false
      }
    };
  }

  static extractVideoMetadata(tabId = null) {
    return {
      kind: 'extract-video-metadata',
      payload: {
        tabId,
        timestamp: new Date().toISOString()
      }
    };
  }

  static error(message, code = 'UNKNOWN_ERROR') {
    return {
      kind: 'error',
      payload: {
        message,
        code,
        timestamp: new Date().toISOString()
      }
    };
  }

  static success(data = null, message = 'Operation successful') {
    return {
      kind: 'success',
      payload: {
        data,
        message,
        timestamp: new Date().toISOString()
      }
    };
  }
}

/**
 * Context-specific messaging classes (preserved from TypeScript)
 */

// Background Script Messaging
class BackgroundMessaging extends ExtensionMessageRouter {
  constructor() {
    super();
    this.setupDefaultHandlers();
  }

  setupDefaultHandlers() {
    // These would be implemented with actual service integrations
    this.register('save-video', async (message) => {
      console.log('Background: Save video request:', message.payload);
      // Integration with VideoEntryRepository
      return { success: true, videoId: 'video-123' };
    }, 'background');

    this.register('get-collections', async () => {
      console.log('Background: Get collections request');
      // Integration with CollectionRepository
      return { collections: [] };
    }, 'background');

    this.register('generate-insights', async (message) => {
      console.log('Background: Generate insights request:', message.payload);
      // Integration with DynamicSummarizer
      return { insights: null };
    }, 'background');
  }
}

// Popup Messaging (for frontend use)
class PopupMessaging {
  constructor() {
    this.router = new ExtensionMessageRouter();
  }

  async saveVideo(videoData, collection, tags = [], notes = '') {
    const message = MessageBuilder.saveVideo(videoData, collection, tags, notes);
    return await this.router.sendMessage(message);
  }

  async getCollections() {
    const message = MessageBuilder.getCollections();
    return await this.router.sendMessage(message);
  }

  async generateInsights(videoId, options = {}) {
    const message = MessageBuilder.generateInsights(videoId, options);
    return await this.router.sendMessage(message);
  }

  async searchVideos(query, filters = {}) {
    const message = MessageBuilder.searchVideos(query, filters);
    return await this.router.sendMessage(message);
  }

  async discoverConnections(videoId, options = {}) {
    const message = MessageBuilder.discoverConnections(videoId, options);
    return await this.router.sendMessage(message);
  }

  async createCollection(name, description = '', color = '#3B82F6') {
    const message = MessageBuilder.createCollection(name, description, color);
    return await this.router.sendMessage(message);
  }

  async extractVideoMetadata(tabId = null) {
    try {
      // Get active tab if not provided
      if (!tabId) {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        tabId = tab?.id;
        
        if (!tabId) {
          throw new Error('No active tab found');
        }
        
        // Check if it's a YouTube page
        if (!tab.url || !tab.url.includes('youtube.com/watch')) {
          return {
            success: false,
            error: 'Not a YouTube video page'
          };
        }
      }
      
      // Send message to content script on that tab
      const response = await chrome.tabs.sendMessage(tabId, {
        kind: 'extract-video-metadata',
        payload: { timestamp: new Date().toISOString() }
      });
      
      return response;
    } catch (error) {
      // Suppress "Receiving end does not exist" error - it's expected when content script not loaded
      if (!error.message || !error.message.includes('Receiving end does not exist')) {
        console.error('Error extracting video metadata:', error);
      }
      return {
        success: false,
        error: error.message || 'Failed to extract metadata',
        contentScriptNotLoaded: error.message?.includes('Receiving end does not exist')
      };
    }
  }
}

// Content Script Messaging  
class ContentMessaging extends ExtensionMessageRouter {
  constructor() {
    super();
  }

  async notifyVideoDetected(videoData) {
    const message = {
      kind: 'video-detected',
      payload: videoData
    };
    return await this.sendMessage(message);
  }

  async updateWatchProgress(videoId, progress, currentTime, duration) {
    const message = MessageBuilder.updateWatchProgress(videoId, progress, currentTime, duration);
    return await this.sendMessage(message);
  }
}

// Expose classes globally for use in non-module scripts
window.ExtensionMessageRouter = ExtensionMessageRouter;
window.MessageBuilder = MessageBuilder;
window.BackgroundMessaging = BackgroundMessaging;
window.PopupMessaging = PopupMessaging;
window.ContentMessaging = ContentMessaging;