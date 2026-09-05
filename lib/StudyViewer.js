/**
 * StudyViewer Component
 * =======================================================================
 * 
 * Markdown rendering and display component for study documents in the
 * agentic knowledge synthesis system. Renders study content with proper
 * formatting, displays metadata, handles source links, and provides export
 * functionality.
 * 
 * Features:
 * - Markdown rendering using marked.js library
 * - Study metadata display (title, version, created/modified dates)
 * - Source video links with YouTube navigation
 * - Export to .md file functionality
 * - Tag display and organization
 * - Version history timeline
 * - Responsive design for new tab viewing
 * 
 * @version 1.0.0 - Phase 8 (T037)
 * @license MIT
 */

import { StudyRepository } from '../models/StudyRepository.js';

'use strict';
/**
 * StudyViewer - Component for rendering study documents
 * 
 * @class StudyViewer
 * @description
 * Renders study documents in a formatted, readable layout. Designed for
 * full-page viewing in browser tabs (not sidepanel). Provides export
 * functionality and source traceability.
 * 
 * Usage Contexts:
 * - New browser tab: study-viewer.html (detailed view, editing)
 * - Future: Could be embedded in sidepanel for preview (compact mode)
 * 
 * Dependencies:
 * - marked.min.js (CDN or local copy in lib/)
 * - StudyRepository.js (database operations)
 * - design-system.css (styling)
 * 
 * @example
 * const viewer = new StudyViewer({
 *   container: document.getElementById('study-content'),
 *   studyId: '550e8400-e29b-41d4-a716-446655440000'
 * });
 * await viewer.render();
 */
class StudyViewer {
  /**
   * Create a StudyViewer instance
   * 
   * @param {Object} options - Configuration options
   * @param {HTMLElement} options.container - Container element for study content
   * @param {string} options.studyId - UUID of study to display
   * @param {Function} [options.onExport] - Callback after export completes
   * @param {Function} [options.onSourceClick] - Callback when source link clicked
   * @param {Function} [options.onError] - Error handler callback
   */
  constructor(options = {}) {
    // Validate required options
    if (!options.container || !(options.container instanceof HTMLElement)) {
      throw new Error('StudyViewer requires a valid HTMLElement container');
    }
    if (!options.studyId || typeof options.studyId !== 'string') {
      throw new Error('StudyViewer requires a valid studyId string');
    }

    // Configuration
    this.config = {
      container: options.container,
      studyId: options.studyId,
      onExport: options.onExport || (() => {}),
      onSourceClick: options.onSourceClick || this._defaultSourceClickHandler.bind(this),
      onError: options.onError || this._defaultErrorHandler.bind(this)
    };

    // State
    this.study = null;
    this.isRendered = false;
    
    // Initialize repository instance
    this.studyRepository = new StudyRepository();

    // Initialize marked.js with security settings
    if (typeof marked === 'undefined') {
      throw new Error('marked.js library not loaded. Include marked.min.js in your HTML.');
    }

    // Configure marked for safe rendering
    marked.setOptions({
      breaks: true,              // Convert \n to <br>
      gfm: true,                 // GitHub Flavored Markdown
      headerIds: true,           // Add IDs to headers for linking
      mangle: false,             // Don't mangle email addresses
      sanitize: false,           // We trust our own content
      smartLists: true,          // Use smarter list behavior
      smartypants: false,        // Don't use "smart" quotes
      xhtml: false               // Don't use self-closing tags
    });

    // Bind methods
    this.render = this.render.bind(this);
    this.exportMarkdown = this.exportMarkdown.bind(this);
    this._renderMetadata = this._renderMetadata.bind(this);
    this._renderSources = this._renderSources.bind(this);
    this._renderContent = this._renderContent.bind(this);
    this._handleExportClick = this._handleExportClick.bind(this);

    console.log(`[StudyViewer] Initialized for study: ${this.config.studyId}`);
  }

  /**
   * Load and render the study document
   * 
   * @returns {Promise<void>}
   * @throws {Error} If study not found or rendering fails
   * 
   * @example
   * await viewer.render();
   */
  async render() {
    try {
      console.log(`[StudyViewer] Loading study: ${this.config.studyId}`);
      console.log('[StudyViewer] Container:', this.config.container);

      // Load study from database using instance
      this.study = await this.studyRepository.get(this.config.studyId);
      
      if (!this.study) {
        throw new Error(`Study not found: ${this.config.studyId}`);
      }

      console.log(`[StudyViewer] Study loaded:`, this.study);
      console.log(`[StudyViewer] Title: ${this.study.title} (v${this.study.version})`);

      // Clear container
      console.log('[StudyViewer] Clearing container...');
      this.config.container.innerHTML = '';

      // Build study viewer layout
      const viewerWrapper = document.createElement('div');
      viewerWrapper.className = 'study-viewer';
      console.log('[StudyViewer] Created wrapper element');

      // Render components
      console.log('[StudyViewer] Rendering header...');
      const header = this._renderHeader();
      console.log('[StudyViewer] Rendering metadata...');
      const metadata = this._renderMetadata();
      console.log('[StudyViewer] Rendering sources...');
      const sources = await this._renderSources();
      console.log('[StudyViewer] Rendering tags...');
      const tags = this._renderTags();
      console.log('[StudyViewer] Rendering content...');
      const content = this._renderContent();
      console.log('[StudyViewer] Rendering footer...');
      const footer = this._renderFooter();

      // Assemble viewer
      console.log('[StudyViewer] Assembling components...');
      viewerWrapper.appendChild(header);
      viewerWrapper.appendChild(metadata);
      viewerWrapper.appendChild(content);
      if (sources) viewerWrapper.appendChild(sources);
      if (tags) viewerWrapper.appendChild(tags);
      viewerWrapper.appendChild(footer);

      // Append to container
      console.log('[StudyViewer] Appending to container...');
      this.config.container.appendChild(viewerWrapper);

      // Attach event listeners
      console.log('[StudyViewer] Attaching event listeners...');
      this._attachEventListeners();

      this.isRendered = true;
      console.log(`[StudyViewer] ✅ Render complete!`);

    } catch (error) {
      console.error(`[StudyViewer] ❌ Render failed:`, error);
      this.config.onError(error);
      this._renderError(error);
    }
  }

  /**
   * Render study header with title and actions
   * 
   * @private
   * @returns {HTMLElement} Header element
   */
  _renderHeader() {
    const header = document.createElement('div');
    header.className = 'study-viewer__header';

    // Title
    const titleEl = document.createElement('h1');
    titleEl.className = 'study-viewer__title';
    titleEl.textContent = this.study.title;

    // Actions container
    const actions = document.createElement('div');
    actions.className = 'study-viewer__actions';

    // Export button
    const exportBtn = document.createElement('button');
    exportBtn.className = 'btn btn--secondary study-viewer__export-btn';
    exportBtn.id = 'export-study-btn';
    exportBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M8 12L3 7l1.5-1.5L7 8V0h2v8l2.5-2.5L13 7l-5 5z"/>
        <path d="M14 14H2v-2H0v2a2 2 0 002 2h12a2 2 0 002-2v-2h-2v2z"/>
      </svg>
      <span>Export as Markdown</span>
    `;

    actions.appendChild(exportBtn);
    
    header.appendChild(titleEl);
    header.appendChild(actions);

    return header;
  }

  /**
   * Render study metadata (dates, version)
   * 
   * @private
   * @returns {HTMLElement} Metadata element
   */
  _renderMetadata() {
    const metadata = document.createElement('div');
    metadata.className = 'study-viewer__metadata';

    const createdDate = new Date(this.study.createdDate).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const modifiedDate = new Date(this.study.lastModified).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const metadataItems = [
      { label: 'Created', value: createdDate },
      { label: 'Last Modified', value: modifiedDate },
      { label: 'Version', value: this.study.version },
      { label: 'Category', value: this.study.category || 'Uncategorized' },
      { label: 'Sources', value: `${this.study.sourceVideoIds.length} video${this.study.sourceVideoIds.length !== 1 ? 's' : ''}` }
    ];

    metadataItems.forEach(item => {
      const metaItem = document.createElement('div');
      metaItem.className = 'study-viewer__meta-item';
      
      const label = document.createElement('span');
      label.className = 'study-viewer__meta-label';
      label.textContent = item.label + ':';
      
      const value = document.createElement('span');
      value.className = 'study-viewer__meta-value';
      value.textContent = item.value;
      
      metaItem.appendChild(label);
      metaItem.appendChild(value);
      metadata.appendChild(metaItem);
    });

    return metadata;
  }

  /**
   * Render source video links
   * 
   * @private
   * @returns {Promise<HTMLElement|null>} Sources element or null if no sources
   */
  async _renderSources() {
    if (!this.study.sourceVideoIds || this.study.sourceVideoIds.length === 0) {
      return null;
    }

    const sourcesSection = document.createElement('div');
    sourcesSection.className = 'study-viewer__sources';

    const heading = document.createElement('h3');
    heading.className = 'study-viewer__sources-heading';
    heading.textContent = 'Source Videos';

    const sourcesList = document.createElement('ul');
    sourcesList.className = 'study-viewer__sources-list';

    // Fetch video metadata to show titles and YouTube IDs
    const videoEntryRepo = new (await import('../models/VideoEntryRepository.js')).VideoEntryRepository();
    
    for (let index = 0; index < this.study.sourceVideoIds.length; index++) {
      const internalId = this.study.sourceVideoIds[index];
      const listItem = document.createElement('li');
      listItem.className = 'study-viewer__source-item';

      const link = document.createElement('a');
      link.className = 'study-viewer__source-link';
      link.dataset.videoId = internalId;
      
      try {
        const video = await videoEntryRepo.findByYoutubeId(internalId);
        if (video && video.youtubeId) {
          link.href = `https://youtube.com/watch?v=${video.youtubeId}`;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8.051 1.999h.089c.822.003 4.987.033 6.11.335a2.01 2.01 0 0 1 1.415 1.42c.101.38.172.883.22 1.402l.01.104.022.26.008.104c.065.914.073 1.77.074 1.957v.075c-.001.194-.01 1.108-.082 2.06l-.008.105-.009.104c-.05.572-.124 1.14-.235 1.558a2.007 2.007 0 0 1-1.415 1.42c-1.16.312-5.569.334-6.18.335h-.142c-.309 0-1.587-.006-2.927-.052l-.17-.006-.087-.004-.171-.007-.171-.007c-1.11-.049-2.167-.128-2.654-.26a2.007 2.007 0 0 1-1.415-1.419c-.111-.417-.185-.986-.235-1.558L.09 9.82l-.008-.104A31.4 31.4 0 0 1 0 7.68v-.123c.002-.215.01-.958.064-1.778l.007-.103.003-.052.008-.104.022-.26.01-.104c.048-.519.119-1.023.22-1.402a2.007 2.007 0 0 1 1.415-1.42c.487-.13 1.544-.21 2.654-.26l.17-.007.172-.006.086-.003.171-.007A99.788 99.788 0 0 1 7.858 2h.193zM6.4 5.209v4.818l4.157-2.408L6.4 5.209z"/>
            </svg>
            <span>${video.title}</span>
          `;
        } else {
          link.href = '#';
          link.innerHTML = `<span>Video ${index + 1} (metadata unavailable)</span>`;
        }
      } catch (err) {
        console.warn(`Failed to fetch video ${internalId}:`, err);
        link.href = '#';
        link.innerHTML = `<span>Video ${index + 1} (error loading)</span>`;
      }

      listItem.appendChild(link);
      sourcesList.appendChild(listItem);
    }

    sourcesSection.appendChild(heading);
    sourcesSection.appendChild(sourcesList);

    return sourcesSection;
  }

  /**
   * Render study tags
   * 
   * @private
   * @returns {HTMLElement|null} Tags element or null if no tags
   */
  _renderTags() {
    if (!this.study.tags || this.study.tags.length === 0) {
      return null;
    }

    const tagsSection = document.createElement('div');
    tagsSection.className = 'study-viewer__tags';

    const heading = document.createElement('h3');
    heading.className = 'study-viewer__tags-heading';
    heading.textContent = 'Tags';

    const tagsContainer = document.createElement('div');
    tagsContainer.className = 'study-viewer__tags-list';

    this.study.tags.forEach(tag => {
      const tagEl = document.createElement('span');
      tagEl.className = 'study-viewer__tag';
      tagEl.textContent = tag;
      tagsContainer.appendChild(tagEl);
    });

    tagsSection.appendChild(heading);
    tagsSection.appendChild(tagsContainer);

    return tagsSection;
  }

  /**
   * Render study content (markdown converted to HTML)
   * 
   * @private
   * @returns {HTMLElement} Content element
   */
  _renderContent() {
    const contentSection = document.createElement('div');
    contentSection.className = 'study-viewer__content';

    try {
      // Parse markdown to HTML
      const htmlContent = marked.parse(this.study.content);
      
      // Set HTML content
      contentSection.innerHTML = htmlContent;

      // Post-process: Add classes to elements for styling
      this._enhanceRenderedContent(contentSection);

    } catch (error) {
      console.error('[StudyViewer] Markdown parsing failed:', error);
      
      // Fallback: Display as plain text
      const pre = document.createElement('pre');
      pre.className = 'study-viewer__content-fallback';
      pre.textContent = this.study.content;
      contentSection.appendChild(pre);
    }

    return contentSection;
  }

  /**
   * Enhance rendered markdown HTML with additional classes and functionality
   * 
   * @private
   * @param {HTMLElement} contentElement - Rendered content container
   */
  _enhanceRenderedContent(contentElement) {
    // Add classes to blockquotes (for source citations)
    contentElement.querySelectorAll('blockquote').forEach(blockquote => {
      blockquote.classList.add('study-viewer__quote');
    });

    // Add classes to code blocks
    contentElement.querySelectorAll('pre code').forEach(code => {
      code.parentElement.classList.add('study-viewer__code-block');
    });

    // Add classes to inline code
    contentElement.querySelectorAll('code').forEach(code => {
      if (!code.parentElement.classList.contains('study-viewer__code-block')) {
        code.classList.add('study-viewer__code-inline');
      }
    });

    // Make external links open in new tab
    contentElement.querySelectorAll('a[href^="http"]').forEach(link => {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.classList.add('study-viewer__external-link');
    });

    // Add timestamp styling to YouTube links with timestamps
    contentElement.querySelectorAll('a[href*="youtube.com"]').forEach(link => {
      const timestampMatch = link.textContent.match(/\d+:\d+/);
      if (timestampMatch) {
        link.classList.add('study-viewer__youtube-timestamp');
      }
    });
  }

  /**
   * Render footer with version history
   * 
   * @private
   * @returns {HTMLElement} Footer element
   */
  _renderFooter() {
    const footer = document.createElement('div');
    footer.className = 'study-viewer__footer';

    // Version history
    if (this.study.changeHistory && this.study.changeHistory.length > 1) {
      const historyHeading = document.createElement('h3');
      historyHeading.className = 'study-viewer__history-heading';
      historyHeading.textContent = 'Version History';

      const historyList = document.createElement('ul');
      historyList.className = 'study-viewer__history-list';

      this.study.changeHistory.forEach((change, index) => {
        const historyItem = document.createElement('li');
        historyItem.className = 'study-viewer__history-item';

        const date = new Date(change.timestamp).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });

        const operationText = change.operation === 'create' ? 'Created' : 
                            change.operation === 'append' ? 'Appended content' :
                            'Edited';

        const videosText = change.videosAdded && change.videosAdded.length > 0
          ? ` (+${change.videosAdded.length} video${change.videosAdded.length !== 1 ? 's' : ''})`
          : '';

        historyItem.innerHTML = `
          <span class="study-viewer__history-version">v${index + 1}</span>
          <span class="study-viewer__history-operation">${operationText}</span>
          <span class="study-viewer__history-date">${date}</span>
          <span class="study-viewer__history-details">${change.contentLength} chars${videosText}</span>
        `;

        historyList.appendChild(historyItem);
      });

      footer.appendChild(historyHeading);
      footer.appendChild(historyList);
    }

    return footer;
  }

  /**
   * Render error state
   * 
   * @private
   * @param {Error} error - Error object
   */
  _renderError(error) {
    this.config.container.innerHTML = '';

    const errorEl = document.createElement('div');
    errorEl.className = 'study-viewer__error';
    errorEl.innerHTML = `
      <div class="study-viewer__error-icon">⚠️</div>
      <h2 class="study-viewer__error-title">Failed to Load Study</h2>
      <p class="study-viewer__error-message">${error.message}</p>
      <button class="btn btn--primary study-viewer__error-retry" onclick="location.reload()">
        Reload Page
      </button>
    `;

    this.config.container.appendChild(errorEl);
  }

  /**
   * Attach event listeners to rendered elements
   * 
   * @private
   */
  _attachEventListeners() {
    // Export button
    const exportBtn = this.config.container.querySelector('#export-study-btn');
    if (exportBtn) {
      exportBtn.addEventListener('click', this._handleExportClick);
    }

    // Source links
    const sourceLinks = this.config.container.querySelectorAll('.study-viewer__source-link');
    sourceLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        const videoId = e.currentTarget.dataset.videoId;
        this.config.onSourceClick(videoId, e);
      });
    });
  }

  /**
   * Handle export button click
   * 
   * @private
   * @param {Event} event - Click event
   */
  async _handleExportClick(event) {
    event.preventDefault();

    try {
      console.log('[StudyViewer] Exporting study...');
      
      // Disable button during export
      const btn = event.currentTarget;
      const originalHTML = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span>Exporting...</span>';

      // Export via repository instance
      await this.studyRepository.export(this.config.studyId);

      // Success feedback
      btn.innerHTML = '<span>✓ Exported</span>';
      setTimeout(() => {
        btn.disabled = false;
        btn.innerHTML = originalHTML;
      }, 2000);

      // Call callback
      this.config.onExport(this.study);

      console.log('[StudyViewer] Export complete');

    } catch (error) {
      console.error('[StudyViewer] Export failed:', error);
      
      // Error feedback
      const btn = event.currentTarget;
      btn.innerHTML = '<span>Export Failed</span>';
      btn.classList.add('btn--error');
      
      setTimeout(() => {
        btn.disabled = false;
        btn.innerHTML = 'Export as Markdown'; // Reset to default text since originalHTML is out of scope
        btn.classList.remove('btn--error');
      }, 3000);

      this.config.onError(error);
    }
  }

  /**
   * Default source click handler (opens YouTube)
   * 
   * @private
   * @param {string} videoId - YouTube video ID
   * @param {Event} event - Click event
   */
  _defaultSourceClickHandler(videoId, event) {
    // Default: Let browser handle link (target="_blank")
    console.log(`[StudyViewer] Source link clicked: ${videoId}`);
  }

  /**
   * Default error handler
   * 
   * @private
   * @param {Error} error - Error object
   */
  _defaultErrorHandler(error) {
    console.error('[StudyViewer] Error:', error);
    // Could show toast notification or alert
  }

  /**
   * Export study as markdown file (convenience method)
   * 
   * @returns {Promise<void>}
   * 
   * @example
   * await viewer.exportMarkdown();
   */
  async exportMarkdown() {
    if (!this.study) {
      throw new Error('Study not loaded. Call render() first.');
    }
    await window.StudyRepository.export(this.config.studyId);
  }

  /**
   * Refresh study content (reload from database)
   * 
   * @returns {Promise<void>}
   * 
   * @example
   * await viewer.refresh();
   */
  async refresh() {
    console.log('[StudyViewer] Refreshing study...');
    await this.render();
  }

  /**
   * Destroy viewer and clean up
   */
  destroy() {
    if (this.config.container) {
      this.config.container.innerHTML = '';
    }
    this.study = null;
    this.isRendered = false;
    console.log('[StudyViewer] Destroyed');
  }
}

export { StudyViewer };
