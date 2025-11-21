// ai-coordinator.test.js - Unit tests for enhanced AICoordinator with sequential processing
// Tests: sequential pipeline, context accumulation, model selection, progress callbacks, partial failures

import { AICoordinator } from '../../../services/archive/AICoordinator.js';

/**
 * Mock Ollama API for testing
 */
class MockOllamaAPI {
  constructor() {
    this.modelResponses = {
      'summary:latest': 'This is a comprehensive summary of the video content covering key concepts and main points.',
      'qwen3:4B': 'Programming',
      'qwen3:2B': '["javascript", "node-js", "web-development", "tutorial", "coding"]'
    };
    this.requestLog = [];
    this.shouldFail = {};
  }

  setModelResponse(model, response) {
    this.modelResponses[model] = response;
  }

  setModelFailure(model, shouldFail = true) {
    this.shouldFail[model] = shouldFail;
  }

  async handleRequest(url, options) {
    // Handle GET requests (model listing) without body
    if (!options || !options.body) {
      if (url.includes('/api/tags')) {
        return {
          ok: true,
          json: async () => ({
            models: [
              { name: 'summary:latest' },
              { name: 'qwen3:4B' },
              { name: 'qwen3:2B' },
              { name: 'nomic-embed-text' }
            ]
          })
        };
      }
      throw new Error(`Unknown GET endpoint: ${url}`);
    }

    const body = JSON.parse(options.body);
    this.requestLog.push({ url, model: body.model, prompt: body.prompt });

    if (url.includes('/api/tags')) {
      return {
        ok: true,
        json: async () => ({
          models: [
            { name: 'summary:latest' },
            { name: 'qwen3:4B' },
            { name: 'qwen3:2B' },
            { name: 'nomic-embed-text' }
          ]
        })
      };
    }

    if (url.includes('/api/generate')) {
      const model = body.model;
      
      if (this.shouldFail[model]) {
        throw new Error(`Model ${model} request failed`);
      }

      const response = this.modelResponses[model] || 'Default response';
      
      return {
        ok: true,
        json: async () => ({ response })
      };
    }

    throw new Error(`Unknown endpoint: ${url}`);
  }

  getRequestLog() {
    return this.requestLog;
  }

  clearLog() {
    this.requestLog = [];
  }
}

/**
 * AICoordinatorTestSuite - Comprehensive tests for sequential AI processing
 */
class AICoordinatorTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
    this.mockAPI = new MockOllamaAPI();
    
    // Override global fetch for testing
    this.originalFetch = global.fetch;
    global.fetch = (url, options) => this.mockAPI.handleRequest(url, options);
  }

  async runAll() {
    console.log('\n🧪 AI Coordinator Sequential Processing Tests');
    console.log('=' .repeat(70));

    await this.test1_sequentialProcessing();
    await this.test2_contextAccumulation();
    await this.test3_modelSelection();
    await this.test4_progressCallbacks();
    await this.test5_partialFailureHandling();
    await this.test6_ollamaOfflineHandling();
    await this.test7_emptyVideoDataHandling();

    this.printSummary();
  }

  /**
   * Standard test runner interface for MasterTestRunner compatibility
   */
  async runAllTests() {
    const startTime = Date.now();
    await this.runAll();
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    // Restore original fetch
    global.fetch = this.originalFetch;

    return {
      category: 'AI Coordinator Sequential Processing Tests',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration: parseFloat(duration),
      successRate: this.passed / (this.passed + this.failed),
      results: this.testResults.map(r => ({
        testName: r.name,
        passed: r.passed,
        message: r.error || 'Test passed'
      }))
    };
  }

  async testSequentialProcessing() {
    console.log('\n📝 Test: Sequential Processing Pipeline');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      
      // Wait for initial availability check
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const videoData = {
        youtubeId: 'test123',
        title: 'JavaScript Tutorial',
        channelTitle: 'Code Channel',
        description: 'Learn JavaScript basics',
        durationSeconds: 600
      };

      this.mockAPI.clearLog();
      
      const result = await coordinator.processVideo(videoData);

      // Verify sequential execution
      const log = this.mockAPI.getRequestLog();
      
      // Should have 3 generate calls (summary, category, tags)
      const generateCalls = log.filter(r => r.url.includes('/api/generate'));
      
      if (generateCalls.length !== 3) {
        throw new Error(`Expected 3 generate calls, got ${generateCalls.length}`);
      }

      // Verify result structure
      if (!result.aiInsights) {
        throw new Error('Missing aiInsights in result');
      }

      if (result.aiInsights.processingStatus !== 'complete') {
        throw new Error(`Expected complete status, got ${result.aiInsights.processingStatus}`);
      }

      if (!result.aiInsights.summary) {
        throw new Error('Missing summary in result');
      }

      if (!result.aiInsights.suggestedCategory) {
        throw new Error('Missing category in result');
      }

      if (!Array.isArray(result.aiInsights.generatedTags) || result.aiInsights.generatedTags.length === 0) {
        throw new Error('Missing or empty tags array');
      }

      // Verify metadata
      if (!result.processingMetadata) {
        throw new Error('Missing processingMetadata');
      }

      if (result.processingMetadata.stages.length !== 3) {
        throw new Error(`Expected 3 stages, got ${result.processingMetadata.stages.length}`);
      }

      console.log('✅ Sequential processing executed correctly');
      console.log(`   Summary: ${result.aiInsights.summary.slice(0, 50)}...`);
      console.log(`   Category: ${result.aiInsights.suggestedCategory}`);
      console.log(`   Tags: ${result.aiInsights.generatedTags.join(', ')}`);
      console.log(`   Duration: ${result.processingMetadata.duration}ms`);
      
      this.pass('Sequential processing pipeline');
    } catch (error) {
      this.fail('Sequential processing pipeline', error.message);
    }
  }

  async testContextAccumulation() {
    console.log('\n📝 Test: Context Accumulation (Summary → Category → Tags)');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Set up mock responses that demonstrate context usage
      this.mockAPI.setModelResponse('summary:latest', 'Advanced JavaScript concepts including closures and async programming');
      this.mockAPI.setModelResponse('qwen3:4B', 'Web Development');
      this.mockAPI.setModelResponse('qwen3:2B', '["closures", "async-await", "javascript", "advanced"]');
      
      const videoData = {
        youtubeId: 'test456',
        title: 'Advanced JS Patterns',
        channelTitle: 'JS Masters',
        description: 'Deep dive into JavaScript closures and async patterns',
        duration: 1200
      };

      this.mockAPI.clearLog();
      const result = await coordinator.processVideo(videoData);

      // Verify prompts show context accumulation
      const log = this.mockAPI.getRequestLog();
      const generateCalls = log.filter(r => r.url.includes('/api/generate'));

      // Summary prompt should NOT have context
      const summaryPrompt = generateCalls[0].prompt;
      
      // Category prompt SHOULD have summary context
      const categoryPrompt = generateCalls[1].prompt;
      if (!categoryPrompt.toLowerCase().includes('summary')) {
        throw new Error('Category prompt missing summary context');
      }

      // Tags prompt SHOULD have both summary and category context
      const tagsPrompt = generateCalls[2].prompt;
      if (!tagsPrompt.toLowerCase().includes('summary') || !tagsPrompt.toLowerCase().includes('category')) {
        throw new Error('Tags prompt missing accumulated context');
      }

      console.log('✅ Context accumulation verified');
      console.log(`   Category prompt includes summary context: ✓`);
      console.log(`   Tags prompt includes summary + category context: ✓`);
      
      this.pass('Context accumulation');
    } catch (error) {
      this.fail('Context accumulation', error.message);
    }
  }

  async testModelSelection() {
    console.log('\n📝 Test: Model Selection (AIModelSelector Integration)');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const videoData = {
        youtubeId: 'test789',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        description: 'Test description',
        duration: 300
      };

      this.mockAPI.clearLog();
      const result = await coordinator.processVideo(videoData);

      // Verify different models used for different tasks
      const log = this.mockAPI.getRequestLog();
      const generateCalls = log.filter(r => r.url.includes('/api/generate'));

      const summaryModel = generateCalls[0].model;
      const categoryModel = generateCalls[1].model;
      const tagsModel = generateCalls[2].model;

      // Summary should use summary:latest or qwen3:4B
      if (!['summary:latest', 'qwen3:4B'].includes(summaryModel)) {
        throw new Error(`Unexpected summary model: ${summaryModel}`);
      }

      // Category should use qwen3:4B
      if (categoryModel !== 'qwen3:4B') {
        throw new Error(`Unexpected category model: ${categoryModel}`);
      }

      // Tags should use qwen3:2B
      if (tagsModel !== 'qwen3:2B') {
        throw new Error(`Unexpected tags model: ${tagsModel}`);
      }

      // Verify models recorded in metadata
      if (!result.processingMetadata.modelsUsed.includes(summaryModel)) {
        throw new Error('Summary model not recorded in metadata');
      }

      console.log('✅ Model selection verified');
      console.log(`   Summary: ${summaryModel}`);
      console.log(`   Category: ${categoryModel}`);
      console.log(`   Tags: ${tagsModel}`);
      
      this.pass('Model selection');
    } catch (error) {
      this.fail('Model selection', error.message);
    }
  }

  async testProgressCallbacks() {
    console.log('\n📝 Test: Progress Callbacks');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const videoData = {
        youtubeId: 'progress-test',
        title: 'Progress Test',
        channelTitle: 'Test',
        description: 'Test',
        duration: 100
      };

      const progressUpdates = [];
      const onProgress = (progress, stage, data) => {
        progressUpdates.push({ progress, stage, data });
      };

      const result = await coordinator.processVideo(videoData, { onProgress });

      // Verify progress updates
      if (progressUpdates.length === 0) {
        throw new Error('No progress updates received');
      }

      // Should have progress updates for each stage
      const stages = progressUpdates.map(u => u.stage);
      const expectedStages = ['initializing', 'generating-summary', 'summary-complete', 'generating-category', 'category-complete', 'generating-tags', 'tags-complete', 'complete'];
      
      let missingStages = [];
      for (const expected of expectedStages) {
        if (!stages.includes(expected)) {
          missingStages.push(expected);
        }
      }

      if (missingStages.length > 0) {
        console.log(`   ⚠️  Missing stages: ${missingStages.join(', ')}`);
        console.log(`   Received stages: ${stages.join(', ')}`);
      }

      // Verify progress values increase
      const progressValues = progressUpdates.map(u => u.progress);
      for (let i = 1; i < progressValues.length; i++) {
        if (progressValues[i] < progressValues[i - 1]) {
          throw new Error('Progress values should increase');
        }
      }

      // Final progress should be 100
      const finalProgress = progressValues[progressValues.length - 1];
      if (finalProgress !== 100) {
        throw new Error(`Expected final progress 100, got ${finalProgress}`);
      }

      console.log('✅ Progress callbacks working');
      console.log(`   Total updates: ${progressUpdates.length}`);
      console.log(`   Stages: ${stages.join(' → ')}`);
      console.log(`   Final progress: ${finalProgress}%`);
      
      this.pass('Progress callbacks');
    } catch (error) {
      this.fail('Progress callbacks', error.message);
    }
  }

  async testPartialFailures() {
    console.log('\n📝 Test: Partial Failures (Graceful Degradation)');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Simulate category step failing
      this.mockAPI.setModelFailure('qwen3:4B', true);
      
      const videoData = {
        youtubeId: 'partial-fail',
        title: 'Partial Failure Test',
        channelTitle: 'Test',
        description: 'Testing partial failures',
        duration: 200
      };

      const result = await coordinator.processVideo(videoData);

      // Verify pipeline continued despite failure
      if (!result.aiInsights.summary) {
        throw new Error('Summary should succeed even if category fails');
      }

      if (result.aiInsights.suggestedCategory) {
        throw new Error('Category should be null when step fails');
      }

      if (!Array.isArray(result.aiInsights.generatedTags) || result.aiInsights.generatedTags.length === 0) {
        throw new Error('Tags should succeed even if category fails');
      }

      // Verify error recorded
      if (result.processingMetadata.errors.length === 0) {
        throw new Error('Error should be recorded in metadata');
      }

      const categoryError = result.processingMetadata.errors.find(e => e.stage === 'category');
      if (!categoryError) {
        throw new Error('Category error not recorded');
      }

      // Verify status is still complete (partial success)
      if (result.aiInsights.processingStatus !== 'complete') {
        throw new Error('Should have complete status with partial success');
      }

      console.log('✅ Partial failures handled gracefully');
      console.log(`   Summary: ✓ (success)`);
      console.log(`   Category: ✗ (failed as expected)`);
      console.log(`   Tags: ✓ (success)`);
      console.log(`   Errors recorded: ${result.processingMetadata.errors.length}`);
      
      // Reset failure state
      this.mockAPI.setModelFailure('qwen3:4B', false);
      
      this.pass('Partial failures');
    } catch (error) {
      this.fail('Partial failures', error.message);
    }
  }

  async testOllamaOffline() {
    console.log('\n📝 Test: Ollama Offline (Early Exit)');
    console.log('-'.repeat(70));

    try {
      // Temporarily break Ollama connection
      const originalFetch = global.fetch;
      global.fetch = async () => {
        throw new Error('Connection refused');
      };

      const coordinator = new AICoordinator();
      
      // Force availability check to fail
      await coordinator.checkOllamaAvailability();
      
      const videoData = {
        youtubeId: 'offline-test',
        title: 'Offline Test',
        channelTitle: 'Test',
        description: 'Testing offline behavior',
        duration: 100
      };

      const result = await coordinator.processVideo(videoData);

      // Verify early exit with offline status
      if (result.aiInsights.processingStatus !== 'offline') {
        throw new Error(`Expected offline status, got ${result.aiInsights.processingStatus}`);
      }

      if (result.aiInsights.summary !== null) {
        throw new Error('Should not generate summary when offline');
      }

      if (!result.aiInsights.errorMessage || !result.aiInsights.errorMessage.includes('Ollama')) {
        throw new Error('Missing Ollama offline error message');
      }

      console.log('✅ Ollama offline handled correctly');
      console.log(`   Status: ${result.aiInsights.processingStatus}`);
      console.log(`   Error: ${result.aiInsights.errorMessage}`);
      
      // Restore fetch
      global.fetch = this.mockAPI.handleRequest.bind(this.mockAPI);
      
      this.pass('Ollama offline');
    } catch (error) {
      // Restore fetch on error
      global.fetch = this.mockAPI.handleRequest.bind(this.mockAPI);
      this.fail('Ollama offline', error.message);
    }
  }

  async testErrorHandling() {
    console.log('\n📝 Test: Error Handling (Overall Failure)');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Fail all models
      this.mockAPI.setModelFailure('summary:latest', true);
      this.mockAPI.setModelFailure('qwen3:4B', true);
      this.mockAPI.setModelFailure('qwen3:2B', true);
      
      const videoData = {
        youtubeId: 'error-test',
        title: 'Error Test',
        channelTitle: 'Test',
        description: 'Testing error handling',
        duration: 100
      };

      const result = await coordinator.processVideo(videoData);

      // Verify error state
      if (result.aiInsights.processingStatus !== 'error') {
        throw new Error(`Expected error status, got ${result.aiInsights.processingStatus}`);
      }

      if (result.aiInsights.confidence !== 0) {
        throw new Error('Confidence should be 0 on complete failure');
      }

      if (!result.aiInsights.errorMessage) {
        throw new Error('Missing error message');
      }

      if (result.processingMetadata.errors.length === 0) {
        throw new Error('Errors should be recorded');
      }

      console.log('✅ Error handling verified');
      console.log(`   Status: ${result.aiInsights.processingStatus}`);
      console.log(`   Errors: ${result.processingMetadata.errors.length}`);
      console.log(`   Error message: ${result.aiInsights.errorMessage}`);
      
      // Reset failure state
      this.mockAPI.setModelFailure('summary:latest', false);
      this.mockAPI.setModelFailure('qwen3:4B', false);
      this.mockAPI.setModelFailure('qwen3:2B', false);
      
      this.pass('Error handling');
    } catch (error) {
      this.fail('Error handling', error.message);
    }
  }

  async testProcessingMetadata() {
    console.log('\n📝 Test: Processing Metadata Tracking');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const videoData = {
        youtubeId: 'metadata-test',
        title: 'Metadata Test',
        channelTitle: 'Test',
        description: 'Testing metadata',
        duration: 100
      };

      const result = await coordinator.processVideo(videoData);

      // Verify metadata fields
      const meta = result.processingMetadata;
      
      if (!meta.startTime || !meta.endTime || !meta.duration) {
        throw new Error('Missing timing metadata');
      }

      if (meta.duration < 0) {
        throw new Error('Invalid duration');
      }

      if (!Array.isArray(meta.stages) || meta.stages.length === 0) {
        throw new Error('Missing stages array');
      }

      if (!Array.isArray(meta.modelsUsed) || meta.modelsUsed.length === 0) {
        throw new Error('Missing modelsUsed array');
      }

      if (!Array.isArray(meta.errors)) {
        throw new Error('Missing errors array');
      }

      // Verify stage structure
      for (const stage of meta.stages) {
        if (!stage.stage || stage.success === undefined) {
          throw new Error('Invalid stage structure');
        }
        if (stage.success && !stage.model) {
          throw new Error('Successful stage missing model');
        }
      }

      console.log('✅ Processing metadata tracked correctly');
      console.log(`   Duration: ${meta.duration}ms`);
      console.log(`   Stages: ${meta.stages.length}`);
      console.log(`   Models used: ${meta.modelsUsed.join(', ')}`);
      
      this.pass('Processing metadata');
    } catch (error) {
      this.fail('Processing metadata', error.message);
    }
  }

  async testCaching() {
    console.log('\n📝 Test: Result Caching');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const videoData = {
        youtubeId: 'cache-test',
        title: 'Cache Test',
        channelTitle: 'Test',
        description: 'Testing caching',
        duration: 100
      };

      // First call
      this.mockAPI.clearLog();
      const result1 = await coordinator.processVideo(videoData);
      const callCount1 = this.mockAPI.getRequestLog().filter(r => r.url.includes('/api/generate')).length;

      // Verify result is cached
      const cached = coordinator.getCachedResult(videoData.youtubeId);
      if (!cached) {
        throw new Error('Result not cached');
      }

      if (cached.aiInsights.summary !== result1.aiInsights.summary) {
        throw new Error('Cached result mismatch');
      }

      console.log('✅ Result caching working');
      console.log(`   API calls: ${callCount1}`);
      console.log(`   Cached: ✓`);
      
      this.pass('Result caching');
    } catch (error) {
      this.fail('Result caching', error.message);
    }
  }

  async testEmptyVideoData() {
    console.log('\n📝 Test: Empty/Invalid Video Data');
    console.log('-'.repeat(70));

    try {
      const coordinator = new AICoordinator();
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const emptyVideoData = {
        youtubeId: 'empty-test',
        title: '',
        channelTitle: '',
        description: '',
        duration: 0
      };

      const result = await coordinator.processVideo(emptyVideoData);

      // Should still attempt processing
      if (!result.processingId) {
        throw new Error('Missing processingId');
      }

      // May have reduced quality but should not crash
      console.log('✅ Empty video data handled without crash');
      console.log(`   Status: ${result.aiInsights.processingStatus}`);
      
      this.pass('Empty video data');
    } catch (error) {
      this.fail('Empty video data', error.message);
    }
  }

  pass(testName) {
    this.testResults.push({ name: testName, passed: true });
    this.passed++;
  }

  fail(testName, error) {
    console.log(`❌ FAILED: ${error}`);
    this.testResults.push({ name: testName, passed: false, error });
    this.failed++;
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 AICoordinator Test Summary');
    console.log('='.repeat(70));
    console.log(`Total Tests: ${this.passed + this.failed}`);
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`Success Rate: ${((this.passed / (this.passed + this.failed)) * 100).toFixed(1)}%`);
    
    if (this.failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.testResults.filter(r => !r.passed).forEach(r => {
        console.log(`   - ${r.name}: ${r.error}`);
      });
    }
    
    console.log('='.repeat(70) + '\n');
  }
}

// Export test suite
export { AICoordinatorTestSuite };

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new AICoordinatorTestSuite();
  suite.runAll().then(result => {
    process.exit(result.failed > 0 ? 1 : 0);
  });
}
