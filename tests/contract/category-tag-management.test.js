// Contract Tests for Category and Tag Management
// Validates category-tag-management.schema.json operations with repositories

import categoryTagSchema from '../../specs/003-update-the-video/contracts/category-tag-management.schema.json' with { type: 'json' };
import { CategoryRepository } from '../../models/CategoryRepository.js';
import { TagRepository } from '../../models/TagRepository.js';
import { Category } from '../../models/Category.js';
import { Tag } from '../../models/Tag.js';
import { setupMockIDB } from '../mocks/idb-mock.js';

class CategoryTagContractTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    
    // Setup mock IDB for Node.js testing
    setupMockIDB();
    
    this.categoryRepo = new CategoryRepository();
    this.tagRepo = new TagRepository();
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

  // Schema validation helper
  validateSchema(data, schema, schemaName) {
    if (!data || typeof data !== 'object') {
      throw new Error(`${schemaName}: Data must be an object`);
    }

    if (!schema || !schema.properties) {
      throw new Error(`${schemaName}: Schema missing or invalid`);
    }

    const required = schema.required || [];
    
    // Check required fields
    for (const field of required) {
      if (!(field in data)) {
        throw new Error(`${schemaName}: Missing required field '${field}'`);
      }
    }

    // Validate field types and constraints
    for (const [field, value] of Object.entries(data)) {
      const fieldSchema = schema.properties[field];
      if (fieldSchema) {
        this.validateFieldType(value, fieldSchema, `${schemaName}.${field}`);
      }
    }
  }

  validateFieldType(value, fieldSchema, fieldPath) {
    if (fieldSchema.type) {
      const expectedType = fieldSchema.type;
      const actualType = Array.isArray(value) ? 'array' : typeof value;
      
      if (actualType !== expectedType) {
        throw new Error(`${fieldPath}: Expected ${expectedType}, got ${actualType}`);
      }
    }

    if (fieldSchema.enum && !fieldSchema.enum.includes(value)) {
      throw new Error(`${fieldPath}: Value '${value}' not in allowed enum values: ${fieldSchema.enum.join(', ')}`);
    }

    if (fieldSchema.minLength && typeof value === 'string' && value.length < fieldSchema.minLength) {
      throw new Error(`${fieldPath}: String length ${value.length} below minimum ${fieldSchema.minLength}`);
    }

    if (fieldSchema.maxLength && typeof value === 'string' && value.length > fieldSchema.maxLength) {
      throw new Error(`${fieldPath}: String length ${value.length} above maximum ${fieldSchema.maxLength}`);
    }

    if (fieldSchema.minimum && typeof value === 'number' && value < fieldSchema.minimum) {
      throw new Error(`${fieldPath}: Value ${value} below minimum ${fieldSchema.minimum}`);
    }

    if (fieldSchema.maximum && typeof value === 'number' && value > fieldSchema.maximum) {
      throw new Error(`${fieldPath}: Value ${value} above maximum ${fieldSchema.maximum}`);
    }

    if (fieldSchema.pattern && typeof value === 'string') {
      const regex = new RegExp(fieldSchema.pattern);
      if (!regex.test(value)) {
        throw new Error(`${fieldPath}: Value '${value}' does not match pattern ${fieldSchema.pattern}`);
      }
    }

    if (fieldSchema.type === 'array' && Array.isArray(value)) {
      if (fieldSchema.minItems && value.length < fieldSchema.minItems) {
        throw new Error(`${fieldPath}: Array length ${value.length} below minimum ${fieldSchema.minItems}`);
      }
      if (fieldSchema.maxItems && value.length > fieldSchema.maxItems) {
        throw new Error(`${fieldPath}: Array length ${value.length} above maximum ${fieldSchema.maxItems}`);
      }
    }
  }

  // Category Contract Tests

  async testCreateCategoryRequest() {
    const createRequest = {
      name: 'Programming',
      description: 'Videos about software development',
      color: '#3B82F6',
      icon: '💻'
    };

    const schema = categoryTagSchema.definitions.CreateCategoryRequest;
    this.validateSchema(createRequest, schema, 'CreateCategoryRequest');

    // Validate with repository
    const category = await this.categoryRepo.create({
      name: createRequest.name,
      description: createRequest.description,
      color: createRequest.color,
      icon: createRequest.icon
    });

    if (!category || !category.categoryId) {
      throw new Error('Category creation must return category with ID');
    }

    console.log(`     📊 CreateCategoryRequest validated with repository`);
  }

  async testCreateCategoryResponse() {
    const category = await this.categoryRepo.create({ name: 'Education', color: '#10B981' });
    
    const response = {
      success: true,
      category: {
        categoryId: category.categoryId,
        name: category.name,
        normalizedName: category.normalizedName,
        description: category.description,
        color: category.color,
        icon: category.icon,
        usageCount: category.usageCount,
        createdBy: category.createdBy
      },
      isDuplicate: false
    };

    const schema = categoryTagSchema.definitions.CreateCategoryResponse;
    this.validateSchema(response, schema, 'CreateCategoryResponse');

    // Test duplicate detection
    const duplicate = await this.categoryRepo.create({ name: 'EDUCATION' }); // Case-insensitive match
    const duplicateResponse = {
      success: true,
      category: {
        categoryId: duplicate.categoryId,
        name: duplicate.name,
        normalizedName: duplicate.normalizedName,
        description: duplicate.description,
        color: duplicate.color,
        icon: duplicate.icon,
        usageCount: duplicate.usageCount,
        createdBy: duplicate.createdBy
      },
      isDuplicate: true
    };

    if (duplicate.categoryId !== category.categoryId) {
      throw new Error('Duplicate category should return existing category');
    }

    console.log(`     📊 CreateCategoryResponse validated with deduplication`);
  }

  async testGetCategoriesRequest() {
    const getRequest = {
      sortBy: 'usageCount',
      limit: 50
    };

    const schema = categoryTagSchema.definitions.GetCategoriesRequest;
    this.validateSchema(getRequest, schema, 'GetCategoriesRequest');

    // Test with invalid sortBy (should fail)
    try {
      this.validateSchema({ sortBy: 'invalid' }, schema, 'GetCategoriesRequest');
      throw new Error('Should have failed with invalid sortBy');
    } catch (error) {
      if (!error.message.includes('not in allowed enum')) {
        throw error;
      }
    }

    console.log(`     📊 GetCategoriesRequest validated`);
  }

  async testGetCategoriesResponse() {
    // Create test categories
    await this.categoryRepo.create({ name: 'Science', color: '#8B5CF6' });
    await this.categoryRepo.create({ name: 'History', color: '#F59E0B' });
    
    const categories = await this.categoryRepo.getAll();
    
    const response = {
      success: true,
      categories: categories.map(cat => ({
        categoryId: cat.categoryId,
        name: cat.name,
        description: cat.description,
        color: cat.color,
        icon: cat.icon,
        usageCount: cat.usageCount,
        createdBy: cat.createdBy
      })),
      total: categories.length
    };

    const schema = categoryTagSchema.definitions.GetCategoriesResponse;
    this.validateSchema(response, schema, 'GetCategoriesResponse');

    console.log(`     📊 GetCategoriesResponse validated with ${categories.length} categories`);
  }

  // Tag Contract Tests

  async testCreateTagRequest() {
    const createRequest = {
      name: 'JavaScript'
    };

    const schema = categoryTagSchema.definitions.CreateTagRequest;
    this.validateSchema(createRequest, schema, 'CreateTagRequest');

    // Test with maximum length name (50 chars)
    const longName = 'A'.repeat(50);
    this.validateSchema({ name: longName }, schema, 'CreateTagRequest');

    // Test with invalid name (too long, should fail)
    try {
      const tooLong = 'A'.repeat(51);
      this.validateSchema({ name: tooLong }, schema, 'CreateTagRequest');
      throw new Error('Should have failed with name too long');
    } catch (error) {
      if (!error.message.includes('above maximum')) {
        throw error;
      }
    }

    console.log(`     📊 CreateTagRequest validated`);
  }

  async testCreateTagResponse() {
    const tag = await this.tagRepo.create({ name: 'TypeScript' });
    
    const response = {
      success: true,
      tag: {
        tagId: tag.tagId,
        name: tag.name,
        normalizedName: tag.normalizedName,
        usageCount: tag.usageCount,
        createdBy: tag.createdBy
      },
      isDuplicate: false
    };

    const schema = categoryTagSchema.definitions.CreateTagResponse;
    this.validateSchema(response, schema, 'CreateTagResponse');

    // Test duplicate detection
    const duplicate = await this.tagRepo.create({ name: 'typescript' }); // Case-insensitive
    const duplicateResponse = {
      success: true,
      tag: {
        tagId: duplicate.tagId,
        name: duplicate.name,
        normalizedName: duplicate.normalizedName,
        usageCount: duplicate.usageCount,
        createdBy: duplicate.createdBy
      },
      isDuplicate: true
    };

    if (duplicate.tagId !== tag.tagId) {
      throw new Error('Duplicate tag should return existing tag');
    }

    console.log(`     📊 CreateTagResponse validated with deduplication`);
  }

  async testSearchTagsRequest() {
    const searchRequest = {
      query: 'java',
      limit: 20,
      sortBy: 'usageCount'
    };

    const schema = categoryTagSchema.definitions.SearchTagsRequest;
    this.validateSchema(searchRequest, schema, 'SearchTagsRequest');

    // Test with minimum values
    this.validateSchema({ limit: 1 }, schema, 'SearchTagsRequest');

    // Test with maximum values
    this.validateSchema({ limit: 100 }, schema, 'SearchTagsRequest');

    // Test with invalid limit (should fail)
    try {
      this.validateSchema({ limit: 101 }, schema, 'SearchTagsRequest');
      throw new Error('Should have failed with limit too high');
    } catch (error) {
      if (!error.message.includes('above maximum')) {
        throw error;
      }
    }

    console.log(`     📊 SearchTagsRequest validated`);
  }

  async testSearchTagsResponse() {
    // Create test tags
    await this.tagRepo.create({ name: 'JavaScript' });
    await this.tagRepo.create({ name: 'Java' });
    await this.tagRepo.create({ name: 'Python' });
    
    const tags = await this.tagRepo.search('java');
    
    const response = {
      success: true,
      tags: tags.map(tag => ({
        tagId: tag.tagId,
        name: tag.name,
        usageCount: tag.usageCount,
        relatedTags: tag.relatedTags
      })),
      hasMore: false,
      total: tags.length
    };

    const schema = categoryTagSchema.definitions.SearchTagsResponse;
    this.validateSchema(response, schema, 'SearchTagsResponse');

    if (tags.length !== 2) {
      throw new Error(`Expected 2 tags matching 'java', got ${tags.length}`);
    }

    console.log(`     📊 SearchTagsResponse validated with ${tags.length} results`);
  }

  async testBatchCreateTagsRequest() {
    const batchRequest = {
      names: ['React', 'Vue', 'Angular', 'Svelte']
    };

    const schema = categoryTagSchema.definitions.BatchCreateTagsRequest;
    this.validateSchema(batchRequest, schema, 'BatchCreateTagsRequest');

    // Test with minimum items
    this.validateSchema({ names: ['Solo'] }, schema, 'BatchCreateTagsRequest');

    // Test with maximum items (20)
    const maxNames = Array.from({ length: 20 }, (_, i) => `Tag${i}`);
    this.validateSchema({ names: maxNames }, schema, 'BatchCreateTagsRequest');

    // Test with too many items (should fail)
    try {
      const tooMany = Array.from({ length: 21 }, (_, i) => `Tag${i}`);
      this.validateSchema({ names: tooMany }, schema, 'BatchCreateTagsRequest');
      throw new Error('Should have failed with too many items');
    } catch (error) {
      if (!error.message.includes('above maximum')) {
        throw error;
      }
    }

    console.log(`     📊 BatchCreateTagsRequest validated`);
  }

  async testBatchCreateTagsResponse() {
    const result = await this.tagRepo.bulkCreate(['Node.js', 'Express', 'MongoDB']);
    
    const response = {
      success: true,
      tags: result.tags.map(tag => ({
        tagId: tag.tagId,
        name: tag.name,
        wasCreated: true
      })),
      created: result.created,
      existing: result.existing
    };

    const schema = categoryTagSchema.definitions.BatchCreateTagsResponse;
    this.validateSchema(response, schema, 'BatchCreateTagsResponse');

    if (response.created !== 3) {
      throw new Error(`Expected 3 new tags, got ${response.created}`);
    }

    // Test with some existing tags
    const mixedResult = await this.tagRepo.bulkCreate(['Node.js', 'Deno', 'Bun']); // Node.js exists
    
    const mixedResponse = {
      success: true,
      tags: mixedResult.tags.map(tag => ({
        tagId: tag.tagId,
        name: tag.name,
        wasCreated: mixedResult.tags.indexOf(tag) >= mixedResult.existing
      })),
      created: mixedResult.created,
      existing: mixedResult.existing
    };

    if (mixedResponse.existing !== 1) {
      throw new Error(`Expected 1 existing tag, got ${mixedResponse.existing}`);
    }

    console.log(`     📊 BatchCreateTagsResponse validated with ${mixedResponse.created} new, ${mixedResponse.existing} existing`);
  }

  // Deduplication Behavior Tests

  async testCategoryDeduplication() {
    // Test case-insensitive deduplication
    const cat1 = await this.categoryRepo.create({ name: 'Machine Learning' });
    const cat2 = await this.categoryRepo.create({ name: 'machine learning' });
    const cat3 = await this.categoryRepo.create({ name: 'MACHINE LEARNING' });
    
    if (cat1.categoryId !== cat2.categoryId || cat2.categoryId !== cat3.categoryId) {
      throw new Error('Case-insensitive deduplication failed for categories');
    }

    // Test with leading/trailing spaces
    const cat4 = await this.categoryRepo.create({ name: '  Machine Learning  ' });
    if (cat1.categoryId !== cat4.categoryId) {
      throw new Error('Whitespace trimming failed for categories');
    }

    console.log(`     📊 Category deduplication validated`);
  }

  async testTagDeduplication() {
    // Test case-insensitive deduplication
    const tag1 = await this.tagRepo.create({ name: 'Async/Await' });
    const tag2 = await this.tagRepo.create({ name: 'async/await' });
    const tag3 = await this.tagRepo.create({ name: 'ASYNC/AWAIT' });
    
    if (tag1.tagId !== tag2.tagId || tag2.tagId !== tag3.tagId) {
      throw new Error('Case-insensitive deduplication failed for tags');
    }

    // Test with leading/trailing spaces
    const tag4 = await this.tagRepo.create({ name: '  Async/Await  ' });
    if (tag1.tagId !== tag4.tagId) {
      throw new Error('Whitespace trimming failed for tags');
    }

    console.log(`     📊 Tag deduplication validated`);
  }

  // Merge Operations Tests

  async testCategoryMerge() {
    const source = await this.categoryRepo.create({ name: 'Web Dev', color: '#EF4444' });
    const target = await this.categoryRepo.create({ name: 'Web Development', color: '#10B981' });

    // Simulate usage
    await this.categoryRepo.incrementUsage(source.categoryId);
    await this.categoryRepo.incrementUsage(source.categoryId);
    await this.categoryRepo.incrementUsage(target.categoryId);

    const mergedCategory = await this.categoryRepo.mergeCategories(source.categoryId, target.categoryId);

    if (mergedCategory.usageCount !== 3) {
      throw new Error(`Expected merged usage count of 3, got ${mergedCategory.usageCount}`);
    }

    // Verify source was deleted
    const deletedSource = await this.categoryRepo.findById(source.categoryId);
    if (deletedSource !== null) {
      throw new Error('Source category should be deleted after merge');
    }

    console.log(`     📊 Category merge validated`);
  }

  async testTagMerge() {
    // Use unique tag names to avoid conflicts with previous tests
    const source = await this.tagRepo.create({ name: 'JSMergeSource', relatedTags: ['Node.js', 'React'], synonyms: ['Javascript'] });
    const target = await this.tagRepo.create({ name: 'JSMergeTarget', relatedTags: ['TypeScript'], synonyms: ['ECMAScript'] });

    // Simulate usage
    await this.tagRepo.incrementUsage(source.tagId);
    await this.tagRepo.incrementUsage(target.tagId);
    await this.tagRepo.incrementUsage(target.tagId);

    const mergedTag = await this.tagRepo.mergeTags(source.tagId, target.tagId);

    if (mergedTag.usageCount !== 3) {
      throw new Error(`Expected merged usage count of 3, got ${mergedTag.usageCount}`);
    }

    // Verify related tags were merged (should contain tags from both source and target)
    const hasNodeJs = mergedTag.relatedTags.includes('Node.js');
    const hasTypeScript = mergedTag.relatedTags.includes('TypeScript');
    if (!hasNodeJs || !hasTypeScript) {
      throw new Error(`Related tags should be merged. Has Node.js: ${hasNodeJs}, Has TypeScript: ${hasTypeScript}. Got: ${mergedTag.relatedTags.join(', ')}`);
    }

    // Verify synonyms were merged (including source name)
    if (!mergedTag.synonyms.includes('JSMergeSource')) {
      throw new Error(`Source tag name should be added as synonym. Got synonyms: ${mergedTag.synonyms.join(', ')}`);
    }

    // Verify source was deleted
    const deletedSource = await this.tagRepo.findById(source.tagId);
    if (deletedSource !== null) {
      throw new Error('Source tag should be deleted after merge');
    }

    console.log(`     📊 Tag merge validated with related tags and synonyms`);
  }

  // Error Cases Tests

  async testInvalidCategoryData() {
    // Test missing required field
    try {
      await this.categoryRepo.create({ name: '' });
      throw new Error('Should have failed with empty name');
    } catch (error) {
      if (!error.message.includes('cannot be empty')) {
        throw error;
      }
    }

    // Test invalid color format
    try {
      await this.categoryRepo.create({ name: 'Test', color: 'invalid' });
      throw new Error('Should have failed with invalid color');
    } catch (error) {
      if (!error.message.includes('valid hex code')) {
        throw error;
      }
    }

    // Test name too long
    try {
      const longName = 'A'.repeat(101);
      await this.categoryRepo.create({ name: longName });
      throw new Error('Should have failed with name too long');
    } catch (error) {
      if (!error.message.includes('cannot exceed 100 characters')) {
        throw error;
      }
    }

    console.log(`     📊 Invalid category data validation passed`);
  }

  async testInvalidTagData() {
    // Test missing required field
    try {
      await this.tagRepo.create({ name: '' });
      throw new Error('Should have failed with empty name');
    } catch (error) {
      if (!error.message.includes('cannot be empty')) {
        throw error;
      }
    }

    // Test name too long
    try {
      const longName = 'A'.repeat(51);
      await this.tagRepo.create({ name: longName });
      throw new Error('Should have failed with name too long');
    } catch (error) {
      if (!error.message.includes('cannot exceed 50 characters')) {
        throw error;
      }
    }

    // Test invalid related tags
    try {
      const tooManyRelated = Array.from({ length: 11 }, (_, i) => `Tag${i}`);
      await this.tagRepo.create({ name: 'Test', relatedTags: tooManyRelated });
      throw new Error('Should have failed with too many related tags');
    } catch (error) {
      if (!error.message.includes('cannot have more than 10 related tags')) {
        throw error;
      }
    }

    console.log(`     📊 Invalid tag data validation passed`);
  }

  async testDeleteWithUsage() {
    // Create category with usage
    const category = await this.categoryRepo.create({ name: 'Used Category' });
    await this.categoryRepo.incrementUsage(category.categoryId);

    // Try to delete (should fail)
    try {
      await this.categoryRepo.delete(category.categoryId);
      throw new Error('Should have failed deleting category with usage > 0');
    } catch (error) {
      if (!error.message.includes('still used by')) {
        throw error;
      }
    }

    // Create tag with usage
    const tag = await this.tagRepo.create({ name: 'Used Tag' });
    await this.tagRepo.incrementUsage(tag.tagId);

    // Try to delete (should fail)
    try {
      await this.tagRepo.delete(tag.tagId);
      throw new Error('Should have failed deleting tag with usage > 0');
    } catch (error) {
      if (!error.message.includes('still used by')) {
        throw error;
      }
    }

    console.log(`     📊 Delete with usage validation passed`);
  }

  async runAllTests() {
    console.log('\n📋 Category/Tag Management Contract Test Suite');
    console.log('='.repeat(50));

    // Category Tests
    await this.runTest('CreateCategoryRequest Schema', () => this.testCreateCategoryRequest());
    await this.runTest('CreateCategoryResponse Schema', () => this.testCreateCategoryResponse());
    await this.runTest('GetCategoriesRequest Schema', () => this.testGetCategoriesRequest());
    await this.runTest('GetCategoriesResponse Schema', () => this.testGetCategoriesResponse());

    // Tag Tests
    await this.runTest('CreateTagRequest Schema', () => this.testCreateTagRequest());
    await this.runTest('CreateTagResponse Schema', () => this.testCreateTagResponse());
    await this.runTest('SearchTagsRequest Schema', () => this.testSearchTagsRequest());
    await this.runTest('SearchTagsResponse Schema', () => this.testSearchTagsResponse());
    await this.runTest('BatchCreateTagsRequest Schema', () => this.testBatchCreateTagsRequest());
    await this.runTest('BatchCreateTagsResponse Schema', () => this.testBatchCreateTagsResponse());

    // Deduplication Tests
    await this.runTest('Category Deduplication', () => this.testCategoryDeduplication());
    await this.runTest('Tag Deduplication', () => this.testTagDeduplication());

    // Merge Operations
    await this.runTest('Category Merge Operation', () => this.testCategoryMerge());
    await this.runTest('Tag Merge Operation', () => this.testTagMerge());

    // Error Cases
    await this.runTest('Invalid Category Data', () => this.testInvalidCategoryData());
    await this.runTest('Invalid Tag Data', () => this.testInvalidTagData());
    await this.runTest('Delete with Usage', () => this.testDeleteWithUsage());

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'Category/Tag Management Contracts',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export { CategoryTagContractTestSuite };
