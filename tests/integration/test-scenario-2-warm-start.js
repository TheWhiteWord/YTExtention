/**
 * Integration Test: Scenario 2 - Cached Extraction (Warm Start)
 * 
 * Task: T034 - Validate cached extraction reuse on subsequent opens
 * Scenario: From quickstart.md Scenario 2
 * 
 * Tests:
 * - Cache reuse on second side panel open
 * - Cache lookup < 10ms
 * - Checkpoint 1 validates cached video ID
 * - No re-extraction on cache hit
 * - All priorities complete instantly (cached)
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
import { validateCachedVideoId } from '../../services/ValidationCheckpoints.js';
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };

class WarmStartIntegrationTest {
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

  // Helper: Setup mock YouTube environment
  setupMockEnvironment() {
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
  }

  // Test 1: First extraction populates cache
  async testFirstExtractionCaches() {
    await this.runTest('First extraction populates cache', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      extractor.clearCache(); // Start clean

      const metadata = await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      this.assert(metadata !== null, 'First extraction should succeed');
      this.assert(metadata.youtubeId === 'dQw4w9WgXcQ', 'Should have correct video ID');

      // Verify cache was populated
      const cached = extractor.getCache('dQw4w9WgXcQ');
      this.assert(cached !== null, 'Cache should be populated after first extraction');
    });
  }

  // Test 2: Second extraction uses cache (< 10ms)
  async testCacheHitPerformance() {
    await this.runTest('Second extraction uses cache < 10ms', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      
      // First extraction (populate cache)
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      // Second extraction (should hit cache)
      const startTime = performance.now();
      const metadata = await extractor.extractVideoMetadata('dQw4w9WgXcQ');
      const duration = performance.now() - startTime;

      this.assert(metadata !== null, 'Second extraction should succeed');
      this.assert(
        duration < 10,
        `Cache lookup took ${Math.round(duration)}ms, exceeds 10ms target`
      );
    });
  }

  // Test 3: Checkpoint 1 validates cached video ID
  async testCheckpoint1Validation() {
    await this.runTest('Checkpoint 1 validates cached video ID', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      
      // First extraction
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      // Get cached data
      const cached = extractor.getCache('dQw4w9WgXcQ');
      this.assert(cached !== null, 'Cache should exist');

      // Validate with Checkpoint 1
      const currentVideoId = 'dQw4w9WgXcQ';
      const isValid = validateCachedVideoId(cached, currentVideoId);

      this.assert(
        isValid,
        'Checkpoint 1 should validate matching video IDs'
      );
    });
  }

  // Test 4: Checkpoint 1 detects video ID mismatch
  async testCheckpoint1Mismatch() {
    await this.runTest('Checkpoint 1 detects video ID mismatch', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      
      // First extraction for video A
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      // Get cached data for video A
      const cached = extractor.getCache('dQw4w9WgXcQ');
      this.assert(cached !== null, 'Cache should exist for video A');

      // Validate against different video ID
      const differentVideoId = 'DIFFERENT123';
      const isValid = validateCachedVideoId(cached, differentVideoId);

      this.assert(
        !isValid,
        'Checkpoint 1 should detect video ID mismatch'
      );
    });
  }

  // Test 5: Cache contains complete metadata
  async testCacheCompleteness() {
    await this.runTest('Cache contains all extracted fields', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      
      // Extract metadata (all 3 priorities)
      const metadata = await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      // Get cached data
      const cached = extractor.getCache('dQw4w9WgXcQ');
      this.assert(cached !== null, 'Cache should exist');

      // Verify cached data has all fields
      this.assert(cached.metadata, 'Cache should have metadata object');
      this.assert(cached.metadata.youtubeId === 'dQw4w9WgXcQ', 'Cache should have video ID');
      this.assert(cached.metadata.title, 'Cache should have title');
      this.assert(cached.metadata.channelTitle, 'Cache should have channel');
      this.assert(cached.metadata.description !== undefined, 'Cache should have description');
    });
  }

  // Test 6: Cache tracks extraction progress
  async testExtractionProgress() {
    await this.runTest('Cache tracks extraction progress flags', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      
      // Extract with all priorities
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      const cached = extractor.getCache('dQw4w9WgXcQ');
      this.assert(cached !== null, 'Cache should exist');

      // Verify extraction progress flags
      this.assert(
        cached.extractionProgress,
        'Cache should track extraction progress'
      );
      this.assert(
        cached.extractionProgress.visibleFieldsComplete === true,
        'Priority 1 should be complete'
      );
      this.assert(
        cached.extractionProgress.hiddenFieldsComplete === true,
        'Priority 2 should be complete'
      );
      this.assert(
        cached.extractionProgress.backgroundFieldsComplete === true,
        'Priority 3 should be complete'
      );
    });
  }

  // Test 7: No re-extraction on cache hit
  async testNoReExtraction() {
    await this.runTest('No re-extraction when cache hit', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      
      // First extraction
      let extractionCount = 0;
      const originalExtract = extractor.extractPriority1FromPlayerResponse;
      if (originalExtract) {
        extractor.extractPriority1FromPlayerResponse = function(...args) {
          extractionCount++;
          return originalExtract.apply(this, args);
        };
      }

      await extractor.extractVideoMetadata('dQw4w9WgXcQ');
      const firstCount = extractionCount;

      // Second extraction (should use cache)
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');
      const secondCount = extractionCount;

      this.assert(
        secondCount === firstCount,
        'Should not re-extract when cache is valid'
      );
    });
  }

  // Test 8: Cache age validation
  async testCacheAgeValidation() {
    await this.runTest('Cache respects age limit (5 minutes)', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      
      // Extract and cache
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      const cached = extractor.getCache('dQw4w9WgXcQ');
      this.assert(cached !== null, 'Cache should exist');

      // Verify cache has timestamp
      this.assert(
        cached.timestamp,
        'Cache should have timestamp'
      );

      // Check cache is fresh (< 5 minutes old)
      const age = Date.now() - cached.timestamp;
      const fiveMinutes = 5 * 60 * 1000;

      this.assert(
        age < fiveMinutes,
        'Fresh cache should be valid'
      );
    });
  }

  // Test 9: Instant all-priorities availability
  async testInstantAvailability() {
    await this.runTest('All priorities available instantly from cache', async () => {
      this.setupMockEnvironment();

      const extractor = new YouTubeExtractor();
      
      // First extraction (all priorities)
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');

      // Second extraction - track callback timing
      let allCallbacksInvoked = false;
      let p1Invoked = false, p2Invoked = false, p3Invoked = false;

      await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
        onPriority1Complete: () => { p1Invoked = true; },
        onPriority2Complete: () => { p2Invoked = true; },
        onPriority3Complete: () => { p3Invoked = true; }
      });

      allCallbacksInvoked = p1Invoked && p2Invoked && p3Invoked;

      this.assert(
        allCallbacksInvoked,
        'All priority callbacks should be invoked even with cache'
      );
    });
  }

  // Run all tests
  async runAllTests() {
    console.log('\n🧪 Scenario 2: Warm Start Integration Test');
    console.log('='.repeat(70));
    console.log('📋 Testing cached extraction reuse\n');

    await this.testFirstExtractionCaches();
    await this.testCacheHitPerformance();
    await this.testCheckpoint1Validation();
    await this.testCheckpoint1Mismatch();
    await this.testCacheCompleteness();
    await this.testExtractionProgress();
    await this.testNoReExtraction();
    await this.testCacheAgeValidation();
    await this.testInstantAvailability();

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
    console.log('='.repeat(70) + '\n');
  }

  getResults() {
    const totalTests = this.passed + this.failed;
    const successRate = totalTests > 0 ? this.passed / totalTests : 0;
    
    return {
      category: 'Scenario 2: Warm Start',
      total: totalTests,
      passed: this.passed,
      failed: this.failed,
      duration: Date.now() - this.startTime,
      successRate: successRate,
      results: this.results
    };
  }
}

// Export for test runner
export default WarmStartIntegrationTest;

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new WarmStartIntegrationTest();
  suite.runAllTests().catch(console.error);
}
