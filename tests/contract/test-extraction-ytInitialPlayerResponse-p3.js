/**
 * Contract Test: ytInitialPlayerResponse Priority 3 Extraction
 * 
 * Task: T008 - Contract test for Priority 3 field extraction
 * Phase: 2 (Contract Tests - TDD)
 * Expected Result: TEST MUST FAIL (extraction method not yet implemented)
 * 
 * Tests Priority 3 extraction from ytInitialPlayerResponse:
 * - tags, category, viewCount (all optional - can be null)
 * - Performance target: < 1000ms total
 * - Uses validated JSON paths from Phase 0 R004
 * - Tests edge cases: live streams, age-restricted videos, missing fields
 */

// Setup JSDOM for YouTubeExtractor import
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;

import { PRIORITY_3_FIELDS, PERFORMANCE_TARGETS } from '../../services/ExtractionPriority.js';
import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };
import liveStreamFixture from '../fixtures/ytInitialPlayerResponse-live-stream.json' with { type: 'json' };
import minimalMetadataFixture from '../fixtures/ytInitialPlayerResponse-minimal-metadata.json' with { type: 'json' };

class Priority3ExtractionContractTest {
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

  // Test 1: Extract Priority 3 fields when all present
  async testPriority3Extraction() {
    await this.runTest('Priority 3 extraction (tags, category, viewCount)', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      // THIS WILL FAIL - extractPriority3 method not yet implemented
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority3FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      // Validate Priority 3 fields exist (or are null)
      this.assert(
        'tags' in metadata,
        'Missing field: tags'
      );
      this.assert(
        'category' in metadata,
        'Missing field: category'
      );
      this.assert(
        'viewCount' in metadata,
        'Missing field: viewCount'
      );
      
      // For standard video, these should be populated
      this.assert(
        Array.isArray(metadata.tags) && metadata.tags.length > 0,
        'tags should be non-empty array for standard video'
      );
      this.assert(
        metadata.category !== null,
        'category should be present for standard video'
      );
      this.assert(
        typeof metadata.viewCount === 'number' && metadata.viewCount >= 0,
        'viewCount should be non-negative number for standard video'
      );
    });
  }

  // Test 2: Handle missing tags gracefully (should be null, not crash)
  async testMissingTags() {
    await this.runTest('Handle missing tags (null allowed)', async () => {
      const fixtureNoTags = { ...standardVideoFixture };
      delete fixtureNoTags.videoDetails.keywords;
      
      const videoId = fixtureNoTags.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority3FromPlayerResponse(
        fixtureNoTags,
        videoId
      );
      
      // Missing tags should be null or empty array, not crash
      this.assert(
        metadata.tags === null || (Array.isArray(metadata.tags) && metadata.tags.length === 0),
        `tags should be null or empty array when missing, got: ${metadata.tags}`
      );
    });
  }

  // Test 3: Handle missing category gracefully
  async testMissingCategory() {
    await this.runTest('Handle missing category (null allowed)', async () => {
      const fixtureNoCategory = { ...minimalMetadataFixture };
      // Minimal metadata fixture should have missing category
      
      const videoId = fixtureNoCategory.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority3FromPlayerResponse(
        fixtureNoCategory,
        videoId
      );
      
      // Missing category should be null, not crash
      this.assert(
        metadata.category === null || metadata.category === undefined,
        `category should be null when missing, got: ${metadata.category}`
      );
    });
  }

  // Test 4: Handle missing viewCount (live streams may not have viewCount)
  async testMissingViewCount() {
    await this.runTest('Handle missing viewCount (null allowed)', async () => {
      const fixtureNoViews = { ...liveStreamFixture };
      // Live streams may not have viewCount
      
      const videoId = fixtureNoViews.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority3FromPlayerResponse(
        fixtureNoViews,
        videoId
      );
      
      // Missing viewCount should be null or 0, not crash
      this.assert(
        metadata.viewCount === null || metadata.viewCount === 0,
        `viewCount should be null or 0 when missing, got: ${metadata.viewCount}`
      );
    });
  }

  // Test 5: Performance validation (total extraction < 1000ms)
  async testTotalPerformance() {
    await this.runTest('Total Priority 1+2+3 performance < 1000ms', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const startTime = performance.now();
      
      // Extract all priorities sequentially
      await extractor.extractPriority1FromPlayerResponse(standardVideoFixture, videoId);
      await extractor.extractPriority2FromPlayerResponse(standardVideoFixture, videoId);
      await extractor.extractPriority3FromPlayerResponse(standardVideoFixture, videoId);
      
      const duration = performance.now() - startTime;
      
      this.assert(
        duration < PERFORMANCE_TARGETS.PRIORITY_3,
        `Total extraction took ${Math.round(duration)}ms, exceeds ${PERFORMANCE_TARGETS.PRIORITY_3}ms target`
      );
    });
  }

  // Test 6: Validate tags are array of strings
  async testTagsFormat() {
    await this.runTest('Tags are array of strings', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority3FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      if (metadata.tags !== null) {
        this.assert(
          Array.isArray(metadata.tags),
          `tags should be array, got: ${typeof metadata.tags}`
        );
        
        // Validate all elements are strings
        const allStrings = metadata.tags.every(tag => typeof tag === 'string');
        this.assert(
          allStrings,
          'All tags should be strings'
        );
      }
    });
  }

  // Test 7: Validate viewCount is number (if present)
  async testViewCountFormat() {
    await this.runTest('viewCount is number when present', async () => {
      const videoId = standardVideoFixture.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority3FromPlayerResponse(
        standardVideoFixture,
        videoId
      );
      
      if (metadata.viewCount !== null) {
        this.assert(
          typeof metadata.viewCount === 'number',
          `viewCount should be number, got: ${typeof metadata.viewCount}`
        );
        
        this.assert(
          metadata.viewCount >= 0,
          `viewCount should be non-negative, got: ${metadata.viewCount}`
        );
      }
    });
  }

  // Test 8: All Priority 3 fields optional (extraction succeeds even if all missing)
  async testAllFieldsOptional() {
    await this.runTest('Extraction succeeds even if all Priority 3 fields missing', async () => {
      const fixtureMinimal = { ...minimalMetadataFixture };
      
      const videoId = fixtureMinimal.videoDetails.videoId;
      
      const extractor = new YouTubeExtractor();
      
      const metadata = await extractor.extractPriority3FromPlayerResponse(
        fixtureMinimal,
        videoId
      );
      
      // Extraction should NOT return null (Priority 3 is optional)
      this.assert(
        metadata !== null,
        'Priority 3 extraction should not fail when fields missing (fields are optional)'
      );
      
      // All fields should be present in object, but can be null
      this.assert('tags' in metadata, 'tags field missing from metadata');
      this.assert('category' in metadata, 'category field missing from metadata');
      this.assert('viewCount' in metadata, 'viewCount field missing from metadata');
    });
  }

  async runAllTests() {
    console.log('\n🧪 Priority 3 Extraction Contract Tests (T008)');
    console.log('================================================');
    console.log('⚠️  EXPECTED RESULT: ALL TESTS SHOULD FAIL');
    console.log('    (extraction method not yet implemented)\n');

    await this.testPriority3Extraction();
    await this.testMissingTags();
    await this.testMissingCategory();
    await this.testMissingViewCount();
    await this.testTotalPerformance();
    await this.testTagsFormat();
    await this.testViewCountFormat();
    await this.testAllFieldsOptional();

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
      console.log('⚠️  EXPECTED BEHAVIOR: Tests should fail until Phase 3 T017 implements extractPriority3FromPlayerResponse()');
    }
  }
}

export default Priority3ExtractionContractTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new Priority3ExtractionContractTest();
  suite.runAllTests().catch(console.error);
}
