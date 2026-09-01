import { AIStatusManager } from '../lib/AIStatusManager.js';
import { PreviewModal } from '../lib/PreviewModal.js';
import { EmbeddingService } from '../services/EmbeddingService.js';
import { escapeHtml, formatDate, formatDuration, debounce } from './utils.js';

export class SaveTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
    this.videoData = null;
    this.currentVideoEntryId = null;
    this.formStateKey = 'yt-shelf-save-form-state';
    this.formStateSaveTimeout = null;
    this.naturalLanguageValue = '';
    this.promptSuggestions = [];
    this.aiProcessing = false;
    this.validationErrors = new Map();
    this.isFormValid = false;
    this.previewModal = null;
  }

  async init() {
    this.setupEventListeners();
    this.setupMessageListeners();
    this.setupFormStatePreservation();
    await this.initPreviewModal();
  }

  setupMessageListeners() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.kind === 'ai-progress') {
        if (this.previewModal && this.previewModal.isOpenState()) {
          this.previewModal.setLoading(true, message.payload.message);
        }
      }
    });
  }

  async checkYouTubeContext() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (tab && tab.url && (tab.url.includes('youtube.com/watch?v=') || tab.url.includes('youtu.be/'))) {
        console.log('📺 YouTube video detected, loading video data');
        await this.loadCurrentVideo(tab);
      } else {
        this.showSaveNotYoutube();
      }
    } catch (error) {
      console.error('Error checking YouTube context:', error);
    }
  }

  setupEventListeners() {
    if (this.elements.saveSubmitBtn) {
      this.elements.saveSubmitBtn.addEventListener('click', () => this.saveCurrentVideo());
    }
    if (this.elements.saveCancelBtn) {
      this.elements.saveCancelBtn.addEventListener('click', () => this.clearSaveForm());
    }
    if (this.elements.saveCollection) {
      this.elements.saveCollection.addEventListener('change', (e) => {
        if (e.target.value === 'new') {
          this.createCollectionFromSave();
        } else {
          this.validateSaveForm();
        }
      });
    }
    
    if (this.elements.saveVideoTitle) {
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
    if (this.elements.saveOpenExistingBtn) {
      this.elements.saveOpenExistingBtn.addEventListener('click', () => {
        const entryId = this.videoData?.savedEntryId || this.currentVideoEntryId;
        if (entryId) {
          console.log('📂 Opening existing library entry from save form:', entryId);
          this.sidePanel.openVideoDetailView(entryId);
        }
      });
    }
  }

  async initPreviewModal() {
    if (this.previewModal) return;

    this.previewModal = new PreviewModal({
      onSave: (data) => this.handlePreviewSave(data),
      onCancel: () => this.handlePreviewCancel(),
      onRegenerate: (field, feedback) => this.handlePreviewRegenerate(field, feedback),
      categoryRepository: this.sidePanel.categoryRepository,
      tagRepository: this.sidePanel.tagRepository,
      collectionRepository: this.sidePanel.collectionRepository
    });
    
    // Initialize modal
    // PreviewModal initializes itself in constructor
    this.sidePanel.previewModal = this.previewModal; // Expose to sidePanel if needed
  }

  async loadCurrentVideo(tab) {
    try {
      this.sidePanel.showProcessing('save-submit-loading');
      
      // Extract video ID
      const url = new URL(tab.url);
      let videoId = url.searchParams.get('v');
      
      // Handle short URLs
      if (!videoId && tab.url.includes('youtu.be/')) {
        videoId = url.pathname.slice(1);
      }
      
      if (!videoId) {
        this.showSaveNotYoutube();
        return;
      }

      // Check if video is already saved
      const response = await this.sidePanel.sendMessage({
        kind: 'check-video-saved',
        payload: { videoId }
      });

      // Get video metadata
      const metadata = await this.sidePanel.getVideoDataFromTab(tab.id);

      if (metadata) {
        this.videoData = metadata;
        this.videoData.youtubeId = videoId;
        this.videoData.isSaved = response?.saved || false;
        this.videoData.savedEntryId = response?.entryId || null;
        
        this.populateSaveForm(this.videoData);
        this.sidePanel.videoDataLoaded = true;
        this.sidePanel.videoData = this.videoData; // Sync with sidePanel
      } else {
        console.error('Failed to load video metadata');
        this.showSaveNotYoutube();
      }
    } catch (error) {
      console.error('Error loading current video:', error);
      this.showSaveNotYoutube();
    } finally {
      this.sidePanel.hideProcessing('save-submit-loading');
    }
  }

  populateSaveForm(videoData) {
    if (!videoData) return;

    // Show form, hide "not youtube" message
    if (this.elements.saveNotYoutube) this.elements.saveNotYoutube.style.display = 'none';
    if (this.elements.saveVideoForm) this.elements.saveVideoForm.style.display = 'block';

    // Populate fields
    if (this.elements.saveVideoTitle) this.elements.saveVideoTitle.textContent = videoData.title;
    if (this.elements.saveVideoChannel) this.elements.saveVideoChannel.textContent = videoData.channelTitle;
    
    if (this.elements.saveVideoThumbnail) {
      const thumbnailUrl = videoData.thumbnailUrl || `https://img.youtube.com/vi/${videoData.youtubeId}/mqdefault.jpg`;
      this.elements.saveVideoThumbnail.src = thumbnailUrl;
      // Belt-and-suspenders: if the derived/upstream URL ever fails to load,
      // fall back to the always-present hqdefault rather than a broken icon.
      this.elements.saveVideoThumbnail.onerror = () => {
        const id = videoData.youtubeId;
        if (id) this.elements.saveVideoThumbnail.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      };
      this.elements.saveVideoThumbnail.style.display = 'block';
    }

    // Update button state if already saved
    if (videoData.isSaved) {
      if (this.elements.saveSubmitBtn) {
        this.elements.saveSubmitBtn.textContent = 'Update Video';
        this.elements.saveSubmitBtn.classList.add('yt-shelf-btn--secondary');
      }
      // Show the "already in library" banner with a direct link to the existing entry.
      // The existing entry (DetailView) carries all regenerate controls; we surface it instead of
      // routing the user into a fresh re-save that would silently overwrite their saved data.
      if (this.elements.saveAlreadySavedBanner) {
        this.elements.saveAlreadySavedBanner.style.display = 'block';
      }
      this.currentVideoEntryId = videoData.savedEntryId;
    } else {
      if (this.elements.saveSubmitBtn) {
        this.elements.saveSubmitBtn.textContent = 'Save Video';
        this.elements.saveSubmitBtn.classList.remove('yt-shelf-btn--secondary');
      }
      if (this.elements.saveAlreadySavedBanner) {
        this.elements.saveAlreadySavedBanner.style.display = 'none';
      }
      this.currentVideoEntryId = null;
    }

    // Populate collections dropdown
    this.populateSaveCollections();
  }

  async populateSaveCollections() {
    const select = this.elements.saveCollection;
    if (!select) return;

    select.innerHTML = '';
    
    // Add default collections
    this.sidePanel.collections.forEach(collection => {
      const option = document.createElement('option');
      option.value = collection.collectionId || collection.id;
      option.textContent = collection.name;
      select.appendChild(option);
    });

    // Add "Create New" option
    const createOption = document.createElement('option');
    createOption.value = 'create-new';
    createOption.textContent = '+ Create New Collection';
    select.appendChild(createOption);
  }

  showSaveNotYoutube() {
    if (this.elements.saveVideoForm) this.elements.saveVideoForm.style.display = 'none';
    if (this.elements.saveNotYoutube) this.elements.saveNotYoutube.style.display = 'flex';
  }

  async saveCurrentVideo() {
    if (!this.videoData) return;

    // Validate form
    if (!this.validateSaveForm()) {
      this.showSaveStatus('Please fix validation errors', 'error');
      return;
    }

    // Open preview modal IMMEDIATELY with loading wheel so the user sees feedback.
    // Then populate it with complete data once AI processing finishes.
    if (!this.previewModal) {
      await this.initPreviewModal();
    }
    await this.previewModal.populate({
      metadata: {
        youtubeId: this.videoData.youtubeId,
        title: this.videoData.title,
        channelTitle: this.videoData.channelTitle,
        publishedAt: this.videoData.publishedAt,
        durationSeconds: this.videoData.durationSeconds,
        thumbnailUrl: this.videoData.thumbnailUrl,
        canonicalUrl: this.videoData.canonicalUrl,
        transcript: this.videoData.transcript || null,
        chapters: this.videoData.chapters || null
      },
      userInputs: {
        collections: [this.elements.saveCollection.value],
        tags: this.elements.saveTags.value.split(',').map(t => t.trim()).filter(Boolean),
        notes: this.elements.saveNotes.value,
        naturalLanguageInput: this.elements.saveNaturalLanguageInput.value,
        findConnections: this.elements.saveAiConnections?.checked || false
      },
      aiInsights: {
        summary: '',
        suggestedCategory: null,
        generatedTags: [],
        confidence: 0,
        processingStatus: 'pending'
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: !!this.currentVideoEntryId
      }
    });
    // Fix: Open modal first, then set loading state so the wheel appears on top of the modal.
    // The loading overlay is inside the modal element, so it's only visible when the modal is visible.
    this.previewModal.open();
    this.previewModal.setLoading(true, 'Generating AI insights...');

    // Fix: Await AI processing, then populate the modal with complete data.
    // Opening the modal in loading state first gives the user immediate feedback (loading wheel).
    // Awaiting insights before populating eliminates the race condition where sections=null
    // caused L2 embedding failure and transcript loss.
    if (this.sidePanel.ollamaStatus.connected) {
      try {
        const insights = await this.generateInsightsForPreview(this.videoData);
        if (insights) {
          // Re-populate modal with complete data (this also hides the loading wheel)
          await this.previewModal.populate({
            metadata: {
              youtubeId: this.videoData.youtubeId,
              title: this.videoData.title,
              channelTitle: this.videoData.channelTitle,
              publishedAt: this.videoData.publishedAt,
              durationSeconds: this.videoData.durationSeconds,
              thumbnailUrl: this.videoData.thumbnailUrl,
              canonicalUrl: this.videoData.canonicalUrl,
              transcript: insights._transcript || this.videoData.transcript || null,
              chapters: this.videoData.chapters || null
            },
            userInputs: {
              collections: [this.elements.saveCollection.value],
              tags: this.elements.saveTags.value.split(',').map(t => t.trim()).filter(Boolean),
              notes: this.elements.saveNotes.value,
              naturalLanguageInput: this.elements.saveNaturalLanguageInput.value,
              findConnections: this.elements.saveAiConnections?.checked || false
            },
            aiInsights: insights,
            validation: {
              isValid: true,
              errors: [],
              isDuplicate: !!this.currentVideoEntryId
            }
          });
          // Render category/tags chips (populate() only fills form fields, not chips)
          if (insights.suggestedCategoryName) {
            this.previewModal.setAISuggestedCategory(insights.suggestedCategoryName);
          }
          if (insights.suggestedTagNames) {
            this.previewModal.setAISuggestedTags(insights.suggestedTagNames);
          }
        }
      } catch (err) {
        console.warn('⚠️ AI insights generation failed, showing preview without them:', err.message);
        this.previewModal.showBanner('warning', 'AI unavailable — preview shows without summary');
      } finally {
        this.previewModal.setLoading(false);
      }
    } else {
      this.previewModal.setLoading(false);
    }
  }

  /**
   * Generate AI insights for preview WITHOUT requiring the modal to be open.
   * Returns the complete aiInsights object (with sections) or null on failure.
   * Extracted from generatePreviewInsights so it can be awaited.
   * @private
   */
  async generateInsightsForPreview(videoData) {
    const response = await this.sidePanel.sendMessage({
      kind: 'generate-preview-insights',
      payload: {
        videoMetadata: videoData,
        userContext: {
          naturalInput: this.elements.saveNaturalLanguageInput?.value || ''
        }
      }
    });

    if (response.success && response.insights) {
      // Update videoData so handlePreviewSave sees the same data
      if (response.transcript && videoData) {
        videoData.transcript = response.transcript;
      }
      if (response.insights && videoData) {
        videoData.aiInsights = response.insights;
      }
      // Return insights with transcript attached (for metadata)
      return {
        ...response.insights,
        _transcript: response.transcript || null
      };
    }
    return null;
  }

  async handlePreviewSave(data) {
    const isEditMode = !!this.currentVideoEntryId;
    console.log(`💾 ${isEditMode ? 'Updating' : 'Saving'} video...`);

    try {
      this.previewModal.setLoading(true);
      
      const sourceData = data.metadata || this.videoData;
      
      // Construct aiInsights from flat data (fall back to videoData.aiInsights set by preview)
      const previewInsights = this.videoData?.aiInsights || {};
      let aiInsights = {
        summary: data.summary || previewInsights.summary || '',
        // 014: carry the RS leaves (faithful extraction artifact) through to the save so they are
        // persisted to entry.sections and post-save regeneration can replay Step 3 from them. The
        // preview pipeline sets this.videoData.aiInsights.sections; dropping it is what made
        // post-save regen fall back to the full transcript pipeline (leaves never persisted).
        sections: previewInsights.sections || null,
        suggestedCategory: data.suggestedCategory || previewInsights.suggestedCategory || null,
        generatedTags: data.generatedTags || previewInsights.generatedTags || [],
        confidence: data.confidence || previewInsights.confidence || 0,
        ollamaModel: data.ollamaModel || previewInsights.ollamaModel || null,
        processingStatus: data.processingStatus || previewInsights.processingStatus || 'pending',
        lastProcessed: data.lastProcessed || previewInsights.lastProcessed || null,
        promptVersion: data.promptVersion || previewInsights.promptVersion || null
      };

      // Construct userInputs from flat data
      const userInputs = {
        collections: data.collections,
        tags: data.generatedTags, // In the new UI, tags are unified
        notes: data.notes,
        naturalLanguageInput: this.elements.saveNaturalLanguageInput?.value || '',
        findConnections: this.elements.saveAiConnections?.checked || false
      };

      // Resolve transcript: prefer what we already have (post-analysis store or modal data),
      // but if it's missing — e.g. this.videoData was replaced by a re-extraction on SPA nav —
      // fetch it from the active tab so it still reaches storage (Spec 013: transcript → storage).
      let transcript = this.videoData?.transcript || sourceData.transcript || null;
      if (!transcript && sourceData.youtubeId) {
        try {
          const txResp = await this.sidePanel.sendMessage({
            kind: 'get-transcript',
            payload: { youtubeId: sourceData.youtubeId }
          });
          if (txResp && txResp.success && txResp.transcript) {
            transcript = txResp.transcript;
            this.videoData.transcript = transcript; // cache for any later use
          }
        } catch (txErr) {
          console.warn('⚠️ Could not fetch transcript at save time:', txErr.message);
        }
      }

      // Prepare save payload
      const saveData = {
        videoEntryId: this.currentVideoEntryId || null, // Set when updating an existing entry (banner path)
        metadata: {
          youtubeId: sourceData.youtubeId,
          title: sourceData.title,
          channelTitle: sourceData.channelTitle,
          publishedAt: sourceData.publishedAt,
          durationSeconds: sourceData.durationSeconds,
          thumbnailUrl: sourceData.thumbnailUrl,
          canonicalUrl: sourceData.canonicalUrl,
          transcript: transcript || null
        },
        collection: data.collections[0], // Primary collection
        collections: data.collections,
        tags: data.generatedTags, // Unified tags
        notes: data.notes,
        aiInsights: aiInsights,
        userInputs: userInputs,
        savedAt: new Date().toISOString()
      };

      // Send to background
      const response = await this.sidePanel.sendMessage({
        kind: 'save-video',
        payload: saveData,
        requestId: `save-${Date.now()}`,
        source: 'sidepanel'
      });

      if (response && response.success) {
        this.previewModal.showBanner('success', '✅ Video saved successfully!');
        
        // Wait briefly
        await new Promise(resolve => setTimeout(resolve, 800));
        
        this.previewModal.markAsSaved(); // Mark as saved to prevent "unsaved changes" dialog
        this.previewModal.close();
        this.clearSaveForm();
        
        // Refresh library
        await this.sidePanel.loadLibraryData();
        
        // Show detail view
        if (response.video) {
          await this.sidePanel.openVideoDetailView(response.video.id || response.video.videoEntryId);
        }
      } else {
        throw new Error(response?.error || 'Save failed');
      }

    } catch (error) {
      console.error('Save failed:', error);
      this.previewModal.showBanner('error', `❌ Failed to save: ${error.message}`);
    } finally {
      this.previewModal.setLoading(false);
    }
  }

  handlePreviewCancel() {
    if (this.previewModal) {
      this.previewModal.close();
    }
  }

  async handlePreviewRegenerate(field, feedback) {
    console.log(`🔄 Regenerating ${field} with feedback:`, feedback);
    // Route to the correct backend handler:
    //  - saved entry  -> regenerate-ai-field (persists via repo)
    //  - unsaved preview -> generate-ai-field (preview only; the later Save persists it)
    // Both share the same single-field generation core, so behavior is identical.
    try {
      const videoEntryId = this.currentVideoEntryId || this.videoData?.videoEntryId || null;
      const isSaved = !!videoEntryId;
      const response = await this.sidePanel.sendMessage({
        kind: isSaved ? 'regenerate-ai-field' : 'generate-ai-field',
        payload: isSaved
          ? { videoEntryId, field, feedback }
          : { field, feedback, videoMetadata: this.videoData, currentValue: this.previewModal?.getData?.()[field] }
      });

      const newValue = response?.data?.newValue ?? response?.newValue;
      if (response && response.success && newValue != null) {
        return newValue;
      } else {
        throw new Error(response?.error || 'Regeneration failed');
      }
    } catch (error) {
      console.error('Regeneration error:', error);
      throw error;
    }
  }

  validateSaveForm() {
    let isValid = true;
    this.validationErrors.clear();

    // Validate Collection
    if (!this.elements.saveCollection.value) {
      this.validationErrors.set('collection', 'Please select a collection');
      isValid = false;
    }

    // Validate Tags (optional but check format)
    const tags = this.elements.saveTags.value;
    if (tags && tags.length > 500) {
      this.validationErrors.set('tags', 'Tags are too long');
      isValid = false;
    }

    this.isFormValid = isValid;
    
    // Update UI
    if (this.elements.saveSubmitBtn) {
      this.elements.saveSubmitBtn.disabled = !isValid;
    }

    return isValid;
  }

  clearSaveForm() {
    if (this.elements.saveTags) this.elements.saveTags.value = '';
    if (this.elements.saveNotes) this.elements.saveNotes.value = '';
    if (this.elements.saveNaturalLanguageInput) this.elements.saveNaturalLanguageInput.value = '';
    if (this.elements.saveCollection) this.elements.saveCollection.selectedIndex = 0;
    
    this.naturalLanguageValue = '';
    this.promptSuggestions = [];
    this.sidePanel.videoDataLoaded = false;
    this.hideSaveStatus();
    
    this.clearFormState();
  }

  setupFormStatePreservation() {
    const formFields = [
      { element: this.elements.saveCollection, property: 'value' },
      { element: this.elements.saveTags, property: 'value' },
      { element: this.elements.saveNotes, property: 'value' },
      { element: this.elements.saveNaturalLanguageInput, property: 'value' },
      { element: this.elements.saveAiConnections, property: 'checked' }
    ];

    formFields.forEach(({ element }) => {
      if (!element) return;
      const eventType = element.tagName === 'SELECT' ? 'change' : 'input';
      element.addEventListener(eventType, () => this.debounceSaveFormState());
    });
  }

  debounceSaveFormState() {
    if (this.formStateSaveTimeout) clearTimeout(this.formStateSaveTimeout);
    this.formStateSaveTimeout = setTimeout(() => this.saveFormState(), 500);
  }

  saveFormState() {
    try {
      const formState = {
        collection: this.elements.saveCollection?.value || '',
        tags: this.elements.saveTags?.value || '',
        notes: this.elements.saveNotes?.value || '',
        naturalLanguage: this.elements.saveNaturalLanguageInput?.value || '',
        findConnections: this.elements.saveAiConnections?.checked || false,
        videoData: this.videoData || null,
        timestamp: Date.now()
      };

      const hasData = formState.tags || formState.notes || formState.naturalLanguage;
      if (hasData) {
        sessionStorage.setItem(this.formStateKey, JSON.stringify(formState));
      }
    } catch (error) {
      console.error('Failed to save form state:', error);
    }
  }

  async restoreFormState() {
    try {
      const savedState = sessionStorage.getItem(this.formStateKey);
      if (!savedState) return;

      const formState = JSON.parse(savedState);
      const ageInHours = (Date.now() - formState.timestamp) / (1000 * 60 * 60);
      
      if (ageInHours > 24) {
        this.clearFormState();
        return;
      }

      // Check if video matches
      if (this.videoData && formState.videoData && this.videoData.youtubeId !== formState.videoData.youtubeId) {
        this.clearFormState();
        return;
      }

      // Restore fields
      if (formState.collection) this.elements.saveCollection.value = formState.collection;
      if (formState.tags) this.elements.saveTags.value = formState.tags;
      if (formState.notes) this.elements.saveNotes.value = formState.notes;
      if (formState.naturalLanguage) this.elements.saveNaturalLanguageInput.value = formState.naturalLanguage;
      if (this.elements.saveAiConnections) this.elements.saveAiConnections.checked = formState.findConnections;

      this.showFormRestoredNotification();
    } catch (error) {
      console.error('Failed to restore form state:', error);
      this.clearFormState();
    }
  }

  clearFormState() {
    sessionStorage.removeItem(this.formStateKey);
  }

  showFormRestoredNotification() {
    this.showSaveStatus('Draft restored', 'info');
  }

  showSaveStatus(message, type = 'complete') {
    const statusEl = this.elements.saveStatus;
    if (!statusEl) return;

    statusEl.textContent = message;
    statusEl.className = `yt-shelf-status yt-shelf-status--${type}`;
    statusEl.classList.remove('yt-shelf-hidden');

    setTimeout(() => this.hideSaveStatus(), 3000);
  }

  hideSaveStatus() {
    if (this.elements.saveStatus) {
      this.elements.saveStatus.classList.add('yt-shelf-hidden');
    }
  }

  async createCollectionFromSave() {
    const name = prompt('Enter collection name:');
    if (!name) {
      if (this.elements.saveCollection) {
        this.elements.saveCollection.value = this.sidePanel.collections[0]?.id || 'watch-later';
      }
      return;
    }

    const id = name.trim().toLowerCase().replace(/\s+/g, '-');
    const newCollection = { id, name: name.trim() };

    this.sidePanel.collections.push(newCollection);
    await this.populateSaveCollections();
    this.elements.saveCollection.value = newCollection.id;

    try {
      const response = await this.sidePanel.sendMessage({
        kind: 'create-collection',
        payload: newCollection
      });

      if (response && response.success && response.collection) {
        // Update the temporary collection with the real one from DB
        const index = this.sidePanel.collections.findIndex(c => c.id === newCollection.id);
        if (index !== -1) {
          this.sidePanel.collections[index] = response.collection;
          // Refresh dropdown to use the correct collectionId
          await this.populateSaveCollections();
          this.elements.saveCollection.value = response.collection.collectionId;
        }
      }
    } catch (error) {
      console.error('Error creating collection:', error);
    }
  }

  async handleGenerateInsightsClick() {
    if (!this.videoData) {
      this.showSaveStatus('No video loaded', 'error');
      return;
    }

    const statusManager = this.sidePanel.aiStatusManager;
    const statusEl = this.elements.saveAiStatus;
    
    try {
      statusManager.updateStatus(statusEl, 'loading', 'Generating insights...');
      
      const response = await this.sidePanel.sendMessage({
        kind: 'generate-insights',
        payload: {
          videoId: this.videoData.youtubeId,
          title: this.videoData.title
        }
      });

      if (response.success) {
        if (this.elements.saveNotes) {
          const currentNotes = this.elements.saveNotes.value;
          this.elements.saveNotes.value = currentNotes 
            ? `${currentNotes}\n\nAI Insights:\n${response.insights}`
            : `AI Insights:\n${response.insights}`;
            
          // Trigger input event for auto-save
          this.elements.saveNotes.dispatchEvent(new Event('input'));
        }
        statusManager.updateStatus(statusEl, 'success', 'Insights generated');
      } else {
        throw new Error(response.error || 'Failed to generate insights');
      }
    } catch (error) {
      console.error('Insight generation error:', error);
      statusManager.updateStatus(statusEl, 'error', 'Generation failed');
    }
  }

  async handleNaturalLanguageInput(e) {
    const input = e.target.value;
    this.naturalLanguageValue = input;
    
    // Clear existing suggestions
    const suggestionsContainer = this.elements.savePromptSuggestions;
    if (suggestionsContainer) {
      suggestionsContainer.innerHTML = '';
    }

    if (!input.trim()) return;

    // Simple keyword matching for suggestions
    // In a real implementation, this could call an AI service
    const keywords = {
      'summarize': 'Summarize this video focusing on key points',
      'extract': 'Extract code examples and technical details',
      'compare': 'Compare this with other videos in my collection',
      'explain': 'Explain the main concepts simply'
    };

    const matchedSuggestions = Object.entries(keywords)
      .filter(([key]) => input.toLowerCase().includes(key))
      .map(([_, value]) => value);

    if (matchedSuggestions.length > 0) {
      this.promptSuggestions = matchedSuggestions;
      this.renderPromptSuggestions();
    }
  }

  renderPromptSuggestions() {
    const container = this.elements.savePromptSuggestions;
    if (!container) return;

    container.innerHTML = '';
    this.promptSuggestions.forEach(suggestion => {
      const chip = document.createElement('div');
      chip.className = 'yt-suggestion-chip';
      chip.textContent = suggestion;
      chip.onclick = () => this.applyPromptSuggestion(suggestion);
      container.appendChild(chip);
    });
  }

  applyPromptSuggestion(suggestion) {
    if (this.elements.saveNaturalLanguageInput) {
      this.elements.saveNaturalLanguageInput.value = suggestion;
      this.naturalLanguageValue = suggestion;
      this.elements.saveNaturalLanguageInput.dispatchEvent(new Event('input'));
    }
    
    // Clear suggestions after selection
    const container = this.elements.savePromptSuggestions;
    if (container) {
      container.innerHTML = '';
    }
  }
}
