/**
 * YouTube Knowledge Shelf - Dashboard Interface
 * =======================================================================
 * 
 * Comprehensive video library management dashboard
 * Provides advanced filtering, bulk operations, and collection management
 * 
 * Features:
 * - Grid and list view modes
 * - Advanced search and filtering
 * - Bulk operations on multiple videos
 * - Collection management
 * - Statistics and analytics
 * - Export capabilities
 * 
 * Version: 1.0.0 - New Interface Development (Phase 3.5)
 * Compatible: Chrome Extension MV3, Vanilla JavaScript
 */

class DashboardInterface {
  constructor() {
    this.videos = [];
    this.collections = [];
    this.selectedVideos = new Set();
    this.currentView = 'grid';
    this.currentPage = 1;
    this.pageSize = 20;
    this.totalVideos = 0;
    this.currentFilters = {};
    this.currentSort = 'createdAt-desc';
    this.currentCollection = '';
    this.searchQuery = '';
    
    // UI Elements
    this.elements = {
      searchInput: document.getElementById('searchInput'),
      sortSelect: document.getElementById('sortSelect'),
      watchStatusFilter: document.getElementById('watchStatusFilter'),
      ratingFilter: document.getElementById('ratingFilter'),
      tagsFilter: document.getElementById('tagsFilter'),
      gridView: document.getElementById('gridView'),
      listView: document.getElementById('listView'),
      listContent: document.getElementById('listContent'),
      bulkActions: document.getElementById('bulkActions'),
      selectedCount: document.getElementById('selectedCount'),
      selectAll: document.getElementById('selectAll'),
      collectionsList: document.getElementById('collectionsList'),
      totalVideos: document.getElementById('totalVideos'),
      totalCollections: document.getElementById('totalCollections'),
      watchedCount: document.getElementById('watchedCount'),
      allVideosCount: document.getElementById('allVideosCount'),
      paginationInfo: document.getElementById('paginationInfo'),
      prevPage: document.getElementById('prevPage'),
      nextPage: document.getElementById('nextPage'),
      loadingState: document.getElementById('loadingState'),
      emptyState: document.getElementById('emptyState'),
      aiStatus: document.getElementById('aiStatus')
    };
    
    this.init();
  }

  async init() {
    console.log('Initializing Dashboard Interface...');
    
    // Set up event listeners
    this.setupEventListeners();
    
    // Initialize messaging
    this.setupMessaging();
    
    // Load initial data
    await this.loadInitialData();
    
    // Update tier status
    await this.updateAIStatus();
    
    console.log('Dashboard Interface initialized');
  }

  setupEventListeners() {
    // Search and filters
    this.elements.searchInput.addEventListener('input', 
      this.debounce((e) => this.handleSearch(e.target.value), 300)
    );

    this.elements.sortSelect.addEventListener('change', 
      (e) => this.handleSort(e.target.value)
    );

    this.elements.watchStatusFilter.addEventListener('change', 
      () => this.applyFilters()
    );

    this.elements.ratingFilter.addEventListener('change', 
      () => this.applyFilters()
    );

    this.elements.tagsFilter.addEventListener('input', 
      this.debounce(() => this.applyFilters(), 300)
    );

    // View controls
    document.querySelectorAll('.view-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        this.switchView(e.target.dataset.view);
      });
    });

    // Bulk operations
    this.elements.selectAll.addEventListener('change', 
      (e) => this.handleSelectAll(e.target.checked)
    );

    document.getElementById('bulkAddToCollection').addEventListener('click', 
      () => this.handleBulkAddToCollection()
    );

    document.getElementById('bulkRemove').addEventListener('click', 
      () => this.handleBulkRemoveFromCollection()
    );

    document.getElementById('bulkDelete').addEventListener('click', 
      () => this.handleBulkDelete()
    );

    // Pagination
    this.elements.prevPage.addEventListener('click', 
      () => this.changePage(-1)
    );

    this.elements.nextPage.addEventListener('click', 
      () => this.changePage(1)
    );

    // Header actions
    document.getElementById('captureBtn').addEventListener('click', 
      () => this.captureVideo()
    );

    document.getElementById('exportBtn').addEventListener('click', 
      () => this.exportData()
    );

    document.getElementById('settingsBtn').addEventListener('click', 
      () => this.openSettings()
    );

    document.getElementById('newCollectionBtn').addEventListener('click', 
      () => this.createCollection()
    );

    document.getElementById('clearFiltersBtn').addEventListener('click', 
      () => this.clearFilters()
    );

    document.getElementById('getStartedBtn').addEventListener('click', 
      () => this.captureVideo()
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
        case 'video-captured':
          await this.handleVideoCaptured(message.data);
          break;
          
        case 'ai-status-update':
          this.updateAIStatusDisplay(message.data);
          break;
          
        case 'collection-updated':
          await this.refreshCollections();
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
    this.showLoading(true);
    
    try {
      // Load collections first
      await this.loadCollections();
      
      // Load videos for current page
      await this.loadVideos();
      
      // Update statistics
      this.updateStatistics();
      
    } catch (error) {
      console.error('Error loading initial data:', error);
      this.showError('Failed to load dashboard data');
    } finally {
      this.showLoading(false);
    }
  }

  async loadVideos(page = 1) {
    try {
      const filters = this.getCurrentFilters();
      
      const response = await this.sendMessage({
        action: 'get-videos',
        data: {
          filters,
          sort: this.currentSort,
          pagination: {
            page,
            limit: this.pageSize
          },
          search: this.searchQuery
        },
        source: 'dashboard'
      });

      if (response.success) {
        this.videos = response.data.videos || [];
        this.totalVideos = response.data.total || 0;
        this.currentPage = page;
        
        this.renderVideos();
        this.updatePagination();
        this.updateStatistics();
        
        // Show empty state if no videos
        if (this.videos.length === 0 && this.totalVideos === 0) {
          this.showEmptyState();
        } else {
          this.hideEmptyState();
        }
      } else {
        throw new Error(response.error?.message || 'Failed to load videos');
      }
    } catch (error) {
      console.error('Error loading videos:', error);
      this.showError('Failed to load videos: ' + error.message);
    }
  }

  async loadCollections() {
    try {
      const response = await this.sendMessage({
        action: 'get-collections',
        source: 'dashboard'
      });

      if (response.success) {
        this.collections = response.data.collections || [];
        this.renderCollections();
      }
    } catch (error) {
      console.error('Error loading collections:', error);
    }
  }

  renderVideos() {
    if (this.currentView === 'grid') {
      this.renderGridView();
    } else {
      this.renderListView();
    }
    
    // Update bulk selection state
    this.updateBulkActionsVisibility();
  }

  renderGridView() {
    const container = this.elements.gridView;
    
    if (this.videos.length === 0) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = this.videos.map(video => `
      <div class="video-card ${this.selectedVideos.has(video.videoEntryId) ? 'selected' : ''}" 
           data-video-id="${video.videoEntryId}">
        <input type="checkbox" class="card-checkbox" ${this.selectedVideos.has(video.videoEntryId) ? 'checked' : ''}>
        <img 
          src="${video.thumbnail}" 
          alt="${video.title}" 
          class="video-thumbnail"
          onerror="this.style.display='none'"
        >
        <div class="video-info">
          <div class="video-title">${this.escapeHtml(video.title)}</div>
          <div class="video-meta">
            <div class="yt-shelf-flex yt-shelf-items-center yt-shelf-gap-2">
              <span>${this.escapeHtml(video.channel)}</span>
              ${video.personalRating ? `
                <span class="rating-stars">${'★'.repeat(video.personalRating)}</span>
              ` : ''}
            </div>
            <div class="yt-shelf-flex yt-shelf-items-center yt-shelf-gap-2">
              <span class="yt-shelf-badge yt-shelf-badge--${this.getStatusColor(video.watchStatus)}">
                ${video.watchStatus}
              </span>
              <span class="yt-shelf-text-xs">
                ${this.formatDate(video.createdAt)}
              </span>
            </div>
            ${video.customTags?.length > 0 ? `
              <div class="yt-shelf-flex yt-shelf-gap-1" style="margin-top: 4px;">
                ${video.customTags.slice(0, 3).map(tag => `
                  <span class="yt-shelf-badge yt-shelf-badge--gray yt-shelf-text-xs">
                    ${this.escapeHtml(tag)}
                  </span>
                `).join('')}
                ${video.customTags.length > 3 ? `<span class="yt-shelf-text-xs">+${video.customTags.length - 3}</span>` : ''}
              </div>
            ` : ''}
          </div>
          <div class="video-actions">
            <button class="yt-shelf-btn yt-shelf-btn--primary yt-shelf-btn--sm" 
                    onclick="window.open('${video.url}', '_blank')">
              Watch
            </button>
            <button class="yt-shelf-btn yt-shelf-btn--secondary yt-shelf-btn--sm" 
                    data-action="edit" data-video-id="${video.videoEntryId}">
              Edit
            </button>
          </div>
          ${video.aiInsights?.processingStatus === 'processing' ? `
            <div class="ai-processing" style="margin-top: 8px;">
              <div class="yt-shelf-text-xs yt-shelf-text-gray-500">AI processing...</div>
            </div>
          ` : ''}
        </div>
      </div>
    `).join('');

    // Add event listeners to cards
    this.setupVideoCardListeners();
  }

  renderListView() {
    const container = this.elements.listContent;
    
    if (this.videos.length === 0) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = this.videos.map(video => `
      <div class="list-row ${this.selectedVideos.has(video.videoEntryId) ? 'selected' : ''}" 
           data-video-id="${video.videoEntryId}">
        <input type="checkbox" ${this.selectedVideos.has(video.videoEntryId) ? 'checked' : ''}>
        <img 
          src="${video.thumbnail}" 
          alt="${video.title}" 
          class="list-thumbnail"
          onerror="this.style.display='none'"
        >
        <div class="list-title" title="${this.escapeHtml(video.title)}">
          ${this.escapeHtml(video.title)}
        </div>
        <div class="list-channel" title="${this.escapeHtml(video.channel)}">
          ${this.escapeHtml(video.channel)}
        </div>
        <div class="rating-stars">
          ${video.personalRating ? '★'.repeat(video.personalRating) : '-'}
        </div>
        <span class="yt-shelf-badge yt-shelf-badge--${this.getStatusColor(video.watchStatus)}">
          ${video.watchStatus}
        </span>
        <span class="yt-shelf-text-sm yt-shelf-text-gray-600">
          ${this.formatDate(video.createdAt)}
        </span>
      </div>
    `).join('');

    // Add event listeners
    this.setupListRowListeners();
  }

  renderCollections() {
    const container = this.elements.collectionsList;
    
    // Keep the "All Videos" item and add collections
    const collectionsHTML = this.collections.map(collection => `
      <li class="collection-item" data-collection="${collection.collectionId}">
        <span class="collection-name">${this.escapeHtml(collection.name)}</span>
        <span class="collection-count">${collection.videoCount || 0}</span>
      </li>
    `).join('');

    // Insert after the "All Videos" item
    const allVideosItem = container.querySelector('[data-collection=""]');
    allVideosItem.insertAdjacentHTML('afterend', collectionsHTML);

    // Add click handlers
    container.querySelectorAll('.collection-item').forEach(item => {
      item.addEventListener('click', () => {
        this.selectCollection(item.dataset.collection);
      });
    });
  }

  setupVideoCardListeners() {
    // Checkbox listeners
    this.elements.gridView.querySelectorAll('.card-checkbox').forEach(checkbox => {
      checkbox.addEventListener('change', (e) => {
        e.stopPropagation();
        const card = e.target.closest('.video-card');
        const videoId = card.dataset.videoId;
        this.toggleVideoSelection(videoId, e.target.checked);
      });
    });

    // Card click listeners (for selection)
    this.elements.gridView.querySelectorAll('.video-card').forEach(card => {
      card.addEventListener('click', (e) => {
        // Don't trigger on button clicks
        if (e.target.tagName === 'BUTTON' || e.target.type === 'checkbox') {
          return;
        }
        
        const videoId = card.dataset.videoId;
        const checkbox = card.querySelector('.card-checkbox');
        const newState = !checkbox.checked;
        checkbox.checked = newState;
        this.toggleVideoSelection(videoId, newState);
      });
    });

    // Action button listeners
    this.elements.gridView.querySelectorAll('[data-action="edit"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const videoId = btn.dataset.videoId;
        this.editVideo(videoId);
      });
    });
  }

  setupListRowListeners() {
    // Row click listeners
    this.elements.listContent.querySelectorAll('.list-row').forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.type === 'checkbox') return;
        
        const videoId = row.dataset.videoId;
        const checkbox = row.querySelector('input[type="checkbox"]');
        const newState = !checkbox.checked;
        checkbox.checked = newState;
        this.toggleVideoSelection(videoId, newState);
      });
    });

    // Checkbox listeners
    this.elements.listContent.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
      checkbox.addEventListener('change', (e) => {
        e.stopPropagation();
        const row = e.target.closest('.list-row');
        const videoId = row.dataset.videoId;
        this.toggleVideoSelection(videoId, e.target.checked);
      });
    });
  }

  toggleVideoSelection(videoId, selected) {
    if (selected) {
      this.selectedVideos.add(videoId);
    } else {
      this.selectedVideos.delete(videoId);
    }
    
    this.updateVideoSelection(videoId, selected);
    this.updateBulkActionsVisibility();
    this.updateSelectAllState();
  }

  updateVideoSelection(videoId, selected) {
    // Update visual state for both grid and list views
    const gridCard = this.elements.gridView.querySelector(`[data-video-id="${videoId}"]`);
    const listRow = this.elements.listContent.querySelector(`[data-video-id="${videoId}"]`);
    
    if (gridCard) {
      gridCard.classList.toggle('selected', selected);
    }
    
    if (listRow) {
      listRow.classList.toggle('selected', selected);
    }
  }

  updateBulkActionsVisibility() {
    const hasSelection = this.selectedVideos.size > 0;
    this.elements.bulkActions.classList.toggle('active', hasSelection);
    this.elements.selectedCount.textContent = 
      `${this.selectedVideos.size} video${this.selectedVideos.size !== 1 ? 's' : ''} selected`;
  }

  updateSelectAllState() {
    const visibleVideoIds = this.videos.map(v => v.videoEntryId);
    const visibleSelected = visibleVideoIds.filter(id => this.selectedVideos.has(id));
    
    this.elements.selectAll.indeterminate = 
      visibleSelected.length > 0 && visibleSelected.length < visibleVideoIds.length;
    this.elements.selectAll.checked = 
      visibleVideoIds.length > 0 && visibleSelected.length === visibleVideoIds.length;
  }

  handleSelectAll(checked) {
    const visibleVideoIds = this.videos.map(v => v.videoEntryId);
    
    visibleVideoIds.forEach(videoId => {
      if (checked) {
        this.selectedVideos.add(videoId);
      } else {
        this.selectedVideos.delete(videoId);
      }
      this.updateVideoSelection(videoId, checked);
    });
    
    // Update checkboxes in current view
    const checkboxes = this.currentView === 'grid' 
      ? this.elements.gridView.querySelectorAll('.card-checkbox')
      : this.elements.listContent.querySelectorAll('input[type="checkbox"]');
    
    checkboxes.forEach(checkbox => {
      checkbox.checked = checked;
    });
    
    this.updateBulkActionsVisibility();
  }

  switchView(view) {
    this.currentView = view;
    
    // Update button states
    document.querySelectorAll('.view-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    
    // Show/hide views
    this.elements.gridView.classList.toggle('hidden', view !== 'grid');
    this.elements.listView.classList.toggle('hidden', view !== 'list');
    
    // Re-render current view
    this.renderVideos();
  }

  handleSearch(query) {
    this.searchQuery = query.trim();
    this.currentPage = 1;
    this.loadVideos(1);
  }

  handleSort(sortValue) {
    this.currentSort = sortValue;
    this.currentPage = 1;
    this.loadVideos(1);
  }

  applyFilters() {
    this.currentPage = 1;
    this.loadVideos(1);
  }

  getCurrentFilters() {
    const filters = {};
    
    if (this.elements.watchStatusFilter.value) {
      filters.watchStatus = this.elements.watchStatusFilter.value;
    }
    
    if (this.elements.ratingFilter.value) {
      if (this.elements.ratingFilter.value === 'unrated') {
        filters.personalRating = null;
      } else {
        filters.personalRating_gte = parseInt(this.elements.ratingFilter.value);
      }
    }
    
    if (this.elements.tagsFilter.value.trim()) {
      filters.tags = this.elements.tagsFilter.value.trim().split(',').map(t => t.trim());
    }
    
    if (this.currentCollection) {
      filters.collection = this.currentCollection;
    }
    
    return filters;
  }

  clearFilters() {
    this.elements.watchStatusFilter.value = '';
    this.elements.ratingFilter.value = '';
    this.elements.tagsFilter.value = '';
    this.elements.searchInput.value = '';
    this.searchQuery = '';
    this.currentPage = 1;
    this.loadVideos(1);
  }

  selectCollection(collectionId) {
    // Update active collection
    this.currentCollection = collectionId;
    
    // Update UI state
    this.elements.collectionsList.querySelectorAll('.collection-item').forEach(item => {
      item.classList.toggle('active', item.dataset.collection === collectionId);
    });
    
    // Reload videos
    this.currentPage = 1;
    this.loadVideos(1);
  }

  changePage(delta) {
    const newPage = this.currentPage + delta;
    const maxPage = Math.ceil(this.totalVideos / this.pageSize);
    
    if (newPage >= 1 && newPage <= maxPage) {
      this.loadVideos(newPage);
    }
  }

  updatePagination() {
    const maxPage = Math.ceil(this.totalVideos / this.pageSize);
    const start = (this.currentPage - 1) * this.pageSize + 1;
    const end = Math.min(this.currentPage * this.pageSize, this.totalVideos);
    
    this.elements.paginationInfo.textContent = 
      `Showing ${start}-${end} of ${this.totalVideos} videos`;
    
    this.elements.prevPage.disabled = this.currentPage <= 1;
    this.elements.nextPage.disabled = this.currentPage >= maxPage;
  }

  updateStatistics() {
    // Update total counts
    this.elements.totalVideos.textContent = this.totalVideos.toString();
    this.elements.totalCollections.textContent = this.collections.length.toString();
    this.elements.allVideosCount.textContent = this.totalVideos.toString();
    
    // Calculate watched count from current videos (approximate)
    const watchedInCurrentSet = this.videos.filter(v => v.watchStatus === 'watched').length;
    this.elements.watchedCount.textContent = watchedInCurrentSet.toString();
  }

  async updateAIStatus() {
    try {
      const response = await this.sendMessage({
        action: 'get-tier-status',
        source: 'dashboard'
      });
      
      if (response.success) {
        this.updateAIStatusDisplay(response.data);
      }
    } catch (error) {
      console.error('Error getting AI status:', error);
    }
  }

  updateAIStatusDisplay(tierData) {
    const status = this.elements.aiStatus;
    
    if (tierData.ollamaAvailable && tierData.currentTier >= 2) {
      status.className = 'yt-shelf-status yt-shelf-status--complete';
      status.innerHTML = `<span>AI: Online (Tier ${tierData.currentTier})</span>`;
    } else {
      status.className = 'yt-shelf-status yt-shelf-status--offline';
      status.innerHTML = '<span>AI: Offline</span>';
    }
  }

  // Action handlers
  async captureVideo() {
    try {
      const response = await this.sendMessage({
        action: 'capture-video',
        source: 'dashboard'
      });
      
      if (response.success) {
        this.showSuccess('Video capture initiated');
        // Refresh current view
        await this.loadVideos(this.currentPage);
      }
    } catch (error) {
      console.error('Error capturing video:', error);
      this.showError('Failed to capture video');
    }
  }

  async handleBulkAddToCollection() {
    if (this.selectedVideos.size === 0) return;
    
    // Show collection selection modal
    const collectionId = await this.showCollectionSelector();
    
    if (collectionId) {
      try {
        const response = await this.sendMessage({
          action: 'bulk-add-to-collection',
          data: {
            videoIds: Array.from(this.selectedVideos),
            collectionId
          },
          source: 'dashboard'
        });
        
        if (response.success) {
          this.showSuccess(`Added ${this.selectedVideos.size} videos to collection`);
          this.selectedVideos.clear();
          this.updateBulkActionsVisibility();
          await this.loadVideos(this.currentPage);
        }
      } catch (error) {
        console.error('Error adding to collection:', error);
        this.showError('Failed to add videos to collection');
      }
    }
  }

  async handleBulkRemoveFromCollection() {
    if (this.selectedVideos.size === 0 || !this.currentCollection) return;
    
    if (confirm(`Remove ${this.selectedVideos.size} videos from this collection?`)) {
      try {
        const response = await this.sendMessage({
          action: 'bulk-remove-from-collection',
          data: {
            videoIds: Array.from(this.selectedVideos),
            collectionId: this.currentCollection
          },
          source: 'dashboard'
        });
        
        if (response.success) {
          this.showSuccess(`Removed ${this.selectedVideos.size} videos from collection`);
          this.selectedVideos.clear();
          this.updateBulkActionsVisibility();
          await this.loadVideos(this.currentPage);
        }
      } catch (error) {
        console.error('Error removing from collection:', error);
        this.showError('Failed to remove videos from collection');
      }
    }
  }

  async handleBulkDelete() {
    if (this.selectedVideos.size === 0) return;
    
    if (confirm(`Permanently delete ${this.selectedVideos.size} videos? This cannot be undone.`)) {
      try {
        const response = await this.sendMessage({
          action: 'bulk-delete-videos',
          data: {
            videoIds: Array.from(this.selectedVideos)
          },
          source: 'dashboard'
        });
        
        if (response.success) {
          this.showSuccess(`Deleted ${this.selectedVideos.size} videos`);
          this.selectedVideos.clear();
          this.updateBulkActionsVisibility();
          await this.loadVideos(this.currentPage);
        }
      } catch (error) {
        console.error('Error deleting videos:', error);
        this.showError('Failed to delete videos');
      }
    }
  }

  async editVideo(videoId) {
    // This could open a modal or navigate to edit interface
    // For now, we'll send a message to handle it
    this.sendMessage({
      action: 'edit-video',
      data: { videoId },
      source: 'dashboard'
    });
  }

  async createCollection() {
    const name = prompt('Enter collection name:');
    if (name?.trim()) {
      try {
        const response = await this.sendMessage({
          action: 'create-collection',
          data: { name: name.trim() },
          source: 'dashboard'
        });
        
        if (response.success) {
          this.showSuccess('Collection created');
          await this.loadCollections();
        }
      } catch (error) {
        console.error('Error creating collection:', error);
        this.showError('Failed to create collection');
      }
    }
  }

  async exportData() {
    try {
      const response = await this.sendMessage({
        action: 'export-data',
        data: {
          format: 'json',
          includeNotes: true,
          includeCollections: true
        },
        source: 'dashboard'
      });
      
      if (response.success) {
        // Trigger download
        const blob = new Blob([JSON.stringify(response.data, null, 2)], {
          type: 'application/json'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `youtube-knowledge-shelf-export-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        this.showSuccess('Data exported successfully');
      }
    } catch (error) {
      console.error('Error exporting data:', error);
      this.showError('Failed to export data');
    }
  }

  openSettings() {
    this.sendMessage({
      action: 'open-settings',
      source: 'dashboard'
    });
  }

  // Utility methods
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
    div.textContent = text || '';
    return div.innerHTML;
  }

  formatDate(dateStr) {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString();
    } catch (e) {
      return 'Unknown';
    }
  }

  getStatusColor(status) {
    switch (status) {
      case 'watched': return 'success';
      case 'in-progress': return 'warning';
      case 'unwatched': return 'gray';
      default: return 'gray';
    }
  }

  showLoading(show) {
    this.elements.loadingState.classList.toggle('hidden', !show);
    this.elements.gridView.classList.toggle('hidden', show);
    this.elements.listView.classList.toggle('hidden', show);
  }

  showEmptyState() {
    this.elements.emptyState.classList.remove('hidden');
    this.elements.gridView.classList.add('hidden');
    this.elements.listView.classList.add('hidden');
  }

  hideEmptyState() {
    this.elements.emptyState.classList.add('hidden');
  }

  showSuccess(message) {
    // Could be enhanced with a toast notification system
    console.log('Success:', message);
  }

  showError(message) {
    // Could be enhanced with a toast notification system
    console.error('Error:', message);
  }

  async showCollectionSelector() {
    // Simple prompt for now - could be enhanced with a modal
    if (this.collections.length === 0) {
      alert('No collections available. Create a collection first.');
      return null;
    }
    
    const collectionNames = this.collections.map(c => c.name);
    const options = collectionNames.join('\n');
    const selected = prompt(`Select a collection:\n\n${options}\n\nEnter collection name:`);
    
    const collection = this.collections.find(c => c.name === selected);
    return collection ? collection.collectionId : null;
  }

  async handleVideoCaptured(data) {
    this.showSuccess('New video captured!');
    await this.loadVideos(this.currentPage);
  }

  async refreshCollections() {
    await this.loadCollections();
  }
}

// Initialize when DOM is loaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new DashboardInterface();
  });
} else {
  new DashboardInterface();
}