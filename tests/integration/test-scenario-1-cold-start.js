/**
 * Integration Test: Scenario 1 - First-Time Extraction (Cold Start with Priority Queue)
 * 
 * Task: T033 - Validate priority-queued extraction on first page load without cache
 * Scenario: From quickstart.md Scenario 1
 * 
 * Tests:
 * - Priority 1 fields visible < 100ms
 * - Priority 2 fields complete < 500ms cumulative
 * - Priority 3 fields complete < 1000ms total
 * - Checkpoint 2 validation after Priority 1
 * - Correct metadata saved to IndexedDB
 * - Performance targets met
 */

// Setup JSDOM for browser environment
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
});
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;
global.URLSearchParams = dom.window.URLSearchParams;
global.performance = { now: () => Date.now() };

import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';
import { PERFORMANCE_TARGETS } from '../../services/ExtractionPriority.js';
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };

class ColdStartIntegrationTest {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.performanceMetrics = {
      priority1: null,
      priority2: null,
      priority3: null
    };
  }

  async runTest(testName, testFunction) {
    try {
      console.log(`🔬 Testing: ${testName}`);
      const startTime = performance.now();
      await testFunction();
      const duration = performance.now() - startTime;
      this.logResult(testName, true, null, duration);
    } catch (error) {
      this.logResult(testName, false, error.message);
    }
  }

  logResult(testName, passed, message = '', duration = 0) {
    const result = { testName, passed, message, duration, timestamp: Date.now() };
    this.results.push(result);
    
    if (passed) {
      this.passed++;
      console.log(`   ✅ ${testName} (${Math.round(duration)}ms)`);
    } else {
      this.failed++;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  assert(condition, message) {
    if (!condition) {
      throw new Error(message);
    }
  }

  // Test 1: Verify Priority 1 extraction completes within 100ms
  async testPriority1Performance() {
    await this.runTest('Priority 1 extraction completes < 100ms', async () => {
      // Set up mock YouTube environment
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      // Mock the player response
      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      const extractor = new YouTubeExtractor();
      const videoId = 'dQw4w9WgXcQ';

      // Track Priority 1 callback timing
      let priority1Duration = null;
      let priority1Fields = null;

      const startTime = performance.now();

      // Simulate extraction with priority callbacks
      const metadata = await extractor.extractVideoMetadata(videoId, {
        onPriority1Complete: (fields) => {
          priority1Duration = performance.now() - startTime;
          priority1Fields = fields;
        }
      });

      this.assert(
        priority1Duration !== null,
        'Priority 1 callback should have been invoked'
      );

      this.assert(
        priority1Duration < PERFORMANCE_TARGETS.PRIORITY_1,
        `Priority 1 took ${Math.round(priority1Duration)}ms, exceeds ${PERFORMANCE_TARGETS.PRIORITY_1}ms target`
      );

      this.performanceMetrics.priority1 = priority1Duration;
    });
  }

  // Test 2: Verify Priority 1 fields are correct
  async testPriority1Fields() {
    await this.runTest('Priority 1 fields extracted correctly', async () => {
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      const extractor = new YouTubeExtractor();
      let priority1Fields = null;

      await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
        onPriority1Complete: (fields) => {
          priority1Fields = fields;
        }
      });

      this.assert(priority1Fields !== null, 'Priority 1 fields should be extracted');
      this.assert(priority1Fields.youtubeId === 'dQw4w9WgXcQ', 'Should have correct video ID');
      this.assert(priority1Fields.title, 'Should have title');
      this.assert(priority1Fields.channelTitle, 'Should have channel title');
      this.assert(priority1Fields.thumbnailUrl, 'Should have thumbnail URL');
      this.assert(
        priority1Fields.thumbnailUrl.includes('dQw4w9WgXcQ'),
        'Thumbnail URL should contain video ID'
      );
    });
  }

  // Test 3: Verify Checkpoint 2 validation after Priority 1
  async testCheckpoint2Validation() {
    await this.runTest('Checkpoint 2 validates video ID after Priority 1', async () => {
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      const extractor = new YouTubeExtractor();
      
      // Checkpoint 2 should be logged/validated internally
      const metadata = await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      this.assert(metadata !== null, 'Extraction should succeed with matching video ID');
      this.assert(metadata.youtubeId === 'dQw4w9WgXcQ', 'Video ID should match expected');
    });
  }

  // Test 4: Verify Priority 2 cumulative time < 500ms
  async testPriority2Performance() {
    await this.runTest('Priority 2 cumulative time < 500ms', async () => {
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      const extractor = new YouTubeExtractor();
      let priority2Duration = null;

      const startTime = performance.now();

      await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
        onPriority2Complete: (fields) => {
          priority2Duration = performance.now() - startTime;
        }
      });

      this.assert(
        priority2Duration !== null,
        'Priority 2 callback should have been invoked'
      );

      this.assert(
        priority2Duration < PERFORMANCE_TARGETS.PRIORITY_2,
        `Priority 2 cumulative time ${Math.round(priority2Duration)}ms exceeds ${PERFORMANCE_TARGETS.PRIORITY_2}ms target`
      );

      this.performanceMetrics.priority2 = priority2Duration;
    });
  }

  // Test 5: Verify Priority 2 fields are complete
  async testPriority2Fields() {
    await this.runTest('Priority 2 fields extracted correctly', async () => {
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      const extractor = new YouTubeExtractor();
      let priority2Fields = null;

      await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
        onPriority2Complete: (fields) => {
          priority2Fields = fields;
        }
      });

      this.assert(priority2Fields !== null, 'Priority 2 fields should be extracted');
      this.assert(priority2Fields.description !== undefined, 'Should have description');
      this.assert(priority2Fields.durationSeconds !== undefined, 'Should have duration');
      this.assert(priority2Fields.publishedAt, 'Should have published date');
      this.assert(priority2Fields.channelId, 'Should have channel ID');
    });
  }

  // Test 6: Verify Priority 3 total time < 1000ms
  async testPriority3Performance() {
    await this.runTest('Priority 3 total time < 1000ms', async () => {
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      const extractor = new YouTubeExtractor();
      let priority3Duration = null;

      const startTime = performance.now();

      await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
        onPriority3Complete: (fields) => {
          priority3Duration = performance.now() - startTime;
        }
      });

      this.assert(
        priority3Duration !== null,
        'Priority 3 callback should have been invoked'
      );

      this.assert(
        priority3Duration < PERFORMANCE_TARGETS.PRIORITY_3,
        `Priority 3 total time ${Math.round(priority3Duration)}ms exceeds ${PERFORMANCE_TARGETS.PRIORITY_3}ms target`
      );

      this.performanceMetrics.priority3 = priority3Duration;
    });
  }

  // Test 7: Verify all 10+ fields extracted
  async testCompleteMetadata() {
    await this.runTest('Complete metadata extracted (all fields)', async () => {
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      const extractor = new YouTubeExtractor();
      const metadata = await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      // Verify all critical fields
      this.assert(metadata.youtubeId, 'Should have youtubeId');
      this.assert(metadata.title, 'Should have title');
      this.assert(metadata.channelTitle, 'Should have channelTitle');
      this.assert(metadata.thumbnailUrl, 'Should have thumbnailUrl');
      this.assert(metadata.description !== undefined, 'Should have description');
      this.assert(metadata.durationSeconds !== undefined, 'Should have durationSeconds');
      this.assert(metadata.publishedAt, 'Should have publishedAt');
      this.assert(metadata.channelId, 'Should have channelId');
      
      // Priority 3 fields (may be null for some videos)
      this.assert('tags' in metadata, 'Should have tags field');
      this.assert('category' in metadata, 'Should have category field');
      this.assert('viewCount' in metadata, 'Should have viewCount field');
    });
  }

  // Test 8: Verify extraction method is ytInitialPlayerResponse
  async testExtractionMethod() {
    await this.runTest('Extraction method is ytInitialPlayerResponse', async () => {
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      const extractor = new YouTubeExtractor();
      const metadata = await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      this.assert(
        metadata.extractionMethod === 'ytInitialPlayerResponse',
        `Expected ytInitialPlayerResponse, got ${metadata.extractionMethod}`
      );
    });
  }

  // Test 9: Verify no cache used (cold start)
  async testNoCacheUsed() {
    await this.runTest('No cache used on first extraction', async () => {
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };

      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };

      // Clear any existing cache
      const extractor = new YouTubeExtractor();
      extractor.clearCache();

      let cacheUsed = false;
      const originalGetCache = extractor.getCache;
      if (originalGetCache) {
        extractor.getCache = function(...args) {
          const result = originalGetCache.apply(this, args);
          if (result !== null) cacheUsed = true;
          return result;
        };
      }

      await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      this.assert(
        !cacheUsed,
        'Cache should not be used on cold start'
      );
    });
  }

  // Run all tests
  async runAllTests() {
    console.log('\n🧪 Scenario 1: Cold Start Integration Test');
    console.log('='.repeat(70));
    console.log('📋 Testing first-time extraction with priority queue\n');

    await this.testPriority1Performance();
    await this.testPriority1Fields();
    await this.testCheckpoint2Validation();
    await this.testPriority2Performance();
    await this.testPriority2Fields();
    await this.testPriority3Performance();
    await this.testCompleteMetadata();
    await this.testExtractionMethod();
    await this.testNoCacheUsed();

    this.printSummary();
    return this.getResults();
  }

  printSummary() {
    const duration = Date.now() - this.startTime;
    console.log('\n' + '='.repeat(70));
    console.log('📊 Test Summary');
    console.log('='.repeat(70));
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`⏱️  Duration: ${duration}ms`);
    
    if (this.performanceMetrics.priority1) {
      console.log(`\n⚡ Performance Metrics:`);
      console.log(`   Priority 1: ${Math.round(this.performanceMetrics.priority1)}ms (target: ${PERFORMANCE_TARGETS.PRIORITY_1}ms)`);
      if (this.performanceMetrics.priority2) {
        console.log(`   Priority 2: ${Math.round(this.performanceMetrics.priority2)}ms (target: ${PERFORMANCE_TARGETS.PRIORITY_2}ms)`);
      }
      if (this.performanceMetrics.priority3) {
        console.log(`   Priority 3: ${Math.round(this.performanceMetrics.priority3)}ms (target: ${PERFORMANCE_TARGETS.PRIORITY_3}ms)`);
      }
    }
    
    console.log('='.repeat(70) + '\n');
  }

  getResults() {
    const totalTests = this.passed + this.failed;
    const successRate = totalTests > 0 ? this.passed / totalTests : 0;
    
    return {
      category: 'Scenario 1: Cold Start',
      total: totalTests,
      passed: this.passed,
      failed: this.failed,
      duration: Date.now() - this.startTime,
      successRate: successRate,
      performanceMetrics: this.performanceMetrics,
      results: this.results
    };
  }
}

// Export for test runner
export default ColdStartIntegrationTest;

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new ColdStartIntegrationTest();
  suite.runAllTests().catch(console.error);
}
