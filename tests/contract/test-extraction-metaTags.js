/**
 * Contract Test: Meta Tags Fallback Extraction
 * 
 * Task: T009 - Contract test for meta tags fallback extraction
 * Phase: 2 (Contract Tests - TDD)
 * Expected Result: TEST MUST FAIL (fallback method not yet implemented)
 * 
 * Tests extraction from HTML meta tags when ytInitialPlayerResponse unavailable:
 * - Partial metadata from og:* and twitter:* meta tags
 * - channelId, tags, category should be null (unavailable in meta tags)
 * - extractionMethod: "metaTags"
 * - Uses validated fallback methods from Phase 0 R007
 */

// Setup JSDOM for YouTubeExtractor import
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;

import { PRIORITY_1_FIELDS } from '../../services/ExtractionPriority.js';
import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';

class MetaTagsExtractionContractTest {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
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
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);
    
    if (passed) {
      this.passed++;
      console.log(`   ✅ ${testName}`);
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

  // Mock DOM for testing (simulates YouTube page with meta tags)
  createMockDOM(videoId = 'dQw4w9WgXcQ') {
    return {
      querySelector: (selector) => {
        const metaTags = {
          'meta[property="og:title"]': { getAttribute: () => 'Rick Astley - Never Gonna Give You Up' },
          'meta[name="twitter:title"]': { getAttribute: () => 'Rick Astley - Never Gonna Give You Up' },
          'meta[property="og:description"]': { getAttribute: () => 'The official video for "Never Gonna Give You Up"...' },
          'meta[name="twitter:description"]': { getAttribute: () => 'The official video for "Never Gonna Give You Up"...' },
          'meta[property="og:image"]': { getAttribute: () => `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` },
          'meta[name="twitter:image"]': { getAttribute: () => `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` },
          'meta[property="og:site_name"]': { getAttribute: () => 'YouTube' },
          'meta[name="datePublished"]': { getAttribute: () => '2009-10-25' }
        };
        return metaTags[selector] || null;
      }
    };
  }

  // Test 1: Extract partial metadata from meta tags
  async testMetaTagsExtraction() {
    await this.runTest('Extract partial metadata from meta tags', async () => {
      const videoId = 'dQw4w9WgXcQ';
      const mockDOM = this.createMockDOM(videoId);
      
      // THIS WILL FAIL - extractFromMetaTags method not yet implemented
      const extractor = new YouTubeExtractor();
      
      // Mock document object
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromMetaTags(videoId);
        
        // Validate basic fields present
        this.assert(metadata !== null, 'Meta tags extraction should not return null');
        this.assert(metadata.youtubeId === videoId, 'youtubeId mismatch');
        this.assert(metadata.title && metadata.title.length > 0, 'title should be extracted');
        this.assert(metadata.thumbnailUrl && metadata.thumbnailUrl.includes(videoId), 'thumbnailUrl should contain videoId');
      } finally {
        global.document = originalDocument;
      }
    });
  }

  // Test 2: Validate extractionMethod field
  async testExtractionMethodField() {
    await this.runTest('extractionMethod set to "metaTags"', async () => {
      const videoId = 'dQw4w9WgXcQ';
      const mockDOM = this.createMockDOM(videoId);
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromMetaTags(videoId);
        
        this.assert(
          metadata.extractionMethod === 'metaTags',
          `extractionMethod should be "metaTags", got: ${metadata.extractionMethod}`
        );
      } finally {
        global.document = originalDocument;
      }
    });
  }

  // Test 3: Validate unavailable fields are null
  async testUnavailableFieldsNull() {
    await this.runTest('channelId, tags, category are null (unavailable in meta tags)', async () => {
      const videoId = 'dQw4w9WgXcQ';
      const mockDOM = this.createMockDOM(videoId);
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromMetaTags(videoId);
        
        // These fields are NOT available in meta tags
        this.assert(
          metadata.channelId === null || metadata.channelId === undefined,
          'channelId should be null (unavailable in meta tags)'
        );
        this.assert(
          metadata.tags === null || metadata.tags === undefined,
          'tags should be null (unavailable in meta tags)'
        );
        this.assert(
          metadata.category === null || metadata.category === undefined,
          'category should be null (unavailable in meta tags)'
        );
        this.assert(
          metadata.viewCount === null || metadata.viewCount === undefined,
          'viewCount should be null (unavailable in meta tags)'
        );
      } finally {
        global.document = originalDocument;
      }
    });
  }

  // Test 4: Handle missing meta tags gracefully
  async testMissingMetaTags() {
    await this.runTest('Handle missing meta tags with fallback values', async () => {
      const videoId = 'dQw4w9WgXcQ';
      
      // Empty mock DOM (no meta tags)
      const emptyDOM = {
        querySelector: () => null
      };
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = emptyDOM;
      
      try {
        const metadata = await extractor.extractFromMetaTags(videoId);
        
        // Should NOT return null (fallback to default values)
        this.assert(
          metadata !== null,
          'Meta tags extraction should return fallback values, not null'
        );
        
        // Should have fallback title
        this.assert(
          metadata.title === 'Unknown Title' || metadata.title.length > 0,
          'Should have fallback title'
        );
        
        // Should have fallback thumbnail
        this.assert(
          metadata.thumbnailUrl && metadata.thumbnailUrl.includes(videoId),
          'Should have fallback thumbnail URL'
        );
      } finally {
        global.document = originalDocument;
      }
    });
  }

  // Test 5: Validate og:* tags take priority over twitter:* tags
  async testMetaTagPriority() {
    await this.runTest('og:* tags take priority over twitter:* tags', async () => {
      const videoId = 'dQw4w9WgXcQ';
      const ogTitle = 'Title from OpenGraph';
      const twitterTitle = 'Title from Twitter';
      
      const mockDOM = {
        querySelector: (selector) => {
          if (selector === 'meta[property="og:title"]') {
            return { getAttribute: () => ogTitle };
          }
          if (selector === 'meta[name="twitter:title"]') {
            return { getAttribute: () => twitterTitle };
          }
          return null;
        }
      };
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromMetaTags(videoId);
        
        // Should prefer og:title over twitter:title
        this.assert(
          metadata.title === ogTitle,
          `Should prefer og:title ("${ogTitle}"), got: "${metadata.title}"`
        );
      } finally {
        global.document = originalDocument;
      }
    });
  }

  // Test 6: Validate description can be empty string
  async testEmptyDescription() {
    await this.runTest('Empty description allowed (not all videos have description in meta tags)', async () => {
      const videoId = 'dQw4w9WgXcQ';
      
      const mockDOM = {
        querySelector: (selector) => {
          // No description meta tags
          if (selector.includes('description')) {
            return null;
          }
          // Provide other required tags
          if (selector === 'meta[property="og:title"]') {
            return { getAttribute: () => 'Test Video' };
          }
          return null;
        }
      };
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromMetaTags(videoId);
        
        // Empty description should be "", not null
        this.assert(
          metadata.description === '',
          `Empty description should be "", got: ${metadata.description}`
        );
      } finally {
        global.document = originalDocument;
      }
    });
  }

  async runAllTests() {
    console.log('\n🧪 Meta Tags Fallback Extraction Contract Tests (T009)');
    console.log('========================================================');
    console.log('⚠️  EXPECTED RESULT: ALL TESTS SHOULD FAIL');
    console.log('    (fallback method not yet implemented)\n');

    await this.testMetaTagsExtraction();
    await this.testExtractionMethodField();
    await this.testUnavailableFieldsNull();
    await this.testMissingMetaTags();
    await this.testMetaTagPriority();
    await this.testEmptyDescription();

    this.printSummary();
  }

  printSummary() {
    const duration = Date.now() - this.startTime;
    console.log('\n========================================================');
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`⏱️  Duration: ${duration}ms`);
    console.log('========================================================\n');

    if (this.failed > 0) {
      console.log('⚠️  EXPECTED BEHAVIOR: Tests should fail until Phase 3 T018 implements extractFromMetaTags()');
    }
  }
}

export default MetaTagsExtractionContractTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new MetaTagsExtractionContractTest();
  suite.runAllTests().catch(console.error);
}
