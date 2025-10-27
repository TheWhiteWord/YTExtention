/**
 * Contract Test: DOM Fallback Extraction
 * 
 * Task: T010 - Contract test for DOM fallback extraction
 * Phase: 2 (Contract Tests - TDD)
 * Expected Result: TEST MUST FAIL (DOM fallback not yet implemented)
 * 
 * Tests last-resort extraction from DOM selectors:
 * - Minimal metadata from visible DOM elements
 * - Description NOT extracted (FR-013 - causes pollution)
 * - extractionMethod: "DOM"
 * - Uses validated DOM selectors from Phase 0 R007
 */

// Setup JSDOM for YouTubeExtractor import
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;

import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';

class DOMExtractionContractTest {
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
    this.results.push({ testName, passed, message, timestamp: Date.now() });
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

  createMockDOM(videoId = 'dQw4w9WgXcQ') {
    return {
      querySelector: (selector) => {
        const elements = {
          'h1.ytd-watch-metadata yt-formatted-string': {
            textContent: 'Rick Astley - Never Gonna Give You Up'
          },
          'ytd-channel-name a': {
            textContent: '  Rick Astley  '  // Test trim()
          },
          'video': {
            poster: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            duration: 212
          }
        };
        return elements[selector] || null;
      }
    };
  }

  async testDOMExtraction() {
    await this.runTest('Extract minimal metadata from DOM', async () => {
      const videoId = 'dQw4w9WgXcQ';
      const mockDOM = this.createMockDOM(videoId);
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromDOM(videoId);
        this.assert(metadata !== null, 'DOM extraction should not return null');
        this.assert(metadata.youtubeId === videoId, 'youtubeId mismatch');
        this.assert(metadata.title && metadata.title.length > 0, 'title should be extracted');
      } finally {
        global.document = originalDocument;
      }
    });
  }

  async testDescriptionNotExtracted() {
    await this.runTest('Description NOT extracted from DOM (FR-013)', async () => {
      const videoId = 'dQw4w9WgXcQ';
      const mockDOM = this.createMockDOM(videoId);
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromDOM(videoId);
        this.assert(
          metadata.description === '',
          'Description should be empty string (not extracted from DOM per FR-013)'
        );
      } finally {
        global.document = originalDocument;
      }
    });
  }

  async testExtractionMethodField() {
    await this.runTest('extractionMethod set to "DOM"', async () => {
      const videoId = 'dQw4w9WgXcQ';
      const mockDOM = this.createMockDOM(videoId);
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromDOM(videoId);
        this.assert(
          metadata.extractionMethod === 'DOM',
          `extractionMethod should be "DOM", got: ${metadata.extractionMethod}`
        );
      } finally {
        global.document = originalDocument;
      }
    });
  }

  async testChannelTitleTrimmed() {
    await this.runTest('Channel title whitespace trimmed', async () => {
      const videoId = 'dQw4w9WgXcQ';
      const mockDOM = this.createMockDOM(videoId);
      
      const extractor = new YouTubeExtractor();
      
      const originalDocument = global.document;
      global.document = mockDOM;
      
      try {
        const metadata = await extractor.extractFromDOM(videoId);
        this.assert(
          metadata.channelTitle === 'Rick Astley',
          'Channel title should be trimmed'
        );
      } finally {
        global.document = originalDocument;
      }
    });
  }

  async runAllTests() {
    console.log('\n🧪 DOM Fallback Extraction Contract Tests (T010)');
    console.log('==================================================');
    console.log('⚠️  EXPECTED RESULT: ALL TESTS SHOULD FAIL');
    console.log('    (DOM fallback not yet implemented)\n');

    await this.testDOMExtraction();
    await this.testDescriptionNotExtracted();
    await this.testExtractionMethodField();
    await this.testChannelTitleTrimmed();

    this.printSummary();
  }

  printSummary() {
    const duration = Date.now() - this.startTime;
    console.log('\n==================================================');
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`⏱️  Duration: ${duration}ms`);
    console.log('==================================================\n');
    if (this.failed > 0) {
      console.log('⚠️  EXPECTED BEHAVIOR: Tests should fail until Phase 3 T019 implements extractFromDOM()');
    }
  }
}

export default DOMExtractionContractTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new DOMExtractionContractTest();
  suite.runAllTests().catch(console.error);
}
