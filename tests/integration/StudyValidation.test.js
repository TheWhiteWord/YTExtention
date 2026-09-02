/**
 * Integration Test: validateStudy Edge Cases
 *
 * Directly tests validateStudy() for YouTube ID format, content size,
 * category/metadata shape, and timestamp ordering.
 */

import 'fake-indexeddb/auto';
import { validateStudy } from '../../models/validators.js';

function baseStudy(overrides = {}) {
  const now = Date.now();
  return {
    studyId: '00000000-0000-4000-8000-000000000000',
    title: 'Test',
    content: 'Valid content',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    category: null,
    tags: [],
    createdDate: now,
    lastModified: now,
    version: 1,
    changeHistory: [{ timestamp: now, operation: 'create', contentLength: 10, videosAdded: ['dQw4w9WgXcQ'] }],
    embedding: null,
    embeddingModel: null,
    embeddingDim: null,
    metadata: null,
    ...overrides
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function assertIncludes(errors, substring, label) {
  if (!errors.some(e => e.toLowerCase().includes(substring))) {
    throw new Error(`${label}: expected error including "${substring}", got: [${errors.join(', ')}]`);
  }
}

async function test_youtubeId_invalidFormat() {
  console.log('TEST: sourceVideoIds with invalid YouTube ID format is rejected');

  const study = baseStudy({ sourceVideoIds: ['invalid'] });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, 'youtube', 'error should mention YouTube');

  console.log('✅ PASS');
}

async function test_youtubeId_validFormat() {
  console.log('TEST: sourceVideoIds with valid 11-char YouTube ID is accepted');

  const study = baseStudy({ sourceVideoIds: ['dQw4w9WgXcQ'] });
  const result = validateStudy(study);
  assert(result.valid, `should be valid, errors: ${result.errors.join(', ')}`);

  console.log('✅ PASS');
}

async function test_youtubeId_mixed() {
  console.log('TEST: sourceVideoIds with one valid and one invalid ID is rejected');

  const study = baseStudy({ sourceVideoIds: ['dQw4w9WgXcQ', 'bad'] });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, 'bad', 'error should mention the bad ID');

  console.log('✅ PASS');
}

async function test_content_empty() {
  console.log('TEST: empty content is rejected');

  const study = baseStudy({ content: '' });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, 'empty', 'error should mention empty');

  console.log('✅ PASS');
}

async function test_content_oversized() {
  console.log('TEST: content > 100KB is rejected');

  const study = baseStudy({ content: 'x'.repeat(100001) });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, '100kb', 'error should mention 100KB');

  console.log('✅ PASS');
}

async function test_content_valid() {
  console.log('TEST: valid content is accepted');

  const study = baseStudy({ content: '# Valid\n\nContent here' });
  const result = validateStudy(study);
  assert(result.valid, `should be valid, errors: ${result.errors.join(', ')}`);

  console.log('✅ PASS');
}

async function test_category_invalidType() {
  console.log('TEST: category with non-string type is rejected');

  const study = baseStudy({ category: 123 });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, 'category', 'error should mention category');

  console.log('✅ PASS');
}

async function test_category_tooLong() {
  console.log('TEST: category > 50 chars is rejected');

  const study = baseStudy({ category: 'x'.repeat(51) });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, 'category', 'error should mention category');

  console.log('✅ PASS');
}

async function test_category_valid() {
  console.log('TEST: valid category is accepted');

  const study = baseStudy({ category: 'philosophy' });
  const result = validateStudy(study);
  assert(result.valid, `should be valid, errors: ${result.errors.join(', ')}`);

  console.log('✅ PASS');
}

async function test_category_null() {
  console.log('TEST: null category is accepted');

  const study = baseStudy({ category: null });
  const result = validateStudy(study);
  assert(result.valid, `should be valid, errors: ${result.errors.join(', ')}`);

  console.log('✅ PASS');
}

async function test_metadata_invalidType() {
  console.log('TEST: metadata with non-object type is rejected');

  const study = baseStudy({ metadata: 'string' });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, 'metadata', 'error should mention metadata');

  console.log('✅ PASS');
}

async function test_metadata_arrayRejected() {
  console.log('TEST: metadata as array is rejected');

  const study = baseStudy({ metadata: ['not', 'allowed'] });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, 'metadata', 'error should mention metadata');

  console.log('✅ PASS');
}

async function test_metadata_valid() {
  console.log('TEST: valid metadata object is accepted');

  const study = baseStudy({ metadata: { pipelineType: 'analysis', depth: 'deep' } });
  const result = validateStudy(study);
  assert(result.valid, `should be valid, errors: ${result.errors.join(', ')}`);

  console.log('✅ PASS');
}

async function test_timestamp_lastModifiedBeforeCreated() {
  console.log('TEST: lastModified < createdDate is rejected');

  const now = Date.now();
  const study = baseStudy({ createdDate: now + 1000, lastModified: now });
  const result = validateStudy(study);
  assert(!result.valid, 'should be invalid');
  assertIncludes(result.errors, 'lastmodified', 'error should mention lastModified');

  console.log('✅ PASS');
}

async function test_timestamp_equal() {
  console.log('TEST: lastModified === createdDate is accepted');

  const now = Date.now();
  const study = baseStudy({ createdDate: now, lastModified: now });
  const result = validateStudy(study);
  assert(result.valid, `should be valid, errors: ${result.errors.join(', ')}`);

  console.log('✅ PASS');
}

async function runAll() {
  console.log('\n=== StudyValidation Edge Cases ===\n');

  const tests = [
    test_youtubeId_invalidFormat,
    test_youtubeId_validFormat,
    test_youtubeId_mixed,
    test_content_empty,
    test_content_oversized,
    test_content_valid,
    test_category_invalidType,
    test_category_tooLong,
    test_category_valid,
    test_category_null,
    test_metadata_invalidType,
    test_metadata_arrayRejected,
    test_metadata_valid,
    test_timestamp_lastModifiedBeforeCreated,
    test_timestamp_equal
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
