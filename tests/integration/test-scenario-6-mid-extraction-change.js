/**
 * Integration Test: Scenario 6 - Mid-Extraction Video Change (Checkpoint 2)
 * 
 * Task: T037 - Validate Checkpoint 2 abort logic during extraction
 * Scenario: From quickstart.md Scenario 6
 * 
 * Tests:
 * - Checkpoint 2 detects video change during extraction
 * - Extraction aborted when video ID mismatches
 * - Retry triggered after debounce
 * - Correct video data saved after retry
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
import { validateExtractedVideoId } from '../../services/ValidationCheckpoints.js';
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };
import liveStreamFixture from '../fixtures/ytInitialPlayerResponse-live-stream.json' with { type: 'json' };

class MidExtractionChangeTest {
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

  // Test 1: Checkpoint 2 detects mismatch
  async testCheckpoint2Detection() {
    await this.runTest('Checkpoint 2 detects video ID mismatch', async () => {
      const extractor = new YouTubeExtractor();
      
      // Extract with wrong expected video ID
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      const mockPlayer = { getPlayerResponse: () => standardVideoFixture };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayer : null;

      // Try to extract with different expected ID (simulates mid-extraction navigation)
      const metadata = await extractor.extractVideoMetadata('DIFFERENT123');
      
      // Extraction should return null due to mismatch
      this.assert(
        metadata === null,
        'Extraction should be aborted when video ID mismatches'
      );
    });
  }

  // Test 2: Extraction aborted on mismatch
  async testExtractionAbort() {
    await this.runTest('Extraction aborted when Checkpoint 2 fails', async () => {
      const extractor = new YouTubeExtractor();
      
      global.window.location = { href: 'https://www.youtube.com/watch?v=VIDEO_A', search: '?v=VIDEO_A' };
      const mockPlayer = { 
        getPlayerResponse: () => ({
          ...standardVideoFixture,
          videoDetails: { ...standardVideoFixture.videoDetails, videoId: 'VIDEO_B' }
        })
      };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayer : null;

      let priority2Called = false;
      let priority3Called = false;

      await extractor.extractVideoMetadata('VIDEO_A', {
        onPriority2Complete: () => { priority2Called = true; },
        onPriority3Complete: () => { priority3Called = true; }
      });

      // Priority 2 and 3 should not be called (extraction aborted)
      this.assert(
        !priority2Called,
        'Priority 2 callback should not be called after abort'
      );
      this.assert(
        !priority3Called,
        'Priority 3 callback should not be called after abort'
      );
    });
  }

  // Test 3: Retry after abort
  async testRetryAfterAbort() {
    await this.runTest('Retry extraction after abort', async () => {
      const extractor = new YouTubeExtractor();
      
      // First attempt - will fail
      global.window.location = { href: 'https://www.youtube.com/watch?v=VIDEO_A', search: '?v=VIDEO_A' };
      let mockPlayer = { 
        getPlayerResponse: () => ({
          ...standardVideoFixture,
          videoDetails: { ...standardVideoFixture.videoDetails, videoId: 'VIDEO_B' }
        })
      };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayer : null;

      const firstAttempt = await extractor.extractVideoMetadata('VIDEO_A');
      this.assert(firstAttempt === null, 'First attempt should fail');

      // Second attempt - will succeed
      global.window.location = { href: 'https://www.youtube.com/watch?v=VIDEO_B', search: '?v=VIDEO_B' };
      mockPlayer = { 
        getPlayerResponse: () => ({
          ...liveStreamFixture,
          videoDetails: { ...liveStreamFixture.videoDetails, videoId: 'VIDEO_B' }
        })
      };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayer : null;

      const secondAttempt = await extractor.extractVideoMetadata('VIDEO_B');
      this.assert(secondAttempt !== null, 'Retry should succeed');
      this.assert(secondAttempt.youtubeId === 'VIDEO_B', 'Should have correct video ID');
    });
  }

  // Test 4: Checkpoint validation utility
  async testCheckpointValidationUtility() {
    await this.runTest('Checkpoint validation utility works correctly', async () => {
      // Valid case
      const validMetadata = { youtubeId: 'dQw4w9WgXcQ' };
      const validResult = validateExtractedVideoId(validMetadata, 'dQw4w9WgXcQ');
      this.assert(validResult === true, 'Should validate matching IDs');

      // Invalid case
      const invalidResult = validateExtractedVideoId(validMetadata, 'DIFFERENT');
      this.assert(invalidResult === false, 'Should reject mismatched IDs');

      // Null metadata
      const nullResult = validateExtractedVideoId(null, 'dQw4w9WgXcQ');
      this.assert(nullResult === false, 'Should reject null metadata');
    });
  }

  async runAllTests() {
    console.log('\n🧪 Scenario 6: Mid-Extraction Change Integration Test');
    console.log('='.repeat(70));
    console.log('📋 Testing Checkpoint 2 abort logic\n');

    await this.testCheckpoint2Detection();
    await this.testExtractionAbort();
    await this.testRetryAfterAbort();
    await this.testCheckpointValidationUtility();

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
      category: 'Scenario 6: Mid-Extraction Change',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export default MidExtractionChangeTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  new MidExtractionChangeTest().runAllTests().catch(console.error);
}
