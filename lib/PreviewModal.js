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
    this.collectionRepository = options.collectionRepository;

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
                <div class="preview-modal__feedback-examples">
                  <strong>Examples:</strong>
                  <ul class="preview-modal__feedback-examples-list">
                    <li>"Make this more detailed with specific examples"</li>
                    <li>"Shorten to 2-3 sentences, focus on key points"</li>
                    <li>"Add more technical details about implementation"</li>
                  </ul>
                </div>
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
              <!-- AI Suggested Category Chip -->
              <div class="preview-modal__ai-chips" data-ai-category-chips></div>
              
              <!-- MultiSelectDropdown will mount here -->
              <div class="preview-modal__category-selector" data-multiselect-container></div>
              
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
                <div class="preview-modal__feedback-examples">
                  <strong>Examples:</strong>
                  <ul class="preview-modal__feedback-examples-list">
                    <li>"This is too broad, be more specific"</li>
                    <li>"Choose a more technical category"</li>
                    <li>"Pick a category that focuses on the learning aspect"</li>
                  </ul>
                </div>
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
              <!-- AI Suggested Tags Chips -->
              <div class="preview-modal__ai-chips" data-ai-tags-chips></div>
              
              <!-- MultiSelectDropdown will mount here -->
              <div class="preview-modal__tags-selector" data-multiselect-container></div>
              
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
                <div class="preview-modal__feedback-examples">
                  <strong>Examples:</strong>
                  <ul class="preview-modal__feedback-examples-list">
                    <li>"Add more technical tags about frameworks used"</li>
                    <li>"Include tags for difficulty level (beginner/advanced)"</li>
                    <li>"Add domain-specific tags for the industry"</li>
                  </ul>
                </div>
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
          
          <!-- Section 5: Collections (read-only display) -->
          <section class="preview-modal__section preview-modal__section--user" data-field="collections">
            <div class="preview-modal__section-header">
              <h3 class="preview-modal__section-title">Collection</h3>
            </div>
            
            <div class="preview-modal__field-group">
              <div class="preview-modal__collection-display" data-collection-display>
                <!-- Collection name(s) will be displayed here -->
              </div>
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
            <button class="preview-modal__footer-btn preview-modal__footer-btn--secondary" data-action="discard" type="button" hidden>
              Discard Changes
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
    const discardBtn = this.element.querySelector('[data-action="discard"]');
    console.log('PreviewModal: Attaching cancel button listener', cancelBtn);
    this._addEventListener(cancelBtn, 'click', () => {
      console.log('PreviewModal: Cancel button clicked!');
      this._handleCancel();
    });
    this._addEventListener(saveBtn, 'click', () => this._handleSave());
    this._addEventListener(discardBtn, 'click', () => this.discardChanges());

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
   * @returns {Promise<void>}
   */
  async populate(data) {
    console.log('PreviewModal: populate() called with data:', data);
    
    if (!data) {
      console.error('PreviewModal: Cannot populate - data is null/undefined');
      return;
    }

    // Deep clone data to avoid mutations
    this.originalData = JSON.parse(JSON.stringify(data));
    this.currentData = JSON.parse(JSON.stringify(data));

    try {
      // 1. Populate video metadata (read-only) - REQUIRED
      if (data.metadata) {
        this._populateMetadata(data.metadata);
        console.log('✅ Metadata populated');
      } else {
        console.warn('⚠️ No metadata provided');
      }

      // 2. Populate user inputs (editable) - REQUIRED
      // Must be done before AI insights to initialize dropdowns
      if (data.userInputs) {
        await this._populateUserInputs(data.userInputs);
        console.log('✅ User inputs populated');
      } else {
        console.warn('⚠️ No user inputs provided');
        // Initialize with empty values
        await this._populateUserInputs({
          collections: [],
          tags: [],
          notes: ''
        });
      }

      // 3. Populate AI insights (editable) - OPTIONAL
      // Can be populated later via setSummary/setCategory/setTags
      if (data.aiInsights) {
        await this._populateAIInsights(data.aiInsights, data.userInputs?.tags || []);
        console.log('✅ AI insights populated');
      } else {
        // Initialize with empty AI insights
        await this._populateAIInsights({
          summary: '',
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0
        }, data.userInputs?.tags || []);
        console.log('ℹ️ AI insights initialized empty (will be populated by background processing)');
      }

      // 4. Show validation errors (if any)
      if (data.validation && this.config.showValidation) {
        this._populateValidation(data.validation);
        console.log('✅ Validation populated');
      }

      // 5. Show connections (if enabled and available)
      if (data.connections && this.config.showConnections) {
        this._populateConnections(data.connections);
        console.log('✅ Connections populated');
      }

      // 6. Reset modifications tracker
      this.modifications = {
        summaryEdited: false,
        categoryChanged: false,
        tagsChanged: false,
        notesEdited: false,
        collectionsChanged: false
      };

      // 7. Clear regeneration history
      this.regenerationHistory = [];

      console.log('✅ PreviewModal population complete');
    } catch (error) {
      console.error('❌ Error during PreviewModal population:', error);
      this.showBanner('error', 'Failed to load preview data. Some fields may be missing.');
    }
  }

  /**
   * Populate metadata section (read-only video information)
   * @private
   * @param {Object} metadata - Video metadata from YouTube
   */
  _populateMetadata(metadata) {
    if (!metadata) {
      console.warn('PreviewModal: No metadata to populate');
      return;
    }

    const thumbnail = this.element.querySelector('.preview-modal__video-thumbnail');
    const title = this.element.querySelector('.preview-modal__video-title');
    const channel = this.element.querySelector('.preview-modal__video-channel');
    const date = this.element.querySelector('.preview-modal__video-date');
    const duration = this.element.querySelector('.preview-modal__video-duration');
    const link = this.element.querySelector('.preview-modal__video-link');

    // Thumbnail
    if (thumbnail) {
      thumbnail.src = metadata.thumbnailUrl || '';
      thumbnail.alt = `Thumbnail for ${metadata.title || 'video'}`;
      thumbnail.onerror = () => {
        thumbnail.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="120" height="90" fill="%23666"%3E%3Crect width="120" height="90" fill="%23f0f0f0"/%3E%3Ctext x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle"%3ENo image%3C/text%3E%3C/svg%3E';
      };
    }

    // Title
    if (title) {
      title.textContent = metadata.title || 'Untitled Video';
      title.title = metadata.title || ''; // Tooltip for long titles
    }

    // Channel
    if (channel) {
      channel.textContent = metadata.channelTitle || metadata.channel || 'Unknown Channel';
    }
    
    // Published date
    if (date && metadata.publishedAt) {
      try {
        const publishDate = new Date(metadata.publishedAt);
        if (!isNaN(publishDate.getTime())) {
          date.textContent = publishDate.toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric' 
          });
        } else {
          date.textContent = 'Unknown date';
        }
      } catch (error) {
        console.warn('Failed to parse publishedAt:', metadata.publishedAt);
        date.textContent = 'Unknown date';
      }
    } else if (date) {
      date.textContent = 'Unknown date';
    }
    
    // Duration
    if (duration && metadata.duration !== undefined) {
      duration.textContent = this._formatDuration(metadata.duration);
    } else if (duration) {
      duration.textContent = 'Unknown duration';
    }
    
    // YouTube link
    if (link) {
      link.href = metadata.canonicalUrl || 
                  metadata.url || 
                  `https://www.youtube.com/watch?v=${metadata.youtubeId}`;
    }
  }

  /**
   * Populate AI insights section (editable AI-generated content)
   * @private
   * @param {Object} aiInsights - AI-generated insights
   * @param {Array<string>} userTags - User-provided tags (separate from AI tags)
   */
  async _populateAIInsights(aiInsights, userTags = []) {
    if (!this.element) {
      console.warn('PreviewModal: Cannot populate AI insights - element destroyed');
      return;
    }
    
    if (!aiInsights) {
      console.warn('PreviewModal: No AI insights to populate');
      aiInsights = {
        summary: '',
        suggestedCategory: null,
        generatedTags: [],
        confidence: 0
      };
    }

    // Summary
    if (this.summaryField) {
      this.summaryField.value = aiInsights.summary || '';
      this.summaryField.placeholder = aiInsights.summary ? 
        '' : 
        'AI-generated summary will appear here after processing...';
    }

    // Clear AI suggestion chips (they're only for NEW AI generations, not edit mode)
    const categoryChipsContainer = this.element.querySelector('[data-ai-category-chips]');
    if (categoryChipsContainer) {
      categoryChipsContainer.innerHTML = '';
    }
    const tagsChipsContainer = this.element.querySelector('[data-ai-tags-chips]');
    if (tagsChipsContainer) {
      tagsChipsContainer.innerHTML = '';
    }

    // Confidence badge
    const confidenceBadge = this.element.querySelector('.preview-modal__confidence-badge');
    if (confidenceBadge) {
      if (aiInsights.confidence !== undefined && aiInsights.confidence > 0) {
        const confidencePercent = Math.round(aiInsights.confidence * 100);
        confidenceBadge.textContent = `${confidencePercent}% confidence`;
        confidenceBadge.removeAttribute('hidden');
        
        // Color based on confidence
        if (confidencePercent >= 80) {
          confidenceBadge.style.background = 'var(--yt-shelf-success)';
        } else if (confidencePercent >= 50) {
          confidenceBadge.style.background = 'var(--yt-shelf-warning)';
        } else {
          confidenceBadge.style.background = 'var(--yt-shelf-error)';
        }
      } else {
        confidenceBadge.setAttribute('hidden', '');
      }
    }

    // Category dropdown
    if (this.categoryRepository) {
      try {
        await this._initializeCategoryDropdown(aiInsights.suggestedCategory);
      } catch (error) {
        console.error('Failed to initialize category dropdown:', error);
        this.showBanner('warning', 'Category selection unavailable');
      }
    } else {
      console.warn('PreviewModal: categoryRepository not provided, skipping category dropdown');
    }

    // Tags dropdown (combine AI-generated and user-provided tags)
    if (this.tagRepository) {
      try {
        await this._initializeTagsDropdown(
          aiInsights.generatedTags || [], 
          userTags
        );
      } catch (error) {
        console.error('Failed to initialize tags dropdown:', error);
        this.showBanner('warning', 'Tag selection unavailable');
      }
    } else {
      console.warn('PreviewModal: tagRepository not provided, skipping tags dropdown');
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
    
    // Initialize with empty options first to avoid blocking
    const categories = [];

    // Create dropdown (without selected values - will set after options load)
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
      selected: [],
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
    
    // Load categories asynchronously without blocking
    this.categoryRepository.getAll().then(cats => {
      if (this.categoryDropdown) {
        const options = cats.map(cat => ({
          id: cat.categoryId,
          name: cat.name,
          normalizedName: cat.normalizedName,
          usageCount: cat.usageCount,
          icon: cat.icon,
          color: cat.color,
          description: cat.description
        }));
        this.categoryDropdown.setOptions(options);
        console.log('✅ Category dropdown loaded with', cats.length, 'categories');
        
        // Now set selected value if provided (after options are loaded)
        if (suggestedCategory) {
          this.categoryDropdown.setSelected([suggestedCategory]);
          console.log('✅ Category pre-selected:', suggestedCategory);
        }
      }
    }).catch(error => {
      console.error('❌ Failed to load categories:', error);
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
    
    // Initialize with empty options first to avoid blocking
    const tags = [];

    // Combine AI and user tags for selection (will set after options load)
    const allSelectedTags = [...generatedTags, ...userTags];

    // Create dropdown (without selected values - will set after options load)
    this.tagsDropdown = new MultiSelectDropdown({
      container,
      options: tags.map(tag => ({
        id: tag.tagId,
        name: tag.name,
        normalizedName: tag.normalizedName,
        usageCount: tag.usageCount
      })),
      selected: [],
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
    
    // Load tags asynchronously without blocking
    this.tagRepository.getMostUsed(50).then(loadedTags => {
      if (this.tagsDropdown) {
        const options = loadedTags.map(tag => ({
          id: tag.tagId,
          name: tag.name,
          normalizedName: tag.normalizedName,
          usageCount: tag.usageCount
        }));
        this.tagsDropdown.setOptions(options);
        console.log('✅ Tags dropdown loaded with', loadedTags.length, 'tags');
        
        // Now set selected values if provided (after options are loaded)
        if (allSelectedTags.length > 0) {
          this.tagsDropdown.setSelected(allSelectedTags);
          console.log('✅ Tags pre-selected:', allSelectedTags.length, 'tags');
        }
      }
    }).catch(error => {
      console.error('❌ Failed to load tags:', error);
    });
  }

  /**
   * Display collections (read-only)
   * @private
   * @param {Array<string>} collectionIds - Collection IDs to display
   */
  async _displayCollections(collectionIds = []) {
    console.log('📁 _displayCollections called with:', collectionIds);
    
    if (!this.element) {
      console.warn('PreviewModal: Cannot display collections - element destroyed');
      return;
    }
    
    const container = this.element.querySelector('[data-collection-display]');
    if (!container) {
      console.warn('PreviewModal: Collection display container not found');
      return;
    }

    if (collectionIds.length === 0) {
      console.log('⚠️ No collection IDs provided');
      container.innerHTML = '<p class="preview-modal__empty-state">No collection selected</p>';
      return;
    }

    console.log('🔍 Loading collections from repository...');
    
    // Load collections with await
    try {
      const allCollections = await this.collectionRepository.getAll();
      console.log('📚 Loaded all collections:', allCollections.length);
      console.log('📦 Available collections:', allCollections.map(c => ({
        id: c.id,
        collectionId: c.collectionId,
        name: c.name
      })));
      
      // Match collections by either collectionId or id (handles both repository and fallback formats)
      const selectedCollections = allCollections.filter(col => 
        collectionIds.includes(col.collectionId) || collectionIds.includes(col.id)
      );
      console.log('✅ Matched collections:', selectedCollections.map(c => c.name));

      if (selectedCollections.length === 0) {
        console.warn('⚠️ No matching collections found for IDs:', collectionIds);
        container.innerHTML = '<p class="preview-modal__empty-state">Collection not found</p>';
        return;
      }

      // Display as simple text with icon
      container.innerHTML = selectedCollections.map(col => `
        <div class="preview-modal__collection-item">
          <span class="preview-modal__collection-icon">${col.icon || '📁'}</span>
          <span class="preview-modal__collection-name">${this._escapeHtml(col.name)}</span>
        </div>
      `).join('');
      
      console.log('✅ Displayed collections:', selectedCollections.map(c => c.name));
    } catch (error) {
      console.error('❌ Failed to load collections:', error);
      // Show collection IDs as fallback
      container.innerHTML = collectionIds.map(id => `
        <div class="preview-modal__collection-item">
          <span class="preview-modal__collection-icon">📁</span>
          <span class="preview-modal__collection-name">Collection (ID: ${this._escapeHtml(id)})</span>
        </div>
      `).join('');
    }
  }

  /**
   * Initialize collections dropdown (DEPRECATED - now using read-only display)
   * @private
   * @param {Array<string>} selectedCollections - Collection IDs to pre-select
   */
  async _initializeCollectionsDropdown(selectedCollections = []) {
    if (!this.element) {
      console.warn('PreviewModal: Cannot initialize collections dropdown - element destroyed');
      return;
    }
    
    const container = this.element.querySelector('.preview-modal__collections-selector');
    if (!container) {
      console.warn('PreviewModal: Collections selector container not found');
      return;
    }

    // Destroy existing dropdown if present
    if (this.collectionsDropdown) {
      this.collectionsDropdown.destroy();
      this.collectionsDropdown = null;
    }
    
    // Initialize with empty options first to avoid blocking
    const collections = [];
    
    // Ensure at least one collection ID is selected
    const initialSelection = selectedCollections.length > 0 ? 
      selectedCollections : 
      [];

    // Create dropdown
    this.collectionsDropdown = new MultiSelectDropdown({
      container,
      options: collections.map(col => ({
        id: col.collectionId,
        name: col.name,
        description: col.description,
        icon: col.icon,
        videoCount: col.videoCount
      })),
      selected: initialSelection,
      allowCreate: true,
      maxSelections: 10, // Allow multiple collections
      searchable: true,
      placeholder: 'Select collections...',
      onChange: (selected) => {
        const oldValue = this.currentData.userInputs?.collections || [];
        const newValue = selected.map(s => s.id);
        
        // Ensure currentData structure exists
        if (!this.currentData.userInputs) {
          this.currentData.userInputs = {};
        }
        this.currentData.userInputs.collections = newValue;
        
        this.modifications.collectionsChanged = true;
        this._handleFieldChange('collections', newValue, oldValue);
        
        // Validate - collections is required
        if (newValue.length === 0) {
          this.setValidationErrors([{
            field: 'collections',
            message: 'At least one collection is required'
          }]);
        } else {
          this.clearValidationErrors();
        }
      },
      onCreate: async (name) => {
        try {
          const collection = await this.collectionRepository.create({ 
            name,
            description: `Created from video save: ${name}`,
            icon: '📁'
          });
          return {
            id: collection.collectionId,
            name: collection.name,
            description: collection.description,
            icon: collection.icon,
            videoCount: 0
          };
        } catch (error) {
          console.error('Failed to create collection:', error);
          throw error;
        }
      }
    });
    
    // Load collections asynchronously without blocking
    this.collectionRepository.getAll().then(cols => {
      if (this.collectionsDropdown) {
        const options = cols.map(col => ({
          id: col.collectionId,
          name: col.name,
          description: col.description,
          icon: col.icon,
          videoCount: col.videoCount
        }));
        this.collectionsDropdown.setOptions(options);
        
        // If no collections were initially selected, select first one
        if (selectedCollections.length === 0 && cols.length > 0) {
          this.collectionsDropdown.setSelected([cols[0].collectionId]);
        }
        
        console.log('✅ Collections dropdown loaded with', cols.length, 'collections');
      }
    }).catch(error => {
      console.error('❌ Failed to load collections:', error);
    });

    // Ensure currentData is initialized
    if (!this.currentData.userInputs) {
      this.currentData.userInputs = {};
    }
    this.currentData.userInputs.collections = initialSelection;
  }

  /**
   * Populate user inputs section (editable user-provided data)
   * @private
   * @param {Object} userInputs - User-provided inputs
   * @returns {Promise<void>}
   */
  async _populateUserInputs(userInputs) {
    if (!userInputs) {
      console.warn('PreviewModal: No user inputs to populate');
      userInputs = {
        collections: [],
        tags: [],
        notes: ''
      };
    }

    // Notes field
    if (this.notesField) {
      this.notesField.value = userInputs.notes || '';
      this._updateCharCount();
    }

    // Display collections (read-only)
    if (userInputs.collections && userInputs.collections.length > 0) {
      console.log('📁 Displaying collections:', userInputs.collections);
      await this._displayCollections(userInputs.collections);
    } else {
      console.log('⚠️ No collections to display:', userInputs.collections);
    }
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
    // Debug log to trace currentData state
    console.log('🔍 PreviewModal.getData() - currentData.aiInsights:', JSON.stringify({
      exists: !!this.currentData.aiInsights,
      suggestedCategoryName: this.currentData.aiInsights?.suggestedCategoryName,
      suggestedTagNames: this.currentData.aiInsights?.suggestedTagNames,
      summary: this.currentData.aiInsights?.summary ? `${this.currentData.aiInsights.summary.substring(0, 50)}...` : null,
      confidence: this.currentData.aiInsights?.confidence,
      ollamaModel: this.currentData.aiInsights?.ollamaModel,
      processingStatus: this.currentData.aiInsights?.processingStatus
    }, null, 2));

    // Get collections from dropdown if available
    const collections = this.collectionsDropdown ? 
      this.collectionsDropdown.getSelected().map(c => c.id) : 
      (this.currentData.userInputs?.collections || []);

    // Get category - can be ID (user-selected) or name (AI-generated)
    // Repository will handle name-to-ID conversion with getOrCreate
    let suggestedCategory = this.currentData.aiInsights?.suggestedCategory || 
                           this.currentData.aiInsights?.suggestedCategoryName || 
                           null;
    
    console.log(`🔍 Category value:`, suggestedCategory, `(type: ${typeof suggestedCategory})`);
    if (suggestedCategory && typeof suggestedCategory === 'string' && this.categoryDropdown) {
      const matchingOption = this.categoryDropdown.options.find(opt => opt.name === suggestedCategory);
      if (matchingOption) {
        console.log(`✅ Category "${suggestedCategory}" exists in dropdown with ID: ${matchingOption.id}`);
      } else {
        console.log(`📝 Category "${suggestedCategory}" will be created by repository`);
      }
    }

    // Get tags - can be IDs (user-selected) or names (AI-generated)
    // Repository will handle name-to-ID conversion with getOrCreate
    console.log(`🔍 Checking for tags...`);
    console.log(`   - aiInsights.generatedTags:`, this.currentData.aiInsights?.generatedTags);
    console.log(`   - aiInsights.suggestedTagNames:`, this.currentData.aiInsights?.suggestedTagNames);
    
    // Check length to avoid empty array being truthy
    let generatedTags = (this.currentData.aiInsights?.generatedTags?.length > 0 
                        ? this.currentData.aiInsights.generatedTags 
                        : this.currentData.aiInsights?.suggestedTagNames) || [];
    
    console.log(`🔍 Tags value:`, generatedTags, `(${generatedTags.length} items)`);
    if (generatedTags.length > 0) {
      const sampleType = typeof generatedTags[0];
      console.log(`🔍 Tags are ${sampleType}s (${sampleType === 'string' ? 'names - will be created by repository' : 'IDs - already exist'})`);
    }

    return {
      // Include metadata so handlePreviewSave can access video info in edit mode
      metadata: this.currentData.metadata,
      summary: this.summaryField?.value || '',
      // Return category/tags as-is (can be IDs or names)
      // Repository will handle conversion via getOrCreate
      suggestedCategory: suggestedCategory,
      generatedTags: generatedTags,
      notes: this.notesField?.value || '',
      collections: collections,
      modifications: this.modifications,
      regenerations: this.regenerationHistory,
      // Include AI metadata fields
      confidence: this.currentData.aiInsights?.confidence || 0,
      ollamaModel: this.currentData.aiInsights?.ollamaModel || null,
      processingStatus: this.currentData.aiInsights?.processingStatus || null,
      lastProcessed: this.currentData.aiInsights?.lastProcessed || null,
      promptVersion: this.currentData.aiInsights?.promptVersion || null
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
   * Set AI suggested category (display as name, not ID)
   * @param {string} categoryName
   */
  setAISuggestedCategory(categoryName) {
    if (!categoryName) return;
    
    console.log('🔧 setAISuggestedCategory called with:', categoryName);
    
    // Ensure aiInsights exists
    if (!this.currentData.aiInsights) {
      this.currentData.aiInsights = {};
      console.log('📦 Created new aiInsights object');
    }
    
    // Store the name in currentData (always update, don't check if exists)
    this.currentData.aiInsights.suggestedCategoryName = categoryName;
    console.log('✅ Stored category in currentData.aiInsights:', this.currentData.aiInsights.suggestedCategoryName);
    
    // Render as chip
    const chipsContainer = this.element.querySelector('[data-ai-category-chips]');
    if (chipsContainer) {
      chipsContainer.innerHTML = `
        <div class="preview-modal__ai-chip" data-category-chip>
          <span class="preview-modal__ai-chip-label">${this._escapeHtml(categoryName)}</span>
          <button class="preview-modal__ai-chip-remove" type="button" aria-label="Remove category" data-remove-category>
            ✕
          </button>
        </div>
      `;
      
      // Add remove handler
      const removeBtn = chipsContainer.querySelector('[data-remove-category]');
      if (removeBtn) {
        removeBtn.addEventListener('click', () => {
          chipsContainer.innerHTML = '';
          delete this.currentData.aiInsights.suggestedCategoryName;
          console.log('🗑️ Removed AI category suggestion');
        });
      }
    }
    
    console.log('✅ Displayed AI category suggestion:', categoryName);
  }

  /**
   * Set AI suggested tags (display as names, not IDs)
   * @param {Array<string>} tagNames
   */
  setAISuggestedTags(tagNames) {
    if (!tagNames || tagNames.length === 0) return;
    
    console.log('🔧 setAISuggestedTags called with:', tagNames);
    
    // Ensure aiInsights exists
    if (!this.currentData.aiInsights) {
      this.currentData.aiInsights = {};
      console.log('📦 Created new aiInsights object');
    }
    
    // Store the names in currentData (always update, don't check if exists)
    this.currentData.aiInsights.suggestedTagNames = [...tagNames];
    console.log('✅ Stored tags in currentData.aiInsights:', this.currentData.aiInsights.suggestedTagNames);
    
    // Render as chips
    const chipsContainer = this.element.querySelector('[data-ai-tags-chips]');
    if (chipsContainer) {
      chipsContainer.innerHTML = tagNames.map((tagName, index) => `
        <div class="preview-modal__ai-chip" data-tag-chip data-tag-index="${index}">
          <span class="preview-modal__ai-chip-label">${this._escapeHtml(tagName)}</span>
          <button class="preview-modal__ai-chip-remove" type="button" aria-label="Remove tag" data-remove-tag="${index}">
            ✕
          </button>
        </div>
      `).join('');
      
      // Add remove handlers
      const removeButtons = chipsContainer.querySelectorAll('[data-remove-tag]');
      removeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          const index = parseInt(btn.dataset.removeTag, 10);
          // Ensure suggestedTagNames exists before splicing
          if (!this.currentData.aiInsights.suggestedTagNames) {
            this.currentData.aiInsights.suggestedTagNames = [...tagNames];
          }
          this.currentData.aiInsights.suggestedTagNames.splice(index, 1);
          // Re-render chips
          this.setAISuggestedTags(this.currentData.aiInsights.suggestedTagNames);
          console.log('🗑️ Removed AI tag:', tagNames[index]);
        });
      });
    }
    
    console.log('✅ Displayed AI tag suggestions:', tagNames);
  }
  
  /**
   * Escape HTML to prevent XSS
   * @private
   */
  _escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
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
    // Validate we have required data
    if (!this.currentData || !this.currentData.videoEntryId) {
      this.showBanner('error', 'Cannot regenerate - video entry not saved yet');
      return;
    }

    // Show loading state
    this.setRegenerating(field, true);

    // Hide feedback section
    const section = this.element.querySelector(`[data-field="${field}"]`);
    const feedbackSection = section.querySelector('.preview-modal__feedback-section');
    this._hideFeedbackSection(feedbackSection);

    try {
      // Call regeneration callback with field name and feedback
      const result = await this.onRegenerate(field, feedback, this.currentData.videoEntryId);

      // Update field with new value
      this.updateRegeneratedField(field, result);

      // Track regeneration in history
      this.regenerationHistory.push({
        field,
        feedback,
        timestamp: new Date().toISOString(),
        result
      });

      // Show success banner
      this.showBanner('success', `✨ ${this._capitalizeField(field)} regenerated successfully`);
      setTimeout(() => this.hideBanner(), 3000);

      // Mark field as modified
      if (field === 'summary') {
        this.modifications.summaryEdited = true;
      } else if (field === 'category') {
        this.modifications.categoryChanged = true;
      } else if (field === 'tags') {
        this.modifications.tagsChanged = true;
      }

      // Update unsaved changes indicator
      this._handleFieldChange(field, result);

    } catch (error) {
      console.error(`Failed to regenerate ${field}:`, error);
      this.showBanner('error', `Failed to regenerate ${field}: ${error.message}`);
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
    if (!this.element) {
      console.warn('PreviewModal: Cannot show banner - element destroyed');
      return;
    }
    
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
    if (!this.element) {
      console.warn('PreviewModal: Cannot hide banner - element destroyed');
      return;
    }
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
    const discardBtn = this.element.querySelector('[data-action="discard"]');
    
    if (this.hasUnsavedChanges()) {
      indicator.removeAttribute('hidden');
      if (discardBtn) discardBtn.removeAttribute('hidden');
    } else {
      indicator.setAttribute('hidden', '');
      if (discardBtn) discardBtn.setAttribute('hidden', '');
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
   * Discard all changes and revert to original data
   * @returns {Promise<void>}
   */
  async discardChanges() {
    if (!this.originalData) {
      console.warn('PreviewModal: No original data to revert to');
      return;
    }

    // Ask for confirmation
    const confirm = window.confirm('Are you sure you want to discard all changes? This cannot be undone.');
    if (!confirm) return;

    // Revert currentData to originalData
    this.currentData = JSON.parse(JSON.stringify(this.originalData));

    // Re-populate all fields with original data
    try {
      await this.populate(this.originalData);
      
      // Show success banner (only if element still exists)
      if (this.element) {
        this.showBanner('info', 'All changes discarded. Original data restored.');
        setTimeout(() => {
          if (this.element) {
            this.hideBanner();
          }
        }, 3000);
      }
    } catch (error) {
      console.error('Failed to revert changes:', error);
      if (this.element) {
        this.showBanner('error', 'Failed to discard changes. Please try again.');
      }
    }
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
   * Capitalize field name for display
   * @private
   */
  _capitalizeField(fieldName) {
    const map = {
      'summary': 'Summary',
      'category': 'Category',
      'tags': 'Tags'
    };
    return map[fieldName] || fieldName;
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
