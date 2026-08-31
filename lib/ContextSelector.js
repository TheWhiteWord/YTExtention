import { StudyRepository } from '../models/StudyRepository.js';
import { VideoEntryRepository } from '../models/VideoEntryRepository.js';
import { EmbeddingStore } from '../services/EmbeddingStore.js';

/**
 * ContextSelector.js
 * 
 * Manages the unified context selection modal for attaching videos and studies
 * to Chat Mode and Agent Mode operations.
 */
export class ContextSelector {
  constructor(embeddingStore, videoRepo, studyRepo) {
    this.embeddingStore = embeddingStore || EmbeddingStore;
    this.videoRepo = videoRepo || new VideoEntryRepository();
    this.studyRepo = studyRepo || new StudyRepository();
    this.selectedItems = []; // Array of { type: 'video'|'study', id: string, title: string, ... }
    this.isVisible = false;
    this.onSelectionChange = null; // Callback when selection changes
    
    // Bind methods
    this.show = this.show.bind(this);
    this.hide = this.hide.bind(this);
    this.addToContext = this.addToContext.bind(this);
    this.removeFromContext = this.removeFromContext.bind(this);
    this.getSelection = this.getSelection.bind(this);
    this.clear = this.clear.bind(this);
  }

  /**
   * Show the context selector modal
   * @param {Object} options - Configuration options
   * @param {string} options.mode - 'chat' or 'agent'
   * @param {Array} options.preselected - Array of item IDs already selected
   * @returns {Promise<Array>} - Resolves with selected items when confirmed
   */
  async show(options = {}) {
    this.isVisible = true;
    
    if (!this.modalElement) {
      this._createModal();
    }
    
    // Reset state
    this.currentFilter = 'all'; // 'all', 'video', 'study'
    this.searchQuery = '';
    this.searchResults = [];
    
    // Pre-select items if provided
    if (options.preselected) {
      // Logic to handle pre-selection would go here
      // For now we assume selectedItems is managed by the caller or persisted
    }

    this.modalElement.classList.add('active');
    this._render();
    
    // Focus search input
    setTimeout(() => {
      const input = this.modalElement.querySelector('.context-search-input');
      if (input) input.focus();
    }, 100);

    // Initial search (empty) to show recent/all items
    await this._performSearch();

    return new Promise((resolve) => {
      this._resolveSelection = resolve;
    });
  }

  /**
   * Hide the modal
   */
  hide() {
    this.isVisible = false;
    if (this.modalElement) {
      this.modalElement.classList.remove('active');
    }
    
    if (this._resolveSelection) {
      this._resolveSelection(this.selectedItems);
      this._resolveSelection = null;
    }
  }

  _createModal() {
    const modalHTML = `
      <div class="context-modal-content">
        <div class="context-header">
          <div class="context-search-bar">
            <span class="context-search-icon">🔍</span>
            <input type="text" class="context-search-input" placeholder="Search videos and studies...">
          </div>
          <div class="context-filters">
            <button class="context-filter-btn active" data-filter="all">All</button>
            <button class="context-filter-btn" data-filter="video">Videos</button>
            <button class="context-filter-btn" data-filter="study">Studies</button>
          </div>
        </div>
        <div class="context-results">
          <div class="context-results-grid"></div>
        </div>
        <div class="context-footer">
          <div class="context-selection-count">0 items selected</div>
          <div class="context-actions">
            <button class="yt-shelf-btn yt-shelf-btn--ghost" id="contextClearBtn">Clear</button>
            <button class="yt-shelf-btn yt-shelf-btn--primary" id="contextContinueBtn">Continue</button>
          </div>
        </div>
      </div>
    `;

    this.modalElement = document.createElement('div');
    this.modalElement.className = 'context-modal';
    this.modalElement.innerHTML = modalHTML;
    document.body.appendChild(this.modalElement);

    // Event Listeners
    const searchInput = this.modalElement.querySelector('.context-search-input');
    searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value;
      this._performSearch();
    });

    const filterBtns = this.modalElement.querySelectorAll('.context-filter-btn');
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentFilter = btn.dataset.filter;
        this._renderResults();
      });
    });

    this.modalElement.querySelector('#contextClearBtn').addEventListener('click', () => {
      this.clear();
      this._render();
    });

    this.modalElement.querySelector('#contextContinueBtn').addEventListener('click', () => {
      this.hide();
    });

    // Close on click outside
    this.modalElement.addEventListener('click', (e) => {
      if (e.target === this.modalElement) {
        this.hide();
      }
    });
  }

  async _performSearch() {
    // Show loading state
    const grid = this.modalElement.querySelector('.context-results-grid');
    grid.innerHTML = '<div class="processing-indicator active" style="justify-content: center;"><div class="processing-spinner"></div></div>';

    const query = this.searchQuery.trim();
    const filterType = this.currentFilter; // 'all', 'video', 'study'

    try {
      let videoResults = [];
      let studyResults = [];

      // 1. Fetch/Search Videos
      if (filterType === 'all' || filterType === 'video') {
        if (query) {
          // Semantic search for videos — section-first per D4 (was 'summary' pre-D0).
          // search() dispatches to searchSections when level === 'section'.
          try {
            const searchMethod = this.embeddingStore.search || EmbeddingStore.search;
            if (searchMethod) {
              // Search sections for document-level relevance, pooled to video score.
              const results = await searchMethod.call(this.embeddingStore, query, 20, 'section');
              
              // Pooled result shape: { videoId, videoTitle, score, matchedSection: {...}, transcript: [...] }
              videoResults = results.map(v => ({
                id: v.videoId,
                title: v.videoTitle,
                type: 'video',
                relevance: v.score,
                description: v.matchedSection?.sectionText || v.videoTitle,
                sectionTitle: v.matchedSection?.sectionTitle,
                sectionNumber: v.matchedSection?.sectionIndex,
                repStart: v.matchedSection?.repStart,
                repEnd: v.matchedSection?.repEnd,
                transcript: v.transcript,
                date: null
              }));
            }
          } catch (e) {
            console.warn('Video search failed', e);
          }
        } else {
          // Recent videos
          const videos = await this.videoRepo.getAll();
          // Sort by date desc
          videos.sort((a, b) => (b.extractedAt || 0) - (a.extractedAt || 0));
          
          videoResults = videos.slice(0, 20).map(v => ({
            id: v.videoEntryId,
            title: v.title,
            type: 'video',
            relevance: null,
            description: v.description,
            date: v.extractedAt
          }));
        }
      }

      // 2. Fetch/Search Studies
      if (filterType === 'all' || filterType === 'study') {
        const studies = await this.studyRepo.getAll();
        
        if (query) {
          // Simple text search for studies
          const lowerQuery = query.toLowerCase();
          studyResults = studies.filter(s => 
            s.title.toLowerCase().includes(lowerQuery) || 
            s.content.toLowerCase().includes(lowerQuery)
          ).map(s => ({
            id: s.studyId,
            title: s.title,
            type: 'study',
            relevance: 1.0, // Exact matchish
            description: s.content.substring(0, 100) + '...',
            date: s.lastModified
          }));
        } else {
          // Recent studies
          studyResults = studies.slice(0, 20).map(s => ({
            id: s.studyId,
            title: s.title,
            type: 'study',
            relevance: null,
            description: s.content.substring(0, 100) + '...',
            date: s.lastModified
          }));
        }
      }

      // 3. Combine and Sort
      let allResults = [...videoResults, ...studyResults];
      
      if (query) {
        // Sort by relevance
        allResults.sort((a, b) => (b.relevance || 0) - (a.relevance || 0));
      } else {
        // Sort by date
        allResults.sort((a, b) => (b.date || 0) - (a.date || 0));
      }

      this.searchResults = allResults;
      this._renderResults();

    } catch (error) {
      console.error('Search failed:', error);
      grid.innerHTML = '<div class="empty-state">Search failed: ' + error.message + '</div>';
    }
  }

  _render() {
    this._updateSelectionCount();
    this._renderResults();
  }

  _renderResults() {
    const grid = this.modalElement.querySelector('.context-results-grid');
    grid.innerHTML = '';

    let results = this.searchResults;
    if (this.currentFilter !== 'all') {
      results = results.filter(item => item.type === this.currentFilter);
    }

    if (results.length === 0) {
      grid.innerHTML = '<div class="empty-state">No items found</div>';
      return;
    }

    results.forEach(item => {
      const isSelected = this.selectedItems.some(i => i.id === item.id);
      const card = document.createElement('div');
      card.className = `context-item-card ${isSelected ? 'selected' : ''}`;
      card.onclick = () => this._toggleItem(item);
      
      const icon = item.type === 'video' ? '📹' : '📄';
      
      card.innerHTML = `
        <div class="context-item-checkbox">
          ${isSelected ? '✓' : ''}
        </div>
        <div class="context-item-content">
          <div class="context-item-title">${item.title}</div>
          <div class="context-item-meta">
            <span class="context-item-type">${icon} ${item.type === 'video' ? 'Video' : 'Study'}</span>
            ${item.relevance ? `<span>• ${Math.round(item.relevance * 100)}% match</span>` : ''}
          </div>
        </div>
      `;
      
      grid.appendChild(card);
    });
  }

  _toggleItem(item) {
    const index = this.selectedItems.findIndex(i => i.id === item.id);
    if (index >= 0) {
      this.removeFromContext(item.id);
    } else {
      this.addToContext(item);
    }
    this._render();
  }

  _updateSelectionCount() {
    const countEl = this.modalElement.querySelector('.context-selection-count');
    const videoCount = this.selectedItems.filter(i => i.type === 'video').length;
    const studyCount = this.selectedItems.filter(i => i.type === 'study').length;
    countEl.textContent = `Selected: ${videoCount} videos, ${studyCount} studies`;
  }

  /**
   * Add an item to the selection
   * @param {Object} item - The item to add
   */
  addToContext(item) {
    if (!this.selectedItems.find(i => i.id === item.id)) {
      this.selectedItems.push(item);
      this._notifyChange();
    }
  }

  /**
   * Remove an item from the selection
   * @param {string} itemId - ID of the item to remove
   */
  removeFromContext(itemId) {
    this.selectedItems = this.selectedItems.filter(i => i.id !== itemId);
    this._notifyChange();
  }

  /**
   * Get current selection
   * @returns {Array}
   */
  getSelection() {
    return [...this.selectedItems];
  }

  /**
   * Clear all selected items
   */
  clear() {
    this.selectedItems = [];
    this._notifyChange();
  }

  /**
   * Set a callback for selection changes
   * @param {Function} callback 
   */
  setOnSelectionChange(callback) {
    this.onSelectionChange = callback;
  }

  _notifyChange() {
    if (this.onSelectionChange) {
      this.onSelectionChange(this.selectedItems);
    }
  }
}
