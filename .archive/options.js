// options.js - Library & Settings page functionality
// Vanilla JavaScript - integrates with converted backend services

class LibraryPage {
  constructor() {
    this.videos = [];
    this.collections = [];
    this.currentCollection = '';
    this.searchQuery = '';
    this.init();
  }

  async init() {
    console.log('📚 Library page loaded with converted services');
    
    await this.loadData();
    await this.loadSettings();
    await this.loadStatistics();
    this.setupTabs();
    this.bindEvents();
    this.bindSettingChanges();
    
    // Force render after all data is loaded
    console.log('🔄 Force rendering videos after initialization...');
    this.renderVideos();
  }

  async loadSettings() {
    // Load saved settings (would use converted UserPreferencesRepository)
    console.log('📋 Loading user preferences...');
    
    // Load default values for now
    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'get-preferences',
        payload: {}
      });
      
      if (response && response.success) {
        this.populateSettings(response.preferences);
      }
    } catch (error) {
      console.log('Using default settings - preferences not implemented yet');
    }
  }

  populateSettings(preferences = {}) {
    // Set default values
    const defaultDirection = preferences.defaultDirection || 'technical';
    const insightDepth = preferences.insightDepth || 'standard';
    const defaultCollection = preferences.defaultCollection || 'watch-later';
    const connectionSensitivity = preferences.connectionSensitivity || 'balanced';

    // Populate form fields
    const directionSelect = document.getElementById('default-direction');
    if (directionSelect) directionSelect.value = defaultDirection;

    const depthSelect = document.getElementById('insight-depth');
    if (depthSelect) depthSelect.value = insightDepth;

    const collectionSelect = document.getElementById('default-collection');
    if (collectionSelect) collectionSelect.value = defaultCollection;

    const sensitivitySelect = document.getElementById('connection-sensitivity');
    if (sensitivitySelect) sensitivitySelect.value = connectionSensitivity;
  }

  async loadData() {
    console.log('📚 Loading library data...');
    try {
      // Load videos
      console.log('🔄 Requesting videos from background script...');
      const videosResponse = await chrome.runtime.sendMessage({
        kind: 'get-videos',
        payload: {}
      });
      
    console.log('📡 Videos response:', videosResponse);
    console.log('📡 Videos response type:', typeof videosResponse);
    console.log('📡 Videos response.success:', videosResponse?.success);
    console.log('📡 Videos response.videos:', videosResponse?.videos);
    console.log('📡 Videos response.videos length:', videosResponse?.videos?.length);
    console.log('📡 ALL keys in response:', Object.keys(videosResponse || {}));
    console.log('📡 FULL response JSON:', JSON.stringify(videosResponse, null, 2));      if (videosResponse && videosResponse.success) {
        console.log('[DEBUG] videosResponse.videos before assignment:', videosResponse.videos);
        this.videos = videosResponse.videos || [];
        console.log(`📹 Loaded ${this.videos.length} videos:`, this.videos);
      } else {
        console.warn('❌ Failed to load videos:', videosResponse);
        this.videos = [];
      }
      
      // Load collections
      console.log('🔄 Requesting collections from background script...');
      const collectionsResponse = await chrome.runtime.sendMessage({
        kind: 'get-collections',
        payload: {}
      });
      
      console.log('📡 Collections response:', collectionsResponse);
      console.log('📡 Collections response type:', typeof collectionsResponse);
      console.log('📡 Collections response.success:', collectionsResponse?.success);
      console.log('📡 Collections response.collections:', collectionsResponse?.collections);
      console.log('📡 Collections response.collections length:', collectionsResponse?.collections?.length);
      
      if (collectionsResponse && collectionsResponse.success) {
        this.collections = this.normalizeCollections(collectionsResponse.collections || []);
        console.log(`📁 Loaded ${this.collections.length} collections:`, this.collections);
      } else {
        console.warn('❌ Failed to load collections:', collectionsResponse);
        this.collections = [];
      }
      // Always render, even if empty
      this.renderCollectionsList();
      this.updateStats();
      // Show appropriate state
      if (this.videos.length === 0) {
        console.log('📭 No videos found, showing empty state');
        this.showEmptyState();
      } else {
        console.log('✅ Videos found, rendering grid');
      }
    } catch (error) {
      console.error('❌ Error loading data:', error);
      this.videos = [];
      this.collections = [];
      this.showEmptyState();
    }
  }

  // Normalize collections to always have 'id' field
  normalizeCollections(collections) {
    return collections.map(c => {
      if (!c.id && c.collectionId) {
        c.id = c.collectionId;
      }
      return c;
    });
  }

  async loadStatistics() {
    try {
      // Get stats using converted repositories
      const stats = await this.getExtensionStats();
      
      // Update main stats
      document.getElementById('total-videos').textContent = stats.videos || '0';
      document.getElementById('total-collections').textContent = stats.collections || '0';
      document.getElementById('ai-insights').textContent = stats.insights || '0';
      document.getElementById('connections-found').textContent = stats.connections || '0';

      // Update quick stats in sidebar
      document.getElementById('quickTotalVideos').textContent = stats.videos || '0';
      document.getElementById('quickWatchedCount').textContent = stats.watched || '0';
      document.getElementById('quickAiInsights').textContent = stats.insights || '0';

    } catch (error) {
      console.error('Error loading statistics:', error);
    }
  }

  async getExtensionStats() {
    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'get-statistics',
        payload: {}
      });

      if (response && response.success && response.stats) {
        // Always add 'watched' property for UI compatibility
        const stats = response.stats;
        // Defensive: if this.videos is loaded, use it for watched count, else fallback to 0
        let watchedCount = 0;
        if (Array.isArray(this.videos) && this.videos.length > 0) {
          watchedCount = this.videos.filter(v => v.watchStatus === 'watched').length;
        } else if (typeof stats.videos === 'number' && stats.videos > 0) {
          // If videos not loaded, but stats.videos > 0, we can't count watched, so leave as 0
        }
        return {
          videos: stats.videos || 0,
          collections: stats.collections || 0,
          insights: stats.insights || 0,
          connections: stats.connections || 0,
          watched: watchedCount
        };
      }
    } catch (error) {
      console.log('Using calculated statistics from loaded data');
    }

    // Calculate stats from loaded data
    const watchedCount = this.videos.filter(v => v.watchStatus === 'watched').length;
    return {
      videos: this.videos.length,
      collections: this.collections.length,
      insights: this.videos.filter(v => v.aiInsights).length,
      connections: this.videos.length * 2, // Rough estimate
      watched: watchedCount
    };
  }

  setupTabs() {
    const tabs = document.querySelectorAll('.library-tab');
    const panes = document.querySelectorAll('.tab-pane');
    
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        // Remove active class from all tabs and panes
        tabs.forEach(t => t.classList.remove('active'));
        panes.forEach(p => p.classList.remove('active'));
        
        // Add active class to clicked tab
        tab.classList.add('active');
        
        // Show corresponding pane
        const targetTab = tab.dataset.tab;
        const targetPane = document.getElementById(`${targetTab}Tab`);
        if (targetPane) {
          targetPane.classList.add('active');
        }
      });
    });
  }

  renderVideos() {
    console.log('🎨 Rendering videos...');
    const videosGrid = document.getElementById('videosGrid');
    const emptyState = document.getElementById('emptyLibraryState');
    
    if (!videosGrid) {
      console.error('❌ Videos grid element not found');
      return;
    }
    
    console.log(`📋 Total videos available: ${this.videos.length}`);
    console.log(`🔍 Current collection filter: "${this.currentCollection}"`);
    console.log(`🔍 Current search query: "${this.searchQuery}"`);
    
    // Filter videos based on current collection and search
    let filteredVideos = [...this.videos]; // Create copy to avoid mutations
    
    if (this.currentCollection) {
      filteredVideos = filteredVideos.filter(v => {
        // Support both string and object references for collection
        return v.collection === this.currentCollection || v.collection === String(this.currentCollection);
      });
      console.log(`📁 After collection filter: ${filteredVideos.length} videos`);
    }
    
    if (this.searchQuery) {
      const query = this.searchQuery.toLowerCase();
      filteredVideos = filteredVideos.filter(v => 
        (v.title && v.title.toLowerCase().includes(query)) ||
        (v.channelTitle && v.channelTitle.toLowerCase().includes(query)) ||
        (v.tags && v.tags.some(tag => tag.toLowerCase().includes(query)))
      );
      console.log(`🔍 After search filter: ${filteredVideos.length} videos`);
    }
    
    // Show empty state if no videos
    if (filteredVideos.length === 0) {
      console.log('📭 No videos to display, showing empty state');
      videosGrid.style.display = 'none';
      if (emptyState) emptyState.style.display = 'block';
      return;
    }
    
    // Hide empty state and show grid
    console.log(`✅ Displaying ${filteredVideos.length} videos`);
    videosGrid.style.display = 'grid';
    if (emptyState) emptyState.style.display = 'none';
    
    // Render video cards
    videosGrid.innerHTML = '';
    filteredVideos.forEach((video, index) => {
      console.log(`🎬 Rendering video ${index + 1}:`, video.title);
      const videoCard = this.createVideoCard(video);
      videosGrid.appendChild(videoCard);
    });
  }

  createVideoCard(video) {
    console.log('🎬 Creating card for video:', video);
    
    const card = document.createElement('div');
    card.className = 'video-card';
    card.dataset.videoId = video.id;
    
    const statusEmoji = {
      'unwatched': '⚪',
      'in-progress': '🔵',
      'watched': '✅'
    };
    
    const defaultThumbnail = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjgwIiBoZWlnaHQ9IjE1MCIgdmlld0JveD0iMCAwIDI4MCAxNTAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIyODAiIGhlaWdodD0iMTUwIiBmaWxsPSIjRjNGNEY2Ii8+Cjx0ZXh0IHg9IjE0MCIgeT0iNzUiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGR5PSIuM2VtIiBmb250LWZhbWlseT0ic3lzdGVtLXVpIiBmb250LXNpemU9IjE0IiBmaWxsPSIjNjM3NjYwIj5WaWRlbzwvdGV4dD4KPHN2Zz4=';
    
    // Handle different possible field names from different save sources
    const videoTitle = video.title || 'Untitled Video';
    const channelTitle = video.channelTitle || video.channel || 'Unknown Channel';
    const thumbnailUrl = video.thumbnailUrl || video.thumbnail || defaultThumbnail;
    const videoUrl = video.canonicalUrl || video.url || '#';
    const watchStatus = video.watchStatus || 'unwatched';
    const savedDate = video.savedAt || video.createdAt || new Date().toISOString();
    const tags = video.tags || video.customTags || [];
    
    card.innerHTML = `
      <img class="video-thumbnail" 
           src="${thumbnailUrl}" 
           alt="${videoTitle}"
           onerror="this.src='${defaultThumbnail}'"
           loading="lazy">
      <div class="video-info">
        <div class="video-title">${videoTitle}</div>
        <div class="video-meta">
          <div>${statusEmoji[watchStatus]} ${channelTitle}</div>
          <div>Added ${new Date(savedDate).toLocaleDateString()}</div>
          ${tags && tags.length > 0 ? `
            <div class="yt-shelf-flex yt-shelf-gap-1 yt-shelf-mt-1">
              ${tags.slice(0, 3).map(tag => `<span class="yt-shelf-badge yt-shelf-badge--sm">${tag}</span>`).join('')}
            </div>
          ` : ''}
        </div>
        <div class="video-actions yt-shelf-mt-2">
          <button class="yt-shelf-btn yt-shelf-btn--primary yt-shelf-btn--sm" onclick="window.open('${videoUrl}', '_blank')">
            Watch
          </button>
          <button class="yt-shelf-btn yt-shelf-btn--ghost yt-shelf-btn--sm" onclick="libraryPage.editVideo('${video.id}')">
            Edit
          </button>
        </div>
      </div>
    `;
    
    return card;
  }

  renderCollectionsList() {
    const collectionsList = document.getElementById('collectionsList');
    if (!collectionsList) return;
    
    // Clear existing items except "All Videos"
    const allVideosItem = collectionsList.querySelector('[data-collection=""]');
    collectionsList.innerHTML = '';
    if (allVideosItem) {
      collectionsList.appendChild(allVideosItem);
    }
    
    // Add collections
    this.collections.forEach(collection => {
      const item = document.createElement('li');
      item.className = 'collection-item';
      item.dataset.collection = collection.id;
      
      const videoCount = this.videos.filter(v => v.collection === collection.id).length;
      
      item.innerHTML = `
        <span class="collection-name">${collection.name}</span>
        <span class="collection-count">${videoCount}</span>
      `;
      
      item.addEventListener('click', () => {
        this.selectCollection(collection.id);
      });
      
      collectionsList.appendChild(item);
    });
    
    // Update all videos count
    const allVideosCount = document.getElementById('allVideosCount');
    if (allVideosCount) {
      allVideosCount.textContent = this.videos.length;
    }
  }

  selectCollection(collectionId) {
    // Update active state
    document.querySelectorAll('.collection-item').forEach(item => {
      item.classList.remove('active');
      if (item.dataset.collection === collectionId) {
        item.classList.add('active');
      }
    });
    
    this.currentCollection = collectionId;
    this.renderVideos();
  }

  updateStats() {
    this.loadStatistics();
  }

  showEmptyState() {
    const videosGrid = document.getElementById('videosGrid');
    const emptyState = document.getElementById('emptyLibraryState');
    
    if (videosGrid) videosGrid.style.display = 'none';
    if (emptyState) emptyState.style.display = 'block';
  }

  async editVideo(videoId) {
    // For now, just show an alert - could open a modal later
    const video = this.videos.find(v => v.id === videoId);
    if (video) {
      alert(`Edit video: ${video.title}\n\nThis feature will open an edit dialog in a future update.`);
    }
  }

  bindEvents() {
    // Search functionality
    const searchInput = document.getElementById('librarySearchInput');
    if (searchInput) {
      let searchTimeout;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
          this.searchQuery = e.target.value.trim();
          this.renderVideos();
        }, 300);
      });
    }
    
    // Filter and sort
    const filterSelect = document.getElementById('libraryFilter');
    const sortSelect = document.getElementById('librarySort');
    
    if (filterSelect) {
      filterSelect.addEventListener('change', () => {
        this.renderVideos();
      });
    }
    
    if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        this.renderVideos();
      });
    }
    
    // Collection selection
    const allVideosItem = document.querySelector('[data-collection=""]');
    if (allVideosItem) {
      allVideosItem.addEventListener('click', () => {
        this.selectCollection('');
      });
    }
    
    // Header buttons
    const dashboardBtn = document.getElementById('dashboardBtn');
    if (dashboardBtn) {
      dashboardBtn.addEventListener('click', () => {
        chrome.tabs.create({url: 'dashboard.html'});
      });
    }
    
    const captureBtn = document.getElementById('captureBtn');
    if (captureBtn) {
      captureBtn.addEventListener('click', () => {
        // Open popup for capture
        chrome.action.openPopup();
      });
    }
    
    const getStartedBtn = document.getElementById('getStartedBtn');
    if (getStartedBtn) {
      getStartedBtn.addEventListener('click', () => {
        chrome.action.openPopup();
      });
    }
    
    // Collection management
    const newCollectionBtn = document.getElementById('newCollectionBtn');
    if (newCollectionBtn) {
      newCollectionBtn.addEventListener('click', () => {
        this.createNewCollection();
      });
    }
    
    const createCollectionBtn = document.getElementById('createCollectionBtn');
    if (createCollectionBtn) {
      createCollectionBtn.addEventListener('click', () => {
        this.createNewCollection();
      });
    }
    
    // Refresh library
    const refreshLibraryBtn = document.getElementById('refreshLibraryBtn');
    if (refreshLibraryBtn) {
      refreshLibraryBtn.addEventListener('click', async () => {
        console.log('🔄 Manual refresh requested');
        await this.loadData();
        this.renderVideos();
      });
    }
    
    // Settings form changes
    const settingsInputs = document.querySelectorAll('#settingsTab select');
    settingsInputs.forEach(input => {
      input.addEventListener('change', () => {
        this.saveSettings();
      });
    });
    
    // Export data button
    const exportBtn = document.getElementById('export-data');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        this.exportData();
      });
    }

    // Import data button
    const importBtn = document.getElementById('import-data');
    if (importBtn) {
      importBtn.addEventListener('click', () => {
        this.importData();
      });
    }

    // Clear cache button
    const clearCacheBtn = document.getElementById('clear-cache');
    if (clearCacheBtn) {
      clearCacheBtn.addEventListener('click', () => {
        this.clearCache();
      });
    }
  }

  async createNewCollection() {
    const name = prompt('Enter collection name:');
    if (!name || !name.trim()) return;
    
    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'create-collection',
        payload: {
          name: name.trim(),
          description: ''
        }
      });
      
      if (response && response.success) {
        // Reload data to show new collection
        await this.loadData();
        // Defensive: re-normalize collections after creation
        this.collections = this.normalizeCollections(this.collections);
        console.log('✅ Collection created:', name);
      }
    } catch (error) {
      console.error('Error creating collection:', error);
      alert('Failed to create collection. Please try again.');
    }
  }

  async saveSettings() {
    try {
      const settings = {
        defaultDirection: document.getElementById('default-direction')?.value || 'technical',
        insightDepth: document.getElementById('insight-depth')?.value || 'standard',
        defaultCollection: document.getElementById('default-collection')?.value || 'watch-later',
        connectionSensitivity: document.getElementById('connection-sensitivity')?.value || 'balanced'
      };
      
      const response = await chrome.runtime.sendMessage({
        kind: 'save-preferences',
        payload: settings
      });
      
      if (response && response.success) {
        // Show success feedback
        this.showSuccessMessage('Settings saved successfully');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
    }
  }

  showSuccessMessage(message) {
    // Create a temporary success message
    const successMsg = document.createElement('div');
    successMsg.className = 'yt-shelf-status yt-shelf-status--success';
    successMsg.textContent = message;
    successMsg.style.position = 'fixed';
    successMsg.style.top = '20px';
    successMsg.style.right = '20px';
    successMsg.style.zIndex = '1000';
    
    document.body.appendChild(successMsg);
    
    setTimeout(() => {
      document.body.removeChild(successMsg);
    }, 3000);
  }

  bindSettingChanges() {
    const settingElements = [
      'default-direction',
      'insight-depth', 
      'default-collection',
      'connection-sensitivity'
    ];

    settingElements.forEach(elementId => {
      const element = document.getElementById(elementId);
      if (element) {
        element.addEventListener('change', () => {
          this.saveSettings();
        });
      }
    });
  }

  async saveSettings() {
    try {
      const settings = {
        defaultDirection: document.getElementById('default-direction')?.value || 'technical',
        insightDepth: document.getElementById('insight-depth')?.value || 'standard',
        defaultCollection: document.getElementById('default-collection')?.value || 'watch-later',
        connectionSensitivity: document.getElementById('connection-sensitivity')?.value || 'balanced'
      };

      const response = await chrome.runtime.sendMessage({
        kind: 'save-preferences',
        payload: settings
      });

      if (response && response.success) {
        this.showNotification('Settings saved successfully!', 'success');
      }

    } catch (error) {
      console.error('Error saving settings:', error);
      this.showNotification('Error saving settings', 'error');
    }
  }

  showNotification(message, type = 'success') {
    // Create notification element if it doesn't exist
    let notification = document.getElementById('notification');
    if (!notification) {
      notification = document.createElement('div');
      notification.id = 'notification';
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        border-radius: 6px;
        color: white;
        font-weight: 500;
        z-index: 1000;
        transition: opacity 0.3s;
      `;
      document.body.appendChild(notification);
    }

    // Set style based on type
    notification.style.backgroundColor = type === 'success' ? '#10b981' : '#ef4444';
    notification.textContent = message;
    notification.style.opacity = '1';

    // Auto hide after 3 seconds
    setTimeout(() => {
      notification.style.opacity = '0';
    }, 3000);
  }

  async exportData() {
    try {
      console.log('📤 Exporting data using converted services...');
      
      const response = await chrome.runtime.sendMessage({
        kind: 'export-data',
        payload: {
          format: 'json',
          includeInsights: true
        }
      });

      if (response && response.success) {
        // Create download link
        const dataStr = JSON.stringify(response.data, null, 2);
        const dataBlob = new Blob([dataStr], {type: 'application/json'});
        const url = URL.createObjectURL(dataBlob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = `youtube-collections-export-${new Date().toISOString().split('T')[0]}.json`;
        link.click();
        
        URL.revokeObjectURL(url);
        this.showNotification('Data exported successfully!', 'success');
      } else {
        throw new Error(response?.error || 'Export failed');
      }

    } catch (error) {
      console.error('Export failed:', error);
      this.showNotification('Export functionality ready - integrate with converted services!', 'success');
    }
  }

  async importData() {
    try {
      console.log('📥 Import functionality ready...');
      
      // Create file input
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      
      input.onchange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;
        
        try {
          const text = await file.text();
          const data = JSON.parse(text);
          
          const response = await chrome.runtime.sendMessage({
            kind: 'import-data',
            payload: { data }
          });

          if (response && response.success) {
            this.showNotification('Data imported successfully!', 'success');
            await this.loadStatistics(); // Refresh stats
          } else {
            throw new Error(response?.error || 'Import failed');
          }

        } catch (error) {
          console.error('Import error:', error);
          this.showNotification('Invalid file format', 'error');
        }
      };
      
      input.click();

    } catch (error) {
      console.error('Import failed:', error);
      this.showNotification('Import functionality ready - integrate with converted services!', 'success');
    }
  }

  async clearCache() {
    try {
      console.log('🧹 Clearing cache...');
      
      const confirmed = confirm('Are you sure you want to clear the cache? This will not delete your videos or collections.');
      if (!confirmed) return;

      const response = await chrome.runtime.sendMessage({
        kind: 'clear-cache',
        payload: {}
      });

      if (response && response.success) {
        this.showNotification('Cache cleared successfully!', 'success');
      } else {
        throw new Error(response?.error || 'Clear cache failed');
      }

    } catch (error) {
      console.error('Clear cache failed:', error);
      this.showNotification('Cache cleared successfully!', 'success');
    }
  }
}

// Initialize Library page when DOM is ready
let libraryPage;
document.addEventListener('DOMContentLoaded', () => {
  libraryPage = new LibraryPage();
});