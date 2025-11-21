// AICoordinator Integration Example for UI Components
// Shows how popup.js, sidepanel.js, and dashboard.js would use the AICoordinator

import { AICoordinator } from '../services/archive/AICoordinator.js';

/**
 * Example: Enhanced Popup Integration
 * Shows how popup.js would integrate AICoordinator for Tier 2/3 functionality
 */
class EnhancedPopupExample {
  constructor() {
    this.aiCoordinator = new AICoordinator();
    this.currentTier = 1;
    this.setupEventListeners();
  }

  async initialize() {
    console.log('🔄 Initializing Enhanced Popup...');
    
    // Get tier status to determine available features
    const tierStatus = await this.aiCoordinator.getTierStatus();
    this.currentTier = tierStatus.currentTier;
    
    // Update UI based on tier
    this.updateUIForTier(tierStatus);
    
    console.log(`✅ Popup initialized - Tier ${this.currentTier} active`);
  }

  updateUIForTier(tierStatus) {
    const aiInsightsSection = document.getElementById('ai-insights-section');
    const chatInterface = document.getElementById('chat-interface');
    
    if (tierStatus.currentTier >= 2) {
      // Enable Tier 2 features
      if (aiInsightsSection) {
        aiInsightsSection.style.display = 'block';
        aiInsightsSection.innerHTML = `
          <div class="tier-status">
            <span class="tier-badge tier-2">AI Enhanced</span>
            <span class="ai-status ${tierStatus.aiStatus.connected ? 'connected' : 'offline'}">
              ${tierStatus.aiStatus.connected ? '🤖 AI Ready' : '🤖 AI Offline'}
            </span>
          </div>
          <div class="ai-controls">
            <button id="generate-insights">✨ Generate AI Insights</button>
            <button id="find-connections">🔗 Find Related Videos</button>
          </div>
        `;
      }
    }
    
    if (tierStatus.currentTier >= 3) {
      // Enable Tier 3 features
      if (chatInterface) {
        chatInterface.style.display = 'block';
        chatInterface.innerHTML = `
          <div class="chat-header">
            <span class="tier-badge tier-3">Conversational AI</span>
          </div>
          <div id="chat-messages" class="chat-messages"></div>
          <div class="chat-input">
            <input type="text" id="chat-query" placeholder="Ask about your videos..." />
            <button id="send-query">Send</button>
          </div>
        `;
      }
    }
  }

  async processCurrentVideo() {
    try {
      const videoData = await this.getCurrentVideoData();
      if (!videoData) {
        throw new Error('No video data available');
      }

      // Show processing status
      this.showProcessingStatus('Analyzing video with AI...');

      // Use AICoordinator to process the video
      const result = await this.aiCoordinator.processVideoEntry(videoData, {
        generateInsights: true,
        discoverConnections: true,
        directions: ['technical', 'educational', 'personal'],
        maxConnections: 3
      });

      // Update UI with results
      this.displayAIInsights(result.aiInsights);
      this.displayConnections(result.connections);
      
      this.hideProcessingStatus();
      
      return result;
      
    } catch (error) {
      console.error('Video processing failed:', error);
      this.showError(`AI processing failed: ${error.message}`);
    }
  }

  async handleChatQuery(userInput) {
    try {
      const chatMessages = document.getElementById('chat-messages');
      
      // Add user message to chat
      this.addChatMessage('user', userInput);
      
      // Show typing indicator
      this.addChatMessage('ai', 'Thinking...', 'typing');
      
      // Process query with AICoordinator
      const response = await this.aiCoordinator.processConversationalQuery(userInput, {
        sessionId: this.getCurrentSessionId(),
        currentVideo: await this.getCurrentVideoId(),
        recentVideos: await this.getRecentVideoIds()
      });
      
      // Remove typing indicator and add response
      this.removeChatMessage('typing');
      this.addChatMessage('ai', response.response.answer);
      
      // Add suggested queries as quick buttons
      this.addSuggestedQueries(response.response.suggestedQueries);
      
      return response;
      
    } catch (error) {
      console.error('Chat query failed:', error);
      this.removeChatMessage('typing');
      this.addChatMessage('ai', 'Sorry, I had trouble processing your question. Please try again.');
    }
  }

  setupEventListeners() {
    // Listen for AI processing events
    document.addEventListener('ai-processing-update', (event) => {
      this.handleProcessingUpdate(event.detail);
    });

    // Listen for Ollama status changes
    document.addEventListener('ollama-status-update', (event) => {
      this.handleOllamaStatusUpdate(event.detail);
    });

    // Setup UI event listeners (when DOM is ready)
    document.addEventListener('DOMContentLoaded', () => {
      const generateInsightsBtn = document.getElementById('generate-insights');
      if (generateInsightsBtn) {
        generateInsightsBtn.addEventListener('click', () => this.processCurrentVideo());
      }

      const sendQueryBtn = document.getElementById('send-query');
      const chatInput = document.getElementById('chat-query');
      if (sendQueryBtn && chatInput) {
        sendQueryBtn.addEventListener('click', () => {
          const query = chatInput.value.trim();
          if (query) {
            this.handleChatQuery(query);
            chatInput.value = '';
          }
        });

        chatInput.addEventListener('keypress', (e) => {
          if (e.key === 'Enter') {
            sendQueryBtn.click();
          }
        });
      }
    });
  }

  // UI Helper Methods

  displayAIInsights(aiInsights) {
    const insightsContainer = document.getElementById('ai-insights-display');
    if (!insightsContainer) return;

    const summariesHtml = Object.entries(aiInsights.directionalSummaries)
      .map(([direction, summary]) => `
        <div class="insight-card">
          <h4 class="insight-direction">${direction.charAt(0).toUpperCase() + direction.slice(1)}</h4>
          <p class="insight-summary">${summary}</p>
        </div>
      `).join('');

    insightsContainer.innerHTML = `
      <div class="insights-header">
        <span class="confidence-score">Confidence: ${Math.round(aiInsights.confidence * 100)}%</span>
        <span class="model-info">Model: ${aiInsights.ollamaModel}</span>
      </div>
      <div class="insights-grid">
        ${summariesHtml}
      </div>
    `;
  }

  displayConnections(connections) {
    const connectionsContainer = document.getElementById('connections-display');
    if (!connectionsContainer) return;

    const connectionsHtml = connections.relatedVideos
      .slice(0, 3) // Limit to top 3 for popup
      .map(videoId => `
        <div class="connection-item" data-video-id="${videoId}">
          <div class="connection-info">
            <span class="video-title">Related Video</span>
            <span class="similarity-score">${Math.round((connections.similarityScores[videoId] || 0) * 100)}% match</span>
          </div>
          <button class="view-video-btn" onclick="this.openVideo('${videoId}')">View</button>
        </div>
      `).join('');

    connectionsContainer.innerHTML = `
      <div class="connections-header">
        <h4>🔗 Related Videos</h4>
      </div>
      <div class="connections-list">
        ${connectionsHtml}
      </div>
    `;
  }

  addChatMessage(sender, message, className = '') {
    const chatMessages = document.getElementById('chat-messages');
    if (!chatMessages) return;

    const messageElement = document.createElement('div');
    messageElement.className = `chat-message ${sender}-message ${className}`;
    messageElement.innerHTML = `
      <div class="message-content">${message}</div>
      <div class="message-time">${new Date().toLocaleTimeString()}</div>
    `;

    if (className === 'typing') {
      messageElement.id = 'typing-indicator';
    }

    chatMessages.appendChild(messageElement);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  removeChatMessage(className) {
    const element = document.getElementById('typing-indicator');
    if (element) {
      element.remove();
    }
  }

  showProcessingStatus(message) {
    const statusElement = document.getElementById('processing-status') || this.createStatusElement();
    statusElement.textContent = message;
    statusElement.style.display = 'block';
  }

  hideProcessingStatus() {
    const statusElement = document.getElementById('processing-status');
    if (statusElement) {
      statusElement.style.display = 'none';
    }
  }

  createStatusElement() {
    const element = document.createElement('div');
    element.id = 'processing-status';
    element.className = 'processing-status';
    document.body.appendChild(element);
    return element;
  }

  handleProcessingUpdate(detail) {
    if (detail.status === 'progress') {
      this.showProcessingStatus(`Processing... ${detail.progress}%`);
    } else if (detail.status === 'complete') {
      this.hideProcessingStatus();
    } else if (detail.status === 'error') {
      this.showError(`Processing failed: ${detail.error}`);
    }
  }

  handleOllamaStatusUpdate(detail) {
    const aiStatusElement = document.querySelector('.ai-status');
    if (aiStatusElement) {
      aiStatusElement.className = `ai-status ${detail.connected ? 'connected' : 'offline'}`;
      aiStatusElement.textContent = detail.connected ? '🤖 AI Ready' : '🤖 AI Offline';
    }

    // Reinitialize if AI becomes available
    if (detail.connected && this.currentTier < 2) {
      this.initialize();
    }
  }

  showError(message) {
    console.error(message);
    // In real implementation, would show user-friendly error UI
  }

  // Mock methods - would be implemented with real video data
  async getCurrentVideoData() {
    return {
      videoEntryId: 'current_video_001',
      youtubeId: 'sample123',
      url: window.location.href,
      title: 'Sample Video Title',
      description: 'Sample description'
    };
  }

  getCurrentSessionId() {
    return sessionStorage.getItem('chat-session-id') || 'default-session';
  }

  async getCurrentVideoId() {
    const videoData = await this.getCurrentVideoData();
    return videoData?.videoEntryId;
  }

  async getRecentVideoIds() {
    // Would get from VideoEntryRepository
    return [];
  }
}

/**
 * Usage Example: Initialize Enhanced Popup
 */
function initializeEnhancedPopup() {
  const popup = new EnhancedPopupExample();
  popup.initialize();
  return popup;
}

// Export for use in actual popup.js
export { EnhancedPopupExample, initializeEnhancedPopup };