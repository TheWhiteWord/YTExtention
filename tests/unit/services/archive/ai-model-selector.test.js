// ai-model-selector.test.js - Unit tests for AIModelSelector service
// Tests model selection logic, fallback chains, and user preferences

import { AIModelSelector } from '../../../services/archive/AIModelSelector.js';

/**
 * Mock Ollama API responses for testing
 */
class MockOllamaAPI {
  constructor(availableModels = []) {
    this.models = availableModels;
    this.callCount = 0;
  }

  setModels(models) {
    this.models = models;
  }

  async fetch(url, options) {
    this.callCount++;
    
    if (url.includes('/api/tags')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          models: this.models.map(name => ({ name }))
        })
      };
    }

    if (url.includes('/v1/models')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: this.models.map(id => ({ id, object: 'model' }))
        })
      };
    }

    throw new Error('Unknown endpoint');
  }

  reset() {
    this.callCount = 0;
  }
}

/**
 * Test Suite: AIModelSelector
 */
class AIModelSelectorTestSuite {
  constructor() {
    this.tests = [];
    this.mockAPI = new MockOllamaAPI();
    
    // Save original fetch
    this.originalFetch = global.fetch;
  }

  async run() {
    console.log('\n🧪 Running AIModelSelector Test Suite...\n');
    
    const results = {
      passed: 0,
      failed: 0,
      total: 0,
      duration: 0,
      failures: []
    };
    
    const startTime = performance.now();
    
    // Setup mock fetch
    global.fetch = this.mockAPI.fetch.bind(this.mockAPI);
    
    try {
      // Register all tests
      this.registerTests();
      
      // Run each test
      for (const test of this.tests) {
        results.total++;
        
        try {
          // Reset mock API between tests
          this.mockAPI.reset();
          
          await test.fn();
          console.log(`   ✅ ${test.name}`);
          results.passed++;
        } catch (error) {
          console.error(`   ❌ ${test.name}`);
          console.error(`      ${error.message}`);
          results.failed++;
          results.failures.push({
            test: test.name,
            error: error.message,
            stack: error.stack
          });
        }
      }
    } finally {
      // Restore original fetch
      global.fetch = this.originalFetch;
    }
    
    results.duration = performance.now() - startTime;
    
    this.printSummary(results);
    
    return results;
  }

  // Alias for test runner compatibility
  async runAllTests() {
    const results = await this.run();
    
    // Convert to format expected by test runner
    return {
      category: 'AI Model Selector Tests',
      total: results.total,
      passed: results.passed,
      failed: results.failed,
      duration: (results.duration / 1000).toFixed(2), // Convert to seconds
      successRate: results.passed / results.total,
      results: this.tests.map((test, index) => ({
        testName: test.name,
        passed: !results.failures.some(f => f.test === test.name),
        message: results.failures.find(f => f.test === test.name)?.error || ''
      }))
    };
  }

  registerTests() {
    // Model availability tests
    this.addTest('should check Ollama model availability', async () => {
      this.mockAPI.setModels(['qwen3:4B', 'qwen3:8B', 'qwen3:2B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const available = selector.getAvailableModels();
      this.assert(available.length === 3, 'Should find 3 models');
      this.assert(available.includes('qwen3:4B'), 'Should include qwen3:4B');
    });

    this.addTest('should handle Ollama unavailable', async () => {
      // Mock failed fetch
      const originalFetch = global.fetch;
      global.fetch = async () => {
        throw new Error('Connection refused');
      };
      
      try {
        const selector = new AIModelSelector();
        const result = await selector.checkModelAvailability();
        
        this.assert(result === false, 'Should return false when Ollama unavailable');
        this.assert(selector.getAvailableModels().length === 0, 'Should have no models');
      } finally {
        global.fetch = originalFetch;
      }
    });

    // Model selection tests
    this.addTest('should select preferred model for summary task', async () => {
      this.mockAPI.setModels(['summary:latest', 'qwen3:4B', 'qwen3:8B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('summary');
      
      this.assert(result.model === 'summary:latest', 'Should select summary:latest for summary task');
      this.assert(result.taskType === 'summary', 'Should return correct task type');
      this.assert(result.reason === 'preferred', 'Should indicate preferred selection');
    });

    this.addTest('should select qwen3:4B for category task', async () => {
      this.mockAPI.setModels(['qwen3:4B', 'qwen3:8B', 'qwen3:2B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('category');
      
      this.assert(result.model === 'qwen3:4B', 'Should select qwen3:4B for category task');
      this.assert(result.taskType === 'category', 'Should return correct task type');
    });

    this.addTest('should select qwen3:2B for tags task', async () => {
      this.mockAPI.setModels(['qwen3:2B', 'qwen3:4B', 'qwen3:8B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('tags');
      
      this.assert(result.model === 'qwen3:2B', 'Should select qwen3:2B for tags task');
      this.assert(result.taskType === 'tags', 'Should return correct task type');
    });

    this.addTest('should select nomic-embed-text for embeddings task', async () => {
      this.mockAPI.setModels(['nomic-embed-text', 'qwen3:4B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('embeddings');
      
      this.assert(result.model === 'nomic-embed-text', 'Should select nomic-embed-text for embeddings');
      this.assert(result.taskType === 'embeddings', 'Should return correct task type');
    });

    // Fallback tests
    this.addTest('should fallback to next model when preferred unavailable', async () => {
      // summary:latest not available, should fallback to qwen3:4B
      this.mockAPI.setModels(['qwen3:4B', 'qwen3:8B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('summary');
      
      this.assert(result.model === 'qwen3:4B', 'Should fallback to qwen3:4B');
      this.assert(result.reason === 'preferred', 'Should still be from preference chain');
    });

    this.addTest('should fallback to any available model when all preferred unavailable', async () => {
      // Only qwen3:8B available, none in tags preference chain (qwen3:2B, qwen3:4B)
      this.mockAPI.setModels(['qwen3:8B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('tags');
      
      // qwen3:8B should be selected as medium-sized fallback for tags task
      this.assert(result.model === 'qwen3:8B', `Should fallback to available model, got: ${result.model}`);
      this.assert(result.reason === 'fallback', `Should indicate fallback selection, got: ${result.reason}`);
    });

    this.addTest('should use Lexi fallback for refused content', async () => {
      this.mockAPI.setModels(['qwen3:4B', 'Lexi']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const refusalError = new Error('I cannot assist with that request');
      const result = await selector.selectWithFallback('summary', {}, refusalError);
      
      this.assert(result.model === 'Lexi', 'Should select Lexi for refused content');
      this.assert(result.reason === 'content_refusal', 'Should indicate refusal reason');
      this.assert(result.isFallback === true, 'Should mark as fallback');
    });

    this.addTest('should throw error when no models available', async () => {
      this.mockAPI.setModels([]);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      let errorThrown = false;
      try {
        await selector.selectModel('summary');
      } catch (error) {
        errorThrown = true;
        this.assert(error.message.includes('No Ollama models available'), 'Should throw appropriate error');
      }
      
      this.assert(errorThrown, 'Should throw error when no models available');
    });

    // User preference tests
    this.addTest('should respect user preferences for model selection', async () => {
      this.mockAPI.setModels(['qwen3:14B', 'qwen3:8B', 'qwen3:4B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      // User prefers qwen3:14B for summaries
      selector.setUserPreference('summary', ['qwen3:14B', 'qwen3:8B']);
      
      const result = await selector.selectModel('summary');
      
      this.assert(result.model === 'qwen3:14B', 'Should use user preference');
    });

    this.addTest('should update user preferences', async () => {
      const selector = new AIModelSelector();
      
      selector.setUserPreference('category', ['qwen3:8B', 'qwen3:4B']);
      
      const prefs = selector.getUserPreferences();
      this.assert(prefs.category[0] === 'qwen3:8B', 'Should update user preferences');
    });

    this.addTest('should reset user preferences to defaults', async () => {
      const selector = new AIModelSelector();
      
      selector.setUserPreference('category', ['qwen3:8B']);
      selector.resetPreferences('category');
      
      const prefs = selector.getUserPreferences();
      this.assert(!prefs.category, 'Should reset preferences');
    });

    // Model name matching tests
    this.addTest('should match model names case-insensitively', async () => {
      this.mockAPI.setModels(['qwen3:4b', 'Qwen3:8B', 'QWEN3:2B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      this.assert(selector.isModelAvailable('qwen3:4B'), 'Should match qwen3:4B');
      this.assert(selector.isModelAvailable('qwen3:8b'), 'Should match qwen3:8b');
      this.assert(selector.isModelAvailable('qwen3:2B'), 'Should match qwen3:2B');
    });

    this.addTest('should match base model names', async () => {
      this.mockAPI.setModels(['qwen3:4B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('general');
      
      this.assert(result.model === 'qwen3:4B', 'Should match base model name');
    });

    // Context-based optimization tests
    this.addTest('should optimize model for short content', async () => {
      this.mockAPI.setModels(['qwen3:2B', 'qwen3:4B', 'qwen3:8B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('tags', { contentLength: 300 });
      
      this.assert(result.model === 'qwen3:2B', 'Should use smaller model for short content');
    });

    this.addTest('should optimize model for complex content', async () => {
      this.mockAPI.setModels(['qwen3:4B', 'qwen3:8B', 'qwen3:14B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('summary', { 
        complexity: 'high',
        contentLength: 8000 
      });
      
      // Should upgrade to larger model for complex content
      this.assert(['qwen3:8B', 'qwen3:14B'].includes(result.model), 
        'Should use larger model for complex content');
    });

    // Performance tracking tests
    this.addTest('should track model performance metrics', async () => {
      const selector = new AIModelSelector();
      
      selector.recordPerformance('qwen3:4B', 1500, true);
      selector.recordPerformance('qwen3:4B', 1200, true);
      selector.recordPerformance('qwen3:4B', 2000, false);
      
      const stats = selector.getPerformanceStats('qwen3:4B');
      
      this.assert(stats.totalCalls === 3, 'Should track total calls');
      this.assert(stats.successfulCalls === 2, 'Should track successful calls');
      this.assert(Math.abs(stats.averageDuration - 1566.67) < 1, 'Should calculate average duration');
      this.assert(Math.abs(stats.successRate - 0.667) < 0.01, 'Should calculate success rate');
    });

    this.addTest('should clear performance statistics', async () => {
      const selector = new AIModelSelector();
      
      selector.recordPerformance('qwen3:4B', 1500, true);
      selector.clearPerformanceStats('qwen3:4B');
      
      const stats = selector.getPerformanceStats('qwen3:4B');
      this.assert(stats === null, 'Should clear performance stats');
    });

    // Model size detection tests
    this.addTest('should detect small models', async () => {
      this.mockAPI.setModels(['qwen3:1B', 'qwen3:2B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const smallModel = selector.findModelBySize('small');
      
      this.assert(smallModel && /[12]b/i.test(smallModel), 'Should find small model');
    });

    this.addTest('should detect medium models', async () => {
      this.mockAPI.setModels(['qwen3:4B', 'qwen3:8B']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const mediumModel = selector.findModelBySize('medium');
      
      this.assert(mediumModel && /[4-8]b/i.test(mediumModel), 'Should find medium model');
    });

    this.addTest('should detect large models', async () => {
      this.mockAPI.setModels(['qwen3:14B', 'gpt-oss:20b']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const largeModel = selector.findModelBySize('large');
      
      this.assert(largeModel && /[1-2][0-9]b/i.test(largeModel), 'Should find large model');
    });

    this.addTest('should detect embedding models', async () => {
      this.mockAPI.setModels(['nomic-embed-text', 'mxbai-embed-large']);
      
      const selector = new AIModelSelector();
      await selector.checkModelAvailability();
      
      const embeddingModel = selector.findModelBySize('embedding');
      
      this.assert(embeddingModel && /embed/i.test(embeddingModel), 'Should find embedding model');
    });

    // Refusal detection tests
    this.addTest('should detect content refusal errors', async () => {
      const selector = new AIModelSelector();
      
      const refusalError = new Error('I cannot assist with that request');
      this.assert(selector.isRefusalError(refusalError), 'Should detect refusal error');
      
      const normalError = new Error('Connection timeout');
      this.assert(!selector.isRefusalError(normalError), 'Should not detect normal error as refusal');
    });

    // Default preferences tests
    this.addTest('should return default preferences', async () => {
      const selector = new AIModelSelector();
      
      const defaults = selector.getDefaultPreferences();
      
      this.assert(defaults.summary[0] === 'summary:latest', 'Should have summary:latest for summary');
      this.assert(defaults.category[0] === 'qwen3:4B', 'Should have qwen3:4B for category');
      this.assert(defaults.tags[0] === 'qwen3:2B', 'Should have qwen3:2B for tags');
      this.assert(defaults.embeddings[0] === 'nomic-embed-text', 'Should have nomic-embed-text for embeddings');
      this.assert(defaults.fallback[0] === 'Lexi', 'Should have Lexi as fallback');
    });

    // Availability caching tests
    this.addTest('should cache availability checks', async () => {
      this.mockAPI.setModels(['qwen3:4B']);
      
      const selector = new AIModelSelector({ checkInterval: 60000 }); // 1 minute
      await selector.checkModelAvailability();
      
      const callCount1 = this.mockAPI.callCount;
      
      // Second check should use cache
      await selector.ensureAvailability();
      
      const callCount2 = this.mockAPI.callCount;
      
      this.assert(callCount1 === callCount2, 'Should use cached availability');
    });

    this.addTest('should refresh stale availability cache', async () => {
      this.mockAPI.setModels(['qwen3:4B']);
      
      const selector = new AIModelSelector({ checkInterval: 100 }); // 100ms
      await selector.checkModelAvailability();
      
      const callCount1 = this.mockAPI.callCount;
      
      // Wait for cache to expire
      await new Promise(resolve => setTimeout(resolve, 150));
      
      await selector.ensureAvailability();
      
      const callCount2 = this.mockAPI.callCount;
      
      this.assert(callCount2 > callCount1, 'Should refresh stale cache');
    });

    // Edge cases
    this.addTest('should handle empty user preferences gracefully', async () => {
      this.mockAPI.setModels(['qwen3:4B']);
      
      const selector = new AIModelSelector({ userPreferences: {} });
      await selector.checkModelAvailability();
      
      const result = await selector.selectModel('summary');
      
      this.assert(result.model !== undefined, 'Should select model with empty user preferences');
    });

    this.addTest('should validate user preferences are arrays', async () => {
      const selector = new AIModelSelector();
      
      let errorThrown = false;
      try {
        selector.setUserPreference('summary', 'qwen3:4B'); // String instead of array
      } catch (error) {
        errorThrown = true;
        this.assert(error.message.includes('must be a non-empty array'), 'Should validate preference format');
      }
      
      this.assert(errorThrown, 'Should throw error for invalid preferences');
    });
  }

  addTest(name, fn) {
    this.tests.push({ name, fn });
  }

  assert(condition, message) {
    if (!condition) {
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  printSummary(results) {
    console.log('\n' + '='.repeat(60));
    console.log('AIModelSelector Test Summary');
    console.log('='.repeat(60));
    console.log(`Total Tests: ${results.total}`);
    console.log(`✅ Passed: ${results.passed}`);
    console.log(`❌ Failed: ${results.failed}`);
    console.log(`Duration: ${results.duration.toFixed(2)}ms`);
    console.log(`Success Rate: ${((results.passed / results.total) * 100).toFixed(1)}%`);
    
    if (results.failures.length > 0) {
      console.log('\nFailures:');
      results.failures.forEach((failure, index) => {
        console.log(`\n${index + 1}. ${failure.test}`);
        console.log(`   Error: ${failure.error}`);
      });
    }
    
    console.log('='.repeat(60) + '\n');
  }
}

// Export for test runner integration
export { AIModelSelectorTestSuite };

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new AIModelSelectorTestSuite();
  suite.run().then(results => {
    process.exit(results.failed > 0 ? 1 : 0);
  });
}
