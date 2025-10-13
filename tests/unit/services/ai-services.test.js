// Consolidated AI Services Test Suite
// Tests all AI-related services with real model integration

import { DynamicSummarizer } from '../../../services/DynamicSummarizer.js';
import { ConnectionDiscoverySystem } from '../../../services/ConnectionDiscovery.js';
import { AICoordinator } from '../../../services/AICoordinator.js';
import { OllamaDetection } from '../../../services/OllamaDetection.js';
import { AIPromptTemplates } from '../../../services/AIPromptTemplates.js';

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
      channel: 'TechEducator',
      duration: 1200, // 20 minutes
      thumbnail: 'https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      tags: ['javascript', 'async', 'promises', 'programming', 'tutorial'],
      publishDate: new Date('2023-01-15')
    };
  }

  // OllamaDetection Service Tests
  async testOllamaDetection() {
    const detector = new OllamaDetection({ autoStart: false });

    // Test instantiation
    if (!detector || !detector.config) {
      throw new Error('OllamaDetection failed to instantiate');
    }

    // Test configuration with your models
    const expectedModels = ['qwen3:4B', 'qwen3:8B', 'qwen3:2B'];
    const actualModels = detector.config.preferredModels;
    
    if (!expectedModels.every(model => actualModels.includes(model))) {
      throw new Error(`Expected models ${expectedModels} not found in config ${actualModels}`);
    }

    // Test comprehensive check
    const checkResult = await detector.performComprehensiveCheck();
    
    if (!checkResult.timestamp) {
      throw new Error('Comprehensive check missing timestamp');
    }

    // Test model compatibility
    const compatibleModels = checkResult.models?.filter(m => detector.isModelCompatible(m)) || [];
    if (checkResult.connected && compatibleModels.length === 0) {
      throw new Error('No compatible models found despite connection');
    }

    console.log(`     📊 Found ${checkResult.models?.length || 0} total models, ${compatibleModels.length} compatible`);
  }

  async testDynamicSummarizer() {
    const summarizer = new DynamicSummarizer();
    const videoData = this.getTestVideoData();

    // Test instantiation
    if (!summarizer || !summarizer.promptTemplates) {
      throw new Error('DynamicSummarizer failed to instantiate');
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

  async testAICoordinator() {
    const coordinator = new AICoordinator();

    // Test instantiation
    if (!coordinator || !coordinator.services) {
      throw new Error('AICoordinator failed to instantiate');
    }

    // Test service references
    if (!coordinator.services.summarizer) {
      throw new Error('DynamicSummarizer service not available');
    }

    if (!coordinator.services.connectionDiscovery) {
      throw new Error('ConnectionDiscovery service not available');
    }

    // Test tier status
    const tierStatus = await coordinator.getTierStatus();
    
    if (!tierStatus || typeof tierStatus.currentTier !== 'number') {
      throw new Error('Invalid tier status response');
    }

    if (!Array.isArray(tierStatus.availableTiers)) {
      throw new Error('Available tiers must be an array');
    }

    if (!tierStatus.aiStatus || typeof tierStatus.aiStatus.connected !== 'boolean') {
      throw new Error('AI status missing or invalid');
    }

    console.log(`     📊 Current tier: ${tierStatus.currentTier}`);
    console.log(`     📊 AI connected: ${tierStatus.aiStatus.connected}`);
    console.log(`     📊 Available models: ${tierStatus.aiStatus.models?.length || 0}`);

    // Test AI availability check
    const isAvailable = await coordinator.isAIAvailable();
    if (typeof isAvailable !== 'boolean') {
      throw new Error('isAIAvailable must return boolean');
    }

    // Test processing ID generation
    const processingId = coordinator.generateProcessingId();
    if (!processingId || !processingId.startsWith('ai_')) {
      throw new Error('Invalid processing ID format');
    }
  }

  async testAIPromptTemplates() {
    const templates = new AIPromptTemplates();

    // Test instantiation
    if (!templates) {
      throw new Error('AIPromptTemplates failed to instantiate');
    }

    // Test version info
    const version = templates.getVersion();
    if (!version || typeof version !== 'string') {
      throw new Error('Template version missing or invalid');
    }

    // Test directional prompt generation
    const videoData = this.getTestVideoData();
    const directions = ['technical', 'educational', 'business', 'research', 'personal', 'creative'];
    
    for (const direction of directions) {
      const prompt = templates.generateDirectionalPrompt(videoData, direction, {});
      
      if (!prompt || typeof prompt !== 'string') {
        throw new Error(`Failed to generate ${direction} prompt`);
      }

      if (prompt.length < 50) {
        throw new Error(`${direction} prompt too short: ${prompt.length} characters`);
      }
    }

    console.log(`     📊 Generated prompts for ${directions.length} directions`);
    console.log(`     📊 Template version: ${version}`);
  }

  async testIntegratedWorkflow() {
    console.log('   🔗 Testing integrated AI workflow...');
    
    const coordinator = new AICoordinator();
    const videoData = this.getTestVideoData();

    try {
      // Test limited AI insights generation
      const insights = await coordinator.generateAllInsights(videoData, {
        directions: ['technical'], // Just one direction for speed
        maxTokens: 100
      });

      if (!insights || !insights.directionalSummaries) {
        throw new Error('AI insights generation failed');
      }

      if (!insights.directionalSummaries.technical) {
        throw new Error('Technical summary not generated');
      }

      if (typeof insights.confidence !== 'number') {
        throw new Error('Confidence score missing or invalid');
      }

      console.log(`     📊 Generated insight with ${Math.round(insights.confidence * 100)}% confidence`);

    } catch (error) {
      if (error.message.includes('unavailable') || error.message.includes('fetch')) {
        console.log(`     ⚠️  Skipping integrated workflow test (Ollama not available): ${error.message}`);
      } else {
        throw error;
      }
    }
  }

  async runAllTests() {
    console.log('\n🧪 AI Services Test Suite');
    console.log('='.repeat(50));

    await this.runTest('OllamaDetection Service', () => this.testOllamaDetection());
    await this.runTest('DynamicSummarizer Service', () => this.testDynamicSummarizer());
    await this.runTest('ConnectionDiscovery Service', () => this.testConnectionDiscovery());
    await this.runTest('AICoordinator Service', () => this.testAICoordinator());
    await this.runTest('AIPromptTemplates Service', () => this.testAIPromptTemplates());
    await this.runTest('Integrated AI Workflow', () => this.testIntegratedWorkflow());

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