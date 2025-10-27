/**
 * Contract Test: ytInitialPlayerResponse Priority 2 Extraction
 * 
 * Task: T007 - Contract test for Priority 2 field extraction
 * Phase: 2 (Contract Tests - TDD)
 * Expected Result: TEST MUST FAIL (extraction method not yet implemented)
 * 
 * Tests Priority 2 extraction from ytInitialPlayerResponse:
 * - description (MUST come from microformat.playerMicroformatRenderer.description.simpleText, NOT DOM)
 * - durationSeconds, publishedAt, channelId
 * - Performance target: < 500ms cumulative (Priority 1 + 2)
 * - Uses validated JSON paths from Phase 0 R003
 */

// Setup JSDOM for YouTubeExtractor import
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;

import { PRIORITY_2_FIELDS, PERFORMANCE_TARGETS } from '../../services/ExtractionPriority.js';
import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };
import liveStreamFixture from '../fixtures/ytInitialPlayerResponse-live-stream.json' with { type: 'json' };

class Priority2ExtractionContractTest {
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

  assertFieldValid(metadata, fieldName, expectedValue = null) {
    this.assert(
      fieldName in metadata,
      `Missing field: ${fieldName}`
    );
    
    const value = metadata[fieldName];
    
    // Priority 2 fields can be empty string (e.g., description) but not null/undefined
    this.assert(
      value !== null && value !== undefined,
      `Field ${fieldName} is null or undefined`
    );
    
    if (expectedValue !== null) {
      this.assert(
        value === expectedValue,
        `Field ${fieldName}: expected "${expectedValue}", got "${value}"`
      );
    }
  }

  // Test 1: Extract Priority 2 fields from standard video
  async testPriority2Extraction() {
    await this.runTest('Priority 2 extraction (description, duration, publishedAt, channelId)', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      // THIS WILL FAIL - extractPriority2 method not yet implemented
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority2FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      // Validate Priority 2 fields exist
      this.assertFieldValid(metadata, 'description');
      this.assertFieldValid(metadata, 'durationSeconds');
      this.assertFieldValid(metadata, 'publishedAt');
      this.assertFieldValid(metadata, 'channelId');
    });
  }

  // Test 2: Validate description source (MUST be from JSON, not DOM)
  async testDescriptionFromJSON() {
    await this.runTest('Description from microformat.playerMicroformatRenderer.description.simpleText', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority2FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      const expectedDescription = standardVideoFixture.microformat?.playerMicroformatRenderer?.description?.simpleText || '';
      
      // Description MUST match microformat (full text, not truncated DOM version)
      this.assert(
        metadata.description === expectedDescription,
        `Description does not match microformat source. Got length: ${metadata.description.length}, expected: ${expectedDescription.length}`
      );
      
      // Verify it's NOT using videoDetails.shortDescription (truncated)
      const shortDescription = standardVideoFixture.videoDetails?.shortDescription || '';
      if (shortDescription && metadata.description === shortDescription) {
        throw new Error('Description incorrectly using shortDescription instead of microformat');
      }
    });
  }

  // Test 3: Handle empty description gracefully
  async testEmptyDescription() {
    await this.runTest('Handle empty description (should be empty string, not null)', async () => {
      const fixtureNoDescription = { ...standardVideoFixture };
      delete fixtureNoDescription.microformat.playerMicroformatRenderer.description;
      
      const videoId = fixtureNoDescription.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority2FromPlayerResponse(
        fixtureNoDescription,
        videoId
      );
      
      // Empty description should be "" not null
      this.assert(
        metadata.description === '',
        `Empty description should be "", got: ${metadata.description}`
      );
    });
  }

  // Test 4: Duration validation (live streams = 0)
  async testLiveStreamDuration() {
    await this.runTest('Live stream duration = 0', async () => {
      const videoId = liveStreamFixture.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority2FromPlayerResponse(
        liveStreamFixture,
        videoId
      );
      
      // Live streams have lengthSeconds = "0"
      this.assert(
        metadata.durationSeconds === 0,
        `Live stream duration should be 0, got: ${metadata.durationSeconds}`
      );
    });
  }

  // Test 5: publishedAt format validation (ISO 8601 or YYYY-MM-DD)
  async testPublishedAtFormat() {
    await this.runTest('publishedAt in ISO 8601 format', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority2FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      // Validate ISO 8601 format (YYYY-MM-DD or YYYY-MM-DDTHH:MM:SS)
      const isoDateRegex = /^\d{4}-\d{2}-\d{2}(T|$)/;
      this.assert(
        isoDateRegex.test(metadata.publishedAt),
        `publishedAt not in ISO 8601 format: ${metadata.publishedAt}`
      );
    });
  }

  // Test 6: Performance validation (cumulative Priority 1 + 2 < 500ms)
  async testCumulativePerformance() {
    await this.runTest('Cumulative Priority 1+2 performance < 500ms', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const startTime = performance.now();
      
      // Extract Priority 1
      await extractor.extractPriority1FromPlayerResponse(standardVideoFixture, videoId);
      
      // Extract Priority 2
      await extractor.extractPriority2FromPlayerResponse(standardVideoFixture, videoId);
      
      const duration = performance.now() - startTime;
      
      this.assert(
        duration < PERFORMANCE_TARGETS.PRIORITY_2,
        `Cumulative Priority 1+2 took ${Math.round(duration)}ms, exceeds ${PERFORMANCE_TARGETS.PRIORITY_2}ms target`
      );
    });
  }

  // Test 7: channelId validation
  async testChannelIdPresent() {
    await this.runTest('channelId extracted correctly', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority2FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      const expectedChannelId = standardVideoFixture.videoDetails.channelId;
      this.assert(
        metadata.channelId === expectedChannelId,
        `channelId mismatch: expected "${expectedChannelId}", got "${metadata.channelId}"`
      );
    });
  }

  async runAllTests() {
    console.log('\n🧪 Priority 2 Extraction Contract Tests (T007)');
    console.log('================================================');
    console.log('⚠️  EXPECTED RESULT: ALL TESTS SHOULD FAIL');
    console.log('    (extraction method not yet implemented)\n');

    await this.testPriority2Extraction();
    await this.testDescriptionFromJSON();
    await this.testEmptyDescription();
    await this.testLiveStreamDuration();
    await this.testPublishedAtFormat();
    await this.testCumulativePerformance();
    await this.testChannelIdPresent();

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
      console.log('⚠️  EXPECTED BEHAVIOR: Tests should fail until Phase 3 T016 implements extractPriority2FromPlayerResponse()');
    }
  }
}

export default Priority2ExtractionContractTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new Priority2ExtractionContractTest();
  suite.runAllTests().catch(console.error);
}
