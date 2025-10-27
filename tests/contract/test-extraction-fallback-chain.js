/**
 * Contract Test: Extraction Method Fallback Chain
 * Task: T014 - Test fallback priority: ytInitialPlayerResponse → metaTags → DOM
 * Expected Result: TEST MUST FAIL (fallback chain not yet implemented)
 */

// Setup JSDOM for YouTubeExtractor import
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
});
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;
global.URLSearchParams = dom.window.URLSearchParams;

import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };

class ExtractionFallbackChainTest {
  constructor() { this.results = []; this.passed = 0; this.failed = 0; }
  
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
    if (passed) { this.passed++; console.log(`   ✅ ${testName}`); }
    else { this.failed++; console.log(`   ❌ ${testName}: ${message}`); }
  }
  
  assert(condition, message) { if (!condition) throw new Error(message); }

  async testPrimaryMethodFirst() {
    await this.runTest('Try ytInitialPlayerResponse first', async () => {
      // Set up mock YouTube page environment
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
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');
      
      this.assert(
        metadata.extractionMethod === 'ytInitialPlayerResponse',
        `Should use ytInitialPlayerResponse first, got: ${metadata.extractionMethod}`
      );
    });
  }

  async testFallbackToMetaTags() {
    await this.runTest('Fallback to metaTags when ytInitialPlayerResponse unavailable', async () => {
      // Set up mock YouTube page with meta tags
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };
      
      // Mock meta tags
      const metaTags = {
        'og:title': 'Test Video Title',
        'og:image': 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        'og:description': 'Test description',
        'og:site_name': 'YouTube'
      };
      
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return null; // No player
        
        // Match meta tag selectors
        const match = selector.match(/meta\[property="(.+?)"\]/);
        if (match && metaTags[match[1]]) {
          return { getAttribute: () => metaTags[match[1]] };
        }
        return null;
      };
      
      const extractor = new YouTubeExtractor();
      
      // Mock unavailable ytInitialPlayerResponse
      extractor.mockUnavailablePlayerResponse = true;
      
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');
      
      this.assert(
        metadata.extractionMethod === 'metaTags',
        `Should fallback to metaTags, got: ${metadata.extractionMethod}`
      );
    });
  }

  async testFallbackToDOM() {
    await this.runTest('Fallback to DOM when both ytInitialPlayerResponse and metaTags unavailable', async () => {
      // Set up mock YouTube page with DOM elements
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };
      
      // Mock DOM elements
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return null; // No player
        if (selector.includes('meta')) return null; // No meta tags
        if (selector.includes('h1.ytd-watch-metadata')) {
          return { textContent: 'DOM Title' };
        }
        if (selector.includes('ytd-channel-name a')) {
          return { textContent: 'DOM Channel' };
        }
        return null;
      };
      
      const extractor = new YouTubeExtractor();
      
      // Mock both unavailable
      extractor.mockUnavailablePlayerResponse = true;
      extractor.mockUnavailableMetaTags = true;
      
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');
      
      this.assert(
        metadata.extractionMethod === 'DOM',
        `Should fallback to DOM, got: ${metadata.extractionMethod}`
      );
    });
  }

  async testBestMethodUsed() {
    await this.runTest('Use best available method', async () => {
      // Set up mock YouTube page environment
      global.window.location = {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        search: '?v=dQw4w9WgXcQ'
      };
      
      // Mock the player response (best method available)
      const mockPlayer = {
        getPlayerResponse: () => standardVideoFixture
      };
      global.document.querySelector = (selector) => {
        if (selector === '#movie_player') return mockPlayer;
        return null;
      };
      
      const extractor = new YouTubeExtractor();
      const metadata = await extractor.extractWithFallback('dQw4w9WgXcQ');
      
      const validMethods = ['ytInitialPlayerResponse', 'metaTags', 'DOM'];
      this.assert(
        validMethods.includes(metadata.extractionMethod),
        `Invalid extractionMethod: ${metadata.extractionMethod}`
      );
    });
  }

  async runAllTests() {
    console.log('\n🧪 Extraction Method Fallback Chain Tests (T014)');
    console.log('=================================================');
    console.log('⚠️  EXPECTED RESULT: ALL TESTS SHOULD FAIL\n');

    await this.testPrimaryMethodFirst();
    await this.testFallbackToMetaTags();
    await this.testFallbackToDOM();
    await this.testBestMethodUsed();

    console.log(`\n✅ Passed: ${this.passed} | ❌ Failed: ${this.failed}\n`);
  }
}

export default ExtractionFallbackChainTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  new ExtractionFallbackChainTest().runAllTests().catch(console.error);
}
