import { escapeHtml, formatDate, debounce } from './utils.js';

export class LibraryTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
    this.videos = [];
  }

  init() {
    this.setupEventListeners();
  }

  setupEventListeners() {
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
        debounce((e) => this.renderLibrary(), 300)
      );
    }
    if (this.elements.captureCurrentVideoLib) {
      this.elements.captureCurrentVideoLib.addEventListener('click', 
        () => this.sidePanel.captureCurrentVideo()
      );
    }
    
    // Back to library button (if it belongs here, or maybe in DetailView)
    if (this.elements.backToLibraryBtn) {
      this.elements.backToLibraryBtn.addEventListener('click', () => {
        this.sidePanel.switchTab('library');
      });
    }
  }

  async loadData() {
    try {
      this.sidePanel.showProcessing('libraryProcessing');

      // Load videos
      const videosResponse = await chrome.runtime.sendMessage({
        kind: 'get-videos',
        payload: {}
      });

      if (videosResponse && videosResponse.success) {
        this.videos = videosResponse.videos || [];
      }

      // Update stats
      this.updateLibraryStats();

      // Render library
      this.renderLibrary();

      this.sidePanel.hideProcessing('libraryProcessing');
    } catch (error) {
      console.error('❌ Error loading library data:', error);
      this.sidePanel.hideProcessing('libraryProcessing');
    }
  }

  updateLibraryStats() {
    if (this.elements.totalVideosCount) {
      this.elements.totalVideosCount.textContent = this.videos.length;
    }
    if (this.elements.totalCollectionsCount) {
      // Access collections from sidePanel
      this.elements.totalCollectionsCount.textContent = this.sidePanel.collections.length;
    }
    if (this.elements.unwatchedCount) {
      const unwatched = this.videos.filter(v => v.watchStatus === 'unwatched').length;
      this.elements.unwatchedCount.textContent = unwatched;
    }
  }

  renderLibrary() {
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

    // Collection filter (v3 schema uses collections array)
    if (collectionFilter) {
      filteredVideos = filteredVideos.filter(v => {
        // Support v3 collections array and legacy collection field
        if (Array.isArray(v.collections)) {
          return v.collections.includes(collectionFilter);
        }
        return v.collection === collectionFilter;
      });
    }

    // Watch status filter
    if (watchStatusFilter) {
      filteredVideos = filteredVideos.filter(v => v.watchStatus === watchStatusFilter);
    }

    // Sort videos
    filteredVideos = this.sortVideos(filteredVideos, sortFilter);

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
      // Click to open detail view
      card.addEventListener('click', (e) => {
        if (!e.target.closest('.video-action-btn')) {
          const videoId = card.dataset.id;
          this.sidePanel.openVideoDetailView(videoId);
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
        
        // Remove from local array (use videoEntryId for v3 schema)
        this.videos = this.videos.filter(v => (v.videoEntryId || v.id) !== videoId);
        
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
      `<span class="video-collection">📁 ${escapeHtml(video.collection)}</span>` : '';

    // Use videoEntryId for v3 schema, fallback to id for compatibility
    const videoId = video.videoEntryId || video.id;

    return `
      <div class="${cardClass}" data-url="${video.canonicalUrl}" data-id="${videoId}">
        ${thumbnailHtml}
        <div class="video-info">
          <div class="video-title">${escapeHtml(video.title)}</div>
          <div class="video-meta">
            <div>${video.channelTitle || 'Unknown Channel'}</div>
            <div>${formatDate(video.createdAt || video.savedAt)}</div>
            ${watchStatusBadge}
            ${collectionBadge}
          </div>
          <div class="video-actions">
            <button class="yt-shelf-btn yt-shelf-btn--ghost video-action-btn delete-video-btn" 
                    data-video-id="${videoId}">
              🗑️
            </button>
          </div>
        </div>
      </div>
    `;
  }

  updateCollectionFilter() {
    // Update library tab filter
    const librarySelect = this.elements.libraryCollectionFilter;
    if (librarySelect) {
      librarySelect.innerHTML = '<option value="">All Collections</option>';
      
      this.sidePanel.collections.forEach(collection => {
        const option = document.createElement('option');
        option.value = collection.id || collection.collectionId;
        option.textContent = collection.name;
        librarySelect.appendChild(option);
      });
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
}
