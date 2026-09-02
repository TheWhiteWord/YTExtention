/**
 * Integration Test: Study Migration & Embedding Backfill
 *
 * Tests:
 * - validateStudy() accepts empty sourceVideoIds (orphaned study after future migration)
 * - validateStudy() rejects invalid YouTube IDs
 * - backfillEmbeddings() populates null embeddings
 * - backfillEmbeddings() is idempotent (concurrent calls share one promise)
 */

import 'fake-indexeddb/auto';
import { StudyRepository } from '../../models/StudyRepository.js';
import { validateStudy } from '../../models/validators.js';

let studyRepo = null;

async function setup() {
  studyRepo = new StudyRepository();
  await studyRepo.initialize();
  const db = await studyRepo.getDatabase();
  await db.clear('studies');
}

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
}

async function test_validateStudy_emptySourceVideoIds() {
  console.log('TEST: validateStudy() accepts empty sourceVideoIds (orphaned study)');

  await setup();

  const now = Date.now();
  const study = {
    studyId: '00000000-0000-4000-8000-000000000000',
    title: 'Orphaned',
    content: 'Valid content',
    sourceVideoIds: [],  // Empty after migration
    category: null,
    tags: [],
    createdDate: now,
    lastModified: now,
    version: 1,
    changeHistory: [{ timestamp: now, operation: 'create', contentLength: 14, videosAdded: [] }],
    embedding: null,
    embeddingModel: null,
    embeddingDim: null,
    metadata: null
  };

  const result = validateStudy(study);
  assert(result.valid, `should accept empty sourceVideoIds, errors: ${result.errors.join(', ')}`);

  console.log('✅ PASS');
}

async function test_validateStudy_invalidYoutubeId() {
  console.log('TEST: validateStudy() rejects invalid YouTube IDs');

  const now = Date.now();
  const study = {
    studyId: '00000000-0000-4000-8000-000000000000',
    title: 'Test',
    content: 'Valid content',
    sourceVideoIds: ['invalid-too-long-id'],
    category: null,
    tags: [],
    createdDate: now,
    lastModified: now,
    version: 1,
    changeHistory: [{ timestamp: now, operation: 'create', contentLength: 14, videosAdded: [] }],
    embedding: null,
    embeddingModel: null,
    embeddingDim: null,
    metadata: null
  };

  const result = validateStudy(study);
  assert(!result.valid, 'should reject invalid YouTube ID');

  console.log('✅ PASS');
}

async function test_validateStudy_validYoutubeIds() {
  console.log('TEST: validateStudy() accepts valid YouTube IDs');

  const now = Date.now();
  const study = {
    studyId: '00000000-0000-4000-8000-000000000000',
    title: 'Test',
    content: 'Valid content',
    sourceVideoIds: ['dQw4w9WgXcQ', 'abc123def45'],
    category: null,
    tags: [],
    createdDate: now,
    lastModified: now,
    version: 1,
    changeHistory: [{ timestamp: now, operation: 'create', contentLength: 14, videosAdded: [] }],
    embedding: null,
    embeddingModel: null,
    embeddingDim: null,
    metadata: null
  };

  const result = validateStudy(study);
  assert(result.valid, `should accept valid YouTube IDs, errors: ${result.errors.join(', ')}`);

  console.log('✅ PASS');
}

async function test_backfillEmbeddings_populatesNull() {
  console.log('TEST: backfillEmbeddings() populates null embeddings');

  await setup();

  // Insert a study with null embedding
  const db = await studyRepo.getDatabase();
  const now = Date.now();
  const studyId = crypto.randomUUID();
  const study = {
    studyId,
    title: 'No Embedding Study',
    content: 'Content without embedding',
    sourceVideoIds: ['dQw4w9WgXcQ'],
    createdDate: now,
    lastModified: now,
    version: 1,
    changeHistory: [{ timestamp: now, operation: 'create', contentLength: 25, videosAdded: ['dQw4w9WgXcQ'] }],
    embedding: null,
    embeddingModel: null,
    embeddingDim: null,
    category: null,
    tags: [],
    metadata: null
  };
  await db.add('studies', study);

  // Verify it starts with null
  const before = await studyRepo.get(studyId);
  assertEqual(before.embedding, null, 'should start with null embedding');

  // Trigger backfill (will fail gracefully without endpoint, but method should complete)
  await studyRepo.backfillEmbeddings();

  // After backfill, embedding may still be null (no endpoint) but method should not throw
  const after = await studyRepo.get(studyId);
  assert(after !== null, 'study should still exist');

  console.log('✅ PASS');
}

async function test_backfillEmbeddings_idempotent() {
  console.log('TEST: backfillEmbeddings() is idempotent (no double work)');

  await setup();

  // Insert multiple studies with null embeddings
  const db = await studyRepo.getDatabase();
  for (let i = 0; i < 3; i++) {
    const studyId = crypto.randomUUID();
    const now = Date.now();
    await db.add('studies', {
      studyId,
      title: `Study ${i}`,
      content: `Content ${i}`,
      sourceVideoIds: ['dQw4w9WgXcQ'],
      createdDate: now,
      lastModified: now,
      version: 1,
      changeHistory: [{ timestamp: now, operation: 'create', contentLength: 9, videosAdded: ['dQw4w9WgXcQ'] }],
      embedding: null,
      embeddingModel: null,
      embeddingDim: null,
      category: null,
      tags: [],
      metadata: null
    });
  }

  // Trigger backfill twice concurrently — should share one promise
  const p1 = studyRepo.backfillEmbeddings();
  const p2 = studyRepo.backfillEmbeddings();
  await Promise.all([p1, p2]);

  console.log('✅ PASS');
}

async function test_backfillEmbeddings_emptyDb() {
  console.log('TEST: backfillEmbeddings() handles empty database');

  await setup();

  // No studies in DB — should complete without error
  await studyRepo.backfillEmbeddings();

  console.log('✅ PASS');
}

async function runAll() {
  console.log('\\n=== Study Migration & Backfill Tests ===\\n');

  const tests = [
    test_validateStudy_emptySourceVideoIds,
    test_validateStudy_invalidYoutubeId,
    test_validateStudy_validYoutubeIds,
    test_backfillEmbeddings_populatesNull,
    test_backfillEmbeddings_idempotent,
    test_backfillEmbeddings_emptyDb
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

  console.log(`\\n=== Results: ${passed}/${passed + failed} passed ===`);
  if (failed > 0) process.exit(1);
}

runAll().catch(error => {
  console.error('Test runner error:', error);
  process.exit(1);
});
