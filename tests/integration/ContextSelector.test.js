// ContextSelector.test.js - Integration tests for ContextSelector
// Tests: Search, Selection, Filtering

import { ContextSelector } from '../../lib/ContextSelector.js';

// Mock DOM
class MockElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.classList = {
      add: () => {},
      remove: () => {},
      contains: () => false
    };
    this.style = {};
    this.children = [];
    this.dataset = {};
    this._innerHTML = '';
    this.eventListeners = {};
  }

  get innerHTML() { return this._innerHTML; }
  set innerHTML(val) { this._innerHTML = val; }

  appendChild(child) { this.children.push(child); }
  
  querySelector(selector) {
    // Minimal selector support
    if (selector.startsWith('.')) {
      // Return a mock element that can accept event listeners
      return new MockElement('div');
    }
    if (selector.startsWith('#')) {
      return new MockElement('button');
    }
    return new MockElement('div');
  }

  querySelectorAll(selector) {
    return [new MockElement('div'), new MockElement('div')];
  }

  addEventListener(event, handler) {
    this.eventListeners[event] = handler;
  }
  
  click() {
    if (this.eventListeners['click']) this.eventListeners['click']();
  }
  
  focus() {}
}

// Setup global document
global.document = {
  createElement: (tag) => new MockElement(tag),
  body: {
    appendChild: () => {}
  }
};

/**
 * Mock Repositories
 */
class MockEmbeddingStore {
  async search(query, topK, type) {
    if (query === 'fail') throw new Error('Search failed');
    return [
      { videoId: 'v1', videoTitle: 'Video 1', score: 0.9, description: 'Desc 1' },
      { videoId: 'v2', videoTitle: 'Video 2', score: 0.8, description: 'Desc 2' }
    ];
  }
}

class MockVideoEntryRepository {
  async getAll() {
    return [
      { videoEntryId: 'v1', title: 'Video 1', extractedAt: 1000 },
      { videoEntryId: 'v2', title: 'Video 2', extractedAt: 2000 },
      { videoEntryId: 'v3', title: 'Video 3', extractedAt: 3000 }
    ];
  }
}

class MockStudyRepository {
  async getAll() {
    return [
      { studyId: 's1', title: 'Study 1', content: 'Content 1', lastModified: 1000 },
      { studyId: 's2', title: 'Study 2', content: 'Content 2', lastModified: 2000 }
    ];
  }
}

class ContextSelectorTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
  }

  async runAll() {
    console.log('\n🧪 ContextSelector Integration Tests');
    console.log('=' .repeat(70));

    await this.testInitialization();
    await this.testSearch();
    await this.testSelection();
    await this.testFiltering();

    this.printSummary();
  }

  async testInitialization() {
    console.log('\n📝 Test: Initialization');
    try {
      const selector = new ContextSelector(
        new MockEmbeddingStore(),
        new MockVideoEntryRepository(),
        new MockStudyRepository()
      );
      
      if (selector.selectedItems.length !== 0) throw new Error('Should start empty');
      
      this.pass('Initialization');
    } catch (e) {
      this.fail('Initialization', e);
    }
  }

  async testSearch() {
    console.log('\n📝 Test: Search Functionality');
    try {
      const selector = new ContextSelector(
        new MockEmbeddingStore(),
        new MockVideoEntryRepository(),
        new MockStudyRepository()
      );
      
      // Initialize modal (needed for search to render)
      selector._createModal();
      
      // Test 1: Empty search (Recent items)
      selector.searchQuery = '';
      selector.currentFilter = 'all';
      await selector._performSearch();
      
      // Should have videos + studies
      // MockVideoRepo returns 3, MockStudyRepo returns 2 -> Total 5
      if (selector.searchResults.length !== 5) {
        throw new Error(`Expected 5 results for empty search, got ${selector.searchResults.length}`);
      }
      console.log('   ✓ Empty search returns recent items');

      // Test 2: Text search
      selector.searchQuery = 'test';
      await selector._performSearch();
      
      // MockEmbeddingStore returns 2 videos
      // MockStudyRepo returns 0 matching "test" (titles are "Study 1", "Study 2")
      // Wait, MockStudyRepo.getAll returns studies, then _performSearch filters them in memory.
      // "Study 1" does not contain "test".
      // So expected: 2 videos + 0 studies = 2 results.
      
      if (selector.searchResults.length !== 2) {
        throw new Error(`Expected 2 results for "test", got ${selector.searchResults.length}`);
      }
      console.log('   ✓ Text search returns matching items');
      
      this.pass('Search Functionality');
    } catch (e) {
      this.fail('Search Functionality', e);
    }
  }

  async testSelection() {
    console.log('\n📝 Test: Selection Logic');
    try {
      const selector = new ContextSelector(
        new MockEmbeddingStore(),
        new MockVideoEntryRepository(),
        new MockStudyRepository()
      );
      
      const item = { id: 'v1', title: 'Video 1', type: 'video' };
      
      // Add
      selector.addToContext(item);
      if (selector.selectedItems.length !== 1) throw new Error('Add failed');
      if (selector.selectedItems[0].id !== 'v1') throw new Error('Wrong item added');
      
      // Add duplicate (should ignore)
      selector.addToContext(item);
      if (selector.selectedItems.length !== 1) throw new Error('Duplicate added');
      
      // Remove
      selector.removeFromContext('v1');
      if (selector.selectedItems.length !== 0) throw new Error('Remove failed');
      
      // Clear
      selector.addToContext(item);
      selector.clear();
      if (selector.selectedItems.length !== 0) throw new Error('Clear failed');
      
      this.pass('Selection Logic');
    } catch (e) {
      this.fail('Selection Logic', e);
    }
  }

  async testFiltering() {
    console.log('\n📝 Test: Filtering');
    try {
      const selector = new ContextSelector(
        new MockEmbeddingStore(),
        new MockVideoEntryRepository(),
        new MockStudyRepository()
      );
      selector._createModal();
      
      // Search all
      selector.searchQuery = '';
      selector.currentFilter = 'all';
      await selector._performSearch();
      if (selector.searchResults.length !== 5) throw new Error('Filter All failed');
      
      // Filter Video
      selector.currentFilter = 'video';
      await selector._performSearch();
      // Should only fetch videos (3)
      // Note: _performSearch logic:
      // if filterType == 'video', it fetches videos. It does NOT fetch studies.
      // So searchResults should be 3.
      if (selector.searchResults.length !== 3) {
        throw new Error(`Expected 3 videos, got ${selector.searchResults.length}`);
      }
      if (selector.searchResults.some(i => i.type !== 'video')) throw new Error('Found non-video in video filter');
      
      // Filter Study
      selector.currentFilter = 'study';
      await selector._performSearch();
      // Should only fetch studies (2)
      if (selector.searchResults.length !== 2) {
        throw new Error(`Expected 2 studies, got ${selector.searchResults.length}`);
      }
      if (selector.searchResults.some(i => i.type !== 'study')) throw new Error('Found non-study in study filter');
      
      this.pass('Filtering');
    } catch (e) {
      this.fail('Filtering', e);
    }
  }

  pass(testName) {
    this.testResults.push({ name: testName, passed: true });
    this.passed++;
  }

  fail(testName, error) {
    console.log(`❌ FAILED: ${error}`);
    this.testResults.push({ name: testName, passed: false, error });
    this.failed++;
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 ContextSelector Test Summary');
    console.log('='.repeat(70));
    console.log(`Total Tests: ${this.passed + this.failed}`);
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    
    if (this.failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.testResults.filter(r => !r.passed).forEach(r => {
        console.log(`   - ${r.name}: ${r.error}`);
      });
    }
    console.log('='.repeat(70) + '\n');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new ContextSelectorTestSuite();
  suite.runAll().then(() => {
    process.exit(suite.failed > 0 ? 1 : 0);
  });
}
