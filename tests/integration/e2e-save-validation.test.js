/**
 * End-to-End Save Validation Test Suite
 * =======================================================================
 * Tests complete save workflow from preview modal → background → database
 * 
 * Coverage:
 * - Test 1: Save with AI insights (happy path)
 * - Test 2: Save without AI (offline mode)
 * - Test 3: Save with duplicate detection
 * - Test 4: Save with new category/tags
 * - Test 5: Validate database state matches v3 schema exactly
 * 
 * This test validates:
 * - PreviewData → RepositoryInput transformation
 * - VideoEntryRepository.create() execution
 * - Category/tag name → ID conversion
 * - Database schema v3 compliance
 * - Field alias population
 * - Required field initialization
 */

import { SaveWorkflowLogger } from '../../lib/SaveWorkflowLogger.js';
import { SaveDataValidator } from '../../lib/SaveDataValidator.js';
import { PreviewDataTransformer } from '../../lib/PreviewDataTransformer.js';
import { VideoEntryRepository } from '../../models/VideoEntryRepository.js';
import { CategoryRepository } from '../../models/CategoryRepository.js';
import { TagRepository } from '../../models/TagRepository.js';
import { setupMockIDB } from '../mocks/idb-mock.js';

class E2ESaveValidationTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.category = 'E2E Save Validation';

    // Initialize mock IndexedDB (Node has no native IDB) before constructing repos.
    setupMockIDB();

    // Initialize components
    this.logger = new SaveWorkflowLogger('e2e-test');
    this.validator = new SaveDataValidator();
    this.transformer = new PreviewDataTransformer();
    this.videoRepo = new VideoEntryRepository();
    this.categoryRepo = new CategoryRepository();
    this.tagRepo = new TagRepository();
  }

  async runTest(testName, testFunction) {
    try {
      console.log(`🔬 Testing: ${testName}`);
      await testFunction.call(this);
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

  /**
   * Test 1: Save with AI insights (happy path)
   * Tests complete workflow with Ollama online and generating AI insights
   */
  async testSaveWithAIInsights() {
    // 1. Create preview data (as would come from PreviewModal.getData())
    const previewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Rick Astley - Never Gonna Give You Up',
        channelTitle: 'Rick Astley',
        publishedAt: '2009-10-25T06:57:33Z',
        durationSeconds: 212,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        viewCount: 1400000000
      },
      aiInsights: {
        summary: 'Classic music video from the 1980s featuring Rick Astley performing his hit song.',
        suggestedCategory: 'Music', // Category NAME (will be converted to ID)
        generatedTags: ['80s music', 'pop', 'rick astley'], // Tag NAMES (will be converted to IDs)
        confidence: 0.95,
        processingStatus: 'complete',
        generatedAt: '2025-10-21T10:00:00Z'
      },
      userInputs: {
        collections: ['favorites'],
        tags: ['classic', 'nostalgia'], // User tag NAMES
        notes: 'Great throwback music video',
        naturalLanguageInput: 'Save this classic 80s music video',
        findConnections: true
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    // 2. Validate input using SaveDataValidator
    const inputValidation = this.validator.validateInput(previewData);
    if (!inputValidation.valid) {
      throw new Error(`Input validation failed: ${inputValidation.errors.join(', ')}`);
    }

    // 3. Transform using PreviewDataTransformer
    const transformedData = this.transformer.transform(previewData);

    // Verify transformation
    if (transformedData.durationSeconds !== 212) {
      throw new Error('durationSeconds field should be set');
    }
    if (!Array.isArray(transformedData.collections)) {
      throw new Error('collections not converted to array');
    }
    if (!transformedData.aiInsights.directionalSummaries) {
      throw new Error('directionalSummaries not initialized');
    }

    // 4. Validate transformation
    const transformValidation = this.validator.validateTransformation(transformedData);
    if (!transformValidation.valid) {
      throw new Error(`Transformation validation failed: ${transformValidation.errors.join(', ')}`);
    }

    // 5. Save using VideoEntryRepository
    const savedEntry = await this.videoRepo.create(transformedData);

    // 6. Validate post-save
    const postSaveValidation = await this.validator.validatePostSave(savedEntry, previewData);
    if (!postSaveValidation.valid) {
      throw new Error(`Post-save validation failed: ${postSaveValidation.issues.join(', ')}`);
    }

    // 7. Verify v3 schema compliance
    this.assertV3SchemaCompliance(savedEntry);

    // 8. Verify category is ID not name (PERSISTED name: create() stores suggestedCategoryId).
    // Read the persisted key, and require it to be set — reading the input-layer
    // `suggestedCategory` here yielded undefined, making this check vacuous.
    if (!savedEntry.aiInsights.suggestedCategoryId) {
      throw new Error('suggestedCategoryId not set on saved entry');
    }
    if (savedEntry.aiInsights.suggestedCategoryId === 'Music') {
      throw new Error('suggestedCategoryId should be ID (UUID) not name');
    }

    // 9. Verify tags are IDs not names (UUIDs)
    if (savedEntry.tags && savedEntry.tags.length > 0) {
      for (const tagId of savedEntry.tags) {
        // Tag IDs are UUIDs, verify it's not the original name
        if (tagId === 'classic' || tagId === 'nostalgia' || tagId === '80s music' || tagId === 'pop' || tagId === 'rick astley') {
          throw new Error(`Tag should be ID (UUID) not name: "${tagId}"`);
        }
      }
    }

    // 10. Verify category usage count incremented (must resolve; was findById(undefined) → null → skipped)
    const category = await this.categoryRepo.findById(savedEntry.aiInsights.suggestedCategoryId);
    if (!category) {
      throw new Error('Category not found for suggestedCategoryId');
    }
    if (category.usageCount < 1) {
      throw new Error('Category usage count not incremented');
    }

    // 11. Verify tag usage counts incremented
    for (const tagId of savedEntry.tags) {
      const tag = await this.tagRepo.findById(tagId);
      if (tag && tag.usageCount < 1) {
        throw new Error(`Tag usage count not incremented for ${tagId}`);
      }
    }

    console.log(`     ✓ Entry saved with videoEntryId: ${savedEntry.videoEntryId}`);
    console.log(`     ✓ Category converted: Music → ${savedEntry.aiInsights.suggestedCategoryId}`);
    console.log(`     ✓ ${savedEntry.tags.length} tags converted to IDs`);
  }

  /**
   * Test 2: Save without AI (offline mode)
   * Tests save workflow when Ollama is offline
   */
  async testSaveWithoutAI() {
    const previewData = {
      metadata: {
        youtubeId: 'offline123',
        title: 'Offline Save Test Video',
        channelTitle: 'Test Channel',
        publishedAt: '2025-10-21T10:00:00Z',
        durationSeconds: 180,
        thumbnailUrl: 'https://i.ytimg.com/vi/offline123/hqdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=offline123'
      },
      aiInsights: null, // Ollama offline
      userInputs: {
        collections: ['default'],
        tags: ['manual-tag'],
        notes: 'Saved manually without AI',
        naturalLanguageInput: '',
        findConnections: false
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    // Transform and save
    const transformedData = this.transformer.transform(previewData);
    const savedEntry = await this.videoRepo.create(transformedData);

    // Verify offline structure (PERSISTED names: create() stores suggestedCategoryId /
    // suggestedTagIds, never the input-layer suggestedCategory / generatedTags)
    if (savedEntry.aiInsights.processingStatus !== 'offline') {
      throw new Error('processingStatus should be "offline"');
    }
    if (savedEntry.aiInsights.summary !== null) {
      throw new Error('summary should be null in offline mode');
    }
    if (savedEntry.aiInsights.suggestedCategoryId !== null) {
      throw new Error('suggestedCategoryId should be null in offline mode');
    }
    if (savedEntry.aiInsights.suggestedTagIds.length > 0) {
      throw new Error('suggestedTagIds should be empty in offline mode');
    }

    // Verify user tags still saved
    if (savedEntry.tags.length !== 1) {
      throw new Error('User tags not saved correctly');
    }

    console.log(`     ✓ Entry saved without AI insights`);
    console.log(`     ✓ processingStatus: ${savedEntry.aiInsights.processingStatus}`);
  }

  /**
   * Test 3: Save with duplicate detection
   * Tests that duplicate videos are detected by youtubeId
   */
  async testSaveWithDuplicateDetection() {
    const youtubeId = 'duplicate789';

    // First save
    const previewData1 = {
      metadata: {
        youtubeId,
        title: 'Original Video',
        channelTitle: 'Test Channel',
        publishedAt: '2025-10-21T10:00:00Z',
        durationSeconds: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/duplicate789/hqdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=duplicate789'
      },
      aiInsights: null,
      userInputs: {
        collections: ['default'],
        tags: [],
        notes: 'First save'
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    const transformed1 = this.transformer.transform(previewData1);
    const entry1 = await this.videoRepo.create(transformed1);

    // Second save (duplicate)
    const existingEntry = await this.videoRepo.findByYoutubeId(youtubeId);

    if (!existingEntry) {
      throw new Error('Duplicate detection failed - entry not found');
    }
    if (existingEntry.videoEntryId !== entry1.videoEntryId) {
      throw new Error('Duplicate detection returned wrong entry');
    }

    console.log(`     ✓ Duplicate detected: ${existingEntry.videoEntryId}`);
  }

  /**
   * Test 4: Save with new category/tags
   * Tests that new categories and tags are created via getOrCreate()
   */
  async testSaveWithNewCategoryTags() {
    const uniqueCategory = `TestCategory_${Date.now()}`;
    const uniqueTag1 = `test-tag-1-${Date.now()}`;
    const uniqueTag2 = `test-tag-2-${Date.now()}`;

    const previewData = {
      metadata: {
        youtubeId: `newcat${Date.now()}`,
        title: 'New Category/Tags Test',
        channelTitle: 'Test Channel',
        publishedAt: '2025-10-21T10:00:00Z',
        durationSeconds: 90,
        thumbnailUrl: 'https://i.ytimg.com/vi/test123/hqdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123'
      },
      aiInsights: {
        summary: 'Test summary',
        suggestedCategory: uniqueCategory, // New category
        generatedTags: [uniqueTag1, uniqueTag2], // New tags
        confidence: 0.8,
        processingStatus: 'complete',
        generatedAt: new Date().toISOString()
      },
      userInputs: {
        collections: ['default'],
        tags: [],
        notes: ''
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    const transformedData = this.transformer.transform(previewData);
    const savedEntry = await this.videoRepo.create(transformedData);

    // Verify category created (PERSISTED name: create() stores suggestedCategoryId)
    const category = await this.categoryRepo.findById(savedEntry.aiInsights.suggestedCategoryId);
    if (!category) {
      throw new Error('Category not created');
    }
    if (category.name !== uniqueCategory) {
      throw new Error('Category name mismatch');
    }

    // Verify tags created (PERSISTED name: create() stores suggestedTagIds)
    for (const tagId of savedEntry.aiInsights.suggestedTagIds) {
      const tag = await this.tagRepo.findById(tagId);
      if (!tag) {
        throw new Error(`Tag not created: ${tagId}`);
      }
      if (![uniqueTag1, uniqueTag2].includes(tag.name)) {
        throw new Error(`Tag name mismatch: ${tag.name}`);
      }
    }

    console.log(`     ✓ Category created: ${uniqueCategory} → ${category.categoryId}`);
    console.log(`     ✓ ${savedEntry.aiInsights.suggestedTagIds.length} tags created`);
  }

  /**
   * Test 5: Validate database state matches v3 schema exactly
   * Comprehensive validation of all v3 schema requirements
   */
  async testDatabaseSchemaV3Compliance() {
    const previewData = {
      metadata: {
        youtubeId: 'v3schema456',
        title: 'V3 Schema Compliance Test',
        channelTitle: 'Schema Test Channel',
        publishedAt: '2025-10-21T10:00:00Z',
        durationSeconds: 300,
        thumbnailUrl: 'https://i.ytimg.com/vi/v3schema456/hqdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=v3schema456',
        viewCount: 1000
      },
      aiInsights: {
        summary: 'Complete AI insights for schema test',
        suggestedCategory: 'Technology',
        generatedTags: ['javascript', 'testing', 'schema'],
        confidence: 0.9,
        processingStatus: 'complete',
        generatedAt: new Date().toISOString()
      },
      userInputs: {
        collections: ['default', 'favorites'],
        tags: ['user-tag'],
        notes: 'Schema compliance test notes',
        naturalLanguageInput: 'Test v3 schema',
        findConnections: true
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    const transformedData = this.transformer.transform(previewData);
    const savedEntry = await this.videoRepo.create(transformedData);

    // Validate all v3 schema fields
    this.assertV3SchemaCompliance(savedEntry);

    // Verify required structures initialized
    if (!savedEntry.connections) {
      throw new Error('connections object not initialized');
    }
    if (!savedEntry.connections.relatedVideos) {
      throw new Error('connections.relatedVideos not initialized');
    }
    if (!savedEntry.connections.similarityScores) {
      throw new Error('connections.similarityScores not initialized');
    }
    if (!savedEntry.connections.learningPath) {
      throw new Error('connections.learningPath not initialized');
    }

    if (!savedEntry.uiMetadata) {
      throw new Error('uiMetadata object not initialized');
    }
    if (!Array.isArray(savedEntry.uiMetadata.searchKeywords)) {
      throw new Error('uiMetadata.searchKeywords not initialized');
    }
    if (!Array.isArray(savedEntry.uiMetadata.editHistory)) {
      throw new Error('uiMetadata.editHistory not initialized');
    }

    if (!savedEntry.aiInsights.directionalSummaries) {
      throw new Error('aiInsights.directionalSummaries not initialized');
    }

    // Verify watch tracking initialized
    if (savedEntry.watchStatus !== 'unwatched') {
      throw new Error('watchStatus not initialized to "unwatched"');
    }
    if (savedEntry.watchPercent !== 0) {
      throw new Error('watchPercent not initialized to 0');
    }

    // Verify timestamps
    if (!savedEntry.createdAt) {
      throw new Error('createdAt not set');
    }
    if (!savedEntry.updatedAt) {
      throw new Error('updatedAt not set');
    }

    console.log(`     ✓ All v3 schema fields present and valid`);
    console.log(`     ✓ Required structures initialized`);
    console.log(`     ✓ Watch tracking initialized`);
    console.log(`     ✓ Timestamps set`);
  }

  /**
   * Helper: Assert v3 schema compliance
   */
  assertV3SchemaCompliance(entry) {
    const requiredFields = [
      'videoEntryId',
      'youtubeId',
      'canonicalUrl',
      'title',
      'channelTitle',
      'publishedAt',
      'durationSeconds',
      'thumbnailUrl',
      'collections',
      'tags',
      'notes',
      'watchStatus',
      'watchPercent',
      'aiInsights',
      'connections',
      'uiMetadata',
      'createdAt',
      'updatedAt'
    ];

    for (const field of requiredFields) {
      if (!(field in entry)) {
        throw new Error(`Missing v3 schema field: ${field}`);
      }
    }

    // Verify field types
    if (typeof entry.videoEntryId !== 'string') {
      throw new Error('videoEntryId must be string');
    }
    // Note: VideoEntryRepository uses UUID format, not "ve_" prefix
    if (entry.videoEntryId.length < 10) {
      throw new Error('videoEntryId must be a valid UUID');
    }
    if (!Array.isArray(entry.collections)) {
      throw new Error('collections must be array');
    }
    if (!Array.isArray(entry.tags)) {
      throw new Error('tags must be array');
    }
    if (typeof entry.durationSeconds !== 'number') {
      throw new Error('durationSeconds must be number');
    }

    // Verify aiInsights structure.
    // NOTE: these are the PERSISTED names. `suggestedCategory` / `generatedTags` are
    // INPUT-layer names (repository-input.schema.json: "Category NAME (repository converts
    // to ID)"); create() stores only the ID-shaped `suggestedCategoryId` / `suggestedTagIds`.
    const aiRequiredFields = [
      'summary',
      'suggestedCategoryId',
      'suggestedTagIds',
      'directionalSummaries',
      'confidence',
      'processingStatus',
      'lastProcessed',
      'ollamaModel',
      'promptVersion',
      'errorMessage'
    ];

    for (const field of aiRequiredFields) {
      if (!(field in entry.aiInsights)) {
        throw new Error(`Missing aiInsights field: ${field}`);
      }
    }

    // Verify directionalSummaries structure
    const directions = ['technical', 'educational', 'business', 'research', 'personal', 'creative'];
    for (const dir of directions) {
      if (!(dir in entry.aiInsights.directionalSummaries)) {
        throw new Error(`Missing directionalSummaries.${dir}`);
      }
    }
  }

  /**
   * Test runner
   */
  async runAllTests() {
    console.log(`\n📋 ${this.category}`);
    console.log('='.repeat(50));

    await this.runTest('Test 1: Save with AI insights (happy path)', this.testSaveWithAIInsights);
    await this.runTest('Test 2: Save without AI (offline mode)', this.testSaveWithoutAI);
    await this.runTest('Test 3: Save with duplicate detection', this.testSaveWithDuplicateDetection);
    await this.runTest('Test 4: Save with new category/tags', this.testSaveWithNewCategoryTags);
    await this.runTest('Test 5: Database state matches v3 schema exactly', this.testDatabaseSchemaV3Compliance);

    return this.getSummary();
  }

  getSummary() {
    const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);
    const successRate = this.results.length > 0 ? this.passed / this.results.length : 0;

    console.log('\n' + '='.repeat(50));
    console.log(`📊 ${this.category} Summary`);
    console.log(`Total: ${this.results.length} | Passed: ${this.passed} | Failed: ${this.failed}`);
    console.log(`Success Rate: ${Math.round(successRate * 100)}%`);
    console.log(`Duration: ${duration}s`);

    if (this.failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.results
        .filter(r => !r.passed)
        .forEach(r => console.log(`   - ${r.testName}: ${r.message}`));
    }

    return {
      category: this.category,
      total: this.results.length,
      passed: this.passed,
      failed: this.failed,
      duration: parseFloat(duration),
      successRate,
      results: this.results
    };
  }
}

// Export for test runner
export { E2ESaveValidationTestSuite };

// CLI execution
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('e2e-save-validation.test.js')) {
  const suite = new E2ESaveValidationTestSuite();
  suite.runAllTests().then(results => {
    process.exit(results.failed > 0 ? 1 : 0);
  }).catch(error => {
    console.error('❌ Test suite crashed:', error);
    process.exit(1);
  });
}
