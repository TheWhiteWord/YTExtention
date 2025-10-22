/**
 * Unit Tests: PreviewDataTransformer
 * Tests transformation from PreviewModal output to VideoEntryRepository input
 */

import { PreviewDataTransformer } from '../../../lib/PreviewDataTransformer.js';

export class PreviewDataTransformerTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error?.message || 'Unknown error');
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);

    if (passed) {
      this.passed += 1;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed += 1;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  // Test: Rename duration to durationSeconds
  async testDurationRename() {
    const transformer = new PreviewDataTransformer();
    
    const previewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 180,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: {
        collections: ['col1'],
        tags: [],
        notes: ''
      }
    };

    const result = transformer.transform(previewData);
    
    if (result.durationSeconds !== 180) {
      throw new Error('Should rename duration to durationSeconds');
    }
    
    if ('duration' in result) {
      throw new Error('Old duration field should not exist');
    }
  }

  // Test: Add directionalSummaries with all 6 directions
  async testDirectionalSummaries() {
    const transformer = new PreviewDataTransformer();
    
    const previewData = {
      metadata: {
        youtubeId: 'test123test',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test123test',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: {
        collections: ['col1'],
        tags: [],
        notes: ''
      },
      aiInsights: {
        summary: 'Test',
        confidence: 0.8,
        processingStatus: 'complete',
        generatedAt: '2023-01-01T00:00:00Z'
      }
    };

    const result = transformer.transform(previewData);
    
    const directions = ['technical', 'educational', 'business', 'research', 'personal', 'creative'];
    
    for (const direction of directions) {
      if (!(direction in result.aiInsights.directionalSummaries)) {
        throw new Error(`Missing direction: ${direction}`);
      }
    }
  }

  // Test: Add ollamaModel, promptVersion, errorMessage as null
  async testAdditionalAIFields() {
    const transformer = new PreviewDataTransformer();
    
    const previewData = {
      metadata: {
        youtubeId: 'test123test',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test123test',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: {
        collections: ['col1'],
        tags: [],
        notes: ''
      },
      aiInsights: {
        summary: 'Test',
        confidence: 0.8,
        processingStatus: 'complete',
        generatedAt: '2023-01-01T00:00:00Z'
      }
    };

    const result = transformer.transform(previewData);
    
    if (result.aiInsights.ollamaModel !== null) {
      throw new Error('ollamaModel should be null');
    }
    
    if (result.aiInsights.promptVersion !== null) {
      throw new Error('promptVersion should be null');
    }
    
    if (result.aiInsights.errorMessage !== null) {
      throw new Error('errorMessage should be null');
    }
  }

  // Test: Create offline AI insights when null
  async testOfflineAIInsights() {
    const transformer = new PreviewDataTransformer();
    
    const previewData = {
      metadata: {
        youtubeId: 'test123test',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test123test',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: {
        collections: ['col1'],
        tags: [],
        notes: ''
      },
      aiInsights: null
    };

    const result = transformer.transform(previewData);
    
    if (result.aiInsights.processingStatus !== 'offline') {
      throw new Error('Should set processingStatus to offline');
    }
    
    if (result.aiInsights.summary !== null) {
      throw new Error('Summary should be null in offline mode');
    }
  }

  // Test: Preserve category as NAME
  async testPreserveCategoryName() {
    const transformer = new PreviewDataTransformer();
    
    const previewData = {
      metadata: {
        youtubeId: 'test123test',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test123test',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: {
        collections: ['col1'],
        tags: [],
        notes: ''
      },
      aiInsights: {
        summary: 'Test',
        suggestedCategory: 'Technology',
        confidence: 0.8,
        processingStatus: 'complete',
        generatedAt: '2023-01-01T00:00:00Z'
      }
    };

    const result = transformer.transform(previewData);
    
    if (result.aiInsights.suggestedCategory !== 'Technology') {
      throw new Error('Should preserve category name');
    }
    
    if (result.aiInsights.suggestedCategory?.startsWith('cat_')) {
      throw new Error('Should not convert to ID (repository does that)');
    }
  }

  // Test: Preserve tags as NAMES
  async testPreserveTagNames() {
    const transformer = new PreviewDataTransformer();
    
    const previewData = {
      metadata: {
        youtubeId: 'test123test',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test123test',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: {
        collections: ['col1'],
        tags: ['javascript', 'testing'],
        notes: ''
      }
    };

    const result = transformer.transform(previewData);
    
    if (!Array.isArray(result.tags)) {
      throw new Error('Tags should be array');
    }
    
    if (result.tags[0] === 'javascript' && result.tags[0].startsWith('tag_')) {
      throw new Error('Should not convert tags to IDs');
    }
  }

  // Test: Throw error if youtubeId missing
  async testMissingYoutubeId() {
    const transformer = new PreviewDataTransformer();
    
    const invalidData = {
      metadata: {
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: {
        collections: ['col1']
      }
    };

    try {
      transformer.transform(invalidData);
      throw new Error('Should have thrown error for missing youtubeId');
    } catch (error) {
      if (!error.message.includes('youtubeId')) {
        throw new Error('Error should mention youtubeId');
      }
    }
  }

  // Test: Throw error if collections empty
  async testEmptyCollections() {
    const transformer = new PreviewDataTransformer();
    
    const invalidData = {
      metadata: {
        youtubeId: 'test123test',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test123test',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: {
        collections: []
      }
    };

    try {
      transformer.transform(invalidData);
      throw new Error('Should have thrown error for empty collections');
    } catch (error) {
      if (!error.message.includes('collections')) {
        throw new Error('Error should mention collections');
      }
    }
  }

  // Test: Validation detects missing fields
  async testValidationDetectsMissing() {
    const transformer = new PreviewDataTransformer();
    
    const incompleteData = {
      youtubeId: 'test123test',
      title: 'Test'
    };

    const result = transformer.validate(incompleteData);
    
    if (result.valid) {
      throw new Error('Should detect missing fields');
    }
    
    if (result.errors.length === 0) {
      throw new Error('Should have errors');
    }
  }

  // Test: Complete transformation workflow
  async testCompleteWorkflow() {
    const transformer = new PreviewDataTransformer();
    
    const previewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Rick Astley - Never Gonna Give You Up',
        channelTitle: 'Rick Astley',
        description: 'Official music video',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        publishedAt: '2009-10-25T06:57:33Z',
        duration: 212,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg'
      },
      userInputs: {
        collections: ['music'],
        tags: ['music', '80s'],
        notes: 'Classic'
      },
      aiInsights: {
        summary: 'Classic 1980s pop music',
        suggestedCategory: 'Music',
        generatedTags: ['pop'],
        confidence: 0.92,
        processingStatus: 'complete',
        generatedAt: '2023-10-21T10:30:00Z'
      }
    };

    const result = transformer.transform(previewData);
    const validation = transformer.validate(result);
    
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }
    
    if (result.durationSeconds !== 212) {
      throw new Error('Duration not transformed correctly');
    }
    
    if (!result.aiInsights.directionalSummaries.technical === undefined) {
      throw new Error('Missing directionalSummaries');
    }
  }

  async runAll() {
    console.log('\n📋 PreviewDataTransformer Test Suite');
    console.log('='.repeat(50));

    await this.runTest('Rename duration to durationSeconds', () => this.testDurationRename());
    await this.runTest('Add directionalSummaries', () => this.testDirectionalSummaries());
    await this.runTest('Add additional AI fields', () => this.testAdditionalAIFields());
    await this.runTest('Create offline AI insights', () => this.testOfflineAIInsights());
    await this.runTest('Preserve category name', () => this.testPreserveCategoryName());
    await this.runTest('Preserve tag names', () => this.testPreserveTagNames());
    await this.runTest('Throw on missing youtubeId', () => this.testMissingYoutubeId());
    await this.runTest('Throw on empty collections', () => this.testEmptyCollections());
    await this.runTest('Validation detects missing fields', () => this.testValidationDetectsMissing());
    await this.runTest('Complete transformation workflow', () => this.testCompleteWorkflow());

    const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);
    console.log('\n' + '='.repeat(50));
    console.log(`✅ Passed: ${this.passed} | ❌ Failed: ${this.failed} | ⏱️  ${duration}s`);

    return {
      passed: this.passed,
      failed: this.failed,
      total: this.passed + this.failed,
      duration: parseFloat(duration),
      results: this.results
    };
  }
}

// Allow running standalone
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new PreviewDataTransformerTestSuite();
  await suite.runAll();
}
