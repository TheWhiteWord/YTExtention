import { ChatUI } from '../lib/ChatUI.js';
import { ConversationManager } from '../lib/ConversationManager.js';
// import { ChatService } from '../services/ChatService.js';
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
  }

  async init() {
    await this.initChatComponents();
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

  handleAddManualContext() {
    // Placeholder for future implementation
    console.log('Manual context addition requested');
    // Could show a toast or modal here later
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
}
