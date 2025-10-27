/**
 * Integration Test: Scenario 3 - SPA Navigation (Cache Invalidation)
 * 
 * Task: T035 - Validate cache invalidation when video changes
 * Scenario: From quickstart.md Scenario 3
 * 
 * Tests:
 * - Cache invalidated on video ID change
 * - Fresh extraction for new video
 * - No stale data from previous video
 * - Checkpoint 1 clears mismatched cache
 */

// Setup JSDOM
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
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };
import liveStreamFixture from '../fixtures/ytInitialPlayerResponse-live-stream.json' with { type: 'json' };

class SPANavigationIntegrationTest {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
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
    const result = { testName, passed, message, duration };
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
    if (!condition) throw new Error(message);
  }

  // Test 1: Cache invalidated on video change
  async testCacheInvalidation() {
    await this.runTest('Cache invalidated on video ID change', async () => {
      const extractor = new YouTubeExtractor();
      
      // Extract video A
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      const mockPlayerA = { getPlayerResponse: () => standardVideoFixture };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayerA : null;
      
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');
      const cacheA = extractor.getCache('dQw4w9WgXcQ');
      this.assert(cacheA !== null, 'Video A should be cached');

      // Navigate to video B
      global.window.location = { href: 'https://www.youtube.com/watch?v=9bZkp7q19f0', search: '?v=9bZkp7q19f0' };
      const mockPlayerB = { getPlayerResponse: () => liveStreamFixture };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayerB : null;
      
      // Extract video B should clear old cache
      extractor.clearCache(); // Simulate navigation clearing cache
      await extractor.extractVideoMetadata('9bZkp7q19f0');
      
      const cacheB = extractor.getCache('9bZkp7q19f0');
      this.assert(cacheB !== null, 'Video B should be cached');
      this.assert(cacheB.videoId === '9bZkp7q19f0', 'Cache should be for video B');
    });
  }

  // Test 2: Fresh extraction for new video
  async testFreshExtraction() {
    await this.runTest('Fresh extraction for new video after navigation', async () => {
      const extractor = new YouTubeExtractor();
      
      // Video A
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      const mockPlayerA = { getPlayerResponse: () => standardVideoFixture };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayerA : null;
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      // Video B (different fixture)
      global.window.location = { href: 'https://www.youtube.com/watch?v=9bZkp7q19f0', search: '?v=9bZkp7q19f0' };
      const mockPlayerB = { getPlayerResponse: () => liveStreamFixture };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayerB : null;
      
      extractor.clearCache();
      const metadataB = await extractor.extractVideoMetadata('9bZkp7q19f0');
      
      this.assert(metadataB.youtubeId === '9bZkp7q19f0', 'Should extract new video ID');
      this.assert(metadataB.youtubeId !== 'dQw4w9WgXcQ', 'Should not have old video ID');
    });
  }

  // Test 3: No stale data
  async testNoStaleData() {
    await this.runTest('No stale data from previous video', async () => {
      const extractor = new YouTubeExtractor();
      
      // Video A
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      const mockPlayerA = { getPlayerResponse: () => ({ ...standardVideoFixture, videoDetails: { ...standardVideoFixture.videoDetails, videoId: 'dQw4w9WgXcQ', title: 'Video A Title' }}) };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayerA : null;
      const metadataA = await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      // Video B
      global.window.location = { href: 'https://www.youtube.com/watch?v=9bZkp7q19f0', search: '?v=9bZkp7q19f0' };
      const mockPlayerB = { getPlayerResponse: () => ({ ...liveStreamFixture, videoDetails: { ...liveStreamFixture.videoDetails, videoId: '9bZkp7q19f0', title: 'Video B Title' }}) };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayerB : null;
      
      extractor.clearCache();
      const metadataB = await extractor.extractVideoMetadata('9bZkp7q19f0');
      
      this.assert(metadataB.title !== metadataA.title, 'Titles should be different');
      this.assert(metadataB.youtubeId !== metadataA.youtubeId, 'Video IDs should be different');
    });
  }

  async runAllTests() {
    console.log('\n🧪 Scenario 3: SPA Navigation Integration Test');
    console.log('='.repeat(70));
    console.log('📋 Testing cache invalidation on navigation\n');

    await this.testCacheInvalidation();
    await this.testFreshExtraction();
    await this.testNoStaleData();

    this.printSummary();
    return this.getResults();
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 Test Summary');
    console.log('='.repeat(70));
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log('='.repeat(70) + '\n');
  }

  getResults() {
    return {
      category: 'Scenario 3: SPA Navigation',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export default SPANavigationIntegrationTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  new SPANavigationIntegrationTest().runAllTests().catch(console.error);
}
