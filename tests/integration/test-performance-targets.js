/**
 * Integration Test: Performance Validation (p95 Targets)
 * 
 * Task: T039 - Validate p95 performance targets across 100 iterations
 * Scenario: From quickstart.md Scenario 5
 * 
 * Tests:
 * - Priority 1 < 100ms (p95)
 * - Priority 2 < 500ms cumulative (p95)
 * - Priority 3 < 1000ms total (p95)
 * - Save operation < 100ms with cached data (p95)
 * - Cache lookup < 10ms (p95)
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
import { PERFORMANCE_TARGETS } from '../../services/ExtractionPriority.js';
import standardVideoFixture from '../fixtures/ytInitialPlayerResponse-standard-video.json' with { type: 'json' };

class PerformanceValidationTest {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.iterations = 100;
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

  // Helper: Calculate p95 percentile
  calculateP95(times) {
    const sorted = [...times].sort((a, b) => a - b);
    const p95Index = Math.floor(sorted.length * 0.95);
    return sorted[p95Index];
  }

  // Helper: Setup mock environment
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

  // Test 1: Priority 1 p95 < 100ms
  async testPriority1Performance() {
    await this.runTest('Priority 1 p95 < 100ms (100 iterations)', async () => {
      this.setupMockEnvironment();
      const extractor = new YouTubeExtractor();
      
      const times = [];
      
      for (let i = 0; i < this.iterations; i++) {
        extractor.clearCache(); // Fresh extraction each time
        
        let priority1Time = null;
        const startTime = performance.now();
        
        await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
          onPriority1Complete: () => {
            priority1Time = performance.now() - startTime;
            times.push(priority1Time);
          }
        });
      }
      
      const p95 = this.calculateP95(times);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      
      console.log(`      Average: ${Math.round(avg)}ms, p95: ${Math.round(p95)}ms, Target: ${PERFORMANCE_TARGETS.PRIORITY_1}ms`);
      
      this.assert(
        p95 < PERFORMANCE_TARGETS.PRIORITY_1,
        `p95 ${Math.round(p95)}ms exceeds ${PERFORMANCE_TARGETS.PRIORITY_1}ms target`
      );
    });
  }

  // Test 2: Priority 2 cumulative p95 < 500ms
  async testPriority2Performance() {
    await this.runTest('Priority 2 cumulative p95 < 500ms (100 iterations)', async () => {
      this.setupMockEnvironment();
      const extractor = new YouTubeExtractor();
      
      const times = [];
      
      for (let i = 0; i < this.iterations; i++) {
        extractor.clearCache();
        
        let priority2Time = null;
        const startTime = performance.now();
        
        await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
          onPriority2Complete: () => {
            priority2Time = performance.now() - startTime;
            times.push(priority2Time);
          }
        });
      }
      
      const p95 = this.calculateP95(times);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      
      console.log(`      Average: ${Math.round(avg)}ms, p95: ${Math.round(p95)}ms, Target: ${PERFORMANCE_TARGETS.PRIORITY_2}ms`);
      
      this.assert(
        p95 < PERFORMANCE_TARGETS.PRIORITY_2,
        `p95 ${Math.round(p95)}ms exceeds ${PERFORMANCE_TARGETS.PRIORITY_2}ms target`
      );
    });
  }

  // Test 3: Priority 3 total p95 < 1000ms
  async testPriority3Performance() {
    await this.runTest('Priority 3 total p95 < 1000ms (100 iterations)', async () => {
      this.setupMockEnvironment();
      const extractor = new YouTubeExtractor();
      
      const times = [];
      
      for (let i = 0; i < this.iterations; i++) {
        extractor.clearCache();
        
        let priority3Time = null;
        const startTime = performance.now();
        
        await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
          onPriority3Complete: () => {
            priority3Time = performance.now() - startTime;
            times.push(priority3Time);
          }
        });
      }
      
      const p95 = this.calculateP95(times);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      
      console.log(`      Average: ${Math.round(avg)}ms, p95: ${Math.round(p95)}ms, Target: ${PERFORMANCE_TARGETS.PRIORITY_3}ms`);
      
      this.assert(
        p95 < PERFORMANCE_TARGETS.PRIORITY_3,
        `p95 ${Math.round(p95)}ms exceeds ${PERFORMANCE_TARGETS.PRIORITY_3}ms target`
      );
    });
  }

  // Test 4: Cache lookup p95 < 10ms
  async testCacheLookupPerformance() {
    await this.runTest('Cache lookup p95 < 10ms (100 iterations)', async () => {
      this.setupMockEnvironment();
      const extractor = new YouTubeExtractor();
      
      // Populate cache first
      await extractor.extractVideoMetadata('dQw4w9WgXcQ');
      
      const times = [];
      
      for (let i = 0; i < this.iterations; i++) {
        const startTime = performance.now();
        await extractor.extractVideoMetadata('dQw4w9WgXcQ'); // Should hit cache
        const duration = performance.now() - startTime;
        times.push(duration);
      }
      
      const p95 = this.calculateP95(times);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      
      console.log(`      Average: ${Math.round(avg)}ms, p95: ${Math.round(p95)}ms, Target: 10ms`);
      
      this.assert(
        p95 < 10,
        `Cache lookup p95 ${Math.round(p95)}ms exceeds 10ms target`
      );
    });
  }

  // Test 5: Simulated save operation < 100ms
  async testSavePerformance() {
    await this.runTest('Save operation p95 < 100ms (with cached data)', async () => {
      this.setupMockEnvironment();
      const extractor = new YouTubeExtractor();
      
      const times = [];
      
      for (let i = 0; i < this.iterations; i++) {
        // Extract and cache metadata first
        await extractor.extractVideoMetadata('dQw4w9WgXcQ');
        
        // Simulate save operation (validation + return cached data)
        const startTime = performance.now();
        
        // Get cached metadata
        const metadata = await extractor.extractVideoMetadata('dQw4w9WgXcQ');
        
        // Validate critical fields (simulates pre-save validation)
        if (!metadata || !metadata.youtubeId || !metadata.title) {
          throw new Error('Invalid metadata');
        }
        
        const duration = performance.now() - startTime;
        times.push(duration);
      }
      
      const p95 = this.calculateP95(times);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      
      console.log(`      Average: ${Math.round(avg)}ms, p95: ${Math.round(p95)}ms, Target: 100ms`);
      
      this.assert(
        p95 < 100,
        `Save operation p95 ${Math.round(p95)}ms exceeds 100ms target`
      );
    });
  }

  // Test 6: Consistency check (standard deviation)
  async testPerformanceConsistency() {
    await this.runTest('Performance consistency (low standard deviation)', async () => {
      this.setupMockEnvironment();
      const extractor = new YouTubeExtractor();
      
      const times = [];
      
      for (let i = 0; i < this.iterations; i++) {
        extractor.clearCache();
        
        let priority1Time = null;
        const startTime = performance.now();
        
        await extractor.extractVideoMetadata('dQw4w9WgXcQ', {
          onPriority1Complete: () => {
            priority1Time = performance.now() - startTime;
            times.push(priority1Time);
          }
        });
      }
      
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      const variance = times.reduce((sum, time) => sum + Math.pow(time - avg, 2), 0) / times.length;
      const stdDev = Math.sqrt(variance);
      const coefficientOfVariation = (stdDev / avg) * 100;
      
      console.log(`      Mean: ${Math.round(avg)}ms, StdDev: ${Math.round(stdDev)}ms, CV: ${coefficientOfVariation.toFixed(1)}%`);
      
      // Coefficient of variation should be < 50% (reasonable consistency)
      this.assert(
        coefficientOfVariation < 50,
        `Performance too inconsistent: CV ${coefficientOfVariation.toFixed(1)}% exceeds 50%`
      );
    });
  }

  async runAllTests() {
    console.log('\n🧪 Performance Validation Test');
    console.log('='.repeat(70));
    console.log(`📋 Testing p95 targets across ${this.iterations} iterations\n`);

    await this.testPriority1Performance();
    await this.testPriority2Performance();
    await this.testPriority3Performance();
    await this.testCacheLookupPerformance();
    await this.testSavePerformance();
    await this.testPerformanceConsistency();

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
      category: 'Performance Validation',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export default PerformanceValidationTest;

if (import.meta.url === `file://${process.argv[1]}`) {
  new PerformanceValidationTest().runAllTests().catch(console.error);
}
