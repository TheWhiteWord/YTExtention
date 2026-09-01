// tag-repository.test.js - Unit tests for TagRepository
// Tests all CRUD operations, deduplication, usage tracking, and relationships

// Load mock IDB for Node.js environment
import mockIDB from '../../mocks/idb-mock.js';
import { TagRepository } from '../../../models/TagRepository.js';
import { Tag } from '../../../models/Tag.js';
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
  return new Float32Array([
    Math.sin(seed * 1.1),
    Math.sin(seed * 2.3),
    Math.sin(seed * 3.7),
    Math.sin(seed * 5.3),
  ]);
}
function mockNormalize(v) {
  let mag = 0;
  for (let i = 0; i < v.length; i++) mag += v[i] * v[i];
  mag = Math.sqrt(mag);
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / mag;
  return out;
}

class TagRepositoryTestSuite {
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

  assertArrayEqual(actual, expected, message) {
    if (JSON.stringify(actual.sort()) !== JSON.stringify(expected.sort())) {
      throw new Error(message || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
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
    this.repo = new TagRepository();
    await this.repo.initialize();
    this._origGenerate = EmbeddingService.generateEmbedding;
    this._origNormalize = EmbeddingService.normalize;
    this._origResolvedModel = EmbeddingService.resolvedModel;
    EmbeddingService.generateEmbedding = mockGenerate;
    EmbeddingService.normalize = mockNormalize;
    EmbeddingService.resolvedModel = 'test-model';
  }

  async teardown() {
    EmbeddingService.generateEmbedding = this._origGenerate;
    EmbeddingService.normalize = this._origNormalize;
    EmbeddingService.resolvedModel = this._origResolvedModel;
    const tags = await this.repo.getAll();
    for (const tag of tags) {
      try {
        if (tag.usageCount > 0) {
          await this.repo.update(tag.tagId, { usageCount: 0 });
        }
        await this.repo.delete(tag.tagId);
      } catch (error) {
        // Ignore errors during cleanup
      }
    }
  }

  // Test: Create tag
  async testCreateTag() {
    const tag = await this.repo.create({ name: 'JavaScript', relatedTags: ['TypeScript', 'Node.js'], synonyms: ['JS'], createdBy: 'user' });

    this.assert(tag, 'Tag should be created');
    this.assert(tag.tagId, 'Tag should have an ID');
    this.assertEqual(tag.name, 'JavaScript', 'Name should match');
    this.assertEqual(tag.normalizedName, 'javascript', 'Normalized name should be lowercase');
    this.assertArrayEqual(tag.relatedTags, ['TypeScript', 'Node.js'], 'Related tags should match');
    this.assertArrayEqual(tag.synonyms, ['JS'], 'Synonyms should match');
    this.assertEqual(tag.usageCount, 0, 'Usage count should be 0');
    this.assertEqual(tag.createdBy, 'user', 'CreatedBy should match');
  }

  // Test: Create tag with minimal fields
  async testCreateTagMinimal() {
    const tag = await this.repo.create({ name: 'Python' });

    this.assert(tag, 'Tag should be created');
    this.assertEqual(tag.name, 'Python', 'Name should match');
    this.assertArrayEqual(tag.relatedTags, [], 'Related tags should default to empty');
    this.assertArrayEqual(tag.synonyms, [], 'Synonyms should default to empty');
    this.assertEqual(tag.usageCount, 0, 'Usage count should be 0');
  }

  // Test: Deduplication - case insensitive
  async testDeduplicationCaseInsensitive() {
    const tag1 = await this.repo.create({ name: 'JavaScript' });
    const tag2 = await this.repo.create({ name: 'javascript' });
    const tag3 = await this.repo.create({ name: 'JAVASCRIPT' });
    const tag4 = await this.repo.create({ name: '  JavaScript  ' });

    this.assertEqual(tag1.tagId, tag2.tagId, 'Should return same tag for "javascript"');
    this.assertEqual(tag1.tagId, tag3.tagId, 'Should return same tag for "JAVASCRIPT"');
    this.assertEqual(tag1.tagId, tag4.tagId, 'Should return same tag with whitespace');
    
    const all = await this.repo.getAll();
    const jsTags = all.filter(t => t.normalizedName === 'javascript');
    this.assertEqual(jsTags.length, 1, 'Should have only one JavaScript tag');
  }

  // Test: Find by ID
  async testFindById() {
    const created = await this.repo.create({ name: 'React' });
    const found = await this.repo.findById(created.tagId);

    this.assert(found, 'Tag should be found');
    this.assertEqual(found.tagId, created.tagId, 'IDs should match');
    this.assertEqual(found.name, 'React', 'Names should match');

    const notFound = await this.repo.findById('nonexistent-id');
    this.assertEqual(notFound, null, 'Should return null for nonexistent ID');
  }

  // Test: Find by name
  async testFindByName() {
    await this.repo.create({ name: 'Vue' });
    
    const found = await this.repo.findByName('Vue');
    this.assert(found, 'Tag should be found by exact name');
    this.assertEqual(found.name, 'Vue', 'Name should match');

    const foundLowercase = await this.repo.findByName('vue');
    this.assert(foundLowercase, 'Tag should be found by lowercase name');
    this.assertEqual(foundLowercase.tagId, found.tagId, 'Should find same tag');

    const notFound = await this.repo.findByName('NonexistentTag');
    this.assertEqual(notFound, null, 'Should return null for nonexistent name');
  }

  // Test: Get or create
  async testGetOrCreate() {
    const tag1 = await this.repo.getOrCreate('Angular');
    this.assert(tag1, 'Should create new tag');
    
    const tag2 = await this.repo.getOrCreate('Angular');
    this.assertEqual(tag1.tagId, tag2.tagId, 'Should return existing tag');

    const all = await this.repo.getAll();
    const angularTags = all.filter(t => t.normalizedName === 'angular');
    this.assertEqual(angularTags.length, 1, 'Should have only one Angular tag');
  }

  // Test: Get all tags
  async testGetAll() {
    await this.repo.create({ name: 'Tag1' });
    await this.repo.create({ name: 'Tag2' });
    await this.repo.create({ name: 'Tag3' });

    const all = await this.repo.getAll();
    this.assert(all.length >= 3, 'Should have at least 3 tags');
    
    const names = all.map(t => t.name);
    this.assert(names.includes('Tag1'), 'Should include Tag1');
    this.assert(names.includes('Tag2'), 'Should include Tag2');
    this.assert(names.includes('Tag3'), 'Should include Tag3');
  }

  // Test: Get most used tags
  async testGetMostUsed() {
    const tag1 = await this.repo.create({ name: 'Popular1' });
    const tag2 = await this.repo.create({ name: 'Popular2' });
    const tag3 = await this.repo.create({ name: 'Popular3' });

    // Set different usage counts
    await this.repo.update(tag1.tagId, { usageCount: 10 });
    await this.repo.update(tag2.tagId, { usageCount: 5 });
    await this.repo.update(tag3.tagId, { usageCount: 15 });

    const mostUsed = await this.repo.getMostUsed(2);
    this.assertEqual(mostUsed.length, 2, 'Should return 2 tags');
    this.assertEqual(mostUsed[0].name, 'Popular3', 'First should be most used');
    this.assertEqual(mostUsed[1].name, 'Popular1', 'Second should be second most used');
  }

  // Test: Update tag
  async testUpdateTag() {
    const tag = await this.repo.create({ name: 'Original' });
    
    const updated = await this.repo.update(tag.tagId, {
      name: 'Updated',
      relatedTags: ['Related1', 'Related2'],
      synonyms: ['Syn1']
    });

    this.assertEqual(updated.name, 'Updated', 'Name should be updated');
    this.assertEqual(updated.normalizedName, 'updated', 'Normalized name should be updated');
    this.assertArrayEqual(updated.relatedTags, ['Related1', 'Related2'], 'Related tags should be updated');
    this.assertArrayEqual(updated.synonyms, ['Syn1'], 'Synonyms should be updated');
  }

  // Test: Update prevents duplicate names
  async testUpdatePreventsDuplicates() {
    await this.repo.create({ name: 'Existing' });
    const tag = await this.repo.create({ name: 'ToUpdate' });

    await this.assertThrows(
      () => this.repo.update(tag.tagId, { name: 'Existing' }),
      'already exists',
      'Should throw when updating to existing name'
    );
  }

  // Test: Increment usage
  async testIncrementUsage() {
    const tag = await this.repo.create({ name: 'Counter' });
    this.assertEqual(tag.usageCount, 0, 'Initial count should be 0');

    await this.repo.incrementUsage(tag.tagId);
    let updated = await this.repo.findById(tag.tagId);
    this.assertEqual(updated.usageCount, 1, 'Count should be 1 after increment');
    this.assert(updated.lastUsed, 'LastUsed should be set');

    await this.repo.incrementUsage(tag.tagId);
    updated = await this.repo.findById(tag.tagId);
    this.assertEqual(updated.usageCount, 2, 'Count should be 2 after second increment');
  }

  // Test: Decrement usage
  async testDecrementUsage() {
    const tag = await this.repo.create({ name: 'Counter' });
    await this.repo.update(tag.tagId, { usageCount: 5 });

    await this.repo.decrementUsage(tag.tagId);
    let updated = await this.repo.findById(tag.tagId);
    this.assertEqual(updated.usageCount, 4, 'Count should be 4 after decrement');

    // Decrement to 0
    await this.repo.update(tag.tagId, { usageCount: 1 });
    await this.repo.decrementUsage(tag.tagId);
    updated = await this.repo.findById(tag.tagId);
    this.assertEqual(updated.usageCount, 0, 'Count should be 0');

    // Should not go negative
    await this.repo.decrementUsage(tag.tagId);
    updated = await this.repo.findById(tag.tagId);
    this.assertEqual(updated.usageCount, 0, 'Count should stay at 0');
  }

  // Test: Delete unused tag
  async testDeleteUnusedTag() {
    const tag = await this.repo.create({ name: 'Deletable' });
    this.assertEqual(tag.usageCount, 0, 'Usage count should be 0');

    const deleted = await this.repo.delete(tag.tagId);
    this.assertEqual(deleted, true, 'Should return true when deleted');

    const notFound = await this.repo.findById(tag.tagId);
    this.assertEqual(notFound, null, 'Tag should be deleted');
  }

  // Test: Cannot delete tag in use
  async testCannotDeleteTagInUse() {
    const tag = await this.repo.create({ name: 'InUse' });
    await this.repo.update(tag.tagId, { usageCount: 5 });

    await this.assertThrows(
      () => this.repo.delete(tag.tagId),
      'still used by',
      'Should throw when deleting tag in use'
    );

    const stillExists = await this.repo.findById(tag.tagId);
    this.assert(stillExists, 'Tag should still exist');
  }

  // Test: Search tags
  async testSearchTags() {
    await this.repo.create({ name: 'JavaScript' });
    await this.repo.create({ name: 'Java' });
    await this.repo.create({ name: 'Python' });

    const results = await this.repo.search('java');
    this.assert(results.length >= 2, 'Should find at least 2 tags');
    
    const names = results.map(t => t.name);
    this.assert(names.includes('JavaScript'), 'Should include JavaScript');
    this.assert(names.includes('Java'), 'Should include Java');
    this.assert(!names.includes('Python'), 'Should not include Python');
  }

  // Test: Search by synonym
  async testSearchBySynonym() {
    await this.repo.create({ name: 'JavaScript', synonyms: ['JS', 'ECMAScript'] });

    const results = await this.repo.search('ECMAScript');
    this.assert(results.length > 0, 'Should find tag by synonym');
    this.assertEqual(results[0].name, 'JavaScript', 'Should find JavaScript tag');
  }

  // Test: Get related tags
  async testGetRelatedTags() {
    await this.repo.create({ name: 'TypeScript', relatedTags: ['JavaScript', 'Node.js'] });
    await this.repo.create({ name: 'JavaScript' });
    await this.repo.create({ name: 'Node.js' });

    const related = await this.repo.getRelatedTags('TypeScript');
    this.assertEqual(related.length, 2, 'Should have 2 related tags');
    
    const names = related.map(t => t.name);
    this.assert(names.includes('JavaScript'), 'Should include JavaScript');
    this.assert(names.includes('Node.js'), 'Should include Node.js');
  }

  // Test: Merge tags
  async testMergeTags() {
    const source = await this.repo.create({ name: 'OldName', relatedTags: ['Related1'], synonyms: ['Syn1'] });
    const target = await this.repo.create({ name: 'NewName', relatedTags: ['Related2'], synonyms: ['Syn2'] });

    await this.repo.update(source.tagId, { usageCount: 10 });
    await this.repo.update(target.tagId, { usageCount: 5 });

    const merged = await this.repo.mergeTags(source.tagId, target.tagId);

    this.assertEqual(merged.usageCount, 15, 'Usage counts should be combined');
    this.assert(merged.relatedTags.length > 0, 'Should have merged related tags');
    this.assert(merged.synonyms.includes('OldName'), 'Should include source name as synonym');

    const sourceDeleted = await this.repo.findById(source.tagId);
    this.assertEqual(sourceDeleted, null, 'Source tag should be deleted');
  }

  // Test: Delete unused tags
  async testDeleteUnused() {
    await this.repo.create({ name: 'Unused1' });
    await this.repo.create({ name: 'Unused2' });
    const used = await this.repo.create({ name: 'Used' });
    await this.repo.update(used.tagId, { usageCount: 5 });

    const deleted = await this.repo.deleteUnused();
    this.assert(deleted >= 2, 'Should delete at least 2 unused tags');

    const stillExists = await this.repo.findById(used.tagId);
    this.assert(stillExists, 'Used tag should still exist');
  }

  // Test: Bulk create tags
  async testBulkCreate() {
    const names = ['Bulk1', 'Bulk2', 'Bulk3', 'Bulk1']; // Duplicate to test dedup
    const results = await this.repo.bulkCreate(names);

    this.assertEqual(results.tags.length, 4, 'Should return 4 tags');
    this.assertEqual(results.created, 3, 'Should create 3 new tags');
    this.assertEqual(results.existing, 1, 'Should return 1 existing tag');

    const all = await this.repo.getAll();
    const bulkTags = all.filter(t => t.name.startsWith('Bulk'));
    this.assertEqual(bulkTags.length, 3, 'Should have 3 unique bulk tags');
  }

  // Test: Get all with usage
  async testGetAllWithUsage() {
    const tag1 = await this.repo.create({ name: 'Tag1' });
    await this.repo.update(tag1.tagId, { usageCount: 10 });

    const withUsage = await this.repo.getAllWithUsage();
    this.assert(withUsage.length > 0, 'Should return tags');
    
    const found = withUsage.find(item => item.tag.name === 'Tag1');
    this.assert(found, 'Should find Tag1');
    this.assertEqual(found.usageCount, 10, 'Usage count should match');
  }

  // Test: Get by category (placeholder)
  async testGetByCategory() {
    const tags = await this.repo.getByCategory('some-category-id');
    this.assertArrayEqual(tags, [], 'Should return empty array (not implemented yet)');
  }

  // Test: Tag is created with embedding when embedding service succeeds
  async testCreateTagWithEmbedding() {
    const tag = await this.repo.create({ name: 'ML' });
    this.assert(tag, 'Tag should be created');
    this.assert(tag.embedding instanceof Float32Array, 'Tag should have embedding as Float32Array');
    this.assertEqual(tag.embeddingModel, 'test-model', 'Tag should have embeddingModel set');
  }

  // Test: Semantic dedup — near-duplicate name reuses existing tag
  async testSemanticDedupReuse() {
    const tag1 = await this.repo.create({ name: 'ML' });
    this.assert(tag1.embedding, 'First tag should have embedding');
    const tag2 = await this.repo.create({ name: 'Machine Learning' });
    this.assertEqual(tag1.tagId, tag2.tagId, 'Near-duplicate should return existing tag');
  }

  // Test: Semantic dedup — unrelated name creates new tag
  async testSemanticDedupCreateNew() {
    const tag1 = await this.repo.create({ name: 'ML' });
    const tag2 = await this.repo.create({ name: 'Cooking' });
    this.assertNotEqual(tag1.tagId, tag2.tagId, 'Unrelated tag should be created');
  }

  // Test: getAllWithEmbeddings returns only tags with embeddings
  async testGetAllWithEmbeddings() {
    await this.repo.create({ name: 'ML' });
    await this.repo.create({ name: 'Cooking' });
    const withEmbeddings = await this.repo.getAllWithEmbeddings();
    this.assertEqual(withEmbeddings.length, 2, 'Both tags have embeddings');
    const bareTag = Tag.create({ name: 'BareTag', usageCount: 0 });
    const db = await this.repo.getDatabase();
    await db.add('tags', bareTag.toObject());
    const withEmbeddings2 = await this.repo.getAllWithEmbeddings();
    this.assertEqual(withEmbeddings2.length, 2, 'Bare tag without embedding should be filtered out');
  }

  // Test: Tag.create accepts optional embedding/embeddingModel
  async testTagCreateWithEmbeddingField() {
    const embedding = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    const tag = Tag.create({ name: 'Embedded', embedding, embeddingModel: 'test-model' });
    this.assert(tag.embedding instanceof Float32Array, 'Tag should store embedding');
    this.assertEqual(tag.embeddingModel, 'test-model', 'Tag should store embeddingModel');
  }

  // Run all tests
  async runAllTests() {
    console.log('🧪 Starting TagRepository Test Suite\n');

    await this.setup();

    await this.runTest('Create tag with all fields', () => this.testCreateTag());
    await this.runTest('Create tag with minimal fields', () => this.testCreateTagMinimal());
    await this.teardown(); await this.setup();
    
    await this.runTest('Deduplication case insensitive', () => this.testDeduplicationCaseInsensitive());
    await this.teardown(); await this.setup();
    
    await this.runTest('Find by ID', () => this.testFindById());
    await this.teardown(); await this.setup();
    
    await this.runTest('Find by name', () => this.testFindByName());
    await this.teardown(); await this.setup();
    
    await this.runTest('Get or create', () => this.testGetOrCreate());
    await this.teardown(); await this.setup();
    
    await this.runTest('Get all tags', () => this.testGetAll());
    await this.teardown(); await this.setup();
    
    await this.runTest('Get most used tags', () => this.testGetMostUsed());
    await this.teardown(); await this.setup();
    
    await this.runTest('Update tag', () => this.testUpdateTag());
    await this.teardown(); await this.setup();
    
    await this.runTest('Update prevents duplicates', () => this.testUpdatePreventsDuplicates());
    await this.teardown(); await this.setup();
    
    await this.runTest('Increment usage', () => this.testIncrementUsage());
    await this.teardown(); await this.setup();
    
    await this.runTest('Decrement usage', () => this.testDecrementUsage());
    await this.teardown(); await this.setup();
    
    await this.runTest('Delete unused tag', () => this.testDeleteUnusedTag());
    await this.teardown(); await this.setup();
    
    await this.runTest('Cannot delete tag in use', () => this.testCannotDeleteTagInUse());
    await this.teardown(); await this.setup();
    
    await this.runTest('Search tags', () => this.testSearchTags());
    await this.teardown(); await this.setup();
    
    await this.runTest('Search by synonym', () => this.testSearchBySynonym());
    await this.teardown(); await this.setup();
    
    await this.runTest('Get related tags', () => this.testGetRelatedTags());
    await this.teardown(); await this.setup();
    
    await this.runTest('Merge tags', () => this.testMergeTags());
    await this.teardown(); await this.setup();
    
    await this.runTest('Delete unused tags', () => this.testDeleteUnused());
    await this.teardown(); await this.setup();
    
    await this.runTest('Bulk create tags', () => this.testBulkCreate());
    await this.teardown(); await this.setup();
    
    await this.runTest('Get all with usage', () => this.testGetAllWithUsage());
    await this.teardown(); await this.setup();
    
    await this.runTest('Get by category (placeholder)', () => this.testGetByCategory());
    await this.teardown(); await this.setup();

    await this.runTest('Create tag with embedding', () => this.testCreateTagWithEmbedding());
    await this.teardown(); await this.setup();

    await this.runTest('Semantic dedup reuses near-duplicate', () => this.testSemanticDedupReuse());
    await this.teardown(); await this.setup();

    await this.runTest('Semantic dedup creates new for unrelated', () => this.testSemanticDedupCreateNew());
    await this.teardown(); await this.setup();

    await this.runTest('getAllWithEmbeddings filters bare tags', () => this.testGetAllWithEmbeddings());
    await this.teardown(); await this.setup();

    await this.runTest('Tag.create accepts embedding fields', () => this.testTagCreateWithEmbeddingField());
    await this.teardown();

    this.printSummary();
  }

  printSummary() {
    const duration = Date.now() - this.startTime;
    const total = this.passed + this.failed;
    const passRate = total > 0 ? ((this.passed / total) * 100).toFixed(1) : '0';

    console.log('\n' + '='.repeat(60));
    console.log('📊 TagRepository Test Results');
    console.log('='.repeat(60));
    console.log(`Total Tests:  ${total}`);
    console.log(`✅ Passed:    ${this.passed}`);
    console.log(`❌ Failed:    ${this.failed}`);
    console.log(`Pass Rate:    ${passRate}%`);
    console.log(`Duration:     ${duration}ms`);
    console.log('='.repeat(60));

    if (this.failed === 0) {
      console.log('🎉 All tests passed!');
    } else {
      console.log('⚠️  Some tests failed. Review logs above for details.');
    }
  }
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new TagRepositoryTestSuite();
  suite.runAllTests().catch(console.error);
}

export { TagRepositoryTestSuite };
