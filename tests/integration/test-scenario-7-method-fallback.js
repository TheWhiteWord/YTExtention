/**
 * Integration Test: Scenario 7 - Extraction Method Fallback
 * 
 * Task: T038 - Validate extraction fallback chain
 * Scenario: From quickstart.md Scenario 7
 * 
 * Tests:
 * - Fallback to metaTags when ytInitialPlayerResponse unavailable
 * - Fallback to DOM when both ytInitialPlayerResponse and metaTags unavailable
 * - Partial metadata extraction in fallback modes
 * - extractionMethod field accuracy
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

class MethodFallbackIntegrationTest {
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

  // Test 1: Primary method (ytInitialPlayerResponse)
  async testPrimaryMethod() {
    await this.runTest('Primary method: ytInitialPlayerResponse', async () => {
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      
      const mockPlayer = {
        getPlayerResponse: () => ({
          videoDetails: {
            videoId: 'dQw4w9WgXcQ',
            title: 'Test Title',
            author: 'Test Channel',
            thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq.jpg' }] }
          }
        })
      };
      global.document.querySelector = (s) => s === '#movie_player' ? mockPlayer : null;

      const extractor = new YouTubeExtractor();
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');

      this.assert(metadata !== null, 'Should extract with primary method');
      this.assert(
        metadata.extractionMethod === 'ytInitialPlayerResponse',
        `Expected ytInitialPlayerResponse, got ${metadata.extractionMethod}`
      );
    });
  }

  // Test 2: Fallback to metaTags
  async testMetaTagsFallback() {
    await this.runTest('Fallback to metaTags when primary unavailable', async () => {
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      
      // No player available
      const metaTags = {
        'og:title': 'Meta Tag Title',
        'og:image': 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq.jpg',
        'og:description': 'Meta description'
      };
      
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return null; // No player
        const match = selector.match(/meta\[property="(.+?)"\]/);
        if (match && metaTags[match[1]]) {
          return { getAttribute: () => metaTags[match[1]] };
        }
        return null;
      };

      const extractor = new YouTubeExtractor();
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');

      this.assert(metadata !== null, 'Should extract with metaTags');
      this.assert(
        metadata.extractionMethod === 'metaTags',
        `Expected metaTags, got ${metadata.extractionMethod}`
      );
      this.assert(metadata.title === 'Meta Tag Title', 'Should use meta tag title');
    });
  }

  // Test 3: Fallback to DOM
  async testDOMFallback() {
    await this.runTest('Fallback to DOM when both primary and metaTags unavailable', async () => {
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      
      // No player, no meta tags
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return null;
        if (selector.includes('meta')) return null;
        if (selector.includes('h1.ytd-watch-metadata')) {
          return { textContent: 'DOM Title' };
        }
        if (selector.includes('ytd-channel-name')) {
          return { textContent: 'DOM Channel' };
        }
        return null;
      };

      const extractor = new YouTubeExtractor();
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');

      this.assert(metadata !== null, 'Should extract with DOM');
      this.assert(
        metadata.extractionMethod === 'DOM',
        `Expected DOM, got ${metadata.extractionMethod}`
      );
    });
  }

  // Test 4: Partial metadata in metaTags mode
  async testPartialMetadata() {
    await this.runTest('MetaTags mode returns partial metadata', async () => {
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      
      const metaTags = {
        'og:title': 'Title',
        'og:image': 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq.jpg'
      };
      
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return null;
        const match = selector.match(/meta\[property="(.+?)"\]/);
        if (match && metaTags[match[1]]) {
          return { getAttribute: () => metaTags[match[1]] };
        }
        return null;
      };

      const extractor = new YouTubeExtractor();
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');

      this.assert(metadata !== null, 'Should extract partial metadata');
      this.assert(metadata.title, 'Should have title');
      this.assert(metadata.thumbnailUrl, 'Should have thumbnail');
      
      // These fields unavailable in metaTags
      this.assert(!metadata.channelId, 'Channel ID should be unavailable');
      this.assert(!metadata.tags || metadata.tags.length === 0, 'Tags should be unavailable');
    });
  }

  // Test 5: DOM description limitation (FR-013)
  async testDOMDescriptionLimitation() {
    await this.runTest('DOM mode does not extract description (FR-013)', async () => {
      global.window.location = { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', search: '?v=dQw4w9WgXcQ' };
      
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return null;
        if (selector.includes('meta')) return null;
        if (selector.includes('h1.ytd-watch-metadata')) return { textContent: 'Title' };
        if (selector.includes('ytd-channel-name')) return { textContent: 'Channel' };
        return null;
      };

      const extractor = new YouTubeExtractor();
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');

      this.assert(metadata !== null, 'Should extract from DOM');
      this.assert(
        metadata.description === '' || metadata.description === undefined,
        'Description should NOT be extracted from DOM per FR-013'
      );
    });
  }

  async runAllTests() {
    console.log('\n🧪 Scenario 7: Method Fallback Integration Test');
    console.log('='.repeat(70));
    console.log('📋 Testing extraction fallback chain\n');

    await this.testPrimaryMethod();
    await this.testMetaTagsFallback();
    await this.testDOMFallback();
    await this.testPartialMetadata();
    await this.testDOMDescriptionLimitation();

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
      category: 'Scenario 7: Method Fallback',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export default MethodFallbackIntegrationTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  new MethodFallbackIntegrationTest().runAllTests().catch(console.error);
}
