// category-repository.test.js - Unit tests for CategoryRepository
// Tests all CRUD operations, deduplication, and usage tracking

// Load mock IDB for Node.js environment
import mockIDB from '../../mocks/idb-mock.js';
import { CategoryRepository } from '../../../models/CategoryRepository.js';
import { Category } from '../../../models/Category.js';
import { EmbeddingService } from '../../../services/EmbeddingService.js';

// Deterministic embedding mock for dedup tests
const EMBEDDING_OVERRIDES = {
  'ML': new Float32Array([1, 0, 0, 0]),
  'Machine Learning': new Float32Array([0.99, 0.01, 0, 0]),
  'Cooking': new Float32Array([0, 1, 0, 0]),
  'Baking': new Float32Array([0, 0.99, 0.01, 0]),
};
function mockGenerate(text) {
  if (EMBEDDING_OVERRIDES[text]) return EMBEDDING_OVERRIDES[text];
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) - hash) + text.charCodeAt(i);
    hash = hash & hash;
  }
  const seed = Math.abs(hash);
  const v = new Float32Array([
    Math.sin(seed * 1.1),
    Math.sin(seed * 2.3),
    Math.sin(seed * 3.7),
    Math.sin(seed * 5.3),
  ]);
  return v;
}
function mockNormalize(v) {
  let mag = 0;
  for (let i = 0; i < v.length; i++) mag += v[i] * v[i];
  mag = Math.sqrt(mag);
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / mag;
  return out;
}

class CategoryRepositoryTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.repo = null;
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

  // Assertion helpers
  assert(condition, message) {
    if (!condition) {
      throw new Error(message || 'Assertion failed');
    }
  }

  assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(message || `Expected ${expected}, got ${actual}`);
    }
  }

  assertNotEqual(actual, expected, message) {
    if (actual === expected) {
      throw new Error(message || `Expected ${expected} !== ${actual}`);
    }
  }

  async assertThrows(fn, expectedError, message) {
    let thrown = false;
    try {
      await fn();
    } catch (error) {
      thrown = true;
      if (expectedError && !error.message.includes(expectedError)) {
        throw new Error(`Expected error containing "${expectedError}", got "${error.message}"`);
      }
    }
    if (!thrown) {
      throw new Error(message || 'Expected function to throw an error');
    }
  }

  // Setup and teardown
  async setup() {
    this.repo = new CategoryRepository();
    await this.repo.initialize();
    // Install deterministic embedding mock
    this._origGenerate = EmbeddingService.generateEmbedding;
    this._origNormalize = EmbeddingService.normalize;
    this._origResolvedModel = EmbeddingService.resolvedModel;
    EmbeddingService.generateEmbedding = mockGenerate;
    EmbeddingService.normalize = mockNormalize;
    EmbeddingService.resolvedModel = 'test-model';
  }

  async teardown() {
    // Restore original EmbeddingService
    EmbeddingService.generateEmbedding = this._origGenerate;
    EmbeddingService.normalize = this._origNormalize;
    EmbeddingService.resolvedModel = this._origResolvedModel;
    // Clear all categories
    const categories = await this.repo.getAll();
    for (const category of categories) {
      try {
        // Reset usage count to allow deletion
        if (category.usageCount > 0) {
          await this.repo.update(category.categoryId, { usageCount: 0 });
        }
        await this.repo.delete(category.categoryId);
      } catch (error) {
        // Ignore errors during cleanup
      }
    }
  }

  // Test: Create category
  async testCreateCategory() {
    const category = await this.repo.create('Programming', {
      description: 'Software development topics',
      color: '#FF5733',
      icon: '💻',
      createdBy: 'user'
    });

    this.assert(category, 'Category should be created');
    this.assert(category.categoryId, 'Category should have an ID');
    this.assertEqual(category.name, 'Programming', 'Name should match');
    this.assertEqual(category.normalizedName, 'programming', 'Normalized name should be lowercase');
    this.assertEqual(category.description, 'Software development topics', 'Description should match');
    this.assertEqual(category.color, '#FF5733', 'Color should match');
    this.assertEqual(category.icon, '💻', 'Icon should match');
    this.assertEqual(category.usageCount, 0, 'Usage count should be 0');
    this.assertEqual(category.createdBy, 'user', 'CreatedBy should match');
  }

  // Test: Create category with minimal fields
  async testCreateCategoryMinimal() {
    const category = await this.repo.create('Education');

    this.assert(category, 'Category should be created');
    this.assertEqual(category.name, 'Education', 'Name should match');
    this.assertEqual(category.description, '', 'Description should default to empty');
    this.assertEqual(category.color, '#3B82F6', 'Color should default to blue');
    this.assertEqual(category.usageCount, 0, 'Usage count should be 0');
  }

  // Test: Deduplication - case insensitive
  async testDeduplicationCaseInsensitive() {
    const cat1 = await this.repo.create('Programming');
    const cat2 = await this.repo.create('programming');
    const cat3 = await this.repo.create('PROGRAMMING');
    const cat4 = await this.repo.create('  Programming  ');

    this.assertEqual(cat1.categoryId, cat2.categoryId, 'Should return same category for "programming"');
    this.assertEqual(cat1.categoryId, cat3.categoryId, 'Should return same category for "PROGRAMMING"');
    this.assertEqual(cat1.categoryId, cat4.categoryId, 'Should return same category with whitespace');
    
    const all = await this.repo.getAll();
    const programmingCategories = all.filter(c => c.normalizedName === 'programming');
    this.assertEqual(programmingCategories.length, 1, 'Should have only one Programming category');
  }

  // Test: Find by ID
  async testFindById() {
    const created = await this.repo.create('Science');
    const found = await this.repo.findById(created.categoryId);

    this.assert(found, 'Category should be found');
    this.assertEqual(found.categoryId, created.categoryId, 'IDs should match');
    this.assertEqual(found.name, 'Science', 'Names should match');

    const notFound = await this.repo.findById('nonexistent-id');
    this.assertEqual(notFound, null, 'Should return null for nonexistent ID');
  }

  // Test: Find by name
  async testFindByName() {
    await this.repo.create('History');
    
    const found1 = await this.repo.findByName('History');
    this.assert(found1, 'Should find by exact name');
    this.assertEqual(found1.name, 'History', 'Name should match');

    const found2 = await this.repo.findByName('history');
    this.assert(found2, 'Should find case-insensitive');
    this.assertEqual(found2.categoryId, found1.categoryId, 'Should return same category');

    const found3 = await this.repo.findByName('  HISTORY  ');
    this.assert(found3, 'Should find with whitespace');
    this.assertEqual(found3.categoryId, found1.categoryId, 'Should return same category');

    const notFound = await this.repo.findByName('Nonexistent');
    this.assertEqual(notFound, null, 'Should return null for nonexistent name');
  }

  // Test: Get or create
  async testGetOrCreate() {
    const cat1 = await this.repo.getOrCreate('Mathematics', { color: '#00FF00' });
    this.assert(cat1, 'Category should be created');
    this.assertEqual(cat1.name, 'Mathematics', 'Name should match');
    this.assertEqual(cat1.color, '#00FF00', 'Color should be applied');

    const cat2 = await this.repo.getOrCreate('Mathematics', { color: '#FF0000' });
    this.assertEqual(cat2.categoryId, cat1.categoryId, 'Should return existing category');
    this.assertEqual(cat2.color, '#00FF00', 'Color should remain unchanged (existing)');
  }

  // Test: Get all categories
  async testGetAll() {
    const initial = await this.repo.getAll();
    const initialCount = initial.length;

    await this.repo.create('Art');
    await this.repo.create('Music');
    await this.repo.create('Sports');

    const all = await this.repo.getAll();
    this.assertEqual(all.length, initialCount + 3, 'Should have 3 more categories');
    
    const names = all.map(c => c.name);
    this.assert(names.includes('Art'), 'Should include Art');
    this.assert(names.includes('Music'), 'Should include Music');
    this.assert(names.includes('Sports'), 'Should include Sports');
  }

  // Test: Update category
  async testUpdateCategory() {
    const category = await this.repo.create('Tech');
    
    const updated = await this.repo.update(category.categoryId, {
      name: 'Technology',
      description: 'Tech and innovation',
      color: '#0000FF',
      icon: '⚙️'
    });

    this.assertEqual(updated.name, 'Technology', 'Name should be updated');
    this.assertEqual(updated.description, 'Tech and innovation', 'Description should be updated');
    this.assertEqual(updated.color, '#0000FF', 'Color should be updated');
    this.assertEqual(updated.icon, '⚙️', 'Icon should be updated');

    // Verify persisted
    const found = await this.repo.findById(category.categoryId);
    this.assertEqual(found.name, 'Technology', 'Updated name should persist');
  }

  // Test: Update with name conflict
  async testUpdateNameConflict() {
    await this.repo.create('Business');
    const category = await this.repo.create('Finance');

    await this.assertThrows(
      () => this.repo.update(category.categoryId, { name: 'Business' }),
      'already exists',
      'Should throw error for duplicate name'
    );
  }

  // Test: Increment usage
  async testIncrementUsage() {
    const category = await this.repo.create('Gaming');
    this.assertEqual(category.usageCount, 0, 'Initial usage should be 0');

    await this.repo.incrementUsage(category.categoryId);
    const updated1 = await this.repo.findById(category.categoryId);
    this.assertEqual(updated1.usageCount, 1, 'Usage should be 1');

    await this.repo.incrementUsage(category.categoryId);
    const updated2 = await this.repo.findById(category.categoryId);
    this.assertEqual(updated2.usageCount, 2, 'Usage should be 2');
  }

  // Test: Decrement usage
  async testDecrementUsage() {
    const category = await this.repo.create('Food');
    await this.repo.update(category.categoryId, { usageCount: 5 });

    await this.repo.decrementUsage(category.categoryId);
    const updated1 = await this.repo.findById(category.categoryId);
    this.assertEqual(updated1.usageCount, 4, 'Usage should be 4');

    // Decrement to 0
    for (let i = 0; i < 4; i++) {
      await this.repo.decrementUsage(category.categoryId);
    }
    const updated2 = await this.repo.findById(category.categoryId);
    this.assertEqual(updated2.usageCount, 0, 'Usage should be 0');

    // Should not go negative
    await this.repo.decrementUsage(category.categoryId);
    const updated3 = await this.repo.findById(category.categoryId);
    this.assertEqual(updated3.usageCount, 0, 'Usage should stay at 0 (not negative)');
  }

  // Test: Delete category
  async testDeleteCategory() {
    const category = await this.repo.create('Temporary');
    
    const deleted = await this.repo.delete(category.categoryId);
    this.assert(deleted, 'Delete should return true');

    const found = await this.repo.findById(category.categoryId);
    this.assertEqual(found, null, 'Category should be deleted');
  }

  // Test: Cannot delete category in use
  async testCannotDeleteInUse() {
    const category = await this.repo.create('Popular');
    await this.repo.update(category.categoryId, { usageCount: 5 });

    await this.assertThrows(
      () => this.repo.delete(category.categoryId),
      'still used by',
      'Should throw error when deleting category in use'
    );

    // Should still exist
    const found = await this.repo.findById(category.categoryId);
    this.assert(found, 'Category should still exist');
  }

  // Test: Get most used categories
  async testGetMostUsed() {
    const cat1 = await this.repo.create('Cat1');
    const cat2 = await this.repo.create('Cat2');
    const cat3 = await this.repo.create('Cat3');
    const cat4 = await this.repo.create('Cat4');

    await this.repo.update(cat1.categoryId, { usageCount: 10 });
    await this.repo.update(cat2.categoryId, { usageCount: 5 });
    await this.repo.update(cat3.categoryId, { usageCount: 15 });
    await this.repo.update(cat4.categoryId, { usageCount: 8 });

    const mostUsed = await this.repo.getMostUsed(3);
    this.assertEqual(mostUsed.length, 3, 'Should return top 3');
    this.assertEqual(mostUsed[0].name, 'Cat3', 'First should be Cat3 (15)');
    this.assertEqual(mostUsed[1].name, 'Cat1', 'Second should be Cat1 (10)');
    this.assertEqual(mostUsed[2].name, 'Cat4', 'Third should be Cat4 (8)');
  }

  // Test: Search categories
  async testSearchCategories() {
    await this.repo.create('JavaScript Programming');
    await this.repo.create('Python Programming');
    await this.repo.create('Web Development');
    await this.repo.create('Mobile Development');

    const results1 = await this.repo.search('programming');
    this.assertEqual(results1.length, 2, 'Should find 2 programming categories');

    const results2 = await this.repo.search('development');
    this.assertEqual(results2.length, 2, 'Should find 2 development categories');

    const results3 = await this.repo.search('python');
    this.assertEqual(results3.length, 1, 'Should find 1 Python category');

    const results4 = await this.repo.search('nonexistent');
    this.assertEqual(results4.length, 0, 'Should find no matches');
  }

  // Test: Merge categories
  async testMergeCategories() {
    const source = await this.repo.create('OldCategory');
    const target = await this.repo.create('NewCategory');

    await this.repo.update(source.categoryId, { usageCount: 5 });
    await this.repo.update(target.categoryId, { usageCount: 3 });

    const merged = await this.repo.mergeCategories(source.categoryId, target.categoryId);
    
    this.assertEqual(merged.usageCount, 8, 'Target should have combined usage (3 + 5)');
    
    const sourceDeleted = await this.repo.findById(source.categoryId);
    this.assertEqual(sourceDeleted, null, 'Source should be deleted');
    
    const targetExists = await this.repo.findById(target.categoryId);
    this.assert(targetExists, 'Target should still exist');
  }

  // Test: Get category usage count
  async testGetCategoryUsageCount() {
    const category = await this.repo.create('TestUsage');
    await this.repo.update(category.categoryId, { usageCount: 42 });

    const count = await this.repo.getCategoryUsageCount(category.categoryId);
    this.assertEqual(count, 42, 'Usage count should match');
  }

  // Test: Delete unused categories
  async testDeleteUnused() {
    const used = await this.repo.create('UsedCategory');
    const unused1 = await this.repo.create('UnusedCategory1');
    const unused2 = await this.repo.create('UnusedCategory2');

    await this.repo.update(used.categoryId, { usageCount: 5 });

    const deletedCount = await this.repo.deleteUnused();
    this.assertEqual(deletedCount, 2, 'Should delete 2 unused categories');

    const usedStillExists = await this.repo.findById(used.categoryId);
    this.assert(usedStillExists, 'Used category should still exist');

    const unused1Deleted = await this.repo.findById(unused1.categoryId);
    const unused2Deleted = await this.repo.findById(unused2.categoryId);
    this.assertEqual(unused1Deleted, null, 'Unused1 should be deleted');
    this.assertEqual(unused2Deleted, null, 'Unused2 should be deleted');
  }

  // Test: Get all with usage
  async testGetAllWithUsage() {
    await this.repo.create('Cat1');
    await this.repo.create('Cat2');
    
    const results = await this.repo.getAllWithUsage();
    
    this.assert(Array.isArray(results), 'Should return array');
    this.assert(results.length >= 2, 'Should have at least 2 categories');
    
    results.forEach(item => {
      this.assert(item.category, 'Should have category property');
      this.assert(typeof item.usageCount === 'number', 'Should have usageCount property');
      this.assertEqual(item.usageCount, item.category.usageCount, 'Usage counts should match');
    });
  }

  // Test: Error handling - invalid operations
  async testErrorHandling() {
    await this.assertThrows(
      () => this.repo.incrementUsage('nonexistent-id'),
      'not found',
      'Should throw error for nonexistent category'
    );

    await this.assertThrows(
      () => this.repo.decrementUsage('nonexistent-id'),
      'not found',
      'Should throw error for nonexistent category'
    );

    await this.assertThrows(
      () => this.repo.update('nonexistent-id', { name: 'NewName' }),
      'not found',
      'Should throw error when updating nonexistent category'
    );
  }

  // Test: Category is created with embedding when embedding service succeeds
  async testCreateCategoryWithEmbedding() {
    const category = await this.repo.create('ML');
    this.assert(category, 'Category should be created');
    this.assert(category.embedding instanceof Float32Array, 'Category should have embedding as Float32Array');
    this.assertEqual(category.embeddingModel, 'test-model', 'Category should have embeddingModel set');
  }

  // Test: Semantic dedup — near-duplicate name reuses existing category
  async testSemanticDedupReuse() {
    const cat1 = await this.repo.create('ML');
    this.assert(cat1.embedding, 'First category should have embedding');

    // "Machine Learning" is near-identical to "ML" in our mock (dot ≈ 0.99)
    const cat2 = await this.repo.create('Machine Learning');
    this.assertEqual(cat1.categoryId, cat2.categoryId, 'Near-duplicate should return existing category');
  }

  // Test: Semantic dedup — unrelated name creates new category
  async testSemanticDedupCreateNew() {
    const cat1 = await this.repo.create('ML');
    // "Cooking" is orthogonal to "ML" in our mock (dot ≈ 0.0)
    const cat2 = await this.repo.create('Cooking');
    this.assertNotEqual(cat1.categoryId, cat2.categoryId, 'Unrelated category should be created');
  }

  // Test: getAllWithEmbeddings returns only categories with embeddings
  async testGetAllWithEmbeddings() {
    await this.repo.create('ML');
    await this.repo.create('Cooking');

    const withEmbeddings = await this.repo.getAllWithEmbeddings();
    this.assertEqual(withEmbeddings.length, 2, 'Both categories have embeddings');

    // Category without embedding (created via Category.create directly, then stored)
    const bareCategory = Category.create({ name: 'BareCategory', usageCount: 0 });
    const db = await this.repo.getDatabase();
    await db.add('categories', bareCategory.toObject());

    const withEmbeddings2 = await this.repo.getAllWithEmbeddings();
    this.assertEqual(withEmbeddings2.length, 2, 'Bare category without embedding should be filtered out');
  }

  // Test: Category.create accepts optional embedding/embeddingModel
  async testCategoryCreateWithEmbeddingField() {
    const embedding = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    const category = Category.create({
      name: 'Embedded',
      embedding,
      embeddingModel: 'test-model'
    });
    this.assert(category.embedding instanceof Float32Array, 'Category should store embedding');
    this.assertEqual(category.embeddingModel, 'test-model', 'Category should store embeddingModel');
  }

  // Summary report
  printSummary() {
    const duration = Date.now() - this.startTime;
    const total = this.passed + this.failed;
    const passRate = total > 0 ? ((this.passed / total) * 100).toFixed(1) : 0;

    console.log('\n' + '='.repeat(60));
    console.log('📊 CategoryRepository Test Summary');
    console.log('='.repeat(60));
    console.log(`Total Tests: ${total}`);
    console.log(`✅ Passed: ${this.passed} (${passRate}%)`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`⏱️  Duration: ${duration}ms`);
    console.log('='.repeat(60));

    if (this.failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.results
        .filter(r => !r.passed)
        .forEach(r => console.log(`   - ${r.testName}: ${r.message}`));
    }

    return this.failed === 0;
  }

  // Run all tests
  async runAll() {
    console.log('🚀 Starting CategoryRepository Tests\n');

    // Create tests
    await this.setup();
    await this.runTest('Create category with all fields', () => this.testCreateCategory());
    await this.teardown();

    await this.setup();
    await this.runTest('Create category with minimal fields', () => this.testCreateCategoryMinimal());
    await this.teardown();

    await this.setup();
    await this.runTest('Deduplication (case-insensitive)', () => this.testDeduplicationCaseInsensitive());
    await this.teardown();

    // Read tests
    await this.setup();
    await this.runTest('Find by ID', () => this.testFindById());
    await this.teardown();

    await this.setup();
    await this.runTest('Find by name (case-insensitive)', () => this.testFindByName());
    await this.teardown();

    await this.setup();
    await this.runTest('Get or create', () => this.testGetOrCreate());
    await this.teardown();

    await this.setup();
    await this.runTest('Get all categories', () => this.testGetAll());
    await this.teardown();

    // Update tests
    await this.setup();
    await this.runTest('Update category', () => this.testUpdateCategory());
    await this.teardown();

    await this.setup();
    await this.runTest('Update with name conflict', () => this.testUpdateNameConflict());
    await this.teardown();

    // Usage tracking tests
    await this.setup();
    await this.runTest('Increment usage', () => this.testIncrementUsage());
    await this.teardown();

    await this.setup();
    await this.runTest('Decrement usage (prevents negative)', () => this.testDecrementUsage());
    await this.teardown();

    // Delete tests
    await this.setup();
    await this.runTest('Delete category', () => this.testDeleteCategory());
    await this.teardown();

    await this.setup();
    await this.runTest('Cannot delete category in use', () => this.testCannotDeleteInUse());
    await this.teardown();

    // Advanced query tests
    await this.setup();
    await this.runTest('Get most used categories', () => this.testGetMostUsed());
    await this.teardown();

    await this.setup();
    await this.runTest('Search categories', () => this.testSearchCategories());
    await this.teardown();

    // Advanced operations
    await this.setup();
    await this.runTest('Merge categories', () => this.testMergeCategories());
    await this.teardown();

    await this.setup();
    await this.runTest('Get category usage count', () => this.testGetCategoryUsageCount());
    await this.teardown();

    await this.setup();
    await this.runTest('Delete unused categories', () => this.testDeleteUnused());
    await this.teardown();

    await this.setup();
    await this.runTest('Get all with usage', () => this.testGetAllWithUsage());
    await this.teardown();

    // Error handling
    await this.setup();
    await this.runTest('Error handling - invalid operations', () => this.testErrorHandling());
    await this.teardown();

    await this.setup();
    await this.runTest('Create category with embedding', () => this.testCreateCategoryWithEmbedding());
    await this.teardown();

    await this.setup();
    await this.runTest('Semantic dedup reuses near-duplicate', () => this.testSemanticDedupReuse());
    await this.teardown();

    await this.setup();
    await this.runTest('Semantic dedup creates new for unrelated', () => this.testSemanticDedupCreateNew());
    await this.teardown();

    await this.setup();
    await this.runTest('getAllWithEmbeddings filters bare categories', () => this.testGetAllWithEmbeddings());
    await this.teardown();

    await this.setup();
    await this.runTest('Category.create accepts embedding fields', () => this.testCategoryCreateWithEmbeddingField());
    await this.teardown();

    return this.printSummary();
  }
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new CategoryRepositoryTestSuite();
  suite.runAll().then(success => {
    process.exit(success ? 0 : 1);
  });
}

export { CategoryRepositoryTestSuite };
