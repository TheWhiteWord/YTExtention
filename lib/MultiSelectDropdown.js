/**
 * Multi-Select Dropdown Component
 * =======================================================================
 * 
 * Reusable vanilla JavaScript multi-select dropdown with search, keyboard
 * navigation, inline creation, and accessibility features.
 * 
 * Features:
 * - Search/filter with real-time results
 * - Keyboard navigation (arrow keys, enter, escape)
 * - Inline creation of new items
 * - Accessibility (ARIA attributes, screen reader support)
 * - Event-driven API (onChange, onSearch, onCreate)
 * - No dependencies (pure vanilla JS)
 * 
 * @version 1.0.0
 * @license MIT
 */

export class MultiSelectDropdown {
  /**
   * Create a multi-select dropdown component
   * @param {Object} options - Configuration options
   * @param {HTMLElement} options.container - Container to mount component
   * @param {Array<Option>} options.options - Initial options list
   * @param {Array<string>} options.selected - Initially selected IDs
   * @param {boolean} options.allowCreate - Allow creating new items (default: false)
   * @param {number|null} options.maxSelections - Max selections allowed (default: null)
   * @param {boolean} options.searchable - Enable search/filter (default: true)
   * @param {boolean} options.clearable - Show clear all button (default: true)
   * @param {boolean} options.closeOnSelect - Close after each selection (default: false)
   * @param {string} options.placeholder - Trigger text when nothing selected
   * @param {string} options.searchPlaceholder - Search input placeholder
   * @param {string} options.emptyMessage - Message when no options
   * @param {string} options.noResultsMessage - Message when search returns nothing
   * @param {string} options.createPrefix - Prefix for create option (default: "Create new: ")
   * @param {string} options.className - Additional CSS class for container
   * @param {Function} options.onChange - Called when selection changes
   * @param {Function} options.onSearch - Called on search input (for async loading)
   * @param {Function} options.onCreate - Called when new item created
   * @param {Function} options.onOpen - Called when dropdown opens
   * @param {Function} options.onClose - Called when dropdown closes
   * @param {Function} options.validator - Validates new items before creation
   * @param {Function} options.formatOption - Custom option display formatter
   * @param {Function} options.formatSelection - Custom selected item formatter
   */
  constructor(options = {}) {
    // Validate required options
    if (!options.container || !(options.container instanceof HTMLElement)) {
      throw new Error('MultiSelectDropdown: container must be a valid HTMLElement');
    }

    // Store configuration
    this.container = options.container;
    this.options = options.options ? [...options.options] : []; // Copy array to avoid mutation
    // Normalize IDs to ensure consistent type comparison (Set uses strict equality)
    this.selectedIds = new Set((options.selected || []).map(id => this._normalizeId(id)));
    this.allowCreate = options.allowCreate !== undefined ? options.allowCreate : false;
    this.maxSelections = options.maxSelections || null;
    this.searchable = options.searchable !== undefined ? options.searchable : true;
    this.clearable = options.clearable !== undefined ? options.clearable : true;
    this.closeOnSelect = options.closeOnSelect !== undefined ? options.closeOnSelect : false;
    this.placeholder = options.placeholder || 'Select items...';
    this.searchPlaceholder = options.searchPlaceholder || 'Search...';
    this.emptyMessage = options.emptyMessage || 'No options available';
    this.noResultsMessage = options.noResultsMessage || 'No results found';
    this.createPrefix = options.createPrefix || 'Create new: ';
    this.className = options.className || '';
    
    // Store callbacks
    this.callbacks = {
      onChange: options.onChange || null,
      onSearch: options.onSearch || null,
      onCreate: options.onCreate || null,
      onOpen: options.onOpen || null,
      onClose: options.onClose || null
    };
    
    this.validator = options.validator || null;
    this.formatOption = options.formatOption || null;
    this.formatSelection = options.formatSelection || null;

    // Internal state
    this.isOpenState = false;
    this.isDisabledState = false;
    this.highlightedIndex = -1;
    this.searchQuery = '';
    this.filteredOptions = [];
    this.searchDebounceTimer = null;
    
    // Event listeners storage for cleanup
    this.eventListeners = [];
    
    // Generate unique ID for ARIA
    this.uniqueId = `multiselect-${Math.random().toString(36).substr(2, 9)}`;
    
    // Initialize component
    this._init();
  }

  /**
   * Normalize ID to consistent type for comparison
   * @private
   */
  _normalizeId(id) {
    // Convert to number if numeric, otherwise keep as string
    // This ensures Set.has() works correctly with strict equality
    return typeof id === 'string' && !isNaN(id) ? Number(id) : id;
  }

  /**
   * Initialize the component
   * @private
   */
  _init() {
    this._render();
    this._attachEventListeners();
    this._updateFilteredOptions();
  }

  /**
   * Render the component HTML structure
   * @private
   */
  _render() {
    const classNames = ['multiselect'];
    if (this.className) classNames.push(this.className);
    if (this.isDisabledState) classNames.push('multiselect--disabled');

    this.container.innerHTML = `
      <div class="${classNames.join(' ')}" data-multiselect-id="${this.uniqueId}">
        <!-- Selected items display (chips) -->
        <div class="multiselect__selections" aria-live="polite"></div>
        
        <!-- Trigger button -->
        <button 
          class="multiselect__trigger" 
          type="button"
          aria-haspopup="listbox"
          aria-expanded="false"
          aria-controls="${this.uniqueId}-dropdown"
          aria-label="${this.placeholder}"
        >
          <span class="multiselect__trigger-text">${this.placeholder}</span>
          <svg class="multiselect__trigger-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        
        <!-- Dropdown panel -->
        <div 
          class="multiselect__dropdown" 
          id="${this.uniqueId}-dropdown"
          role="listbox"
          aria-multiselectable="true"
          hidden
        >
          ${this.searchable ? `
            <!-- Search input -->
            <div class="multiselect__search">
              <svg class="multiselect__search-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="2"/>
                <path d="M11 11L14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
              </svg>
              <input 
                type="text" 
                class="multiselect__search-input"
                placeholder="${this.searchPlaceholder}"
                aria-label="${this.searchPlaceholder}"
                autocomplete="off"
              >
              <button class="multiselect__search-clear" aria-label="Clear search" hidden>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                </svg>
              </button>
            </div>
          ` : ''}
          
          <!-- Options list -->
          <ul class="multiselect__options"></ul>
          
          <!-- Empty state -->
          <div class="multiselect__empty" hidden>
            <svg class="multiselect__empty-icon" width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="24" cy="24" r="20" stroke="currentColor" stroke-width="2"/>
              <path d="M24 14V26M24 30V32" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
            <p class="multiselect__empty-text">${this.emptyMessage}</p>
          </div>
          
          ${this.clearable ? `
            <!-- Footer -->
            <div class="multiselect__footer" hidden>
              <button class="multiselect__footer-btn multiselect__footer-btn--clear" type="button">
                Clear all
              </button>
              <button class="multiselect__footer-btn multiselect__footer-btn--primary" type="button">
                Done
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    // Cache DOM elements
    this.elements = {
      root: this.container.querySelector('.multiselect'),
      selections: this.container.querySelector('.multiselect__selections'),
      trigger: this.container.querySelector('.multiselect__trigger'),
      triggerText: this.container.querySelector('.multiselect__trigger-text'),
      dropdown: this.container.querySelector('.multiselect__dropdown'),
      searchInput: this.container.querySelector('.multiselect__search-input'),
      searchClear: this.container.querySelector('.multiselect__search-clear'),
      optionsList: this.container.querySelector('.multiselect__options'),
      empty: this.container.querySelector('.multiselect__empty'),
      footer: this.container.querySelector('.multiselect__footer'),
      clearBtn: this.container.querySelector('.multiselect__footer-btn--clear'),
      doneBtn: this.container.querySelector('.multiselect__footer-btn--primary')
    };

    // Initial render of selections and options
    this._renderSelections();
    this._renderOptions();
  }

  /**
   * Attach event listeners
   * @private
   */
  _attachEventListeners() {
    // Trigger click - toggle dropdown
    this._addEventListener(this.elements.trigger, 'click', (e) => {
      e.preventDefault();
      this.toggle();
    });

    // Search input
    if (this.elements.searchInput) {
      this._addEventListener(this.elements.searchInput, 'input', (e) => {
        this._handleSearch(e.target.value);
      });

      // Clear search button
      if (this.elements.searchClear) {
        this._addEventListener(this.elements.searchClear, 'click', () => {
          this._clearSearch();
        });
      }
    }

    // Options list - event delegation for clicks
    this._addEventListener(this.elements.optionsList, 'click', (e) => {
      const optionEl = e.target.closest('.multiselect__option');
      if (!optionEl) return;

      if (optionEl.dataset.create === 'true') {
        this._handleCreateNew(optionEl.dataset.value);
      } else {
        const optionId = optionEl.dataset.id;
        if (optionId) {
          this._toggleOption(optionId);
        }
      }
    });

    // Footer buttons
    if (this.elements.clearBtn) {
      this._addEventListener(this.elements.clearBtn, 'click', () => {
        this.clearSelection();
      });
    }

    if (this.elements.doneBtn) {
      this._addEventListener(this.elements.doneBtn, 'click', () => {
        this.close();
      });
    }

    // Keyboard navigation
    this._addEventListener(this.elements.trigger, 'keydown', (e) => {
      this._handleTriggerKeydown(e);
    });

    if (this.elements.searchInput) {
      this._addEventListener(this.elements.searchInput, 'keydown', (e) => {
        this._handleSearchKeydown(e);
      });
    }

    // Click outside to close
    this._addEventListener(document, 'click', (e) => {
      if (!this.elements.root.contains(e.target) && this.isOpenState) {
        this.close();
      }
    });

    // Chip removal event delegation
    this._addEventListener(this.elements.selections, 'click', (e) => {
      const removeBtn = e.target.closest('.multiselect__chip-remove');
      if (removeBtn) {
        e.preventDefault();
        e.stopPropagation();
        const chipEl = removeBtn.closest('.multiselect__chip');
        const optionId = chipEl?.dataset.id;
        if (optionId) {
          this.removeSelection(this._normalizeId(optionId));
        }
      }
    });
  }

  /**
   * Add event listener and store for cleanup
   * @private
   */
  _addEventListener(element, event, handler) {
    if (!element) return;
    element.addEventListener(event, handler);
    this.eventListeners.push({ element, event, handler });
  }

  /**
   * Handle trigger keydown
   * @private
   */
  _handleTriggerKeydown(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.toggle();
    } else if (e.key === 'Escape' && this.isOpenState) {
      e.preventDefault();
      this.close();
    }
  }

  /**
   * Handle search input keydown
   * @private
   */
  _handleSearchKeydown(e) {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        this._highlightNext();
        break;
      case 'ArrowUp':
        e.preventDefault();
        this._highlightPrevious();
        break;
      case 'Enter':
        e.preventDefault();
        this._selectHighlighted();
        break;
      case 'Escape':
        e.preventDefault();
        this.close();
        break;
      case 'Home':
        e.preventDefault();
        this._highlightFirst();
        break;
      case 'End':
        e.preventDefault();
        this._highlightLast();
        break;
      case 'Backspace':
        if (this.elements.searchInput.value === '' && this.selectedIds.size > 0) {
          // Remove last selected chip
          const lastId = Array.from(this.selectedIds).pop();
          this.removeSelection(lastId);
        }
        break;
    }
  }

  /**
   * Handle search input
   * @private
   */
  _handleSearch(query) {
    this.searchQuery = query.trim();
    
    // Show/hide clear button
    if (this.elements.searchClear) {
      this.elements.searchClear.hidden = !this.searchQuery;
    }

    // Debounce search callback
    if (this.callbacks.onSearch) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = setTimeout(() => {
        this._emit('search', this.searchQuery);
      }, 300);
    }

    // Update filtered options
    this._updateFilteredOptions();
    this._renderOptions();
    this._highlightFirst();
  }

  /**
   * Clear search input
   * @private
   */
  _clearSearch() {
    if (this.elements && this.elements.searchInput) {
      this.elements.searchInput.value = '';
      this._handleSearch('');
      this.elements.searchInput.focus();
    }
  }

  /**
   * Update filtered options based on search query
   * @private
   */
  _updateFilteredOptions() {
    if (!this.searchQuery) {
      this.filteredOptions = [...this.options];
      return;
    }

    const normalizedQuery = this.searchQuery.toLowerCase().trim();
    
    // Filter options
    const filtered = this.options.filter(option => {
      const matchesName = option.normalizedName.includes(normalizedQuery) ||
                         option.name.toLowerCase().includes(normalizedQuery);
      const matchesDescription = option.description?.toLowerCase().includes(normalizedQuery);
      return matchesName || matchesDescription;
    });

    // Sort by relevance
    filtered.sort((a, b) => {
      const aName = a.normalizedName;
      const bName = b.normalizedName;
      
      // Exact match first
      const aExact = aName === normalizedQuery ? 0 : 1;
      const bExact = bName === normalizedQuery ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      
      // Starts with query second
      const aStarts = aName.startsWith(normalizedQuery) ? 0 : 1;
      const bStarts = bName.startsWith(normalizedQuery) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      
      // Usage count third (descending)
      return (b.usageCount || 0) - (a.usageCount || 0);
    });

    this.filteredOptions = filtered;
  }

  /**
   * Check if should show create option
   * @private
   */
  _shouldShowCreate() {
    if (!this.allowCreate || !this.searchQuery) return false;
    
    // Check for exact match
    const normalizedQuery = this.searchQuery.toLowerCase().trim();
    const hasExactMatch = this.options.some(opt => opt.normalizedName === normalizedQuery);
    
    if (hasExactMatch) return false;
    
    // Validate if validator provided
    if (this.validator) {
      return this.validator(this.searchQuery);
    }
    
    return true;
  }

  /**
   * Render selected items (chips)
   * @private
   */
  _renderSelections() {
    if (this.selectedIds.size === 0) {
      this.elements.selections.innerHTML = '';
      this.elements.selections.style.display = 'none';
      return;
    }

    this.elements.selections.style.display = 'flex';
    
    const selectedOptions = this.getSelected();
    
    this.elements.selections.innerHTML = selectedOptions.map(option => {
      const displayText = this.formatSelection 
        ? this.formatSelection(option)
        : option.name;
      
      const icon = option.icon ? `<span class="multiselect__chip-icon">${option.icon}</span>` : '';
      
      return `
        <div class="multiselect__chip" data-id="${option.id}">
          ${icon}
          <span class="multiselect__chip-text">${this._escapeHtml(displayText)}</span>
          <button class="multiselect__chip-remove" aria-label="Remove ${option.name}" type="button">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </button>
        </div>
      `;
    }).join('');

    // Update trigger text
    this._updateTriggerText();
  }

  /**
   * Update trigger button text
   * @private
   */
  _updateTriggerText() {
    const count = this.selectedIds.size;
    if (count === 0) {
      this.elements.triggerText.textContent = this.placeholder;
    } else if (count === 1) {
      const selected = this.getSelected();
      const option = selected.length > 0 ? selected[0] : null;
      if (option && option.name) {
        this.elements.triggerText.textContent = option.name;
      } else {
        // Fallback: try to find option directly by ID
        const selectedId = Array.from(this.selectedIds)[0];
        const directOption = this.options.find(opt => opt.id === selectedId);
        this.elements.triggerText.textContent = directOption ? directOption.name : '1 item selected';
      }
    } else {
      this.elements.triggerText.textContent = `${count} items selected`;
    }
  }

  /**
   * Render options list
   * @private
   */
  _renderOptions() {
    const showCreate = this._shouldShowCreate();
    const hasOptions = this.filteredOptions.length > 0 || showCreate;

    // Show/hide empty state
    this.elements.empty.hidden = hasOptions;
    this.elements.optionsList.hidden = !hasOptions;

    if (!hasOptions) {
      this.elements.empty.querySelector('.multiselect__empty-text').textContent = 
        this.searchQuery ? this.noResultsMessage : this.emptyMessage;
      return;
    }

    // Render options
    let html = '';

    // Create new option
    if (showCreate) {
      html += `
        <li 
          class="multiselect__option multiselect__option--create"
          role="option"
          data-create="true"
          data-value="${this._escapeHtml(this.searchQuery)}"
          data-index="-1"
        >
          <svg class="multiselect__option-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M8 3V13M3 8H13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <span class="multiselect__option-text">${this.createPrefix}<strong>${this._escapeHtml(this.searchQuery)}</strong></span>
        </li>
      `;
    }

    // Regular options
    html += this.filteredOptions.map((option, index) => {
      const isSelected = this.selectedIds.has(option.id);
      const isHighlighted = index === this.highlightedIndex;
      const isDisabled = !isSelected && this.maxSelections && this.selectedIds.size >= this.maxSelections;
      
      const classes = ['multiselect__option'];
      if (isSelected) classes.push('multiselect__option--selected');
      if (isHighlighted) classes.push('multiselect__option--highlighted');
      if (isDisabled) classes.push('multiselect__option--disabled');

      const displayText = this.formatOption
        ? this.formatOption(option)
        : option.name;

      const icon = option.icon 
        ? `<span class="multiselect__option-icon">${option.icon}</span>`
        : '';

      const meta = option.usageCount !== undefined && option.usageCount > 0
        ? `<span class="multiselect__option-meta">${option.usageCount} ${option.usageCount === 1 ? 'video' : 'videos'}</span>`
        : '';

      return `
        <li 
          class="${classes.join(' ')}"
          role="option"
          data-id="${option.id}"
          data-index="${index}"
          aria-selected="${isSelected}"
          ${isDisabled ? 'aria-disabled="true"' : ''}
        >
          <div class="multiselect__option-checkbox">
            <svg class="multiselect__option-checkbox-icon" width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" ${!isSelected ? 'hidden' : ''}>
              <path d="M2 6L5 9L10 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          ${icon}
          <div class="multiselect__option-content">
            <span class="multiselect__option-text">${this._escapeHtml(displayText)}</span>
            ${meta}
          </div>
        </li>
      `;
    }).join('');

    this.elements.optionsList.innerHTML = html;

    // Show/hide footer
    if (this.elements.footer) {
      this.elements.footer.hidden = this.selectedIds.size === 0;
      if (this.elements.clearBtn) {
        this.elements.clearBtn.textContent = `Clear all (${this.selectedIds.size})`;
      }
    }
  }

  /**
   * Highlight next option
   * @private
   */
  _highlightNext() {
    if (this.filteredOptions.length === 0) return;
    
    this.highlightedIndex = (this.highlightedIndex + 1) % this.filteredOptions.length;
    this._updateHighlight();
  }

  /**
   * Highlight previous option
   * @private
   */
  _highlightPrevious() {
    if (this.filteredOptions.length === 0) return;
    
    this.highlightedIndex = this.highlightedIndex <= 0 
      ? this.filteredOptions.length - 1 
      : this.highlightedIndex - 1;
    this._updateHighlight();
  }

  /**
   * Highlight first option
   * @private
   */
  _highlightFirst() {
    if (this.filteredOptions.length === 0) {
      this.highlightedIndex = -1;
      return;
    }
    this.highlightedIndex = 0;
    this._updateHighlight();
  }

  /**
   * Highlight last option
   * @private
   */
  _highlightLast() {
    if (this.filteredOptions.length === 0) return;
    
    this.highlightedIndex = this.filteredOptions.length - 1;
    this._updateHighlight();
  }

  /**
   * Update highlighted option visual state
   * @private
   */
  _updateHighlight() {
    // Remove previous highlight
    const prevHighlighted = this.elements.optionsList.querySelector('.multiselect__option--highlighted');
    if (prevHighlighted) {
      prevHighlighted.classList.remove('multiselect__option--highlighted');
    }

    // Add new highlight
    if (this.highlightedIndex >= 0 && this.highlightedIndex < this.filteredOptions.length) {
      const optionEl = this.elements.optionsList.querySelector(`[data-index="${this.highlightedIndex}"]`);
      if (optionEl) {
        optionEl.classList.add('multiselect__option--highlighted');
        
        // Scroll into view (with fallback for test environments)
        if (typeof optionEl.scrollIntoView === 'function') {
          optionEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
        
        // Update aria-activedescendant
        this.elements.dropdown.setAttribute('aria-activedescendant', optionEl.dataset.id || '');
      }
    }
  }

  /**
   * Select currently highlighted option
   * @private
   */
  _selectHighlighted() {
    if (this.highlightedIndex >= 0 && this.highlightedIndex < this.filteredOptions.length) {
      const option = this.filteredOptions[this.highlightedIndex];
      this._toggleOption(option.id);
    } else if (this._shouldShowCreate()) {
      // Enter on create option
      this._handleCreateNew(this.searchQuery);
    }
  }

  /**
   * Toggle option selection
   * @private
   */
  _toggleOption(optionId) {
    if (this.selectedIds.has(optionId)) {
      this.removeSelection(optionId);
    } else {
      this.addSelection(optionId);
    }
  }

  /**
   * Handle creating new item
   * @private
   */
  async _handleCreateNew(name) {
    if (!this.callbacks.onCreate) {
      console.warn('MultiSelectDropdown: onCreate callback not provided');
      return;
    }

    try {
      const normalizedName = name.toLowerCase().trim();
      const newItem = { name, normalizedName };
      
      // Call onCreate callback (may be async)
      const createdOption = await this.callbacks.onCreate(newItem);
      
      if (!createdOption || !createdOption.id) {
        throw new Error('onCreate must return an option with id');
      }

      // Add to options
      this.options.push(createdOption);
      
      // Select the new option
      this.addSelection(createdOption.id);
      
      // Clear search and update
      this._clearSearch();
      
      // Announce to screen readers
      this._announce(`New item ${createdOption.name} created and selected`);
      
    } catch (error) {
      console.error('MultiSelectDropdown: Error creating new item:', error);
      this._announce(`Error creating item: ${error.message}`);
    }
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
   * Announce to screen readers
   * @private
   */
  _announce(message) {
    const announcement = document.createElement('div');
    announcement.setAttribute('role', 'status');
    announcement.setAttribute('aria-live', 'polite');
    announcement.className = 'sr-only';
    announcement.textContent = message;
    document.body.appendChild(announcement);
    
    setTimeout(() => {
      // Safely remove announcement if still in DOM
      if (announcement.parentNode) {
        announcement.parentNode.removeChild(announcement);
      }
    }, 1000);
  }

  /**
   * Emit event to registered callbacks
   * @private
   */
  _emit(eventName, data) {
    const callback = this.callbacks[`on${eventName.charAt(0).toUpperCase()}${eventName.slice(1)}`];
    if (callback && typeof callback === 'function') {
      callback(data);
    }
  }

  // ==================== Public API ====================

  /**
   * Get selected options
   * @returns {Array<Option>}
   */
  getSelected() {
    return this.options.filter(opt => this.selectedIds.has(opt.id));
  }

  /**
   * Set selected items by IDs
   * @param {Array<string>} ids - Array of option IDs
   */
  setSelected(ids) {
    // Only keep IDs that exist in options
    const validIds = ids.filter(id => this.options.some(opt => opt.id === id));
    
    if (validIds.length !== ids.length) {
      console.warn('MultiSelectDropdown: Some IDs not found in options:', {
        requested: ids,
        valid: validIds,
        missing: ids.filter(id => !validIds.includes(id))
      });
    }
    
    this.selectedIds = new Set(validIds);
    this._renderSelections();
    this._renderOptions();
    this._emit('change', this.getSelected());
  }

  /**
   * Add item to selection
   * @param {string} id - Option ID
   */
  addSelection(id) {
    // Check max selections
    if (this.maxSelections && this.selectedIds.size >= this.maxSelections) {
      this._announce(`Maximum ${this.maxSelections} items can be selected`);
      return;
    }

    if (!this.selectedIds.has(id)) {
      this.selectedIds.add(id);
      const option = this.options.find(opt => opt.id === id);
      
      this._renderSelections();
      this._renderOptions();
      this._emit('change', this.getSelected());
      
      if (option) {
        this._announce(`${option.name} selected. ${this.selectedIds.size} items selected`);
      }
      
      if (this.closeOnSelect) {
        this.close();
      }
    }
  }

  /**
   * Remove item from selection
   * @param {string} id - Option ID
   */
  removeSelection(id) {
    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
      const option = this.options.find(opt => opt.id === id);
      
      this._renderSelections();
      this._renderOptions();
      this._emit('change', this.getSelected());
      
      if (option) {
        this._announce(`${option.name} removed. ${this.selectedIds.size} items remaining`);
      }
    }
  }

  /**
   * Clear all selections
   */
  clearSelection() {
    const count = this.selectedIds.size;
    this.selectedIds.clear();
    
    this._renderSelections();
    this._renderOptions();
    this._emit('change', this.getSelected());
    
    this._announce(`All ${count} items cleared`);
  }

  /**
   * Check if option is selected
   * @param {string} id - Option ID
   * @returns {boolean}
   */
  hasSelection(id) {
    return this.selectedIds.has(id);
  }

  /**
   * Set options list
   * @param {Array<Option>} options - New options array
   */
  setOptions(options) {
    // Normalize option IDs to ensure consistent type comparison
    this.options = (options || []).map(opt => ({
      ...opt,
      id: this._normalizeId(opt.id)
    }));
    this._updateFilteredOptions();
    this._renderSelections(); // Re-render selections to show badges
    this._renderOptions();
  }

  /**
   * Add single option
   * @param {Option} option - Option to add
   */
  addOption(option) {
    if (!this.options.find(opt => opt.id === option.id)) {
      this.options.push(option);
      this._updateFilteredOptions();
      this._renderOptions();
    }
  }

  /**
   * Remove option
   * @param {string} id - Option ID to remove
   */
  removeOption(id) {
    this.options = this.options.filter(opt => opt.id !== id);
    this.selectedIds.delete(id);
    this._updateFilteredOptions();
    this._renderSelections();
    this._renderOptions();
  }

  /**
   * Get options list
   * @returns {Array<Option>}
   */
  getOptions() {
    return [...this.options];
  }

  /**
   * Refresh options (for external data updates)
   */
  refreshOptions() {
    this._updateFilteredOptions();
    this._renderOptions();
  }

  /**
   * Open dropdown
   */
  open() {
    if (this.isDisabledState || this.isOpenState) return;

    this.isOpenState = true;
    this.elements.dropdown.hidden = false;
    this.elements.trigger.setAttribute('aria-expanded', 'true');
    
    // Focus search input if searchable
    if (this.elements.searchInput) {
      setTimeout(() => {
        if (this.elements && this.elements.searchInput) {
          this.elements.searchInput.focus();
        }
      }, 50);
    }

    this._emit('open');
    this._announce(`Dropdown opened. ${this.filteredOptions.length} options available`);
  }

  /**
   * Close dropdown
   */
  close() {
    if (!this.isOpenState) return;

    this.isOpenState = false;
    this.elements.dropdown.hidden = true;
    this.elements.trigger.setAttribute('aria-expanded', 'false');
    
    // Clear search
    if (this.elements.searchInput) {
      this.elements.searchInput.value = '';
      this._handleSearch('');
    }
    
    this.highlightedIndex = -1;
    
    // Restore focus to trigger
    this.elements.trigger.focus();

    this._emit('close');
  }

  /**
   * Toggle dropdown open/closed
   */
  toggle() {
    if (this.isOpenState) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Check if dropdown is open
   * @returns {boolean}
   */
  isOpen() {
    return this.isOpenState;
  }

  /**
   * Focus search input (or trigger if not searchable)
   */
  focus() {
    if (this.elements && this.elements.searchInput) {
      this.elements.searchInput.focus();
    } else if (this.elements && this.elements.trigger) {
      this.elements.trigger.focus();
    }
  }

  /**
   * Disable component
   */
  disable() {
    this.isDisabledState = true;
    this.elements.root.classList.add('multiselect--disabled');
    this.elements.trigger.disabled = true;
    this.close();
  }

  /**
   * Enable component
   */
  enable() {
    this.isDisabledState = false;
    this.elements.root.classList.remove('multiselect--disabled');
    this.elements.trigger.disabled = false;
  }

  /**
   * Check if component is disabled
   * @returns {boolean}
   */
  isDisabled() {
    return this.isDisabledState;
  }

  /**
   * Destroy component and clean up
   */
  destroy() {
    // Remove all event listeners
    this.eventListeners.forEach(({ element, event, handler }) => {
      element.removeEventListener(event, handler);
    });
    this.eventListeners = [];

    // Clear timers
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }

    // Clear DOM
    this.container.innerHTML = '';

    // Clear references
    this.elements = null;
    this.options = null;
    this.selectedIds = null;
    this.callbacks = null;
  }

  /**
   * Add event listener
   * @param {string} event - Event name ('change', 'search', 'create', 'open', 'close')
   * @param {Function} handler - Event handler function
   */
  on(event, handler) {
    const eventKey = `on${event.charAt(0).toUpperCase()}${event.slice(1)}`;
    if (this.callbacks.hasOwnProperty(eventKey)) {
      this.callbacks[eventKey] = handler;
    } else {
      console.warn(`MultiSelectDropdown: Unknown event "${event}"`);
    }
  }

  /**
   * Remove event listener
   * @param {string} event - Event name
   * @param {Function} handler - Event handler function (unused, removes all handlers)
   */
  off(event, handler) {
    const eventKey = `on${event.charAt(0).toUpperCase()}${event.slice(1)}`;
    if (this.callbacks.hasOwnProperty(eventKey)) {
      this.callbacks[eventKey] = null;
    }
  }
}
