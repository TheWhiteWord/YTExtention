import { ChatUI } from '../lib/ChatUI.js';
import { ConversationManager } from '../lib/ConversationManager.js';
import { VideoEntryRepository } from '../models/VideoEntryRepository.js';
import { StudyRepository } from '../models/StudyRepository.js';
import { escapeHtml } from './utils.js';

export class ChatTab {
  constructor(sidePanel) {
    this.sidePanel = sidePanel;
    this.elements = sidePanel.elements;
    this.chatSession = null;
    this.currentChatSessionId = null;
    this.chatUI = null;
    this.conversationManager = null;
    this.chatService = null;
    this.currentStreamingController = null;
    this.selectedContextItems = [];
    
    this.videoRepo = new VideoEntryRepository();
    this.studyRepo = new StudyRepository();
    this.contextModal = document.getElementById('contextSelectorModal');
    this.tempSelectedItems = new Set(); // For modal selection state
    this.tempItemData = {};
  }

  async init() {
    await this.initChatComponents();
    this.setupContextModalListeners();
  }

  /**
   * Initialize chat components (ChatService, ChatUI, ConversationManager)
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
        onRegenerateMessage: (messageId) => this.handleRegenerateMessage(messageId),
        onAddContext: (item) => this.handleAddContext(item),
        inputElement: this.elements.chatInput,
        onCommand: (cmd) => console.log('Command:', cmd)
      });
      
      // Initial render of context chips (empty state)
      this.renderContextChips();
      
      console.log('✅ Chat components initialized');
    } catch (error) {
      console.error('❌ Failed to initialize chat components:', error);
    }
  }

  setupContextModalListeners() {
    if (!this.contextModal) return;

    const closeBtn = document.getElementById('contextModalCloseBtn');
    const addBtn = document.getElementById('contextAddBtn');
    const searchInput = document.getElementById('contextSearchInput');
    const filterBtns = this.contextModal.querySelectorAll('.context-filter-btn');

    const closeModal = () => {
      this.contextModal.classList.remove('active');
      this.tempSelectedItems.clear();
      this.tempItemData = {};
      if (searchInput) searchInput.value = '';
    };

    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        this.addSelectedItemsFromModal();
        closeModal();
      });
    }

    // Search with debounce
    let debounceTimer;
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          this.searchContextItems(e.target.value);
        }, 300);
      });
    }

    // Filter buttons
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        // Re-search with new filter
        if (searchInput) {
            this.searchContextItems(searchInput.value, btn.dataset.filter);
        }
      });
    });
    
    // Close on click outside
    this.contextModal.addEventListener('click', (e) => {
        if (e.target === this.contextModal) {
            closeModal();
        }
    });
  }

  handleAddManualContext() {
    if (this.contextModal) {
      this.contextModal.classList.add('active');
      const searchInput = document.getElementById('contextSearchInput');
      if (searchInput) {
        searchInput.focus();
        this.searchContextItems('');
      }
      this.updateContextModalFooter();
    }
  }

  async searchContextItems(query, filterType = 'all') {
    const resultsGrid = document.getElementById('contextResultsGrid');
    const emptyState = document.getElementById('contextEmptyState');
    
    if (!resultsGrid) return;

    resultsGrid.innerHTML = '<div class="processing-indicator active"><div class="processing-spinner"></div><span>Searching...</span></div>';
    if (emptyState) emptyState.style.display = 'none';

    try {
      let items = [];
      
      // Get videos
      if (filterType === 'all' || filterType === 'video') {
        if (!query) {
          // Get recent videos
          const result = await this.videoRepo.searchWithPagination({ 
            limit: 20, 
            sortBy: 'updatedAt', 
            sortOrder: 'desc' 
          });
          items = result.items.map(item => ({ ...item, type: 'video' }));
        } else {
          const results = await this.videoRepo.search(query);
          items = results.map(item => ({ ...item, type: 'video' }));
        }
      }

      // Get studies
      if (filterType === 'all' || filterType === 'study') {
        try {
          const allStudies = await this.studyRepo.getAll();
          let studyItems = allStudies || [];
          
          if (query) {
            const lowerQuery = query.toLowerCase();
            studyItems = studyItems.filter(s => 
              s.title.toLowerCase().includes(lowerQuery) || 
              (s.tags && s.tags.some(t => t.toLowerCase().includes(lowerQuery)))
            );
          }
          
          // Map to common format
          const mappedStudies = studyItems.map(s => ({
            videoEntryId: s.studyId, // Use studyId as ID
            youtubeId: s.studyId,    // Use studyId as ID (for consistency check)
            title: s.title,
            channelTitle: 'Study Document', // Label for UI
            type: 'study',
            aiInsights: { summary: s.content ? (s.content.substring(0, 150) + '...') : '' }
          }));
          
          items = [...items, ...mappedStudies];
        } catch (err) {
          console.error('Failed to fetch studies:', err);
        }
      }
      
      this.renderContextSearchResults(items);
    } catch (error) {
      console.error('Search failed:', error);
      resultsGrid.innerHTML = '<div class="error-message">Search failed</div>';
    }
  }

  renderContextSearchResults(items) {
    const resultsGrid = document.getElementById('contextResultsGrid');
    const emptyState = document.getElementById('contextEmptyState');
    
    if (!resultsGrid) return;
    resultsGrid.innerHTML = '';

    if (items.length === 0) {
      if (emptyState) emptyState.style.display = 'flex';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    items.forEach(item => {
      // Check if already in main context OR in temp selection
      const isAlreadyInContext = this.selectedContextItems.some(i => i.id === item.youtubeId);
      const isTempSelected = this.tempSelectedItems.has(item.videoEntryId);
      const isSelected = isAlreadyInContext || isTempSelected;
      
      const card = document.createElement('div');
      card.className = `context-item-card ${isSelected ? 'selected' : ''}`;
      card.dataset.id = item.videoEntryId;
      
      // Determine status icon/text
      let statusIcon = '';
      if (isAlreadyInContext) statusIcon = '✓'; // Already added
      else if (isTempSelected) statusIcon = '✓'; // Selected to add
      
      const isStudy = item.type === 'study';
      const icon = isStudy ? '📖' : '🎥';
      const typeLabel = isStudy ? 'Study' : 'Video';
      
      card.innerHTML = `
        <div class="context-item-checkbox">
          ${statusIcon}
        </div>
        <div class="context-item-content">
          <div class="context-item-title">${escapeHtml(item.title)}</div>
          <div class="context-item-meta">
            <span class="context-item-type">
              <span>${icon}</span> ${typeLabel}
            </span>
            <span>${escapeHtml(item.channelTitle)}</span>
          </div>
        </div>
      `;

      if (!isAlreadyInContext) {
        card.addEventListener('click', () => {
          this.toggleItemSelection(item, card);
        });
      } else {
          card.style.opacity = '0.7';
          card.style.cursor = 'default';
          card.title = 'Already added to context';
      }

      resultsGrid.appendChild(card);
    });
  }

  toggleItemSelection(item, cardElement) {
    const id = item.videoEntryId;
    
    if (this.tempSelectedItems.has(id)) {
      this.tempSelectedItems.delete(id);
      delete this.tempItemData[id];
      cardElement.classList.remove('selected');
      cardElement.querySelector('.context-item-checkbox').textContent = '';
    } else {
      this.tempSelectedItems.add(id);
      this.tempItemData[id] = item;
      
      cardElement.classList.add('selected');
      cardElement.querySelector('.context-item-checkbox').textContent = '✓';
    }
    
    this.updateContextModalFooter();
  }

  updateContextModalFooter() {
    const countSpan = document.getElementById('contextSelectedCount');
    const addBtn = document.getElementById('contextAddBtn');
    
    const count = this.tempSelectedItems.size;
    if (countSpan) countSpan.textContent = count;
    if (addBtn) addBtn.disabled = count === 0;
  }

  addSelectedItemsFromModal() {
    this.tempSelectedItems.forEach(id => {
      const item = this.tempItemData[id];
      if (item) {
        this.handleAddContext({
          videoId: item.youtubeId, // For studies this is studyId
          id: item.videoEntryId,   // For studies this is studyId
          title: item.title,
          channelTitle: item.channelTitle,
          type: item.type || 'video',
          summary: item.aiInsights?.summary || ''
        });
      }
    });
  }

  handleStreamChunk(chunk) {
    if (this.currentStreamingController) {
      this.currentStreamingController.appendChunk(chunk);
    }
  }

  async initChatSession() {
    if (!this.sidePanel.ollamaStatus.connected) {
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

  /**
   * Handle send button click - T023
   * Orchestrates the full RAG pipeline with progress callbacks
   */
  async handleSendChatMessage() {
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
    
    // Parse /power command
    let actualQuestion = question;
    if (question.trim().startsWith('/power ')) {
      actualQuestion = question.trim().substring('/power '.length).trim();
      console.log('🔥 Power Mode enabled - forcing Depth 3');
    }
    
    // Render user message
    this.chatUI.renderUserMessage(question);
    
    try {
      // Disable input during processing
      this.setInputState(false);
      
      // Start AI message streaming
      this.currentStreamingController = this.chatUI.renderAIMessageStreaming();
      this.chatUI.showProgressIndicator('analyzing');
      
      // Gather context
      const context = {
        items: [...this.selectedContextItems],
        messages: [] // TODO: Implement history
      };

      // Send message to background
      const response = await this.sidePanel.sendMessage({
        kind: 'execute-chat',
        payload: {
          message: actualQuestion,
          context: context
        },
        source: 'sidepanel'
      });
      
      // Hide progress indicator
      this.chatUI.hideProgressIndicator();
      
      if (response.success) {
        const result = response.result;
        
        // Check for error in result
        if (result.type === 'error' || result.error) {
          const errorObj = result.error || { message: result.message || 'Unknown error' };
          throw errorObj;
        }
        
        // Finalize message
        if (this.currentStreamingController) {
          // If result has message (non-streaming fallback or final part), append it?
          if (result.message && !this.currentStreamingController.hasContent) {
             this.currentStreamingController.appendChunk(result.message);
          }
          
          this.currentStreamingController.finish(result.cards || []);
        }
        
        // Handle specific result types
        if (result.type === 'save-study') {
           // Show success
           console.log('✅ Study saved:', result.studyId);
        }
        
      } else {
        throw new Error(response.error || 'Chat execution failed');
      }
      
    } catch (error) {
      console.error('❌ Chat error:', error);
      
      // Hide progress indicator
      this.chatUI.hideProgressIndicator();
      
      // Show error
      if (error.code === 'OLLAMA_UNAVAILABLE') {
         this.chatUI.showError('OllamaOfflineError', error.message, {
           onRetry: async () => {
             // Attempt to reconnect via availability service (if accessible) or just retry the action
             // Since we don't have the message here easily, we might just trigger a check
             // For now, just log
             console.log('Retry clicked');
           }
         });
      } else if (this.currentStreamingController) {
        this.currentStreamingController.showError(this.formatChatError(error));
      } else {
        this.chatUI.showError(error.code || error.name || 'Error', this.formatChatError(error));
      }
      
    } finally {
      this.currentStreamingController = null;
      this.setInputState(true);
    }
  }

  async handleNewChat() {
    console.log('Starting new chat session...');
    this.currentChatSessionId = null;
    if (this.chatUI) {
      // this.chatUI.clearMessages(); // Assuming ChatUI has this
      if (this.elements.chatMessages) {
        this.elements.chatMessages.innerHTML = '';
      }
      // Show welcome message
      const welcomeCard = document.getElementById('chatWelcome');
      if (welcomeCard) {
        welcomeCard.style.display = 'block';
      }
    }
    this.setInputState(true);
  }

  /**
   * Handle source card click - Show video in overlay modal
   */
  async handleSourceClick(source) {
    console.log('📖 Opening source preview:', source);
    
    try {
      // Get full video entry from repository
      const { VideoEntryRepository } = await import('../models/VideoEntryRepository.js');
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
    // Delegate to sidePanel for rendering
    const bodyElement = overlay.querySelector('#videoOverlayBody');
    bodyElement.innerHTML = await this.sidePanel.detailView.renderVideoDetailHTML(video);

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

  addChatMessage(message, sender) {
    const container = this.elements.chatMessages;
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message chat-message--${sender}`;
    messageDiv.textContent = message;
    
    container.appendChild(messageDiv);
    container.scrollTop = container.scrollHeight;
  }

  setInputState(enabled) {
    if (this.elements.chatInput) {
      this.elements.chatInput.disabled = !enabled;
    }
    if (this.elements.sendChatBtn) {
      this.elements.sendChatBtn.disabled = !enabled;
    }
  }

  formatChatError(error) {
    return error.message || 'An unknown error occurred.';
  }

  async handleRegenerateMessage(messageId) {
    console.log('Regenerate message:', messageId);
    // TODO: Implement regeneration logic
  }

  handleAddContext(item) {
    // Check if already added
    if (this.selectedContextItems.some(i => i.id === item.videoId || i.id === item.id)) {
      return;
    }

    // Normalize item
    const contextItem = {
      id: item.videoId || item.id,
      title: item.title,
      type: item.type || 'video',
      summary: item.summary || item.chunkText || '',
      channelTitle: item.channelTitle || '',
      relevance: item.score || item.relevance || 1.0
    };

    this.selectedContextItems.push(contextItem);
    this.renderContextChips();
  }

  handleRemoveContext(itemId) {
    this.selectedContextItems = this.selectedContextItems.filter(i => i.id !== itemId);
    this.renderContextChips();
  }

  handleClearContext() {
    this.selectedContextItems = [];
    this.renderContextChips();
  }

  renderContextChips() {
    const container = document.getElementById('chat-context-chips');
    if (container && this.chatUI) {
      this.chatUI.renderContextChips(
        container, 
        this.selectedContextItems, 
        (id) => this.handleRemoveContext(id),
        () => this.handleClearContext(),
        () => this.handleAddManualContext()
      );
    }
  }
}
