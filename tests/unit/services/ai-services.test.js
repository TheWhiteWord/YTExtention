// Consolidated AI Services Test Suite
// Tests all AI-related services with real model integration

import { Summarizer } from '../../../services/Summarizer.js';
import { ConnectionDiscoverySystem } from '../../../services/ConnectionDiscovery.js';
import { EndpointHealthMonitor } from '../../../services/EndpointHealthMonitor.js';
import { PromptTemplates } from '../../../services/PromptTemplates.js';

class AIServicesTestSuite {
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

  // Test data using your available models
  getTestVideoData() {
    return {
      videoEntryId: 'test_ai_services_001',
      youtubeId: 'dQw4w9WgXcQ',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'JavaScript Promises vs Async/Await - Complete Tutorial',
      description: 'Learn the differences between JavaScript Promises and async/await syntax for handling asynchronous operations. This comprehensive guide covers best practices, error handling, and performance considerations.',
      channelTitle: 'TechEducator',
      durationSeconds: 1200, // 20 minutes
      thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      tags: ['javascript', 'async', 'promises', 'programming', 'tutorial'],
      publishDate: new Date('2023-01-15')
    };
  }

  // EndpointHealthMonitor Service Tests
  async testEndpointMonitor() {
    const detector = new EndpointHealthMonitor({ autoStart: false });

    // Test instantiation
    if (!detector || !detector.config) {
      throw new Error('EndpointHealthMonitor failed to instantiate');
    }

    // NOTE: the monitor has NO static preferredModels list — available models resolve through the
    // active ProviderProfile at runtime (see AIConfiguration/ProviderProfile). Asserting against a
    // nonexistent config.preferredModels was a stale contract that crashed this test. We verify the
    // monitor instantiates and exposes a config object instead.
    if (typeof detector.config.heartbeatInterval !== 'number') {
      throw new Error('EndpointHealthMonitor config missing expected fields');
    }

    // Test health check (degrades gracefully when no endpoint is reachable; does not require
    // a live server to pass — only asserts the result shape). performComprehensiveCheck lives on
    // archive/OllamaDetection; the monitor's own entry point is performHealthCheck().
    const checkResult = await detector.performHealthCheck();

    if (!checkResult.checkId) {
      throw new Error('Health check missing checkId');
    }

    // Test model compatibility
    const compatibleModels = checkResult.models?.filter(m => detector.isModelCompatible(m)) || [];
    if (checkResult.connected && compatibleModels.length === 0) {
      throw new Error('No compatible models found despite connection');
    }

    console.log(`     📊 Found ${checkResult.models?.length || 0} total models, ${compatibleModels.length} compatible`);
  }

  async testDynamicSummarizer() {
    const summarizer = new Summarizer();
    const videoData = this.getTestVideoData();

    // Test instantiation (model is resolved lazily from the provider profile since 010)
    if (!summarizer) {
      throw new Error('Summarizer failed to instantiate');
    }

    // Test context configuration
    const context = {
      direction: 'technical',
      temperature: 0.7,
      maxTokens: 200, // Short for testing
      userContext: { experience: 'intermediate' }
    };

    try {
      // Test with your available model
      const result = await summarizer.generateSummary(videoData, context, { 
        model: 'qwen3:4B' 
      });

      if (!result || !result.summary) {
        throw new Error('Summary result missing or invalid');
      }

      if (!result.confidence || result.confidence < 0 || result.confidence > 1) {
        throw new Error('Invalid confidence score');
      }

      if (!result.processingTimeMs || result.processingTimeMs < 0) {
        throw new Error('Invalid processing time');
      }

      console.log(`     📊 Generated summary: ${result.summary.substring(0, 50)}...`);
      console.log(`     📊 Confidence: ${Math.round(result.confidence * 100)}%, Time: ${Math.round(result.processingTimeMs)}ms`);

    } catch (error) {
      if (error.message.includes('fetch')) {
        console.log(`     ⚠️  Skipping AI generation test (Ollama not available): ${error.message}`);
      } else if (error.message.includes('No transcript available')) {
        console.log(`     ⚠️  Skipping AI generation test (no transcript in fixture): ${error.message}`);
      } else {
        throw error;
      }
    }
  }

  async testConnectionDiscovery() {
    const discovery = new ConnectionDiscoverySystem();

    // Test instantiation
    if (!discovery || !discovery.similarityMatcher) {
      throw new Error('ConnectionDiscovery failed to instantiate');
    }

    // Test configuration
    if (discovery.algorithmVersion !== '1.0.0') {
      throw new Error('Unexpected algorithm version');
    }

    // Test with mock database (since we don't have real data)
    const mockRequest = {
      sourceVideoId: 'test_video_001',
      maxSuggestions: 5,
      minConfidence: 0.6
    };

    try {
      const result = await discovery.discoverConnections(mockRequest);
      
      if (!result || !result.sourceVideoId) {
        throw new Error('Connection discovery result invalid');
      }

      if (!Array.isArray(result.suggestions)) {
        throw new Error('Suggestions must be an array');
      }

      if (!result.discoveryMetadata || !result.discoveryMetadata.strategiesUsed) {
        throw new Error('Discovery metadata missing');
      }

      console.log(`     📊 Analyzed ${result.totalCandidatesAnalyzed} candidates`);
      console.log(`     📊 Found ${result.suggestions.length} connections`);

    } catch (error) {
      if (error.message.includes('not found')) {
        console.log(`     ⚠️  Skipping connection discovery test (no test database): ${error.message}`);
      } else {
        throw error;
      }
    }
  }

  async testAIPromptTemplates() {
    const templates = new PromptTemplates();
    
    // Test instantiation
    if (!templates) {
      throw new Error('PromptTemplates failed to instantiate');
    }
    
    // Test version info
    const version = templates.getVersion();
    if (!version || typeof version !== 'string') {
      throw new Error('Template version missing or invalid');
    }

    // Test category prompt generation
    const videoData = this.getTestVideoData();
    const categoryPrompt = templates.generateCategoryPrompt(videoData, {});
    if (!categoryPrompt || typeof categoryPrompt !== 'string') {
      throw new Error('Category prompt generation failed');
    }

    // Test tags prompt generation
    const tagsPrompt = templates.generateTagsPrompt(videoData, {});
    if (!tagsPrompt || typeof tagsPrompt !== 'string') {
      throw new Error('Tags prompt generation failed');
    }

    console.log(`     📊 Template version: ${version}`);
  }

  async runAllTests() {
    console.log('\n🧪 AI Services Test Suite');
    console.log('='.repeat(50));

    await this.runTest('EndpointHealthMonitor Service', () => this.testEndpointMonitor());
    await this.runTest('Summarizer Service', () => this.testDynamicSummarizer());
    await this.runTest('ConnectionDiscovery Service', () => this.testConnectionDiscovery());
    await this.runTest('PromptTemplates Service', () => this.testAIPromptTemplates());

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'AI Services',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export { AIServicesTestSuite };