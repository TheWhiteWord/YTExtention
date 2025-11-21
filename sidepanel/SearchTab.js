import { escapeHtml, debounce } from './utils.js';

export class SearchTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
    this.searchResults = [];
  }

  init() {
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Search functionality
    this.elements.searchInput.addEventListener('input', 
      debounce((e) => this.performSearch(e.target.value), 300)
    );

    // Filters
    this.elements.watchStatusFilter.addEventListener('change', 
      () => this.applyFilters()
    );
    this.elements.collectionFilter.addEventListener('change', 
      () => this.applyFilters()
    );
  }

  async performSearch(query) {
    if (!query.trim()) {
      this.elements.searchResults.innerHTML = '';
      return;
    }

    this.sidePanel.showProcessing('searchProcessing');

    try {
      const searchType = this.sidePanel.ollamaStatus.connected ? 'ai-enhanced' : 'basic';
      
      const response = await this.sidePanel.sendMessage({
        kind: 'search-videos',
        payload: {
          query: query.trim(),
          searchType,
          filters: this.getActiveFilters(),
          pagination: { page: 1, limit: 20 }
        },
        source: 'sidepanel',
        aiEnabled: this.sidePanel.ollamaStatus.connected
      });

      if (response.success) {
        this.displaySearchResults(response.results);
      } else {
        throw new Error(response.error?.message || 'Search failed');
      }
    } catch (error) {
      console.error('Search error:', error);
      this.sidePanel.showError('Failed to search videos: ' + error.message);
    } finally {
      this.sidePanel.hideProcessing('searchProcessing');
    }
  }

  displaySearchResults(results) {
    const container = this.elements.searchResults;
    this.searchResults = results || [];
    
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
          src="${video.thumbnailUrl}" 
          alt="${video.title}" 
          class="yt-shelf-search-result-thumbnail"
          onerror="this.style.display='none'"
        >
        <div class="yt-shelf-search-result-content">
          <div class="yt-shelf-search-result-title">${escapeHtml(video.title)}</div>
          <div class="yt-shelf-search-result-meta">
            <span>${video.channelTitle}</span>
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
                <span class="yt-shelf-search-tag">${escapeHtml(tag)}</span>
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
        this.sidePanel.openVideoDetails(videoId);
      });
    });
  }

  getActiveFilters() {
    return {
      watchStatus: this.elements.watchStatusFilter.value,
      collection: this.elements.collectionFilter.value
    };
  }

  applyFilters() {
    const currentQuery = this.elements.searchInput.value;
    if (currentQuery.trim()) {
      this.performSearch(currentQuery);
    }
  }

  updateCollectionFilter() {
    // Update search tab filter
    const select = this.elements.collectionFilter;
    if (select) {
      select.innerHTML = '<option value="">All Collections</option>';
      
      this.sidePanel.collections.forEach(collection => {
        const option = document.createElement('option');
        option.value = collection.id || collection.collectionId;
        option.textContent = collection.name;
        select.appendChild(option);
      });
    }
  }
}
