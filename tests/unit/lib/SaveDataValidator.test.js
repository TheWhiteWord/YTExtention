/**
 * Unit Tests: SaveDataValidator
 * Tests 3-layer validation: input → transformation → post-save
 */

import { SaveDataValidator } from '../../../lib/SaveDataValidator.js';

export class SaveDataValidatorTestSuite {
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

  // Test: Valid preview data passes input validation
  async testValidPreviewData() {
    const validator = new SaveDataValidator();
    
    const validData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 180,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/default.jpg',
        description: 'Test description'
      },
      userInputs: {
        collections: ['collection_1'],
        tags: ['test', 'validation'],
        notes: 'Test notes'
      },
      aiInsights: {
        summary: 'Test summary',
        confidence: 0.85,
        processingStatus: 'complete'
      }
    };

    const result = validator.validateInput(validData);
    
    if (!result.valid) {
      throw new Error(`Expected valid, got errors: ${result.errors.join(', ')}`);
    }
    
    if (result.errors.length !== 0) {
      throw new Error('Expected no errors');
    }
  }

  // Test: Missing youtubeId fails validation
  async testMissingYoutubeId() {
    const validator = new SaveDataValidator();
    
    const invalidData = {
      metadata: {
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test123',
        publishedAt: '2023-01-01T00:00:00Z',
        durationSeconds: 180,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: { collections: ['col1'] }
    };

    const result = validator.validateInput(invalidData);
    
    if (result.valid) {
      throw new Error('Should reject missing youtubeId');
    }
    
    if (!result.errors.some(e => e.includes('youtubeId'))) {
      throw new Error('Should have youtubeId error');
    }
  }

  // Test: Invalid youtubeId format
  async testInvalidYoutubeIdFormat() {
    const validator = new SaveDataValidator();
    
    const invalidData = {
      metadata: {
        youtubeId: 'invalid',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=test123',
        publishedAt: '2023-01-01T00:00:00Z',
        durationSeconds: 180,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: { collections: ['col1'] }
    };

    const result = validator.validateInput(invalidData);
    
    if (result.valid) {
      throw new Error('Should reject invalid youtubeId format');
    }
  }

  // Test: Empty collections array fails
  async testEmptyCollections() {
    const validator = new SaveDataValidator();
    
    const invalidData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test',
        channelTitle: 'Channel',
        canonicalUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
        publishedAt: '2023-01-01T00:00:00Z',
        duration: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg'
      },
      userInputs: { collections: [] }
    };

    const result = validator.validateInput(invalidData);
    
    if (result.valid) {
      throw new Error('Should reject empty collections');
    }
  }

  // Test: Valid transformation input
  async testValidTransformation() {
    const validator = new SaveDataValidator();
    
    const validInput = {
      youtubeId: 'dQw4w9WgXcQ',
      canonicalUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'Test',
      channelTitle: 'Channel',
      description: '',
      publishedAt: '2023-01-01T00:00:00Z',
      durationSeconds: 100,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      collections: ['col1'],
      tags: [],
      notes: '',
      aiInsights: {
        summary: null,
        suggestedCategory: null,
        generatedTags: [],
        directionalSummaries: {
          technical: null,
          educational: null,
          business: null,
          research: null,
          personal: null,
          creative: null
        },
        confidence: 0,
        processingStatus: 'offline',
        lastProcessed: null,
        ollamaModel: null,
        promptVersion: null,
        errorMessage: null
      }
    };

    const result = validator.validateTransformation(validInput);
    
    if (!result.valid) {
      throw new Error(`Expected valid, got errors: ${result.errors.join(', ')}`);
    }
  }

  // Test: Missing durationSeconds (not duration)
  async testMissingDurationSeconds() {
    const validator = new SaveDataValidator();
    
    const invalidInput = {
      youtubeId: 'dQw4w9WgXcQ',
      canonicalUrl: 'url',
      title: 'Test',
      channelTitle: 'Channel',
      description: '',
      publishedAt: '2023-01-01T00:00:00Z',
      // duration: 100, // Wrong field name
      thumbnailUrl: 'thumb',
      collections: ['col1'],
      tags: [],
      notes: '',
      aiInsights: {}
    };

    const result = validator.validateTransformation(invalidInput);
    
    if (result.valid) {
      throw new Error('Should reject missing durationSeconds');
    }
    
    if (!result.errors.some(e => e.includes('durationSeconds'))) {
      throw new Error('Should have durationSeconds error');
    }
  }

  // Test: Missing AI insights subfields
  async testMissingAIInsightsFields() {
    const validator = new SaveDataValidator();
    
    const invalidInput = {
      youtubeId: 'dQw4w9WgXcQ',
      canonicalUrl: 'url',
      title: 'Test',
      channelTitle: 'Channel',
      description: '',
      publishedAt: '2023-01-01T00:00:00Z',
      durationSeconds: 100,
      thumbnailUrl: 'thumb',
      collections: ['col1'],
      tags: [],
      notes: '',
      aiInsights: {
        summary: null
        // Missing many required fields
      }
    };

    const result = validator.validateTransformation(invalidInput);
    
    if (result.valid) {
      throw new Error('Should reject incomplete AI insights');
    }
    
    if (!result.errors.some(e => e.includes('directionalSummaries'))) {
      throw new Error('Should detect missing directionalSummaries');
    }
  }

  // Test: Valid post-save entry
  async testValidPostSave() {
    const validator = new SaveDataValidator();
    
    const validEntry = {
      videoEntryId: 'video_123',
      youtubeId: 'dQw4w9WgXcQ',
      canonicalUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
      url: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'Test',
      channelTitle: 'Channel',
      channel: 'Channel',
      durationSeconds: 100,
      duration: 100,
      publishedAt: '2023-01-01T00:00:00Z',
      publishDate: '2023-01-01T00:00:00Z',
      thumbnailUrl: 'thumb',
      thumbnail: 'thumb',
      collections: ['col1'],
      tags: ['tag_1'],
      aiInsights: {},
      connections: {},
      uiMetadata: {},
      createdAt: '2023-01-01T00:00:00Z',
      updatedAt: '2023-01-01T00:00:00Z',
      syncState: 'clean'
    };

    const result = validator.validatePostSave(validEntry);
    
    if (!result.valid) {
      throw new Error(`Expected valid, got issues: ${result.issues.join(', ')}`);
    }
  }

  // Test: Detect category stored as name not ID
  async testCategoryAsName() {
    const validator = new SaveDataValidator();
    
    const invalidEntry = {
      videoEntryId: 'video_123',
      youtubeId: 'test',
      canonicalUrl: 'url',
      url: 'url',
      channelTitle: 'Channel',
      channel: 'Channel',
      durationSeconds: 100,
      duration: 100,
      publishedAt: '2023-01-01',
      publishDate: '2023-01-01',
      thumbnailUrl: 'thumb',
      thumbnail: 'thumb',
      collections: ['col1'],
      tags: [],
      connections: {},
      uiMetadata: {},
      aiInsights: {
        suggestedCategory: 'Technology' // Should be cat_xxx
      },
      createdAt: '2023-01-01',
      updatedAt: '2023-01-01',
      syncState: 'clean'
    };

    const result = validator.validatePostSave(invalidEntry);
    
    if (result.valid) {
      throw new Error('Should detect category stored as name');
    }
    
    if (!result.issues.some(i => i.includes('suggestedCategory should be ID'))) {
      throw new Error('Should have category ID error');
    }
  }

  // Test: Detect tags stored as names not IDs
  async testTagsAsNames() {
    const validator = new SaveDataValidator();
    
    const invalidEntry = {
      videoEntryId: 'video_123',
      youtubeId: 'test',
      canonicalUrl: 'url',
      url: 'url',
      channelTitle: 'Channel',
      channel: 'Channel',
      durationSeconds: 100,
      duration: 100,
      publishedAt: '2023-01-01',
      publishDate: '2023-01-01',
      thumbnailUrl: 'thumb',
      thumbnail: 'thumb',
      collections: ['col1'],
      tags: ['javascript', 'testing'], // Should be tag_xxx
      connections: {},
      uiMetadata: {},
      aiInsights: {},
      createdAt: '2023-01-01',
      updatedAt: '2023-01-01',
      syncState: 'clean'
    };

    const result = validator.validatePostSave(invalidEntry);
    
    if (result.valid) {
      throw new Error('Should detect tags stored as names');
    }
    
    if (!result.issues.some(i => i.includes('Tag should be ID'))) {
      throw new Error('Should have tag ID error');
    }
  }

  async runAll() {
    console.log('\n📋 SaveDataValidator Test Suite');
    console.log('='.repeat(50));

    await this.runTest('Valid preview data', () => this.testValidPreviewData());
    await this.runTest('Missing youtubeId', () => this.testMissingYoutubeId());
    await this.runTest('Invalid youtubeId format', () => this.testInvalidYoutubeIdFormat());
    await this.runTest('Empty collections', () => this.testEmptyCollections());
    await this.runTest('Valid transformation', () => this.testValidTransformation());
    await this.runTest('Missing durationSeconds', () => this.testMissingDurationSeconds());
    await this.runTest('Missing AI insights fields', () => this.testMissingAIInsightsFields());
    await this.runTest('Valid post-save entry', () => this.testValidPostSave());
    await this.runTest('Category as name not ID', () => this.testCategoryAsName());
    await this.runTest('Tags as names not IDs', () => this.testTagsAsNames());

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
  const suite = new SaveDataValidatorTestSuite();
  await suite.runAll();
}
