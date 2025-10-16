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

// Import AIStatusManager
import { AIStatusManager } from './lib/AIStatusManager.js';

class SidePanelInterface {
  constructor() {
    this.currentTier = 1;
    this.searchResults = [];
    this.collections = [];
    this.videos = [];
    this.chatSession = null;
    this.currentTab = 'library';
    this.statusManager = null;
    this.statusUnsubscribe = null;
    this.ollamaStatus = { connected: null, message: '' };
    
    // UI Elements
    this.elements = {
      tierStatus: document.getElementById('tierStatus'),
      tierIndicator: document.getElementById('tierIndicator'),
      tierText: document.getElementById('tierText'),
      aiStatusBanner: document.getElementById('aiStatusBanner'),
      searchInput: document.getElementById('searchInput'),
      searchResults: document.getElementById('searchResults'),
      collectionsGrid: document.getElementById('collectionsGrid'),
      chatInput: document.getElementById('chatInput'),
      chatMessages: document.getElementById('chatMessages'),
      chatStatus: document.getElementById('chatStatus'),
      sendChatBtn: document.getElementById('sendChatBtn'),
  chatTab: document.querySelector('.sidepanel-tab[data-tab="chat"]'),
      captureCurrentVideo: document.getElementById('captureCurrentVideo'),
      createCollectionBtn: document.getElementById('createCollectionBtn'),
      watchStatusFilter: document.getElementById('watchStatusFilter'),
      collectionFilter: document.getElementById('collectionFilter'),
      // Library elements
      libraryVideosGrid: document.getElementById('libraryVideosGrid'),
      libraryEmptyState: document.getElementById('libraryEmptyState'),
      libraryProcessing: document.getElementById('libraryProcessing'),
      totalVideosCount: document.getElementById('totalVideosCount'),
      totalCollectionsCount: document.getElementById('totalCollectionsCount'),
      unwatchedCount: document.getElementById('unwatchedCount'),
      libraryCollectionFilter: document.getElementById('libraryCollectionFilter'),
      libraryWatchStatusFilter: document.getElementById('libraryWatchStatusFilter'),
      librarySearchInput: document.getElementById('librarySearchInput'),
      librarySortFilter: document.getElementById('librarySortFilter'),
      recentVideosGrid: document.getElementById('recentVideosGrid'),
      recentVideosSection: document.getElementById('recentVideosSection'),
      videoCountBadge: document.getElementById('videoCountBadge'),
      captureCurrentVideoLib: document.getElementById('captureCurrentVideoLib')
    };
    
    this.init();
  }

  async init() {
    console.log('Initializing Side Panel Interface...');
    
    // Set up event listeners
    this.setupEventListeners();
    
    // Initialize messaging
    this.setupMessaging();

    await this.initAIStatusManager();
    
    // Check if popup requested a specific tab
    await this.checkTargetTab();
    
    // Load initial data
    await this.loadInitialData();
    
    // Check tier status
    await this.updateTierStatus();
    
    console.log('Side Panel Interface initialized');
  }

  async checkTargetTab() {
    try {
      const result = await chrome.storage.local.get('sidepanel-target-tab');
      if (result['sidepanel-target-tab']) {
        const targetTab = result['sidepanel-target-tab'];
        console.log('📍 Switching to requested tab:', targetTab);
        
        // Clear the stored value
        await chrome.storage.local.remove('sidepanel-target-tab');
        
        // Switch to the requested tab
        this.switchTab(targetTab);
      }
    } catch (error) {
      console.error('Error checking target tab:', error);
    }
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
    this.elements.createCollectionBtn.addEventListener('click', 
      () => this.createCollection()
    );

    // Library filters and search
    if (this.elements.libraryCollectionFilter) {
      this.elements.libraryCollectionFilter.addEventListener('change', 
        () => this.renderLibrary()
      );
    }
    if (this.elements.libraryWatchStatusFilter) {
      this.elements.libraryWatchStatusFilter.addEventListener('change', 
        () => this.renderLibrary()
      );
    }
    if (this.elements.librarySortFilter) {
      this.elements.librarySortFilter.addEventListener('change', 
        () => this.renderLibrary()
      );
    }
    if (this.elements.librarySearchInput) {
      this.elements.librarySearchInput.addEventListener('input', 
        this.debounce((e) => this.renderLibrary(), 300)
      );
    }
    if (this.elements.captureCurrentVideoLib) {
      this.elements.captureCurrentVideoLib.addEventListener('click', 
        () => this.captureCurrentVideo()
      );
    }

    // Settings button
    const settingsBtn = document.getElementById('settingsBtn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => this.openSettings());
    }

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

  async initAIStatusManager() {
    try {
      if (this.statusManager) return;

      const existing = window.__ytShelfSidepanelStatusManager;
      if (existing && typeof existing.subscribe === 'function') {
        this.statusManager = existing;
      } else {
        this.statusManager = new AIStatusManager({
          instanceId: 'sidepanel',
          enableDomBridge: true,
          enableRuntimeBridge: true,
          immediateSnapshotOnSubscribe: false
        });
        window.__ytShelfSidepanelStatusManager = this.statusManager;
      }

      this.statusUnsubscribe = this.statusManager.subscribe(payload => this.handleAIStatusUpdate(payload));

      if (typeof window !== 'undefined') {
        window.addEventListener('unload', () => {
          if (this.statusUnsubscribe) {
            this.statusUnsubscribe();
            this.statusUnsubscribe = null;
          }
        }, { once: true });
      }

      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        try {
          const response = await chrome.runtime.sendMessage({
            action: 'ai-status-request',
            source: 'sidepanel'
          });

          if (response?.success && response.data) {
            this.statusManager.applySnapshot(response.data, {
              broadcast: false,
              source: 'background'
            });
          }
        } catch (error) {
          console.error('Failed to request AI status snapshot:', error);
        }
      }
    } catch (error) {
      console.error('AIStatusManager init failed in sidepanel:', error);
    }
  }

  async handleMessage(message, sender, sendResponse) {
    try {
      const action = message.action || message.kind;
      
      switch (action) {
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
          
        case 'open-sidepanel-tab':
          // Switch to specific tab when opened from popup
          if (message.payload?.tab) {
            this.switchTab(message.payload.tab);
          }
          break;
          
        default:
          console.log('Unknown message action:', action);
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
      
      // Load library data
      await this.loadLibraryData();
      
      // Load recent videos for quick access
      await this.loadRecentVideos();
      
      // Load recent items for display
      await this.loadRecentItems();
      
    } catch (error) {
      console.error('Error loading initial data:', error);
    }
  }

  async loadLibraryData() {
    console.log('📚 Loading library data...');
    try {
      this.showProcessing('libraryProcessing');

      // Load videos
      const videosResponse = await chrome.runtime.sendMessage({
        kind: 'get-videos',
        payload: {}
      });

      if (videosResponse && videosResponse.success) {
        this.videos = videosResponse.videos || [];
        console.log(`📹 Loaded ${this.videos.length} videos`);
      }

      // Update stats
      this.updateLibraryStats();

      // Render library
      this.renderLibrary();

      this.hideProcessing('libraryProcessing');
    } catch (error) {
      console.error('❌ Error loading library data:', error);
      this.hideProcessing('libraryProcessing');
    }
  }

  updateLibraryStats() {
    if (this.elements.totalVideosCount) {
      this.elements.totalVideosCount.textContent = this.videos.length;
    }
    if (this.elements.totalCollectionsCount) {
      this.elements.totalCollectionsCount.textContent = this.collections.length;
    }
    if (this.elements.unwatchedCount) {
      const unwatched = this.videos.filter(v => v.watchStatus === 'unwatched').length;
      this.elements.unwatchedCount.textContent = unwatched;
    }
  }

  renderLibrary() {
    console.log('🎨 Rendering library...');
    const grid = this.elements.libraryVideosGrid;
    const emptyState = this.elements.libraryEmptyState;
    const recentGrid = this.elements.recentVideosGrid;
    const countBadge = this.elements.videoCountBadge;

    if (!grid) return;

    // Get filter values
    const collectionFilter = this.elements.libraryCollectionFilter?.value || '';
    const watchStatusFilter = this.elements.libraryWatchStatusFilter?.value || '';
    const sortFilter = this.elements.librarySortFilter?.value || 'savedAt-desc';
    const searchQuery = this.elements.librarySearchInput?.value.toLowerCase() || '';

    // Filter videos
    let filteredVideos = [...this.videos];

    // Search filter
    if (searchQuery) {
      filteredVideos = filteredVideos.filter(v => 
        v.title?.toLowerCase().includes(searchQuery) ||
        v.channelTitle?.toLowerCase().includes(searchQuery) ||
        v.description?.toLowerCase().includes(searchQuery)
      );
    }

    // Collection filter
    if (collectionFilter) {
      filteredVideos = filteredVideos.filter(v => v.collection === collectionFilter);
    }

    // Watch status filter
    if (watchStatusFilter) {
      filteredVideos = filteredVideos.filter(v => v.watchStatus === watchStatusFilter);
    }

    // Sort videos
    filteredVideos = this.sortVideos(filteredVideos, sortFilter);

    console.log(`📋 Displaying ${filteredVideos.length} videos`);

    // Update count badge
    if (countBadge) {
      countBadge.textContent = `(${filteredVideos.length})`;
    }

    // Render recent videos (top 3, no filters applied)
    if (recentGrid && !searchQuery && !collectionFilter && !watchStatusFilter) {
      const recentVideos = this.sortVideos([...this.videos], 'savedAt-desc').slice(0, 3);
      if (recentVideos.length > 0) {
        this.elements.recentVideosSection.style.display = 'block';
        recentGrid.innerHTML = recentVideos.map(video => this.createVideoCard(video, true)).join('');
        this.addVideoCardHandlers(recentGrid);
      } else {
        this.elements.recentVideosSection.style.display = 'none';
      }
    } else {
      // Hide recent section when filtering/searching
      if (this.elements.recentVideosSection) {
        this.elements.recentVideosSection.style.display = 'none';
      }
    }

    // Show/hide empty state
    if (filteredVideos.length === 0) {
      grid.style.display = 'none';
      if (emptyState) emptyState.style.display = 'block';
      return;
    }

    grid.style.display = 'grid';
    if (emptyState) emptyState.style.display = 'none';

    // Render all videos
    grid.innerHTML = filteredVideos.map(video => this.createVideoCard(video)).join('');
    
    // Add click handlers
    this.addVideoCardHandlers(grid);
  }

  sortVideos(videos, sortBy) {
    const [field, order] = sortBy.split('-');
    
    return videos.sort((a, b) => {
      let aVal = a[field];
      let bVal = b[field];

      if (field === 'title' || field === 'channelTitle') {
        aVal = (aVal || '').toLowerCase();
        bVal = (bVal || '').toLowerCase();
      }

      if (field === 'savedAt' || field === 'publishedAt') {
        aVal = new Date(aVal || 0);
        bVal = new Date(bVal || 0);
      }

      if (order === 'asc') {
        return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
      } else {
        return aVal < bVal ? 1 : aVal > bVal ? -1 : 0;
      }
    });
  }

  addVideoCardHandlers(container) {
    container.querySelectorAll('.video-card').forEach(card => {
      // Click to open video
      card.addEventListener('click', (e) => {
        if (!e.target.closest('.video-action-btn')) {
          window.open(card.dataset.url, '_blank');
        }
      });
    });
    
    // Attach delete button handlers
    container.querySelectorAll('.delete-video-btn').forEach(button => {
      button.addEventListener('click', async (e) => {
        e.stopPropagation();
        const videoId = button.dataset.videoId;
        if (videoId) {
          await this.deleteVideo(videoId);
        }
      });
    });
  }

  async deleteVideo(videoId) {
    if (!confirm('Are you sure you want to delete this video from your library?')) {
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'delete-video',
        payload: { videoId }
      });

      if (response && response.success) {
        console.log('✅ Video deleted successfully');
        
        // Remove from local array
        this.videos = this.videos.filter(v => v.id !== videoId);
        
        // Re-render the library
        this.renderLibrary();
        this.updateLibraryStats();
      } else {
        console.error('Failed to delete video:', response?.error);
        alert('Failed to delete video. Please try again.');
      }
    } catch (error) {
      console.error('Error deleting video:', error);
      alert('Error deleting video: ' + error.message);
    }
  }

  createVideoCard(video, compact = false) {
    const thumbnail = video.thumbnailUrl || '📹';
    const thumbnailHtml = video.thumbnailUrl 
      ? `<img src="${video.thumbnailUrl}" alt="${video.title}" class="video-thumbnail">`
      : `<div class="video-thumbnail">${thumbnail}</div>`;

    const cardClass = compact ? 'video-card video-card-compact' : 'video-card';
    
    // Add watch status and collection badges
    const watchStatusClass = video.watchStatus ? `status-${video.watchStatus}` : '';
    const watchStatusBadge = video.watchStatus ? 
      `<span class="watch-status ${watchStatusClass}">${video.watchStatus}</span>` : '';
    
    const collectionBadge = video.collection ? 
      `<span class="video-collection">📁 ${this.escapeHtml(video.collection)}</span>` : '';

    return `
      <div class="${cardClass}" data-url="${video.canonicalUrl}" data-id="${video.id}">
        ${thumbnailHtml}
        <div class="video-info">
          <div class="video-title">${this.escapeHtml(video.title)}</div>
          <div class="video-meta">
            <div>${video.channelTitle || 'Unknown Channel'}</div>
            <div>${this.formatDate(video.savedAt)}</div>
            ${watchStatusBadge}
            ${collectionBadge}
          </div>
          <div class="video-actions">
            <button class="yt-shelf-btn yt-shelf-btn--ghost video-action-btn delete-video-btn" 
                    data-video-id="${video.id}">
              🗑️
            </button>
          </div>
        </div>
      </div>
    `;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
    return date.toLocaleDateString();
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
        kind: 'get-tier-status',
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
    if (tierData.ollamaAvailable !== undefined) {
      this.ollamaStatus.connected = !!tierData.ollamaAvailable;
    }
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
    const chatTabButton = this.elements.chatTab;

    if (this.currentTier >= 3) {
      if (chatTabButton) {
        chatTabButton.style.display = '';
      }
      this.elements.chatInput.disabled = false;
      this.elements.sendChatBtn.disabled = false;
      this.elements.chatStatus.className = 'yt-shelf-status yt-shelf-status--complete';
      this.elements.chatStatus.textContent = 'AI Chat Available';
    } else {
      if (chatTabButton) {
        chatTabButton.style.display = 'none';
      }
      this.elements.chatInput.disabled = true;
      this.elements.sendChatBtn.disabled = true;
      this.elements.chatStatus.className = 'yt-shelf-status yt-shelf-status--offline';
      this.elements.chatStatus.textContent = 
        `Chat requires Tier 3 (Current: Tier ${this.currentTier})`;
    }

    this.updateAIStatusBanner(null, { connected: this.ollamaStatus.connected });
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
      case 'library':
        this.loadLibraryData();
        break;
      case 'collections':
        this.loadCollections();
        break;
      case 'chat':
        this.initChatSession();
        break;
      case 'settings':
        this.loadSettings();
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
        kind: 'search-videos',
        payload: {
          query: query.trim(),
          searchType,
          filters: this.getActiveFilters(),
          pagination: { page: 1, limit: 20 }
        },
        source: 'sidepanel',
        tier: this.currentTier
      });

      if (response.success) {
        this.displaySearchResults(response.results);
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
    console.log('🔄 loadCollections() called');
    this.showProcessing('collectionsProcessing');

    try {
      console.log('📤 Sending get-collections message...');
      const response = await this.sendMessage({
        kind: 'get-collections',
        source: 'sidepanel'
      });

      console.log('📥 Received response:', response);

      if (response && response.success) {
        console.log(`✅ Got ${response.collections?.length || 0} collections`);
        this.collections = response.collections || [];
        this.displayCollections();
        this.updateCollectionFilter();
      } else {
        console.warn('⚠️ Response missing success or failed:', response);
        this.collections = [];
        this.displayCollections();
      }
    } catch (error) {
      console.error('❌ Error loading collections:', error);
      this.collections = [];
      this.displayCollections();
    } finally {
      console.log('🏁 loadCollections() complete, hiding spinner');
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
    // Update search tab filter
    const select = this.elements.collectionFilter;
    if (select) {
      select.innerHTML = '<option value="">All Collections</option>';
      
      this.collections.forEach(collection => {
        const option = document.createElement('option');
        option.value = collection.id || collection.collectionId;
        option.textContent = collection.name;
        select.appendChild(option);
      });
    }

    // Update library tab filter
    const librarySelect = this.elements.libraryCollectionFilter;
    if (librarySelect) {
      librarySelect.innerHTML = '<option value="">All Collections</option>';
      
      this.collections.forEach(collection => {
        const option = document.createElement('option');
        option.value = collection.id || collection.collectionId;
        option.textContent = collection.name;
        librarySelect.appendChild(option);
      });
    }
  }

  openSettings() {
    this.switchTab('settings');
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
        kind: 'chat-query',
        payload: {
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
      kind: 'open-video-details',
      payload: { videoId },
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
      kind: 'create-collection',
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
    if (!data) return;

    const summary = data.summary || {};
    const ollama = data.ollama || {};
    const record = data.record || this.pickActiveProcessing(data.processing);

    let tierChanged = false;
    if (typeof summary.tier === 'number' && summary.tier !== this.currentTier) {
      this.currentTier = summary.tier;
      tierChanged = true;
    }

    if (ollama.connected !== undefined) {
      if (this.ollamaStatus.connected !== !!ollama.connected) {
        this.ollamaStatus.connected = !!ollama.connected;
        tierChanged = true;
      }
      if (ollama.message) {
        this.ollamaStatus.message = ollama.message;
      }
    } else if (ollama.message) {
      this.ollamaStatus.message = ollama.message;
    }

    if (tierChanged) {
      this.updateTierDisplay({
        currentTier: this.currentTier,
        ollamaAvailable: this.ollamaStatus.connected
      });
    }

    this.updateAIStatusBanner(record, ollama);
  }

  updateAIStatusBanner(record, ollama = {}) {
    const banner = this.elements.aiStatusBanner;
    if (!banner) return;

    let state = null;
    let message = '';

    if (record && record.status) {
      state = record.status;
      message = this.formatStatusMessage(record);
    } else if (ollama.message) {
      state = ollama.connected ? 'idle' : (ollama.degraded ? 'degraded' : 'offline');
      message = ollama.message;
    } else if (this.ollamaStatus.connected === false) {
      state = 'offline';
      message = 'AI offline. Start Ollama to enable enhancements.';
    } else if (this.ollamaStatus.connected === true) {
      state = 'idle';
      message = this.ollamaStatus.message || 'AI connected and ready.';
    } else {
      banner.style.display = 'none';
      return;
    }

    const classSuffix = this.getStatusClassSuffix(state);
    banner.className = `yt-shelf-status ${classSuffix}`;
    banner.textContent = message;
    banner.style.display = 'block';
  }

  getStatusClassSuffix(state) {
    switch (state) {
      case 'complete':
        return 'yt-shelf-status--complete';
      case 'error':
        return 'yt-shelf-status--error';
      case 'offline':
      case 'degraded':
        return 'yt-shelf-status--offline';
      case 'queued':
      case 'pending':
      case 'processing':
        return 'yt-shelf-status--processing';
      default:
        return 'yt-shelf-status--processing';
    }
  }

  pickActiveProcessing(records = []) {
    if (!Array.isArray(records) || records.length === 0) return null;
    const active = records.find(item => item && ['processing', 'queued', 'pending'].includes(item.status));
    return active || records[records.length - 1] || null;
  }

  formatStatusMessage(record) {
    if (!record) return 'AI status update received.';
    if (record.message) return record.message;

    const label = this.formatTaskLabel(record.currentTask || record.stage || 'AI analysis');

    switch (record.status) {
      case 'queued':
        return `${label} queued.`;
      case 'pending':
        return `${label} pending.`;
      case 'processing': {
        const progress = typeof record.progress === 'number' ? `${record.progress}% complete.` : 'in progress.';
        return `${label} ${progress}`;
      }
      case 'complete':
        return 'AI analysis complete.';
      case 'error':
        return record.error?.message ? `AI analysis failed: ${record.error.message}` : 'AI analysis failed.';
      case 'offline':
        return 'AI offline. Start Ollama to resume analysis.';
      default:
        return 'AI status update received.';
    }
  }

  formatTaskLabel(value) {
    if (!value) return 'AI analysis';
    const label = String(value)
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  handleVideoCaptured(data) {
    // Handle video capture completion
    this.showSuccess('Video captured and processed!');
  }

  displayChatResponse(data) {
    // Handle incoming chat responses
    this.addChatMessage(data.answer, 'assistant');
  }

  // Settings Methods
  async loadSettings() {
    console.log('📋 Loading settings...');
    
    // Load settings from storage
    const settings = await chrome.storage.sync.get({
      defaultDirection: 'educational',
      insightDepth: 'standard',
      defaultCollection: '',
      connectionSensitivity: 'balanced'
    });

    // Populate settings fields
    if (document.getElementById('defaultDirection')) {
      document.getElementById('defaultDirection').value = settings.defaultDirection;
    }
    if (document.getElementById('insightDepth')) {
      document.getElementById('insightDepth').value = settings.insightDepth;
    }
    if (document.getElementById('defaultCollection')) {
      document.getElementById('defaultCollection').value = settings.defaultCollection;
    }
    if (document.getElementById('connectionSensitivity')) {
      document.getElementById('connectionSensitivity').value = settings.connectionSensitivity;
    }

    // Load and display statistics
    await this.loadSettingsStats();

    // Add event listeners for settings changes
    this.initSettingsListeners();
  }

  async loadSettingsStats() {
    // Get stats from background
    const response = await chrome.runtime.sendMessage({
      kind: 'get-stats'
    });

    if (response && response.success) {
      const stats = response.data;
      
      if (document.getElementById('settingsTotalVideos')) {
        document.getElementById('settingsTotalVideos').textContent = stats.totalVideos || 0;
      }
      if (document.getElementById('settingsTotalCollections')) {
        document.getElementById('settingsTotalCollections').textContent = stats.totalCollections || 0;
      }
      if (document.getElementById('settingsAiInsights')) {
        document.getElementById('settingsAiInsights').textContent = stats.aiInsights || 0;
      }
      if (document.getElementById('settingsConnections')) {
        document.getElementById('settingsConnections').textContent = stats.connections || 0;
      }
    }
  }

  initSettingsListeners() {
    // AI Settings
    const defaultDirection = document.getElementById('defaultDirection');
    const insightDepth = document.getElementById('insightDepth');
    const defaultCollection = document.getElementById('defaultCollection');
    const connectionSensitivity = document.getElementById('connectionSensitivity');

    if (defaultDirection) {
      defaultDirection.addEventListener('change', async (e) => {
        await chrome.storage.sync.set({ defaultDirection: e.target.value });
        this.showSuccess('Settings saved');
      });
    }

    if (insightDepth) {
      insightDepth.addEventListener('change', async (e) => {
        await chrome.storage.sync.set({ insightDepth: e.target.value });
        this.showSuccess('Settings saved');
      });
    }

    if (defaultCollection) {
      defaultCollection.addEventListener('change', async (e) => {
        await chrome.storage.sync.set({ defaultCollection: e.target.value });
        this.showSuccess('Settings saved');
      });
    }

    if (connectionSensitivity) {
      connectionSensitivity.addEventListener('change', async (e) => {
        await chrome.storage.sync.set({ connectionSensitivity: e.target.value });
        this.showSuccess('Settings saved');
      });
    }

    // Data Management
    const exportBtn = document.getElementById('exportDataBtn');
    const importBtn = document.getElementById('importDataBtn');
    const clearCacheBtn = document.getElementById('clearCacheBtn');

    if (exportBtn) {
      exportBtn.addEventListener('click', () => this.exportData());
    }

    if (importBtn) {
      importBtn.addEventListener('click', () => this.importData());
    }

    if (clearCacheBtn) {
      clearCacheBtn.addEventListener('click', () => this.clearCache());
    }
  }

  async exportData() {
    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'export-data'
      });

      if (response && response.success) {
        const dataStr = JSON.stringify(response.data, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = `youtube-shelf-export-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        
        URL.revokeObjectURL(url);
        this.showSuccess('Data exported successfully');
      } else {
        this.showError('Failed to export data');
      }
    } catch (error) {
      console.error('Export error:', error);
      this.showError('Export failed: ' + error.message);
    }
  }

  importData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const text = await file.text();
        const data = JSON.parse(text);

        const response = await chrome.runtime.sendMessage({
          kind: 'import-data',
          payload: data
        });

        if (response && response.success) {
          this.showSuccess('Data imported successfully');
          this.loadSettings(); // Reload to show updated stats
        } else {
          this.showError('Failed to import data');
        }
      } catch (error) {
        console.error('Import error:', error);
        this.showError('Import failed: ' + error.message);
      }
    };

    input.click();
  }

  async clearCache() {
    if (!confirm('Are you sure you want to clear the cache? This will not delete your videos.')) {
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'clear-cache'
      });

      if (response && response.success) {
        this.showSuccess('Cache cleared successfully');
      } else {
        this.showError('Failed to clear cache');
      }
    } catch (error) {
      console.error('Clear cache error:', error);
      this.showError('Clear cache failed: ' + error.message);
    }
  }

  showSuccess(message) {
    // Simple success notification
    console.log('✅', message);
    // TODO: Add visual notification
  }

  showError(message) {
    // Simple error notification
    console.error('❌', message);
    // TODO: Add visual notification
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