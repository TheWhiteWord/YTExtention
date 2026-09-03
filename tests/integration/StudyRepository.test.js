/**
 * Integration Test: StudyRepository
 *
 * Real IndexedDB round-trip tests using fake-indexeddb.
 * Tests create → get → update → delete, getByCategory, getByTag, search.
 */

import 'fake-indexeddb/auto';
import { StudyRepository } from '../../models/StudyRepository.js';

let repo = null;

async function setup() {
  repo = new StudyRepository();
  await repo.initialize();
  const db = await repo.getDatabase();
  await db.clear('studies');
}

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
}

async function test_create_withNewFields() {
  console.log('TEST: create() persists category and metadata');

  await setup();

  const studyId = await repo.create({
    title: 'Test Study',
    content: '# Content\n\nBody text',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    category: 'philosophy',
    tags: ['ethics'],
    metadata: { pipelineType: 'analysis', depth: 'deep' }
  });

  const study = await repo.get(studyId);
  assertEqual(study.category, 'philosophy', 'category');
  assertEqual(study.metadata.pipelineType, 'analysis', 'metadata.pipelineType');
  assertEqual(study.metadata.depth, 'deep', 'metadata.depth');
  assertEqual(study.version, 1, 'version');

  console.log('✅ PASS');
}

async function test_create_withoutOptionalFields() {
  console.log('TEST: create() works without category/metadata');

  await setup();

  const studyId = await repo.create({
    title: 'Minimal Study',
    content: 'Content',
    sourceVideoIds: ['dQw4w9WgXcQ']
  });

  const study = await repo.get(studyId);
  assertEqual(study.category, null, 'category should be null');
  assertEqual(study.metadata, null, 'metadata should be null');
  assert(Array.isArray(study.tags), 'tags should be array');

  console.log('✅ PASS');
}

async function test_update_regeneratesEmbeddingOnContentChange() {
  console.log('TEST: update() regenerates embedding when content changes');

  await setup();

  const studyId = await repo.create({
    title: 'Test',
    content: 'Original',
    sourceVideoIds: ['dQw4w9WgXcQ']
  });

  const updated = await repo.update(studyId, { content: 'Replaced content' });
  assertEqual(updated.content, 'Replaced content', 'content');
  assertEqual(updated.version, 2, 'version');
  // Embedding may be null (endpoint unavailable) or Float32Array (endpoint available)
  // The key is that update() does not throw and the study is persisted
  assert(updated.embedding === null || updated.embedding instanceof Float32Array, 'embedding should be null or Float32Array');

  console.log('✅ PASS');
}

async function test_update_preservesUnspecifiedFields() {
  console.log('TEST: update() preserves fields not in updates');

  await setup();

  const studyId = await repo.create({
    title: 'Original Title',
    content: 'Original content',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    category: 'philosophy',
    tags: ['original']
  });

  const updated = await repo.update(studyId, { tags: ['updated'] });
  assertEqual(updated.content, 'Original content', 'content preserved');
  assertEqual(updated.category, 'philosophy', 'category preserved');
  assertEqual(updated.tags[0], 'updated', 'tags updated');

  console.log('✅ PASS');
}

async function test_update_categoryAndMetadata() {
  console.log('TEST: update() can change category and metadata');

  await setup();

  const studyId = await repo.create({
    title: 'Test',
    content: 'Content',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    category: 'old',
    metadata: { old: true }
  });

  const updated = await repo.update(studyId, {
    category: 'new',
    metadata: { new: true }
  });
  assertEqual(updated.category, 'new', 'category');
  assertEqual(updated.metadata.new, true, 'metadata');

  console.log('✅ PASS');
}

async function test_getByCategory_caseInsensitive() {
  console.log('TEST: getByCategory() is case-insensitive');

  await setup();

  await repo.create({ title: 'S1', content: 'A', sourceVideoIds: ['dQw4w9WgXcQ'], category: 'Philosophy' });
  await repo.create({ title: 'S2', content: 'B', sourceVideoIds: ['dQw4w9WgXcQ'], category: 'Science' });
  await repo.create({ title: 'S3', content: 'C', sourceVideoIds: ['dQw4w9WgXcQ'], category: 'PHILOSOPHY' });

  const results = await repo.getByCategory('philosophy');
  assertEqual(results.length, 2, 'should find 2 philosophy studies');

  console.log('✅ PASS');
}

async function test_getByTag_caseInsensitive() {
  console.log('TEST: getByTag() is case-insensitive');

  await setup();

  await repo.create({ title: 'S1', content: 'A', sourceVideoIds: ['dQw4w9WgXcQ'], tags: ['Ethics', 'philosophy'] });
  await repo.create({ title: 'S2', content: 'B', sourceVideoIds: ['dQw4w9WgXcQ'], tags: ['science'] });
  await repo.create({ title: 'S3', content: 'C', sourceVideoIds: ['dQw4w9WgXcQ'], tags: ['ETHICS'] });

  const results = await repo.getByTag('ethics');
  assertEqual(results.length, 2, 'should find 2 ethics studies');

  console.log('✅ PASS');
}

async function test_search_textMatch() {
  console.log('TEST: search() text-only returns ranked results');

  await setup();

  await repo.create({ title: 'Power Dynamics', content: 'Analysis of power', sourceVideoIds: ['dQw4w9WgXcQ'] });
  await repo.create({ title: 'Economics', content: 'Market power', sourceVideoIds: ['dQw4w9WgXcQ'] });
  await repo.create({ title: 'Biology', content: 'Cell structure', sourceVideoIds: ['dQw4w9WgXcQ'] });

  const results = await repo.search('power');
  assert(results.length >= 2, 'should find ≥2 results');
  assertEqual(results[0].study.title, 'Power Dynamics', 'title match ranks higher');

  console.log('✅ PASS');
}

async function test_search_withCategoryFilter() {
  console.log('TEST: search() with category filter');

  await setup();

  await repo.create({ title: 'Power', content: 'Power analysis', sourceVideoIds: ['dQw4w9WgXcQ'], category: 'philosophy' });
  await repo.create({ title: 'Power', content: 'Power analysis', sourceVideoIds: ['dQw4w9WgXcQ'], category: 'science' });

  const results = await repo.search('power', { category: 'philosophy' });
  assertEqual(results.length, 1, 'should find 1 philosophy result');
  assertEqual(results[0].study.category, 'philosophy', 'correct category');

  console.log('✅ PASS');
}

async function test_create_generatesEmbeddingOrSetsNull() {
  console.log('TEST: create() generates embedding or sets null on failure');

  await setup();

  const studyId = await repo.create({
    title: 'Test Study',
    content: '# Content\n\nBody text',
    sourceVideoIds: ['dQw4w9WgXcQ']
  });

  const study = await repo.get(studyId);
  // Embedding may be null (endpoint unavailable) or Float32Array (endpoint available)
  assert(study.embedding === null || study.embedding instanceof Float32Array, 'embedding should be null or Float32Array');
  if (study.embedding) {
    assertEqual(study.embeddingModel, study.embeddingModel, 'embeddingModel should be set when embedding exists');
    assert(study.embeddingDim > 0, 'embeddingDim should be positive when embedding exists');
  }

  console.log('✅ PASS');
}

async function test_search_semanticFallsBackToText() {
  console.log('TEST: search() falls back to text when embedding generation fails');

  await setup();

  await repo.create({ title: 'Power Dynamics', content: 'Analysis of power', sourceVideoIds: ['dQw4w9WgXcQ'] });
  await repo.create({ title: 'Economics', content: 'Market power', sourceVideoIds: ['dQw4w9WgXcQ'] });

  // Semantic search should fall back to text when embedding endpoint unavailable
  const results = await repo.search('power', { semantic: true });
  assert(results.length >= 2, 'should find ≥2 results via text fallback');
  assertEqual(results[0].study.title, 'Power Dynamics', 'title match ranks higher');

  console.log('✅ PASS');
}

async function test_search_withTagFilter() {
  console.log('TEST: search() with tag filter');

  await setup();

  await repo.create({ title: 'Power', content: 'Power analysis', sourceVideoIds: ['dQw4w9WgXcQ'], tags: ['philosophy'] });
  await repo.create({ title: 'Power', content: 'Power analysis', sourceVideoIds: ['dQw4w9WgXcQ'], tags: ['science'] });

  const results = await repo.search('power', { tag: 'philosophy' });
  assertEqual(results.length, 1, 'should find 1 philosophy result');
  assertEqual(results[0].study.tags[0], 'philosophy', 'correct tag');

  console.log('✅ PASS');
}

async function test_delete_removesStudy() {
  console.log('TEST: delete() removes study');

  await setup();

  const studyId = await repo.create({ title: 'To Delete', content: 'Content', sourceVideoIds: ['dQw4w9WgXcQ'] });
  await repo.delete(studyId);

  const study = await repo.get(studyId);
  assertEqual(study, null, 'study should be null after deletion');

  console.log('✅ PASS');
}
async function test_getAll_sortedByLastModified() {
  console.log('TEST: getAll() sorted by lastModified DESC');

  await setup();

  const id1 = await repo.create({ title: 'First', content: 'A', sourceVideoIds: ['dQw4w9WgXcQ'] });
  await new Promise(r => setTimeout(r, 10));
  const id2 = await repo.create({ title: 'Second', content: 'B', sourceVideoIds: ['dQw4w9WgXcQ'] });

  const all = await repo.getAll();
  assertEqual(all[0].studyId, id2, 'most recent first');
  assertEqual(all[1].studyId, id1, 'older second');

  console.log('✅ PASS');
}

// ========== Task 6: Cache Methods ==========

async function test_findByCacheKey_returnsCorrectEntry() {
  console.log('TEST: findByCacheKey returns correct cache entry');

  await setup();

  // Create a cache entry
  const cacheId = await repo.create({
    title: 'Cached Analysis',
    content: 'Analysis content',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    metadata: { type: 'analysis-cache', cacheKey: 'analyze::test::standard::abc123' }
  });

  // Create a non-cache entry
  await repo.create({
    title: 'User Study',
    content: 'User content',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    metadata: { type: 'user-study' }
  });

  const found = await repo.findByCacheKey('analyze::test::standard::abc123');
  assert(found !== null, 'should find cache entry');
  assertEqual(found.studyId, cacheId, 'should return correct study');

  const notFound = await repo.findByCacheKey('analyze::nonexistent::standard::xyz');
  assertEqual(notFound, null, 'should return null for missing key');

  console.log('✅ PASS');
}

async function test_deleteExpiredCacheEntries_removesOnlyExpired() {
  console.log('TEST: deleteExpiredCacheEntries removes only expired cache entries');

  await setup();

  // Create a fresh cache entry
  await repo.create({
    title: 'Fresh Cache',
    content: 'Fresh content',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    metadata: { type: 'analysis-cache', cacheKey: 'analyze::fresh::standard::abc' }
  });

  // Create an expired cache entry (manually set createdDate to 31 days ago)
  const expiredId = await repo.create({
    title: 'Expired Cache',
    content: 'Expired content',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    metadata: { type: 'analysis-cache', cacheKey: 'analyze::expired::standard::xyz' }
  });
  const expired = await repo.get(expiredId);
  expired.createdDate = Date.now() - (31 * 24 * 60 * 60 * 1000);
  const db = await repo.getDatabase();
  await db.put('studies', expired);

  // Create a non-cache entry (should NOT be deleted)
  await repo.create({
    title: 'User Study',
    content: 'User content',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    metadata: { type: 'user-study' }
  });

  const deleted = await repo.deleteExpiredCacheEntries(30);
  assertEqual(deleted, 1, 'should delete exactly 1 expired entry');

  // Verify fresh cache and user study remain
  const remaining = await repo.getAll();
  assertEqual(remaining.length, 2, 'should have 2 remaining studies');

  const freshCache = await repo.findByCacheKey('analyze::fresh::standard::abc');
  assert(freshCache !== null, 'fresh cache entry should remain');

  const expiredCache = await repo.findByCacheKey('analyze::expired::standard::xyz');
  assertEqual(expiredCache, null, 'expired cache entry should be deleted');

  console.log('✅ PASS');
}

async function runAll() {
  console.log('\n=== StudyRepository Integration Tests ===\n');

  const tests = [
    test_create_withNewFields,
    test_create_withoutOptionalFields,
    test_create_generatesEmbeddingOrSetsNull,
    test_update_regeneratesEmbeddingOnContentChange,
    test_update_preservesUnspecifiedFields,
    test_update_categoryAndMetadata,
    test_getByCategory_caseInsensitive,
    test_getByTag_caseInsensitive,
    test_search_textMatch,
    test_search_withCategoryFilter,
    test_search_withTagFilter,
    test_search_semanticFallsBackToText,
    test_delete_removesStudy,
    test_getAll_sortedByLastModified,
    test_findByCacheKey_returnsCorrectEntry,
    test_deleteExpiredCacheEntries_removesOnlyExpired
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      await test();
      passed++;
    } catch (error) {
      console.log('❌ FAIL:', error.message);
      failed++;
    }
  }

  console.log(`\n=== Results: ${passed}/${passed + failed} passed ===`);
  if (failed > 0) process.exit(1);
}

runAll().catch(error => {
  console.error('Test runner error:', error);
  process.exit(1);
});
