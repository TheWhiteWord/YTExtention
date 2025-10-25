/**
 * Contract Test: Priority Callback Invocation
 * Task: T013 - Test priority callback system
 * Expected Result: TEST MUST FAIL (callback system not yet implemented)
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

import { PRIORITY_1_FIELDS, PRIORITY_2_FIELDS, PRIORITY_3_FIELDS, PERFORMANCE_TARGETS } from '../../services/ExtractionPriority.js';
import { YouTubeExtractor } from '../../content-scripts/YouTubeExtractor.js';
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };

class PriorityCallbackTest {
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

  async testPriority1Callback() {
    await this.runTest('onPriority1Complete callback invoked with Priority 1 fields only', async () => {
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
      
      let callbackInvoked = false;
      let callbackMetadata = null;
      
      await extractor.extractVideoMetadata({
        onPriority1Complete: (metadata) => {
          callbackInvoked = true;
          callbackMetadata = metadata;
        }
      });
      
      this.assert(callbackInvoked, 'onPriority1Complete should be called');
      
      // Verify only Priority 1 fields present (plus extractionMethod metadata field)
      const actualFields = Object.keys(callbackMetadata).filter(key => 
        !['extractionMethod', 'extractedAt', 'canonicalUrl'].includes(key)
      );
      const hasOnlyP1 = actualFields.every(key => PRIORITY_1_FIELDS.includes(key));
      this.assert(hasOnlyP1, `Callback should contain only Priority 1 fields, got: ${actualFields.join(', ')}`);
    });
  }

  async testPriority2Callback() {
    await this.runTest('onPriority2Complete callback invoked with Priority 1+2 fields', async () => {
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
      
      let callbackInvoked = false;
      let callbackMetadata = null;
      
      await extractor.extractVideoMetadata({
        onPriority2Complete: (metadata) => {
          callbackInvoked = true;
          callbackMetadata = metadata;
        }
      });
      
      this.assert(callbackInvoked, 'onPriority2Complete should be called');
      
      // Verify Priority 1 AND Priority 2 fields present
      const hasP1AndP2 = PRIORITY_1_FIELDS.every(field => field in callbackMetadata) &&
                         PRIORITY_2_FIELDS.every(field => field in callbackMetadata);
      this.assert(hasP1AndP2, `Callback should contain Priority 1+2 fields. Missing: ${
        [...PRIORITY_1_FIELDS, ...PRIORITY_2_FIELDS].filter(f => !(f in callbackMetadata)).join(', ')
      }`);
    });
  }

  async testCallbackTiming() {
    await this.runTest('Priority 1 callback fires within 100ms', async () => {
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
      
      const startTime = performance.now();
      let callbackTime = 0;
      
      await extractor.extractVideoMetadata({
        onPriority1Complete: () => {
          callbackTime = performance.now() - startTime;
        }
      });
      
      this.assert(
        callbackTime > 0 && callbackTime < PERFORMANCE_TARGETS.PRIORITY_1,
        `Priority 1 callback fired at ${Math.round(callbackTime)}ms, exceeds ${PERFORMANCE_TARGETS.PRIORITY_1}ms`
      );
    });
  }

  async runAllTests() {
    console.log('\n🧪 Priority Callback Invocation Tests (T013)');
    console.log('============================================');
    console.log('⚠️  EXPECTED RESULT: ALL TESTS SHOULD FAIL\n');

    await this.testPriority1Callback();
    await this.testPriority2Callback();
    await this.testCallbackTiming();

    console.log(`\n✅ Passed: ${this.passed} | ❌ Failed: ${this.failed}\n`);
  }
}

export default PriorityCallbackTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  new PriorityCallbackTest().runAllTests().catch(console.error);
}
