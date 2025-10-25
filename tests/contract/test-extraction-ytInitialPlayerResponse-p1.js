/**
 * Contract Test: ytInitialPlayerResponse Priority 1 Extraction
 * 
 * Task: T006 - Contract test for Priority 1 field extraction
 * Phase: 2 (Contract Tests - TDD)
 * Expected Result: TEST MUST FAIL (extraction method not yet implemented)
 * 
 * Tests Priority 1 extraction from ytInitialPlayerResponse:
 * - youtubeId, title, channelTitle, thumbnailUrl
 * - Performance target: < 100ms
 * - Checkpoint 2 validation (video ID match after extraction)
 * - Uses validated JSON paths from Phase 0 R002
 */

// Setup JSDOM for YouTubeExtractor import
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;

import { PRIORITY_1_FIELDS, PERFORMANCE_TARGETS } from '../../services/ExtractionPriority.js';
import { validateExtractedVideoId } from '../../services/ValidationCheckpoints.js';
import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';

// Import test fixtures (Phase 0 R008)
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };
import liveStreamFixture from '../fixtures/ytInitialPlayerResponse-live-stream.json' with { type: 'json' };
import shortVideoFixture from '../fixtures/ytInitialPlayerResponse-short-video.json' with { type: 'json' };

class Priority1ExtractionContractTest {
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

  // Helper: Assert condition
  assert(condition, message) {
    if (!condition) {
      throw new Error(message);
    }
  }

  // Helper: Assert field exists and is non-empty
  assertFieldValid(metadata, fieldName, expectedValue = null) {
    this.assert(
      fieldName in metadata,
      `Missing field: ${fieldName}`
    );
    
    const value = metadata[fieldName];
    
    this.assert(
      value !== null && value !== undefined && value !== '',
      `Field ${fieldName} is empty or null`
    );
    
    if (expectedValue !== null) {
      this.assert(
        value === expectedValue,
        `Field ${fieldName}: expected "${expectedValue}", got "${value}"`
      );
    }
  }

  // Test 1: Extract Priority 1 fields from standard video
  async testStandardVideoExtraction() {
    await this.runTest('Priority 1 extraction from standard video', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      // THIS WILL FAIL - extractPriority1 method not yet implemented
      // Phase 3 T015 will implement this method
      
      const extractor = new YouTubeExtractor();
      
      // Mock the ytInitialPlayerResponse data
      const mockData = standardVideoFixture;
      
      // Call extraction method (will fail - not implemented yet)
      const metadata = await extractor.extractPriority1FromPlayerResponse(mockData, videoId);
      
      // Validate Priority 1 fields exist
      this.assertFieldValid(metadata, 'youtubeId', videoId);
      this.assertFieldValid(metadata, 'title');
      this.assertFieldValid(metadata, 'channelTitle');
      this.assertFieldValid(metadata, 'thumbnailUrl');
      
      // Validate no extra fields from Priority 2 or 3
      const hasOnlyPriority1 = Object.keys(metadata).every(key => 
        PRIORITY_1_FIELDS.includes(key) || key === 'extractionMethod'
      );
      this.assert(hasOnlyPriority1, 'Extracted more fields than Priority 1');
    });
  }

  // Test 2: Validate Checkpoint 2 (video ID verification)
  async testCheckpoint2Validation() {
    await this.runTest('Checkpoint 2: Video ID verification after Priority 1', async () => {
      const expectedVideoId = standardVideoFixture.videoDetails.videoId;
      
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority1FromPlayerResponse(
        standardVideoFixture, 
        expectedVideoId
      );
      
      // Use Checkpoint 2 validator from ValidationCheckpoints.js
      const isValid = validateExtractedVideoId(metadata, expectedVideoId);
      
      this.assert(
        isValid,
        `Checkpoint 2 failed: extracted videoId "${metadata?.youtubeId}" does not match expected "${expectedVideoId}"`
      );
    });
  }

  // Test 3: Detect video ID mismatch (Checkpoint 2 failure scenario)
  async testCheckpoint2Mismatch() {
    await this.runTest('Checkpoint 2: Detect video ID mismatch', async () => {
      const actualVideoId = standardVideoFixture.videoDetails.videoId;
      const wrongVideoId = 'WRONG123456'; // Different video ID
      
      
      const extractor = new YouTubeExtractor();
      
      // Extract with wrong expected ID
      const metadata = await extractor.extractPriority1FromPlayerResponse(
        standardVideoFixture,
        wrongVideoId
      );
      
      // Metadata should be null (extraction aborted due to mismatch)
      this.assert(
        metadata === null,
        'Checkpoint 2 should abort extraction when video ID mismatches'
      );
    });
  }

  // Test 4: Performance validation (< 100ms target)
  async testPerformanceTarget() {
    await this.runTest('Priority 1 performance < 100ms', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      
      const extractor = new YouTubeExtractor();
      
      const startTime = performance.now();
      await extractor.extractPriority1FromPlayerResponse(standardVideoFixture, videoId);
      const duration = performance.now() - startTime;
      
      this.assert(
        duration < PERFORMANCE_TARGETS.PRIORITY_1,
        `Priority 1 extraction took ${Math.round(duration)}ms, exceeds ${PERFORMANCE_TARGETS.PRIORITY_1}ms target`
      );
    });
  }

  // Test 5: Thumbnail URL validation (must contain video ID)
  async testThumbnailContainsVideoId() {
    await this.runTest('Thumbnail URL contains video ID', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority1FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      this.assert(
        metadata.thumbnailUrl.includes(videoId),
        `Thumbnail URL "${metadata.thumbnailUrl}" does not contain video ID "${videoId}"`
      );
    });
  }

  // Test 6: Extract from live stream fixture
  async testLiveStreamExtraction() {
    await this.runTest('Priority 1 extraction from live stream', async () => {
      const videoId = liveStreamFixture.videoDetails.videoId;
      
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority1FromPlayerResponse(
        liveStreamFixture,
        videoId
      );
      
      // Live streams should still have Priority 1 fields
      this.assertFieldValid(metadata, 'youtubeId', videoId);
      this.assertFieldValid(metadata, 'title');
      this.assertFieldValid(metadata, 'channelTitle');
      this.assertFieldValid(metadata, 'thumbnailUrl');
    });
  }

  // Test 7: Extract from short video fixture
  async testShortVideoExtraction() {
    await this.runTest('Priority 1 extraction from YouTube Short', async () => {
      const videoId = shortVideoFixture.videoDetails.videoId;
      
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority1FromPlayerResponse(
        shortVideoFixture,
        videoId
      );
      
      // Shorts should have same Priority 1 fields
      this.assertFieldValid(metadata, 'youtubeId', videoId);
      this.assertFieldValid(metadata, 'title');
      this.assertFieldValid(metadata, 'channelTitle');
      this.assertFieldValid(metadata, 'thumbnailUrl');
    });
  }

  // Test 8: Handle missing critical field (should fail extraction)
  async testMissingCriticalField() {
    await this.runTest('Reject extraction when critical field missing', async () => {
      // Deep copy to avoid mutating shared fixture
      const corruptFixture = JSON.parse(JSON.stringify(standardVideoFixture));
      delete corruptFixture.videoDetails.title; // Remove critical field
      
      const videoId = corruptFixture.videoDetails.videoId;
      
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority1FromPlayerResponse(
        corruptFixture,
        videoId
      );
      
      // Should return null when critical field missing
      this.assert(
        metadata === null,
        'Extraction should fail when critical Priority 1 field missing'
      );
    });
  }

  // Test 9: Validate extraction method field
  async testExtractionMethodField() {
    await this.runTest('extractionMethod set to "ytInitialPlayerResponse"', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority1FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      this.assert(
        metadata.extractionMethod === 'ytInitialPlayerResponse',
        `extractionMethod should be "ytInitialPlayerResponse", got "${metadata.extractionMethod}"`
      );
    });
  }

  // Run all tests
  async runAllTests() {
    console.log('\n🧪 Priority 1 Extraction Contract Tests (T006)');
    console.log('================================================');
    console.log('⚠️  EXPECTED RESULT: ALL TESTS SHOULD FAIL');
    console.log('    (extraction method not yet implemented)\n');

    await this.testStandardVideoExtraction();
    await this.testCheckpoint2Validation();
    await this.testCheckpoint2Mismatch();
    await this.testPerformanceTarget();
    await this.testThumbnailContainsVideoId();
    await this.testLiveStreamExtraction();
    await this.testShortVideoExtraction();
    await this.testMissingCriticalField();
    await this.testExtractionMethodField();

    this.printSummary();
  }

  printSummary() {
    const duration = Date.now() - this.startTime;
    console.log('\n================================================');
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`⏱️  Duration: ${duration}ms`);
    console.log('================================================\n');

    if (this.failed > 0) {
      console.log('⚠️  EXPECTED BEHAVIOR: Tests should fail until Phase 3 T015 implements extractPriority1FromPlayerResponse()');
    }
  }
}

// Export for test runner
export default Priority1ExtractionContractTest;

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new Priority1ExtractionContractTest();
  suite.runAllTests().catch(console.error);
}
