// popup.js - Vanilla JavaScript for Chrome Extension Popup
// No frameworks, no build tools, just pure JavaScript!

// Import AIStatusManager
import { AIStatusManager } from './lib/AIStatusManager.js';

class YouTubeKnowledgeShelfPopup {
  constructor() {
    this.statusManager = null;
    this.statusUnsubscribe = null;
    this.videoData = null;
    this.collections = [];
    this.currentTier = 1;
    this.ollamaAvailable = false;
    this.aiProcessing = false;
    this.aiElements = {
      section: null,
      status: null,
      insightsList: null,
      generateButton: null,
      metadata: null,
      promptGroup: null,
      promptInput: null,
      promptApply: null,
      promptSuggestions: null
    };
    this.currentVideoEntryId = null;
    this.naturalLanguageValue = '';
    this.promptSuggestions = [];
    this.stopWords = new Set([
      'the', 'and', 'that', 'this', 'with', 'from', 'have', 'about', 'into', 'while',
      'there', 'which', 'video', 'your', 'using', 'been', 'will', 'also', 'when', 'where',
      'what', 'does', 'like', 'into', 'over', 'then', 'than', 'some', 'very', 'much'
    ]);
    this.init();
  }

  async init() {
    // Load collections and check if we're on YouTube
    await this.initAIStatusManager();
    await this.detectTierStatus();
    this.setupAIEnhancements();
    await this.loadCollections();
    
    // Smart context detection
    const isYouTubeVideo = await this.checkIfYouTubeVideo();
    
    if (!isYouTubeVideo) {
      // Not on YouTube video → Show library view with manual sidepanel option
      this.showNonYouTubeView();
      return;
    }
    
    // On YouTube video → Show save form
    await this.checkCurrentTab();
    this.setupEventListeners();
    this.updateTierIndicators();
  }

  async initAIStatusManager() {
    try {
      if (this.statusManager) return;
      
      console.log('Initializing AIStatusManager...');
      
      const existing = window.__ytShelfStatusManager;
      if (existing && typeof existing.subscribe === 'function') {
        this.statusManager = existing;
      } else {
        this.statusManager = new AIStatusManager({
          enableRuntimeBridge: true,
          enableDomBridge: true,
          immediateSnapshotOnSubscribe: true,
          instanceId: 'popup'
        });
        window.__ytShelfStatusManager = this.statusManager;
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
            source: 'popup'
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
      console.error('AIStatusManager init failed:', error);
    }
  }
  
  async checkIfYouTubeVideo() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const url = tab?.url || '';
      
      // Check if URL matches YouTube video pattern
      return url.includes('youtube.com/watch?v=') || url.includes('youtu.be/');
    } catch (error) {
      console.error('Error checking tab:', error);
      return false;
    }
  }
  
  showNonYouTubeView() {
    const nonYoutubeView = document.getElementById('non-youtube-view');
    if (nonYoutubeView) {
      nonYoutubeView.classList.remove('yt-shelf-hidden');
    }
    
    // Set up manual sidepanel button if it exists
    const openLibraryBtn = document.getElementById('open-library-btn');
    if (openLibraryBtn) {
      openLibraryBtn.addEventListener('click', async () => {
        try {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          await chrome.sidePanel.open({ windowId: tab.windowId });
          window.close();
        } catch (error) {
          console.error('Failed to open sidepanel:', error);
        }
      });
    }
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

    this.updateAIControlsState();
  }

  // Navigation Header Component - Enhanced with menu system

  setupAIEnhancements() {
    const aiEnhancements = document.getElementById('ai-enhancements');
    if (this.currentTier >= 2) {
      if (aiEnhancements) {
        aiEnhancements.classList.remove('yt-shelf-hidden');
      }
      this.injectAIInsightsSection();
      this.injectNaturalLanguageSection();
      this.attachAIEventHandlers();
      this.clearAIInsights();
      this.updateAIControlsState();
    } else {
      if (aiEnhancements) {
        aiEnhancements.classList.add('yt-shelf-hidden');
      }
      if (this.aiElements.section) {
        this.aiElements.section.classList.add('yt-shelf-hidden');
      }
      if (this.aiElements.promptGroup) {
        this.aiElements.promptGroup.classList.add('yt-shelf-hidden');
      }
    }
  }

  injectAIInsightsSection() {
    if (this.aiElements.section) return;
    const videoForm = document.getElementById('video-form');
    if (!videoForm) return;

    const insertBefore = document.getElementById('ai-enhancements');
    const section = document.createElement('div');
    section.id = 'ai-insights-section';
    section.className = 'yt-shelf-card yt-shelf-ai-features yt-shelf-ai-insights';
    section.innerHTML = `
      <div class="yt-shelf-flex yt-shelf-justify-between yt-shelf-items-center">
        <div class="yt-shelf-font-semibold">🤖 AI Insights</div>
        <button type="button" class="yt-shelf-btn yt-shelf-btn--ghost yt-shelf-btn--sm" id="ai-generate-button">Generate Insights</button>
      </div>
      <div id="ai-insights-status" class="yt-shelf-text-sm yt-shelf-text-gray-600 yt-shelf-mt-2">AI enhancements activate when Ollama is connected.</div>
      <div id="ai-insights-meta" class="yt-shelf-text-xs yt-shelf-text-gray-500 yt-shelf-mt-2"></div>
      <div id="ai-insights-list" class="yt-shelf-mt-3"></div>
    `;

    if (insertBefore) {
      videoForm.insertBefore(section, insertBefore);
    } else {
      videoForm.appendChild(section);
    }

    this.aiElements.section = section;
    this.aiElements.status = section.querySelector('#ai-insights-status');
    this.aiElements.metadata = section.querySelector('#ai-insights-meta');
    this.aiElements.insightsList = section.querySelector('#ai-insights-list');
    this.aiElements.generateButton = section.querySelector('#ai-generate-button');
  }

  injectNaturalLanguageSection() {
    if (this.aiElements.promptGroup) return;
    const tagsField = document.getElementById('tags');
    if (!tagsField) return;
    const tagsGroup = tagsField.closest('.yt-shelf-form-group');
    if (!tagsGroup || !tagsGroup.parentNode) return;

    const group = document.createElement('div');
    group.id = 'natural-language-group';
    group.className = 'yt-shelf-form-group yt-shelf-ai-features';
    group.innerHTML = `
      <label for="natural-language-input" class="yt-shelf-label">Natural Language Guidance</label>
      <textarea id="natural-language-input" class="yt-shelf-textarea" placeholder="Describe what stood out, e.g. \"Focuses on machine learning basics for beginners\""></textarea>
      <div class="yt-shelf-form-hint">We use this description to refine AI summaries, tags, and connections.</div>
      <div class="yt-shelf-query-suggestions yt-shelf-hidden" id="natural-language-suggestions"></div>
      <button type="button" class="yt-shelf-btn yt-shelf-btn--ghost yt-shelf-btn--sm yt-shelf-mt-2" id="apply-natural-language">Use Suggestions for Tags</button>
    `;

    tagsGroup.parentNode.insertBefore(group, tagsGroup);

    this.aiElements.promptGroup = group;
    this.aiElements.promptInput = group.querySelector('#natural-language-input');
    this.aiElements.promptApply = group.querySelector('#apply-natural-language');
    this.aiElements.promptSuggestions = group.querySelector('#natural-language-suggestions');
  }

  attachAIEventHandlers() {
    if (this.aiElements.generateButton && !this.aiElements.generateButton.dataset.listenerBound) {
      this.aiElements.generateButton.addEventListener('click', () => this.handleGenerateInsightsClick());
      this.aiElements.generateButton.dataset.listenerBound = 'true';
    }

    if (this.aiElements.promptInput && !this.aiElements.promptInput.dataset.listenerBound) {
      this.aiElements.promptInput.addEventListener('input', () => this.handleNaturalLanguageInput());
      this.aiElements.promptInput.dataset.listenerBound = 'true';
    }

    if (this.aiElements.promptApply && !this.aiElements.promptApply.dataset.listenerBound) {
      this.aiElements.promptApply.addEventListener('click', () => this.applyPromptSuggestions());
      this.aiElements.promptApply.dataset.listenerBound = 'true';
    }
  }

  handleGenerateInsightsClick() {
    if (!this.ollamaAvailable) {
      this.showAIProcessingState('offline', 'AI offline. Start Ollama to enable insights.');
      return;
    }

    if (!this.currentVideoEntryId) {
      this.showAIProcessingState('error', 'Save this video first to generate insights.');
      return;
    }

    const preferences = this.getSelectedAIPreferences();
    this.triggerAIProcessing(this.currentVideoEntryId, preferences, this.naturalLanguageValue);
  }

  async triggerAIProcessing(videoEntryId, aiPreferences = {}, naturalInput = '') {
    if (!videoEntryId) return;
    if (!this.ollamaAvailable) {
      this.showAIProcessingState('offline', 'AI offline. Insights will generate once Ollama is running.');
      return;
    }

    if (this.aiProcessing) return;
    this.aiProcessing = true;
    this.setGenerateButtonState(true);
    this.showAIProcessingState('processing', 'Analyzing video with AI...');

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
        requestId: `popup-ai-${Date.now()}`,
        source: 'popup',
        tier: this.currentTier
      });

      if (response?.success && response.insights) {
        this.showAIInsights(response.insights);
      } else {
        throw new Error(response?.error || 'AI insights unavailable');
      }
    } catch (error) {
      console.error('AI processing failed:', error);
      const offline = /unavailable|offline|connect/i.test(error.message || '');
      this.showAIProcessingState(offline ? 'offline' : 'error', offline ? 'AI offline. Insights will generate once Ollama is running.' : 'AI processing failed. Try again later.');
    } finally {
      this.aiProcessing = false;
      this.setGenerateButtonState(false);
    }
  }

  showAIProcessingState(state, message) {
    const activeStates = ['processing', 'queued', 'pending'];
    this.aiProcessing = activeStates.includes(state);
    if (this.aiElements.status) {
      this.aiElements.status.textContent = message;
    }
    this.updateAIIndicator(state, message);
    this.setGenerateButtonState(this.aiProcessing);
  }

  updateAIIndicator(state, message) {
    const container = document.getElementById('ai-processing-status');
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

    const safeMessage = this.escapeHTML(message);
    container.classList.remove('yt-shelf-hidden');
    container.innerHTML = `
      <div class="yt-shelf-status yt-shelf-status--${stateClass}">
        ${prefix} ${safeMessage}
      </div>
    `;
  }

  handleAIStatusUpdate(payload) {
    if (!payload) return;

    const summary = payload.summary || {};
    const ollama = payload.ollama || {};
    const record = payload.record || this.pickActiveProcessing(payload.processing);

    let tierChanged = false;
    if (typeof summary.tier === 'number' && summary.tier !== this.currentTier) {
      this.currentTier = summary.tier;
      tierChanged = true;
    }

    let ollamaChanged = false;
    if (ollama.connected !== undefined && !!ollama.connected !== this.ollamaAvailable) {
      this.ollamaAvailable = !!ollama.connected;
      ollamaChanged = true;
    } else if (this.ollamaAvailable && ollama.connected === false) {
      this.ollamaAvailable = false;
      ollamaChanged = true;
    }

    if (tierChanged || ollamaChanged) {
      this.updateTierIndicators();
    }

    if (record && record.status) {
      const status = record.status;
      const message = record.message || this.buildStatusMessage(record);
      this.showAIProcessingState(status, message);

      if (status === 'complete' && record.results?.aiInsights) {
        this.showAIInsights(record.results.aiInsights);
      }
    } else if (ollama.message) {
      const state = ollama.connected ? 'idle' : 'offline';
      this.showAIProcessingState(state, ollama.message);
    }
  }

  pickActiveProcessing(records = []) {
    if (!Array.isArray(records) || records.length === 0) return null;
    const active = records.find(item => item && ['processing', 'queued', 'pending'].includes(item.status));
    return active || records[records.length - 1] || null;
  }

  buildStatusMessage(record) {
    if (!record) return 'AI status update.';
    if (record.message) return record.message;

    const task = record.currentTask || record.stage || 'AI processing';

    switch (record.status) {
      case 'queued':
        return `${this.formatTaskLabel(task)} queued. Waiting for AI capacity.`;
      case 'pending':
        return `${this.formatTaskLabel(task)} pending.`;
      case 'processing': {
        const progress = typeof record.progress === 'number' ? `${record.progress}% complete.` : 'in progress.';
        return `${this.formatTaskLabel(task)} ${progress}`;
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

  showAIInsights(result) {
    const aiData = result?.aiInsights || result;
    if (!aiData) {
      this.clearAIInsights();
      return;
    }

    if (this.aiElements.insightsList) {
      this.aiElements.insightsList.innerHTML = this.renderDirectionalSummaries(aiData);
    }

    if (this.aiElements.metadata) {
      const confidence = typeof aiData.confidence === 'number' ? `${Math.round(aiData.confidence * 100)}% confidence` : 'Confidence pending';
      const model = aiData.ollamaModel ? `Model: ${aiData.ollamaModel}` : '';
      const lastProcessed = aiData.lastProcessed ? `Processed: ${new Date(aiData.lastProcessed).toLocaleTimeString()}` : '';
      this.aiElements.metadata.textContent = [confidence, model, lastProcessed].filter(Boolean).join(' • ');
    }

    this.showAIProcessingState('complete', 'AI insights ready.');
  }

  renderDirectionalSummaries(aiInsights) {
    const summaries = aiInsights.directionalSummaries || {};
    const entries = Object.entries(summaries).filter(([, text]) => text && text.trim());

    if (entries.length === 0) {
      return '<div class="yt-shelf-text-sm yt-shelf-text-gray-600">AI insights will appear after analysis completes.</div>';
    }

    return entries.map(([direction, summary]) => {
      const label = direction.charAt(0).toUpperCase() + direction.slice(1);
      const safeLabel = this.escapeHTML(label);
      const safeSummary = this.escapeHTML(summary);
      return `
        <div class="yt-shelf-mb-3">
          <div class="yt-shelf-font-medium yt-shelf-text-primary">${safeLabel}</div>
          <div class="yt-shelf-text-sm yt-shelf-text-gray-700">${safeSummary}</div>
        </div>
      `;
    }).join('');
  }

  clearAIInsights() {
    if (this.aiElements.insightsList) {
      this.aiElements.insightsList.innerHTML = '<div class="yt-shelf-text-sm yt-shelf-text-gray-600">AI insights will appear once analysis finishes.</div>';
    }
    if (this.aiElements.metadata) {
      this.aiElements.metadata.textContent = '';
    }
  }

  async loadExistingAIInsights() {
    if (this.currentTier < 2 || !this.videoData?.id) {
      this.clearAIInsights();
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        kind: 'get-videos',
        payload: {},
        requestId: `popup-videos-${Date.now()}`,
        source: 'popup',
        tier: this.currentTier
      });

      if (response?.success && Array.isArray(response.videos)) {
        const existing = response.videos.find(video => video.youtubeId === this.videoData.id);
        if (existing) {
          this.currentVideoEntryId = existing.id || existing.videoEntryId || null;

          if (existing.aiInsights && existing.aiInsights.directionalSummaries) {
            this.showAIInsights(existing.aiInsights);
          } else if (existing.summary) {
            this.showAIInsights({
              directionalSummaries: { overview: existing.summary },
              confidence: 0.6,
              lastProcessed: existing.generatedAt
            });
          } else {
            this.clearAIInsights();
            this.showAIProcessingState(this.ollamaAvailable ? 'idle' : 'offline', this.ollamaAvailable ? 'Click Generate Insights to run AI analysis for this saved video.' : 'AI offline. Insights will generate once Ollama is running.');
          }
        } else {
          this.currentVideoEntryId = null;
          this.clearAIInsights();
          this.showAIProcessingState(this.ollamaAvailable ? 'idle' : 'offline', this.ollamaAvailable ? 'Save this video to generate AI insights.' : 'AI offline. Save now and insights will generate later.');
        }
      }
    } catch (error) {
      console.error('Failed to load AI insights:', error);
      this.showAIProcessingState('error', 'Unable to load AI insights. Try again later.');
    }
  }

  handleNaturalLanguageInput() {
    const value = this.aiElements.promptInput?.value?.trim() || '';
    this.naturalLanguageValue = value;

    if (!this.aiElements.promptSuggestions) return;

    if (!value) {
      this.promptSuggestions = [];
      this.aiElements.promptSuggestions.innerHTML = '';
      this.aiElements.promptSuggestions.classList.add('yt-shelf-hidden');
      return;
    }

    this.promptSuggestions = this.generateTagSuggestions(value);
    if (this.promptSuggestions.length === 0) {
      this.aiElements.promptSuggestions.innerHTML = '';
      this.aiElements.promptSuggestions.classList.add('yt-shelf-hidden');
      return;
    }

    this.aiElements.promptSuggestions.innerHTML = this.promptSuggestions
      .map(tag => `<span class="yt-shelf-badge yt-shelf-badge--info" data-suggestion="${tag}">${tag}</span>`)
      .join(' ');
    this.aiElements.promptSuggestions.classList.remove('yt-shelf-hidden');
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
    const tagsInput = document.getElementById('tags');
    if (!tagsInput) return;

    const existing = tagsInput.value
      .split(',')
      .map(tag => tag.trim())
      .filter(Boolean);

    const merged = Array.from(new Set([...existing, ...this.promptSuggestions]));
    tagsInput.value = merged.join(', ');
    this.showStatus('Added AI tag suggestions to tags field.', 'complete');
  }

  updateAIControlsState() {
    const aiReady = this.currentTier >= 2;

    if (this.aiElements.section) {
      this.aiElements.section.classList.toggle('yt-shelf-hidden', !aiReady);
    }

    if (this.aiElements.promptGroup) {
      this.aiElements.promptGroup.classList.toggle('yt-shelf-hidden', !aiReady);
    }

    this.setGenerateButtonState(this.aiProcessing);

    if (!aiReady) {
      this.showAIProcessingState('idle', 'AI enhancements are available on Tier 2.');
      return;
    }

    const message = this.ollamaAvailable
      ? 'AI ready. Generate insights or save the video to kick off automatic analysis.'
      : 'AI offline. Save now and insights will generate when Ollama is running.';
    this.showAIProcessingState(this.ollamaAvailable ? 'idle' : 'offline', message);
  }

  setGenerateButtonState(forceDisabled) {
    if (!this.aiElements.generateButton) return;
    const disabled = forceDisabled || !this.ollamaAvailable || this.currentTier < 2;
    this.aiElements.generateButton.disabled = disabled;
    this.aiElements.generateButton.title = disabled && !this.ollamaAvailable ? 'AI offline. Start Ollama to enable insights.' : 'Generate AI insights';
  }

  getSelectedAIPreferences() {
    return {
      generateSummary: document.getElementById('ai-summary')?.checked !== false,
      generateTags: document.getElementById('ai-tags')?.checked || false,
      findConnections: document.getElementById('ai-connections')?.checked || false
    };
  }

  handleAIAfterSave(video, formData) {
    if (this.currentTier < 2) return;

    this.currentVideoEntryId = video?.id || video?.videoEntryId || this.currentVideoEntryId;

    if (!this.ollamaAvailable) {
      this.showAIProcessingState('offline', 'AI offline. Insights will generate once Ollama is running.');
      return;
    }

    if (formData.requestAI && this.currentVideoEntryId) {
      this.triggerAIProcessing(this.currentVideoEntryId, formData.aiPreferences || {}, formData.naturalLanguageInput);
    } else if (this.currentVideoEntryId) {
      this.showAIProcessingState('idle', 'AI ready. Click Generate Insights to analyze this saved video.');
    }
  }

  escapeHTML(value) {
    const text = value == null ? '' : String(value);
    return text.replace(/[&<>"']/g, (char) => {
      switch (char) {
        case '&':
          return '&amp;';
        case '<':
          return '&lt;';
        case '>':
          return '&gt;';
        case '"':
          return '&quot;';
        case "'":
          return '&#39;';
        default:
          return char;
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

      await this.displayVideoInfo();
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
      await this.displayVideoInfo();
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

  async displayVideoInfo() {
    if (!this.videoData) return;

    document.getElementById('video-title').textContent = this.videoData.title;
    document.getElementById('video-channel').textContent = this.videoData.channel;

    if (this.currentTier >= 2) {
      const message = this.ollamaAvailable
        ? `Ready for AI analysis - Tier ${this.currentTier}`
        : 'AI offline. Save now and insights will generate when Ollama is running.';
      this.showAIProcessingState(this.ollamaAvailable ? 'idle' : 'offline', message);
      await this.loadExistingAIInsights();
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

    // Dropdown menu toggle
    const menuBtn = document.getElementById('menu-btn');
    const dropdownMenu = document.getElementById('dropdown-menu');
    
    if (menuBtn && dropdownMenu) {
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isVisible = dropdownMenu.style.display === 'block';
        dropdownMenu.style.display = isVisible ? 'none' : 'block';
      });
      
      // Close dropdown when clicking outside
      document.addEventListener('click', () => {
        dropdownMenu.style.display = 'none';
      });
    }

    // Navigation menu items to open sidepanel with specific tab
    const navItems = {
      'nav-library': 'library',
      'nav-collections': 'collections',
      'nav-chat': 'chat',
      'nav-settings': 'settings',
      'nav-library-btn': 'library',
      'nav-collections-btn': 'collections', 
      'nav-chat-btn': 'chat',
      'nav-settings-btn': 'settings'
    };

    Object.entries(navItems).forEach(([itemId, tabName]) => {
      const item = document.getElementById(itemId);
      if (item) {
        item.addEventListener('click', async (e) => {
          e.preventDefault();
          try {
            // Store the desired tab so sidepanel can read it on load
            await chrome.storage.local.set({ 'sidepanel-target-tab': tabName });
            
            const [currentTab] = await chrome.tabs.query({active: true, currentWindow: true});
            
            // Open sidepanel (it will read the target tab from storage)
            await chrome.sidePanel.open({windowId: currentTab.windowId});
            
            // Small delay before closing to ensure sidepanel loads
            setTimeout(() => window.close(), 100);
          } catch (error) {
            console.error('Failed to open sidepanel:', error);
            window.close();
          }
        });
      }
    });

    this.attachAIEventHandlers();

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
        requestAI: this.currentTier >= 2 && this.ollamaAvailable,
        naturalLanguageInput: this.naturalLanguageValue,
        promptSuggestions: this.promptSuggestions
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

      if (this.currentTier >= 2) {
        this.handleAIAfterSave(response.video, formData);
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
  // Search functionality removed - use sidepanel Library tab for searching
  
  setupSearchInterface_REMOVED() {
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