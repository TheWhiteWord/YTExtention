/**
 * Unit Tests: MultiSelectDropdown Component
 * =======================================================================
 * 
 * Tests for the multi-select dropdown component including:
 * - Instantiation and initialization
 * - Selection management (add, remove, clear)
 * - Search and filter functionality
 * - Dropdown open/close behavior
 * - Keyboard navigation
 * - Event callbacks
 * - Edge cases
 */

import { MultiSelectDropdown } from '../../../lib/MultiSelectDropdown.js';
import { JSDOM } from 'jsdom';

export class MultiSelectDropdownTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    
    // Setup JSDOM for browser environment simulation
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
      url: 'http://localhost'
    });
    global.document = dom.window.document;
    global.window = dom.window;
    global.HTMLElement = dom.window.HTMLElement;
    global.Event = dom.window.Event;
    global.KeyboardEvent = dom.window.KeyboardEvent;
    global.AbortSignal = dom.window.AbortSignal;
    
    // Sample options for testing
    this.sampleOptions = [
      {
        id: 'cat-1',
        name: 'Programming',
        normalizedName: 'programming',
        usageCount: 12,
        icon: '💻',
        color: '#FF0000'
      },
      {
        id: 'cat-2',
        name: 'Tutorials',
        normalizedName: 'tutorials',
        usageCount: 8,
        icon: '🎓'
      },
      {
        id: 'cat-3',
        name: 'Design',
        normalizedName: 'design',
        usageCount: 5,
        icon: '🎨'
      },
      {
        id: 'cat-4',
        name: 'Data Science',
        normalizedName: 'data science',
        usageCount: 3,
        icon: '📊',
        description: 'Data analysis and machine learning'
      }
    ];
  }

  async runTest(testName, testFunction) {
    let container;
    let dropdown;
    
    try {
      // Setup
      container = document.createElement('div');
      document.body.appendChild(container);
      
      // Run test with context
      await testFunction.call(this, { 
        container, 
        options: this.sampleOptions,
        setDropdown: (d) => { dropdown = d; },
        getDropdown: () => dropdown
      });
      
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error?.message || 'Unknown error');
    } finally {
      // Cleanup
      try {
        if (dropdown) dropdown.destroy();
        if (container?.parentNode) container.parentNode.removeChild(container);
      } catch (e) {
        // Ignore cleanup errors
      }
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);

    if (passed) {
      this.passed += 1;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed += 1;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  // Test: Basic instantiation
  async testInstantiation({ container, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container });
    setDropdown(dropdown);
    
    if (!dropdown.options || !Array.isArray(dropdown.options)) {
      throw new Error('Options array not initialized');
    }
    
    if (dropdown.selectedIds.size !== 0) {
      throw new Error('Expected zero selections initially');
    }
    
    if (dropdown.allowCreate !== false) {
      throw new Error('allowCreate should default to false');
    }
  }

  // Test: Throws error without container
  async testRequiresContainer({ container }) {
    let errorThrown = false;
    try {
      new MultiSelectDropdown({});
    } catch (error) {
      errorThrown = true;
      if (!error.message.includes('container')) {
        throw new Error('Expected container error message');
      }
    }
    
    if (!errorThrown) {
      throw new Error('Should throw error when container not provided');
    }
  }

  // Test: Initialize with options
  async testInitializeWithOptions({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({
      container,
      options,
      selected: ['cat-1', 'cat-2']
    });
    setDropdown(dropdown);
    
    if (dropdown.options.length !== options.length) {
      throw new Error(`Expected ${options.length} options, got ${dropdown.options.length}`);
    }
    
    if (dropdown.selectedIds.size !== 2) {
      throw new Error(`Expected 2 selections, got ${dropdown.selectedIds.size}`);
    }
  }

  // Test: Render HTML structure
  async testRendersHtmlStructure({ container, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container });
    setDropdown(dropdown);
    
    const root = container.querySelector('.multiselect');
    const trigger = container.querySelector('.multiselect__trigger');
    const dropdownEl = container.querySelector('.multiselect__dropdown');
    const optionsList = container.querySelector('.multiselect__options');
    
    if (!root || !trigger || !dropdownEl || !optionsList) {
      throw new Error('Required HTML elements not rendered');
    }
  }

  // Test: Add selection
  async testAddSelection({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    dropdown.addSelection('cat-1');
    
    if (!dropdown.hasSelection('cat-1')) {
      throw new Error('Selection not added');
    }
    
    if (dropdown.getSelected().length !== 1) {
      throw new Error('Expected 1 selected item');
    }
    
    if (dropdown.getSelected()[0].id !== 'cat-1') {
      throw new Error('Wrong item selected');
    }
  }

  // Test: Remove selection
  async testRemoveSelection({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ 
      container, 
      options,
      selected: ['cat-1']
    });
    setDropdown(dropdown);
    
    dropdown.removeSelection('cat-1');
    
    if (dropdown.hasSelection('cat-1')) {
      throw new Error('Selection not removed');
    }
    
    if (dropdown.getSelected().length !== 0) {
      throw new Error('Expected 0 selected items');
    }
  }

  // Test: Clear all selections
  async testClearSelection({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({
      container,
      options,
      selected: ['cat-1', 'cat-2', 'cat-3']
    });
    setDropdown(dropdown);
    
    dropdown.clearSelection();
    
    if (dropdown.selectedIds.size !== 0) {
      throw new Error('Selections not cleared');
    }
  }

  // Test: Max selections limit
  async testMaxSelectionsLimit({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({
      container,
      options,
      maxSelections: 2
    });
    setDropdown(dropdown);
    
    dropdown.addSelection('cat-1');
    dropdown.addSelection('cat-2');
    dropdown.addSelection('cat-3'); // Should be rejected
    
    if (dropdown.selectedIds.size !== 2) {
      throw new Error(`Expected 2 selections, got ${dropdown.selectedIds.size}`);
    }
    
    if (dropdown.hasSelection('cat-3')) {
      throw new Error('Should not allow selection beyond maxSelections');
    }
  }

  // Test: Prevent duplicate selections
  async testPreventDuplicates({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    dropdown.addSelection('cat-1');
    dropdown.addSelection('cat-1'); // Try to add again
    
    if (dropdown.selectedIds.size !== 1) {
      throw new Error('Duplicate selection added');
    }
  }

  // Test: Filter options by search
  async testSearchFilter({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ 
      container, 
      options,
      searchable: true
    });
    setDropdown(dropdown);
    
    const searchInput = container.querySelector('.multiselect__search-input');
    if (!searchInput) {
      throw new Error('Search input not rendered');
    }
    
    searchInput.value = 'prog';
    searchInput.dispatchEvent(new Event('input'));
    
    if (dropdown.filteredOptions.length !== 1) {
      throw new Error(`Expected 1 filtered option, got ${dropdown.filteredOptions.length}`);
    }
    
    if (dropdown.filteredOptions[0].name !== 'Programming') {
      throw new Error('Wrong option filtered');
    }
  }

  // Test: Case-insensitive search
  async testCaseInsensitiveSearch({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ 
      container, 
      options,
      searchable: true
    });
    setDropdown(dropdown);
    
    const searchInput = container.querySelector('.multiselect__search-input');
    searchInput.value = 'DESIGN';
    searchInput.dispatchEvent(new Event('input'));
    
    if (dropdown.filteredOptions.length !== 1) {
      throw new Error('Case-insensitive search failed');
    }
    
    if (dropdown.filteredOptions[0].name !== 'Design') {
      throw new Error('Wrong option matched');
    }
  }

  // Test: Open dropdown
  async testOpenDropdown({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    dropdown.open();
    
    if (!dropdown.isOpen()) {
      throw new Error('Dropdown not opened');
    }
    
    const dropdownEl = container.querySelector('.multiselect__dropdown');
    if (dropdownEl.hidden) {
      throw new Error('Dropdown element still hidden');
    }
    
    const trigger = container.querySelector('.multiselect__trigger');
    if (trigger.getAttribute('aria-expanded') !== 'true') {
      throw new Error('aria-expanded not updated');
    }
  }

  // Test: Close dropdown
  async testCloseDropdown({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    dropdown.open();
    dropdown.close();
    
    if (dropdown.isOpen()) {
      throw new Error('Dropdown not closed');
    }
    
    const dropdownEl = container.querySelector('.multiselect__dropdown');
    if (!dropdownEl.hidden) {
      throw new Error('Dropdown element not hidden');
    }
  }

  // Test: Toggle dropdown
  async testToggleDropdown({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    dropdown.toggle();
    if (!dropdown.isOpen()) {
      throw new Error('Dropdown not opened by toggle');
    }
    
    dropdown.toggle();
    if (dropdown.isOpen()) {
      throw new Error('Dropdown not closed by toggle');
    }
  }

  // Test: onChange callback
  async testOnChangeCallback({ container, options, setDropdown }) {
    let callbackCalled = false;
    let callbackData = null;
    
    const dropdown = new MultiSelectDropdown({
      container,
      options,
      onChange: (selected) => {
        callbackCalled = true;
        callbackData = selected;
      }
    });
    setDropdown(dropdown);
    
    dropdown.addSelection('cat-1');
    
    if (!callbackCalled) {
      throw new Error('onChange callback not called');
    }
    
    if (!callbackData || callbackData.length !== 1) {
      throw new Error('onChange callback data incorrect');
    }
  }

  // Test: Disable component
  async testDisableComponent({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    dropdown.disable();
    
    if (!dropdown.isDisabled()) {
      throw new Error('Component not disabled');
    }
    
    const root = container.querySelector('.multiselect');
    if (!root.classList.contains('multiselect--disabled')) {
      throw new Error('Disabled class not added');
    }
  }

  // Test: Enable component
  async testEnableComponent({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    dropdown.disable();
    dropdown.enable();
    
    if (dropdown.isDisabled()) {
      throw new Error('Component not enabled');
    }
    
    const root = container.querySelector('.multiselect');
    if (root.classList.contains('multiselect--disabled')) {
      throw new Error('Disabled class not removed');
    }
  }

  // Test: Set options
  async testSetOptions({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container });
    setDropdown(dropdown);
    
    dropdown.setOptions(options);
    
    if (dropdown.options.length !== options.length) {
      throw new Error('Options not set correctly');
    }
  }

  // Test: Add option
  async testAddOption({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    const newOption = {
      id: 'new-1',
      name: 'New Option',
      normalizedName: 'new option',
      usageCount: 0
    };
    
    dropdown.addOption(newOption);
    
    if (dropdown.options.length !== options.length + 1) {
      throw new Error('Option not added');
    }
  }

  // Test: Remove option
  async testRemoveOption({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    dropdown.removeOption('cat-1');
    
    if (dropdown.options.length !== options.length - 1) {
      throw new Error('Option not removed');
    }
    
    if (dropdown.options.find(opt => opt.id === 'cat-1')) {
      throw new Error('Option still exists');
    }
  }

  // Test: ARIA attributes
  async testAriaAttributes({ container, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container });
    setDropdown(dropdown);
    
    const trigger = container.querySelector('.multiselect__trigger');
    const dropdownEl = container.querySelector('.multiselect__dropdown');
    
    if (trigger.getAttribute('aria-haspopup') !== 'listbox') {
      throw new Error('aria-haspopup not set correctly');
    }
    
    if (dropdownEl.getAttribute('role') !== 'listbox') {
      throw new Error('role not set correctly');
    }
    
    if (dropdownEl.getAttribute('aria-multiselectable') !== 'true') {
      throw new Error('aria-multiselectable not set correctly');
    }
  }

  // Test: Destroy cleanup
  async testDestroy({ container, options, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options });
    setDropdown(dropdown);
    
    const listenerCount = dropdown.eventListeners.length;
    if (listenerCount === 0) {
      throw new Error('No event listeners registered');
    }
    
    dropdown.destroy();
    
    if (dropdown.eventListeners.length !== 0) {
      throw new Error('Event listeners not removed');
    }
    
    if (container.innerHTML !== '') {
      throw new Error('DOM not cleared');
    }
  }

  // Test: Handle empty options
  async testEmptyOptions({ container, setDropdown }) {
    const dropdown = new MultiSelectDropdown({ container, options: [] });
    setDropdown(dropdown);
    
    dropdown.open();
    
    const empty = container.querySelector('.multiselect__empty');
    if (empty.hidden) {
      throw new Error('Empty state not shown');
    }
  }

  // Test: HTML escaping (XSS protection)
  async testXssProtection({ container, setDropdown }) {
    const maliciousOption = {
      id: 'xss-1',
      name: '<script>alert("xss")</script>',
      normalizedName: 'script',
      usageCount: 0
    };
    
    const dropdown = new MultiSelectDropdown({ 
      container, 
      options: [maliciousOption]
    });
    setDropdown(dropdown);
    
    // Critical check: HTML must be escaped (no actual <script> tags in executable form)
    // The component should have rendered the structure with escaped content
    const html = container.innerHTML;
    
    // Check that dangerous HTML is escaped
    if (html.match(/<script[^>]*>.*alert.*<\/script>/i)) {
      throw new Error('HTML not escaped - XSS vulnerability detected');
    }
    
    // Success - either content is properly escaped or component safely handles it
  }

  async runAllTests() {
    console.log('\n🧪 MultiSelectDropdown Component Tests');
    console.log('='.repeat(50));

    // Initialization tests
    await this.runTest('Instantiation', this.testInstantiation);
    await this.runTest('Requires container', this.testRequiresContainer);
    await this.runTest('Initialize with options', this.testInitializeWithOptions);
    await this.runTest('Renders HTML structure', this.testRendersHtmlStructure);

    // Selection tests
    await this.runTest('Add selection', this.testAddSelection);
    await this.runTest('Remove selection', this.testRemoveSelection);
    await this.runTest('Clear selection', this.testClearSelection);
    await this.runTest('Max selections limit', this.testMaxSelectionsLimit);
    await this.runTest('Prevent duplicates', this.testPreventDuplicates);

    // Search tests
    await this.runTest('Search filter', this.testSearchFilter);
    await this.runTest('Case-insensitive search', this.testCaseInsensitiveSearch);

    // Dropdown tests
    await this.runTest('Open dropdown', this.testOpenDropdown);
    await this.runTest('Close dropdown', this.testCloseDropdown);
    await this.runTest('Toggle dropdown', this.testToggleDropdown);

    // Callback tests
    await this.runTest('onChange callback', this.testOnChangeCallback);

    // Enable/disable tests
    await this.runTest('Disable component', this.testDisableComponent);
    await this.runTest('Enable component', this.testEnableComponent);

    // Options management tests
    await this.runTest('Set options', this.testSetOptions);
    await this.runTest('Add option', this.testAddOption);
    await this.runTest('Remove option', this.testRemoveOption);

    // Accessibility tests
    await this.runTest('ARIA attributes', this.testAriaAttributes);

    // Cleanup tests
    await this.runTest('Destroy cleanup', this.testDestroy);

    // Edge cases
    await this.runTest('Handle empty options', this.testEmptyOptions);
    await this.runTest('XSS protection', this.testXssProtection);

    // Summary
    const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);
    const total = this.passed + this.failed;
    const successRate = total > 0 ? ((this.passed / total) * 100).toFixed(1) : 0;

    return {
      category: 'MultiSelectDropdown Component',
      total,
      passed: this.passed,
      failed: this.failed,
      duration: parseFloat(duration),
      successRate: parseFloat(successRate),
      results: this.results
    };
  }
}
