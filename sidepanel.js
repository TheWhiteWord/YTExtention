/**
 * YouTube Knowledge Shelf - Side Panel Interface
 * =======================================================================
 * 
 * Side panel implementation for Chrome extension side panel API integration
 * Provides comprehensive video management interface with AI-powered features
 * 
 * Features:
 * - Video capture and organization
 * - AI-enhanced search and insights (when Ollama connected)
 * - Conversational AI interface (when Ollama connected)
 * 
 * Keyboard Shortcuts (T026):
 * - Chat Tab (when chat input is focused or chat tab is active):
 *   - Enter: Send message
 *   - Shift+Enter: Insert newline (multiline input)
 *   - Escape: Clear input field and remove focus
 *   - Ctrl+N / Cmd+N (Mac): Start new conversation
 * 
 * Version: 1.0.0 - New Interface Development (Phase 3.5)
 * Compatible: Chrome Extension MV3, Vanilla JavaScript
 * 
 * @glossary Terminology Clarification (006-fix-youtube-metadata)
 * 
 * - **Save Form Display**: The initial form shown when user opens the side panel on a YouTube video.
 *   This form displays progressively extracted metadata (Priority 1 → 2 → 3) and allows the user to
 *   edit fields, add categories/tags, and click "Save" to store the video. Extraction happens during
 *   this phase to populate the form fields.
 * 
 * - **Final Review Modal**: The validation modal shown AFTER user clicks "Save" button. This modal
 *   displays cached metadata (already extracted during Save Form Display) for final confirmation
 *   before writing to IndexedDB. NO extraction occurs during this phase - all data is cached.
 * 
 * - **Preview** (ambiguous term): Avoid using "preview" to refer to either phase. Use specific terms:
 *   "Save Form Display" or "Final Review Modal" for clarity.
 */

// Import AIStatusManager and PreviewModal
import { AIStatusManager } from './lib/AIStatusManager.js';
import { PreviewModal } from './lib/PreviewModal.js';
import { CategoryRepository } from './models/CategoryRepository.js';
import { TagRepository } from './models/TagRepository.js';
import { CollectionRepository } from './models/CollectionRepository.js';
import { EmbeddingService } from './services/EmbeddingService.js';
import { Summarizer } from './services/Summarizer.js';
import PerformanceLogger from './lib/PerformanceLogger.js';
import { ChatService } from './services/ChatService.js';
import { ChatUI } from './lib/ChatUI.js';
import { ConversationManager } from './lib/ConversationManager.js';
import { StudyRepository } from './models/StudyRepository.js';

class SidePanelInterface {
  constructor() {
    this.searchResults = [];
    this.collections = [];
    this.videos = [];
    this.chatSession = null;
    this.currentTab = 'save';
    this.statusManager = null;
    this.statusUnsubscribe = null;
    this.ollamaStatus = { connected: null, message: '' };
    this.videoData = null;
    this.currentVideoEntryId = null;
    
    // Initialize repositories
    this.categoryRepository = new CategoryRepository();
    this.tagRepository = new TagRepository();
    this.collectionRepository = new CollectionRepository();
    this.studyRepository = new StudyRepository();
    this.naturalLanguageValue = '';
    this.promptSuggestions = [];
    this.aiProcessing = false;
    this.videoDataLoaded = false; // Track if we've already loaded video data
    this.formStateKey = 'yt-shelf-save-form-state';
    this.formStateSaveTimeout = null;
    this.stopWords = new Set([
      'the', 'and', 'that', 'this', 'with', 'from', 'have', 'about', 'into', 'while',
      'there', 'which', 'video', 'your', 'using', 'been', 'will', 'also', 'when', 'where',
      'what', 'does', 'like', 'into', 'over', 'then', 'than', 'some', 'very', 'much'
    ]);
    
    // Validation state
    this.validationErrors = new Map();
    this.isFormValid = false;
    
    // Preview modal instance
    this.previewModal = null;
    
    // Performance tracking (T027)
    this.performanceLogger = new PerformanceLogger({ enabled: true });
    
    // Chat services (T023: Phase 8 Chat)
    this.chatService = null;
    this.chatUI = null;
    this.conversationManager = null;
    this.currentChatSessionId = null;
    
    // UI Elements
    this.elements = {
      aiConnectionStatus: document.getElementById('aiConnectionStatus'),
      aiStatusIndicator: document.getElementById('aiStatusIndicator'),
      aiStatusText: document.getElementById('aiStatusText'),
      aiStatusBanner: document.getElementById('aiStatusBanner'),
      searchInput: document.getElementById('searchInput'),
      searchResults: document.getElementById('searchResults'),
      collectionsGrid: document.getElementById('collectionsGrid'),
      chatInput: document.getElementById('chat-input'),
      chatMessages: document.getElementById('chat-messages'),
      chatStatus: document.getElementById('chatStatus'),
      sendChatBtn: document.getElementById('sendChatBtn'),
      chatTab: document.querySelector('.sidepanel-tab[data-tab="chat"]'),
      captureCurrentVideo: document.getElementById('captureCurrentVideo'),
      createCollectionBtn: document.getElementById('createCollectionBtn'),
      watchStatusFilter: document.getElementById('watchStatusFilter'),
      collectionFilter: document.getElementById('collectionFilter'),
      // Save tab elements
      saveTab: document.querySelector('.sidepanel-tab[data-tab="save"]'),
      saveNotYoutube: document.getElementById('save-not-youtube'),
      saveVideoForm: document.getElementById('save-video-form'),
      saveVideoTitle: document.getElementById('save-video-title'),
      saveVideoChannel: document.getElementById('save-video-channel'),
      saveVideoThumbnail: document.getElementById('save-video-thumbnail'),
      saveCollection: document.getElementById('save-collection'),
      saveTags: document.getElementById('save-tags'),
      saveNotes: document.getElementById('save-notes'),
      saveSubmitBtn: document.getElementById('save-submit-btn'),
      saveCancelBtn: document.getElementById('save-cancel-btn'),
      saveSubmitText: document.getElementById('save-submit-text'),
      saveSubmitLoading: document.getElementById('save-submit-loading'),
      saveStatus: document.getElementById('save-status'),
      saveAiEnhancements: document.getElementById('save-ai-enhancements'),
      saveAiSummary: document.getElementById('save-ai-summary'),
      saveAiTags: document.getElementById('save-ai-tags'),
      saveAiConnections: document.getElementById('save-ai-connections'),
      saveAiInsightsSection: document.getElementById('save-ai-insights-section'),
      saveAiInsightsList: document.getElementById('save-ai-insights-list'),
      saveAiInsightsStatus: document.getElementById('save-ai-insights-status'),
      saveAiInsightsMeta: document.getElementById('save-ai-insights-meta'),
      saveAiGenerateButton: document.getElementById('save-ai-generate-button'),
      saveNaturalLanguageGroup: document.getElementById('save-natural-language-group'),
      saveNaturalLanguageInput: document.getElementById('save-natural-language-input'),
      saveNaturalLanguageSuggestions: document.getElementById('save-natural-language-suggestions'),
      saveApplyNaturalLanguage: document.getElementById('save-apply-natural-language'),
      saveAiProcessingStatus: document.getElementById('save-ai-processing-status'),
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
      captureCurrentVideoLib: document.getElementById('captureCurrentVideoLib'),
      // Detail view elements
      detailViewPane: document.getElementById('detailViewPane'),
      detailViewContent: document.getElementById('detailViewContent'),
      backToLibraryBtn: document.getElementById('backToLibraryBtn'),
      // Studies elements
      studiesGrid: document.getElementById('studiesGrid'),
      studiesEmptyState: document.getElementById('studiesEmptyState'),
      studiesProcessing: document.getElementById('studiesProcessing')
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
    
    // Initialize chat components (T023)
    await this.initChatComponents();
    
    // Check if popup requested a specific tab
    const hasTargetTab = await this.checkTargetTab();
    
    // Load initial data
    await this.loadInitialData();
    
    // Check Ollama connection status
    await this.updateOllamaStatus();
    
    // Check if we're on a YouTube video page - only if no target tab was set
    if (!hasTargetTab) {
      await this.checkYouTubeContext();
    }
    
    // Restore form state AFTER YouTube context check to prevent conflicts
    // This ensures new video data loads before old form state is applied
    await this.restoreFormState().catch(err => {
      console.error('Failed to restore form state:', err);
    });
    
    console.log('Side Panel Interface initialized');
  }

  async checkYouTubeContext() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      // Don't call switchTab here - it creates infinite recursion loop
      // switchTab('save') is already called during initialization
      
      if (tab && tab.url && (tab.url.includes('youtube.com/watch?v=') || tab.url.includes('youtu.be/'))) {
        console.log('📺 YouTube video detected, loading video data');
        await this.loadCurrentVideo(tab);
      } else {
        console.log('Not on a YouTube video page, showing friendly message');
        this.videoDataLoaded = true; // Mark as loaded to prevent repeated checks
        this.showSaveNotYoutube();
      }
    } catch (error) {
      console.error('Error checking YouTube context:', error);
      this.videoDataLoaded = true;
      this.showSaveNotYoutube();
    }
  }

  async checkYouTubeContextForUrlChange() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      // Don't switch tabs, just update content
      if (tab && tab.url && (tab.url.includes('youtube.com/watch?v=') || tab.url.includes('youtu.be/'))) {
        await this.loadCurrentVideo(tab);
      } else {
        this.videoDataLoaded = true; // Mark as loaded to prevent repeated checks
        this.showSaveNotYoutube();
      }
    } catch (error) {
      console.error('Error checking YouTube context after URL change:', error);
      this.videoDataLoaded = true;
      this.showSaveNotYoutube();
    }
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
        return true; // Indicate that we switched to a specific tab
      }
      return false; // No target tab was set
    } catch (error) {
      console.error('Error checking target tab:', error);
      return false;
    }
  }

  setupEventListeners() {
    // Tab switching
    document.querySelectorAll('.sidepanel-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        this.switchTab(e.target.dataset.tab);
      });
    });

    // Listen for tab URL changes to update Save tab when navigating to/from YouTube
    // Throttle to prevent excessive logging and reloads
    let lastUrlChangeTime = 0;
    const URL_CHANGE_THROTTLE = 1000; // Only process URL changes once per second
    
    if (chrome.tabs && chrome.tabs.onUpdated) {
      chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
        // Only react if we're on the Save tab and URL actually changed
        if (this.currentTab === 'save' && changeInfo.url) {
          const now = Date.now();
          if (now - lastUrlChangeTime < URL_CHANGE_THROTTLE) {
            return; // Throttled - skip if too soon after last change
          }
          lastUrlChangeTime = now;
          
          console.log('🔄 Processing URL change, reloading video data...');
          this.videoDataLoaded = false; // Reset to allow reload
          this.videoData = null; // Clear old video data
          // Small delay to let page start loading
          setTimeout(() => {
            this.checkYouTubeContextForUrlChange();
          }, 300);
        }
      });
    }

    // Listen for tab activation (user switching between tabs)
    let lastTabActivationTime = 0;
    const TAB_ACTIVATION_THROTTLE = 500; // Only process tab switches once per 500ms
    
    if (chrome.tabs && chrome.tabs.onActivated) {
      chrome.tabs.onActivated.addListener(async (activeInfo) => {
        // Only react if we're on the Save tab
        if (this.currentTab === 'save') {
          const now = Date.now();
          if (now - lastTabActivationTime < TAB_ACTIVATION_THROTTLE) {
            return; // Skip if too soon after last activation
          }
          lastTabActivationTime = now;
          
          console.log('🔄 User switched tabs, checking for video');
          this.videoDataLoaded = false; // Reset to allow reload
          this.videoData = null; // Clear old video data
          // Small delay to ensure tab is ready
          setTimeout(() => {
            this.checkYouTubeContextForUrlChange();
          }, 300);
        }
      });
    }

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

    // Back to library button
    if (this.elements.backToLibraryBtn) {
      this.elements.backToLibraryBtn.addEventListener('click', () => {
        this.switchTab('library');
      });
    }

    // Chat functionality (requires Ollama) - T023
    if (this.elements.chatInput) {
      // T026: Enter to send (unless Shift+Enter for newline)
      this.elements.chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.handleSendChatMessage();
        }
        // Shift+Enter allows multiline input (default textarea behavior)
      });
      
      // T026: Additional keyboard shortcuts for chat input
      this.elements.chatInput.addEventListener('keydown', (e) => {
        // Escape: Clear input field
        if (e.key === 'Escape') {
          e.preventDefault();
          this.elements.chatInput.value = '';
          this.elements.chatInput.blur(); // Remove focus
        }
        
        // Ctrl+N (Cmd+N on Mac): New conversation
        if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
          e.preventDefault();
          this.handleNewChat();
        }
      });
    }
    if (this.elements.sendChatBtn) {
      this.elements.sendChatBtn.addEventListener('click', 
        () => this.handleSendChatMessage()
      );
    }
    
    // New Chat button (T025)
    const newChatBtn = document.getElementById('new-chat-btn');
    if (newChatBtn) {
      newChatBtn.addEventListener('click', () => this.handleNewChat());
    }
    
    // T026: Global keyboard shortcuts for sidepanel
    document.addEventListener('keydown', (e) => {
      // Only handle when chat tab is active
      if (this.currentTab !== 'chat') return;
      
      // Ctrl+N (Cmd+N on Mac): New conversation (global in chat tab)
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        // Only trigger if not already focused in chat input
        // (to avoid duplicate handling from input listener)
        if (document.activeElement !== this.elements.chatInput) {
          e.preventDefault();
          this.handleNewChat();
        }
      }
    });

    // Settings
    document.getElementById('settingsBtn').addEventListener('click', 
      () => this.openSettings()
    );

    // Save tab event listeners
    if (this.elements.saveSubmitBtn) {
      this.elements.saveSubmitBtn.addEventListener('click', () => this.saveCurrentVideo());
    }
    if (this.elements.saveCancelBtn) {
      this.elements.saveCancelBtn.addEventListener('click', () => this.clearSaveForm());
    }

    // Setup form state preservation
    this.setupFormStatePreservation();
    if (this.elements.saveCollection) {
      this.elements.saveCollection.addEventListener('change', (e) => {
        if (e.target.value === 'new') {
          this.createCollectionFromSave();
        } else {
          // Validate on collection change
          this.validateSaveForm();
        }
      });
    }
    
    // Add real-time validation on form field changes
    if (this.elements.saveVideoTitle) {
      // Title is read-only, but validate when set
      const titleObserver = new MutationObserver(() => this.validateSaveForm());
      titleObserver.observe(this.elements.saveVideoTitle, { childList: true, characterData: true, subtree: true });
    }
    if (this.elements.saveTags) {
      this.elements.saveTags.addEventListener('input', () => this.validateSaveForm());
    }
    if (this.elements.saveNotes) {
      this.elements.saveNotes.addEventListener('input', () => this.validateSaveForm());
    }
    if (this.elements.saveAiGenerateButton) {
      this.elements.saveAiGenerateButton.addEventListener('click', () => this.handleGenerateInsightsClick());
    }
    if (this.elements.saveNaturalLanguageInput) {
      this.elements.saveNaturalLanguageInput.addEventListener('input', () => this.handleNaturalLanguageInput());
    }
    if (this.elements.saveApplyNaturalLanguage) {
      this.elements.saveApplyNaturalLanguage.addEventListener('click', () => this.applyPromptSuggestions());
    }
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
        case 'ai-status-update':
          this.handleAIStatusUpdate(message.data);
          break;
          
        case 'ai-preview-progress':
          // Handle AI preview progress updates
          this.handleAIPreviewProgress(message.payload);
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
          
        case 'extraction-priority-1-complete':
        case 'extraction-priority-2-complete':
        case 'extraction-priority-3-complete':
        case 'update-watch-progress':
          // These messages are handled elsewhere or are informational only
          // No action needed here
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
    try {
      this.showProcessing('libraryProcessing');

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
          this.openVideoDetailView(videoId);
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
      `<span class="video-collection">📁 ${this.escapeHtml(video.collection)}</span>` : '';

    // Use videoEntryId for v3 schema, fallback to id for compatibility
    const videoId = video.videoEntryId || video.id;

    return `
      <div class="${cardClass}" data-url="${video.canonicalUrl}" data-id="${videoId}">
        ${thumbnailHtml}
        <div class="video-info">
          <div class="video-title">${this.escapeHtml(video.title)}</div>
          <div class="video-meta">
            <div>${video.channelTitle || 'Unknown Channel'}</div>
            <div>${this.formatDate(video.createdAt || video.savedAt)}</div>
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

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  formatDate(dateString) {
    // Handle missing or invalid date strings
    if (!dateString) return 'Unknown';
    
    const date = new Date(dateString);
    
    // Check for invalid date
    if (isNaN(date.getTime())) return 'Unknown';
    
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

  async updateOllamaStatus() {
    try {
      const response = await this.sendMessage({
        kind: 'check-ollama-status',
        source: 'sidepanel'
      });
      
      if (response.success) {
        // Use response.status (which contains the full AIStatusManager snapshot)
        // or fall back to response.connected
        const statusData = response.status || { 
          connected: response.connected,
          ollama: { connected: response.connected }
        };
        this.updateOllamaStatusDisplay(statusData);
      }
    } catch (error) {
      console.error('Error checking Ollama status:', error);
      // Default to disconnected
      this.updateOllamaStatusDisplay({ connected: false });
    }
  }

  updateOllamaStatusDisplay(statusData) {
    // Handle undefined or null statusData
    if (!statusData) {
      statusData = { connected: false };
    }
    
    // Extract connected status from various possible formats:
    // 1. Direct: statusData.connected
    // 2. Nested: statusData.ollama.connected  
    // 3. Legacy: statusData.ollamaAvailable
    const connected = statusData.connected || 
                     statusData.ollama?.connected || 
                     statusData.ollamaAvailable || 
                     false;
    this.ollamaStatus.connected = connected;
    
    const indicator = this.elements.aiStatusIndicator;
    const text = this.elements.aiStatusText;
    
    // Update visual indicator
    indicator.className = 'ai-status-indicator';
    
    if (connected) {
      indicator.classList.add('ai-status-indicator--connected');
      text.textContent = 'AI Features: Active';
      // Enable chat interface if AI is available
      this.enableChatInterface();
    } else {
      indicator.classList.add('ai-status-indicator--disconnected');
      text.textContent = 'AI Features: Ollama Not Connected';
    }
    
    // Update chat tab visibility and functionality based on Ollama connection
    const chatTabButton = this.elements.chatTab;
    const ollamaConnected = this.ollamaStatus.connected;

    if (ollamaConnected) {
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
      this.elements.chatStatus.textContent = 'Chat requires Ollama connection';
    }

    this.updateAIStatusBanner(null, { connected: this.ollamaStatus.connected });
    
    // Trigger validation when Ollama status changes (affects form validity)
    if (this.currentTab === 'save' && this.videoData) {
      this.validateSaveForm();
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
    
    // Hide detail view pane explicitly
    if (this.elements.detailViewPane) {
      this.elements.detailViewPane.style.display = 'none';
      this.elements.detailViewPane.classList.remove('active');
    }
    
    const targetPane = document.getElementById(`${tabName}Tab`) || 
                      document.getElementById(`${tabName}TabPane`);
    if (targetPane) {
      targetPane.classList.add('active');
    }

    this.currentTab = tabName;

    // Load tab-specific data
    switch (tabName) {
      case 'save':
        // Only check/load if we haven't already loaded video data
        if (!this.videoDataLoaded) {
          this.checkYouTubeContext();
        }
        break;
      case 'library':
        this.loadLibraryData();
        break;
      case 'collections':
        this.loadCollections();
        break;
      case 'studies':
        this.loadStudies();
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
      const searchType = this.ollamaStatus.connected ? 'ai-enhanced' : 'basic';
      
      const response = await this.sendMessage({
        kind: 'search-videos',
        payload: {
          query: query.trim(),
          searchType,
          filters: this.getActiveFilters(),
          pagination: { page: 1, limit: 20 }
        },
        source: 'sidepanel',
        aiEnabled: this.ollamaStatus.connected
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
          src="${video.thumbnailUrl}" 
          alt="${video.title}" 
          class="yt-shelf-search-result-thumbnail"
          onerror="this.style.display='none'"
        >
        <div class="yt-shelf-search-result-content">
          <div class="yt-shelf-search-result-title">${this.escapeHtml(video.title)}</div>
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
        kind: 'get-collections',
        source: 'sidepanel'
      });

      if (response && response.success) {
        this.collections = response.collections || [];
        this.displayCollections();
        this.updateCollectionFilter();
      } else {
        this.collections = [];
        this.displayCollections();
      }
    } catch (error) {
      console.error('❌ Collection loading failed:', error.message);
      this.collections = [];
      this.displayCollections();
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
        channelTitle: videoData?.channelTitle || 'Unknown Channel',
        description: videoData?.description || '',
        thumbnailUrl: videoData?.thumbnailUrl || ''
      };
      
      // Save video
      const saveData = {
        video: videoInfo,
        collection: 'watch-later',
        tags: [],
        notes: '',
        savedAt: new Date().toISOString(),
        requestAI: this.ollamaStatus.connected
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
        aiEnabled: this.ollamaStatus.connected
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
    const chatInterface = document.getElementById('chat-tab');
    if (chatInterface) {
      chatInterface.style.display = 'flex';
    }
  }

  initChatSession() {
    if (!this.ollamaStatus.connected) {
      console.log('⚠️ Chat unavailable: Ollama not connected');
      return;
    }
    
    // Initialize chat with welcome message if empty
    if (this.elements.chatMessages && this.elements.chatMessages.children.length === 0) {
      // Show welcome message (skip synthetic rendering, just add HTML)
      const welcomeCard = document.getElementById('chatWelcome');
      if (welcomeCard) {
        welcomeCard.style.display = 'block';
      }
    }
    
    // Enable input
    this.setInputState(true);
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

    let statusChanged = false;

    if (ollama.connected !== undefined) {
      if (this.ollamaStatus.connected !== !!ollama.connected) {
        this.ollamaStatus.connected = !!ollama.connected;
        statusChanged = true;
      }
      if (ollama.message) {
        this.ollamaStatus.message = ollama.message;
      }
    } else if (ollama.message) {
      this.ollamaStatus.message = ollama.message;
    }

    if (statusChanged) {
      this.updateOllamaStatusDisplay({
        connected: this.ollamaStatus.connected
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

  // ==================== STUDIES FUNCTIONALITY (T038-T039) ====================

  /**
   * Load all studies from the database and render study cards
   * Called when switching to Studies tab
   */
  async loadStudies() {
    try {
      this.showProcessing('studiesProcessing');
      const grid = this.elements.studiesGrid;
      const emptyState = this.elements.studiesEmptyState;

      if (!grid || !emptyState) {
        console.error('Studies UI elements not found');
        return;
      }

      // Get all studies sorted by lastModified DESC
      const studies = await this.studyRepository.getAll();

      // Show/hide empty state
      if (studies.length === 0) {
        grid.style.display = 'none';
        emptyState.style.display = 'block';
        this.hideProcessing('studiesProcessing');
        return;
      }

      grid.style.display = 'grid';
      emptyState.style.display = 'none';

      // Render study cards
      grid.innerHTML = studies.map(study => this.createStudyCard(study)).join('');

      // Add click handlers
      this.addStudyCardHandlers(grid);

      this.hideProcessing('studiesProcessing');
    } catch (error) {
      console.error('❌ Error loading studies:', error);
      this.hideProcessing('studiesProcessing');
      this.showError('Failed to load studies: ' + error.message);
    }
  }

  /**
   * Create HTML for a study card
   * @param {Object} study - Study object from repository
   * @returns {string} HTML string
   */
  createStudyCard(study) {
    const excerpt = this.extractExcerpt(study.content);
    const sourceCount = study.sourceVideoIds?.length || 0;
    const lastModified = this.formatDate(study.lastModified);

    return `
      <div class="study-card" data-study-id="${study.studyId}">
        <div class="study-card-header">
          <div class="study-card-title">${this.escapeHtml(study.title)}</div>
          <div class="study-card-version">v${study.version}</div>
        </div>
        <div class="study-card-excerpt">${this.escapeHtml(excerpt)}</div>
        <div class="study-card-meta">
          <div class="study-card-meta-item">
            <span>📹</span>
            <span>${sourceCount} source${sourceCount !== 1 ? 's' : ''}</span>
          </div>
          <div class="study-card-meta-item">
            <span>🕒</span>
            <span>${lastModified}</span>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Extract first ~100 chars from markdown content as excerpt
   * @param {string} content - Markdown content
   * @returns {string} Plain text excerpt
   */
  extractExcerpt(content) {
    if (!content) return 'No content available';

    // Remove markdown headers, links, etc.
    const plainText = content
      .replace(/^#+\s+/gm, '') // Remove headers
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Remove links
      .replace(/[*_~`]/g, '') // Remove formatting
      .replace(/\n+/g, ' ') // Replace newlines with spaces
      .trim();

    // Return first 100 chars
    return plainText.length > 100 
      ? plainText.substring(0, 100) + '...' 
      : plainText;
  }

  /**
   * Add click handlers to study cards to open study in new tab
   * @param {HTMLElement} container - Grid container element
   */
  addStudyCardHandlers(container) {
    container.querySelectorAll('.study-card').forEach(card => {
      card.addEventListener('click', () => {
        const studyId = card.dataset.studyId;
        if (studyId) {
          this.openStudyInNewTab(studyId);
        }
      });
    });
  }

  /**
   * Open study viewer in a new browser tab
   * @param {string} studyId - Study UUID
   */
  openStudyInNewTab(studyId) {
    // Create URL for study viewer page
    const studyViewerUrl = chrome.runtime.getURL(`study-viewer.html?id=${studyId}`);
    
    // Open in new tab
    chrome.tabs.create({ url: studyViewerUrl });
    
    console.log('📖 Opened study in new tab:', studyId);
  }

  // ==================== CHAT FUNCTIONALITY (T023) ====================

  /**
   * Initialize chat components (ChatService, ChatUI, ConversationManager)
   * Called during sidepanel initialization
   */
  async initChatComponents() {
    try {
      // Initialize ConversationManager
      this.conversationManager = new ConversationManager();
      
      // Initialize ChatUI
      this.chatUI = new ChatUI({
        messagesContainer: this.elements.chatMessages,
        progressContainer: document.getElementById('chat-progress'),
        onSourceClick: (source) => this.handleSourceClick(source),
        onCopyMessage: (messageId) => console.log('Message copied:', messageId),
        onRegenerateMessage: (messageId) => this.handleRegenerateMessage(messageId)
      });
      
      // Initialize ChatService (will check Ollama availability internally)
      this.chatService = new ChatService({
        conversationManager: this.conversationManager,
        debug: true // Enable debug logging
      });
      
      console.log('✅ Chat components initialized');
    } catch (error) {
      console.error('❌ Failed to initialize chat components:', error);
    }
  }

  /**
   * Handle send button click - T023
   * Orchestrates the full RAG pipeline with progress callbacks
   */
  async handleSendChatMessage() {
    if (!this.chatService || !this.chatUI) {
      console.error('Chat components not initialized');
      return;
    }
    
    const input = this.elements.chatInput;
    const question = input.value.trim();
    
    // Validation: Prevent empty or overly long questions (T024)
    if (!question) return;
    
    if (question.length > 1000) {
      this.chatUI.showError('ValidationError', 'Question is too long (max 1000 characters)');
      return;
    }
    
    // Clear input immediately
    input.value = '';
    
    // Render user message
    this.chatUI.renderUserMessage(question);
    
    // Prepare streaming controller
    let streamingController = null;
    
    try {
      // Disable input during processing
      this.setInputState(false);
      
      // Start AI message streaming
      streamingController = this.chatUI.renderAIMessageStreaming();
      
      // Call ChatService with progress callbacks
      const response = await this.chatService.askQuestion(question, {
        sessionId: this.currentChatSessionId,
        
        // Progress callback: Update progress indicator
        onProgress: (phase) => {
          console.log('📍 Progress phase:', phase);
          this.chatUI.showProgressIndicator(phase);
        },
        
        // Stream chunk callback: Append tokens as they arrive
        onStreamChunk: (chunk) => {
          if (streamingController) {
            streamingController.appendChunk(chunk);
          }
        }
      });
      
      // Hide progress indicator
      this.chatUI.hideProgressIndicator();
      
      // Finalize message with sources
      if (streamingController) {
        streamingController.finish(response.sources);
      }
      
      // Update session ID for follow-ups
      this.currentChatSessionId = response.sessionId;
      
      console.log('✅ Chat response complete:', response.metadata);
      
    } catch (error) {
      console.error('❌ Chat error:', error);
      
      // Hide progress indicator
      this.chatUI.hideProgressIndicator();
      
      // Show error with action handlers (T024)
      if (streamingController) {
        streamingController.showError(this.formatChatError(error));
      } else {
        // Show standalone error message with retry/navigation handlers
        this.chatUI.showError(error.name, this.formatChatError(error), {
          onRetry: async () => {
            console.log('🔄 Retrying connection...');
            await this.updateOllamaStatus();
            if (this.ollamaStatus.connected) {
              // Retry the question
              this.elements.chatInput.value = question;
              await this.handleSendChatMessage();
            }
          },
          onNavigateLibrary: () => {
            console.log('📚 Navigating to Library tab');
            this.switchTab('library');
          },
          onRegenerate: async () => {
            console.log('🔄 Regenerating answer...');
            this.elements.chatInput.value = question;
            await this.handleSendChatMessage();
          }
        });
      }
      
    } finally {
      // Re-enable input
      this.setInputState(true);
    }
  }

  /**
   * Handle source card click - Show video in overlay modal
   */
  async handleSourceClick(source) {
    console.log('📖 Opening source preview:', source);
    
    try {
      // Get full video entry from repository
      const { VideoEntryRepository } = await import('./models/VideoEntryRepository.js');
      const videoRepo = new VideoEntryRepository();
      const video = await videoRepo.findByYoutubeId(source.videoId);
      
      if (!video) {
        console.error('Video not found:', source.videoId);
        return;
      }
      
      // Show video in overlay modal (stays in chat context)
      this.showVideoOverlay(video);
      
    } catch (error) {
      console.error('Failed to open source preview:', error);
    }
  }

  /**
   * Show video details in an overlay modal (doesn't navigate away from chat)
   */
  async showVideoOverlay(video) {
    // Create overlay backdrop
    const overlay = document.createElement('div');
    overlay.className = 'video-overlay';
    overlay.innerHTML = `
      <div class="video-overlay__backdrop"></div>
      <div class="video-overlay__content">
        <div class="video-overlay__header">
          <h3>Video Details</h3>
          <button class="video-overlay__close" aria-label="Close">&times;</button>
        </div>
        <div class="video-overlay__body" id="videoOverlayBody">
          <!-- Content will be inserted here -->
        </div>
      </div>
    `;

    // Add to DOM
    document.body.appendChild(overlay);

    // Render video detail into the overlay body
    const bodyElement = overlay.querySelector('#videoOverlayBody');
    bodyElement.innerHTML = await this.renderVideoDetailHTML(video);

    // Close handlers
    const closeOverlay = () => {
      overlay.classList.remove('active');
      setTimeout(() => overlay.remove(), 200);
    };

    overlay.querySelector('.video-overlay__close').addEventListener('click', closeOverlay);
    overlay.querySelector('.video-overlay__backdrop').addEventListener('click', closeOverlay);

    // Show with animation
    requestAnimationFrame(() => {
      overlay.classList.add('active');
    });

    // Escape key to close
    const escapeHandler = (e) => {
      if (e.key === 'Escape') {
        closeOverlay();
        document.removeEventListener('keydown', escapeHandler);
      }
    };
    document.addEventListener('keydown', escapeHandler);
  }

  /**
   * Render video detail HTML (extracted from renderVideoDetail for reuse)
   */
  async renderVideoDetailHTML(video) {
    const thumbnail = video.thumbnailUrl || video.thumbnail || '';
    const thumbnailHtml = thumbnail 
      ? `<img src="${thumbnail}" alt="${this.escapeHtml(video.title)}" class="detail-thumbnail">`
      : `<div class="detail-thumbnail" style="display: flex; align-items: center; justify-content: center; font-size: 64px;">📹</div>`;

    const duration = this.formatDuration(video.durationSeconds || video.duration);
    const publishedDate = video.publishedAt || video.publishDate 
      ? new Date(video.publishedAt || video.publishDate).toLocaleDateString() 
      : 'Unknown';

    let html = `
      <div class="detail-hero">
        ${thumbnailHtml}
        <div class="detail-title">${this.escapeHtml(video.title)}</div>
        <div class="detail-channel">${this.escapeHtml(video.channelTitle || video.channel || 'Unknown Channel')}</div>
      </div>

      <div class="detail-actions" style="margin: 16px 0;">
        <button class="yt-shelf-btn yt-shelf-btn--primary" onclick="window.open('${video.canonicalUrl || video.url}', '_blank')">
          ▶️ Watch on YouTube
        </button>
      </div>

      <div class="detail-metadata">
        <div class="detail-meta-grid">
          <div class="detail-meta-item">
            <div class="detail-meta-label">Duration</div>
            <div class="detail-meta-value">${duration}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Published</div>
            <div class="detail-meta-value">${publishedDate}</div>
          </div>
        </div>
      </div>
    `;

    // AI Summary
    if (video.aiInsights?.summary || video.summary) {
      const summary = video.aiInsights?.summary || video.summary;
      const formattedSummary = this.escapeHtml(summary).replace(/\n/g, '<br>');
      html += `
        <div class="detail-section">
          <div class="detail-section-title">🤖 AI Summary</div>
          <div class="detail-summary">${formattedSummary}</div>
        </div>
      `;
    }

    // Description
    if (video.description) {
      const formattedDescription = this.escapeHtml(video.description).replace(/\n/g, '<br>');
      html += `
        <div class="detail-section">
          <div class="detail-section-title">📝 Description</div>
          <div class="detail-description">${formattedDescription}</div>
        </div>
      `;
    }

    // Category
    if (video.aiInsights?.suggestedCategoryId || video.categoryId) {
      const categoryId = video.aiInsights?.suggestedCategoryId || video.categoryId;
      try {
        const categoryRepo = this.getCategoryRepository();
        if (categoryRepo) {
          const category = await categoryRepo.findById(categoryId);
          if (category) {
            html += `
              <div class="detail-section">
                <div class="detail-section-title">📂 Category</div>
                <div class="detail-tags"><span class="detail-tag">${this.escapeHtml(category.name)}</span></div>
              </div>
            `;
          }
        }
      } catch (error) {
        console.error('Failed to load category:', error);
      }
    }

    // Tags
    if (video.aiInsights?.suggestedTagIds && video.aiInsights.suggestedTagIds.length > 0) {
      try {
        const tagRepo = this.getTagRepository();
        if (tagRepo) {
          const tagPromises = video.aiInsights.suggestedTagIds.map(tagId => 
            tagRepo.findById(tagId).catch(() => null)
          );
          const tags = await Promise.all(tagPromises);
          const tagNames = tags.filter(Boolean).map(t => t.name);
          
          if (tagNames.length > 0) {
            const tagBadges = tagNames
              .map(name => `<span class="detail-tag">${this.escapeHtml(name)}</span>`)
              .join('');
            html += `
              <div class="detail-section">
                <div class="detail-section-title">🏷️ Tags</div>
                <div class="detail-tags">${tagBadges}</div>
              </div>
            `;
          }
        }
      } catch (error) {
        console.error('Failed to load tags:', error);
      }
    }

    // Personal Notes
    const notes = video.userInputs?.notes || video.notes;
    if (notes) {
      html += `
        <div class="detail-section">
          <div class="detail-section-title">📓 Personal Notes</div>
          <div class="detail-notes">${this.escapeHtml(notes)}</div>
        </div>
      `;
    }

    return html;
  }

  /**
   * Handle regenerate message - T025
   */
  async handleRegenerateMessage(messageId) {
    console.log('🔄 Regenerating message:', messageId);
    
    let streamingController = null;
    
    try {
      // Disable input
      this.setInputState(false);
      
      // Start new streaming message
      streamingController = this.chatUI.renderAIMessageStreaming();
      
      // Call ChatService.regenerateAnswer
      const response = await this.chatService.regenerateAnswer(messageId, {
        onProgress: (phase) => {
          this.chatUI.showProgressIndicator(phase);
        },
        onStreamChunk: (chunk) => {
          streamingController.appendChunk(chunk);
        }
      });
      
      // Hide progress
      this.chatUI.hideProgressIndicator();
      
      // Finalize with sources
      streamingController.finish(response.sources);
      
      console.log('✅ Regenerated answer complete');
      
    } catch (error) {
      console.error('❌ Regenerate error:', error);
      this.chatUI.hideProgressIndicator();
      
      // Show error with action handlers (T024)
      if (streamingController) {
        streamingController.showError(this.formatChatError(error));
      } else {
        this.chatUI.showError(error.name, this.formatChatError(error), {
          onRetry: async () => {
            console.log('🔄 Retrying regenerate...');
            await this.updateOllamaStatus();
            if (this.ollamaStatus.connected) {
              await this.handleRegenerateMessage(messageId);
            }
          },
          onNavigateLibrary: () => {
            this.switchTab('library');
          },
          onRegenerate: async () => {
            await this.handleRegenerateMessage(messageId);
          }
        });
      }
    } finally {
      this.setInputState(true);
    }
  }

  /**
   * Handle New Chat button - T025
   * Archives current conversation and starts fresh
   */
  async handleNewChat() {
    // Check if current conversation has messages
    if (this.currentChatSessionId) {
      const conversation = await this.conversationManager.getConversation(this.currentChatSessionId);
      
      if (conversation && conversation.messageCount > 0) {
        // Confirm with user
        const confirmed = confirm('Start a new chat? Your current conversation will be saved.');
        if (!confirmed) return;
      }
    }
    
    try {
      // Start new conversation
      const newSessionId = await this.chatService.startNewConversation();
      
      // Update UI
      this.currentChatSessionId = newSessionId;
      
      // Clear messages
      this.chatUI.clearMessages();
      
      // Reset input
      if (this.elements.chatInput) {
        this.elements.chatInput.value = '';
      }
      
      console.log('✅ Started new chat:', newSessionId);
      
    } catch (error) {
      console.error('❌ Failed to start new chat:', error);
    }
  }

  /**
   * Format error message for display
   */
  formatChatError(error) {
    const errorMessages = {
      OllamaOfflineError: 'Ollama is not running. Please start Ollama to use the chat feature.',
      NoVideosError: 'No videos in your library yet. Save some videos first!',
      NoMatchesError: 'No relevant videos found for your question. Try rephrasing or adding more videos.',
      StreamingError: 'The response was interrupted. Please try again.',
      TranscriptNotAvailableError: 'Some videos don\'t have transcripts available. Using summaries instead.',
      ValidationError: error.message || 'Invalid input. Please check and try again.',
      NotFoundError: 'The requested message was not found.',
      InvalidMessageError: 'Cannot perform this action on the selected message.'
    };
    
    return errorMessages[error.name] || error.message || 'An unexpected error occurred.';
  }

  /**
   * Handle TranscriptNotAvailableError with graceful fallback (T024)
   * Logs warning and continues with summary-only search
   * @param {Error} error - TranscriptNotAvailableError instance
   */
  handleTranscriptNotAvailable(error) {
    console.warn('⚠️ Transcript not available, falling back to summary-only search:', error.message);
    
    // Show non-blocking warning toast (optional - graceful degradation)
    // The RAG service should automatically exclude unavailable transcripts
    // and continue with available summaries, so no user action needed
    
    // Could display a subtle info message if desired:
    // this.showInfoToast('Using video summaries (transcripts not available)');
  }

  /**
   * Set input state (enabled/disabled)
   */
  setInputState(enabled) {
    if (this.elements.chatInput) {
      this.elements.chatInput.disabled = !enabled;
    }
    if (this.elements.sendChatBtn) {
      this.elements.sendChatBtn.disabled = !enabled;
    }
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

  // ==================== SAVE TAB FUNCTIONALITY ====================

  /**
   * T026: Load current video with priority-based extraction
   * Progressive UI updates: Priority 1 (header) → Priority 2 (description + save button) → Priority 3 (stats)
   */
  async loadCurrentVideo(tab) {
    // Prevent infinite loop - only load if not already loading
    if (this._isLoadingVideo) {
      console.warn('⚠️ Video load already in progress, skipping duplicate call');
      return;
    }
    
    this._isLoadingVideo = true;
    
    try {
      // Extract video ID from URL
      const url = new URL(tab.url);
      const videoId = url.searchParams.get('v');

      if (!videoId) {
        this.showSaveNotYoutube();
        return;
      }

      // T027: Start performance tracking
      this.performanceLogger.mark('extractionStart');
      this.performanceLogger.mark('priority1Start');

      // T026: Set up progressive extraction listeners BEFORE triggering extraction
      this._setupProgressiveExtractionListeners(videoId);

      // T026: Trigger extraction with priority callbacks (content.js will send progressive messages)
      try {
        // Ensure content script is loaded
        await this.ensureContentScriptLoaded(tab.id);

        // Wait for YouTube to inject player response data
        // This delay is critical after fresh content script injection
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Retry logic to wait for debounce completion (500ms delay in content.js)
        // Exponential backoff: 500ms, 1000ms, 1500ms (total 3000ms max wait)
        const maxRetries = 3;
        const retryDelays = [500, 1000, 1500]; // Matches NAVIGATION_DEBOUNCE_MS + buffers
        let lastError = null;

        for (let attempt = 0; attempt < maxRetries; attempt++) {
          try {
            // Request complete extraction (callbacks will fire progressively)
            // NOTE: Transcript/chapters extracted later during save flow to avoid auto-opening transcript panel
            const response = await chrome.tabs.sendMessage(tab.id, {
              kind: 'extract-video-metadata',
              payload: { 
                timestamp: new Date().toISOString(),
                includeTranscript: false,
                includeChapters: false
              }
            });

            if (!response || !response.success) {
              lastError = response?.error || 'Extraction failed';
              console.warn(`⚠️ Content script extraction failed (attempt ${attempt + 1}/${maxRetries}):`, lastError);
              
              // If not last attempt, wait and retry
              if (attempt < maxRetries - 1) {
                console.log(`⏱️ Retrying in ${retryDelays[attempt]}ms...`);
                await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]));
                continue;
              }
              throw new Error(lastError);
            }

            // Final validation: ensure all metadata is present (callbacks should have populated it)
            if (!this.videoData || !this.videoData.title) {
              lastError = 'Extraction returned no data';
              console.warn(`⚠️ No video data after extraction (attempt ${attempt + 1}/${maxRetries})`);
              
              // If not last attempt, wait and retry (debounce may still be in progress)
              if (attempt < maxRetries - 1) {
                console.log(`⏱️ Retrying in ${retryDelays[attempt]}ms (waiting for debounce)...`);
                await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]));
                continue;
              }
              throw new Error(lastError);
            }

            // Success! Break out of retry loop
            console.log(`✅ Video data loaded (attempt ${attempt + 1}):`, this.videoData.title?.substring(0, 50));
            break;

          } catch (error) {
            lastError = error.message;
            
            // If not last attempt, wait and retry
            if (attempt < maxRetries - 1) {
              console.log(`⏱️ Retrying in ${retryDelays[attempt]}ms...`);
              await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]));
              continue;
            }
            
            // Last attempt failed, rethrow
            throw error;
          }
        }

        this.videoDataLoaded = true;

      } catch (error) {
        console.error('❌ Failed to extract video metadata:', error);
        this.showSaveNotYoutube();
        return;
      }

    } catch (error) {
      console.error('❌ Video loading failed:', error.message);
      this.videoDataLoaded = true;
      this.showSaveNotYoutube();
    } finally {
      this._isLoadingVideo = false;
    }
  }

  /**
   * T026: Set up listeners for progressive extraction updates
   * Listens for priority-1/2/3-complete messages from content script
   * @param {string} videoId - Expected video ID for validation
   */
  _setupProgressiveExtractionListeners(videoId) {
    // Remove any existing listener to avoid duplicates
    if (this._progressiveMessageListener) {
      chrome.runtime.onMessage.removeListener(this._progressiveMessageListener);
    }

    // T026: Create listener for progressive extraction messages
    this._progressiveMessageListener = (message, sender, sendResponse) => {
      // Validate message is for current video
      if (!message.payload?.data || message.payload.data.youtubeId !== videoId) {
        return; // Ignore messages for different videos
      }

      // T026: Handle Priority 1 completion
      if (message.kind === 'extraction-priority-1-complete') {
        console.log('📩 Received Priority 1 data');
        
        // T027: Measure Priority 1 completion
        this.performanceLogger.mark('priority1End');
        this.performanceLogger.measure('Priority 1', 'priority1Start', 'priority1End');

        // T026: Update videoData with Priority 1 fields
        this.videoData = {
          ...this.videoData,
          youtubeId: message.payload.data.youtubeId,
          title: message.payload.data.title,
          channelTitle: message.payload.data.channelTitle,
          thumbnailUrl: message.payload.data.thumbnailUrl,
          extractionMethod: message.payload.data.extractionMethod,
          extractedAt: message.payload.timestamp,
          // Build canonicalUrl from youtubeId for validation
          canonicalUrl: `https://www.youtube.com/watch?v=${message.payload.data.youtubeId}`
        };

        // T026: Update UI with Priority 1 immediately (header visible, form interactive)
        this.displayVideoHeaderInSaveForm();
        this.showSaveForm();

        // T027: Start Priority 2 tracking
        this.performanceLogger.mark('priority2Start');
      }

      // T026: Handle Priority 2 completion
      else if (message.kind === 'extraction-priority-2-complete') {
        console.log('📩 Received Priority 2 data');
        
        // T027: Measure Priority 2 completion
        this.performanceLogger.mark('priority2End');
        this.performanceLogger.measure('Priority 2', 'priority2Start', 'priority2End');

        // T026: Merge Priority 2 fields (includes Priority 1 + 2)
        this.videoData = {
          ...this.videoData,
          ...message.payload.data
        };

        // T026: Update UI with description and enable save button (T030)
        this.displayVideoDescriptionInSaveForm();
        this.enableSaveButton();

        // T027: Start Priority 3 tracking
        this.performanceLogger.mark('priority3Start');
      }

      // T026: Handle Priority 3 completion
      else if (message.kind === 'extraction-priority-3-complete') {
        console.log('📩 Received Priority 3 data');
        
        // T027: Measure Priority 3 completion
        this.performanceLogger.mark('priority3End');
        this.performanceLogger.measure('Priority 3', 'priority3Start', 'priority3End');

        // T026: Merge Priority 3 fields (includes all priorities)
        this.videoData = {
          ...this.videoData,
          ...message.payload.data,
          // Ensure backward compatibility fields exist
          id: message.payload.data.youtubeId
        };

        // T026: Update UI with stats section
        this.displayVideoStatsInSaveForm();

        // T027: Measure total extraction time
        this.performanceLogger.mark('extractionEnd');
        this.performanceLogger.measure('Total Extraction', 'extractionStart', 'extractionEnd');
      }
    };

    // Register the listener
    chrome.runtime.onMessage.addListener(this._progressiveMessageListener);
  }

  /**
   * T026: Ensure content script is loaded on the tab
   * Helper method to inject content script if not already loaded
   * @param {number} tabId - Chrome tab ID
   */
  async ensureContentScriptLoaded(tabId) {
    try {
      // Try sending a ping message to check if content script is loaded
      await chrome.tabs.sendMessage(tabId, { kind: 'ping' });
      console.log('✅ Content script already loaded');
    } catch (error) {
      // Content script not loaded, inject it
      if (error.message.includes('Could not establish connection') || 
          error.message.includes('Receiving end does not exist')) {
        console.log('🔄 Content script not loaded, injecting...');
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content.js']
        });
        console.log('✅ Content script injected, waiting for YouTube player response...');
        await new Promise(resolve => setTimeout(resolve, 1500));
      } else {
        throw error;
      }
    }
  }

  /**
   * T026: Clean extraction method - get video metadata from tab with retry logic
   * @param {number} tabId - Chrome tab ID
   * @param {string} videoId - YouTube video ID
   * @returns {Promise<Object>} Video metadata
   */
  async getVideoDataFromTab(tabId, videoId) {
    try {
      // Ensure content script is loaded
      await this.ensureContentScriptLoaded(tabId);

      // Wait for page to stabilize
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Request complete extraction (Priority 1+2+3)
      // NOTE: Transcript/chapters extracted later during save flow to avoid auto-opening transcript panel
      const response = await chrome.tabs.sendMessage(tabId, {
        kind: 'extract-video-metadata',
        payload: { 
          timestamp: new Date().toISOString(),
          includeTranscript: false,
          includeChapters: false
        }
      });

      if (response && response.success && response.data) {
        const metadata = response.data;
        console.log('✅ Got metadata from content script:', {
          title: metadata.title?.substring(0, 50),
          channel: metadata.channelTitle,
          publishedAt: metadata.publishedAt
        });
        
        return metadata;
      } else {
        console.warn('⚠️ Content script extraction failed:', response?.error);
        throw new Error(response?.error || 'Extraction failed');
      }
    } catch (error) {
      console.error('❌ Error getting video data from tab:', error);
      throw error;
    }
  }

  showSaveNotYoutube() {
    if (this.elements.saveNotYoutube) {
      this.elements.saveNotYoutube.style.display = 'block';
    }
    if (this.elements.saveVideoForm) {
      this.elements.saveVideoForm.style.display = 'none';
    }
  }

  showSaveForm() {
    if (this.elements.saveNotYoutube) {
      this.elements.saveNotYoutube.style.display = 'none';
    }
    if (this.elements.saveVideoForm) {
      this.elements.saveVideoForm.style.display = 'block';
    }
  }

  /**
   * T026: Display Priority 1 fields (header: title, channel, thumbnail)
   * Called immediately after Priority 1 extraction completes
   */
  async displayVideoHeaderInSaveForm() {
    if (!this.videoData) return;

    if (this.elements.saveVideoTitle) {
      this.elements.saveVideoTitle.textContent = this.videoData.title;
    }
    if (this.elements.saveVideoChannel) {
      this.elements.saveVideoChannel.textContent = this.videoData.channelTitle;
    }
    if (this.elements.saveVideoThumbnail && this.videoData.thumbnailUrl) {
      this.elements.saveVideoThumbnail.src = this.videoData.thumbnailUrl;
      this.elements.saveVideoThumbnail.style.display = 'block';
    } else if (this.elements.saveVideoThumbnail) {
      this.elements.saveVideoThumbnail.style.display = 'none';
    }

    // Populate collections dropdown (UI setup, not dependent on metadata)
    await this.populateSaveCollections();
  }

  /**
   * T026: Display Priority 2 fields (description section)
   * Called after Priority 2 extraction completes
   */
  async displayVideoDescriptionInSaveForm() {
    if (!this.videoData) return;

    // Description is available in form fields, populated via this.videoData
    // Trigger initial validation after Priority 2 complete
    this.validateSaveForm();
  }

  /**
   * T026: Display Priority 3 fields (stats section)
   * Called after Priority 3 extraction completes
   */
  async displayVideoStatsInSaveForm() {
    if (!this.videoData) return;

    // Update AI features based on Ollama connection status
    this.setupAIEnhancementsForSave();

    // Load existing AI insights if video was already saved
    await this.loadExistingAIInsights();
  }

  /**
   * T030: Enable save button after Priority 2 extraction completes
   * Priority 2 ensures we have description, duration, and other critical metadata
   */
  enableSaveButton() {
    if (this.elements.saveSubmitBtn) {
      this.elements.saveSubmitBtn.disabled = false;
      console.log('✅ Save button enabled (Priority 2 complete)');
    }
  }

  /**
   * DEPRECATED: Replaced by progressive display methods (displayVideoHeaderInSaveForm, etc.)
   * Kept for backward compatibility during transition
   */
  async displayVideoInSaveForm() {
    if (!this.videoData) return;

    if (this.elements.saveVideoTitle) {
      this.elements.saveVideoTitle.textContent = this.videoData.title;
    }
    if (this.elements.saveVideoChannel) {
      this.elements.saveVideoChannel.textContent = this.videoData.channelTitle;
    }
    if (this.elements.saveVideoThumbnail && this.videoData.thumbnailUrl) {
      this.elements.saveVideoThumbnail.src = this.videoData.thumbnailUrl;
      this.elements.saveVideoThumbnail.style.display = 'block';
    } else if (this.elements.saveVideoThumbnail) {
      this.elements.saveVideoThumbnail.style.display = 'none';
    }

    // Update AI features based on Ollama connection
    this.setupAIEnhancementsForSave();

    // Populate collections dropdown
    await this.populateSaveCollections();

    // Load existing AI insights if video was already saved (this will set appropriate status)
    await this.loadExistingAIInsights();
    
    // Trigger initial validation after form is populated
    this.validateSaveForm();
  }

  async populateSaveCollections() {
    const select = this.elements.saveCollection;
    if (!select) return;

    select.innerHTML = '';

    this.collections.forEach(collection => {
      const option = document.createElement('option');
      const collectionId = collection.id || collection.collectionId;
      option.value = collectionId;
      option.textContent = collection.name;
      select.appendChild(option);
    });

    // Add "Create New" option
    const newOption = document.createElement('option');
    newOption.value = 'new';
    newOption.textContent = '➕ Create New Collection...';
    select.appendChild(newOption);
  }

  setupAIEnhancementsForSave() {
    const aiReady = this.ollamaStatus.connected;

    // Show/hide AI sections
    const aiSections = [
      this.elements.saveAiEnhancements,
      this.elements.saveAiInsightsSection,
      this.elements.saveNaturalLanguageGroup
    ];

    aiSections.forEach(section => {
      if (section) {
        if (aiReady) {
          section.classList.remove('yt-shelf-hidden');
        } else {
          section.classList.add('yt-shelf-hidden');
        }
      }
    });

    // Update button states only (no status messages)
    if (aiReady) {
      this.updateAIControlsStateForSave();
    }
  }

  updateAIControlsStateForSave() {
    const aiReady = this.ollamaStatus.connected;

    if (this.elements.saveAiGenerateButton) {
      const disabled = this.aiProcessing || !this.ollamaStatus.connected;
      this.elements.saveAiGenerateButton.disabled = disabled;
      this.elements.saveAiGenerateButton.title = disabled && !this.ollamaStatus.connected
        ? 'AI offline. Start Ollama to enable insights.'
        : 'Generate AI insights';
    }

    // Don't update status messages here - they're managed by loadExistingAIInsights
    // This prevents flickering when AI status updates come in
  }

  handleGenerateInsightsClick() {
    if (!this.ollamaStatus.connected) {
      this.showAIProcessingStateForSave('offline', 'AI offline. Start Ollama to enable insights.');
      return;
    }

    if (!this.currentVideoEntryId) {
      this.showAIProcessingStateForSave('error', 'Save this video first to generate insights.');
      return;
    }

    const preferences = this.getSelectedAIPreferences();
    this.triggerAIProcessing(this.currentVideoEntryId, preferences, this.naturalLanguageValue);
  }

  getSelectedAIPreferences() {
    return {
      generateSummary: this.elements.saveAiSummary?.checked !== false,
      generateTags: this.elements.saveAiTags?.checked || false,
      findConnections: this.elements.saveAiConnections?.checked || false
    };
  }

  async triggerAIProcessing(videoEntryId, aiPreferences = {}, naturalInput = '') {
    if (!videoEntryId) return;
    if (!this.ollamaStatus.connected) {
      this.showAIProcessingStateForSave('offline', 'AI offline. Insights will generate once Ollama is running.');
      return;
    }

    if (this.aiProcessing) return;
    this.aiProcessing = true;
    this.setGenerateButtonStateForSave(true);
    this.showAIProcessingStateForSave('processing', 'Analyzing video with AI...');

    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'generate-insights',
        payload: {
          videoId: videoEntryId,
          options: {
            generateInsights: aiPreferences.generateSummary !== false,
            discoverConnections: !!aiPreferences.findConnections,
            userContext: {
              naturalInput: naturalInput || this.naturalLanguageValue,
              requestedTags: !!aiPreferences.generateTags
            }
          }
        },
        requestId: `sidepanel-ai-${Date.now()}`,
        source: 'sidepanel',
        aiEnabled: this.ollamaStatus.connected
      });

      if (response?.success && response.insights) {
        this.showAIInsightsForSave(response.insights);
      } else {
        throw new Error(response?.error || 'AI insights unavailable');
      }
    } catch (error) {
      console.error('AI processing failed:', error);
      const offline = /unavailable|offline|connect/i.test(error.message || '');
      this.showAIProcessingStateForSave(
        offline ? 'offline' : 'error',
        offline ? 'AI offline. Insights will generate once Ollama is running.' : 'AI processing failed. Try again later.'
      );
    } finally {
      this.aiProcessing = false;
      this.setGenerateButtonStateForSave(false);
    }
  }

  setGenerateButtonStateForSave(forceDisabled) {
    if (!this.elements.saveAiGenerateButton) return;
    const disabled = forceDisabled || !this.ollamaStatus.connected;
    this.elements.saveAiGenerateButton.disabled = disabled;
    this.elements.saveAiGenerateButton.title = disabled && !this.ollamaStatus.connected
      ? 'AI offline. Start Ollama to enable insights.'
      : 'Generate AI insights';
  }

  showAIProcessingStateForSave(state, message) {
    const activeStates = ['processing', 'queued', 'pending'];
    this.aiProcessing = activeStates.includes(state);

    if (this.elements.saveAiInsightsStatus) {
      this.elements.saveAiInsightsStatus.textContent = message;
    }

    this.updateAIIndicatorForSave(state, message);
    this.setGenerateButtonStateForSave(this.aiProcessing);
  }

  updateAIIndicatorForSave(state, message) {
    const container = this.elements.saveAiProcessingStatus;
    if (!container) return;

    let stateClass = 'processing';
    let prefix = '';

    switch (state) {
      case 'complete':
        stateClass = 'complete';
        prefix = '✅';
        break;
      case 'error':
        stateClass = 'error';
        prefix = '⚠️';
        break;
      case 'offline':
        stateClass = 'offline';
        prefix = '🛑';
        break;
      case 'degraded':
        stateClass = 'processing';
        prefix = '⚠️';
        break;
      case 'queued':
      case 'pending':
        stateClass = 'processing';
        prefix = '⏳';
        break;
      case 'processing':
        stateClass = 'processing';
        prefix = '<span class="yt-shelf-processing-pulse">●</span>';
        break;
      default:
        stateClass = 'processing';
        prefix = '🤖';
    }

    const safeMessage = this.escapeHtml(message);
    container.classList.remove('yt-shelf-hidden');
    container.innerHTML = `
      <div class="yt-shelf-status yt-shelf-status--${stateClass}">
        ${prefix} ${safeMessage}
      </div>
    `;
  }

  async loadExistingAIInsights() {
    if (!this.videoData?.id) {
      this.clearAIInsightsForSave();
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'get-videos',
        payload: {},
        requestId: `sidepanel-videos-${Date.now()}`,
        source: 'sidepanel',
        aiEnabled: this.ollamaStatus.connected
      });

      if (response?.success && Array.isArray(response.videos) && this.videoData?.id) {
        const existing = response.videos.find(video => video.youtubeId === this.videoData.id);
        if (existing) {
          this.currentVideoEntryId = existing.id || existing.videoEntryId || null;

          if (existing.aiInsights && existing.aiInsights.directionalSummaries) {
            this.showAIInsightsForSave(existing.aiInsights);
          } else if (existing.summary) {
            this.showAIInsightsForSave({
              directionalSummaries: { overview: existing.summary },
              confidence: 0.6,
              lastProcessed: existing.generatedAt
            });
          } else {
            this.clearAIInsightsForSave();
            // Only show status message once, not multiple times
            if (this.elements.saveAiInsightsStatus) {
              const message = this.ollamaStatus.connected
                ? 'Click Generate Insights to run AI analysis for this saved video.'
                : 'AI offline. Insights will generate once Ollama is running.';
              // Only update if text is different to prevent flickering
              if (this.elements.saveAiInsightsStatus.textContent !== message) {
                this.elements.saveAiInsightsStatus.textContent = message;
              }
            }
          }
        } else {
          this.currentVideoEntryId = null;
          this.clearAIInsightsForSave();
          // Only update status text, don't trigger full state update
          if (this.elements.saveAiInsightsStatus) {
            const message = this.ollamaStatus.connected
              ? 'Save this video to generate AI insights.'
              : 'AI offline. Save now and insights will generate later.';
            // Only update if text is different to prevent flickering
            if (this.elements.saveAiInsightsStatus.textContent !== message) {
              this.elements.saveAiInsightsStatus.textContent = message;
            }
          }
        }
      }
    } catch (error) {
      console.error('Failed to load AI insights:', error);
      if (this.elements.saveAiInsightsStatus) {
        this.elements.saveAiInsightsStatus.textContent = 'Unable to load AI insights. Try again later.';
      }
    }
  }

  showAIInsightsForSave(result) {
    const aiData = result?.aiInsights || result;
    if (!aiData) {
      this.clearAIInsightsForSave();
      return;
    }

    if (this.elements.saveAiInsightsList) {
      this.elements.saveAiInsightsList.innerHTML = this.renderDirectionalSummaries(aiData);
    }

    if (this.elements.saveAiInsightsMeta) {
      const confidence = typeof aiData.confidence === 'number'
        ? `${Math.round(aiData.confidence * 100)}% confidence`
        : 'Confidence pending';
      const model = aiData.ollamaModel ? `Model: ${aiData.ollamaModel}` : '';
      const lastProcessed = aiData.lastProcessed
        ? `Processed: ${new Date(aiData.lastProcessed).toLocaleTimeString()}`
        : '';
      this.elements.saveAiInsightsMeta.textContent = [confidence, model, lastProcessed].filter(Boolean).join(' • ');
    }

    this.showAIProcessingStateForSave('complete', 'AI insights ready.');
  }

  renderDirectionalSummaries(aiInsights) {
    const summaries = aiInsights.directionalSummaries || {};
    const entries = Object.entries(summaries).filter(([, text]) => text && text.trim());

    if (entries.length === 0) {
      return '<div class="yt-shelf-text-sm yt-shelf-text-gray-600">AI insights will appear after analysis completes.</div>';
    }

    return entries.map(([direction, summary]) => {
      const label = direction.charAt(0).toUpperCase() + direction.slice(1);
      const safeLabel = this.escapeHtml(label);
      const safeSummary = this.escapeHtml(summary);
      return `
        <div class="yt-shelf-mb-3">
          <div class="yt-shelf-font-medium yt-shelf-text-primary">${safeLabel}</div>
          <div class="yt-shelf-text-sm yt-shelf-text-gray-700">${safeSummary}</div>
        </div>
      `;
    }).join('');
  }

  clearAIInsightsForSave() {
    if (this.elements.saveAiInsightsList) {
      this.elements.saveAiInsightsList.innerHTML = '<div class="yt-shelf-text-sm yt-shelf-text-gray-600">AI insights will appear once analysis finishes.</div>';
    }
    if (this.elements.saveAiInsightsMeta) {
      this.elements.saveAiInsightsMeta.textContent = '';
    }
  }

  handleNaturalLanguageInput() {
    const value = this.elements.saveNaturalLanguageInput?.value?.trim() || '';
    this.naturalLanguageValue = value;

    if (!this.elements.saveNaturalLanguageSuggestions) return;

    if (!value) {
      this.promptSuggestions = [];
      this.elements.saveNaturalLanguageSuggestions.innerHTML = '';
      this.elements.saveNaturalLanguageSuggestions.classList.add('yt-shelf-hidden');
      return;
    }

    this.promptSuggestions = this.generateTagSuggestions(value);
    if (this.promptSuggestions.length === 0) {
      this.elements.saveNaturalLanguageSuggestions.innerHTML = '';
      this.elements.saveNaturalLanguageSuggestions.classList.add('yt-shelf-hidden');
      return;
    }

    this.elements.saveNaturalLanguageSuggestions.innerHTML = this.promptSuggestions
      .map(tag => `<span class="yt-shelf-badge yt-shelf-badge--info" data-suggestion="${tag}">${tag}</span>`)
      .join(' ');
    this.elements.saveNaturalLanguageSuggestions.classList.remove('yt-shelf-hidden');
  }

  generateTagSuggestions(text) {
    return Array.from(new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(word => word.length > 3 && !this.stopWords.has(word))
    )).slice(0, 6);
  }

  applyPromptSuggestions() {
    if (!this.promptSuggestions.length) return;
    const tagsInput = this.elements.saveTags;
    if (!tagsInput) return;

    const existing = tagsInput.value
      .split(',')
      .map(tag => tag.trim())
      .filter(Boolean);

    const merged = Array.from(new Set([...existing, ...this.promptSuggestions]));
    tagsInput.value = merged.join(', ');
    this.showSaveStatus('Added AI tag suggestions to tags field.', 'complete');
  }

  /**
   * Validate the save form before allowing save or preview
   * Returns: boolean - true if form is valid
   */
  validateSaveForm() {
    this.validationErrors.clear();
    
    // 1. Validate video title (required)
    const title = this.videoData?.title || this.elements.saveVideoTitle?.textContent;
    if (!title || title.trim() === '' || title === 'Loading video info...') {
      this.validationErrors.set('title', 'Video title is required');
    }
    
    // 2. Validate URL (required, must be YouTube)
    const url = this.videoData?.url || this.videoData?.canonicalUrl;
    if (!url || !this.isValidYouTubeUrl(url)) {
      this.validationErrors.set('url', 'Invalid YouTube URL');
    }
    
    // 3. Validate collection (required)
    const collection = this.elements.saveCollection?.value;
    if (!collection || collection === '' || collection === 'new') {
      this.validationErrors.set('collection', 'Please select a collection');
    }
    
    // 4. Check Ollama availability (blocking validation)
    // Note: We don't block save if Ollama is offline, but we show a warning
    if (!this.ollamaStatus.connected) {
      this.validationErrors.set('ollama', 'AI features unavailable - Ollama is offline');
    }
    
    // Update form validity state
    this.isFormValid = this.validationErrors.size === 0 || 
                       (this.validationErrors.size === 1 && this.validationErrors.has('ollama'));
    
    // Update UI to show validation state
    this.updateValidationUI();
    
    return this.isFormValid;
  }
  
  /**
   * Validate YouTube URL format
   * Accepts: youtube.com/watch?v=, youtu.be/, youtube.com/shorts/
   */
  isValidYouTubeUrl(url) {
    if (!url) return false;
    
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();
      
      // Check for valid YouTube domains
      const validDomains = ['www.youtube.com', 'youtube.com', 'youtu.be', 'm.youtube.com'];
      if (!validDomains.includes(hostname)) {
        return false;
      }
      
      // Check for valid YouTube URL patterns
      if (hostname === 'youtu.be') {
        // youtu.be/VIDEO_ID format
        return urlObj.pathname.length > 1;
      } else {
        // youtube.com/watch?v= or /shorts/ format
        const hasWatchParam = urlObj.searchParams.has('v');
        const isShortsUrl = urlObj.pathname.includes('/shorts/');
        return hasWatchParam || isShortsUrl;
      }
    } catch (error) {
      return false;
    }
  }
  
  /**
   * Update UI to show validation errors and disable/enable buttons
   */
  updateValidationUI() {
    // Remove all existing error messages
    document.querySelectorAll('.yt-shelf-validation-error').forEach(el => el.remove());
    
    // Show inline error messages for each field
    this.validationErrors.forEach((message, field) => {
      this.showFieldError(field, message);
    });
    
    // Update button states
    const saveButton = this.elements.saveSubmitBtn;
    if (saveButton) {
      // Only disable if there are blocking errors (not Ollama warning)
      const hasBlockingErrors = Array.from(this.validationErrors.keys())
        .some(key => key !== 'ollama');
      
      saveButton.disabled = hasBlockingErrors;
      
      // Update button title/tooltip
      if (hasBlockingErrors) {
        const errorMessages = Array.from(this.validationErrors.values())
          .filter((_, index) => Array.from(this.validationErrors.keys())[index] !== 'ollama')
          .join(', ');
        saveButton.title = `Cannot save: ${errorMessages}`;
      } else if (this.validationErrors.has('ollama')) {
        saveButton.title = 'Save without AI (Ollama offline)';
      } else {
        saveButton.title = 'Save video to your library';
      }
    }
  }
  
  /**
   * Show inline validation error for a specific field
   */
  showFieldError(field, message) {
    let targetElement = null;
    let insertPosition = 'afterend';
    
    switch (field) {
      case 'title':
        targetElement = this.elements.saveVideoTitle?.parentElement;
        break;
      case 'url':
        // Show URL error near the title (since URL isn't visible)
        targetElement = this.elements.saveVideoTitle?.parentElement;
        break;
      case 'collection':
        targetElement = this.elements.saveCollection;
        break;
      case 'ollama':
        // Show Ollama warning in AI status notice
        this.showOllamaWarning(message);
        return;
      default:
        return;
    }
    
    if (!targetElement) return;
    
    // Create error message element
    const errorEl = document.createElement('div');
    errorEl.className = 'yt-shelf-validation-error';
    errorEl.style.cssText = `
      color: var(--yt-shelf-error);
      font-size: var(--yt-shelf-font-size-xs);
      margin-top: var(--yt-shelf-space-1);
      padding: var(--yt-shelf-space-1) var(--yt-shelf-space-2);
      background: var(--yt-shelf-error-light, #FEE);
      border-radius: var(--yt-shelf-radius-sm);
      border-left: 3px solid var(--yt-shelf-error);
    `;
    errorEl.textContent = `⚠️ ${message}`;
    
    // Insert error message
    if (insertPosition === 'afterend') {
      targetElement.insertAdjacentElement('afterend', errorEl);
    } else {
      targetElement.appendChild(errorEl);
    }
  }
  
  /**
   * Show Ollama warning in the AI status notice
   */
  showOllamaWarning(message) {
    const statusNotice = document.getElementById('save-ai-status-notice');
    if (!statusNotice) return;
    
    // Update status notice to warning state
    statusNotice.style.borderLeft = '3px solid var(--yt-shelf-warning)';
    statusNotice.style.background = 'var(--yt-shelf-warning-light, #FFF4E5)';
    
    const statusText = document.getElementById('save-ai-status-text');
    if (statusText) {
      statusText.textContent = 'AI features are currently unavailable. You can still save the video, but AI analysis won\'t run until Ollama is connected.';
    }
    
    const statusDetails = document.getElementById('save-ai-status-details');
    if (statusDetails) {
      statusDetails.innerHTML = `
        <span style="color: var(--yt-shelf-warning);">⚠️ ${message}</span> • 
        <a href="#" onclick="chrome.tabs.create({url: 'https://ollama.ai/download'}); return false;" 
           style="color: var(--yt-shelf-primary); text-decoration: underline;">
          Install Ollama
        </a>
      `;
    }
  }
  
  /**
   * Clear validation errors and reset UI to normal state
   */
  clearValidationErrors() {
    this.validationErrors.clear();
    this.isFormValid = false;
    document.querySelectorAll('.yt-shelf-validation-error').forEach(el => el.remove());
    
    // Reset AI status notice to normal
    const statusNotice = document.getElementById('save-ai-status-notice');
    if (statusNotice) {
      statusNotice.style.borderLeft = '';
      statusNotice.style.background = '';
    }
  }

  /**
   * Initialize PreviewModal with repositories and callbacks
   */
  async initPreviewModal() {
    if (this.previewModal) return; // Already initialized

    // Get repository instances
    const categoryRepository = this.getCategoryRepository();
    const tagRepository = this.getTagRepository();
    const collectionRepository = this.getCollectionRepository();

    // Initialize PreviewModal with all callbacks
    this.previewModal = new PreviewModal({
      title: 'Preview Video Entry',
      categoryRepository,
      tagRepository,
      collectionRepository,
      onSave: (data) => this.handlePreviewSave(data),
      onCancel: () => this.handlePreviewCancel(),
      onRegenerate: (field, feedback, videoEntryId) => this.handlePreviewRegenerate(field, feedback, videoEntryId),
      onFieldChange: (field, value) => {
        // Field changed - can be logged if debugging needed
      }
    });
  }

  /**
   * Get CategoryRepository instance
   */
  getCategoryRepository() {
    return this.categoryRepository;
  }

  /**
   * Get TagRepository instance
   */
  getTagRepository() {
    return this.tagRepository;
  }

  /**
   * Get CollectionRepository instance
   */
  getCollectionRepository() {
    return this.collectionRepository;
  }

  /**
   * Generate AI insights for preview modal
   */
  async generatePreviewAIInsights(videoData, userContext) {
    console.log('🤖 Generating AI insights for preview...');

    try {
      // Send message to background for AI processing
      const response = await chrome.runtime.sendMessage({
        kind: 'generate-preview-insights',
        payload: {
          videoData,
          userContext
        }
      });

      if (response.success) {
        console.log('✅ AI insights generated:', response.data);
        return response.data;
      } else {
        console.error('❌ AI generation failed:', response.error);
        return null;
      }
    } catch (error) {
      console.error('❌ Error generating AI insights:', error);
      return null;
    }
  }

  // REMOVED: Duplicate handlePreviewSave() method (was lines 2645-2692)
  // The complete implementation is at line 2871
  // This duplicate was identified during Task 027 refactoring checkpoint

  /**
   * Handle AI field regeneration from preview modal
   * For UNSAVED videos (preview before save): Generates new AI content
   * For SAVED videos (edit after save): Updates existing entry
   * 
   * @param {string} field - Field to regenerate ('summary', 'category', 'tags')
   * @param {string} feedback - Natural language feedback from user
   * @param {string} videoEntryId - Video entry ID (null for unsaved videos)
   * @returns {Promise<any>} Regenerated field value
   */
  async handlePreviewRegenerate(field, feedback, videoEntryId) {
    console.log(`🔄 Regenerating ${field} with feedback:`, feedback);
    console.log(`   Video entry ID: ${videoEntryId || '(unsaved)'}`);

    try {
      // Case 1: Saved video - use repository regeneration
      if (videoEntryId) {
        const response = await chrome.runtime.sendMessage({
          kind: 'regenerate-ai-field',
          payload: {
            videoEntryId,
            field,
            feedback
          }
        });

        if (response.success) {
          console.log(`✅ ${field} regenerated:`, response.data.newValue);
          return response.data.newValue;
        } else {
          console.error(`❌ Regeneration failed:`, response.error);
          throw new Error(response.error);
        }
      }

      // Case 2: Unsaved video (preview before save) - generate fresh AI content
      else {
        const response = await chrome.runtime.sendMessage({
          kind: 'generate-ai-field',
          payload: {
            field,
            feedback,
            videoMetadata: this.videoData,
            currentValue: this.previewModal.getData()[field]
          }
        });

        if (response.success) {
          console.log(`✅ ${field} generated:`, response.data.newValue);
          return response.data.newValue;
        } else {
          console.error(`❌ Generation failed:`, response.error);
          throw new Error(response.error);
        }
      }
    } catch (error) {
      console.error(`❌ Error regenerating ${field}:`, error);
      throw error;
    }
  }

  /**
   * T028 + T029: Main save handler - opens preview modal using cached extraction data
   * Extraction already complete from loadCurrentVideo() (Priority 1+2+3)
   * Modal opens instantly using cached data (no re-extraction)
   */
  async saveCurrentVideo() {
    if (!this.videoData) return;
    
    // T029: Mark modal open start
    this.performanceLogger.mark('modalOpenStart');
    
    // Clear edit mode - this is a NEW save, not an edit
    this.currentVideoEntryId = null;
    
    // Validate form before preview
    if (!this.validateSaveForm()) {
      console.warn('❌ Form validation failed, cannot preview');
      
      // Show validation error status
      const errorMessages = Array.from(this.validationErrors.values())
        .filter((_, index) => Array.from(this.validationErrors.keys())[index] !== 'ollama')
        .join(', ');
      
      if (errorMessages) {
        this.showSaveStatus(`Validation failed: ${errorMessages}`, 'error');
      }
      
      return;
    }

    // Initialize preview modal if not already done
    if (!this.previewModal) {
      await this.initPreviewModal();
    }

    // T008: Extract transcript BEFORE creating formData (required for depth 3 semantic search)
    // Only extract if not already cached
    if (!this.videoData.transcript) {
      try {
        console.log('📝 Extracting transcript for depth 3 semantic search...');
        const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (currentTab) {
          const transcriptResponse = await chrome.tabs.sendMessage(currentTab.id, {
            kind: 'extract-video-metadata',
            payload: { 
              timestamp: new Date().toISOString(),
              includeTranscript: true,
              includeChapters: true
            }
          });
          
          if (transcriptResponse?.success && transcriptResponse.data) {
            this.videoData.transcript = transcriptResponse.data.transcript || null;
            this.videoData.chapters = transcriptResponse.data.chapters || null;
            console.log('✅ Transcript extracted:', {
              segments: this.videoData.transcript?.length || 0,
              chapters: this.videoData.chapters?.length || 0
            });
          }
        }
      } catch (error) {
        console.warn('⚠️ Failed to extract transcript:', error);
        // Continue without transcript
      }
    }

    // T028: Use cached extraction data (no re-extraction)
    // All metadata already extracted during loadCurrentVideo() via Priority 1+2+3
    console.log('✅ Using cached extraction data for Final Review Modal');
    console.log('   Video ID:', this.videoData.youtubeId);
    console.log('   Title:', this.videoData.title?.substring(0, 60));
    console.log('   Description length:', this.videoData.description?.length || 0);

    // T032: Mark database write start (will be measured in handlePreviewSave)
    this.performanceLogger.mark('dbWriteStart');

    // T028: Gather form data using cached extraction (transcript extraction happens in background)
    console.log('🔍 Preparing formData - checking this.videoData:', {
      hasTranscript: !!this.videoData.transcript,
      transcriptType: Array.isArray(this.videoData.transcript) ? 'Array' : typeof this.videoData.transcript,
      transcriptSegments: Array.isArray(this.videoData.transcript) ? this.videoData.transcript.length : 'N/A',
      hasChapters: !!this.videoData.chapters
    });
    
    const formData = {
      metadata: {
        youtubeId: this.videoData.youtubeId,
        title: this.videoData.title,
        channelTitle: this.videoData.channelTitle,
        description: this.videoData.description || '',
        publishedAt: this.videoData.publishedAt,
        durationSeconds: this.videoData.durationSeconds,
        thumbnailUrl: this.videoData.thumbnailUrl,
        canonicalUrl: this.videoData.canonicalUrl,
        transcript: this.videoData.transcript || null,
        chapters: this.videoData.chapters || null
      },
      aiInsights: {
        summary: '',
        suggestedCategory: null,
        generatedTags: [],
        confidence: 0
      },
      userInputs: {
        collections: [this.elements.saveCollection.value],
        tags: this.elements.saveTags.value.split(',').map(t => t.trim()).filter(t => t),
        notes: this.elements.saveNotes.value,
        naturalLanguageInput: this.naturalLanguageValue,
        findConnections: this.elements.saveAiConnections?.checked || false
      },
      validation: {
        isValid: this.isFormValid,
        errors: Array.from(this.validationErrors.entries()).map(([field, message]) => ({
          field,
          message
        })),
        isDuplicate: false
      }
    };

    // T028: Populate modal with cached data (instant display)
    this.previewModal.populate(formData);
    
    // Open the modal
    this.previewModal.open();

    // T029: Measure modal open time
    this.performanceLogger.mark('modalOpenEnd');
    this.performanceLogger.measure('Modal Open', 'modalOpenStart', 'modalOpenEnd');

    // Generate AI insights if Ollama is connected (non-blocking)
    if (this.ollamaStatus.connected) {
      // Show AI processing loading state immediately
      this.previewModal.setLoading(true, '🤖 Preparing AI insights...');
      
      try {
        // Extract transcript and chapters in background while showing loading overlay
        const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (currentTab) {
          try {
            this.previewModal.setLoading(true, '📝 Extracting transcript...');
            const transcriptResponse = await chrome.tabs.sendMessage(currentTab.id, {
              kind: 'extract-video-metadata',
              payload: { 
                timestamp: new Date().toISOString(),
                includeTranscript: true,
                includeChapters: true
              }
            });
            
            if (transcriptResponse?.success && transcriptResponse.data) {
              // Update cached video data with transcript and chapters
              this.videoData.transcript = transcriptResponse.data.transcript || null;
              this.videoData.chapters = transcriptResponse.data.chapters || null;
              formData.metadata.transcript = this.videoData.transcript;
              formData.metadata.chapters = this.videoData.chapters;
              console.log('✅ Extracted transcript/chapters for AI processing:', {
                transcriptSegments: this.videoData.transcript?.length || 0,
                chapters: this.videoData.chapters?.length || 0
              });
            }
          } catch (error) {
            console.warn('⚠️ Failed to extract transcript/chapters:', error);
            // Continue without transcript - AI will use description fallback
          }
        }
        
        // Now generate AI insights with transcript (if available)
        this.previewModal.setLoading(true, '🤖 Generating AI insights...');
        await this.generatePreviewAIInsights(formData);
      } catch (error) {
        console.error('Failed to generate preview AI insights:', error);
        this.previewModal.showBanner('warning', '⚠️ AI insights generation failed. You can still save without AI.');
      } finally {
        this.previewModal.setLoading(false);
      }
    }
  }

  /**
   * Generate AI insights for preview modal
   * @param {Object} formData - Form data with video metadata
   */
  async generatePreviewAIInsights(formData) {
    try {
      // Update loading message
      this.previewModal.setLoading(true, 'Initializing AI processing...');

      // Call background script to generate AI insights
      const response = await chrome.runtime.sendMessage({
        kind: 'generate-preview-insights',
        payload: {
          videoMetadata: formData.metadata,
          userContext: {
            naturalInput: formData.userInputs.naturalLanguageInput,
            requestedTags: true
          }
        },
        requestId: `sidepanel-preview-${Date.now()}`,
        source: 'sidepanel',
        aiEnabled: true
      });

      if (response?.success && response.insights) {
        // Update modal with AI insights
        const insights = response.insights;
        
        // Apply summary
        if (insights.summary) {
          this.previewModal.setSummary(insights.summary);
        }
        
        // Apply AI-suggested category
        if (insights.suggestedCategory) {
          this.previewModal.setAISuggestedCategory(insights.suggestedCategory);
        }
        
        // Apply AI-suggested tags
        if (insights.generatedTags && insights.generatedTags.length > 0) {
          this.previewModal.setAISuggestedTags(insights.generatedTags);
        }
        
        // Store AI metadata
        this.previewModal.currentData.aiInsights.confidence = insights.confidence || 0;
        this.previewModal.currentData.aiInsights.ollamaModel = insights.ollamaModel || null;
        this.previewModal.currentData.aiInsights.processingStatus = insights.processingStatus || 'complete';
        this.previewModal.currentData.aiInsights.lastProcessed = insights.lastProcessed || new Date().toISOString();
        this.previewModal.currentData.aiInsights.promptVersion = insights.promptVersion || null;

        // Show success banner if processing was partial or had warnings
        if (insights.processingStatus === 'error' && insights.errorMessage) {
          this.previewModal.showBanner('warning', `⚠️ ${insights.errorMessage}`);
        }
      } else {
        throw new Error(response?.error || 'Failed to generate insights');
      }
    } catch (error) {
      console.error('Failed to generate preview AI insights:', error);
      throw error;
    }
  }

  /**
   * Handle AI preview progress updates from background
   * @param {Object} payload - Progress update payload
   */
  handleAIPreviewProgress(payload) {
    const { progress, stage, data } = payload;
    
    // Map stage to user-friendly messages
    const stageMessages = {
      'initializing': 'Initializing AI processing...',
      'generating-summary': `Generating summary... ${Math.round(progress)}%`,
      'generating-category': `Classifying video... ${Math.round(progress)}%`,
      'generating-tags': `Generating tags... ${Math.round(progress)}%`,
      'complete': 'AI processing complete!'
    };

    const message = stageMessages[stage] || `Processing... ${Math.round(progress)}%`;
    
    if (this.previewModal && this.previewModal.isOpen) {
      // Hide loading overlay when complete
      if (stage === 'complete') {
        this.previewModal.setLoading(false);
      } else {
        this.previewModal.setLoading(true, message);
      }
    }
    
    console.log(`🔄 AI Preview Progress: ${stage} (${Math.round(progress)}%)`);
  }

  /**
   * Resolve category name to ID (find existing or create new)
   * @param {string} categoryName - Category name from AI
   * @returns {Promise<string|null>} Category ID or null
   * @private
   */
  async _resolveCategoryToId(categoryName) {
    if (!categoryName || typeof categoryName !== 'string') {
      console.log('⚠️ Invalid category name:', categoryName);
      return null;
    }

    try {
      const categoryRepo = this.getCategoryRepository();
      if (!categoryRepo) {
        console.error('❌ CategoryRepository not available');
        return null;
      }
      
      console.log('🔍 Resolving category:', categoryName);
      
      // Try to find existing category by normalized name
      const normalizedName = categoryName.toLowerCase().trim();
      console.log('🔍 Fetching all categories...');
      
      // Add timeout to prevent hanging
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Category fetch timeout after 5s')), 5000)
      );
      
      const allCategories = await Promise.race([
        categoryRepo.getAll(),
        timeoutPromise
      ]);
      
      console.log('📚 All categories:', allCategories.length, allCategories.map(c => c.name));
      const existing = allCategories.find(c => c.normalizedName === normalizedName);
      
      if (existing) {
        console.log('✅ Found existing category:', existing.name, existing.categoryId);
        return existing.categoryId;
      }
      
      // Create new category if not found
      console.log('➕ Creating new category:', categoryName);
      const newCategory = await categoryRepo.create(categoryName);
      console.log(`✨ Created new category: ${categoryName} (${newCategory.categoryId})`);
      
      // Add to dropdown so it's available for selection
      if (this.previewModal?.categoryDropdown) {
        this.previewModal.categoryDropdown.addOption({
          id: newCategory.categoryId,
          name: newCategory.name,
          normalizedName: newCategory.normalizedName
        });
      }
      
      return newCategory.categoryId;
    } catch (error) {
      console.error('❌ Failed to resolve category:', error);
      console.error('❌ Error stack:', error.stack);
      return null;
    }
  }

  /**
   * Resolve tag names to IDs (find existing or create new)
   * @param {Array<string>} tagNames - Tag names from AI
   * @returns {Promise<Array<string>>} Tag IDs
   * @private
   */
  async _resolveTagsToIds(tagNames) {
    if (!Array.isArray(tagNames) || tagNames.length === 0) {
      return [];
    }

    try {
      const tagRepo = this.getTagRepository();
      const tagIds = [];
      
      for (const tagName of tagNames) {
        if (!tagName || typeof tagName !== 'string') {
          continue;
        }
        
        // Try to find existing tag by normalized name
        const normalizedName = tagName.toLowerCase().trim();
        const allTags = await tagRepo.getAll();
        const existing = allTags.find(t => t.normalizedName === normalizedName);
        
        if (existing) {
          tagIds.push(existing.tagId);
        } else {
          // Create new tag if not found
          const newTag = await tagRepo.create(tagName);
          console.log(`✨ Created new tag: ${tagName} (${newTag.tagId})`);
          
          // Add to dropdown so it's available for selection
          if (this.previewModal?.tagsDropdown) {
            this.previewModal.tagsDropdown.addOption({
              id: newTag.tagId,
              name: newTag.name,
              normalizedName: newTag.normalizedName
            });
          }
          
          tagIds.push(newTag.tagId);
        }
      }
      
      return tagIds;
    } catch (error) {
      console.error('Failed to resolve tags:', error);
      return [];
    }
  }

  /**
   * Handle save action from preview modal
   * @param {Object} data - Edited data from modal
   */
  async handlePreviewSave(data) {
    const isEditMode = !!this.currentVideoEntryId;
    console.log(`💾 ${isEditMode ? 'Updating' : 'Saving'} from preview modal...`, data);
    console.log('📦 Data from PreviewModal.getData():', JSON.stringify({
      hasSummary: !!data.summary,
      summaryLength: data.summary?.length || 0,
      suggestedCategory: data.suggestedCategory,
      generatedTagsCount: data.generatedTags?.length || 0,
      generatedTags: data.generatedTags
    }, null, 2));

    const saveBtn = this.elements.saveSubmitBtn;
    const saveText = this.elements.saveSubmitText;
    const saveLoading = this.elements.saveSubmitLoading;

    // Show loading state
    if (saveBtn) {
      saveBtn.disabled = true;
      saveText?.classList.add('yt-shelf-hidden');
      saveLoading?.classList.remove('yt-shelf-hidden');
    }

    try {
      // In edit mode, videoData may be null, so use data.metadata if available
      const sourceData = data.metadata || this.videoData;
      
      console.log('🔍 Checking transcript in save data:');
      console.log('   data.metadata exists:', !!data.metadata);
      console.log('   data.metadata.transcript:', data.metadata?.transcript ? `Array(${data.metadata.transcript.length})` : data.metadata?.transcript);
      console.log('   sourceData.transcript:', sourceData?.transcript ? `Array(${sourceData.transcript.length})` : sourceData?.transcript);
      
      if (!sourceData) {
        throw new Error('No video metadata available');
      }

      console.log('🔍 Source data for save:');
      console.log('   youtubeId:', sourceData.youtubeId);
      console.log('   durationSeconds:', sourceData.durationSeconds, 'type:', typeof sourceData.durationSeconds);
      console.log('   thumbnailUrl:', sourceData.thumbnailUrl);
      console.log('   channelTitle:', sourceData.channelTitle);
      console.log('   All sourceData keys:', Object.keys(sourceData));

      // Prepare formData matching SaveDataValidator.validateInput() expectations
      // Structure: { metadata, userInputs, aiInsights }
      const formData = {
        metadata: {
          youtubeId: sourceData.youtubeId,
          title: sourceData.title,
          channelTitle: sourceData.channelTitle,
          description: sourceData.description || '',
          publishedAt: sourceData.publishedAt || new Date().toISOString(),
          durationSeconds: sourceData.durationSeconds || 0,
          thumbnailUrl: sourceData.thumbnailUrl || 
                       `https://img.youtube.com/vi/${sourceData.youtubeId}/maxresdefault.jpg`,
          canonicalUrl: sourceData.canonicalUrl || 
                       `https://www.youtube.com/watch?v=${sourceData.youtubeId}`,
          // Include transcript and chapters for depth 3 semantic search
          transcript: sourceData.transcript || null,
          chapters: sourceData.chapters || null
        },
        userInputs: {
          collections: data.collections || [this.elements.saveCollection.value],
          // Keep these for backwards compatibility, but they're not used by repository
          categoryNames: typeof data.suggestedCategory === 'string' ? [data.suggestedCategory] : [],
          tagNames: Array.isArray(data.generatedTags) && typeof data.generatedTags[0] === 'string' ? data.generatedTags : [],
          notes: data.notes || '',
          naturalLanguageInput: this.naturalLanguageValue || '',
          findConnections: data.findConnections || false
        },
        aiInsights: {
          summary: data.summary || '',
          // Pass category/tags as-is (can be IDs or names, repository will handle conversion)
          suggestedCategory: data.suggestedCategory || null,
          generatedTags: data.generatedTags || [],
          modifications: data.modifications || {},
          regenerations: data.regenerations || [],
          // Include AI metadata
          confidence: data.confidence || 0,
          ollamaModel: data.ollamaModel || null,
          processingStatus: data.processingStatus || 'complete',
          lastProcessed: data.lastProcessed || new Date().toISOString(),
          promptVersion: data.promptVersion || null
        }
      };

      // T007: Generate video-level embedding for semantic search (Phase 8 chat requirement)
      // Non-blocking: If embedding fails, save continues without embedding
      if (formData.aiInsights.summary && formData.aiInsights.summary.trim().length > 0) {
        try {
          console.log('🔢 Generating 768-dim embedding from summary...');
          const embedding = await EmbeddingService.generateEmbedding(
            formData.aiInsights.summary
          );
          
          if (embedding) {
            // Convert Float32Array to regular Array for Chrome message passing
            // (Chrome doesn't preserve TypedArray types across message boundaries)
            formData.aiInsights.embedding = Array.from(embedding);
            console.log('✅ Generated 768-dimensional embedding for video-level search');
          } else {
            console.warn('⚠️ Embedding generation failed (Ollama unavailable?)');
            // embedding stays undefined, save continues
          }
        } catch (error) {
          console.error('❌ Embedding generation error (non-blocking):', error.message);
          // embedding stays undefined, save continues
        }
      }

      // OPTIONAL: Generate multi-chunk embeddings for advanced transcript search (Google RAG pattern)
      // Non-blocking: If embedding fails, save continues without embeddings
      let chunkEmbeddings = null;
      let chunkTexts = null;
      
      if (formData.aiInsights.summary && formData.aiInsights.summary.trim().length > 0) {
        try {
          // Generate embeddings with automatic chunking (one service call)
          const { embeddings, chunks } = await EmbeddingService.generateEmbeddingsWithChunking(
            formData.aiInsights.summary,
            2500 // Balanced chunk size (~625 tokens, 31% of 2K limit)
          );
          
          // Filter out failed embeddings and convert Float32Array to Array for Chrome message passing
          const validEmbeddings = [];
          const validChunks = [];
          for (let i = 0; i < embeddings.length; i++) {
            if (embeddings[i] !== null) {
              // Convert Float32Array to regular Array (Chrome doesn't preserve TypedArray types)
              validEmbeddings.push(Array.from(embeddings[i]));
              validChunks.push(chunks[i]);
            }
          }
          
          if (validEmbeddings.length > 0) {
            chunkEmbeddings = validEmbeddings;
            chunkTexts = validChunks;
            console.log(`✅ Generated ${validEmbeddings.length}/${chunks.length} chunk embeddings for semantic search`);
          } else {
            console.warn('⚠️ Embedding: All chunks failed (Ollama unavailable)');
          }
        } catch (error) {
          console.error('❌ Embedding: Generation failed (non-blocking):', error.message);
          // embeddings stay null, save continues
        }
      }

      // Add chunk embeddings to formData if generated
      if (chunkEmbeddings && chunkTexts) {
        formData.chunkEmbeddings = chunkEmbeddings;
        formData.chunkTexts = chunkTexts;
        console.log(`� Embedding: Added to save payload for video "${formData.metadata.title}"`);
      }

      console.log('💾 Saving video:', formData.metadata.title);

      // T032: Mark database write start
      this.performanceLogger.mark('dbWriteStart');

      // Send to background for save
      const response = await chrome.runtime.sendMessage({
        kind: 'save-video',
        payload: formData,
        requestId: `sidepanel-save-${Date.now()}`,
        source: 'sidepanel'
      });

      // T032: Measure database write time
      this.performanceLogger.mark('dbWriteEnd');
      this.performanceLogger.measure('DB Write', 'dbWriteStart', 'dbWriteEnd');

      if (response?.success) {
        console.log('✅ Video saved:', formData.metadata.title);
        this.previewModal.showBanner('success', '✅ Video saved successfully!');
        
        // Wait briefly to show success message
        await new Promise(resolve => setTimeout(resolve, 800));
        
        // Close modal
        this.previewModal.close();
        
        // Clear form state
        this.clearFormState();
        
        // Reload library to include the new video
        await this.loadLibraryData();
        
        // Navigate to detail view of the saved video
        if (response.video) {
          const videoId = response.video.id || response.video.videoEntryId;
          console.log('🔄 Navigating to detail view for video ID:', videoId);
          
          // Render the detail view directly with the saved video data
          await this.renderVideoDetail(response.video);
          this.showDetailView();
        }
      } else {
        throw new Error(response?.error || 'Save failed');
      }
    } catch (error) {
      console.error('❌ Save failed:', error.message);
      this.previewModal.showBanner('error', `❌ Failed to save: ${error.message}`);
    } finally {
      this.previewModal.setLoading(false);
    }
  }

  /**
   * Validate category (either name string or ID)
   * Returns category object or null if invalid
   */
  async validateAndResolveCategory(categoryValue) {
    if (!categoryValue) return null;
    
    // If it's a valid name string, return it
    if (typeof categoryValue === 'string' && categoryValue.trim().length > 0) {
      return categoryValue.trim();
    }
    
    return null;
  }

  /**
   * Resolve category name to ID (or create if it doesn't exist)
   * This is called during save workflow
   */
  async resolveCategoryNameToId(categoryName) {
    if (!categoryName || typeof categoryName !== 'string') {
      return null;
    }

    try {
      if (!this.categoryRepository) {
        console.error('❌ CategoryRepository not available');
        return null;
      }

      // Fetch all categories
      const allCategories = await this.categoryRepository.getAll();
      
      if (!allCategories || !Array.isArray(allCategories)) {
        console.error('❌ Failed to fetch categories');
        return null;
      }

      // Find existing category by name (case-insensitive)
      const existing = allCategories.find(cat => 
        cat.name.toLowerCase() === categoryName.toLowerCase()
      );

      if (existing) {
        return existing.id || existing.categoryId;
      }

      // Category doesn't exist, create it
      const newCategory = await this.categoryRepository.create({ name: categoryName });
      return newCategory.id || newCategory.categoryId;

    } catch (error) {
      console.error('❌ Error resolving category:', error);
      return null;
    }
  }

  /**
   * Handle cancel action from preview modal
   * Form state is preserved automatically via setupFormStatePreservation
   */
  handlePreviewCancel() {
    console.log('❌ Preview cancelled, form state preserved');
    // Form state is already preserved via sessionStorage
    // Close the modal
    if (this.previewModal) {
      this.previewModal.close();
    }
  }

  /**
   * Handle field regeneration from preview modal
   * @param {string} field - Field name to regenerate
   * @param {string} feedback - User feedback for regeneration
   * @returns {Promise<any>} - New value for field
   */
  async handlePreviewRegenerate(field, feedback) {
    console.log(`🔄 Regenerating ${field} with feedback:`, feedback);

    try {
      // Call background script to regenerate specific field
      const response = await chrome.runtime.sendMessage({
        kind: 'regenerate-ai-field',
        payload: {
          field,
          feedback,
          videoMetadata: {
            youtubeId: this.videoData.youtubeId || this.videoData.id,
            title: this.videoData.title,
            description: this.videoData.description
          },
          currentValue: this.previewModal.getData()[field]
        },
        requestId: `sidepanel-regen-${Date.now()}`,
        source: 'sidepanel',
        aiEnabled: true
      });

      if (response?.success && response.newValue !== undefined) {
        console.log(`✅ Regenerated ${field}:`, response.newValue);
        return response.newValue;
      } else {
        throw new Error(response?.error || `Failed to regenerate ${field}`);
      }
    } catch (error) {
      console.error(`Failed to regenerate ${field}:`, error);
      throw error;
    }
  }

  handleAIAfterSave(video, formData) {
    if (!this.ollamaStatus.connected) return;

    this.currentVideoEntryId = video?.id || video?.videoEntryId || this.currentVideoEntryId;

    if (!this.ollamaStatus.connected) {
      this.showAIProcessingStateForSave('offline', 'AI offline. Insights will generate once Ollama is running.');
      return;
    }

    if (formData.requestAI && this.currentVideoEntryId) {
      this.triggerAIProcessing(this.currentVideoEntryId, formData.aiPreferences || {}, formData.naturalLanguageInput);
    } else if (this.currentVideoEntryId) {
      this.showAIProcessingStateForSave('idle', 'AI ready. Click Generate Insights to analyze this saved video.');
    }
  }

  clearSaveForm() {
    if (this.elements.saveTags) this.elements.saveTags.value = '';
    if (this.elements.saveNotes) this.elements.saveNotes.value = '';
    if (this.elements.saveNaturalLanguageInput) this.elements.saveNaturalLanguageInput.value = '';
    if (this.elements.saveCollection) this.elements.saveCollection.selectedIndex = 0;
    this.naturalLanguageValue = '';
    this.promptSuggestions = [];
    this.videoDataLoaded = false; // Reset so we reload on next YouTube video
    this.hideSaveStatus();
    
    // Clear preserved form state
    this.clearFormState();
    
    // Clear validation errors
    this.clearValidationErrors();
  }

  // ==================== FORM STATE PRESERVATION ====================

  /**
   * Setup form state preservation to prevent data loss
   * Automatically saves form data to sessionStorage on input changes
   * Note: Actual restoration happens AFTER YouTube context check to avoid conflicts
   */
  setupFormStatePreservation() {
    // List of form fields to track
    const formFields = [
      { element: this.elements.saveCollection, property: 'value' },
      { element: this.elements.saveTags, property: 'value' },
      { element: this.elements.saveNotes, property: 'value' },
      { element: this.elements.saveNaturalLanguageInput, property: 'value' },
      { element: this.elements.saveAiConnections, property: 'checked' }
    ];

    // Add input listeners to save state on change (debounced)
    formFields.forEach(({ element }) => {
      if (!element) return;

      const eventType = element.tagName === 'SELECT' ? 'change' : 'input';
      element.addEventListener(eventType, () => {
        this.debounceSaveFormState();
      });
    });

    // NOTE: Form state restoration moved to after YouTube context check
    // to prevent old video data from blocking new video loading
  }

  /**
   * Debounce form state saving to avoid excessive writes
   * Waits 500ms after last input before saving
   */
  debounceSaveFormState() {
    // Clear existing timeout
    if (this.formStateSaveTimeout) {
      clearTimeout(this.formStateSaveTimeout);
    }

    // Set new timeout
    this.formStateSaveTimeout = setTimeout(() => {
      this.saveFormState();
    }, 500);
  }

  /**
   * Save current form state to sessionStorage
   * Only saves if form has meaningful data (not empty)
   */
  saveFormState() {
    try {
      const formState = {
        collection: this.elements.saveCollection?.value || '',
        tags: this.elements.saveTags?.value || '',
        notes: this.elements.saveNotes?.value || '',
        naturalLanguage: this.elements.saveNaturalLanguageInput?.value || '',
        findConnections: this.elements.saveAiConnections?.checked || false,
        videoData: this.videoData || null,
        naturalLanguageValue: this.naturalLanguageValue || '',
        promptSuggestions: this.promptSuggestions || [],
        timestamp: Date.now()
      };

      // Only save if form has meaningful data (not all empty)
      const hasData = formState.tags || formState.notes || 
                      formState.naturalLanguage || 
                      (formState.collection && formState.collection !== '');

      if (hasData) {
        sessionStorage.setItem(this.formStateKey, JSON.stringify(formState));
        console.log('💾 Form state preserved');
      }
    } catch (error) {
      console.error('Failed to save form state:', error);
    }
  }

  /**
   * Restore form state from sessionStorage
   * Shows visual notification if state was restored
   */
  async restoreFormState() {
    try {
      const savedState = sessionStorage.getItem(this.formStateKey);
      if (!savedState) return;

      const formState = JSON.parse(savedState);

      // Check if state is recent (within last 24 hours)
      const ageInHours = (Date.now() - formState.timestamp) / (1000 * 60 * 60);
      if (ageInHours > 24) {
        console.log('⏰ Form state expired, clearing');
        this.clearFormState();
        return;
      }

      // Check if we're on a different YouTube video than the saved state
      let currentVideoId = null;
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.url && (tab.url.includes('youtube.com/watch?v=') || tab.url.includes('youtu.be/'))) {
          const url = new URL(tab.url);
          currentVideoId = url.searchParams.get('v');
        }
      } catch (error) {
        console.warn('Could not get current tab for video ID check:', error);
      }

      const savedVideoId = formState.videoData?.youtubeId || formState.videoData?.id;
      const isDifferentVideo = currentVideoId && savedVideoId && currentVideoId !== savedVideoId;

      console.log(`🔍 Form state check: current=${currentVideoId}, saved=${savedVideoId}, different=${isDifferentVideo}`);

      if (isDifferentVideo) {
        console.log(`🔄 Different video detected (saved: ${savedVideoId}, current: ${currentVideoId}), clearing old form state`);
        this.clearFormState();
        return;
      }

      // Restore form fields
      let fieldsRestored = false;

      if (formState.collection && this.elements.saveCollection) {
        this.elements.saveCollection.value = formState.collection;
        fieldsRestored = true;
      }

      if (formState.tags && this.elements.saveTags) {
        this.elements.saveTags.value = formState.tags;
        fieldsRestored = true;
      }

      if (formState.notes && this.elements.saveNotes) {
        this.elements.saveNotes.value = formState.notes;
        fieldsRestored = true;
      }

      if (formState.naturalLanguage && this.elements.saveNaturalLanguageInput) {
        this.elements.saveNaturalLanguageInput.value = formState.naturalLanguage;
        this.naturalLanguageValue = formState.naturalLanguage;
        fieldsRestored = true;
      }

      if (this.elements.saveAiConnections) {
        this.elements.saveAiConnections.checked = formState.findConnections;
      }

      // Only restore video data if we're on the same video
      if (formState.videoData && !isDifferentVideo) {
        this.videoData = formState.videoData;
        this.videoDataLoaded = true;
      }

      // Restore internal state
      if (formState.naturalLanguageValue) {
        this.naturalLanguageValue = formState.naturalLanguageValue;
      }

      if (formState.promptSuggestions && formState.promptSuggestions.length > 0) {
        this.promptSuggestions = formState.promptSuggestions;
      }

      // Show notification if any fields were restored
      if (fieldsRestored) {
        const ageText = ageInHours < 1 
          ? 'a few minutes ago'
          : `${Math.round(ageInHours)} hour${Math.round(ageInHours) > 1 ? 's' : ''} ago`;
        
        this.showFormRestoredNotification(ageText);
        console.log(`📥 Form state restored (saved ${ageText})`);
      }
    } catch (error) {
      console.error('Failed to restore form state:', error);
      // Clear corrupted state
      this.clearFormState();
    }
  }

  /**
   * Show visual notification that form state was restored
   * Auto-dismisses after 5 seconds
   */
  showFormRestoredNotification(ageText) {
    const statusEl = this.elements.saveStatus;
    if (!statusEl) return;

    statusEl.innerHTML = `
      <span style="display: inline-flex; align-items: center; gap: 8px;">
        <span>💾</span>
        <span>Draft restored from ${ageText}</span>
        <button 
          id="clear-draft-btn" 
          style="margin-left: 8px; padding: 2px 8px; font-size: 12px; cursor: pointer; background: var(--yt-shelf-surface-secondary); border: 1px solid var(--yt-shelf-border); border-radius: 4px;"
        >
          Clear Draft
        </button>
      </span>
    `;
    statusEl.className = 'yt-shelf-status yt-shelf-status--info';
    statusEl.classList.remove('yt-shelf-hidden');

    // Add click handler for clear draft button
    const clearBtn = document.getElementById('clear-draft-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.clearSaveForm();
        this.hideSaveStatus();
      });
    }

    // Auto-hide after 5 seconds
    setTimeout(() => {
      this.hideSaveStatus();
    }, 5000);
  }

  /**
   * Clear saved form state from sessionStorage
   */
  clearFormState() {
    try {
      sessionStorage.removeItem(this.formStateKey);
      console.log('🗑️ Form state cleared');
    } catch (error) {
      console.error('Failed to clear form state:', error);
    }
  }

  // ==================== END FORM STATE PRESERVATION ====================

  showSaveStatus(message, type = 'complete') {
    const statusEl = this.elements.saveStatus;
    if (!statusEl) return;

    statusEl.textContent = message;
    statusEl.className = `yt-shelf-status yt-shelf-status--${type}`;
    statusEl.classList.remove('yt-shelf-hidden');

    // Auto-hide after 3 seconds
    setTimeout(() => {
      this.hideSaveStatus();
    }, 3000);
  }

  hideSaveStatus() {
    if (this.elements.saveStatus) {
      this.elements.saveStatus.classList.add('yt-shelf-hidden');
    }
  }

  async createCollectionFromSave() {
    const name = prompt('Enter collection name:');
    if (!name) {
      // Reset select to previous value
      if (this.elements.saveCollection) {
        this.elements.saveCollection.value = this.collections[0]?.id || 'watch-later';
      }
      return;
    }

    const id = name.trim().toLowerCase().replace(/\s+/g, '-');
    const newCollection = {
      id,
      name: name.trim()
    };

    this.collections.push(newCollection);
    await this.populateSaveCollections();
    if (this.elements.saveCollection) {
      this.elements.saveCollection.value = newCollection.id;
    }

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

  // ==================== END SAVE TAB FUNCTIONALITY ====================

  // ==================== DETAIL VIEW FUNCTIONALITY ====================

  async openVideoDetailView(videoId) {
    console.log('📖 Opening detail view for video:', videoId);
    
    // Find video in loaded videos
    const video = this.videos.find(v => v.id === videoId || v.videoEntryId === videoId);
    
    if (!video) {
      console.error('Video not found:', videoId);
      return;
    }

    // Render detail view
    await this.renderVideoDetail(video);
    
    // Show detail view pane
    this.showDetailView();
  }

  showDetailView() {
    // Hide all other tab panes
    document.querySelectorAll('.tab-pane').forEach(pane => {
      pane.classList.remove('active');
    });
    
    // Show detail view pane
    if (this.elements.detailViewPane) {
      this.elements.detailViewPane.style.display = 'block';
      this.elements.detailViewPane.classList.add('active');
    }

    // Scroll to top of the sidepanel content container
    const contentContainer = document.querySelector('.sidepanel-content');
    if (contentContainer) {
      contentContainer.scrollTop = 0;
    }

    // Update current tab tracker
    this.currentTab = 'detailView';
  }

  async renderVideoDetail(video) {
    const content = this.elements.detailViewContent;
    if (!content) return;

    console.log('📊 Rendering video detail:', video.title);
    console.log('📦 Video data structure:', JSON.stringify({
      videoEntryId: video.videoEntryId || video.id,
      hasDescription: !!video.description,
      descriptionLength: video.description?.length || 0,
      hasAiInsights: !!video.aiInsights,
      aiInsights: video.aiInsights ? {
        suggestedCategoryId: video.aiInsights.suggestedCategoryId,
        suggestedTagIds: video.aiInsights.suggestedTagIds,
        hasSummary: !!video.aiInsights.summary,
        summaryLength: video.aiInsights.summary?.length || 0
      } : null,
      collections: video.collections,
      hasNotes: !!(video.userInputs?.notes || video.notes)
    }, null, 2));

    const thumbnail = video.thumbnailUrl || video.thumbnail || '';
    const thumbnailHtml = thumbnail 
      ? `<img src="${thumbnail}" alt="${this.escapeHtml(video.title)}" class="detail-thumbnail">`
      : `<div class="detail-thumbnail" style="display: flex; align-items: center; justify-content: center; font-size: 64px;">📹</div>`;

    // Format duration
    const duration = this.formatDuration(video.durationSeconds || video.duration);

    // Format dates
    const publishedDate = video.publishedAt || video.publishDate 
      ? new Date(video.publishedAt || video.publishDate).toLocaleDateString() 
      : 'Unknown';
    const savedDate = video.createdAt || video.savedAt
      ? new Date(video.createdAt || video.savedAt).toLocaleString()
      : 'Unknown';
    const lastWatched = video.lastWatchedAt || video.uiMetadata?.lastViewed
      ? new Date(video.lastWatchedAt || video.uiMetadata.lastViewed).toLocaleString()
      : 'Never';

    // Watch status badge
    const watchStatusClass = video.watchStatus ? `status-${video.watchStatus}` : '';
    const watchStatusBadge = video.watchStatus 
      ? `<span class="watch-status ${watchStatusClass}">${video.watchStatus}</span>`
      : '';

    // Get watch progress from v3 schema (uiMetadata.watchProgress) or fallback
    const watchProgress = video.uiMetadata?.watchProgress || video.watchPercent || 0;

    // Build HTML
    let html = `
      <div class="detail-hero">
        ${thumbnailHtml}
        <div class="detail-title">${this.escapeHtml(video.title)}</div>
        <div class="detail-channel">${this.escapeHtml(video.channelTitle || video.channel || 'Unknown Channel')}</div>
      </div>

      <div class="detail-actions">
        <button class="yt-shelf-btn yt-shelf-btn--primary" onclick="window.open('${video.canonicalUrl || video.url}', '_blank')">
          ▶️ Watch on YouTube
        </button>
        <button class="yt-shelf-btn yt-shelf-btn--secondary" id="editVideoBtn">
          ✏️ Edit
        </button>
        <button class="yt-shelf-btn yt-shelf-btn--secondary" id="deleteVideoDetailBtn">
          🗑️ Delete
        </button>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">📊 Metadata</div>
        <div class="detail-meta-grid">
          <div class="detail-meta-item">
            <div class="detail-meta-label">Watch Status</div>
            <div class="detail-meta-value">${watchStatusBadge || 'Unwatched'}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Watch Progress</div>
            <div class="detail-meta-value">${watchProgress}%</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Duration</div>
            <div class="detail-meta-value">${duration}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Published</div>
            <div class="detail-meta-value">${publishedDate}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Saved</div>
            <div class="detail-meta-value">${savedDate}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Last Watched</div>
            <div class="detail-meta-value">${lastWatched}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Video ID</div>
            <div class="detail-meta-value" style="font-family: monospace; font-size: 11px;">${this.escapeHtml(video.youtubeId || 'N/A')}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Entry ID</div>
            <div class="detail-meta-value" style="font-family: monospace; font-size: 11px;">${this.escapeHtml(video.id || video.videoEntryId || 'N/A')}</div>
          </div>
        </div>
      </div>
    `;

    // Description
    if (video.description) {
      html += `
        <div class="detail-section">
          <div class="detail-section-title">📝 Description</div>
          <div class="detail-description">${this.escapeHtml(video.description)}</div>
        </div>
      `;
    }

    // Collections (v3 schema: resolve IDs to names)
    if (video.collections && video.collections.length > 0) {
      const collectionNames = video.collections
        .map(collId => {
          const collection = this.collections.find(c => c.collectionId === collId || c.id === collId);
          return collection ? collection.name : collId;
        })
        .filter(Boolean);
      
      if (collectionNames.length > 0) {
        const collectionBadges = collectionNames
          .map(name => `<span class="detail-tag">📁 ${this.escapeHtml(name)}</span>`)
          .join('');
        html += `
          <div class="detail-section">
            <div class="detail-section-title">📁 Collections</div>
            <div class="detail-tags">${collectionBadges}</div>
          </div>
        `;
      }
    }

    // Category (v3 schema: resolve ID to name from aiInsights)
    if (video.aiInsights?.suggestedCategoryId || video.categoryId) {
      const categoryId = video.aiInsights?.suggestedCategoryId || video.categoryId;
      console.log('📂 Resolving category ID:', categoryId);
      // Try to get category name from repository
      try {
        const categoryRepo = this.getCategoryRepository();
        if (categoryRepo) {
          const category = await categoryRepo.findById(categoryId);
          console.log('📂 Resolved category:', category);
          if (category) {
            html += `
              <div class="detail-section">
                <div class="detail-section-title">📂 Category</div>
                <div class="detail-tags"><span class="detail-tag">${this.escapeHtml(category.name)}</span></div>
              </div>
            `;
          }
        }
      } catch (error) {
        console.error('Failed to load category:', error);
      }
    }

    // Tags (v3 schema: resolve IDs to names)
    console.log('🔍 Detail view - video.aiInsights:', JSON.stringify({
      exists: !!video.aiInsights,
      suggestedCategoryId: video.aiInsights?.suggestedCategoryId,
      suggestedTagIds: video.aiInsights?.suggestedTagIds
    }, null, 2));
    
    if (video.aiInsights?.suggestedTagIds && video.aiInsights.suggestedTagIds.length > 0) {
      try {
        const tagRepo = this.getTagRepository();
        if (tagRepo) {
          console.log('🏷️ Resolving tag IDs:', video.aiInsights.suggestedTagIds);
          const tagPromises = video.aiInsights.suggestedTagIds.map(tagId => 
            tagRepo.findById(tagId).catch(() => null)
          );
          const tags = await Promise.all(tagPromises);
          console.log('🏷️ Resolved tags:', tags);
          const tagNames = tags.filter(Boolean).map(t => t.name);
          
          if (tagNames.length > 0) {
            const tagBadges = tagNames
              .map(name => `<span class="detail-tag">${this.escapeHtml(name)}</span>`)
              .join('');
            html += `
              <div class="detail-section">
                <div class="detail-section-title">🏷️ Tags</div>
                <div class="detail-tags">${tagBadges}</div>
              </div>
            `;
          }
        }
      } catch (error) {
        console.error('Failed to load tags:', error);
      }
    }

    // Personal Notes (v3 schema: check userInputs.notes or root level)
    const notes = video.userInputs?.notes || video.notes;
    if (notes) {
      html += `
        <div class="detail-section">
          <div class="detail-section-title">📋 Personal Notes</div>
          <div class="detail-notes">${this.escapeHtml(notes)}</div>
        </div>
      `;
    }

    // AI Summary (v3 schema: from aiInsights.summary)
    if (video.aiInsights?.summary) {
      html += `
        <div class="detail-section">
          <div class="detail-section-title">🤖 AI Summary</div>
          <div class="detail-description">${this.escapeHtml(video.aiInsights.summary)}</div>
        </div>
      `;
    }

    // AI Insights (when available)
    if (video.aiInsights) {
      html += this.renderAIInsightsSection(video.aiInsights);
    }

    // Knowledge Connections (when available)
    if (video.connections) {
      html += this.renderConnectionsSection(video.connections);
    }

    // UI Metadata (view count, bookmarks, etc.)
    if (video.uiMetadata) {
      html += this.renderUIMetadataSection(video.uiMetadata);
    }

    content.innerHTML = html;

    // Attach event handlers
    this.attachDetailViewHandlers(video);
  }

  renderAIInsightsSection(aiInsights) {
    if (!aiInsights) return '';

    let html = `
      <div class="detail-section">
        <div class="detail-section-title">🤖 AI Insights</div>
    `;

    const status = aiInsights.processingStatus || 'offline';
    const confidence = typeof aiInsights.confidence === 'number' 
      ? `${Math.round(aiInsights.confidence * 100)}%` 
      : 'N/A';
    const lastProcessed = aiInsights.lastProcessed 
      ? new Date(aiInsights.lastProcessed).toLocaleString()
      : 'Never';
    const model = aiInsights.ollamaModel || 'N/A';

    html += `
      <div class="detail-meta-grid" style="margin-bottom: var(--yt-shelf-space-3);">
        <div class="detail-meta-item">
          <div class="detail-meta-label">Status</div>
          <div class="detail-meta-value">${this.escapeHtml(status)}</div>
        </div>
        <div class="detail-meta-item">
          <div class="detail-meta-label">Confidence</div>
          <div class="detail-meta-value">${confidence}</div>
        </div>
        <div class="detail-meta-item">
          <div class="detail-meta-label">Last Processed</div>
          <div class="detail-meta-value">${lastProcessed}</div>
        </div>
        <div class="detail-meta-item">
          <div class="detail-meta-label">Model</div>
          <div class="detail-meta-value">${this.escapeHtml(model)}</div>
        </div>
      </div>
    `;

    // Directional summaries
    if (aiInsights.directionalSummaries) {
      html += '<div class="detail-insights">';
      
      for (const [direction, summary] of Object.entries(aiInsights.directionalSummaries)) {
        if (summary && summary.trim()) {
          const label = direction.charAt(0).toUpperCase() + direction.slice(1);
          html += `
            <div class="detail-insight">
              <div class="detail-insight-label">${this.escapeHtml(label)} Perspective</div>
              <div class="detail-insight-text">${this.escapeHtml(summary)}</div>
            </div>
          `;
        }
      }
      
      html += '</div>';
    } else {
      html += '<div class="detail-empty">No AI insights generated yet.</div>';
    }

    html += '</div>';
    return html;
  }

  renderConnectionsSection(connections) {
    if (!connections) return '';

    let html = `
      <div class="detail-section">
        <div class="detail-section-title">🔗 Knowledge Connections</div>
    `;

    const hasConnections = connections.relatedVideos && connections.relatedVideos.length > 0;
    const hasPrereqs = connections.learningPath?.prerequisites?.length > 0;
    const hasNextSteps = connections.learningPath?.nextSteps?.length > 0;

    if (!hasConnections && !hasPrereqs && !hasNextSteps) {
      html += '<div class="detail-empty">No connections discovered yet.</div>';
    } else {
      // Related videos
      if (hasConnections) {
        html += `
          <div style="margin-bottom: var(--yt-shelf-space-3);">
            <div class="detail-meta-label" style="margin-bottom: var(--yt-shelf-space-2);">Related Videos</div>
            <div class="detail-connections">
        `;
        connections.relatedVideos.slice(0, 5).forEach(relatedId => {
          html += `
            <div class="detail-connection-item" data-video-id="${this.escapeHtml(relatedId)}">
              📹 ${this.escapeHtml(relatedId)}
            </div>
          `;
        });
        html += '</div></div>';
      }

      // Learning path
      if (hasPrereqs || hasNextSteps) {
        html += '<div style="margin-top: var(--yt-shelf-space-3);">';
        
        if (hasPrereqs) {
          html += `
            <div class="detail-meta-label" style="margin-bottom: var(--yt-shelf-space-2);">Prerequisites</div>
            <div class="detail-connections" style="margin-bottom: var(--yt-shelf-space-3);">
          `;
          connections.learningPath.prerequisites.forEach(prereqId => {
            html += `
              <div class="detail-connection-item" data-video-id="${this.escapeHtml(prereqId)}">
                ⬅️ ${this.escapeHtml(prereqId)}
              </div>
            `;
          });
          html += '</div>';
        }

        if (hasNextSteps) {
          html += `
            <div class="detail-meta-label" style="margin-bottom: var(--yt-shelf-space-2);">Next Steps</div>
            <div class="detail-connections">
          `;
          connections.learningPath.nextSteps.forEach(nextId => {
            html += `
              <div class="detail-connection-item" data-video-id="${this.escapeHtml(nextId)}">
                ➡️ ${this.escapeHtml(nextId)}
              </div>
            `;
          });
          html += '</div>';
        }
        
        html += '</div>';
      }
    }

    html += '</div>';
    return html;
  }

  renderUIMetadataSection(uiMetadata) {
    if (!uiMetadata) return '';

    // NOTE: These fields are populated by watching the video on YouTube
    // The content script tracks watch progress and updates these values
    const viewCount = uiMetadata.viewCount || 0;
    const lastViewed = uiMetadata.lastViewed 
      ? new Date(uiMetadata.lastViewed).toLocaleString()
      : 'Never';
    const bookmarked = uiMetadata.bookmarked ? '⭐ Yes' : 'No';

    return `
      <div class="detail-section">
        <div class="detail-section-title">📈 Usage Statistics</div>
        <div class="detail-meta-grid">
          <div class="detail-meta-item">
            <div class="detail-meta-label">View Count</div>
            <div class="detail-meta-value">${viewCount}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Last Viewed</div>
            <div class="detail-meta-value">${lastViewed}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Bookmarked</div>
            <div class="detail-meta-value">${bookmarked}</div>
          </div>
          <div class="detail-meta-item">
            <div class="detail-meta-label">Search Keywords</div>
            <div class="detail-meta-value">${uiMetadata.searchKeywords?.length || 0} keywords</div>
          </div>
        </div>
      </div>
    `;
  }

  attachDetailViewHandlers(video) {
    // Delete button
    const deleteBtn = document.getElementById('deleteVideoDetailBtn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', async () => {
        await this.deleteVideo(video.id || video.videoEntryId);
        this.switchTab('library'); // Go back to library after delete
      });
    }

    // Edit button - Open preview modal for editing
    const editBtn = document.getElementById('editVideoBtn');
    if (editBtn) {
      editBtn.addEventListener('click', async () => {
        console.log('📝 Opening edit modal for video:', video.videoEntryId || video.id);
        await this.openEditModalFromDetailView(video);
      });
    }

    // Connection item clicks
    document.querySelectorAll('.detail-connection-item').forEach(item => {
      item.addEventListener('click', () => {
        const videoId = item.dataset.videoId;
        if (videoId) {
          // Open detail view for the connected video
          this.openVideoDetailView(videoId);
        }
      });
    });
  }

  /**
   * Open preview modal for editing an existing video from detail view
   * @param {Object} video - Video entry to edit
   */
  async openEditModalFromDetailView(video) {
    try {
      console.log('🔧 Opening edit modal for video:', video.title);
      
      // Keep IDs as-is - PreviewModal's MultiSelectDropdown expects IDs in selected array
      const suggestedCategoryId = video.aiInsights?.suggestedCategoryId || null;
      const suggestedTagIds = video.aiInsights?.suggestedTagIds || [];
      
      console.log('📋 Passing IDs to PreviewModal:', {
        categoryId: suggestedCategoryId,
        tagIds: suggestedTagIds
      });

      // Prepare video data in the structure expected by PreviewModal.populate()
      // Structure must match: { metadata: {}, aiInsights: {}, userInputs: {}, validation: {} }
      const videoData = {
        metadata: {
          youtubeId: video.youtubeId,
          title: video.title,
          channelTitle: video.channelTitle,
          description: video.description || '',
          publishedAt: video.publishedAt,
          durationSeconds: video.durationSeconds,
          thumbnailUrl: video.thumbnailUrl,
          canonicalUrl: video.canonicalUrl
        },
        aiInsights: {
          summary: video.aiInsights?.summary || '',
          suggestedCategory: suggestedCategoryId, // Pass ID directly
          generatedTags: suggestedTagIds, // Pass IDs directly
          confidence: video.aiInsights?.confidence || 0,
          processingStatus: video.aiInsights?.processingStatus || 'complete',
          ollamaModel: video.aiInsights?.ollamaModel || null,
          lastProcessed: video.aiInsights?.lastProcessed || null,
          promptVersion: video.aiInsights?.promptVersion || null
        },
        userInputs: {
          collections: video.collections || [],
          tags: video.userInputs?.tags || video.tags || [],
          notes: video.userInputs?.notes || video.notes || '',
          naturalLanguageInput: video.userInputs?.naturalLanguageInput || ''
        },
        validation: {
          isValid: true,
          errors: [],
          isDuplicate: false
        }
      };

      console.log('📦 Prepared video data for edit:', {
        metadata: videoData.metadata,
        aiInsights: videoData.aiInsights,
        userInputs: videoData.userInputs
      });

      // Initialize preview modal if not already created
      if (!this.previewModal) {
        await this.initPreviewModal();
      }

      // Store the video entry ID for saving updates
      this.currentVideoEntryId = video.videoEntryId || video.id;
      console.log('📦 Stored videoEntryId for editing:', this.currentVideoEntryId);

      // Populate modal with video data
      await this.previewModal.populate(videoData);
      
      // Open modal
      this.previewModal.open();
      
    } catch (error) {
      console.error('❌ Failed to open edit modal:', error);
      this.showErrorBanner('Failed to open edit modal: ' + error.message);
    }
  }

  formatDuration(seconds) {
    if (!seconds) return 'Unknown';
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    } else {
      return `${minutes}:${String(secs).padStart(2, '0')}`;
    }
  }

  // ==================== END DETAIL VIEW FUNCTIONALITY ====================
}

// Initialize when DOM is loaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new SidePanelInterface();
  });
} else {
  new SidePanelInterface();
}