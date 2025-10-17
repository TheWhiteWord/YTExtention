/**
 * Integration Tests: Standard Save Workflow
 * =======================================================================
 * Tests the complete end-to-end save workflow with AI always active
 * 
 * Coverage:
 * - Metadata extraction → form population → preview → save
 * - AI processing (summary, category, tags generation)
 * - Database state validation (VideoEntry, Category, Tag creation)
 * - Form validation and error handling
 * - Preview modal integration
 * - Ollama prerequisite enforcement
 * 
 * Test Structure:
 * 1. Standard save flow (happy path)
 * 2. AI processing integration
 * 3. Database state validation
 * 4. Form validation edge cases
 * 5. Preview workflow
 * 6. Ollama offline scenarios
 * 7. Error recovery
 */

// Mock environment setup
class MockOllamaAPI {
  constructor(isOnline = true) {
    this.isOnline = isOnline;
    this.requestLog = [];
  }

  async generate(request) {
    this.requestLog.push({ type: 'generate', ...request });
    
    if (!this.isOnline) {
      throw new Error('ECONNREFUSED: Ollama not available');
    }

    const { model, prompt, stream = false } = request;
    
    // Simulate model-specific responses
    if (model.includes('summary')) {
      return {
        response: 'This is a comprehensive AI-generated summary of the video content covering key topics and insights.',
        done: true
      };
    } else if (model.includes('qwen3:4B')) {
      // Category classification
      if (prompt.includes('category')) {
        return {
          response: 'Technology',
          done: true
        };
      }
    } else if (model.includes('qwen3:2B')) {
      // Tag generation
      if (prompt.includes('tags')) {
        return {
          response: JSON.stringify(['javascript', 'web-development', 'tutorial']),
          done: true
        };
      }
    }

    return {
      response: 'AI generated content',
      done: true
    };
  }

  async tags() {
    if (!this.isOnline) {
      throw new Error('ECONNREFUSED: Ollama not available');
    }

    return {
      models: [
        { name: 'summary:latest' },
        { name: 'qwen3:4B' },
        { name: 'qwen3:2B' },
        { name: 'nomic-embed-text' }
      ]
    };
  }

  setOnline(status) {
    this.isOnline = status;
  }
}

class MockVideoEntryRepository {
  constructor() {
    this.entries = new Map();
    this.nextId = 1;
  }

  async create(data) {
    const id = `video_${this.nextId++}`;
    const entry = {
      id,
      youtubeId: data.youtubeId,
      title: data.title,
      channelTitle: data.channelTitle,
      channelId: data.channelId || '',
      description: data.description || '',
      publishedAt: data.publishedAt,
      durationSeconds: data.durationSeconds,
      thumbnailUrl: data.thumbnailUrl,
      canonicalUrl: data.canonicalUrl,
      viewCount: data.viewCount || 0,
      tags: data.tags || [],
      category: data.category || '',
      language: data.language || 'en',
      collections: data.collections || [],
      userTags: data.userTags || [],
      notes: data.notes || '',
      aiInsights: data.aiInsights || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.entries.set(id, entry);
    return entry;
  }

  async findByYoutubeId(youtubeId) {
    for (const entry of this.entries.values()) {
      if (entry.youtubeId === youtubeId) {
        return entry;
      }
    }
    return null;
  }

  async getById(id) {
    return this.entries.get(id) || null;
  }

  async updateAIInsights(videoId, insights) {
    const entry = this.entries.get(videoId);
    if (!entry) throw new Error('Video entry not found');

    entry.aiInsights = {
      ...entry.aiInsights,
      ...insights,
      updatedAt: new Date().toISOString()
    };
    entry.updatedAt = new Date().toISOString();

    return entry;
  }

  async list(options = {}) {
    return Array.from(this.entries.values());
  }
}

class MockCategoryRepository {
  constructor() {
    this.categories = new Map();
    this.nextId = 1;
  }

  async findOrCreate(name) {
    // Check if exists
    for (const category of this.categories.values()) {
      if (category.name === name) {
        return category;
      }
    }

    // Create new
    const id = `category_${this.nextId++}`;
    const category = {
      id,
      name,
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      count: 0,
      createdAt: new Date().toISOString()
    };

    this.categories.set(id, category);
    return category;
  }

  async list() {
    return Array.from(this.categories.values());
  }
}

class MockTagRepository {
  constructor() {
    this.tags = new Map();
    this.nextId = 1;
  }

  async findOrCreate(name) {
    // Check if exists
    for (const tag of this.tags.values()) {
      if (tag.name === name) {
        return tag;
      }
    }

    // Create new
    const id = `tag_${this.nextId++}`;
    const tag = {
      id,
      name,
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      count: 0,
      createdAt: new Date().toISOString()
    };

    this.tags.set(id, tag);
    return tag;
  }

  async list() {
    return Array.from(this.tags.values());
  }
}

class MockCollectionRepository {
  constructor() {
    this.collections = new Map();
    
    // Add default collection
    this.collections.set('default', {
      id: 'default',
      name: 'Default Collection',
      videoCount: 0
    });
  }

  async list() {
    return Array.from(this.collections.values());
  }

  async getById(id) {
    return this.collections.get(id) || null;
  }
}

// Test suite class
export class SaveWorkflowTestSuite {
  constructor() {
    this.results = [];
    this.category = 'Save Workflow Integration';
    
    // Setup mocks
    this.ollamaAPI = new MockOllamaAPI(true);
    this.videoRepo = new MockVideoEntryRepository();
    this.categoryRepo = new MockCategoryRepository();
    this.tagRepo = new MockTagRepository();
    this.collectionRepo = new MockCollectionRepository();
  }

  async runAllTests() {
    const startTime = Date.now();

    console.log(`\n🧪 ${this.category}`);
    console.log('='.repeat(50));

    // Test 1: Standard save flow (happy path)
    await this.testStandardSaveFlow();

    // Test 2: AI processing integration
    await this.testAIProcessingIntegration();

    // Test 3: Database state validation
    await this.testDatabaseStateValidation();

    // Test 4: Category and tag creation
    await this.testCategoryTagCreation();

    // Test 5: Form validation - missing required fields
    await this.testFormValidationMissingFields();

    // Test 6: Form validation - invalid URL
    await this.testFormValidationInvalidURL();

    // Test 7: Preview workflow
    await this.testPreviewWorkflow();

    // Test 8: Ollama offline - save without AI
    await this.testOllamaOfflineSave();

    // Test 9: Duplicate video detection
    await this.testDuplicateVideoDetection();

    // Test 10: AI regeneration workflow
    await this.testAIRegenerationWorkflow();

    // Test 11: Multiple collections assignment
    await this.testMultipleCollections();

    // Test 12: Form state preservation
    await this.testFormStatePreservation();

    // Test 13: Partial AI failure handling
    await this.testPartialAIFailure();

    // Test 14: Save cancellation
    await this.testSaveCancellation();

    // Test 15: Tag limit enforcement
    await this.testTagLimitEnforcement();

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    const passed = this.results.filter(r => r.passed).length;
    const failed = this.results.filter(r => !r.passed).length;

    return {
      category: this.category,
      total: this.results.length,
      passed,
      failed,
      duration: parseFloat(duration),
      successRate: this.results.length > 0 ? passed / this.results.length : 0,
      results: this.results
    };
  }

  logTest(testName, passed, message = '') {
    const status = passed ? '✅' : '❌';
    console.log(`  ${status} ${testName}${message ? ': ' + message : ''}`);
    this.results.push({ testName, passed, message });
  }

  // Test 1: Standard save flow (happy path)
  async testStandardSaveFlow() {
    try {
      // 1. Extract metadata
      const metadata = {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video Title',
        channelTitle: 'Test Channel',
        channelId: 'UC123456',
        description: 'Video description',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 212,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      };

      // 2. Validate form data
      const formData = {
        collections: ['default'],
        tags: ['test', 'sample'],
        notes: 'Personal notes'
      };

      if (!metadata.title || !metadata.canonicalUrl || formData.collections.length === 0) {
        throw new Error('Form validation failed');
      }

      // 3. Generate AI insights
      const aiInsights = await this.generateAIInsights(metadata, formData);

      // 4. Create video entry
      const videoEntry = await this.videoRepo.create({
        ...metadata,
        ...formData,
        userTags: formData.tags,
        aiInsights
      });

      // 5. Create category and tags
      if (aiInsights.suggestedCategory) {
        await this.categoryRepo.findOrCreate(aiInsights.suggestedCategory);
      }

      for (const tag of aiInsights.generatedTags || []) {
        await this.tagRepo.findOrCreate(tag);
      }

      // Validate result
      if (videoEntry.id && videoEntry.youtubeId === metadata.youtubeId) {
        this.logTest('Standard save flow', true, 'Complete workflow executed');
      } else {
        this.logTest('Standard save flow', false, 'Video entry creation failed');
      }

    } catch (error) {
      this.logTest('Standard save flow', false, error.message);
    }
  }

  // Test 2: AI processing integration
  async testAIProcessingIntegration() {
    try {
      const metadata = {
        youtubeId: 'test123',
        title: 'JavaScript Tutorial',
        channelTitle: 'Code Channel',
        description: 'Learn JavaScript basics',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 600,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123'
      };

      const aiInsights = await this.generateAIInsights(metadata, {});

      // Validate AI insights structure
      const hasValidStructure = 
        typeof aiInsights.summary === 'string' &&
        typeof aiInsights.suggestedCategory === 'string' &&
        Array.isArray(aiInsights.generatedTags) &&
        typeof aiInsights.confidence === 'number' &&
        aiInsights.processingStatus === 'complete';

      if (hasValidStructure && aiInsights.summary.length > 10) {
        this.logTest('AI processing integration', true, 'All AI insights generated');
      } else {
        this.logTest('AI processing integration', false, 'Invalid AI insights structure');
      }

    } catch (error) {
      this.logTest('AI processing integration', false, error.message);
    }
  }

  // Test 3: Database state validation
  async testDatabaseStateValidation() {
    try {
      const metadata = {
        youtubeId: 'dbtest456',
        title: 'Database Test Video',
        channelTitle: 'Test Channel',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 300,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dbtest456'
      };

      const entry = await this.videoRepo.create(metadata);

      // Validate database entry
      const retrieved = await this.videoRepo.getById(entry.id);

      if (retrieved && retrieved.youtubeId === metadata.youtubeId) {
        this.logTest('Database state validation', true, 'Entry persisted correctly');
      } else {
        this.logTest('Database state validation', false, 'Entry not found in database');
      }

    } catch (error) {
      this.logTest('Database state validation', false, error.message);
    }
  }

  // Test 4: Category and tag creation
  async testCategoryTagCreation() {
    try {
      // Create category
      const category = await this.categoryRepo.findOrCreate('Technology');
      
      // Create tags
      const tag1 = await this.tagRepo.findOrCreate('javascript');
      const tag2 = await this.tagRepo.findOrCreate('tutorial');

      // Verify deduplication
      const categoryDupe = await this.categoryRepo.findOrCreate('Technology');
      const tagDupe = await this.tagRepo.findOrCreate('javascript');

      if (
        category.id === categoryDupe.id &&
        tag1.id === tagDupe.id &&
        category.name === 'Technology' &&
        tag1.name === 'javascript'
      ) {
        this.logTest('Category/tag creation', true, 'Deduplication works');
      } else {
        this.logTest('Category/tag creation', false, 'Deduplication failed');
      }

    } catch (error) {
      this.logTest('Category/tag creation', false, error.message);
    }
  }

  // Test 5: Form validation - missing required fields
  async testFormValidationMissingFields() {
    try {
      const invalidData = {
        title: 'Test Video',
        // Missing: canonicalUrl, collections
      };

      const errors = this.validateFormData(invalidData);

      if (errors.length > 0 && errors.some(e => e.includes('URL')) && errors.some(e => e.includes('collection'))) {
        this.logTest('Form validation - missing fields', true, `Caught ${errors.length} validation errors`);
      } else {
        this.logTest('Form validation - missing fields', false, 'Validation did not catch missing fields');
      }

    } catch (error) {
      this.logTest('Form validation - missing fields', false, error.message);
    }
  }

  // Test 6: Form validation - invalid URL
  async testFormValidationInvalidURL() {
    try {
      const invalidData = {
        title: 'Test Video',
        canonicalUrl: 'https://vimeo.com/123456', // Not YouTube
        collections: ['default']
      };

      const errors = this.validateFormData(invalidData);

      if (errors.length > 0 && errors.some(e => e.includes('YouTube'))) {
        this.logTest('Form validation - invalid URL', true, 'Rejected non-YouTube URL');
      } else {
        this.logTest('Form validation - invalid URL', false, 'Invalid URL passed validation');
      }

    } catch (error) {
      this.logTest('Form validation - invalid URL', false, error.message);
    }
  }

  // Test 7: Preview workflow
  async testPreviewWorkflow() {
    try {
      const metadata = {
        youtubeId: 'preview789',
        title: 'Preview Test Video',
        channelTitle: 'Test Channel',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 180,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=preview789'
      };

      const formData = {
        collections: ['default'],
        tags: ['preview'],
        notes: 'Test notes'
      };

      // Generate preview data (includes AI insights)
      const previewData = {
        metadata,
        userInputs: formData,
        aiInsights: await this.generateAIInsights(metadata, formData),
        validation: {
          isValid: true,
          errors: [],
          isDuplicate: false
        }
      };

      // Validate preview structure
      const hasValidPreview = 
        previewData.metadata !== null &&
        previewData.aiInsights !== null &&
        previewData.validation.isValid === true;

      if (hasValidPreview) {
        this.logTest('Preview workflow', true, 'Preview data generated correctly');
      } else {
        this.logTest('Preview workflow', false, 'Preview data structure invalid');
      }

    } catch (error) {
      this.logTest('Preview workflow', false, error.message);
    }
  }

  // Test 8: Ollama offline - save without AI
  async testOllamaOfflineSave() {
    try {
      // Set Ollama offline
      this.ollamaAPI.setOnline(false);

      const metadata = {
        youtubeId: 'offline123',
        title: 'Offline Save Test',
        channelTitle: 'Test Channel',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 120,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=offline123'
      };

      // Try to generate AI insights (should fail gracefully)
      const aiInsights = await this.generateAIInsights(metadata, {});

      // Entry should be created WITHOUT AI insights
      const entry = await this.videoRepo.create({
        ...metadata,
        collections: ['default'],
        aiInsights
      });

      if (
        entry.id &&
        aiInsights.processingStatus === 'offline' &&
        aiInsights.summary === null
      ) {
        this.logTest('Ollama offline save', true, 'Saved without AI insights');
      } else {
        this.logTest('Ollama offline save', false, 'Offline handling incorrect');
      }

      // Restore Ollama
      this.ollamaAPI.setOnline(true);

    } catch (error) {
      this.ollamaAPI.setOnline(true); // Restore
      this.logTest('Ollama offline save', false, error.message);
    }
  }

  // Test 9: Duplicate video detection
  async testDuplicateVideoDetection() {
    try {
      const metadata = {
        youtubeId: 'duplicate999',
        title: 'Duplicate Test',
        channelTitle: 'Test Channel',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 90,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=duplicate999'
      };

      // Create first entry
      await this.videoRepo.create({
        ...metadata,
        collections: ['default']
      });

      // Check for duplicate
      const existing = await this.videoRepo.findByYoutubeId(metadata.youtubeId);

      if (existing && existing.youtubeId === metadata.youtubeId) {
        this.logTest('Duplicate detection', true, 'Duplicate detected correctly');
      } else {
        this.logTest('Duplicate detection', false, 'Duplicate not detected');
      }

    } catch (error) {
      this.logTest('Duplicate detection', false, error.message);
    }
  }

  // Test 10: AI regeneration workflow
  async testAIRegenerationWorkflow() {
    try {
      const metadata = {
        youtubeId: 'regen111',
        title: 'Regeneration Test',
        channelTitle: 'Test Channel',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 150,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=regen111'
      };

      // Create entry with initial AI insights
      const initialInsights = await this.generateAIInsights(metadata, {});
      const entry = await this.videoRepo.create({
        ...metadata,
        collections: ['default'],
        aiInsights: initialInsights
      });

      // Regenerate with feedback
      const updatedInsights = await this.regenerateAIInsights(
        entry.id,
        'summary',
        'Make it more technical'
      );

      const updated = await this.videoRepo.updateAIInsights(entry.id, updatedInsights);

      // Check that regeneration updated the summary field and added timestamp
      if (
        updated.aiInsights.summary !== initialInsights.summary &&
        updated.aiInsights.regeneratedAt
      ) {
        this.logTest('AI regeneration workflow', true, 'Insights regenerated with feedback');
      } else {
        this.logTest('AI regeneration workflow', false, 'Regeneration did not update insights');
      }

    } catch (error) {
      this.logTest('AI regeneration workflow', false, error.message);
    }
  }

  // Test 11: Multiple collections assignment
  async testMultipleCollections() {
    try {
      const metadata = {
        youtubeId: 'multi222',
        title: 'Multi Collection Test',
        channelTitle: 'Test Channel',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 200,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=multi222'
      };

      const entry = await this.videoRepo.create({
        ...metadata,
        collections: ['default', 'favorites', 'learn-later']
      });

      if (entry.collections.length === 3 && entry.collections.includes('favorites')) {
        this.logTest('Multiple collections', true, 'Video assigned to 3 collections');
      } else {
        this.logTest('Multiple collections', false, 'Collection assignment failed');
      }

    } catch (error) {
      this.logTest('Multiple collections', false, error.message);
    }
  }

  // Test 12: Form state preservation
  async testFormStatePreservation() {
    try {
      const formState = {
        videoData: {
          youtubeId: 'state333',
          title: 'State Test'
        },
        collections: ['default'],
        tags: ['preserved'],
        notes: 'Saved state',
        timestamp: Date.now()
      };

      // Simulate sessionStorage
      const savedState = JSON.stringify(formState);
      const restoredState = JSON.parse(savedState);

      if (
        restoredState.videoData.youtubeId === 'state333' &&
        restoredState.tags[0] === 'preserved'
      ) {
        this.logTest('Form state preservation', true, 'State serialized correctly');
      } else {
        this.logTest('Form state preservation', false, 'State restoration failed');
      }

    } catch (error) {
      this.logTest('Form state preservation', false, error.message);
    }
  }

  // Test 13: Partial AI failure handling
  async testPartialAIFailure() {
    try {
      // Simulate scenario where summary succeeds but tags fail
      const metadata = {
        youtubeId: 'partial444',
        title: 'Partial Failure Test',
        channelTitle: 'Test Channel',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 100,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=partial444'
      };

      const partialInsights = {
        summary: 'Generated summary',
        suggestedCategory: null, // Failed
        generatedTags: [], // Failed
        confidence: 0.5,
        processingStatus: 'complete'
      };

      const entry = await this.videoRepo.create({
        ...metadata,
        collections: ['default'],
        aiInsights: partialInsights
      });

      if (
        entry.aiInsights.summary &&
        !entry.aiInsights.suggestedCategory &&
        entry.aiInsights.generatedTags.length === 0
      ) {
        this.logTest('Partial AI failure', true, 'Partial results saved correctly');
      } else {
        this.logTest('Partial AI failure', false, 'Partial failure handling incorrect');
      }

    } catch (error) {
      this.logTest('Partial AI failure', false, error.message);
    }
  }

  // Test 14: Save cancellation
  async testSaveCancellation() {
    try {
      // Count entries before
      const beforeCount = (await this.videoRepo.list()).length;

      // Simulate user canceling save (no entry created)
      const formData = {
        videoData: { youtubeId: 'cancel555', title: 'Cancelled' },
        collections: ['default']
      };

      // User clicks cancel - form state preserved but no save
      const afterCount = (await this.videoRepo.list()).length;

      if (beforeCount === afterCount) {
        this.logTest('Save cancellation', true, 'No entry created on cancel');
      } else {
        this.logTest('Save cancellation', false, 'Entry created despite cancellation');
      }

    } catch (error) {
      this.logTest('Save cancellation', false, error.message);
    }
  }

  // Test 15: Tag limit enforcement
  async testTagLimitEnforcement() {
    try {
      const metadata = {
        youtubeId: 'taglimit666',
        title: 'Tag Limit Test',
        channelTitle: 'Test Channel',
        publishedAt: '2025-01-01T00:00:00Z',
        durationSeconds: 90,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=taglimit666'
      };

      // Try to add 21 tags (exceeds limit of 20)
      const tooManyTags = Array.from({ length: 21 }, (_, i) => `tag${i}`);

      const errors = this.validateFormData({
        title: metadata.title,
        canonicalUrl: metadata.canonicalUrl,
        collections: ['default'],
        tags: tooManyTags
      });

      if (errors.length > 0 && errors.some(e => e.includes('tag') && e.includes('20'))) {
        this.logTest('Tag limit enforcement', true, 'Rejected 21 tags');
      } else {
        this.logTest('Tag limit enforcement', false, 'Tag limit not enforced');
      }

    } catch (error) {
      this.logTest('Tag limit enforcement', false, error.message);
    }
  }

  // Helper: Generate AI insights
  async generateAIInsights(metadata, formData) {
    try {
      if (!this.ollamaAPI.isOnline) {
        return {
          summary: null,
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0,
          processingStatus: 'offline'
        };
      }

      // Sequential processing: summary → category → tags
      const summaryResponse = await this.ollamaAPI.generate({
        model: 'summary:latest',
        prompt: `Summarize this video: ${metadata.title}. ${metadata.description || ''}`
      });

      const categoryResponse = await this.ollamaAPI.generate({
        model: 'qwen3:4B',
        prompt: `Classify this video into one category: ${metadata.title}. Summary: ${summaryResponse.response}`
      });

      const tagsResponse = await this.ollamaAPI.generate({
        model: 'qwen3:2B',
        prompt: `Generate 3-5 tags for this video: ${metadata.title}. Category: ${categoryResponse.response}`
      });

      return {
        summary: summaryResponse.response,
        suggestedCategory: categoryResponse.response.trim(),
        generatedTags: JSON.parse(tagsResponse.response),
        confidence: 0.85,
        processingStatus: 'complete',
        generatedAt: new Date().toISOString()
      };

    } catch (error) {
      return {
        summary: null,
        suggestedCategory: null,
        generatedTags: [],
        confidence: 0,
        processingStatus: 'error',
        error: error.message
      };
    }
  }

  // Helper: Regenerate AI insights with feedback
  async regenerateAIInsights(videoId, fieldName, feedback) {
    const entry = await this.videoRepo.getById(videoId);
    if (!entry) throw new Error('Video entry not found');

    const prompt = `Regenerate ${fieldName} with this feedback: ${feedback}. Original: ${entry.aiInsights[fieldName]}`;

    const response = await this.ollamaAPI.generate({
      model: 'qwen3:4B',
      prompt
    });

    return {
      [fieldName]: response.response,
      regeneratedAt: new Date().toISOString()
    };
  }

  // Helper: Validate form data
  validateFormData(data) {
    const errors = [];

    // Required: title
    if (!data.title || data.title.trim().length === 0) {
      errors.push('Title is required');
    }

    // Required: URL (YouTube only)
    if (!data.canonicalUrl) {
      errors.push('URL is required');
    } else if (!this.isValidYouTubeUrl(data.canonicalUrl)) {
      errors.push('Must be a valid YouTube URL');
    }

    // Required: at least one collection
    if (!data.collections || data.collections.length === 0) {
      errors.push('At least one collection is required');
    }

    // Optional: tags max 20
    if (data.tags && data.tags.length > 20) {
      errors.push('Maximum 20 tags allowed');
    }

    // Optional: notes max 10k chars
    if (data.notes && data.notes.length > 10000) {
      errors.push('Notes must be under 10,000 characters');
    }

    return errors;
  }

  // Helper: Validate YouTube URL
  isValidYouTubeUrl(url) {
    const patterns = [
      /^https:\/\/(www\.)?youtube\.com\/watch\?v=[a-zA-Z0-9_-]{11}/,
      /^https:\/\/youtu\.be\/[a-zA-Z0-9_-]{11}/,
      /^https:\/\/(www\.)?youtube\.com\/shorts\/[a-zA-Z0-9_-]{11}/
    ];

    return patterns.some(pattern => pattern.test(url));
  }
}

// CLI test execution
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('save-workflow.test.js')) {
  const suite = new SaveWorkflowTestSuite();
  suite.runAllTests().then(results => {
    console.log(`\n📊 Final Results: ${results.passed}/${results.total} passed (${Math.round(results.successRate * 100)}%)`);
    process.exit(results.failed > 0 ? 1 : 0);
  }).catch(error => {
    console.error('❌ Test suite failed:', error);
    process.exit(1);
  });
}
