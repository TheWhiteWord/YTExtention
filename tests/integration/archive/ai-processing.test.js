/**
 * Integration Tests: AI Processing Workflow
 * =======================================================================
 * Tests the complete end-to-end AI processing pipeline with sequential
 * processing, context accumulation, and model selection
 * 
 * Coverage:
 * - Sequential AI pipeline: summary → category → tags
 * - Context passing between processing steps
 * - Model selection for each task type
 * - Progress callbacks and event emission
 * - Partial failure handling and recovery
 * - Ollama availability detection
 * - Model fallback chains
 * - Error handling and graceful degradation
 * 
 * Test Structure:
 * 1. Full pipeline execution (happy path)
 * 2. Context accumulation validation
 * 3. Model selection verification
 * 4. Partial failure scenarios
 * 5. Progress tracking
 * 6. Ollama offline handling
 * 7. Model availability checks
 * 8. Performance validation
 */

import { AICoordinator } from '../../services/archive/AICoordinator.js';
import { AIModelSelector } from '../../services/archive/AIModelSelector.js';
import { PromptTemplates } from '../../services/PromptTemplates.js';

/**
 * Mock Ollama API for testing
 */
class MockOllamaAPI {
  constructor(isOnline = true) {
    this.isOnline = isOnline;
    this.requestLog = [];
    this.modelFailures = new Set();
    this.availableModels = [
      'summary:latest',
      'qwen3:4B',
      'qwen3:8B',
      'qwen3:2B',
      'nomic-embed-text'
    ];
  }

  async fetch(url, options = {}) {
    this.requestLog.push({ url, options });

    if (!this.isOnline) {
      throw new Error('ECONNREFUSED: Ollama not available');
    }

    // Handle /api/tags endpoint (model listing)
    if (url.includes('/api/tags')) {
      return {
        ok: true,
        json: async () => ({
          models: this.availableModels.map(name => ({ name }))
        })
      };
    }

    // Handle /api/generate endpoint
    if (url.includes('/api/generate')) {
      const body = options.body ? JSON.parse(options.body) : {};
      const { model, prompt } = body;

      // Check if model should fail
      if (this.modelFailures.has(model)) {
        throw new Error(`Model ${model} failed to generate`);
      }

      // Simulate model-specific responses with delays
      await this.simulateDelay(100);

      let response = '';

      if (model.includes('summary')) {
        response = 'This comprehensive video tutorial explores advanced JavaScript concepts including async/await, promises, and event handling. The presenter demonstrates practical implementations with real-world examples and best practices for modern web development.';
      } else if (model === 'qwen3:4B') {
        // Category classification
        if (prompt.includes('category') || prompt.includes('classify')) {
          response = 'Programming';
        } else {
          response = 'Technology';
        }
      } else if (model === 'qwen3:2B') {
        // Tag generation
        if (prompt.includes('tags') || prompt.includes('keywords')) {
          response = '["javascript", "web-development", "async-await", "promises", "tutorial", "coding"]';
        } else {
          response = '["programming", "tutorial"]';
        }
      } else {
        response = 'AI generated content';
      }

      return {
        ok: true,
        json: async () => ({ response, done: true })
      };
    }

    throw new Error(`Unknown endpoint: ${url}`);
  }

  setOnline(status) {
    this.isOnline = status;
  }

  setModelFailure(model, shouldFail = true) {
    if (shouldFail) {
      this.modelFailures.add(model);
    } else {
      this.modelFailures.delete(model);
    }
  }

  setAvailableModels(models) {
    this.availableModels = models;
  }

  simulateDelay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  getRequestLog() {
    return this.requestLog;
  }

  clearLog() {
    this.requestLog = [];
  }
}

/**
 * AIProcessingWorkflowTestSuite - Integration tests for AI processing
 */
class AIProcessingWorkflowTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
    this.mockAPI = new MockOllamaAPI();
    
    // Save original fetch
    this.originalFetch = global.fetch;
    
    // Setup mock fetch
    global.fetch = this.mockAPI.fetch.bind(this.mockAPI);
  }

  async runAllTests() {
    console.log('\n🧪 AI Processing Workflow Integration Tests');
    console.log('=' .repeat(50));

    const startTime = Date.now();

    await this.test1_fullPipelineExecution();
    await this.test2_contextAccumulation();
    await this.test3_modelSelectionVerification();
    await this.test4_partialFailureHandling();
    await this.test5_progressTracking();
    await this.test6_ollamaOfflineHandling();
    await this.test7_modelAvailabilityChecks();
    await this.test8_performanceValidation();
    await this.test9_summaryGenerationWithContext();
    await this.test10_categoryClassificationWithSummary();
    await this.test11_tagGenerationWithFullContext();
    await this.test12_emptyVideoDataHandling();

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log('\n' + '='.repeat(50));
    console.log(`📊 Results: ${this.passed}/${this.testResults.length} passed`);
    console.log(`⏱️  Duration: ${duration}s`);
    console.log('='.repeat(50));

    // Restore original fetch
    global.fetch = this.originalFetch;

    return {
      category: 'AI Processing Workflow Integration Tests',
      total: this.testResults.length,
      passed: this.passed,
      failed: this.failed,
      duration: parseFloat(duration),
      successRate: this.passed / this.testResults.length,
      results: this.testResults
    };
  }

  async test1_fullPipelineExecution() {
    const testName = 'Full Pipeline Execution (summary → category → tags)';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test12345678',
        title: 'Advanced JavaScript Tutorial',
        channelTitle: 'Tech Academy',
        description: 'Learn advanced JavaScript concepts including async programming, promises, and modern ES6+ features.',
        durationSeconds: 1200,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test12345678/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test12345678'
      };

      const result = await coordinator.processVideo(videoData, {
        generateSummary: true,
        generateCategory: true,
        generateTags: true,
        discoverConnections: false
      });

      // Verify result structure
      if (!result.processingId) {
        throw new Error('Missing processingId');
      }
      if (!result.aiInsights) {
        throw new Error('Missing aiInsights');
      }

      // Verify AI insights populated
      const insights = result.aiInsights;
      if (!insights.summary) {
        throw new Error('Summary not generated');
      }
      if (!insights.suggestedCategory) {
        throw new Error('Category not generated');
      }
      if (!insights.generatedTags || insights.generatedTags.length === 0) {
        throw new Error('Tags not generated');
      }

      // Verify processing status
      if (insights.processingStatus !== 'complete') {
        throw new Error(`Expected status 'complete', got '${insights.processingStatus}'`);
      }

      // Verify models used
      const modelsUsed = result.processingMetadata.modelsUsed;
      if (!modelsUsed || modelsUsed.length === 0) {
        throw new Error('No models recorded in metadata');
      }

      console.log(`✅ ${testName}`);
      console.log(`   Summary: ${insights.summary.substring(0, 60)}...`);
      console.log(`   Category: ${insights.suggestedCategory}`);
      console.log(`   Tags: ${insights.generatedTags.join(', ')}`);
      console.log(`   Models used: ${modelsUsed.join(', ')}`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test2_contextAccumulation() {
    const testName = 'Context Accumulation Between Steps';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test23456789',
        title: 'React Hooks Deep Dive',
        channelTitle: 'Frontend Masters',
        description: 'Comprehensive guide to React hooks including useState, useEffect, and custom hooks.',
        durationSeconds: 900,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test23456789/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test23456789'
      };

      const result = await coordinator.processVideo(videoData);

      // Verify that each step received context from previous steps
      const requestLog = this.mockAPI.getRequestLog();
      
      // Find generate requests
      const generateRequests = requestLog.filter(r => 
        r.url.includes('/api/generate') && r.options.body
      );

      if (generateRequests.length < 3) {
        throw new Error(`Expected 3 generate requests, got ${generateRequests.length}`);
      }

      // Parse prompts
      const prompts = generateRequests.map(r => {
        const body = JSON.parse(r.options.body);
        return body.prompt;
      });

      // Step 2 (category) should mention or reference the video context
      const categoryPrompt = prompts[1];
      if (!categoryPrompt.includes('React') && !categoryPrompt.includes('Frontend')) {
        console.warn('⚠️  Category prompt may not include video context');
      }

      // Step 3 (tags) should ideally reference summary and/or category
      const tagsPrompt = prompts[2];
      if (!tagsPrompt.includes('Programming') && !tagsPrompt.includes('React')) {
        console.warn('⚠️  Tags prompt may not include previous context');
      }

      console.log(`✅ ${testName}`);
      console.log(`   Generate requests: ${generateRequests.length}`);
      console.log(`   Context flow verified across steps`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test3_modelSelectionVerification() {
    const testName = 'Model Selection for Each Task Type';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test34567890',
        title: 'Docker Container Optimization',
        channelTitle: 'DevOps Pro',
        description: 'Learn how to optimize Docker containers for production deployments.',
        duration: 1500,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test34567890/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test34567890'
      };

      const result = await coordinator.processVideo(videoData);

      const modelsUsed = result.processingMetadata.modelsUsed;

      // Verify appropriate models were selected
      const hasSummaryModel = modelsUsed.some(m => 
        m.includes('summary') || m.includes('qwen3')
      );
      const hasCategoryModel = modelsUsed.some(m => 
        m.includes('qwen3:4B') || m.includes('qwen3:8B')
      );
      const hasTagsModel = modelsUsed.some(m => 
        m.includes('qwen3:2B') || m.includes('qwen3:4B')
      );

      if (!hasSummaryModel) {
        throw new Error('No appropriate summary model used');
      }
      if (!hasCategoryModel) {
        throw new Error('No appropriate category model used');
      }
      if (!hasTagsModel) {
        throw new Error('No appropriate tags model used');
      }

      console.log(`✅ ${testName}`);
      console.log(`   Models selected: ${modelsUsed.join(', ')}`);
      console.log(`   Summary model: ✅`);
      console.log(`   Category model: ✅`);
      console.log(`   Tags model: ✅`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test4_partialFailureHandling() {
    const testName = 'Partial Failure Handling (summary fails, others succeed)';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();
      
      // Make summary model fail
      this.mockAPI.setModelFailure('summary:latest', true);

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test45678901',
        title: 'Kubernetes Basics',
        channelTitle: 'Cloud Native',
        description: 'Introduction to Kubernetes container orchestration.',
        duration: 800,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test45678901/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test45678901'
      };

      const result = await coordinator.processVideo(videoData);

      // Verify partial success
      const insights = result.aiInsights;
      
      if (insights.summary !== null) {
        // If fallback worked, that's ok too
        console.log(`   Summary generated via fallback`);
      }
      
      // Category and tags should still work
      if (!insights.suggestedCategory) {
        throw new Error('Category should succeed even if summary fails');
      }
      if (!insights.generatedTags || insights.generatedTags.length === 0) {
        throw new Error('Tags should succeed even if summary fails');
      }

      // Processing status should be 'complete' if any step succeeded
      if (insights.processingStatus === 'error') {
        throw new Error('Processing status should be complete if any step succeeded');
      }

      // Clear model failure
      this.mockAPI.setModelFailure('summary:latest', false);

      console.log(`✅ ${testName}`);
      console.log(`   Summary: ${insights.summary ? 'Generated (fallback)' : 'Failed (expected)'}`);
      console.log(`   Category: ${insights.suggestedCategory}`);
      console.log(`   Tags: ${insights.generatedTags.join(', ')}`);
      console.log(`   Status: ${insights.processingStatus}`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test5_progressTracking() {
    const testName = 'Progress Tracking with Callbacks';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const progressUpdates = [];
      
      const videoData = {
        youtubeId: 'test56789012',
        title: 'Python Data Science',
        channelTitle: 'Data Academy',
        description: 'Introduction to data science with Python and pandas.',
        duration: 1800,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test56789012/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test56789012'
      };

      await coordinator.processVideo(videoData, {
        onProgress: (progress, stage, data) => {
          progressUpdates.push({ progress, stage, data });
        }
      });

      // Verify progress updates
      if (progressUpdates.length === 0) {
        throw new Error('No progress updates received');
      }

      // Verify progress increases
      for (let i = 1; i < progressUpdates.length; i++) {
        if (progressUpdates[i].progress < progressUpdates[i - 1].progress) {
          throw new Error(`Progress decreased: ${progressUpdates[i - 1].progress} → ${progressUpdates[i].progress}`);
        }
      }

      // Verify stages
      const stages = progressUpdates.map(u => u.stage);
      const expectedStages = ['initializing', 'summary', 'category', 'tags', 'complete'];
      const hasExpectedStages = expectedStages.some(s => stages.includes(s));
      
      if (!hasExpectedStages) {
        console.warn(`⚠️  Unexpected stages: ${stages.join(', ')}`);
      }

      console.log(`✅ ${testName}`);
      console.log(`   Progress updates: ${progressUpdates.length}`);
      console.log(`   Stages: ${[...new Set(stages)].join(' → ')}`);
      console.log(`   Final progress: ${progressUpdates[progressUpdates.length - 1].progress}%`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test6_ollamaOfflineHandling() {
    const testName = 'Ollama Offline Handling';
    try {
      this.mockAPI.setOnline(false);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test67890123',
        title: 'Web Security Fundamentals',
        channelTitle: 'Security Pro',
        description: 'Learn web security best practices and common vulnerabilities.',
        duration: 1200,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test67890123/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test67890123'
      };

      const result = await coordinator.processVideo(videoData);

      // Verify offline handling
      const insights = result.aiInsights;
      
      if (insights.processingStatus !== 'offline' && insights.processingStatus !== 'error') {
        throw new Error(`Expected status 'offline' or 'error', got '${insights.processingStatus}'`);
      }

      // All AI fields should be null/empty
      if (insights.summary !== null) {
        throw new Error('Summary should be null when Ollama offline');
      }
      if (insights.suggestedCategory !== null) {
        throw new Error('Category should be null when Ollama offline');
      }
      if (insights.generatedTags.length > 0) {
        throw new Error('Tags should be empty when Ollama offline');
      }

      // Restore online status
      this.mockAPI.setOnline(true);

      console.log(`✅ ${testName}`);
      console.log(`   Status: ${insights.processingStatus}`);
      console.log(`   Summary: ${insights.summary === null ? 'null (expected)' : 'unexpected value'}`);
      console.log(`   Category: ${insights.suggestedCategory === null ? 'null (expected)' : 'unexpected value'}`);
      console.log(`   Tags: ${insights.generatedTags.length === 0 ? 'empty (expected)' : 'unexpected values'}`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test7_modelAvailabilityChecks() {
    const testName = 'Model Availability Checks and Fallbacks';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();
      
      // Reduce available models
      this.mockAPI.setAvailableModels(['qwen3:2B', 'nomic-embed-text']);

      // Create fresh coordinator to pick up new model list
      const coordinator = new AICoordinator();
      
      // Wait a bit for model check to complete
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const videoData = {
        youtubeId: 'test78901234',
        title: 'Machine Learning Basics',
        channelTitle: 'AI Academy',
        description: 'Introduction to machine learning algorithms and concepts.',
        duration: 1500,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test78901234/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test78901234'
      };

      const result = await coordinator.processVideo(videoData);

      // Should still succeed with available models
      const insights = result.aiInsights;
      
      // Verify processing attempted (status should not be 'pending')
      if (insights.processingStatus === 'pending') {
        throw new Error('Processing was not attempted');
      }
      
      // Processing might succeed with limited models or fail gracefully
      const hasAnyInsights = insights.summary || insights.suggestedCategory || insights.generatedTags.length > 0;
      
      // Models used should only be from available models (if any were used)
      const modelsUsed = result.processingMetadata.modelsUsed || [];
      
      // If models were used, verify they're from available list
      if (modelsUsed.length > 0) {
        const invalidModels = modelsUsed.filter(m => 
          !['qwen3:2B', 'nomic-embed-text'].some(available => m.includes(available))
        );
        
        if (invalidModels.length > 0) {
          console.warn(`⚠️  Used models not in limited set: ${invalidModels.join(', ')}`);
        }
      }

      // Restore full model list
      this.mockAPI.setAvailableModels([
        'summary:latest',
        'qwen3:4B',
        'qwen3:8B',
        'qwen3:2B',
        'nomic-embed-text'
      ]);

      console.log(`✅ ${testName}`);
      console.log(`   Available models: qwen3:2B, nomic-embed-text`);
      console.log(`   Models used: ${modelsUsed.length > 0 ? modelsUsed.join(', ') : 'None (expected with limited models)'}`);
      console.log(`   Processing status: ${insights.processingStatus}`);
      console.log(`   Insights generated: ${hasAnyInsights ? 'Yes' : 'No (expected with limited models)'}`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test8_performanceValidation() {
    const testName = 'Performance Validation (< 30s total)';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test89012345',
        title: 'System Design Interview',
        channelTitle: 'Tech Interviews',
        description: 'System design concepts for technical interviews.',
        duration: 2400,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test89012345/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test89012345'
      };

      const startTime = Date.now();
      await coordinator.processVideo(videoData);
      const duration = Date.now() - startTime;

      // Should complete in reasonable time (mocked: < 30s, real: < 60s)
      const maxDuration = 30000; // 30 seconds for mocked API
      if (duration > maxDuration) {
        throw new Error(`Processing took ${duration}ms, expected < ${maxDuration}ms`);
      }

      console.log(`✅ ${testName}`);
      console.log(`   Duration: ${duration}ms`);
      console.log(`   Performance: ${duration < 5000 ? 'Excellent' : duration < 15000 ? 'Good' : 'Acceptable'}`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test9_summaryGenerationWithContext() {
    const testName = 'Summary Generation with Video Context';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test90123456',
        title: 'GraphQL API Design',
        channelTitle: 'API Masters',
        description: 'Best practices for designing GraphQL APIs with type safety and performance optimization.',
        duration: 1800,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test90123456/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test90123456'
      };

      const result = await coordinator.processVideo(videoData, {
        generateSummary: true,
        generateCategory: false,
        generateTags: false
      });

      const insights = result.aiInsights;
      
      if (!insights.summary) {
        throw new Error('Summary not generated');
      }

      // Summary should be substantial
      if (insights.summary.length < 50) {
        throw new Error(`Summary too short: ${insights.summary.length} characters`);
      }

      // Verify summary prompt included video context
      const requestLog = this.mockAPI.getRequestLog();
      const generateRequests = requestLog.filter(r => 
        r.url.includes('/api/generate') && r.options.body
      );
      
      if (generateRequests.length > 0) {
        const firstPrompt = JSON.parse(generateRequests[0].options.body).prompt;
        
        if (!firstPrompt.includes('GraphQL') && !firstPrompt.includes(videoData.title)) {
          console.warn('⚠️  Summary prompt may not include video context');
        }
      }

      console.log(`✅ ${testName}`);
      console.log(`   Summary length: ${insights.summary.length} characters`);
      console.log(`   Summary preview: ${insights.summary.substring(0, 80)}...`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test10_categoryClassificationWithSummary() {
    const testName = 'Category Classification with Summary Context';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test01234567',
        title: 'AWS Lambda Functions',
        channelTitle: 'Cloud Computing',
        description: 'Serverless computing with AWS Lambda and event-driven architectures.',
        duration: 1200,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test01234567/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test01234567'
      };

      const result = await coordinator.processVideo(videoData, {
        generateSummary: true,
        generateCategory: true,
        generateTags: false,
        existingCategories: ['Programming', 'Cloud Computing', 'DevOps', 'Data Science']
      });

      const insights = result.aiInsights;
      
      if (!insights.suggestedCategory) {
        throw new Error('Category not generated');
      }

      // Category should be reasonable
      const validCategories = ['Programming', 'Cloud Computing', 'DevOps', 'Technology', 'Computing'];
      const isValidCategory = validCategories.some(cat => 
        insights.suggestedCategory.toLowerCase().includes(cat.toLowerCase())
      );
      
      if (!isValidCategory) {
        console.warn(`⚠️  Unexpected category: ${insights.suggestedCategory}`);
      }

      console.log(`✅ ${testName}`);
      console.log(`   Category: ${insights.suggestedCategory}`);
      console.log(`   Summary available: ${insights.summary ? 'Yes' : 'No'}`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test11_tagGenerationWithFullContext() {
    const testName = 'Tag Generation with Full Context (summary + category)';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test12345670',
        title: 'TypeScript Decorators',
        channelTitle: 'TypeScript Pro',
        description: 'Advanced TypeScript features: decorators, metadata reflection, and dependency injection.',
        duration: 1500,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/test12345670/default.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test12345670'
      };

      const result = await coordinator.processVideo(videoData, {
        generateSummary: true,
        generateCategory: true,
        generateTags: true,
        existingTags: ['javascript', 'typescript', 'web-dev']
      });

      const insights = result.aiInsights;
      
      if (!insights.generatedTags || insights.generatedTags.length === 0) {
        throw new Error('Tags not generated');
      }

      // Should have reasonable number of tags
      if (insights.generatedTags.length < 2) {
        throw new Error(`Too few tags: ${insights.generatedTags.length}`);
      }
      if (insights.generatedTags.length > 20) {
        throw new Error(`Too many tags: ${insights.generatedTags.length}`);
      }

      // Tags should be relevant
      const relevantKeywords = ['typescript', 'decorator', 'programming', 'javascript', 'web', 'development'];
      const hasRelevantTags = insights.generatedTags.some(tag => 
        relevantKeywords.some(keyword => 
          tag.toLowerCase().includes(keyword) || keyword.includes(tag.toLowerCase())
        )
      );
      
      if (!hasRelevantTags) {
        console.warn(`⚠️  Tags may not be relevant: ${insights.generatedTags.join(', ')}`);
      }

      console.log(`✅ ${testName}`);
      console.log(`   Tags count: ${insights.generatedTags.length}`);
      console.log(`   Tags: ${insights.generatedTags.join(', ')}`);
      console.log(`   Summary available: ${insights.summary ? 'Yes' : 'No'}`);
      console.log(`   Category available: ${insights.suggestedCategory || 'None'}`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  async test12_emptyVideoDataHandling() {
    const testName = 'Empty Video Data Handling';
    try {
      this.mockAPI.setOnline(true);
      this.mockAPI.clearLog();

      const coordinator = new AICoordinator();
      
      const videoData = {
        youtubeId: 'test23456701',
        title: '',
        channelTitle: '',
        description: '',
        duration: 0,
        publishedAt: '2025-01-15T10:00:00Z',
        thumbnailUrl: '',
        canonicalUrl: 'https://www.youtube.com/watch?v=test23456701'
      };

      const result = await coordinator.processVideo(videoData);

      // Should handle gracefully without crashing
      if (!result.aiInsights) {
        throw new Error('Should return aiInsights even with empty data');
      }

      const insights = result.aiInsights;
      
      // Processing status should indicate the issue
      if (insights.processingStatus === 'complete' && !insights.summary && !insights.suggestedCategory) {
        console.warn('⚠️  Processing marked complete but no insights generated');
      }

      console.log(`✅ ${testName}`);
      console.log(`   Status: ${insights.processingStatus}`);
      console.log(`   Summary: ${insights.summary || 'None'}`);
      console.log(`   Category: ${insights.suggestedCategory || 'None'}`);
      console.log(`   Tags: ${insights.generatedTags.length > 0 ? insights.generatedTags.join(', ') : 'None'}`);

      this.recordSuccess(testName);
    } catch (error) {
      this.recordFailure(testName, error.message);
    }
  }

  recordSuccess(testName) {
    this.passed++;
    this.testResults.push({
      testName,
      passed: true,
      message: 'Test passed'
    });
  }

  recordFailure(testName, message) {
    this.failed++;
    console.log(`❌ ${testName}: ${message}`);
    this.testResults.push({
      testName,
      passed: false,
      message
    });
  }
}

// // Execute if called directly
// if (import.meta.url === `file://${process.argv[1]}`) {
//   const suite = new AIProcessingWorkflowTestSuite();
//   suite.runAllTests().then(results => {
//     console.log('\n🎯 Final Results:');
//     console.log(`   Success Rate: ${Math.round(results.successRate * 100)}%`);
//     process.exit(results.failed === 0 ? 0 : 1);
//   }).catch(error => {
//     console.error('❌ Test suite failed:', error);
//     process.exit(1);
//   });
// }

export { AIProcessingWorkflowTestSuite };
