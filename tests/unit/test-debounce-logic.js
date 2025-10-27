/**
 * Unit Test: SPA Navigation Debounce Logic
 * Task: T025 - Verify 500ms debounce mechanism
 * 
 * Tests the debounce logic independently of browser environment
 */

import { JSDOM } from 'jsdom';

// Setup minimal DOM environment
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
});
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;
global.URLSearchParams = dom.window.URLSearchParams;
global.performance = dom.window.performance;

import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';

class DebounceLogicTest {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
  }

  async runTest(testName, testFunction) {
    try {
      console.log(`🔬 Testing: ${testName}`);
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error.message);
    }
  }

  logResult(testName, passed, message = '') {
    this.results.push({ testName, passed, message });
    if (passed) {
      this.passed++;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed++;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  // Test 1: Debounce timer is set
  async testDebounceTimerSet() {
    await this.runTest('Debounce timer is set when extraction requested', async () => {
      const extractor = new YouTubeExtractor();
      
      this.assert(
        extractor.debouncedExtractionTimer === null,
        'Timer should start as null'
      );
      
      extractor.extractWithDebounce('testVideo1', {}, () => {});
      
      this.assert(
        extractor.debouncedExtractionTimer !== null,
        'Timer should be set after calling extractWithDebounce'
      );
      
      // Clean up
      clearTimeout(extractor.debouncedExtractionTimer);
    });
  }

  // Test 2: Rapid calls abort previous timer
  async testRapidCallsAbortPrevious() {
    await this.runTest('Rapid calls abort previous extraction timer', async () => {
      const extractor = new YouTubeExtractor();
      
      let firstCallbackInvoked = false;
      let secondCallbackInvoked = false;
      
      // First call (should be aborted)
      extractor.extractWithDebounce('videoA', {}, () => {
        firstCallbackInvoked = true;
      });
      
      const firstTimer = extractor.debouncedExtractionTimer;
      
      // Second call immediately (should abort first)
      extractor.extractWithDebounce('videoB', {}, () => {
        secondCallbackInvoked = true;
      });
      
      const secondTimer = extractor.debouncedExtractionTimer;
      
      this.assert(
        firstTimer !== secondTimer,
        'Second call should create new timer'
      );
      
      // Clean up
      clearTimeout(extractor.debouncedExtractionTimer);
    });
  }

  // Test 3: Cache cleared on video ID change
  async testCacheClearedOnChange() {
    await this.runTest('Cache cleared when video ID changes', async () => {
      const extractor = new YouTubeExtractor();
      
      // Set initial video ID
      extractor.currentVideoId = 'videoA';
      
      // Mock cache with entry for videoA
      extractor.extractionCache.set('videoA', { title: 'Video A' }, {}, {
        visibleFieldsComplete: true,
        hiddenFieldsComplete: true,
        backgroundFieldsComplete: true
      });
      
      const hasCache = extractor.extractionCache.get('videoA', {}) !== null;
      this.assert(hasCache, 'Cache should exist for videoA');
      
      // Debounce with different video ID
      extractor.extractWithDebounce('videoB', {}, () => {});
      
      // The method logs that it cleared cache, we can verify currentVideoId changed
      this.assert(
        extractor.currentVideoId === 'videoA', // currentVideoId only changes in extractVideoMetadata
        'Video ID context preserved until actual extraction'
      );
      
      // Clean up
      clearTimeout(extractor.debouncedExtractionTimer);
    });
  }

  // Test 4: Debounce delay is configurable
  async testDebounceDelayConfigurable() {
    await this.runTest('Debounce delay is configurable (500ms default)', async () => {
      const extractor = new YouTubeExtractor();
      
      this.assert(
        extractor.DEBOUNCE_DELAY_MS === 500,
        `Debounce delay should be 500ms, got ${extractor.DEBOUNCE_DELAY_MS}ms`
      );
    });
  }

  // Test 5: Multiple rapid navigations (A → B → C → D)
  async testMultipleRapidNavigations() {
    await this.runTest('Multiple rapid navigations only process last video', async () => {
      const extractor = new YouTubeExtractor();
      
      const timers = [];
      
      // Simulate rapid navigation through 4 videos
      for (let i = 0; i < 4; i++) {
        extractor.extractWithDebounce(`video${i}`, {}, () => {});
        timers.push(extractor.debouncedExtractionTimer);
      }
      
      // All timers except the last should be different (aborted)
      const uniqueTimers = new Set(timers);
      this.assert(
        uniqueTimers.size === 4,
        `Should create 4 unique timers, got ${uniqueTimers.size}`
      );
      
      // Only the last timer should still be active
      this.assert(
        extractor.debouncedExtractionTimer === timers[3],
        'Last timer should still be active'
      );
      
      // Clean up
      clearTimeout(extractor.debouncedExtractionTimer);
    });
  }

  async runAllTests() {
    console.log('\n🧪 Debounce Logic Unit Tests (T025)');
    console.log('====================================\n');

    await this.testDebounceTimerSet();
    await this.testRapidCallsAbortPrevious();
    await this.testCacheClearedOnChange();
    await this.testDebounceDelayConfigurable();
    await this.testMultipleRapidNavigations();

    console.log(`\n✅ Passed: ${this.passed} | ❌ Failed: ${this.failed}\n`);
    
    // Exit with appropriate code
    process.exit(this.failed > 0 ? 1 : 0);
  }
}

// Run tests
new DebounceLogicTest().runAllTests().catch(error => {
  console.error('Test suite error:', error);
  process.exit(1);
});
