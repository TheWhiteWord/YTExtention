/**
 * ChatUI Component
 * =======================================================================
 * 
 * Message rendering component for Phase 8 conversational chat interface.
 * Handles user messages, AI messages with streaming, source attribution cards,
 * and progress indicators with 3-phase transitions.
 * 
 * Features:
 * - User message rendering with timestamp
 * - AI message streaming with token-by-token appending
 * - Source attribution cards with video metadata
 * - Progress indicators (3 phases: embedding → search → streaming)
 * - Message action handlers (copy, regenerate)
 * - Auto-scroll to bottom on new messages
 * - Error display for all error types
 * 
 * @version 1.0.0 - Phase 8
 * @license MIT
 */

export class ChatUI {
  /**
   * Create a ChatUI instance
   * @param {Object} options - Configuration options
   * @param {HTMLElement} options.messagesContainer - Container for chat messages (default: #chat-messages)
   * @param {HTMLElement} options.progressContainer - Container for progress indicator (default: #chat-progress)
   * @param {Function} options.onSourceClick - Callback when source card is clicked
   * @param {Function} options.onCopyMessage - Callback when message is copied
   * @param {Function} options.onRegenerateMessage - Callback when regenerate is clicked
   */
  constructor(options = {}) {
    // Configuration
    this.config = {
      messagesContainer: options.messagesContainer || document.getElementById('chat-messages'),
      progressContainer: options.progressContainer || document.getElementById('chat-progress'),
      onSourceClick: options.onSourceClick || (() => {}),
      onCopyMessage: options.onCopyMessage || (() => {}),
      onRegenerateMessage: options.onRegenerateMessage || (() => {}),
      onPowerModeToggle: options.onPowerModeToggle || (() => {}),
      inputElement: options.inputElement || null,
      onAddContext: options.onAddContext || (() => {}),
      onCommand: options.onCommand || (() => {})
    };

    // State
    this.messageCounter = 0;
    this.currentStreamingMessage = null;
    this.progressElement = null;
    this.isPowerMode = false;
    this.currentModelTier = null;
    this.toolProgressSteps = [];

    // Bind methods
    this.renderUserMessage = this.renderUserMessage.bind(this);
    this.renderAIMessageStreaming = this.renderAIMessageStreaming.bind(this);
    this.renderSources = this.renderSources.bind(this);
    this.showProgressIndicator = this.showProgressIndicator.bind(this);
    this.hideProgressIndicator = this.hideProgressIndicator.bind(this);
    this.scrollToBottom = this.scrollToBottom.bind(this);
    this.showError = this.showError.bind(this);
    this.showModelTierIndicator = this.showModelTierIndicator.bind(this);
    this.updateToolProgress = this.updateToolProgress.bind(this);
    this.setPowerMode = this.setPowerMode.bind(this);
    this.togglePowerMode = this.togglePowerMode.bind(this);

    // Initialize command palette if input element provided
    if (this.config.inputElement) {
      this.setupCommandPalette();
    }
  }

  /**
   * Setup command palette (T065)
   */
  setupCommandPalette() {
    const input = this.config.inputElement;
    if (!input) return;

    // Create palette element
    this.commandPalette = document.createElement('div');
    this.commandPalette.className = 'command-palette';
    
    // Ensure parent is relative for positioning
    if (input.parentNode && getComputedStyle(input.parentNode).position === 'static') {
      input.parentNode.style.position = 'relative';
    }
    
    if (input.parentNode) {
      input.parentNode.insertBefore(this.commandPalette, input);
    }

    this.commands = [
      { code: '/context', desc: 'Open context selector' },
      { code: '/clear-context', desc: 'Clear all context items' },
      { code: '/save-study', desc: 'Save conversation as study' },
      { code: '/save-note', desc: 'Save note to selected video' },
      { code: '/help', desc: 'Show help' }
    ];
    
    this.selectedCommandIndex = 0;
    this.visibleCommands = [];

    input.addEventListener('input', (e) => {
      const val = e.target.value;
      if (val.startsWith('/')) {
        this.showCommandPalette(val);
      } else {
        this.hideCommandPalette();
      }
    });

    input.addEventListener('keydown', (e) => {
      if (!this.commandPalette.classList.contains('active')) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.selectedCommandIndex = (this.selectedCommandIndex + 1) % this.visibleCommands.length;
        this.renderCommandItems();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.selectedCommandIndex = (this.selectedCommandIndex - 1 + this.visibleCommands.length) % this.visibleCommands.length;
        this.renderCommandItems();
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        // Only intercept if we have commands and user isn't just hitting enter to send
        if (this.visibleCommands.length > 0) {
          e.preventDefault();
          this.selectCommand(this.visibleCommands[this.selectedCommandIndex]);
        }
      } else if (e.key === 'Escape') {
        this.hideCommandPalette();
      }
    });
  }

  showCommandPalette(filterText) {
    this.visibleCommands = this.commands.filter(c => c.code.startsWith(filterText));
    if (this.visibleCommands.length === 0) {
      this.hideCommandPalette();
      return;
    }
    
    this.selectedCommandIndex = 0;
    this.renderCommandItems();
    this.commandPalette.classList.add('active');
  }

  hideCommandPalette() {
    if (this.commandPalette) {
      this.commandPalette.classList.remove('active');
    }
  }

  renderCommandItems() {
    this.commandPalette.innerHTML = '';
    this.visibleCommands.forEach((cmd, index) => {
      const item = document.createElement('div');
      item.className = `command-item ${index === this.selectedCommandIndex ? 'selected' : ''}`;
      item.innerHTML = `
        <span class="command-item-code">${cmd.code}</span>
        <span class="command-item-desc">${cmd.desc}</span>
      `;
      item.addEventListener('click', () => this.selectCommand(cmd));
      this.commandPalette.appendChild(item);
    });
  }

  selectCommand(cmd) {
    if (['/context', '/clear-context', '/help'].includes(cmd.code)) {
      this.config.inputElement.value = '';
      this.hideCommandPalette();
      this.config.onCommand(cmd.code);
    } else {
      this.config.inputElement.value = cmd.code + ' ';
      this.hideCommandPalette();
      this.config.inputElement.focus();
    }
  }

  /**
   * Render user message bubble
   * @param {string} text - User question
   * @param {Date|number|null} timestamp - Message timestamp (default: now)
   * @returns {HTMLElement} User message element
   */
  renderUserMessage(text, timestamp = null) {
    const messageId = `user-msg-${++this.messageCounter}`;
    const messageTime = timestamp ? new Date(timestamp) : new Date();
    
    const messageEl = document.createElement('div');
    messageEl.className = 'message user-message chat-message chat-message--user';
    messageEl.id = messageId;
    messageEl.setAttribute('data-sender', 'user');
    messageEl.setAttribute('data-timestamp', messageTime.toISOString());
    
    // Message header (timestamp)
    const header = document.createElement('div');
    header.className = 'message-header chat-message__header';
    
    const timestampEl = document.createElement('span');
    timestampEl.className = 'message-timestamp';
    timestampEl.textContent = this._formatTime(messageTime);
    header.appendChild(timestampEl);
    
    // Message content
    const content = document.createElement('div');
    content.className = 'message-content chat-message__content';
    content.textContent = text;
    
    messageEl.appendChild(header);
    messageEl.appendChild(content);
    
    // Append to container
    if (this.config.messagesContainer) {
      this.config.messagesContainer.appendChild(messageEl);
      this.scrollToBottom();
    }
    
    return messageEl;
  }

  /**
   * Render AI message with streaming support
   * @param {string|null} messageId - Optional message ID (auto-generated if null)
   * @returns {Object} Streaming controller with appendChunk(), finish(), showError() methods
   */
  renderAIMessageStreaming(messageId = null) {
    const msgId = messageId || `ai-msg-${++this.messageCounter}`;
    
    const messageEl = document.createElement('div');
    messageEl.className = 'message ai-message chat-message chat-message--ai';
    messageEl.id = msgId;
    messageEl.setAttribute('data-sender', 'ai');
    messageEl.setAttribute('data-timestamp', new Date().toISOString());
    
    // Message header (timestamp)
    const header = document.createElement('div');
    header.className = 'message-header chat-message__header';
    
    const timestampEl = document.createElement('span');
    timestampEl.className = 'message-timestamp';
    timestampEl.textContent = this._formatTime(new Date());
    header.appendChild(timestampEl);
    
    // Message content (initially empty)
    const content = document.createElement('div');
    content.className = 'message-content chat-message__content';
    content.setAttribute('data-streaming', 'true');
    
    messageEl.appendChild(header);
    messageEl.appendChild(content);
    
    // Append to container
    if (this.config.messagesContainer) {
      this.config.messagesContainer.appendChild(messageEl);
      this.scrollToBottom();
    }
    
    // Store reference to current streaming message and content
    this.currentStreamingMessage = messageEl;
    this.currentStreamingContent = content;
    
    // Stateful buffer for filtering <think> tags during streaming
    let buffer = '';
    let fullMarkdown = ''; // Store full markdown to preserve formatting
    let insideThinkTag = false;
    
    // Capture this context for scrollToBottom
    const self = this;
    
    // Return streaming controller
    return {
      /**
       * Append token chunk to streaming message
       * @param {string} chunk - Token chunk to append
       */
      appendChunk: (chunk) => {
        // On first chunk, hide progress indicator
        if (buffer === '' && fullMarkdown === '' && chunk) {
          self.hideProgressIndicator();
        }
        
        buffer += chunk;
        
        // Check for opening <think> tag
        if (buffer.includes('<think>') && !insideThinkTag) {
          insideThinkTag = true;
          // Display text before <think> tag
          const beforeTag = buffer.split('<think>')[0];
          if (beforeTag) {
            fullMarkdown += beforeTag;
            // Render markdown for accumulated text
            if (typeof marked !== 'undefined') {
              content.innerHTML = marked.parse(fullMarkdown);
            } else {
              content.textContent = fullMarkdown;
            }
          }
          buffer = '<think>' + buffer.split('<think>').slice(1).join('<think>');
        }
        
        // Check for closing </think> tag
        if (insideThinkTag && buffer.includes('</think>')) {
          insideThinkTag = false;
          // Discard everything up to and including </think>
          buffer = buffer.split('</think>').slice(1).join('</think>');
        }
        
        // Display buffered text if not inside a think tag
        if (!insideThinkTag && buffer) {
          fullMarkdown += buffer;
          // Render markdown for accumulated text
          if (typeof marked !== 'undefined') {
            content.innerHTML = marked.parse(fullMarkdown);
          } else {
            content.textContent = fullMarkdown;
          }
          buffer = '';
        }
        
        self.scrollToBottom();
      },
      
      /**
       * Finalize message and attach sources/actions
       * @param {Array<Object>} sources - Source attribution array
       * @param {Object} draft - Optional draft note object { content, videoIds }
       */
      finish: (sources = [], draft = null) => {
        // Clear streaming content reference
        if (self.currentStreamingContent === content) {
          self.currentStreamingContent = null;
        }
        
        content.removeAttribute('data-streaming');
        
        // Add sources if provided
        if (sources && sources.length > 0) {
          const sourcesEl = this.renderSources(sources);
          messageEl.appendChild(sourcesEl);
        }

        // Add Draft Save/Discard Button if present
        if (draft) {
          const draftActions = document.createElement('div');
          draftActions.className = 'chat-message__draft-actions';
          draftActions.style.marginTop = '12px';
          draftActions.style.display = 'flex';
          draftActions.style.gap = '8px';
          
          if (draft.status === 'saved') {
             // Discard Button
             const discardBtn = document.createElement('button');
             discardBtn.className = 'yt-shelf-btn yt-shelf-btn--ghost';
             discardBtn.innerHTML = '🗑️ Discard';
             discardBtn.onclick = () => {
               const cmd = `/discard-study ${JSON.stringify({ studyId: draft.studyId })}`;
               this.config.onCommand(cmd);
               discardBtn.disabled = true;
               discardBtn.innerHTML = '🗑️ Discarded';
             };
             draftActions.appendChild(discardBtn);
             
             // View Button (optional, since card is there, but good for clarity)
             const viewBtn = document.createElement('button');
             viewBtn.className = 'yt-shelf-btn yt-shelf-btn--primary';
             viewBtn.innerHTML = '📄 View Study';
             viewBtn.onclick = () => {
                chrome.tabs.create({
                  url: chrome.runtime.getURL(`study-viewer.html?id=${draft.studyId}`)
                });
             };
             draftActions.appendChild(viewBtn);

          } else {
             // Original Save Logic (for notes or legacy drafts)
             const saveBtn = document.createElement('button');
             saveBtn.className = 'yt-shelf-btn yt-shelf-btn--primary';
             
             if (draft.type === 'study') {
                saveBtn.innerHTML = '💾 Save Study';
                saveBtn.onclick = () => {
                  const cmd = `/confirm-save-study ${JSON.stringify(draft)}`;
                  this.config.onCommand(cmd);
                  saveBtn.disabled = true;
                  saveBtn.innerHTML = '⏳ Saving Study...';
                };
             } else {
                saveBtn.innerHTML = '💾 Save Note';
                saveBtn.onclick = () => {
                  const cmd = `/confirm-save-note ${JSON.stringify(draft)}`;
                  this.config.onCommand(cmd);
                  saveBtn.disabled = true;
                  saveBtn.innerHTML = '⏳ Saving...';
                };
             }
             draftActions.appendChild(saveBtn);
          }
          
          messageEl.appendChild(draftActions);
        }
        
        // Add action buttons
        const actionsEl = this._renderMessageActions(msgId);
        messageEl.appendChild(actionsEl);
        
        this.currentStreamingMessage = null;
        this.scrollToBottom();
      },
      
      /**
       * Show error in message
       * @param {string} errorMessage - Error text to display
       */
      showError: (errorMessage) => {
        content.textContent = '';
        content.innerHTML = `
          <div class="chat-message__error">
            <span class="chat-message__error-icon">⚠️</span>
            <span class="chat-message__error-text">${this._escapeHtml(errorMessage)}</span>
          </div>
        `;
        content.removeAttribute('data-streaming');
        messageEl.classList.add('chat-message--error');
        this.currentStreamingMessage = null;
      }
    };
  }

  /**
   * Render complete AI message (non-streaming)
   * @param {string} text - Complete AI response
   * @param {Array<Object>} sources - Source attribution array
   * @param {Date|number|null} timestamp - Message timestamp (default: now)
   * @returns {HTMLElement} AI message element
   */
  renderMessageComplete(text, sources = [], timestamp = null) {
    const controller = this.renderAIMessageStreaming();
    controller.appendChunk(text);
    controller.finish(sources);
    return this.currentStreamingMessage || this.config.messagesContainer?.lastElementChild;
  }

  /**
   * Render source attribution cards
   * @param {Array<Object>} sources - Array of Source objects from ChatService
   * @returns {HTMLElement} Sources container element
   */
  renderSources(sources) {
    const container = document.createElement('div');
    container.className = 'sources-container chat-message__sources';
    
    // Header
    const header = document.createElement('div');
    header.className = 'sources-header chat-message__sources-title';
    header.innerHTML = `📚 Sources (${sources.length}):`;
    container.appendChild(header);
    
    // Source cards grid
    const grid = document.createElement('div');
    grid.className = 'source-cards-grid';
    
    sources.forEach((source, index) => {
      const card = this._renderSourceCard(source, index + 1);
      grid.appendChild(card);
    });
    
    container.appendChild(grid);
    
    return container;
  }

  /**
   * Render individual source card
   * @private
   * @param {Object} source - Source object
   * @param {number} sourceNumber - Source citation number (1-based)
   * @returns {HTMLElement} Source card element
   */
  _renderSourceCard(source, sourceNumber) {
    const card = document.createElement('div');
    card.className = 'source-card yt-shelf-card yt-shelf-card--interactive';
    card.setAttribute('data-video-id', source.videoId);
    card.setAttribute('data-chunk-number', source.chunkNumber);
    
    // Source number badge
    const badge = document.createElement('div');
    badge.className = 'source-number';
    badge.textContent = sourceNumber;
    
    // Source content
    const content = document.createElement('div');
    content.className = 'source-content';
    
    // Title
    const title = document.createElement('div');
    title.className = 'source-title source-card__title';
    title.textContent = source.title;
    
    // Meta info (channel, chunk type, similarity score)
    const meta = document.createElement('div');
    meta.className = 'source-meta source-card__meta';
    
    const metaParts = [
      source.channelTitle,
      `Chunk ${source.chunkNumber}`,
      `${Math.round(source.score * 100)}% match`
    ];
    
    // Add chunk type badge
    const chunkTypeBadge = document.createElement('span');
    chunkTypeBadge.className = `source-card__chunk-type source-card__chunk-type--${source.chunkType}`;
    
    if (source.chunkType === 'study') {
      chunkTypeBadge.textContent = '📄 Study';
    } else {
      chunkTypeBadge.textContent = source.chunkType === 'transcript' ? '📝 Transcript' : '📄 Summary';
    }
    
    meta.innerHTML = `
      ${metaParts.join(' • ')}
      ${chunkTypeBadge.outerHTML}
    `;
    
    // Timestamp link (if transcript)
    if (source.chunkType === 'transcript' && source.timestamp !== null) {
      const timestampLink = document.createElement('a');
      timestampLink.className = 'source-card__timestamp';
      timestampLink.href = '#';
      timestampLink.textContent = `@ ${this._formatTimestamp(source.timestamp)}`;
      timestampLink.addEventListener('click', (e) => {
        e.preventDefault();
        // Open video at timestamp (implement via callback)
        window.open(
          `https://www.youtube.com/watch?v=${source.videoId}&t=${Math.floor(source.timestamp)}s`,
          '_blank'
        );
      });
      meta.appendChild(document.createTextNode(' • '));
      meta.appendChild(timestampLink);
    }
    
    // Chunk preview (optional)
    if (source.chunkText) {
      const preview = document.createElement('div');
      preview.className = 'source-card__preview';
      preview.textContent = this._truncateText(source.chunkText, 100);
      content.appendChild(title);
      content.appendChild(meta);
      content.appendChild(preview);
    } else {
      content.appendChild(title);
      content.appendChild(meta);
    }
    
    // Preview button
    const previewBtn = document.createElement('button');
    previewBtn.className = 'preview-btn yt-shelf-btn yt-shelf-btn--ghost yt-shelf-btn--sm';
    previewBtn.innerHTML = '👁️ Preview';
    previewBtn.addEventListener('click', () => {
      this.config.onSourceClick(source);
    });
    
    // Add Context button (T067)
    const addContextBtn = document.createElement('button');
    addContextBtn.className = 'add-context-btn yt-shelf-btn yt-shelf-btn--ghost yt-shelf-btn--sm';
    addContextBtn.innerHTML = '➕ Add Context';
    addContextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.config.onAddContext) {
        this.config.onAddContext(source);
        addContextBtn.classList.add('added');
        addContextBtn.innerHTML = '✅ Added';
        addContextBtn.disabled = true;
      }
    });

    const actionsContainer = document.createElement('div');
    actionsContainer.className = 'source-card__actions';
    actionsContainer.appendChild(previewBtn);
    actionsContainer.appendChild(addContextBtn);
    
    card.appendChild(badge);
    card.appendChild(content);
    card.appendChild(actionsContainer);
    
    return card;
  }

  /**
   * Render message action buttons (copy, regenerate)
   * @private
   * @param {string} messageId - Message ID
   * @returns {HTMLElement} Actions container
   */
  _renderMessageActions(messageId) {
    const actions = document.createElement('div');
    actions.className = 'chat-message__actions';
    
    // Copy button
    const copyBtn = document.createElement('button');
    copyBtn.className = 'chat-message__action-btn';
    copyBtn.innerHTML = '📋 Copy';
    copyBtn.addEventListener('click', () => {
      this.copyMessage(messageId);
    });
    
    // Regenerate button
    const regenerateBtn = document.createElement('button');
    regenerateBtn.className = 'chat-message__action-btn';
    regenerateBtn.innerHTML = '🔄 Regenerate';
    regenerateBtn.addEventListener('click', () => {
      this.regenerateMessage(messageId);
    });
    
    actions.appendChild(copyBtn);
    actions.appendChild(regenerateBtn);
    
    return actions;
  }

  /**
   * Show progress indicator (3 phases)
   * @param {string} phase - 'embedding' | 'search' | 'streaming'
   * @returns {HTMLElement} Progress indicator element
   */
  showProgressIndicator(phase = 'analyzing') {
    const phaseMessages = {
      'analyzing': 'Analyzing your question...',
      'classifying': 'Determining query complexity...',
      'loading-model': 'Loading AI model...',
      'searching': 'Searching your video library...',
      'generating': 'Generating response...'
    };
    
    const message = phaseMessages[phase] || 'Processing...';
    
    // Only show progress if we have an active streaming message
    if (!this.currentStreamingContent) {
      console.warn('⚠️ No active streaming message to show progress in');
      return;
    }
    
    // Hide timestamp header during progress
    if (this.currentStreamingMessage) {
      const header = this.currentStreamingMessage.querySelector('.chat-message__header');
      if (header) {
        header.style.display = 'none';
      }
    }
    
    // Find or create progress element inside the streaming message content
    let progressEl = this.currentStreamingContent.querySelector('.chat-progress');
    if (!progressEl) {
      progressEl = document.createElement('div');
      progressEl.className = 'chat-progress';
      progressEl.innerHTML = '<div class="chat-progress__spinner"></div><span class="chat-progress__text"></span>';
      this.currentStreamingContent.appendChild(progressEl);
    }
    
    // Update message text
    const textEl = progressEl.querySelector('.chat-progress__text');
    if (textEl) {
      textEl.textContent = message;
    }
    
    // Show progress indicator
    progressEl.style.display = 'flex';
    
    // Update phase-specific class
    progressEl.className = `chat-progress chat-progress--${phase}`;
    
    this.scrollToBottom();
    
    return progressEl;
  }

  /**
   * Hide progress indicator
   */
  hideProgressIndicator() {
    // Show timestamp header again
    if (this.currentStreamingMessage) {
      const header = this.currentStreamingMessage.querySelector('.chat-message__header');
      if (header) {
        header.style.display = 'flex';
      }
    }
    
    // Find progress element in current streaming message
    if (this.currentStreamingContent) {
      const progressEl = this.currentStreamingContent.querySelector('.chat-progress');
      if (progressEl) {
        progressEl.remove(); // Remove it completely since message is done
      }
    }
    this.currentModelTier = null;
    this.toolProgressSteps = [];
  }

  /**
   * Show model tier indicator (T041)
   * @param {number} tier - Model tier (1=4B, 2=7B, 3=14B)
   * @param {string} phase - Current execution phase ('classifying' | 'thinking' | 'streaming')
   */
  showModelTierIndicator(tier, phase = 'thinking') {
    this.currentModelTier = tier;
    
    const modelNames = {
      1: 'Qwen 4B',
      2: 'Qwen 7B',
      3: 'Qwen 14B'
    };
    
    const phaseMessages = {
      classifying: 'Analyzing query',
      thinking: 'Thinking',
      streaming: 'Responding'
    };
    
    const modelName = modelNames[tier] || 'Qwen';
    const phaseMessage = phaseMessages[phase] || 'Processing';
    
    if (!this.progressElement) {
      this.showProgressIndicator('embedding');
    }
    
    const tierIndicator = this.progressElement?.querySelector('#chat-model-tier');
    if (tierIndicator) {
      tierIndicator.textContent = `${phaseMessage} with ${modelName}...`;
      tierIndicator.style.display = 'block';
      
      // Add tier-specific styling
      tierIndicator.className = `chat-progress__model-tier chat-progress__model-tier--depth${tier}`;
      
      // Add power mode badge if enabled
      if (this.isPowerMode && tier === 3) {
        const powerBadge = document.createElement('span');
        powerBadge.className = 'chat-progress__power-badge';
        powerBadge.textContent = '⚡ Power Mode';
        tierIndicator.appendChild(document.createTextNode(' '));
        tierIndicator.appendChild(powerBadge);
      }
    }
    
    this.scrollToBottom();
  }

  /**
   * Update tool execution progress (T041)
   * @param {string} step - Progress step description
   * @param {Object} details - Optional details (count, status)
   */
  updateToolProgress(step, details = {}) {
    this.toolProgressSteps.push({ step, details, timestamp: Date.now() });
    
    const progressMessages = {
      semantic_search: `Searching ${details.count || 'top'} videos...`,
      get_detailed_chunks: `Extracting chunks from ${details.count || 'selected'} videos...`,
      compare_perspectives: 'Comparing perspectives across sources...',
      create_study: `Creating study "${details.title || 'Untitled'}"...`,
      append_to_study: `Adding content to study "${details.title || 'Untitled'}"...`,
      rerank: 'Re-ranking results for relevance...',
      complete: '✅ Tool execution complete'
    };
    
    const message = progressMessages[step] || step;
    
    if (!this.progressElement) {
      this.showProgressIndicator('streaming');
    }
    
    const toolProgress = this.progressElement?.querySelector('#chat-tool-progress');
    if (toolProgress) {
      toolProgress.style.display = 'block';
      
      // Create step element
      const stepEl = document.createElement('div');
      stepEl.className = 'chat-progress__tool-step';
      
      const icon = details.status === 'complete' ? '✅' : '⏳';
      stepEl.innerHTML = `<span class="chat-progress__tool-icon">${icon}</span> ${message}`;
      
      // Replace last step or append new one
      if (this.toolProgressSteps.length > 1) {
        const lastStep = toolProgress.lastElementChild;
        if (lastStep && details.status !== 'complete') {
          lastStep.remove();
        }
      }
      
      toolProgress.appendChild(stepEl);
      
      // Limit to last 3 steps for UI clarity
      while (toolProgress.children.length > 3) {
        toolProgress.firstElementChild.remove();
      }
    }
    
    this.scrollToBottom();
  }

  /**
   * Set Power Mode state (T042)
   * @param {boolean} enabled - Enable/disable Power Mode
   */
  setPowerMode(enabled) {
    this.isPowerMode = enabled;
    
    // Update UI indicators
    const powerToggle = document.getElementById('chat-power-toggle');
    if (powerToggle) {
      powerToggle.classList.toggle('active', enabled);
      powerToggle.setAttribute('aria-pressed', enabled.toString());
      
      const label = powerToggle.querySelector('.power-toggle__label');
      if (label) {
        label.textContent = enabled ? '⚡ Power Mode ON' : '⚡ Power Mode';
      }
    }
    
    // Show notification
    if (enabled) {
      this._showNotification('⚡ Power Mode enabled - Using Qwen 14B for all queries', 'info');
    } else {
      this._showNotification('Power Mode disabled - Adaptive depth selection resumed', 'info');
    }
  }

  /**
   * Toggle Power Mode (T042)
   * @returns {boolean} New Power Mode state
   */
  togglePowerMode() {
    const newState = !this.isPowerMode;
    this.setPowerMode(newState);
    
    // Trigger callback for external state sync
    this.config.onPowerModeToggle(newState);
    
    return newState;
  }

  /**
   * Render Power Mode toggle button (T042)
   * @param {HTMLElement} container - Container element for toggle button
   * @returns {HTMLElement} Power Mode toggle button
   */
  renderPowerModeToggle(container) {
    const toggleBtn = document.createElement('button');
    toggleBtn.id = 'chat-power-toggle';
    toggleBtn.className = 'power-toggle yt-shelf-btn yt-shelf-btn--ghost yt-shelf-btn--sm';
    toggleBtn.setAttribute('aria-pressed', 'false');
    toggleBtn.setAttribute('title', 'Force Qwen 14B for maximum depth (slower but more comprehensive)');
    
    const icon = document.createElement('span');
    icon.className = 'power-toggle__icon';
    icon.textContent = '⚡';
    
    const label = document.createElement('span');
    label.className = 'power-toggle__label';
    label.textContent = 'Power Mode';
    
    toggleBtn.appendChild(icon);
    toggleBtn.appendChild(label);
    
    // Toggle handler
    toggleBtn.addEventListener('click', () => {
      this.togglePowerMode();
    });
    
    if (container) {
      container.appendChild(toggleBtn);
    }
    
    return toggleBtn;
  }

  /**
   * Show temporary notification message
   * @private
   * @param {string} message - Notification message
   * @param {string} type - Notification type ('info' | 'success' | 'warning' | 'error')
   */
  _showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `chat-notification chat-notification--${type}`;
    notification.textContent = message;
    
    if (this.config.messagesContainer) {
      this.config.messagesContainer.appendChild(notification);
      this.scrollToBottom();
      
      // Auto-remove after 3 seconds
      setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => notification.remove(), 300);
      }, 3000);
    }
  }

  /**
   * Auto-scroll to bottom of messages container
   */
  scrollToBottom() {
    if (this.config.messagesContainer) {
      // Use smooth scrolling
      this.config.messagesContainer.scrollTo({
        top: this.config.messagesContainer.scrollHeight,
        behavior: 'smooth'
      });
    }
  }

  /**
   * Copy message content to clipboard
   * @param {string} messageId - Message ID to copy
   */
  async copyMessage(messageId) {
    const messageEl = document.getElementById(messageId);
    if (!messageEl) {
      console.error(`Message ${messageId} not found`);
      return;
    }
    
    const content = messageEl.querySelector('.message-content');
    if (!content) {
      console.error(`Content not found in message ${messageId}`);
      return;
    }
    
    try {
      await navigator.clipboard.writeText(content.textContent);
      
      // Show temporary "Copied!" feedback
      const copyBtn = messageEl.querySelector('.chat-message__action-btn');
      if (copyBtn && copyBtn.textContent.includes('Copy')) {
        const originalText = copyBtn.innerHTML;
        copyBtn.innerHTML = '✅ Copied!';
        setTimeout(() => {
          copyBtn.innerHTML = originalText;
        }, 2000);
      }
      
      this.config.onCopyMessage(messageId);
    } catch (error) {
      console.error('Failed to copy message:', error);
    }
  }

  /**
   * Trigger regenerate for message
   * @param {string} messageId - Message ID to regenerate
   */
  regenerateMessage(messageId) {
    this.config.onRegenerateMessage(messageId);
  }

  /**
   * Show error message
   * @param {string} errorType - Error type (OllamaOfflineError, NoVideosError, etc.)
   * @param {string} message - Error message text
   * @param {Object} options - Optional action handlers
   * @returns {HTMLElement} Error message element
   */
  showError(errorType, message, options = {}) {
    const errorMessages = {
      OllamaOfflineError: {
        icon: '🔌',
        title: 'Ollama is offline',
        defaultMessage: 'Please start Ollama to use the chat feature.',
        action: 'Retry Connection',
        actionHandler: options.onRetry || (() => {})
      },
      NoVideosError: {
        icon: '📚',
        title: 'No videos in library',
        defaultMessage: 'Save some videos first to ask questions about them.',
        action: 'Go to Library',
        actionHandler: options.onNavigateLibrary || (() => {})
      },
      NoMatchesError: {
        icon: '🔍',
        title: 'No relevant videos found',
        defaultMessage: 'Try rephrasing your question or adding more videos to your library.',
        action: null
      },
      StreamingError: {
        icon: '⚠️',
        title: 'Response interrupted',
        defaultMessage: 'The AI response was interrupted. Please try again.',
        action: 'Regenerate',
        actionHandler: options.onRegenerate || (() => {})
      },
      TranscriptNotAvailableError: {
        icon: '📝',
        title: 'Transcript not available',
        defaultMessage: 'This video doesn\'t have transcripts. Using summary instead.',
        action: null
      },
      ValidationError: {
        icon: '❌',
        title: 'Invalid input',
        defaultMessage: message || 'Please check your input and try again.',
        action: null
      }
    };
    
    const errorConfig = errorMessages[errorType] || {
      icon: '⚠️',
      title: 'Error',
      defaultMessage: message || 'An error occurred',
      action: null
    };
    
    const errorEl = document.createElement('div');
    errorEl.className = 'chat-error yt-shelf-card';
    errorEl.setAttribute('data-error-type', errorType);
    
    // Build error HTML
    const actionButton = errorConfig.action ? `
      <button class="chat-error__action yt-shelf-btn yt-shelf-btn--primary yt-shelf-btn--sm">
        ${errorConfig.action}
      </button>
    ` : '';
    
    errorEl.innerHTML = `
      <div class="chat-error__icon">${errorConfig.icon}</div>
      <div class="chat-error__content">
        <div class="chat-error__title">${errorConfig.title}</div>
        <div class="chat-error__message">${message || errorConfig.defaultMessage}</div>
        ${actionButton}
      </div>
    `;
    
    // Attach event handler for action button
    if (errorConfig.action && errorConfig.actionHandler) {
      const button = errorEl.querySelector('.chat-error__action');
      if (button) {
        button.addEventListener('click', () => {
          errorConfig.actionHandler();
        });
      }
    }
    
    // Append to messages container
    if (this.config.messagesContainer) {
      this.config.messagesContainer.appendChild(errorEl);
      this.scrollToBottom();
    }
    
    return errorEl;
  }

  /**
   * Clear all messages
   */
  clearMessages() {
    if (this.config.messagesContainer) {
      this.config.messagesContainer.innerHTML = '';
    }
    this.messageCounter = 0;
    this.currentStreamingMessage = null;
    this.hideProgressIndicator();
  }

  /**
   * Format timestamp for display
   * @private
   * @param {Date} date - Date object
   * @returns {string} Formatted time string (e.g., "2:34 PM")
   */
  _formatTime(date) {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  }

  /**
   * Format video timestamp (seconds to MM:SS)
   * @private
   * @param {number} seconds - Timestamp in seconds
   * @returns {string} Formatted timestamp (e.g., "2:34")
   */
  _formatTimestamp(seconds) {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * Truncate text to max length
   * @private
   * @param {string} text - Text to truncate
   * @param {number} maxLength - Maximum length
   * @returns {string} Truncated text with ellipsis
   */
  _truncateText(text, maxLength) {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength).trim() + '...';
  }

  /**
   * Escape HTML to prevent XSS
   * @private
   * @param {string} text - Text to escape
   * @returns {string} Escaped HTML
   */
  _escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Strip <think> tags from AI model output
   * Models may use <think>...</think> for internal reasoning that shouldn't be shown to users
   * @private
   * @param {string} text - Text that may contain <think> tags
   * @returns {string} Text with <think> tags removed
   */
  _stripThinkTags(text) {
    if (!text) return '';
    // Remove <think>...</think> blocks (case-insensitive, multiline)
    return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  }

  /**
   * Destroy component and cleanup
   */
  destroy() {
    this.clearMessages();
    this.config = null;
  }

  /**
   * Render Context Selector button
   * @param {HTMLElement} container - Container element for the button
   * @param {Function} onClick - Click handler
   * @returns {HTMLElement} The button element
   */
  renderContextButton(container, onClick) {
    const btn = document.createElement('button');
    btn.className = 'context-toggle yt-shelf-btn yt-shelf-btn--ghost yt-shelf-btn--sm';
    btn.title = 'Add context (videos/studies)';
    btn.innerHTML = '➕ Context';
    
    btn.addEventListener('click', onClick);
    
    if (container) {
      container.appendChild(btn);
    }
    
    return btn;
  }

  /**
   * Render context chips above input
   * @param {HTMLElement} container - Container for chips
   * @param {Array} items - Selected items
   * @param {Function} onRemove - Remove handler
   * @param {Function} onClear - Clear all handler
   * @param {Function} onAdd - Add handler (optional)
   */
  renderContextChips(container, items, onRemove, onClear, onAdd) {
    container.innerHTML = '';
    
    // Always show container
    container.style.display = 'flex';
    
    const hasItems = items && items.length > 0;
    
    if (hasItems) {
      items.forEach((item, index) => {
        const chip = document.createElement('div');
        chip.className = 'context-chip';
        chip.title = item.title; // Tooltip
        
        const icon = item.type === 'video' ? '📹' : '📄';
        const sourceNum = index + 1;
        
        chip.innerHTML = `
          <span class="context-chip-number">#${sourceNum}</span>
          <span class="context-chip-icon">${icon}</span>
          <span class="context-chip-label">${this._truncateText(item.title, 20)}</span>
          <span class="context-chip-remove" title="Remove context">×</span>
        `;
        
        chip.querySelector('.context-chip-remove').addEventListener('click', (e) => {
          e.stopPropagation();
          onRemove(item.id);
        });
        
        container.appendChild(chip);
      });
    } else {
      // Placeholder text when empty
      const placeholder = document.createElement('span');
      placeholder.className = 'context-placeholder';
      placeholder.textContent = 'No context attached';
      placeholder.style.color = 'var(--yt-shelf-gray-500)';
      placeholder.style.fontSize = 'var(--yt-shelf-font-size-xs)';
      placeholder.style.fontStyle = 'italic';
      placeholder.style.marginRight = '8px';
      container.appendChild(placeholder);
    }

    // Add "+" button
    const addBtn = document.createElement('button');
    addBtn.className = 'context-add-btn';
    addBtn.title = 'Add context manually';
    addBtn.innerHTML = '+';
    addBtn.addEventListener('click', () => {
      if (onAdd) onAdd();
    });
    container.appendChild(addBtn);

    // Add Clear All button (T066)
    if (hasItems && onClear) {
      const clearBtn = document.createElement('button');
      clearBtn.className = 'context-clear-btn';
      clearBtn.textContent = 'Clear All';
      clearBtn.addEventListener('click', onClear);
      container.appendChild(clearBtn);
    }
  }
}
