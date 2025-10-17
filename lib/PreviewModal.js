/**
 * Preview Modal Component
 * =======================================================================
 * 
 * Reusable vanilla JavaScript modal for previewing video entries before saving.
 * Displays video metadata (read-only), AI insights (editable), user inputs (editable),
 * and provides controls for inline editing, AI regeneration with feedback, and
 * final save/cancel actions.
 * 
 * Features:
 * - Modal open/close with backdrop and animations
 * - Inline editing of summary, category, tags, notes
 * - Per-field AI regeneration with natural language feedback
 * - Integration with MultiSelectDropdown for categories/tags
 * - Keyboard shortcuts (Escape, Ctrl+Enter)
 * - Focus management and accessibility
 * - Validation display with field highlighting
 * - Duplicate detection warnings
 * - Change tracking and unsaved changes indicator
 * 
 * @version 1.0.0
 * @license MIT
 */

import { MultiSelectDropdown } from './MultiSelectDropdown.js';

export class PreviewModal {
  /**
   * Create a preview modal component
   * @param {Object} options - Configuration options
   * @param {string} options.title - Modal title (default: "Preview Video")
   * @param {string} options.className - Additional CSS class
   * @param {boolean} options.allowEditing - Enable inline editing (default: true)
   * @param {boolean} options.allowRegeneration - Enable AI regeneration (default: true)
   * @param {boolean} options.showConnections - Show connection preview (default: false)
   * @param {boolean} options.showValidation - Show validation warnings (default: true)
   * @param {Function} options.onSave - Called when user clicks Save (returns edited data)
   * @param {Function} options.onCancel - Called when user cancels
   * @param {Function} options.onRegenerate - Called when user requests regeneration
   * @param {Function} options.onFieldChange - Called when any field changes
   * @param {Function} options.onOpen - Called when modal opens
   * @param {Function} options.onClose - Called when modal closes
   * @param {Object} options.categoryRepository - For category options
   * @param {Object} options.tagRepository - For tag options
   * @param {boolean} options.backdropDismiss - Close on backdrop click (default: false)
   * @param {number} options.animationDuration - Open/close animation ms (default: 200)
   * @param {Object} options.shortcuts - Keyboard shortcuts
   */
  constructor(options = {}) {
    // Configuration
    this.config = {
      title: options.title || 'Preview Video',
      className: options.className || '',
      allowEditing: options.allowEditing !== false,
      allowRegeneration: options.allowRegeneration !== false,
      showConnections: options.showConnections || false,
      showValidation: options.showValidation !== false,
      backdropDismiss: options.backdropDismiss || false,
      animationDuration: options.animationDuration || 200,
      shortcuts: {
        save: 'Ctrl+Enter',
        cancel: 'Escape',
        focusSummary: 'Ctrl+S',
        focusCategory: 'Ctrl+C',
        focusTags: 'Ctrl+T',
        ...(options.shortcuts || {})
      }
    };

    // Callbacks
    this.onSave = options.onSave || (() => {});
    this.onCancel = options.onCancel || (() => {});
    this.onRegenerate = options.onRegenerate || (() => {});
    this.onFieldChange = options.onFieldChange || (() => {});
    this.onOpen = options.onOpen || (() => {});
    this.onClose = options.onClose || (() => {});

    // Data sources
    this.categoryRepository = options.categoryRepository;
    this.tagRepository = options.tagRepository;

    // State
    this.isOpen = false;
    this.originalData = null;
    this.currentData = null;
    this.validationErrors = [];
    this.regenerationHistory = [];
    this.modifications = {
      summaryEdited: false,
      categoryChanged: false,
      tagsChanged: false,
      notesEdited: false
    };

    // DOM references
    this.element = null;
    this.backdrop = null;
    this.container = null;
    this.summaryField = null;
    this.notesField = null;
    this.categoryDropdown = null;
    this.tagsDropdown = null;
    this.collectionsDropdown = null;

    // Event listeners tracker
    this.eventListeners = [];
    this.focusTrapElements = [];
    this.previouslyFocusedElement = null;

    // Create and mount modal
    this._createModal();
    this._attachEventListeners();
  }

  /**
   * Create modal HTML structure
   * @private
   */
  _createModal() {
    const modal = document.createElement('div');
    modal.className = `preview-modal ${this.config.className}`;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'preview-modal-title');
    modal.setAttribute('hidden', '');

    modal.innerHTML = `
      <!-- Backdrop -->
      <div class="preview-modal__backdrop"></div>
      
      <!-- Modal Container -->
      <div class="preview-modal__container">
        
        <!-- Header -->
        <header class="preview-modal__header">
          <h2 id="preview-modal-title" class="preview-modal__title">
            ${this.config.title}
          </h2>
          <button class="preview-modal__close" aria-label="Close modal" type="button">✕</button>
        </header>
        
        <!-- Banner (warnings, errors, info) -->
        <div class="preview-modal__banner preview-modal__banner--warning" hidden>
          <span class="preview-modal__banner-message"></span>
          <button class="preview-modal__banner-action" type="button"></button>
        </div>
        
        <!-- Content -->
        <div class="preview-modal__content">
          
          <!-- Section 1: Video Metadata (read-only) -->
          <section class="preview-modal__section preview-modal__section--metadata">
            <div class="preview-modal__section-header">
              <h3 class="preview-modal__section-title">Video Information</h3>
              <span class="preview-modal__section-badge">Read-only</span>
            </div>
            
            <div class="preview-modal__video-card">
              <img 
                src="" 
                alt="Video thumbnail"
                class="preview-modal__video-thumbnail"
              >
              <div class="preview-modal__video-info">
                <h4 class="preview-modal__video-title"></h4>
                <p class="preview-modal__video-meta">
                  <span class="preview-modal__video-channel"></span>
                  <span class="preview-modal__video-separator">•</span>
                  <span class="preview-modal__video-date"></span>
                  <span class="preview-modal__video-separator">•</span>
                  <span class="preview-modal__video-duration"></span>
                </p>
                <a 
                  href="" 
                  target="_blank"
                  rel="noopener noreferrer"
                  class="preview-modal__video-link"
                >
                  Open on YouTube ↗
                </a>
              </div>
            </div>
          </section>
          
          <!-- Section 2: AI Summary (editable) -->
          <section class="preview-modal__section preview-modal__section--ai" data-field="summary">
            <div class="preview-modal__section-header">
              <h3 class="preview-modal__section-title">
                AI Summary
                <span class="preview-modal__confidence-badge"></span>
              </h3>
              ${this.config.allowRegeneration ? `
              <button class="preview-modal__regenerate-btn" data-field="summary" type="button">
                <svg class="preview-modal__regenerate-icon" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M13.65 2.35A7.958 7.958 0 0 0 8 0C3.58 0 0 3.58 0 8s3.58 8 8 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L9 7h7V0l-2.35 2.35z"/>
                </svg>
                Regenerate
              </button>
              ` : ''}
            </div>
            
            <div class="preview-modal__field-group">
              <textarea 
                class="preview-modal__summary"
                placeholder="AI-generated summary will appear here..."
                rows="4"
                ${!this.config.allowEditing ? 'readonly' : ''}
                aria-label="Video summary"
              ></textarea>
              
              <!-- Feedback section (hidden until regenerate clicked) -->
              <div class="preview-modal__feedback-section" hidden>
                <label class="preview-modal__feedback-label">
                  Feedback for AI (optional, max 2000 chars)
                </label>
                <textarea 
                  class="preview-modal__feedback-input"
                  placeholder="E.g., 'Focus more on technical details' or 'Make it shorter'"
                  rows="2"
                  maxlength="2000"
                ></textarea>
                <div class="preview-modal__feedback-actions">
                  <button class="preview-modal__feedback-cancel" type="button">Cancel</button>
                  <button class="preview-modal__feedback-submit" type="button">Regenerate with Feedback</button>
                </div>
              </div>
              
              <!-- Loading state -->
              <div class="preview-modal__field-loading" hidden>
                <svg class="preview-modal__spinner" width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="50" stroke-dashoffset="25">
                    <animateTransform attributeName="transform" type="rotate" from="0 10 10" to="360 10 10" dur="1s" repeatCount="indefinite"/>
                  </circle>
                </svg>
                <span>Regenerating summary...</span>
              </div>
            </div>
          </section>
          
          <!-- Section 3: Category (editable with MultiSelectDropdown) -->
          <section class="preview-modal__section preview-modal__section--ai" data-field="category">
            <div class="preview-modal__section-header">
              <h3 class="preview-modal__section-title">Category</h3>
              ${this.config.allowRegeneration ? `
              <button class="preview-modal__regenerate-btn" data-field="category" type="button">
                <svg class="preview-modal__regenerate-icon" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M13.65 2.35A7.958 7.958 0 0 0 8 0C3.58 0 0 3.58 0 8s3.58 8 8 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L9 7h7V0l-2.35 2.35z"/>
                </svg>
                Regenerate
              </button>
              ` : ''}
            </div>
            
            <div class="preview-modal__field-group">
              <!-- MultiSelectDropdown will mount here -->
              <div class="preview-modal__category-selector" data-multiselect-container></div>
              
              <p class="preview-modal__field-hint">
                AI suggested: <span class="preview-modal__ai-suggestion preview-modal__ai-suggestion--category"></span>
              </p>
              
              <!-- Feedback section -->
              <div class="preview-modal__feedback-section" hidden>
                <label class="preview-modal__feedback-label">
                  Feedback for AI (optional, max 2000 chars)
                </label>
                <textarea 
                  class="preview-modal__feedback-input"
                  placeholder="E.g., 'This is more of a tutorial than a review'"
                  rows="2"
                  maxlength="2000"
                ></textarea>
                <div class="preview-modal__feedback-actions">
                  <button class="preview-modal__feedback-cancel" type="button">Cancel</button>
                  <button class="preview-modal__feedback-submit" type="button">Regenerate with Feedback</button>
                </div>
              </div>
              
              <!-- Loading state -->
              <div class="preview-modal__field-loading" hidden>
                <svg class="preview-modal__spinner" width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="50" stroke-dashoffset="25">
                    <animateTransform attributeName="transform" type="rotate" from="0 10 10" to="360 10 10" dur="1s" repeatCount="indefinite"/>
                  </circle>
                </svg>
                <span>Regenerating category...</span>
              </div>
            </div>
          </section>
          
          <!-- Section 4: Tags (editable with MultiSelectDropdown) -->
          <section class="preview-modal__section preview-modal__section--ai" data-field="tags">
            <div class="preview-modal__section-header">
              <h3 class="preview-modal__section-title">Tags</h3>
              ${this.config.allowRegeneration ? `
              <button class="preview-modal__regenerate-btn" data-field="tags" type="button">
                <svg class="preview-modal__regenerate-icon" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M13.65 2.35A7.958 7.958 0 0 0 8 0C3.58 0 0 3.58 0 8s3.58 8 8 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L9 7h7V0l-2.35 2.35z"/>
                </svg>
                Regenerate
              </button>
              ` : ''}
            </div>
            
            <div class="preview-modal__field-group">
              <!-- MultiSelectDropdown will mount here -->
              <div class="preview-modal__tags-selector" data-multiselect-container></div>
              
              <p class="preview-modal__field-hint">
                <span class="preview-modal__tag-count preview-modal__tag-count--ai">0 AI-suggested</span> + 
                <span class="preview-modal__tag-count preview-modal__tag-count--user">0 user tags</span>
              </p>
              
              <!-- Feedback section -->
              <div class="preview-modal__feedback-section" hidden>
                <label class="preview-modal__feedback-label">
                  Feedback for AI (optional, max 2000 chars)
                </label>
                <textarea 
                  class="preview-modal__feedback-input"
                  placeholder="E.g., 'Add more specific technical tags'"
                  rows="2"
                  maxlength="2000"
                ></textarea>
                <div class="preview-modal__feedback-actions">
                  <button class="preview-modal__feedback-cancel" type="button">Cancel</button>
                  <button class="preview-modal__feedback-submit" type="button">Regenerate with Feedback</button>
                </div>
              </div>
              
              <!-- Loading state -->
              <div class="preview-modal__field-loading" hidden>
                <svg class="preview-modal__spinner" width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="50" stroke-dashoffset="25">
                    <animateTransform attributeName="transform" type="rotate" from="0 10 10" to="360 10 10" dur="1s" repeatCount="indefinite"/>
                  </circle>
                </svg>
                <span>Regenerating tags...</span>
              </div>
            </div>
          </section>
          
          <!-- Section 5: Collections (editable) -->
          <section class="preview-modal__section preview-modal__section--user" data-field="collections">
            <div class="preview-modal__section-header">
              <h3 class="preview-modal__section-title">
                Collections
                <span class="preview-modal__required-badge">Required</span>
              </h3>
            </div>
            
            <div class="preview-modal__field-group">
              <!-- MultiSelectDropdown will mount here -->
              <div class="preview-modal__collections-selector" data-multiselect-container></div>
            </div>
          </section>
          
          <!-- Section 6: User Notes (editable) -->
          <section class="preview-modal__section preview-modal__section--user" data-field="notes">
            <div class="preview-modal__section-header">
              <h3 class="preview-modal__section-title">Personal Notes</h3>
            </div>
            
            <div class="preview-modal__field-group">
              <textarea 
                class="preview-modal__notes"
                placeholder="Add your personal notes here..."
                rows="3"
                maxlength="10000"
                ${!this.config.allowEditing ? 'readonly' : ''}
                aria-label="Personal notes"
              ></textarea>
              <p class="preview-modal__field-hint">
                <span class="preview-modal__char-count">0 / 10,000</span> characters
              </p>
            </div>
          </section>
          
          <!-- Section 7: Connection Preview (optional, Tier 3) -->
          ${this.config.showConnections ? `
          <section class="preview-modal__section preview-modal__section--connections" hidden>
            <div class="preview-modal__section-header">
              <h3 class="preview-modal__section-title">Related Videos</h3>
              <span class="preview-modal__section-badge preview-modal__connections-count">0 found</span>
            </div>
            
            <ul class="preview-modal__connections-list">
              <!-- Connection items will be populated here -->
            </ul>
          </section>
          ` : ''}
          
        </div>
        
        <!-- Footer -->
        <footer class="preview-modal__footer">
          <div class="preview-modal__footer-left">
            <button class="preview-modal__footer-btn preview-modal__footer-btn--secondary" data-action="cancel" type="button">
              Cancel
            </button>
          </div>
          <div class="preview-modal__footer-right">
            <span class="preview-modal__modification-indicator" hidden>
              ✏️ You have unsaved changes
            </span>
            <button class="preview-modal__footer-btn preview-modal__footer-btn--primary" data-action="save" type="button">
              Save Video
            </button>
          </div>
        </footer>
        
      </div>
      
      <!-- Loading Overlay (for full modal loading) -->
      <div class="preview-modal__loading-overlay" hidden>
        <div class="preview-modal__loading-content">
          <svg class="preview-modal__loading-spinner" width="40" height="40" viewBox="0 0 40 40" fill="none">
            <circle cx="20" cy="20" r="16" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="50">
              <animateTransform attributeName="transform" type="rotate" from="0 20 20" to="360 20 20" dur="1s" repeatCount="indefinite"/>
            </circle>
          </svg>
          <p class="preview-modal__loading-message">Processing with AI...</p>
          <p class="preview-modal__loading-detail"></p>
        </div>
      </div>
    `;

    this.element = modal;
    this.backdrop = modal.querySelector('.preview-modal__backdrop');
    this.container = modal.querySelector('.preview-modal__container');
    this.summaryField = modal.querySelector('.preview-modal__summary');
    this.notesField = modal.querySelector('.preview-modal__notes');

    // Append to body
    document.body.appendChild(modal);
  }

  /**
   * Attach event listeners
   * @private
   */
  _attachEventListeners() {
    // Close button
    const closeBtn = this.element.querySelector('.preview-modal__close');
    console.log('PreviewModal: Attaching close button listener', closeBtn);
    this._addEventListener(closeBtn, 'click', () => {
      console.log('PreviewModal: Close button clicked!');
      this.close();
    });

    // Backdrop click
    if (this.config.backdropDismiss) {
      this._addEventListener(this.backdrop, 'click', () => this.close());
    }

    // Footer buttons
    const cancelBtn = this.element.querySelector('[data-action="cancel"]');
    const saveBtn = this.element.querySelector('[data-action="save"]');
    console.log('PreviewModal: Attaching cancel button listener', cancelBtn);
    this._addEventListener(cancelBtn, 'click', () => {
      console.log('PreviewModal: Cancel button clicked!');
      this._handleCancel();
    });
    this._addEventListener(saveBtn, 'click', () => this._handleSave());

    // Field changes
    if (this.config.allowEditing) {
      this._addEventListener(this.summaryField, 'input', () => {
        this._handleFieldChange('summary', this.summaryField.value);
        this.modifications.summaryEdited = true;
      });
      
      this._addEventListener(this.notesField, 'input', () => {
        this._handleFieldChange('notes', this.notesField.value);
        this.modifications.notesEdited = true;
        this._updateCharCount();
      });
    }

    // Regenerate buttons
    if (this.config.allowRegeneration) {
      const regenerateBtns = this.element.querySelectorAll('.preview-modal__regenerate-btn');
      regenerateBtns.forEach(btn => {
        this._addEventListener(btn, 'click', (e) => {
          const field = e.currentTarget.dataset.field;
          this._showFeedbackSection(field);
        });
      });

      // Feedback section buttons
      const feedbackSections = this.element.querySelectorAll('.preview-modal__feedback-section');
      feedbackSections.forEach(section => {
        const cancelBtn = section.querySelector('.preview-modal__feedback-cancel');
        const submitBtn = section.querySelector('.preview-modal__feedback-submit');
        
        this._addEventListener(cancelBtn, 'click', () => {
          this._hideFeedbackSection(section);
        });
        
        this._addEventListener(submitBtn, 'click', () => {
          const fieldSection = section.closest('[data-field]');
          const field = fieldSection.dataset.field;
          const feedbackInput = section.querySelector('.preview-modal__feedback-input');
          this._handleRegenerate(field, feedbackInput.value);
        });
      });
    }

    // Keyboard shortcuts
    this._addEventListener(document, 'keydown', (e) => this._handleKeyboard(e));

    // Banner action button
    const bannerAction = this.element.querySelector('.preview-modal__banner-action');
    this._addEventListener(bannerAction, 'click', () => this._handleBannerAction());
  }

  /**
   * Add event listener and track for cleanup
   * @private
   */
  _addEventListener(element, event, handler) {
    if (!element) {
      console.warn('PreviewModal: Cannot add event listener - element is null');
      return;
    }
    element.addEventListener(event, handler);
    this.eventListeners.push({ element, event, handler });
  }

  /**
   * Handle keyboard shortcuts
   * @private
   */
  _handleKeyboard(e) {
    if (!this.isOpen) return;

    // Escape - close modal
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }

    // Ctrl+Enter - save
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      this._handleSave();
    }

    // Ctrl+S - focus summary
    if (e.ctrlKey && e.key === 's') {
      e.preventDefault();
      this.focusField('summary');
    }

    // Ctrl+C - focus category
    if (e.ctrlKey && e.key === 'c') {
      e.preventDefault();
      this.focusField('category');
    }

    // Ctrl+T - focus tags
    if (e.ctrlKey && e.key === 't') {
      e.preventDefault();
      this.focusField('tags');
    }

    // Tab - trap focus
    if (e.key === 'Tab') {
      this._handleTabKey(e);
    }
  }

  /**
   * Handle tab key for focus trap
   * @private
   */
  _handleTabKey(e) {
    const focusableElements = this.container.querySelectorAll(
      'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    if (e.shiftKey && document.activeElement === firstElement) {
      e.preventDefault();
      lastElement.focus();
    } else if (!e.shiftKey && document.activeElement === lastElement) {
      e.preventDefault();
      firstElement.focus();
    }
  }

  /**
   * Open modal with animation
   */
  open() {
    console.log('PreviewModal: open() called, isOpen:', this.isOpen);
    if (this.isOpen) return;
    if (!this.element) {
      console.warn('PreviewModal: Cannot open - element destroyed');
      return;
    }

    // Store previously focused element
    this.previouslyFocusedElement = document.activeElement;

    // Show modal
    this.element.removeAttribute('hidden');
    this.isOpen = true;
    console.log('PreviewModal: isOpen set to true, modal should be visible');

    // Trigger animation
    requestAnimationFrame(() => {
      if (this.element) {
        this.element.style.display = 'flex';
      }
    });

    // Focus first field after animation
    setTimeout(() => {
      if (this.element) {
        this.focusField('summary');
      }
    }, this.config.animationDuration);

    // Call callback
    this.onOpen();
  }

  /**
   * Close modal with animation
   */
  close() {
    console.log('PreviewModal: close() called, isOpen:', this.isOpen);
    if (!this.isOpen) return;

    // Check for unsaved changes
    if (this.hasUnsavedChanges()) {
      const confirm = window.confirm('You have unsaved changes. Are you sure you want to close?');
      console.log('PreviewModal: Unsaved changes confirmation:', confirm);
      if (!confirm) return;
    }

    // Hide modal
    this.isOpen = false;
    this.element.setAttribute('hidden', '');
    this.element.style.display = ''; // Remove inline style to let CSS [hidden] rule work
    console.log('PreviewModal: Modal hidden, element.hidden:', this.element.hasAttribute('hidden'));

    // Restore focus
    if (this.previouslyFocusedElement) {
      this.previouslyFocusedElement.focus();
      this.previouslyFocusedElement = null;
    }

    // Call callback
    this.onClose();
  }

  /**
   * Toggle modal open/close
   */
  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Check if modal is open
   * @returns {boolean}
   */
  isOpenState() {
    return this.isOpen;
  }

  /**
   * Populate modal with data
   * @param {Object} data - Video and AI data
   */
  populate(data) {
    this.originalData = JSON.parse(JSON.stringify(data));
    this.currentData = JSON.parse(JSON.stringify(data));

    // Populate video metadata
    if (data.metadata) {
      this._populateMetadata(data.metadata);
    }

    // Populate AI insights
    if (data.aiInsights) {
      this._populateAIInsights(data.aiInsights);
    }

    // Populate user inputs
    if (data.userInputs) {
      this._populateUserInputs(data.userInputs);
    }

    // Show validation errors
    if (data.validation && this.config.showValidation) {
      this._populateValidation(data.validation);
    }

    // Show connections (if enabled)
    if (data.connections && this.config.showConnections) {
      this._populateConnections(data.connections);
    }

    // Reset modifications tracker
    this.modifications = {
      summaryEdited: false,
      categoryChanged: false,
      tagsChanged: false,
      notesEdited: false
    };

    // Clear regeneration history
    this.regenerationHistory = [];
  }

  /**
   * Populate metadata section
   * @private
   */
  _populateMetadata(metadata) {
    const thumbnail = this.element.querySelector('.preview-modal__video-thumbnail');
    const title = this.element.querySelector('.preview-modal__video-title');
    const channel = this.element.querySelector('.preview-modal__video-channel');
    const date = this.element.querySelector('.preview-modal__video-date');
    const duration = this.element.querySelector('.preview-modal__video-duration');
    const link = this.element.querySelector('.preview-modal__video-link');

    thumbnail.src = metadata.thumbnailUrl || '';
    thumbnail.alt = `Thumbnail for ${metadata.title}`;
    title.textContent = metadata.title || 'Untitled Video';
    channel.textContent = metadata.channelTitle || 'Unknown Channel';
    
    if (metadata.publishedAt) {
      const publishDate = new Date(metadata.publishedAt);
      date.textContent = publishDate.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
      });
    }
    
    if (metadata.duration) {
      duration.textContent = this._formatDuration(metadata.duration);
    }
    
    link.href = metadata.canonicalUrl || `https://www.youtube.com/watch?v=${metadata.youtubeId}`;
  }

  /**
   * Populate AI insights section
   * @private
   */
  async _populateAIInsights(aiInsights) {
    // Summary
    this.summaryField.value = aiInsights.summary || '';

    // Confidence badge
    if (aiInsights.confidence !== undefined) {
      const confidenceBadge = this.element.querySelector('.preview-modal__confidence-badge');
      const confidencePercent = Math.round(aiInsights.confidence * 100);
      confidenceBadge.textContent = `${confidencePercent}% confidence`;
      
      // Color based on confidence
      if (confidencePercent >= 80) {
        confidenceBadge.style.background = 'var(--yt-shelf-success)';
      } else if (confidencePercent >= 50) {
        confidenceBadge.style.background = 'var(--yt-shelf-warning)';
      } else {
        confidenceBadge.style.background = 'var(--yt-shelf-error)';
      }
    }

    // Category
    if (this.categoryRepository) {
      await this._initializeCategoryDropdown(aiInsights.suggestedCategory);
    }

    // Tags
    if (this.tagRepository) {
      await this._initializeTagsDropdown(aiInsights.generatedTags || []);
    }
  }

  /**
   * Initialize category dropdown
   * @private
   */
  async _initializeCategoryDropdown(suggestedCategory) {
    if (!this.element) {
      console.warn('PreviewModal: Cannot initialize category dropdown - element destroyed');
      return;
    }
    
    const container = this.element.querySelector('.preview-modal__category-selector');
    if (!container) {
      console.warn('PreviewModal: Category selector container not found');
      return;
    }
    
    const categories = await this.categoryRepository.getAll();
    
    // Show AI suggestion
    const suggestionSpan = this.element.querySelector('.preview-modal__ai-suggestion--category');
    if (suggestedCategory) {
      const category = categories.find(c => c.categoryId === suggestedCategory);
      suggestionSpan.textContent = category?.name || 'None';
    } else {
      suggestionSpan.textContent = 'None';
    }

    // Create dropdown
    this.categoryDropdown = new MultiSelectDropdown({
      container,
      options: categories.map(cat => ({
        id: cat.categoryId,
        name: cat.name,
        normalizedName: cat.normalizedName,
        usageCount: cat.usageCount,
        icon: cat.icon,
        color: cat.color,
        description: cat.description
      })),
      selected: suggestedCategory ? [suggestedCategory] : [],
      allowCreate: true,
      maxSelections: 1,
      placeholder: 'Select category...',
      onChange: (selected) => {
        const oldValue = this.currentData.aiInsights.suggestedCategory;
        const newValue = selected[0]?.id || null;
        this.currentData.aiInsights.suggestedCategory = newValue;
        this.modifications.categoryChanged = true;
        this._handleFieldChange('category', newValue, oldValue);
      },
      onCreate: async (name) => {
        const category = await this.categoryRepository.create({ name });
        return {
          id: category.categoryId,
          name: category.name,
          normalizedName: category.normalizedName,
          usageCount: category.usageCount
        };
      }
    });
  }

  /**
   * Initialize tags dropdown
   * @private
   */
  async _initializeTagsDropdown(generatedTags, userTags = []) {
    if (!this.element) {
      console.warn('PreviewModal: Cannot initialize tags dropdown - element destroyed');
      return;
    }
    
    const container = this.element.querySelector('.preview-modal__tags-selector');
    if (!container) {
      console.warn('PreviewModal: Tags selector container not found');
      return;
    }
    
    const tags = await this.tagRepository.getMostUsed(50);

    // Update tag counts
    const aiCountSpan = this.element.querySelector('.preview-modal__tag-count--ai');
    const userCountSpan = this.element.querySelector('.preview-modal__tag-count--user');
    aiCountSpan.textContent = `${generatedTags.length} AI-suggested`;
    userCountSpan.textContent = `${userTags.length} user tags`;

    // Combine AI and user tags for selection
    const allSelectedTags = [...generatedTags, ...userTags];

    // Create dropdown
    this.tagsDropdown = new MultiSelectDropdown({
      container,
      options: tags.map(tag => ({
        id: tag.tagId,
        name: tag.name,
        normalizedName: tag.normalizedName,
        usageCount: tag.usageCount
      })),
      selected: allSelectedTags,
      allowCreate: true,
      maxSelections: 20,
      searchable: true,
      placeholder: 'Select or create tags...',
      onChange: (selected) => {
        const oldValue = this.currentData.aiInsights.generatedTags;
        const newValue = selected.map(s => s.id);
        this.currentData.aiInsights.generatedTags = newValue;
        this.modifications.tagsChanged = true;
        this._handleFieldChange('tags', newValue, oldValue);
        
        // Update counts (distinguish AI vs user later if needed)
        aiCountSpan.textContent = `${newValue.length} tags selected`;
      },
      onCreate: async (name) => {
        const tag = await this.tagRepository.create({ name });
        return {
          id: tag.tagId,
          name: tag.name,
          normalizedName: tag.normalizedName,
          usageCount: tag.usageCount
        };
      }
    });
  }

  /**
   * Populate user inputs section
   * @private
   */
  _populateUserInputs(userInputs) {
    // Notes
    this.notesField.value = userInputs.notes || '';
    this._updateCharCount();

    // Collections (if needed - depends on your data model)
    // TODO: Initialize collections dropdown if you have a CollectionRepository
  }

  /**
   * Populate validation section
   * @private
   */
  _populateValidation(validation) {
    if (validation.isDuplicate && validation.existingEntryId) {
      this.setDuplicateWarning(validation.existingEntryId);
    }

    if (!validation.isValid && validation.errors.length > 0) {
      this.setValidationErrors(validation.errors);
    }
  }

  /**
   * Populate connections section
   * @private
   */
  _populateConnections(connections) {
    if (!connections.relatedVideos || connections.relatedVideos.length === 0) {
      return;
    }

    const section = this.element.querySelector('.preview-modal__section--connections');
    const list = section.querySelector('.preview-modal__connections-list');
    const badge = section.querySelector('.preview-modal__connections-count');

    badge.textContent = `${connections.relatedVideos.length} found`;
    section.removeAttribute('hidden');

    list.innerHTML = connections.relatedVideos.map(video => `
      <li class="preview-modal__connection-item">
        <div class="preview-modal__connection-info">
          <span class="preview-modal__connection-title">${video.title || 'Untitled'}</span>
          <span class="preview-modal__connection-score">${Math.round(video.similarityScore * 100)}% similar</span>
        </div>
      </li>
    `).join('');
  }

  /**
   * Get current edited data
   * @returns {Object}
   */
  getData() {
    return {
      summary: this.summaryField.value,
      suggestedCategory: this.currentData.aiInsights.suggestedCategory,
      generatedTags: this.currentData.aiInsights.generatedTags,
      notes: this.notesField.value,
      collections: this.currentData.userInputs?.collections || [],
      modifications: this.modifications,
      regenerations: this.regenerationHistory
    };
  }

  /**
   * Get list of user modifications
   * @returns {Object}
   */
  getModifications() {
    return this.modifications;
  }

  /**
   * Check if there are unsaved changes
   * @returns {boolean}
   */
  hasUnsavedChanges() {
    return Object.values(this.modifications).some(modified => modified);
  }

  /**
   * Set summary text
   * @param {string} text
   */
  setSummary(text) {
    this.summaryField.value = text;
    this.currentData.aiInsights.summary = text;
  }

  /**
   * Set category
   * @param {string} categoryId
   */
  setCategory(categoryId) {
    if (this.categoryDropdown) {
      // Update dropdown selection
      this.categoryDropdown.setSelected([categoryId]);
    }
    this.currentData.aiInsights.suggestedCategory = categoryId;
  }

  /**
   * Set tags
   * @param {Array<string>} tagIds
   */
  setTags(tagIds) {
    if (this.tagsDropdown) {
      this.tagsDropdown.setSelected(tagIds);
    }
    this.currentData.aiInsights.generatedTags = tagIds;
  }

  /**
   * Set notes text
   * @param {string} text
   */
  setNotes(text) {
    this.notesField.value = text;
    this.currentData.userInputs.notes = text;
    this._updateCharCount();
  }

  /**
   * Clear specific field
   * @param {string} fieldName
   */
  clearField(fieldName) {
    switch (fieldName) {
      case 'summary':
        this.setSummary('');
        break;
      case 'category':
        this.setCategory(null);
        break;
      case 'tags':
        this.setTags([]);
        break;
      case 'notes':
        this.setNotes('');
        break;
    }
  }

  /**
   * Show feedback section for field regeneration
   * @private
   */
  _showFeedbackSection(field) {
    const section = this.element.querySelector(`[data-field="${field}"]`);
    const feedbackSection = section.querySelector('.preview-modal__feedback-section');
    feedbackSection.removeAttribute('hidden');
    
    // Focus feedback input
    const feedbackInput = feedbackSection.querySelector('.preview-modal__feedback-input');
    feedbackInput.focus();
  }

  /**
   * Hide feedback section
   * @private
   */
  _hideFeedbackSection(feedbackSection) {
    feedbackSection.setAttribute('hidden', '');
    
    // Clear feedback input
    const feedbackInput = feedbackSection.querySelector('.preview-modal__feedback-input');
    feedbackInput.value = '';
  }

  /**
   * Regenerate field with feedback
   * @param {string} field - Field name
   * @param {string} feedback - User feedback
   */
  async regenerateField(field, feedback) {
    await this._handleRegenerate(field, feedback);
  }

  /**
   * Handle regeneration request
   * @private
   */
  async _handleRegenerate(field, feedback) {
    // Show loading state
    this.setRegenerating(field, true);

    // Hide feedback section
    const section = this.element.querySelector(`[data-field="${field}"]`);
    const feedbackSection = section.querySelector('.preview-modal__feedback-section');
    this._hideFeedbackSection(feedbackSection);

    try {
      // Call regeneration callback
      const result = await this.onRegenerate(field, feedback);

      // Update field with new value
      this.updateRegeneratedField(field, result);

      // Track regeneration
      this.regenerationHistory.push({
        field,
        feedback,
        timestamp: new Date().toISOString(),
        result
      });

    } catch (error) {
      console.error(`Failed to regenerate ${field}:`, error);
      this.showBanner('error', `Failed to regenerate ${field}. Please try again.`);
    } finally {
      // Hide loading state
      this.setRegenerating(field, false);
    }
  }

  /**
   * Set regenerating state for field
   * @param {string} field
   * @param {boolean} isRegenerating
   */
  setRegenerating(field, isRegenerating) {
    const section = this.element.querySelector(`[data-field="${field}"]`);
    const loadingDiv = section.querySelector('.preview-modal__field-loading');
    
    if (isRegenerating) {
      loadingDiv.removeAttribute('hidden');
    } else {
      loadingDiv.setAttribute('hidden', '');
    }
  }

  /**
   * Update field with regenerated value
   * @param {string} field
   * @param {any} newValue
   */
  updateRegeneratedField(field, newValue) {
    switch (field) {
      case 'summary':
        this.setSummary(newValue);
        break;
      case 'category':
        this.setCategory(newValue);
        break;
      case 'tags':
        this.setTags(newValue);
        break;
    }
  }

  /**
   * Set validation errors
   * @param {Array} errors
   */
  setValidationErrors(errors) {
    this.validationErrors = errors;

    if (errors.length > 0) {
      const firstError = errors[0];
      this.showBanner('error', firstError.message);
      this.highlightField(firstError.field);
    }
  }

  /**
   * Clear validation errors
   */
  clearValidationErrors() {
    this.validationErrors = [];
    this.hideBanner();
    
    // Remove all field highlights
    const fields = this.element.querySelectorAll('[data-field]');
    fields.forEach(field => {
      field.classList.remove('preview-modal__field--error');
    });
  }

  /**
   * Highlight specific field
   * @param {string} fieldName
   */
  highlightField(fieldName) {
    const field = this.element.querySelector(`[data-field="${fieldName}"]`);
    if (field) {
      field.classList.add('preview-modal__field--error');
    }
  }

  /**
   * Validate all fields
   * @returns {boolean}
   */
  validate() {
    const errors = [];

    // Check required collections
    if (!this.currentData.userInputs?.collections || this.currentData.userInputs.collections.length === 0) {
      errors.push({
        field: 'collections',
        message: 'Please select at least one collection'
      });
    }

    this.setValidationErrors(errors);
    return errors.length === 0;
  }

  /**
   * Show loading overlay
   * @param {boolean} isLoading
   * @param {string} message
   */
  setLoading(isLoading, message = 'Processing with AI...') {
    const overlay = this.element.querySelector('.preview-modal__loading-overlay');
    const messageEl = overlay.querySelector('.preview-modal__loading-message');
    
    if (isLoading) {
      messageEl.textContent = message;
      overlay.removeAttribute('hidden');
    } else {
      overlay.setAttribute('hidden', '');
    }
  }

  /**
   * Show banner message
   * @param {string} type - info, warning, error, success
   * @param {string} message
   */
  showBanner(type, message) {
    const banner = this.element.querySelector('.preview-modal__banner');
    const messageEl = banner.querySelector('.preview-modal__banner-message');
    
    banner.className = `preview-modal__banner preview-modal__banner--${type}`;
    messageEl.textContent = message;
    banner.removeAttribute('hidden');
  }

  /**
   * Hide banner
   */
  hideBanner() {
    const banner = this.element.querySelector('.preview-modal__banner');
    banner.setAttribute('hidden', '');
  }

  /**
   * Set duplicate warning
   * @param {string} existingEntryId
   */
  setDuplicateWarning(existingEntryId) {
    this.showBanner('warning', '⚠️ This video is already saved.');
    
    const actionBtn = this.element.querySelector('.preview-modal__banner-action');
    actionBtn.textContent = 'View existing entry →';
    actionBtn.dataset.existingEntryId = existingEntryId;
    actionBtn.removeAttribute('hidden');
  }

  /**
   * Handle banner action click
   * @private
   */
  _handleBannerAction() {
    const actionBtn = this.element.querySelector('.preview-modal__banner-action');
    const existingEntryId = actionBtn.dataset.existingEntryId;
    
    if (existingEntryId) {
      // Navigate to existing entry (implement based on your routing)
      console.log('Navigate to existing entry:', existingEntryId);
      this.close();
    }
  }

  /**
   * Disable all interactions
   */
  disable() {
    this.container.style.pointerEvents = 'none';
    this.container.style.opacity = '0.6';
  }

  /**
   * Re-enable interactions
   */
  enable() {
    this.container.style.pointerEvents = '';
    this.container.style.opacity = '';
  }

  /**
   * Focus specific field
   * @param {string} fieldName
   */
  focusField(fieldName) {
    switch (fieldName) {
      case 'summary':
        this.summaryField.focus();
        break;
      case 'category':
        if (this.categoryDropdown) {
          const trigger = this.element.querySelector('.preview-modal__category-selector .multiselect__trigger');
          trigger?.focus();
        }
        break;
      case 'tags':
        if (this.tagsDropdown) {
          const trigger = this.element.querySelector('.preview-modal__tags-selector .multiselect__trigger');
          trigger?.focus();
        }
        break;
      case 'notes':
        this.notesField.focus();
        break;
    }
  }

  /**
   * Handle field change
   * @private
   */
  _handleFieldChange(field, newValue, oldValue) {
    // Update unsaved changes indicator
    const indicator = this.element.querySelector('.preview-modal__modification-indicator');
    if (this.hasUnsavedChanges()) {
      indicator.removeAttribute('hidden');
    } else {
      indicator.setAttribute('hidden', '');
    }

    // Call callback
    this.onFieldChange(field, oldValue, newValue);
  }

  /**
   * Update character count for notes field
   * @private
   */
  _updateCharCount() {
    const charCount = this.element.querySelector('.preview-modal__char-count');
    const count = this.notesField.value.length;
    charCount.textContent = `${count} / 10,000 characters`;
  }

  /**
   * Handle cancel button
   * @private
   */
  _handleCancel() {
    // Call callback - let it decide whether to close
    this.onCancel();
  }

  /**
   * Handle save button
   * @private
   */
  async _handleSave() {
    // Validate
    if (!this.validate()) {
      return;
    }

    // Get edited data
    const data = this.getData();

    // Call callback
    try {
      await this.onSave(data);
      this.close();
    } catch (error) {
      console.error('Failed to save:', error);
      this.showBanner('error', 'Failed to save video. Please try again.');
    }
  }

  /**
   * Format duration in seconds to MM:SS or HH:MM:SS
   * @private
   */
  _formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    } else {
      return `${minutes}:${String(secs).padStart(2, '0')}`;
    }
  }

  /**
   * Clean up and remove modal
   */
  destroy() {
    // Remove all event listeners
    this.eventListeners.forEach(({ element, event, handler }) => {
      element.removeEventListener(event, handler);
    });

    // Destroy dropdowns
    this.categoryDropdown?.destroy();
    this.tagsDropdown?.destroy();
    this.collectionsDropdown?.destroy();

    // Remove from DOM
    this.element.remove();

    // Clear references
    this.element = null;
    this.backdrop = null;
    this.container = null;
    this.summaryField = null;
    this.notesField = null;
    this.categoryDropdown = null;
    this.tagsDropdown = null;
    this.collectionsDropdown = null;
    this.eventListeners = [];
  }
}
