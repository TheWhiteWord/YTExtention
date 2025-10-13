/**
 * YouTube Knowledge Shelf - Side Panel Interface
 * =======================================================================
 * 
 * Side panel implementation for Chrome extension side panel API integration
 * Provides comprehensive video management interface with three-tier functionality
 * 
 * Features:
 * - Tier 1: Basic search and video capture
 * - Tier 2: AI-enhanced search and insights 
 * - Tier 3: Conversational AI interface
 * 
 * Version: 1.0.0 - New Interface Development (Phase 3.5)
 * Compatible: Chrome Extension MV3, Vanilla JavaScript
 */

class SidePanelInterface {
  constructor() {
    this.currentTier = 1;
    this.searchResults = [];
    this.collections = [];
    this.chatSession = null;
    this.currentTab = 'search';
    
    // UI Elements
    this.elements = {
      tierStatus: document.getElementById('tierStatus'),
      tierIndicator: document.getElementById('tierIndicator'),
      tierText: document.getElementById('tierText'),
      searchInput: document.getElementById('searchInput'),
      searchResults: document.getElementById('searchResults'),
      collectionsGrid: document.getElementById('collectionsGrid'),
      chatInput: document.getElementById('chatInput'),
      chatMessages: document.getElementById('chatMessages'),
      chatStatus: document.getElementById('chatStatus'),
      sendChatBtn: document.getElementById('sendChatBtn'),
      chatTab: document.getElementById('chatTab'),
      captureCurrentVideo: document.getElementById('captureCurrentVideo'),
      viewLibrary: document.getElementById('viewLibrary'),
      createCollectionBtn: document.getElementById('createCollectionBtn'),
      watchStatusFilter: document.getElementById('watchStatusFilter'),
      collectionFilter: document.getElementById('collectionFilter')
    };
    
    this.init();
  }

  async init() {
    console.log('Initializing Side Panel Interface...');
    
    // Set up event listeners
    this.setupEventListeners();
    
    // Initialize messaging
    this.setupMessaging();
    
    // Load initial data
    await this.loadInitialData();
    
    // Check tier status
    await this.updateTierStatus();
    
    console.log('Side Panel Interface initialized');
  }

  setupEventListeners() {
    // Tab switching
    document.querySelectorAll('.sidepanel-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        this.switchTab(e.target.dataset.tab);
      });
    });

    // Search functionality
    this.elements.searchInput.addEventListener('input', 
      this.debounce((e) => this.performSearch(e.target.value), 300)
    );

    // Filters
    this.elements.watchStatusFilter.addEventListener('change', 
      () => this.applyFilters()
    );
    this.elements.collectionFilter.addEventListener('change', 
      () => this.applyFilters()
    );

    // Quick actions
    this.elements.captureCurrentVideo.addEventListener('click', 
      () => this.captureCurrentVideo()
    );
    this.elements.viewLibrary.addEventListener('click', 
      () => this.openDashboard()
    );
    this.elements.createCollectionBtn.addEventListener('click', 
      () => this.createCollection()
    );

    // Chat functionality (Tier 3)
    this.elements.chatInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendChatMessage();
      }
    });
    this.elements.sendChatBtn.addEventListener('click', 
      () => this.sendChatMessage()
    );

    // Settings
    document.getElementById('settingsBtn').addEventListener('click', 
      () => this.openSettings()
    );
  }

  setupMessaging() {
    // Listen for messages from background script
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        this.handleMessage(message, sender, sendResponse);
      });
    }
  }

  async handleMessage(message, sender, sendResponse) {
    try {
      switch (message.action) {
        case 'tier-status-update':
          this.updateTierDisplay(message.data);
          break;
          
        case 'ai-status-update':
          this.handleAIStatusUpdate(message.data);
          break;
          
        case 'video-captured':
          this.handleVideoCaptured(message.data);
          break;
          
        case 'search-results':
          this.displaySearchResults(message.data.results);
          break;
          
        case 'chat-response':
          this.displayChatResponse(message.data);
          break;
          
        default:
          console.log('Unknown message action:', message.action);
      }
      
      sendResponse({ success: true });
    } catch (error) {
      console.error('Error handling message:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  async loadInitialData() {
    try {
      // Load collections for filter dropdown
      await this.loadCollections();
      
      // Load recent videos for quick access
      await this.loadRecentVideos();
      
      // Load recent items for display
      await this.loadRecentItems();
      
    } catch (error) {
      console.error('Error loading initial data:', error);
    }
  }
  
  async loadRecentItems() {
    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'get-videos',
        payload: { limit: 3, sortBy: 'createdAt', order: 'desc' }
      });
      
      if (response && response.success && response.videos && response.videos.length > 0) {
        this.displayRecentItems(response.videos.slice(0, 3));
      }
    } catch (error) {
      console.error('Error loading recent items:', error);
    }
  }
  
  displayRecentItems(videos) {
    const recentSection = document.getElementById('recentItemsSection');
    const recentList = document.getElementById('recentItemsList');
    
    if (!recentSection || !recentList || videos.length === 0) {
      if (recentSection) recentSection.style.display = 'none';
      return;
    }
    
    recentSection.style.display = 'block';
    recentList.innerHTML = '';
    
    videos.forEach(video => {
      const item = document.createElement('div');
      item.className = 'recent-item';
      item.style.cssText = `
        display: flex;
        align-items: center;
        gap: var(--yt-shelf-space-2);
        padding: var(--yt-shelf-space-2);
        background: var(--yt-shelf-surface-primary);
        border-radius: var(--yt-shelf-radius-sm);
        border: 1px solid var(--yt-shelf-gray-100);
        cursor: pointer;
        font-size: var(--yt-shelf-font-size-sm);
        transition: background-color 0.2s ease;
      `;
      
      const statusEmoji = {
        'unwatched': '⚪',
        'in-progress': '🔵',
        'watched': '✅'
      };
      
      item.innerHTML = `
        <div style="
          width: 32px;
          height: 24px;
          background: var(--yt-shelf-gray-200);
          border-radius: var(--yt-shelf-radius-sm);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
        ">
          ${statusEmoji[video.watchStatus || 'unwatched']}
        </div>
        <div style="flex: 1; min-width: 0;">
          <div style="font-weight: var(--yt-shelf-font-weight-medium); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${video.title}">${video.title}</div>
          <div style="color: var(--yt-shelf-gray-500); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${video.channelTitle}</div>
        </div>
      `;
      
      item.addEventListener('mouseover', () => {
        item.style.background = 'var(--yt-shelf-gray-50)';
      });
      
      item.addEventListener('mouseout', () => {
        item.style.background = 'var(--yt-shelf-surface-primary)';
      });
      
      item.addEventListener('click', () => {
        if (video.canonicalUrl) {
          chrome.tabs.create({url: video.canonicalUrl});
        }
      });
      
      recentList.appendChild(item);
    });
  }

  async updateTierStatus() {
    try {
      const response = await this.sendMessage({
        action: 'get-tier-status',
        source: 'sidepanel'
      });
      
      if (response.success) {
        this.updateTierDisplay(response.data);
      }
    } catch (error) {
      console.error('Error updating tier status:', error);
      // Default to Tier 1
      this.updateTierDisplay({ currentTier: 1, ollamaAvailable: false });
    }
  }

  updateTierDisplay(tierData) {
    this.currentTier = tierData.currentTier || 1;
    const indicator = this.elements.tierIndicator;
    const text = this.elements.tierText;
    
    // Update visual indicator
    indicator.className = 'tier-indicator';
    
    switch (this.currentTier) {
      case 1:
        text.textContent = 'Tier 1 - Basic Features';
        break;
      case 2:
        indicator.classList.add('tier-indicator--tier2');
        text.textContent = 'Tier 2 - AI Enhanced';
        break;
      case 3:
        indicator.classList.add('tier-indicator--tier3');
        text.textContent = 'Tier 3 - Conversational AI';
        this.enableChatInterface();
        break;
      default:
        indicator.classList.add('tier-indicator--offline');
        text.textContent = 'Tier 1 - Basic Features';
    }
    
    // Update chat tab visibility and functionality
    if (this.currentTier >= 3) {
      this.elements.chatTab.style.display = 'block';
      this.elements.chatInput.disabled = false;
      this.elements.sendChatBtn.disabled = false;
      this.elements.chatStatus.className = 'yt-shelf-status yt-shelf-status--complete';
      this.elements.chatStatus.textContent = 'AI Chat Available';
    } else {
      this.elements.chatInput.disabled = true;
      this.elements.sendChatBtn.disabled = true;
      this.elements.chatStatus.className = 'yt-shelf-status yt-shelf-status--offline';
      this.elements.chatStatus.textContent = 
        `Chat requires Tier 3 (Current: Tier ${this.currentTier})`;
    }
  }

  switchTab(tabName) {
    // Update active tab button
    document.querySelectorAll('.sidepanel-tab').forEach(tab => {
      tab.classList.remove('active');
      if (tab.dataset.tab === tabName) {
        tab.classList.add('active');
      }
    });

    // Update active tab pane
    document.querySelectorAll('.tab-pane').forEach(pane => {
      pane.classList.remove('active');
    });
    
    const targetPane = document.getElementById(`${tabName}Tab`) || 
                      document.getElementById(`${tabName}TabPane`);
    if (targetPane) {
      targetPane.classList.add('active');
    }

    this.currentTab = tabName;

    // Load tab-specific data
    switch (tabName) {
      case 'collections':
        this.loadCollections();
        break;
      case 'chat':
        this.initChatSession();
        break;
    }
  }

  async performSearch(query) {
    if (!query.trim()) {
      this.elements.searchResults.innerHTML = '';
      return;
    }

    this.showProcessing('searchProcessing');

    try {
      const searchType = this.currentTier >= 2 ? 'ai-enhanced' : 'basic';
      
      const response = await this.sendMessage({
        action: 'search-videos',
        data: {
          query: query.trim(),
          searchType,
          filters: this.getActiveFilters(),
          pagination: { page: 1, limit: 20 }
        },
        source: 'sidepanel',
        tier: this.currentTier
      });

      if (response.success) {
        this.displaySearchResults(response.data.results);
      } else {
        throw new Error(response.error?.message || 'Search failed');
      }
    } catch (error) {
      console.error('Search error:', error);
      this.showError('Failed to search videos: ' + error.message);
    } finally {
      this.hideProcessing('searchProcessing');
    }
  }

  displaySearchResults(results) {
    const container = this.elements.searchResults;
    
    if (!results || results.length === 0) {
      container.innerHTML = `
        <div class="yt-shelf-text-center yt-shelf-text-gray-500 yt-shelf-p-4">
          No videos found
        </div>
      `;
      return;
    }

    container.innerHTML = results.map(video => `
      <div class="yt-shelf-search-result-item" data-video-id="${video.videoEntryId}">
        <img 
          src="${video.thumbnail}" 
          alt="${video.title}" 
          class="yt-shelf-search-result-thumbnail"
          onerror="this.style.display='none'"
        >
        <div class="yt-shelf-search-result-content">
          <div class="yt-shelf-search-result-title">${this.escapeHtml(video.title)}</div>
          <div class="yt-shelf-search-result-meta">
            <span>${video.channel}</span>
            <span>•</span>
            <span class="yt-shelf-badge yt-shelf-badge--gray">${video.watchStatus}</span>
            ${video.personalRating ? `
              <span>•</span>
              <span>${'★'.repeat(video.personalRating)}</span>
            ` : ''}
          </div>
          ${video.customTags ? `
            <div class="yt-shelf-search-result-tags">
              ${video.customTags.map(tag => `
                <span class="yt-shelf-search-tag">${this.escapeHtml(tag)}</span>
              `).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `).join('');

    // Add click handlers to results
    container.querySelectorAll('.yt-shelf-search-result-item').forEach(item => {
      item.addEventListener('click', () => {
        const videoId = item.dataset.videoId;
        this.openVideoDetails(videoId);
      });
    });
  }

  async loadCollections() {
    this.showProcessing('collectionsProcessing');

    try {
      const response = await this.sendMessage({
        action: 'get-collections',
        source: 'sidepanel'
      });

      if (response.success) {
        this.collections = response.data.collections || [];
        this.displayCollections();
        this.updateCollectionFilter();
      }
    } catch (error) {
      console.error('Error loading collections:', error);
    } finally {
      this.hideProcessing('collectionsProcessing');
    }
  }

  displayCollections() {
    const container = this.elements.collectionsGrid;
    
    if (this.collections.length === 0) {
      container.innerHTML = `
        <div class="yt-shelf-text-center yt-shelf-text-gray-500">
          No collections yet. Create your first collection!
        </div>
      `;
      return;
    }

    container.innerHTML = this.collections.map(collection => `
      <div class="collection-card" data-collection-id="${collection.collectionId}">
        <div class="collection-name">${this.escapeHtml(collection.name)}</div>
        <div class="collection-count">${collection.videoCount} videos</div>
      </div>
    `).join('');

    // Add click handlers
    container.querySelectorAll('.collection-card').forEach(card => {
      card.addEventListener('click', () => {
        const collectionId = card.dataset.collectionId;
        this.openCollection(collectionId);
      });
    });
  }

  updateCollectionFilter() {
    const select = this.elements.collectionFilter;
    select.innerHTML = '<option value="">All Collections</option>';
    
    this.collections.forEach(collection => {
      const option = document.createElement('option');
      option.value = collection.collectionId;
      option.textContent = collection.name;
      select.appendChild(option);
    });
  }

  async captureCurrentVideo() {
    try {
      this.showProcessing('searchProcessing');
      
      // Get current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab.url || !tab.url.includes('youtube.com/watch')) {
        this.showError('Please navigate to a YouTube video page first.');
        return;
      }
      
      // Extract video ID from URL
      const url = new URL(tab.url);
      const videoId = url.searchParams.get('v');
      
      if (!videoId) {
        this.showError('Could not extract video ID.');
        return;
      }
      
      // Get video data from tab
      const videoData = await this.getVideoDataFromTab(tab.id);
      
      const videoInfo = {
        id: videoId,
        url: tab.url,
        title: videoData?.title || tab.title,
        channel: videoData?.channel || 'Unknown Channel',
        description: videoData?.description || '',
        thumbnail: videoData?.thumbnail || ''
      };
      
      // Save video
      const saveData = {
        video: videoInfo,
        collection: 'watch-later',
        tags: [],
        notes: '',
        savedAt: new Date().toISOString(),
        tier: this.currentTier,
        requestAI: this.currentTier >= 2
      };
      
      const response = await chrome.runtime.sendMessage({
        kind: 'save-video',
        payload: saveData,
        requestId: `sidepanel-${Date.now()}`,
        source: 'sidepanel'
      });
      
      if (response && response.success) {
        this.showSuccess(`✅ Video saved: "${videoInfo.title}"`);
        // Refresh recent items and search if active
        this.loadRecentItems();
        const currentQuery = this.elements.searchInput.value;
        if (currentQuery.trim()) {
          await this.performSearch(currentQuery);
        }
      } else {
        this.showError('Failed to save video.');
      }
      
    } catch (error) {
      console.error('Error capturing video:', error);
      this.showError('Failed to capture video: ' + error.message);
    } finally {
      this.hideProcessing('searchProcessing');
    }
  }
  
  async getVideoDataFromTab(tabId) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        function: () => {
          const titleElement = document.querySelector('h1.ytd-watch-metadata yt-formatted-string');
          const channelElement = document.querySelector('#owner #channel-name a');
          const descElement = document.querySelector('#description-text');
          
          return {
            title: titleElement?.textContent?.trim() || document.title,
            channel: channelElement?.textContent?.trim() || 'Unknown Channel',
            description: descElement?.textContent?.trim() || '',
            thumbnail: document.querySelector('video')?.poster || ''
          };
        }
      });
      
      return results[0]?.result;
    } catch (error) {
      console.error('Error getting video data from tab:', error);
      return null;
    }
  }

  async sendChatMessage() {
    const input = this.elements.chatInput;
    const message = input.value.trim();
    
    if (!message) return;

    // Add user message to chat
    this.addChatMessage(message, 'user');
    input.value = '';

    this.showProcessing('chatProcessing');

    try {
      if (!this.chatSession) {
        this.chatSession = 'session_' + Date.now();
      }

      const response = await this.sendMessage({
        action: 'chat-query',
        data: {
          userInput: message,
          sessionId: this.chatSession,
          context: {
            currentVideo: null, // Could be set based on current YouTube tab
            recentVideos: this.getRecentVideoIds()
          }
        },
        source: 'sidepanel',
        tier: this.currentTier
      });

      if (response.success) {
        this.addChatMessage(response.data.answer, 'assistant');
        
        // Show suggested follow-up questions
        if (response.data.suggestedQueries?.length > 0) {
          this.showSuggestedQueries(response.data.suggestedQueries);
        }
      } else {
        throw new Error(response.error?.message || 'Chat request failed');
      }
    } catch (error) {
      console.error('Chat error:', error);
      this.addChatMessage('Sorry, I encountered an error processing your question.', 'assistant');
    } finally {
      this.hideProcessing('chatProcessing');
    }
  }

  addChatMessage(message, sender) {
    const container = this.elements.chatMessages;
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message chat-message--${sender}`;
    messageDiv.textContent = message;
    
    container.appendChild(messageDiv);
    container.scrollTop = container.scrollHeight;
  }

  enableChatInterface() {
    const chatInterface = document.getElementById('chatInterface');
    chatInterface.style.display = 'flex';
  }

  initChatSession() {
    if (this.currentTier < 3) return;
    
    // Initialize chat with welcome message if empty
    if (this.elements.chatMessages.children.length === 0) {
      this.addChatMessage(
        'Hello! I can help you explore your video collection. Try asking me about specific topics, finding related videos, or discovering learning paths.',
        'assistant'
      );
    }
  }

  // Utility methods
  getActiveFilters() {
    return {
      watchStatus: this.elements.watchStatusFilter.value,
      collection: this.elements.collectionFilter.value
    };
  }

  getRecentVideoIds() {
    // Return array of recently viewed video IDs
    // This would be populated from search results or other interactions
    return this.searchResults.slice(0, 5).map(video => video.videoEntryId);
  }

  async sendMessage(message) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.runtime) {
        chrome.runtime.sendMessage(message, resolve);
      } else {
        // Fallback for development/testing
        console.log('Would send message:', message);
        resolve({ success: false, error: { message: 'Chrome runtime not available' } });
      }
    });
  }

  debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  showProcessing(elementId) {
    const element = document.getElementById(elementId);
    if (element) {
      element.classList.add('active');
    }
  }

  hideProcessing(elementId) {
    const element = document.getElementById(elementId);
    if (element) {
      element.classList.remove('active');
    }
  }

  showSuccess(message) {
    // Could be enhanced with a toast notification system
    console.log('Success:', message);
  }

  showError(message) {
    // Could be enhanced with a toast notification system
    console.error('Error:', message);
  }

  // Navigation methods
  openVideoDetails(videoId) {
    // Open video details in dashboard or new tab
    this.sendMessage({
      action: 'open-video-details',
      data: { videoId },
      source: 'sidepanel'
    });
  }

  openCollection(collectionId) {
    // Filter search by collection
    this.elements.collectionFilter.value = collectionId;
    this.switchTab('search');
    this.applyFilters();
  }

  applyFilters() {
    const currentQuery = this.elements.searchInput.value;
    if (currentQuery.trim()) {
      this.performSearch(currentQuery);
    }
  }

  createCollection() {
    // This could open a modal or navigate to dashboard
    // For now, we'll send a message to handle it
    this.sendMessage({
      action: 'create-collection',
      source: 'sidepanel'
    });
  }

  openDashboard() {
    chrome.tabs.create({url: 'options.html'});
  }

  openSettings() {
    this.sendMessage({
      action: 'open-settings',
      source: 'sidepanel'
    });
  }

  loadRecentVideos() {
    // Load recently accessed videos for quick display
    // This would populate initial search results or recent activity
  }

  showSuggestedQueries(queries) {
    // Display suggested follow-up questions in chat interface
    // Implementation would add clickable query suggestions
    console.log('Suggested queries:', queries);
  }

  handleAIStatusUpdate(data) {
    // Handle AI processing status updates
    console.log('AI status update:', data);
  }

  handleVideoCaptured(data) {
    // Handle video capture completion
    this.showSuccess('Video captured and processed!');
  }

  displayChatResponse(data) {
    // Handle incoming chat responses
    this.addChatMessage(data.answer, 'assistant');
  }
}

// Initialize when DOM is loaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new SidePanelInterface();
  });
} else {
  new SidePanelInterface();
}