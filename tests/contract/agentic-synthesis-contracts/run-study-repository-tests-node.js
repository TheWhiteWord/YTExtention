#!/usr/bin/env node

/**
 * Node.js Test Runner for StudyRepository Contract Tests
 * 
 * Runs the contract tests for T026-T029 (create, append, export, CRUD).
 * Uses fake-indexeddb for Node.js environment.
 */

// Setup fake-indexeddb for Node.js
import 'fake-indexeddb/auto';

// fake-indexeddb/auto automatically sets up global indexedDB, IDBKeyRange, etc.

// Polyfill crypto.randomUUID for Node.js < 19
if (!globalThis.crypto) {
  globalThis.crypto = {};
}
if (!globalThis.crypto.randomUUID) {
  globalThis.crypto.randomUUID = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };
}

// Import StudyRepository
import { StudyRepository } from '../../../models/StudyRepository.js';

// Helper functions
let repoInstance = null;

async function getRepo() {
  if (!repoInstance) {
    repoInstance = new StudyRepository();
    await repoInstance.initialize();
  }
  return repoInstance;
}

async function clearAllStudies() {
  const repo = await getRepo();
  const db = await repo.getDatabase();
  await db.clear('studies');
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Test 1: Create study with valid data
async function test_create_validData() {
  console.log('\nTEST 1: create() creates study with valid UUID and metadata');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    const studyId = await repo.create({
      title: 'Power Dynamics Synthesis',
      content: '# Analysis\n\nPower flows through economic structures...',
      sourceVideoIds: ['abc', 'def'],
      tags: ['philosophy', 'power']
    });
    
    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(studyId)) {
      throw new Error(`Invalid UUID format: ${studyId}`);
    }
    
    // Retrieve and validate
    const study = await repo.get(studyId);
    if (!study) {
      throw new Error('Study not found after creation');
    }
    
    if (study.title !== 'Power Dynamics Synthesis') {
      throw new Error(`Title mismatch: ${study.title}`);
    }
    
    if (study.version !== 1) {
      throw new Error(`Expected version 1, got ${study.version}`);
    }
    
    if (!Array.isArray(study.changeHistory) || study.changeHistory.length !== 1) {
      throw new Error('changeHistory should have 1 entry');
    }
    
    if (study.changeHistory[0].operation !== 'create') {
      throw new Error(`First entry should be 'create', got ${study.changeHistory[0].operation}`);
    }
    
    console.log('✅ PASS: create() works correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 2: Append content to study
async function test_append_incrementsVersion() {
  console.log('\nTEST 2: append() increments version and updates content');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    const studyId = await repo.create({
      title: 'Test Study',
      content: 'Original content',
      sourceVideoIds: ['abc'],
      tags: []
    });
    
    await wait(10); // Ensure timestamp difference
    
    const updated = await repo.append(
      studyId,
      'Additional section',
      ['def']
    );
    
    if (updated.content !== 'Original content\n\nAdditional section') {
      throw new Error(`Content mismatch: "${updated.content}"`);
    }
    
    if (updated.version !== 2) {
      throw new Error(`Expected version 2, got ${updated.version}`);
    }
    
    if (!updated.sourceVideoIds.includes('abc') || !updated.sourceVideoIds.includes('def')) {
      throw new Error(`sourceVideoIds missing videos: ${updated.sourceVideoIds}`);
    }
    
    if (updated.changeHistory.length !== 2) {
      throw new Error(`Expected 2 changeHistory entries, got ${updated.changeHistory.length}`);
    }
    
    if (updated.changeHistory[1].operation !== 'append') {
      throw new Error(`Second entry should be 'append', got ${updated.changeHistory[1].operation}`);
    }
    
    if (!Array.isArray(updated.changeHistory[1].videosAdded) || updated.changeHistory[1].videosAdded[0] !== 'def') {
      throw new Error('changeHistory[1].videosAdded incorrect');
    }
    
    console.log('✅ PASS: append() works correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 3: Get all studies sorted by lastModified
async function test_getAll_sortedByDate() {
  console.log('\nTEST 3: getAll() returns studies sorted by lastModified DESC');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    
    const id1 = await repo.create({
      title: 'Study 1',
      content: 'A',
      sourceVideoIds: ['abc'],
      tags: []
    });
    
    await wait(10);
    
    const id2 = await repo.create({
      title: 'Study 2',
      content: 'B',
      sourceVideoIds: ['def'],
      tags: []
    });
    
    const all = await repo.getAll();
    
    if (all.length !== 2) {
      throw new Error(`Expected 2 studies, got ${all.length}`);
    }
    
    if (all[0].studyId !== id2) {
      throw new Error(`First study should be ${id2} (most recent), got ${all[0].studyId}`);
    }
    
    if (all[1].studyId !== id1) {
      throw new Error(`Second study should be ${id1}, got ${all[1].studyId}`);
    }
    
    console.log('✅ PASS: getAll() sorts correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 4: Delete study
async function test_delete_removesStudy() {
  console.log('\nTEST 4: delete() removes study from database');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    
    const studyId = await repo.create({
      title: 'To Delete',
      content: 'Content',
      sourceVideoIds: ['abc'],
      tags: []
    });
    
    await repo.delete(studyId);
    
    const study = await repo.get(studyId);
    if (study !== null) {
      throw new Error('Study should be null after deletion');
    }
    
    console.log('✅ PASS: delete() works correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 5: Error on invalid title
async function test_create_invalidTitle() {
  console.log('\nTEST 5: create() throws error on invalid title');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    
    // Test empty title
    try {
      await repo.create({
        title: '',
        content: 'Content',
        sourceVideoIds: ['abc'],
        tags: []
      });
      console.log('❌ FAIL: Should throw on empty title');
      return false;
    } catch (error) {
      if (!error.message.toLowerCase().includes('title')) {
        throw new Error(`Wrong error message for empty title: ${error.message}`);
      }
    }
    
    // Test too long title
    try {
      await repo.create({
        title: 'x'.repeat(201),
        content: 'Content',
        sourceVideoIds: ['abc'],
        tags: []
      });
      console.log('❌ FAIL: Should throw on title > 200 chars');
      return false;
    } catch (error) {
      if (!error.message.toLowerCase().includes('title')) {
        throw new Error(`Wrong error message for long title: ${error.message}`);
      }
    }
    
    console.log('✅ PASS: create() validates title correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 6: Error on missing source videos
async function test_create_noSourceVideos() {
  console.log('\nTEST 6: create() throws error on empty sourceVideoIds');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    
    try {
      await repo.create({
        title: 'Test',
        content: 'Content',
        sourceVideoIds: [],
        tags: []
      });
      console.log('❌ FAIL: Should throw on empty sourceVideoIds');
      return false;
    } catch (error) {
      if (!error.message.toLowerCase().includes('video')) {
        throw new Error(`Wrong error message: ${error.message}`);
      }
    }
    
    console.log('✅ PASS: create() validates sourceVideoIds correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 7: Error on too many tags
async function test_create_tooManyTags() {
  console.log('\nTEST 7: create() throws error on >10 tags');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    
    try {
      await repo.create({
        title: 'Test',
        content: 'Content',
        sourceVideoIds: ['abc'],
        tags: ['tag1', 'tag2', 'tag3', 'tag4', 'tag5', 'tag6', 'tag7', 'tag8', 'tag9', 'tag10', 'tag11']
      });
      console.log('❌ FAIL: Should throw on >10 tags');
      return false;
    } catch (error) {
      if (!error.message.toLowerCase().includes('tag')) {
        throw new Error(`Wrong error message: ${error.message}`);
      }
    }
    
    console.log('✅ PASS: create() validates tags correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 8: Error on append to non-existent study
async function test_append_nonExistentStudy() {
  console.log('\nTEST 8: append() throws error on non-existent study');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    // Use a valid UUID v4 format that doesn't exist in the database
    const nonExistentUUID = '00000000-0000-4000-8000-000000000000';
    
    try {
      await repo.append(nonExistentUUID, 'Content');
      console.log('❌ FAIL: Should throw on non-existent study');
      return false;
    } catch (error) {
      if (!error.message.toLowerCase().includes('not found')) {
        throw new Error(`Wrong error message: ${error.message}`);
      }
    }
    
    console.log('✅ PASS: append() validates study existence');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 9: Export study format (mock test - no actual download in Node.js)
async function test_export_formatMarkdown() {
  console.log('\nTEST 9: export() formats markdown correctly');
  
  await clearAllStudies();
  
  try {
    const repo = await getRepo();
    
    
    const studyId = await repo.create({
      title: 'Test Export',
      content: '# Main\n\nContent here',
      sourceVideoIds: ['abc123'],
      tags: ['test']
    });
    
    // Can't actually trigger download in Node.js, but we can verify the method exists
    if (typeof repo.export !== 'function') {
      throw new Error('export() method not found');
    }
    
    // Verify internal formatting method exists
    if (typeof repo._formatForExport !== 'function') {
      throw new Error('_formatForExport() method not found');
    }
    
    const study = await repo.get(studyId);
    const markdown = repo._formatForExport(study);
    
    if (!markdown.includes('# Test Export')) {
      throw new Error('Markdown missing title');
    }
    
    if (!markdown.includes('abc123')) {
      throw new Error('Markdown missing source video link');
    }
    
    if (!markdown.includes('`test`')) {
      throw new Error('Markdown missing tag');
    }
    
    console.log('✅ PASS: export() formatting works correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Run all tests
async function runAllTests() {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║  StudyRepository Contract Tests (T026-T029)               ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  console.log('\n📋 Testing: create(), append(), export(), getAll(), get(), delete()');
  
  const results = [];
  
  // CRUD tests
  results.push(await test_create_validData());
  results.push(await test_append_incrementsVersion());
  results.push(await test_getAll_sortedByDate());
  results.push(await test_delete_removesStudy());
  
  // Validation tests
  results.push(await test_create_invalidTitle());
  results.push(await test_create_noSourceVideos());
  results.push(await test_create_tooManyTags());
  results.push(await test_append_nonExistentStudy());
  
  // Export test
  results.push(await test_export_formatMarkdown());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log(`║  Results: ${passed}/${total} tests passed${' '.repeat(39 - passed.toString().length - total.toString().length)}║`);
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  if (passed === total) {
    console.log('\n✅ All contract tests passed - T026-T029 implementation correct!\n');
    process.exit(0);
  } else {
    console.log('\n❌ Some tests failed - review implementation\n');
    process.exit(1);
  }
}

// Run tests
runAllTests().catch(error => {
  console.error('\n❌ Test runner error:', error);
  console.error(error.stack);
  process.exit(1);
});
