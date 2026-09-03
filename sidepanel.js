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
import { KnowledgeConnectionRepository } from './models/KnowledgeConnectionRepository.js';
import { VideoEntryRepository } from './models/VideoEntryRepository.js';
import { EmbeddingService } from './services/EmbeddingService.js';
import { Summarizer } from './services/Summarizer.js';
import PerformanceLogger from './lib/PerformanceLogger.js';
import { StudyRepository } from './models/StudyRepository.js';
import { SaveTab } from './sidepanel/SaveTab.js';
import { LibraryTab } from './sidepanel/LibraryTab.js';
import { SearchTab } from './sidepanel/SearchTab.js';
import { CollectionsTab } from './sidepanel/CollectionsTab.js';
import { StudiesTab } from './sidepanel/StudiesTab.js';
import { ChatTab } from './sidepanel/ChatTab.js';
import { AgentTab } from './sidepanel/AgentTab.js';
import { SettingsTab } from './sidepanel/SettingsTab.js';
import { DetailView } from './sidepanel/DetailView.js';
import { escapeHtml, formatDate, formatDuration, debounce } from './sidepanel/utils.js';

class SidePanelInterface {
  constructor() {
    // this.searchResults = []; // Moved to SearchTab
    this.collections = [];
    // this.videos = []; // Moved to LibraryTab
    this.chatSession = null;
    this.currentTab = 'save';
    this.statusManager = null;
    this.statusUnsubscribe = null;
    this.ollamaStatus = { connected: null, message: '' };
    
    // Initialize repositories
    this.categoryRepository = new CategoryRepository();
    this.tagRepository = new TagRepository();
    this.collectionRepository = new CollectionRepository();
    this.studyRepository = new StudyRepository();
    this.knowledgeConnectionRepo = new KnowledgeConnectionRepository();
    this.videoRepo = new VideoEntryRepository();
    
    // Preview modal instance for Detail View editing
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
      
      // Save Tab Elements
      saveNotYoutube: document.getElementById('save-not-youtube'),
      saveVideoForm: document.getElementById('save-video-form'),
      saveVideoTitle: document.getElementById('save-video-title'),
      saveVideoChannel: document.getElementById('save-video-channel'),
      saveVideoThumbnail: document.getElementById('save-video-thumbnail'),
      saveCollection: document.getElementById('save-collection'),
      saveTags: document.getElementById('save-tags'),
      saveNotes: document.getElementById('save-notes'),
      saveNaturalLanguageInput: document.getElementById('save-natural-language-input'),
      saveCancelBtn: document.getElementById('save-cancel-btn'),
      saveSubmitBtn: document.getElementById('save-submit-btn'),
      saveStatus: document.getElementById('save-status'),
      saveAlreadySavedBanner: document.getElementById('save-already-saved-banner'),
      saveOpenExistingBtn: document.getElementById('save-open-existing-btn'),
      saveAiStatusNotice: document.getElementById('save-ai-status-notice'),
      saveAiStatusText: document.getElementById('save-ai-status-text'),
      saveAiStatusDetails: document.getElementById('save-ai-status-details'),
      saveAiProcessingStatus: document.getElementById('save-ai-processing-status'),
      saveAiStatus: document.getElementById('save-ai-processing-status'),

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
    
    this.saveTab = new SaveTab(this);
    this.libraryTab = new LibraryTab(this);
    this.searchTab = new SearchTab(this);
    this.collectionsTab = new CollectionsTab(this);
    this.studiesTab = new StudiesTab(this);
    this.chatTab = new ChatTab(this);
    this.agentTab = new AgentTab(this);
    this.settingsTab = new SettingsTab(this);
    this.detailView = new DetailView(this);
    this.init();
  }

  async initChatComponents() {
    // Initialize chat tab if available
    if (this.chatTab) {
      // Chat tab initialization is handled in its own init method
      // but we can do any cross-component setup here if needed
      console.log('Chat components initialized');
    }
    
    // Initialize agent tab if available
    if (this.agentTab) {
      // Agent tab initialization is handled in its own init method
      console.log('Agent components initialized');
    }
  }

  async init() {
    console.log('Initializing Side Panel Interface...');
    
    // Set up event listeners
    this.setupEventListeners();
    this.saveTab.init();
    this.libraryTab.init();
    this.searchTab.init();
    this.collectionsTab.init();
    this.studiesTab.init();
    this.chatTab.init();
    this.agentTab.init();
    this.settingsTab.init();
    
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
      await this.saveTab.checkYouTubeContext();
    }
    
    // Restore form state AFTER YouTube context check to prevent conflicts
    // This ensures new video data loads before old form state is applied
    await this.saveTab.restoreFormState().catch(err => {
      console.error('Failed to restore form state:', err);
    });
    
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
        // Only react if we're on the Save tab
        if (this.currentTab !== 'save') return;

        // Trigger on URL change OR status complete (page loaded)
        if (changeInfo.url || changeInfo.status === 'complete') {
          // Only proceed if this is the active tab
          if (!tab.active) return;
          // NOTE: do NOT guard on youtube.com/watch here — checkYouTubeContext()
          // decides YouTube-vs-not internally. Guarding on YouTube URLs would
          // swallow same-tab navigation AWAY from YouTube (e.g. YT -> a non-YT
          // page), leaving the previous video's form stuck instead of showing
          // the "No YouTube Video Detected" page.

          const now = Date.now();
          if (now - lastUrlChangeTime < URL_CHANGE_THROTTLE) {
            return; // Throttled
          }
          lastUrlChangeTime = now;

          console.log('🔄 Tab navigation detected, re-checking YouTube context...');
          this.saveTab.videoDataLoaded = false;
          this.saveTab.videoData = null;

          // Wait for DOM to settle (longer delay for reliability)
          setTimeout(() => {
            this.saveTab.checkYouTubeContext();
          }, 500);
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
          this.saveTab.videoDataLoaded = false; // Reset to allow reload
          this.saveTab.videoData = null; // Clear old video data
          // Small delay to ensure tab is ready
          setTimeout(() => {
            this.saveTab.checkYouTubeContext();
          }, 300);
        }
      });
    }

    // Search functionality moved to SearchTab

    // Filters moved to SearchTab

    // Quick actions
    this.elements.captureCurrentVideo.addEventListener('click', 
      () => this.captureCurrentVideo()
    );

    // Open YouTube button
    const openYoutubeBtn = document.getElementById('openYoutubeBtn');
    if (openYoutubeBtn) {
      openYoutubeBtn.addEventListener('click', () => {
        chrome.tabs.create({url: 'https://www.youtube.com'});
      });
    }

    // Browse Library button
    const browseLibraryBtn = document.getElementById('browseLibraryBtn');
    if (browseLibraryBtn) {
      browseLibraryBtn.addEventListener('click', () => {
        const libraryTab = document.querySelector('[data-tab=library]');
        if (libraryTab) libraryTab.click();
      });
    }
    
    // createCollectionBtn listener moved to CollectionsTab

    // Library listeners moved to LibraryTab

    // Settings button
    const settingsBtn = document.getElementById('settingsBtn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => this.openSettings());
    }

    // Back to library button moved to LibraryTab

    // Chat functionality (requires AI connection) - T023
    if (this.elements.chatInput) {
      // T026: Enter to send (unless Shift+Enter for newline)
      this.elements.chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.chatTab.handleSendChatMessage();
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
          this.chatTab.handleNewChat();
        }
      });
    }
    if (this.elements.sendChatBtn) {
      this.elements.sendChatBtn.addEventListener('click', 
        () => this.chatTab.handleSendChatMessage()
      );
    }
    
    // New Chat button (T025)
    const newChatBtn = document.getElementById('new-chat-btn');
    if (newChatBtn) {
      newChatBtn.addEventListener('click', () => this.chatTab.handleNewChat());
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
          this.chatTab.handleNewChat();
        }
      }
    });

    // Settings
    document.getElementById('settingsBtn').addEventListener('click', 
      () => this.openSettings()
    );

    // Mode toggle
    document.querySelectorAll('.mode-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const mode = e.target.dataset.mode;
        this.switchTab(mode);
      });
    });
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

        case 'ai-progress':
          // Handled by SaveTab listener, ignore here to prevent warning
          break;

        case 'chat-stream-chunk':
          if (this.chatTab) {
            this.chatTab.handleStreamChunk(message.payload.chunk);
          }
          break;
          
        case 'agent-progress':
          if (this.agentTab) {
            this.agentTab.handleAgentProgress(message.payload);
          }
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

        case 'video-detected':
          // T025/F1: SPA navigation detected by content script (YouTube switches
          // watch pages via history.pushState, which does NOT fire tabs.onUpdated).
          // Re-extract the NEW video so the Save form shows its title/thumbnail.
          if (this.currentTab === 'save' && message.payload?.videoId) {
            console.log('🔄 SPA video change detected, reloading Save form for:', message.payload.videoId);
            this.saveTab.videoDataLoaded = false;
            this.saveTab.videoData = null;
            // Small delay to let the new page's DOM/player response settle
            setTimeout(() => {
              this.saveTab.checkYouTubeContext();
            }, 400);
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
      await this.libraryTab.loadData();
      
      
      // Load recent items for display
      await this.libraryTab.loadRecentItems();
      
    } catch (error) {
      console.error('Error loading initial data:', error);
    }
  }

  async loadLibraryData() {
    return this.libraryTab.loadData();
  }

  updateLibraryStats() {
    return this.libraryTab.updateLibraryStats();
  }

  renderLibrary() {
    return this.libraryTab.renderLibrary();
  }

  // sortVideos, addVideoCardHandlers, deleteVideo, createVideoCard moved to LibraryTab

  async loadRecentItems() {
    return this.libraryTab.loadRecentItems();
  }
  
  // displayRecentItems moved to LibraryTab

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

    // Detect busy state from message (concurrency queue)
    const isBusy = typeof statusData.message === 'string' && statusData.message.includes('busy');

    const indicator = this.elements.aiStatusIndicator;
    const text = this.elements.aiStatusText;

    // Update visual indicator
    indicator.className = 'ai-status-indicator';

    if (isBusy) {
      indicator.classList.add('ai-status-indicator--busy');
      text.textContent = statusData.message || 'AI busy';
    } else if (connected) {
      indicator.classList.add('ai-status-indicator--connected');
      text.textContent = 'AI online';
    } else {
      indicator.classList.add('ai-status-indicator--disconnected');
      text.textContent = 'AI offline';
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
      this.elements.chatStatus.textContent = 'Chat requires an AI connection — set one up in Settings';
    }

    
    
    // Trigger validation when Ollama status changes (affects form validity)
    if (this.currentTab === 'save' && this.saveTab.videoData) {
      this.saveTab.validateSaveForm();
    }
  }

  switchTab(tabName) {
    // Handle Mode Toggle Visibility
    const modeToggleContainer = document.getElementById('modeToggleContainer');
    const isAiMode = tabName === 'chat' || tabName === 'agent';
    
    if (modeToggleContainer) {
      modeToggleContainer.style.display = isAiMode ? 'flex' : 'none';
    }

    // Update active tab button
    document.querySelectorAll('.sidepanel-tab').forEach(tab => {
      tab.classList.remove('active');
      // If in AI mode (chat or agent), keep the "Chat" tab active
      if (isAiMode && tab.dataset.tab === 'chat') {
        tab.classList.add('active');
      } else if (tab.dataset.tab === tabName) {
        tab.classList.add('active');
      }
    });

    // Update active mode button if in AI mode
    if (isAiMode) {
      document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === tabName);
      });
    }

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
        if (!this.saveTab.videoDataLoaded) {
          this.saveTab.checkYouTubeContext();
        }
        break;
      case 'library':
        this.loadLibraryData();
        break;
      case 'collections':
        this.loadCollections();
        break;
      case 'studies':
        this.studiesTab.loadStudies();
        break;
      case 'chat':
        this.chatTab.initChatSession();
        break;
      case 'agent':
        // Agent tab initialization if needed
        break;
      case 'settings':
        this.settingsTab.loadSettings();
        break;
    }
  }

  async performSearch(query) {
    return this.searchTab.performSearch(query);
  }

  displaySearchResults(results) {
    return this.searchTab.displaySearchResults(results);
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
    this.collectionsTab.displayCollections(this.collections);
  }

  updateCollectionFilter() {
    this.searchTab.updateCollectionFilter();
    this.libraryTab.updateCollectionFilter();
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
        function: async () => {
          // All metadata is derived from the CURRENT video's player response
          // (ytInitialPlayerResponse) — NOT the DOM. The DOM (h1, #channel-name,
          // #description-text) lags on YouTube SPA navigation, so reading it
          // returned the PREVIOUS video's title/channel after an in-page switch.
          // The player response swaps in lockstep with the URL, so it's always
          // the current video. DOM/meta are last-resort fallbacks only.
          const urlId = new URLSearchParams(window.location.search).get('v');
          // On SPA navigation the player response may not have repainted yet at
          // call time — poll briefly for the response matching the URL's videoId.
          const waitForPlayer = async () => {
            for (let i = 0; i < 5; i++) {
              const pr = window.ytInitialPlayerResponse;
              const vd = pr?.videoDetails;
              if (vd && vd.videoId && (!urlId || vd.videoId === urlId)) return vd;
              if (i < 4) await new Promise(r => setTimeout(r, 200));
            }
            return window.ytInitialPlayerResponse?.videoDetails || null;
          };
          const vd = await waitForPlayer();

          const getTitle = () => {
            if (vd?.title) return vd.title;
            const t = document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
                      document.querySelector('h1.title yt-formatted-string');
            return t?.textContent?.trim() || document.title.replace(' - YouTube', '') || '';
          };
          const getChannel = () => {
            if (vd?.author) return vd.author;
            const c = document.querySelector('#owner #channel-name a') ||
                      document.querySelector('ytd-channel-name a');
            return c?.textContent?.trim() || 'Unknown Channel';
          };
          // NOTE (Spec 012): getDescription() removed. YouTube descriptions are
          // promo/SEO noise; not extracted, stored, or used anywhere.
          const getThumbnail = () => {
            if (!urlId) return '';
            return `https://i.ytimg.com/vi/${urlId}/hqdefault.jpg`;
          };
          const getDuration = () => {
            if (vd?.lengthSeconds) return parseInt(vd.lengthSeconds, 10) || 0;
            const meta = document.querySelector('meta[itemprop="duration"]');
            if (!meta) return 0;
            const m = meta.content.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
            if (!m) return 0;
            return (parseInt(m[1]) || 0) * 3600 + (parseInt(m[2]) || 0) * 60 + (parseInt(m[3]) || 0);
          };
          const getPublishedAt = () => {
            if (vd?.publishDate) return vd.publishDate;
            const meta = document.querySelector('meta[itemprop="datePublished"]');
            return meta ? meta.content : new Date().toISOString();
          };
          const getCanonicalUrl = () => {
            const link = document.querySelector('link[rel="canonical"]');
            return link ? link.href : window.location.href;
          };

          // Guard: if a player response exists but belongs to a different video
          // than the URL (shouldn't happen, but be safe), fall back to URL id.
          const videoId = (vd?.videoId && vd.videoId === urlId) ? vd.videoId : (urlId || vd?.videoId || '');

          return {
            title: getTitle(),
            channelTitle: getChannel(),
            thumbnailUrl: getThumbnail(),
            durationSeconds: getDuration(),
            publishedAt: getPublishedAt(),
            canonicalUrl: getCanonicalUrl(),
            youtubeId: videoId
          };
        }
      });
      
      return results[0]?.result;
    } catch (error) {
      console.error('Error getting video data from tab:', error);
      return null;
    }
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

  // debounce moved to utils.js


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
    return this.searchTab.applyFilters();
  }

  createCollection() {
    // This could open a modal or navigate to dashboard
    // For now, we'll send a message to handle it
    this.sendMessage({
      kind: 'create-collection',
      source: 'sidepanel'
    });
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
        return 'AI offline. Start your AI endpoint to resume analysis.';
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
    if (this.chatTab) {
      this.chatTab.addChatMessage(data.answer, 'assistant');
    }
  }

  async openVideoDetailView(videoId) {
    return this.detailView.openVideoDetailView(videoId);
  }

  // renderVideoDetailHTML moved to DetailView.js
  // renderAIInsightsSection moved to DetailView.js
  // renderConnectionsSection moved to DetailView.js
  // renderUIMetadataSection moved to DetailView.js
  // attachDetailViewHandlers moved to DetailView.js
  // openEditModalFromDetailView moved to DetailView.js

}

// Initialize when DOM is loaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new SidePanelInterface();
  });
} else {
  new SidePanelInterface();
}