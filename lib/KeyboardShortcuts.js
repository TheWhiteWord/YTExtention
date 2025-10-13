/**
 * YouTube Knowledge Shelf - Keyboard Shortcuts Handler
 * =======================================================================
 * 
 * Manages keyboard shortcuts across all extension interfaces
 * Provides customizable shortcuts for accessibility and power-user features
 * 
 * Features:
 * - Global keyboard shortcuts across all interfaces
 * - Customizable key bindings with user preferences
 * - Context-aware shortcuts (different shortcuts for different interfaces)
 * - Accessibility compliance (ARIA labels, screen reader support)
 * - Conflict detection and resolution
 * - Import/export shortcut configurations
 * 
 * Default Shortcuts:
 * - Ctrl+Shift+Y: Open/toggle side panel
 * - Ctrl+K: Quick search (focus search input)
 * - Ctrl+S: Save current video (when on YouTube)
 * - Ctrl+/: Toggle chat interface (Tier 3)
 * - Ctrl+Shift+D: Open dashboard
 * - Escape: Close modals/panels
 * - Tab navigation: Standard accessibility navigation
 * 
 * Version: 1.0.0 - New Interface Development (Phase 3.5)
 * Compatible: Chrome Extension MV3, Vanilla JavaScript
 */

class KeyboardShortcuts {
  constructor(options = {}) {
    this.options = {
      enableGlobalShortcuts: true,
      enableContextualShortcuts: true,
      customShortcuts: {},
      ...options
    };

    // Default shortcut definitions
    this.defaultShortcuts = {
      // Global shortcuts (work across all interfaces)
      global: {
        'openSidePanel': {
          key: 'KeyY',
          modifiers: ['ctrl', 'shift'],
          description: 'Open/toggle side panel',
          action: 'toggle-sidepanel',
          category: 'navigation'
        },
        'quickSearch': {
          key: 'KeyK',
          modifiers: ['ctrl'],
          description: 'Focus search input',
          action: 'focus-search',
          category: 'search'
        },
        'saveVideo': {
          key: 'KeyS',
          modifiers: ['ctrl'],
          description: 'Capture current video',
          action: 'capture-video',
          category: 'capture',
          context: 'youtube'
        },
        'openDashboard': {
          key: 'KeyD',
          modifiers: ['ctrl', 'shift'],
          description: 'Open library dashboard',
          action: 'open-dashboard',
          category: 'navigation'
        },
        'toggleChat': {
          key: 'Slash',
          modifiers: ['ctrl'],
          description: 'Toggle chat interface (Tier 3)',
          action: 'toggle-chat',
          category: 'ai',
          tierRequired: 3
        }
      },

      // Interface-specific shortcuts
      popup: {
        'focusNotes': {
          key: 'KeyN',
          modifiers: ['alt'],
          description: 'Focus notes field',
          action: 'focus-notes',
          category: 'input'
        },
        'cycleCollections': {
          key: 'KeyC',
          modifiers: ['alt'],
          description: 'Cycle through collections',
          action: 'cycle-collections',
          category: 'navigation'
        }
      },

      sidepanel: {
        'switchTab': {
          key: 'Tab',
          modifiers: ['ctrl'],
          description: 'Switch between tabs',
          action: 'switch-tab',
          category: 'navigation'
        },
        'clearSearch': {
          key: 'Escape',
          modifiers: [],
          description: 'Clear search input',
          action: 'clear-search',
          category: 'search'
        }
      },

      dashboard: {
        'selectAll': {
          key: 'KeyA',
          modifiers: ['ctrl'],
          description: 'Select all visible videos',
          action: 'select-all',
          category: 'selection'
        },
        'switchView': {
          key: 'KeyV',
          modifiers: ['alt'],
          description: 'Switch between grid and list view',
          action: 'switch-view',
          category: 'view'
        },
        'bulkDelete': {
          key: 'Delete',
          modifiers: ['shift'],
          description: 'Delete selected videos',
          action: 'bulk-delete',
          category: 'bulk'
        }
      },

      // Universal shortcuts (work in all interfaces)
      universal: {
        'closeModal': {
          key: 'Escape',
          modifiers: [],
          description: 'Close modals/overlays',
          action: 'close-modal',
          category: 'navigation'
        },
        'showHelp': {
          key: 'F1',
          modifiers: [],
          description: 'Show keyboard shortcuts help',
          action: 'show-help',
          category: 'help'
        }
      }
    };

    // Current active shortcuts (merged defaults + custom)
    this.activeShortcuts = {};
    
    // Current interface context
    this.currentContext = this.detectContext();
    
    // Currently pressed keys for combo detection
    this.pressedKeys = new Set();
    
    // Help modal state
    this.helpModalOpen = false;
    
    // Tier status for conditional shortcuts
    this.currentTier = 1;
    
    this.init();
  }

  init() {
    console.log('Initializing Keyboard Shortcuts Handler...');
    
    // Load user preferences
    this.loadUserPreferences();
    
    // Merge default and custom shortcuts
    this.buildActiveShortcuts();
    
    // Set up event listeners
    this.setupEventListeners();
    
    // Update tier status
    this.updateTierStatus();
    
    console.log('Keyboard Shortcuts Handler initialized');
    console.log('Active shortcuts:', this.activeShortcuts);
  }

  detectContext() {
    // Detect current interface context
    if (window.location.pathname.includes('popup.html')) return 'popup';
    if (window.location.pathname.includes('sidepanel.html')) return 'sidepanel';
    if (window.location.pathname.includes('dashboard.html')) return 'dashboard';
    if (window.location.pathname.includes('options.html')) return 'options';
    
    // Check if we're in a YouTube context (content script)
    if (typeof window !== 'undefined' && window.location?.hostname?.includes('youtube.com')) {
      return 'youtube';
    }
    
    return 'unknown';
  }

  loadUserPreferences() {
    // Load custom shortcuts from storage
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.sync.get(['keyboardShortcuts'], (result) => {
        if (result.keyboardShortcuts) {
          this.options.customShortcuts = result.keyboardShortcuts;
          this.buildActiveShortcuts();
        }
      });
    }
  }

  buildActiveShortcuts() {
    // Merge default shortcuts with custom overrides
    this.activeShortcuts = {
      global: { ...this.defaultShortcuts.global },
      [this.currentContext]: { ...this.defaultShortcuts[this.currentContext] || {} },
      universal: { ...this.defaultShortcuts.universal }
    };

    // Apply custom shortcuts
    Object.entries(this.options.customShortcuts).forEach(([shortcutId, customShortcut]) => {
      const [category, id] = shortcutId.split('.');
      if (this.activeShortcuts[category] && this.activeShortcuts[category][id]) {
        this.activeShortcuts[category][id] = { ...this.activeShortcuts[category][id], ...customShortcut };
      }
    });
  }

  setupEventListeners() {
    // Global keydown listener
    document.addEventListener('keydown', (event) => {
      this.handleKeyDown(event);
    }, { passive: false });

    // Global keyup listener
    document.addEventListener('keyup', (event) => {
      this.handleKeyUp(event);
    });

    // Listen for tier status updates
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.onMessage.addListener((message) => {
        if (message.action === 'tier-status-update') {
          this.updateTierStatus(message.data.currentTier);
        }
      });
    }

    // Listen for context changes (if in content script)
    if (this.currentContext === 'youtube') {
      // Monitor for YouTube navigation changes
      this.setupYouTubeListeners();
    }
  }

  handleKeyDown(event) {
    // Don't interfere with text input unless it's a global shortcut
    if (this.isInputElement(event.target) && !this.isGlobalShortcut(event)) {
      return;
    }

    // Add to pressed keys for combo detection
    this.pressedKeys.add(event.code);

    // Check for shortcut matches
    const matchedShortcut = this.findMatchingShortcut(event);
    
    if (matchedShortcut) {
      // Check tier requirements
      if (matchedShortcut.tierRequired && this.currentTier < matchedShortcut.tierRequired) {
        this.showTierRequiredMessage(matchedShortcut);
        return;
      }

      // Prevent default behavior for matched shortcuts
      event.preventDefault();
      event.stopPropagation();
      
      // Execute shortcut action
      this.executeShortcut(matchedShortcut, event);
    }
  }

  handleKeyUp(event) {
    // Remove from pressed keys
    this.pressedKeys.delete(event.code);
  }

  findMatchingShortcut(event) {
    const allShortcuts = [
      ...Object.values(this.activeShortcuts.global || {}),
      ...Object.values(this.activeShortcuts[this.currentContext] || {}),
      ...Object.values(this.activeShortcuts.universal || {})
    ];

    return allShortcuts.find(shortcut => this.matchesShortcut(event, shortcut));
  }

  matchesShortcut(event, shortcut) {
    // Check main key
    if (event.code !== shortcut.key) return false;

    // Check modifiers
    const requiredModifiers = shortcut.modifiers || [];
    const pressedModifiers = [];

    if (event.ctrlKey) pressedModifiers.push('ctrl');
    if (event.altKey) pressedModifiers.push('alt');
    if (event.shiftKey) pressedModifiers.push('shift');
    if (event.metaKey) pressedModifiers.push('meta');

    // Must match exactly
    return (
      requiredModifiers.length === pressedModifiers.length &&
      requiredModifiers.every(mod => pressedModifiers.includes(mod))
    );
  }

  isInputElement(element) {
    const inputTypes = ['input', 'textarea', 'select'];
    return (
      inputTypes.includes(element.tagName.toLowerCase()) ||
      element.contentEditable === 'true' ||
      element.isContentEditable
    );
  }

  isGlobalShortcut(event) {
    // Check if this event matches any global shortcut
    const globalShortcuts = Object.values(this.activeShortcuts.global || {});
    return globalShortcuts.some(shortcut => this.matchesShortcut(event, shortcut));
  }

  async executeShortcut(shortcut, event) {
    console.log('Executing shortcut:', shortcut.action, shortcut);

    try {
      switch (shortcut.action) {
        case 'toggle-sidepanel':
          await this.toggleSidePanel();
          break;
          
        case 'focus-search':
          this.focusSearchInput();
          break;
          
        case 'capture-video':
          await this.captureCurrentVideo();
          break;
          
        case 'open-dashboard':
          await this.openDashboard();
          break;
          
        case 'toggle-chat':
          this.toggleChatInterface();
          break;
          
        case 'focus-notes':
          this.focusNotesField();
          break;
          
        case 'cycle-collections':
          this.cycleCollections();
          break;
          
        case 'switch-tab':
          this.switchTab();
          break;
          
        case 'clear-search':
          this.clearSearchInput();
          break;
          
        case 'select-all':
          this.selectAllItems();
          break;
          
        case 'switch-view':
          this.switchView();
          break;
          
        case 'bulk-delete':
          this.bulkDeleteItems();
          break;
          
        case 'close-modal':
          this.closeModal();
          break;
          
        case 'show-help':
          this.showKeyboardHelp();
          break;
          
        default:
          console.warn('Unknown shortcut action:', shortcut.action);
      }
    } catch (error) {
      console.error('Error executing shortcut:', error);
    }
  }

  // Shortcut action implementations
  async toggleSidePanel() {
    if (this.currentContext === 'sidepanel') {
      // Close current side panel
      window.close();
    } else {
      // Send message to open side panel
      await this.sendMessage({
        action: 'open-sidepanel',
        source: 'keyboard-shortcuts'
      });
    }
  }

  focusSearchInput() {
    const searchInputs = [
      '#searchInput',
      '#search',
      '[placeholder*="search" i]',
      '[type="search"]'
    ];

    for (const selector of searchInputs) {
      const input = document.querySelector(selector);
      if (input && input.offsetParent !== null) { // Check if visible
        input.focus();
        input.select();
        return;
      }
    }
    
    console.log('No search input found to focus');
  }

  async captureCurrentVideo() {
    await this.sendMessage({
      action: 'capture-video',
      data: {
        source: 'keyboard-shortcut'
      },
      source: 'keyboard-shortcuts'
    });
  }

  async openDashboard() {
    if (this.currentContext === 'dashboard') {
      // Already on dashboard, maybe focus it
      window.focus();
    } else {
      await this.sendMessage({
        action: 'open-dashboard',
        source: 'keyboard-shortcuts'
      });
    }
  }

  toggleChatInterface() {
    if (this.currentTier < 3) {
      this.showTierRequiredMessage({ tierRequired: 3, description: 'Chat interface' });
      return;
    }

    // Try to find and toggle chat interface
    const chatTab = document.querySelector('[data-tab="chat"]');
    const chatPanel = document.getElementById('chatTabPane');
    
    if (chatTab && chatPanel) {
      chatTab.click();
    } else {
      // Send message to handle chat toggle
      this.sendMessage({
        action: 'toggle-chat',
        source: 'keyboard-shortcuts'
      });
    }
  }

  focusNotesField() {
    const notesFields = [
      '#notes',
      '#userNotes',
      '[placeholder*="notes" i]',
      'textarea'
    ];

    for (const selector of notesFields) {
      const field = document.querySelector(selector);
      if (field && field.offsetParent !== null) {
        field.focus();
        // Move cursor to end
        field.setSelectionRange(field.value.length, field.value.length);
        return;
      }
    }
  }

  cycleCollections() {
    const collectionSelect = document.querySelector('#collectionSelect, #collection');
    if (collectionSelect) {
      const currentIndex = collectionSelect.selectedIndex;
      const nextIndex = (currentIndex + 1) % collectionSelect.options.length;
      collectionSelect.selectedIndex = nextIndex;
      
      // Trigger change event
      collectionSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  switchTab() {
    const tabs = document.querySelectorAll('.sidepanel-tab, .tab-button');
    const activeTab = document.querySelector('.sidepanel-tab.active, .tab-button.active');
    
    if (tabs.length > 1 && activeTab) {
      const currentIndex = Array.from(tabs).indexOf(activeTab);
      const nextIndex = (currentIndex + 1) % tabs.length;
      tabs[nextIndex].click();
    }
  }

  clearSearchInput() {
    const searchInput = document.querySelector('#searchInput, #search');
    if (searchInput) {
      searchInput.value = '';
      
      // Trigger input event to update search results
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      searchInput.focus();
    }
  }

  selectAllItems() {
    const selectAllCheckbox = document.querySelector('#selectAll');
    if (selectAllCheckbox) {
      selectAllCheckbox.checked = true;
      selectAllCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  switchView() {
    const viewButtons = document.querySelectorAll('.view-btn');
    const activeButton = document.querySelector('.view-btn.active');
    
    if (viewButtons.length > 1 && activeButton) {
      const currentIndex = Array.from(viewButtons).indexOf(activeButton);
      const nextIndex = (currentIndex + 1) % viewButtons.length;
      viewButtons[nextIndex].click();
    }
  }

  bulkDeleteItems() {
    const deleteButton = document.querySelector('#bulkDelete, [data-action="bulk-delete"]');
    if (deleteButton && !deleteButton.disabled) {
      deleteButton.click();
    }
  }

  closeModal() {
    // Try to close any open modal or overlay
    const modals = document.querySelectorAll('.modal, .overlay, .popup');
    const closeButtons = document.querySelectorAll('.close-btn, [aria-label="close"], .modal-close');
    
    if (modals.length > 0) {
      const topModal = modals[modals.length - 1]; // Get topmost modal
      topModal.style.display = 'none';
      topModal.classList.remove('active', 'open');
    } else if (closeButtons.length > 0) {
      closeButtons[0].click();
    } else if (this.helpModalOpen) {
      this.hideKeyboardHelp();
    }
  }

  showKeyboardHelp() {
    if (this.helpModalOpen) {
      this.hideKeyboardHelp();
      return;
    }

    this.createHelpModal();
    this.helpModalOpen = true;
  }

  createHelpModal() {
    // Remove existing modal if any
    const existing = document.getElementById('keyboard-shortcuts-help');
    if (existing) {
      existing.remove();
    }

    // Create modal HTML
    const modal = document.createElement('div');
    modal.id = 'keyboard-shortcuts-help';
    modal.className = 'yt-shelf-modal';
    modal.innerHTML = this.generateHelpContent();
    
    // Add styles
    this.injectHelpStyles();
    
    // Add to document
    document.body.appendChild(modal);
    
    // Set up close handlers
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        this.hideKeyboardHelp();
      }
    });
    
    modal.querySelector('.help-close').addEventListener('click', () => {
      this.hideKeyboardHelp();
    });
  }

  generateHelpContent() {
    const shortcuts = this.getDisplayShortcuts();
    
    return `
      <div class="help-modal-content">
        <div class="help-header">
          <h2>Keyboard Shortcuts</h2>
          <button class="help-close" aria-label="Close">×</button>
        </div>
        <div class="help-body">
          ${Object.entries(shortcuts).map(([category, items]) => `
            <div class="help-section">
              <h3>${this.formatCategoryName(category)}</h3>
              <div class="shortcuts-list">
                ${items.map(shortcut => `
                  <div class="shortcut-item ${shortcut.tierRequired && this.currentTier < shortcut.tierRequired ? 'disabled' : ''}">
                    <div class="shortcut-keys">
                      ${this.formatShortcutDisplay(shortcut)}
                    </div>
                    <div class="shortcut-description">
                      ${shortcut.description}
                      ${shortcut.tierRequired ? `<span class="tier-badge">Tier ${shortcut.tierRequired}</span>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
        <div class="help-footer">
          <p>Press <kbd>F1</kbd> or <kbd>Escape</kbd> to close this help</p>
          <p class="help-context">Current context: ${this.currentContext}</p>
        </div>
      </div>
    `;
  }

  getDisplayShortcuts() {
    const shortcuts = {};
    
    // Group shortcuts by category
    Object.values(this.activeShortcuts).forEach(contextShortcuts => {
      Object.values(contextShortcuts).forEach(shortcut => {
        const category = shortcut.category || 'general';
        if (!shortcuts[category]) {
          shortcuts[category] = [];
        }
        shortcuts[category].push(shortcut);
      });
    });
    
    // Sort shortcuts within categories
    Object.keys(shortcuts).forEach(category => {
      shortcuts[category].sort((a, b) => a.description.localeCompare(b.description));
    });
    
    return shortcuts;
  }

  formatCategoryName(category) {
    const names = {
      navigation: 'Navigation',
      search: 'Search & Filtering',
      capture: 'Video Capture',
      ai: 'AI Features',
      input: 'Input & Editing',
      selection: 'Selection',
      view: 'View Controls',
      bulk: 'Bulk Operations',
      help: 'Help & Support',
      general: 'General'
    };
    
    return names[category] || category.charAt(0).toUpperCase() + category.slice(1);
  }

  formatShortcutDisplay(shortcut) {
    const modifierMap = {
      ctrl: navigator.platform.includes('Mac') ? '⌘' : 'Ctrl',
      alt: navigator.platform.includes('Mac') ? '⌥' : 'Alt',
      shift: '⇧',
      meta: '⌘'
    };
    
    const keyMap = {
      'KeyA': 'A', 'KeyB': 'B', 'KeyC': 'C', 'KeyD': 'D', 'KeyE': 'E',
      'KeyF': 'F', 'KeyG': 'G', 'KeyH': 'H', 'KeyI': 'I', 'KeyJ': 'J',
      'KeyK': 'K', 'KeyL': 'L', 'KeyM': 'M', 'KeyN': 'N', 'KeyO': 'O',
      'KeyP': 'P', 'KeyQ': 'Q', 'KeyR': 'R', 'KeyS': 'S', 'KeyT': 'T',
      'KeyU': 'U', 'KeyV': 'V', 'KeyW': 'W', 'KeyX': 'X', 'KeyY': 'Y',
      'KeyZ': 'Z', 'Slash': '/', 'F1': 'F1', 'Escape': 'Esc',
      'Tab': 'Tab', 'Delete': 'Del'
    };
    
    const modifiers = (shortcut.modifiers || []).map(mod => modifierMap[mod] || mod);
    const key = keyMap[shortcut.key] || shortcut.key;
    
    const keys = [...modifiers, key];
    return keys.map(k => `<kbd>${k}</kbd>`).join(' + ');
  }

  injectHelpStyles() {
    if (document.getElementById('keyboard-shortcuts-styles')) return;
    
    const styles = document.createElement('style');
    styles.id = 'keyboard-shortcuts-styles';
    styles.textContent = `
      .yt-shelf-modal {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10000;
      }
      
      .help-modal-content {
        background: white;
        border-radius: 8px;
        max-width: 600px;
        max-height: 80vh;
        overflow: hidden;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
      }
      
      .help-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 20px;
        border-bottom: 1px solid #e0e0e0;
      }
      
      .help-header h2 {
        margin: 0;
        color: #333;
      }
      
      .help-close {
        background: none;
        border: none;
        font-size: 24px;
        cursor: pointer;
        padding: 4px;
        border-radius: 4px;
      }
      
      .help-close:hover {
        background: #f5f5f5;
      }
      
      .help-body {
        padding: 20px;
        max-height: 60vh;
        overflow-y: auto;
      }
      
      .help-section {
        margin-bottom: 24px;
      }
      
      .help-section h3 {
        margin: 0 0 12px 0;
        color: #666;
        font-size: 14px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      
      .shortcuts-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      
      .shortcut-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px 12px;
        background: #f9f9f9;
        border-radius: 4px;
      }
      
      .shortcut-item.disabled {
        opacity: 0.5;
      }
      
      .shortcut-keys {
        display: flex;
        gap: 4px;
        align-items: center;
      }
      
      .shortcut-keys kbd {
        background: #e0e0e0;
        border: 1px solid #ccc;
        border-radius: 3px;
        padding: 2px 6px;
        font-size: 11px;
        font-family: monospace;
        min-width: 20px;
        text-align: center;
      }
      
      .shortcut-description {
        flex: 1;
        margin-left: 16px;
        font-size: 14px;
        color: #333;
      }
      
      .tier-badge {
        background: #ff6b6b;
        color: white;
        padding: 2px 6px;
        border-radius: 10px;
        font-size: 10px;
        margin-left: 8px;
      }
      
      .help-footer {
        padding: 16px 20px;
        background: #f5f5f5;
        border-top: 1px solid #e0e0e0;
        font-size: 12px;
        color: #666;
        text-align: center;
      }
      
      .help-context {
        margin-top: 4px;
        font-style: italic;
      }
    `;
    
    document.head.appendChild(styles);
  }

  hideKeyboardHelp() {
    const modal = document.getElementById('keyboard-shortcuts-help');
    if (modal) {
      modal.remove();
    }
    this.helpModalOpen = false;
  }

  updateTierStatus(tier) {
    if (tier !== undefined) {
      this.currentTier = tier;
    } else {
      // Request current tier status
      this.sendMessage({
        action: 'get-tier-status',
        source: 'keyboard-shortcuts'
      }).then(response => {
        if (response?.success) {
          this.currentTier = response.data.currentTier || 1;
        }
      });
    }
  }

  showTierRequiredMessage(shortcut) {
    // Show a brief message about tier requirement
    const message = `${shortcut.description} requires Tier ${shortcut.tierRequired}`;
    console.log(message);
    
    // Could be enhanced with a toast notification
    if (typeof window !== 'undefined' && window.postMessage) {
      window.postMessage({
        type: 'yt-shelf-notification',
        message,
        level: 'info'
      }, '*');
    }
  }

  setupYouTubeListeners() {
    // Monitor for YouTube navigation changes
    let currentUrl = window.location.href;
    
    const observer = new MutationObserver(() => {
      if (window.location.href !== currentUrl) {
        currentUrl = window.location.href;
        // URL changed, update context if needed
        this.onYouTubeNavigation();
      }
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  onYouTubeNavigation() {
    // Called when navigating within YouTube
    // Could update available shortcuts based on current page type
    console.log('YouTube navigation detected');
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

  // Public API methods
  setCustomShortcut(shortcutId, customKeys) {
    this.options.customShortcuts[shortcutId] = customKeys;
    this.buildActiveShortcuts();
    this.saveUserPreferences();
  }

  resetShortcut(shortcutId) {
    delete this.options.customShortcuts[shortcutId];
    this.buildActiveShortcuts();
    this.saveUserPreferences();
  }

  resetAllShortcuts() {
    this.options.customShortcuts = {};
    this.buildActiveShortcuts();
    this.saveUserPreferences();
  }

  exportShortcuts() {
    return {
      version: '1.0.0',
      shortcuts: this.options.customShortcuts,
      context: this.currentContext,
      timestamp: new Date().toISOString()
    };
  }

  importShortcuts(shortcutsData) {
    if (shortcutsData.shortcuts) {
      this.options.customShortcuts = shortcutsData.shortcuts;
      this.buildActiveShortcuts();
      this.saveUserPreferences();
      return true;
    }
    return false;
  }

  saveUserPreferences() {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.sync.set({
        keyboardShortcuts: this.options.customShortcuts
      });
    }
  }

  destroy() {
    // Clean up event listeners
    document.removeEventListener('keydown', this.handleKeyDown);
    document.removeEventListener('keyup', this.handleKeyUp);
    
    // Remove help modal if open
    this.hideKeyboardHelp();
    
    // Remove injected styles
    const styles = document.getElementById('keyboard-shortcuts-styles');
    if (styles) {
      styles.remove();
    }
  }
}

// Global instance management
if (typeof window !== 'undefined') {
  // Prevent multiple instances
  if (window.ytShelfKeyboardShortcuts) {
    window.ytShelfKeyboardShortcuts.destroy();
  }
  
  // Initialize keyboard shortcuts
  window.ytShelfKeyboardShortcuts = new KeyboardShortcuts();
  
  // Export for manual control if needed
  window.KeyboardShortcuts = KeyboardShortcuts;
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = KeyboardShortcuts;
}