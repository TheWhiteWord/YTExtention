// popup.js - Vanilla JavaScript for Chrome Extension Popup
// No frameworks, no build tools, just pure JavaScript!

class YouTubeKnowledgeShelfPopup {
  constructor() {
    this.videoData = null;
    this.collections = [];
    this.currentTier = 1;
    this.ollamaAvailable = false;
    this.aiProcessing = false;
    this.init();
  }

  async init() {
    // Load collections and check if we're on YouTube
    await this.detectTierStatus();
    await this.loadCollections();
    await this.checkCurrentTab();
    this.createNavigationHeader();
    this.setupEventListeners();
    this.updateTierIndicators();
  }

  async detectTierStatus() {
    try {
      // Check Ollama availability for Tier 2/3 functionality
      const response = await chrome.runtime.sendMessage({
        kind: 'get-tier-status'
      });
      
      if (response && response.success) {
        this.currentTier = response.data.currentTier || 1;
        this.ollamaAvailable = response.data.ollamaAvailable || false;
        
        // Update UI tier class
        document.body.className = 
          document.body.className.replace(/yt-shelf-tier\d/, '') + 
          ` yt-shelf-tier${this.currentTier}`;
      }
    } catch (error) {
      console.log('Tier detection not available, defaulting to Tier 1');
      this.currentTier = 1;
      this.ollamaAvailable = false;
    }
  }

  updateTierIndicators() {
    // Update tier badge in header
    const tierIndicator = document.getElementById('tier-indicator');
    if (tierIndicator) {
      tierIndicator.textContent = `Tier ${this.currentTier}`;
      tierIndicator.className = `yt-shelf-badge yt-shelf-badge--${this.currentTier === 1 ? 'gray' : (this.currentTier === 2 ? 'info' : 'success')}`;
    }
    
    // Update library view tier status
    const libraryTierStatus = document.getElementById('library-tier-status');
    if (libraryTierStatus) {
      const tierNames = {
        1: '1 - Basic Capture',
        2: '2 - AI Enhanced',
        3: '3 - Conversational AI'
      };
      libraryTierStatus.textContent = tierNames[this.currentTier] || '1 - Basic Capture';
    }
    
    // Update Ollama status
    const ollamaStatus = document.getElementById('ollama-status');
    if (ollamaStatus) {
      const statusBadge = this.ollamaAvailable ? 
        '<span class="yt-shelf-badge yt-shelf-badge--success">Connected</span>' :
        '<span class="yt-shelf-badge yt-shelf-badge--gray">Offline</span>';
      ollamaStatus.innerHTML = `AI Status: ${statusBadge}`;
    }
    
    // Show/hide AI features based on tier
    const aiFeatures = document.querySelectorAll('.yt-shelf-ai-features');
    aiFeatures.forEach(feature => {
      if (this.currentTier >= 2) {
        feature.classList.remove('yt-shelf-hidden');
      } else {
        feature.classList.add('yt-shelf-hidden');
      }
    });
  }

  // Navigation Header Component - Enhanced with menu system
  createNavigationHeader() {
    const headerActions = document.querySelector('.yt-shelf-header__actions');
    if (!headerActions) return;

    // Clear existing actions except tier indicator
    const tierIndicator = document.getElementById('tier-indicator');
    headerActions.innerHTML = '';
    
    // Add navigation menu
    const navMenu = document.createElement('div');
    navMenu.className = 'yt-shelf-navigation-menu';
    navMenu.innerHTML = `
      <button id="nav-menu-btn" class="yt-shelf-btn yt-shelf-btn--ghost yt-shelf-btn--sm" title="Navigation Menu">
        ☰
      </button>
      <div id="nav-dropdown" class="yt-shelf-navigation-dropdown yt-shelf-hidden">
        <a href="#" id="nav-library" class="yt-shelf-nav-item">
          📚 Library
        </a>
        <a href="#" id="nav-dashboard" class="yt-shelf-nav-item">
          🎛️ Dashboard
        </a>
        <a href="#" id="nav-settings" class="yt-shelf-nav-item">
          ⚙️ Settings
        </a>
        <div class="yt-shelf-nav-divider"></div>
        <a href="#" id="nav-help" class="yt-shelf-nav-item">
          ❓ Help
        </a>
      </div>
    `;
    
    headerActions.appendChild(navMenu);
    
    // Re-add tier indicator
    if (tierIndicator) {
      headerActions.appendChild(tierIndicator);
    }
    
    this.setupNavigationEvents();
  }

  setupNavigationEvents() {
    // Menu toggle
    const menuBtn = document.getElementById('nav-menu-btn');
    const dropdown = document.getElementById('nav-dropdown');
    
    if (menuBtn && dropdown) {
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('yt-shelf-hidden');
      });
      
      // Close dropdown when clicking outside
      document.addEventListener('click', () => {
        dropdown.classList.add('yt-shelf-hidden');
      });
      
      dropdown.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    }
    
    // Navigation items
    const navItems = {
      'nav-library': async () => {
        try {
          const [currentTab] = await chrome.tabs.query({active: true, currentWindow: true});
          await chrome.sidePanel.open({windowId: currentTab.windowId});
          window.close();
        } catch (error) {
          chrome.tabs.create({url: 'options.html'});
          window.close();
        }
      },
      'nav-dashboard': () => chrome.tabs.create({url: 'dashboard.html'}),
      'nav-settings': () => chrome.tabs.create({url: 'options.html#settings'}),
      'nav-help': () => chrome.tabs.create({url: 'https://github.com/TheWhiteWord/YTExtention/wiki'})
    };
    
    Object.entries(navItems).forEach(([id, handler]) => {
      const element = document.getElementById(id);
      if (element) {
        element.addEventListener('click', (e) => {
          e.preventDefault();
          dropdown.classList.add('yt-shelf-hidden');
          handler();
        });
      }
    });
  }

  async loadCollections() {
    try {
      // Get collections from storage (mock for now)
      this.collections = [
        { id: 'watch-later', name: '📺 Watch Later' },
        { id: 'tutorials', name: '🎓 Tutorials' },
        { id: 'entertainment', name: '🎬 Entertainment' }
      ];
      
      this.populateCollectionSelect();
    } catch (error) {
      this.showStatus('Error loading collections', 'error');
    }
  }

  async checkCurrentTab() {
    try {
      // Get current active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (tab.url && tab.url.includes('youtube.com/watch')) {
        await this.extractVideoData(tab);
        this.showVideoForm();
      } else {
        this.showLibraryView();
      }
    } catch (error) {
      this.showStatus('Error checking current tab', 'error');
      this.showLibraryView();
    }
  }

  async extractVideoData(tab) {
    try {
      // Extract video ID from URL
      const url = new URL(tab.url);
      const videoId = url.searchParams.get('v');
      
      if (!videoId) {
        throw new Error('No video ID found');
      }

      // Get video data from tab (injected content script would provide this)
      const videoData = await this.getVideoDataFromTab(tab.id);
      
      this.videoData = {
        id: videoId,
        url: tab.url,
        title: videoData?.title || tab.title,
        channel: videoData?.channel || 'Unknown Channel',
        description: videoData?.description || '',
        thumbnail: videoData?.thumbnail || ''
      };

      this.displayVideoInfo();
    } catch (error) {
      console.error('Error extracting video data:', error);
      this.videoData = {
        id: 'unknown',
        url: tab.url,
        title: tab.title,
        channel: 'YouTube',
        description: '',
        thumbnail: ''
      };
      this.displayVideoInfo();
    }
  }

  async getVideoDataFromTab(tabId) {
    try {
      // Inject content script to extract video data
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        function: () => {
          // This runs in the YouTube page context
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

  populateCollectionSelect() {
    const select = document.getElementById('collection');
    select.innerHTML = '';
    
    this.collections.forEach(collection => {
      const option = document.createElement('option');
      option.value = collection.id;
      option.textContent = collection.name;
      select.appendChild(option);
    });

    // Add "Create New" option
    const newOption = document.createElement('option');
    newOption.value = 'new';
    newOption.textContent = '➕ Create New Collection...';
    select.appendChild(newOption);
  }

  displayVideoInfo() {
    if (!this.videoData) return;

    document.getElementById('video-title').textContent = this.videoData.title;
    document.getElementById('video-channel').textContent = this.videoData.channel;
    
    // Show AI processing indicator for Tier 2+
    if (this.currentTier >= 2 && this.ollamaAvailable) {
      const aiStatus = document.getElementById('ai-processing-status');
      if (aiStatus) {
        aiStatus.classList.remove('yt-shelf-hidden');
        aiStatus.innerHTML = `
          <div class="yt-shelf-status yt-shelf-status--processing">
            <span class="yt-shelf-processing-pulse">●</span>
            Ready for AI analysis - Tier ${this.currentTier}
          </div>
        `;
      }
    }
  }

  showVideoForm() {
    document.getElementById('video-form').classList.remove('yt-shelf-hidden');
    document.getElementById('library-view').classList.add('yt-shelf-hidden');
  }

  showLibraryView() {
    document.getElementById('video-form').classList.add('yt-shelf-hidden');
    document.getElementById('library-view').classList.remove('yt-shelf-hidden');
    this.updateTierIndicators(); // Update tier info in library view
  }

  showStatus(message, type = 'complete') {
    const statusEl = document.getElementById('status');
    statusEl.textContent = message;
    statusEl.className = `yt-shelf-status yt-shelf-status--${type}`;
    statusEl.classList.remove('yt-shelf-hidden');

    // Auto-hide after 3 seconds
    setTimeout(() => {
      statusEl.classList.add('yt-shelf-hidden');
    }, 3000);
  }

  setupEventListeners() {
    // Save button
    document.getElementById('save-btn').addEventListener('click', () => {
      this.saveVideo();
    });

    // Cancel button
    document.getElementById('cancel-btn').addEventListener('click', () => {
      window.close();
    });

    // Collection select change
    document.getElementById('collection').addEventListener('change', (e) => {
      if (e.target.value === 'new') {
        this.createNewCollection();
      }
    });

    // View Library button (replaces inline onclick)
    const viewLibraryBtn = document.getElementById('view-library-btn');
    if (viewLibraryBtn) {
      viewLibraryBtn.addEventListener('click', async () => {
        try {
          const [currentTab] = await chrome.tabs.query({active: true, currentWindow: true});
          await chrome.sidePanel.open({windowId: currentTab.windowId});
          window.close();
        } catch (error) {
          chrome.tabs.create({url: 'options.html'});
          window.close();
        }
      });
    }
    
    // Dashboard button
    const dashboardBtn = document.getElementById('open-dashboard-btn');
    if (dashboardBtn) {
      dashboardBtn.addEventListener('click', () => {
        chrome.tabs.create({url: 'dashboard.html'});
      });
    }
    
    // Enhanced Search Interface Event Listeners
    this.setupSearchInterface();
  }

  async saveVideo() {
    if (!this.videoData) return;

    const saveBtn = document.getElementById('save-btn');
    const saveText = document.getElementById('save-text');
    const saveLoading = document.getElementById('save-loading');

    // Show loading state
    saveBtn.disabled = true;
    saveText.classList.add('yt-shelf-hidden');
    saveLoading.classList.remove('yt-shelf-hidden');

    console.log('🚀 Starting YouTube Knowledge Shelf video save...');

    try {
      const formData = {
        video: this.videoData,
        collection: document.getElementById('collection').value,
        tags: document.getElementById('tags').value.split(',').map(t => t.trim()).filter(t => t),
        notes: document.getElementById('notes').value,
        savedAt: new Date().toISOString(),
        tier: this.currentTier,
        requestAI: this.currentTier >= 2 && this.ollamaAvailable
      };
      
      // Add AI analysis preferences for Tier 2+
      if (this.currentTier >= 2) {
        formData.aiPreferences = {
          generateSummary: document.getElementById('ai-summary')?.checked || true,
          generateTags: document.getElementById('ai-tags')?.checked || false,
          findConnections: document.getElementById('ai-connections')?.checked || false
        };
      }

      console.log(`🚀 Saving video using Tier ${this.currentTier} functionality...`);

      // Send to background script using correct message format
      const response = await chrome.runtime.sendMessage({
        kind: 'save-video',
        payload: formData,
        requestId: `popup-${Date.now()}`,
        source: 'popup',
        tier: this.currentTier
      });

      if (!response.success) {
        throw new Error(response.error?.message || 'Unknown error');
      }

      // Show tier-appropriate success message
      const tierMessages = {
        1: '✅ Video saved to Knowledge Shelf!',
        2: '✅ Video saved with AI insights!',
        3: '✅ Video saved with advanced AI analysis!'
      };
      
      this.showStatus(tierMessages[this.currentTier] || tierMessages[1], 'complete');
      
      // Show additional processing info for AI tiers
      if (this.currentTier >= 2 && formData.requestAI) {
        setTimeout(() => {
          this.showStatus('🤖 AI analysis running in background...', 'processing');
        }, 1000);
      }
      
      // Open sidepanel to show saved video, then close popup
      setTimeout(async () => {
        try {
          const [currentTab] = await chrome.tabs.query({active: true, currentWindow: true});
          await chrome.sidePanel.open({windowId: currentTab.windowId});
        } catch (error) {
          console.log('Could not open sidepanel:', error);
        }
        window.close();
      }, 1500);

    } catch (error) {
      console.error('❌ Error saving video:', error);
      this.showStatus('Error saving video. Please try again.', 'error');
    } finally {
      // Reset button state
      saveBtn.disabled = false;
      saveText.classList.remove('yt-shelf-hidden');
      saveLoading.classList.add('yt-shelf-hidden');
    }
  }

  async createNewCollection() {
    const name = prompt('Enter collection name:');
    if (!name) {
      // Reset select to previous value
      document.getElementById('collection').value = this.collections[0]?.id || 'watch-later';
      return;
    }

      // Standardize: id is always a slug, name is user-facing
      const id = name.trim().toLowerCase().replace(/\s+/g, '-');
      const newCollection = {
        id,
        name: name.trim()
      };

    this.collections.push(newCollection);
    this.populateCollectionSelect();
    document.getElementById('collection').value = newCollection.id;

    // Save to storage
    try {
      await chrome.runtime.sendMessage({
        kind: 'create-collection',
        payload: newCollection
      });
    } catch (error) {
      console.error('Error creating collection:', error);
    }
  }

  // Enhanced Search Interface Implementation
  setupSearchInterface() {
    const searchInput = document.getElementById('quick-search-input');
    const searchCollection = document.getElementById('search-collection');
    const searchStatus = document.getElementById('search-status');
    const searchSort = document.getElementById('search-sort');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const exportSearchBtn = document.getElementById('export-search-btn');
    
    // Search input with debounce
    let searchTimeout;
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
          this.performSearch();
        }, 300);
      });
    }
    
    // Filter change events
    [searchCollection, searchStatus, searchSort].forEach(element => {
      if (element) {
        element.addEventListener('change', () => {
          this.performSearch();
        });
      }
    });
    
    // Clear search
    if (clearSearchBtn) {
      clearSearchBtn.addEventListener('click', () => {
        this.clearSearch();
      });
    }
    
    // Export search results
    if (exportSearchBtn) {
      exportSearchBtn.addEventListener('click', () => {
        this.exportSearchResults();
      });
    }
  }

  async performSearch() {
    const searchQuery = document.getElementById('quick-search-input')?.value?.trim() || '';
    
    // Only search if there's a query or active filters
    if (!searchQuery && !this.hasActiveFilters()) {
      this.clearSearchResults();
      return;
    }
    
    const collection = document.getElementById('search-collection')?.value || '';
    const status = document.getElementById('search-status')?.value || '';
    const sortBy = document.getElementById('search-sort')?.value || 'recent';
    
    // Show loading state
    this.showSearchLoading();
    
    try {
      // Build search parameters
      const searchParams = {
        query: searchQuery,
        searchType: this.currentTier >= 2 ? 'ai-enhanced' : 'basic',
        filters: {
          collection: collection,
          watchStatus: status
        },
        sort: sortBy,
        pagination: {
          page: 1,
          limit: 10
        }
      };
      
      // Send search request to background script
      const response = await chrome.runtime.sendMessage({
        kind: 'search-videos',
        payload: searchParams,
        requestId: `search-${Date.now()}`,
        source: 'popup',
        tier: this.currentTier
      });
      
      if (response && response.success) {
        this.displaySearchResults(response.data);
      } else {
        console.error('Search failed:', response?.error);
        // Fallback to mock search for development
        this.performMockSearch(searchQuery);
      }
    } catch (error) {
      console.error('Search error:', error);
      // Fallback to local mock search for development
      this.performMockSearch(searchQuery);
    }
  }

  hasActiveFilters() {
    const collection = document.getElementById('search-collection')?.value || '';
    const status = document.getElementById('search-status')?.value || '';
    return collection || status;
  }

  performMockSearch(query) {
    // Mock search results for development/testing
    const mockResults = [
      {
        videoEntryId: 'mock-1',
        title: 'JavaScript Tutorial for Beginners',
        channel: 'Code Academy',
        url: 'https://youtube.com/watch?v=mock1',
        thumbnail: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNDUiIHZpZXdCb3g9IjAgMCA2MCA0NSIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjYwIiBoZWlnaHQ9IjQ1IiBmaWxsPSIjRjNGNEY2Ii8+Cjx0ZXh0IHg9IjMwIiB5PSIyMiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iIGZvbnQtZmFtaWx5PSJzeXN0ZW0tdWkiIGZvbnQtc2l6ZT0iMTAiIGZpbGw9IiM2Mzc2NjAiPkpTPC90ZXh0Pgo8L3N2Zz4=',
        customTags: ['javascript', 'tutorial', 'beginner'],
        notes: 'Great introduction to JS fundamentals',
        watchStatus: 'watched',
        createdAt: new Date('2023-12-01').toISOString()
      },
      {
        videoEntryId: 'mock-2',
        title: 'Advanced React Hooks',
        channel: 'React Masters',
        url: 'https://youtube.com/watch?v=mock2',
        thumbnail: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNDUiIHZpZXdCb3g9IjAgMCA2MCA0NSIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjYwIiBoZWlnaHQ9IjQ1IiBmaWxsPSIjRTlGQUZGIi8+Cjx0ZXh0IHg9IjMwIiB5PSIyMiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iIGZvbnQtZmFtaWx5PSJzeXN0ZW0tdWkiIGZvbnQtc2l6ZT0iMTAiIGZpbGw9IiMzQjgyRjYiPlJlYWN0PC90ZXh0Pgo8L3N2Zz4=',
        customTags: ['react', 'hooks', 'advanced'],
        notes: 'Covers useCallback, useMemo, and custom hooks',
        watchStatus: 'in-progress',
        createdAt: new Date('2023-12-05').toISOString()
      }
    ];
    
    // Filter mock results based on query and filters
    let filteredResults = mockResults;
    
    if (query) {
      filteredResults = filteredResults.filter(result => 
        result.title.toLowerCase().includes(query.toLowerCase()) ||
        result.channel.toLowerCase().includes(query.toLowerCase()) ||
        result.customTags.some(tag => tag.toLowerCase().includes(query.toLowerCase()))
      );
    }
    
    const status = document.getElementById('search-status')?.value;
    if (status) {
      filteredResults = filteredResults.filter(result => result.watchStatus === status);
    }
    
    this.displaySearchResults({
      results: filteredResults,
      totalCount: filteredResults.length,
      searchStrategy: 'mock',
      processingTime: 50
    });
  }

  displaySearchResults(data) {
    const resultsContainer = document.getElementById('search-results');
    const resultsList = document.getElementById('search-results-list');
    const resultsCount = document.getElementById('search-results-count');
    const noResults = document.getElementById('no-search-results');
    
    if (!resultsContainer || !resultsList || !resultsCount) return;
    
    // Update results count
    resultsCount.textContent = `Found ${data.totalCount} video${data.totalCount !== 1 ? 's' : ''}`;
    
    // Clear previous results
    resultsList.innerHTML = '';
    
    if (data.results && data.results.length > 0) {
      // Show results
      resultsContainer.classList.remove('yt-shelf-hidden');
      noResults.classList.add('yt-shelf-hidden');
      
      data.results.forEach(video => {
        const resultItem = this.createSearchResultItem(video);
        resultsList.appendChild(resultItem);
      });
    } else {
      // Show no results
      resultsContainer.classList.add('yt-shelf-hidden');
      noResults.classList.remove('yt-shelf-hidden');
    }
  }

  createSearchResultItem(video) {
    const item = document.createElement('div');
    item.className = 'yt-shelf-search-result-item';
    item.dataset.videoId = video.videoEntryId;
    
    const statusEmoji = {
      'unwatched': '⚪',
      'in-progress': '🔵', 
      'watched': '✅'
    };
    
    item.innerHTML = `
      <img class="yt-shelf-search-result-thumbnail" 
           src="${video.thumbnail}" 
           alt="${video.title}"
           onerror="this.src='data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNDUiIHZpZXdCb3g9IjAgMCA2MCA0NSIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjYwIiBoZWlnaHQ9IjQ1IiBmaWxsPSIjRjNGNEY2Ii8+Cjx0ZXh0IHg9IjMwIiB5PSIyMiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iIGZvbnQtZmFtaWx5PSJzeXN0ZW0tdWkiIGZvbnQtc2l6ZT0iOCIgZmlsbD0iIzYzNzY2MCI+VmlkZW88L3RleHQ+Cjwvc3ZnPg=='">
      <div class="yt-shelf-search-result-content">
        <div class="yt-shelf-search-result-title">${video.title}</div>
        <div class="yt-shelf-search-result-meta">
          <span>${statusEmoji[video.watchStatus] || '⚪'} ${video.channel}</span>
          <span>•</span>
          <span>${new Date(video.createdAt).toLocaleDateString()}</span>
        </div>
        ${video.customTags && video.customTags.length > 0 ? `
          <div class="yt-shelf-search-result-tags">
            ${video.customTags.map(tag => `<span class="yt-shelf-search-tag">${tag}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
    
    // Add click handler to open video
    item.addEventListener('click', () => {
      if (video.url) {
        chrome.tabs.create({url: video.url});
      }
    });
    
    return item;
  }

  showSearchLoading() {
    const resultsList = document.getElementById('search-results-list');
    if (resultsList) {
      resultsList.innerHTML = '<div class="yt-shelf-text-center yt-shelf-p-4 yt-shelf-text-gray-500">🔍 Searching...</div>';
    }
    
    const resultsContainer = document.getElementById('search-results');
    if (resultsContainer) {
      resultsContainer.classList.remove('yt-shelf-hidden');
    }
  }

  clearSearchResults() {
    const resultsContainer = document.getElementById('search-results');
    const noResults = document.getElementById('no-search-results');
    
    if (resultsContainer) resultsContainer.classList.add('yt-shelf-hidden');
    if (noResults) noResults.classList.add('yt-shelf-hidden');
  }

  clearSearch() {
    // Clear all search inputs
    const searchInput = document.getElementById('quick-search-input');
    const searchCollection = document.getElementById('search-collection');
    const searchStatus = document.getElementById('search-status');
    const searchSort = document.getElementById('search-sort');
    
    if (searchInput) searchInput.value = '';
    if (searchCollection) searchCollection.value = '';
    if (searchStatus) searchStatus.value = '';
    if (searchSort) searchSort.value = 'recent';
    
    // Hide results
    this.clearSearchResults();
  }

  async exportSearchResults() {
    const resultsList = document.getElementById('search-results-list');
    if (!resultsList || resultsList.children.length === 0) {
      this.showStatus('No search results to export', 'error');
      return;
    }
    
    try {
      // Collect current search results
      const results = Array.from(resultsList.children).map(item => {
        const titleEl = item.querySelector('.yt-shelf-search-result-title');
        const metaEl = item.querySelector('.yt-shelf-search-result-meta');
        const tagEls = item.querySelectorAll('.yt-shelf-search-tag');
        
        return {
          title: titleEl ? titleEl.textContent : '',
          meta: metaEl ? metaEl.textContent : '',
          tags: Array.from(tagEls).map(tag => tag.textContent)
        };
      });
      
      // Create export data
      const exportData = {
        exportDate: new Date().toISOString(),
        searchQuery: document.getElementById('quick-search-input')?.value || '',
        totalResults: results.length,
        results: results
      };
      
      // Create and download file
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      // Use Chrome downloads API
      try {
        await chrome.downloads.download({
          url: url,
          filename: `yt-shelf-search-${new Date().toISOString().split('T')[0]}.json`,
          saveAs: true
        });
        this.showStatus('Search results exported successfully', 'complete');
      } catch (downloadError) {
        // Fallback: create download link
        const a = document.createElement('a');
        a.href = url;
        a.download = `yt-shelf-search-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        this.showStatus('Search results exported', 'complete');
      }
      
      // Clean up
      URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error('Export failed:', error);
      this.showStatus('Export failed. Please try again.', 'error');
    }
  }
}

// Initialize YouTube Knowledge Shelf popup when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new YouTubeKnowledgeShelfPopup();
});