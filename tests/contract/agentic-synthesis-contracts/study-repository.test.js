/**
 * Contract Test: StudyRepository
 *
 * Tests CRUD operations, category/tag filtering, and search.
 */

async function clearDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('YouTubeCollections');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function initDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('studies')) {
        const studyStore = db.createObjectStore('studies', { keyPath: 'studyId' });
        studyStore.createIndex('title', 'title', { unique: false });
        studyStore.createIndex('lastModified', 'lastModified', { unique: false });
      }
      if (!db.objectStoreNames.contains('videoEntries')) {
        db.createObjectStore('videoEntries', { keyPath: 'youtubeId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveTestVideo(videoData) {
  const db = await initDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['videoEntries'], 'readwrite');
    const store = tx.objectStore('videoEntries');
    const request = store.add(videoData);
    request.onsuccess = () => resolve(videoData.youtubeId);
    request.onerror = () => reject(request.error);
  });
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Test 1: Create study with valid data + new fields
async function test_create_validData() {
  console.log('TEST: create() creates study with valid UUID, metadata, category, tags');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test Video 1' });
  await saveTestVideo({ youtubeId: 'jNQXAC9IVRw', title: 'Test Video 2' });

  try {
    const studyId = await StudyRepository.create({
      title: 'Power Dynamics Synthesis',
      content: '# Analysis\n\nPower flows through economic structures...',
      sourceVideoIds: ['dQw4w9WgXcQ', 'jNQXAC9IVRw'],
      category: 'philosophy',
      tags: ['philosophy', 'power'],
      metadata: { pipelineType: 'analysis', depth: 'deep' }
    });

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(studyId)) throw new Error(`Invalid UUID format: ${studyId}`);

    const study = await StudyRepository.get(studyId);
    if (!study) throw new Error('Study not found after creation');
    if (study.title !== 'Power Dynamics Synthesis') throw new Error(`Title mismatch: ${study.title}`);
    if (study.version !== 1) throw new Error(`Expected version 1, got ${study.version}`);
    if (study.category !== 'philosophy') throw new Error(`Category mismatch: ${study.category}`);
    if (!study.metadata || study.metadata.pipelineType !== 'analysis') throw new Error('metadata not persisted');
    if (!Array.isArray(study.changeHistory) || study.changeHistory.length !== 1) throw new Error('changeHistory should have 1 entry');
    if (study.changeHistory[0].operation !== 'create') throw new Error(`First entry should be 'create', got ${study.changeHistory[0].operation}`);

    console.log('✅ PASS: create() creates valid study with category/metadata');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 2: Update study (replaces append)
async function test_update_replacesAppend() {
  console.log('TEST: update() modifies fields and increments version');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test Video 1' });
  await saveTestVideo({ youtubeId: 'jNQXAC9IVRw', title: 'Test Video 2' });

  try {
    const studyId = await StudyRepository.create({
      title: 'Test Study',
      content: 'Original content',
      sourceVideoIds: ['dQw4w9WgXcQ'],
      tags: []
    });

    await wait(10);

    // Update content + tags
    const updated = await StudyRepository.update(studyId, {
      content: 'Updated content',
      tags: ['refined']
    });

    if (updated.content !== 'Updated content') throw new Error(`Content not updated: ${updated.content}`);
    if (updated.tags[0] !== 'refined') throw new Error(`Tags not updated: ${updated.tags}`);
    if (updated.version !== 2) throw new Error(`Expected version 2, got ${updated.version}`);
    if (updated.embedding !== null) throw new Error('Embedding should be null after content change');
    if (updated.changeHistory.length !== 2) throw new Error(`Expected 2 changeHistory entries, got ${updated.changeHistory.length}`);
    if (updated.changeHistory[1].operation !== 'update') throw new Error(`Second entry should be 'update', got ${updated.changeHistory[1].operation}`);
    if (updated.lastModified <= updated.createdDate) throw new Error('lastModified not updated');

    console.log('✅ PASS: update() replaces append correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 3: Get all studies sorted
async function test_getAll_sortedByLastModified() {
  console.log('TEST: getAll() returns studies sorted by lastModified descending');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test' });

  try {
    const id1 = await StudyRepository.create({ title: 'Study 1', content: 'Content A', sourceVideoIds: ['dQw4w9WgXcQ'], tags: [] });
    await wait(50);
    const id2 = await StudyRepository.create({ title: 'Study 2', content: 'Content B', sourceVideoIds: ['dQw4w9WgXcQ'], tags: [] });

    const all = await StudyRepository.getAll();
    if (!Array.isArray(all)) throw new Error('getAll() should return an array');
    if (all.length !== 2) throw new Error(`Expected 2 studies, got ${all.length}`);
    if (all[0].studyId !== id2) throw new Error('Studies not sorted by lastModified descending');
    if (all[1].studyId !== id1) throw new Error('Studies not sorted correctly');

    console.log('✅ PASS: getAll() returns sorted studies');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 4: getByCategory
async function test_getByCategory_filter() {
  console.log('TEST: getByCategory() filters studies by category');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test' });

  try {
    await StudyRepository.create({ title: 'S1', content: 'A', sourceVideoIds: ['dQw4w9WgXcQ'], category: 'philosophy', tags: [] });
    await StudyRepository.create({ title: 'S2', content: 'B', sourceVideoIds: ['dQw4w9WgXcQ'], category: 'science', tags: [] });
    await StudyRepository.create({ title: 'S3', content: 'C', sourceVideoIds: ['dQw4w9WgXcQ'], category: 'Philosophy', tags: [] }); // case-insensitive

    const philosophy = await StudyRepository.getByCategory('philosophy');
    if (philosophy.length !== 2) throw new Error(`Expected 2 philosophy studies, got ${philosophy.length}`);

    const science = await StudyRepository.getByCategory('science');
    if (science.length !== 1) throw new Error(`Expected 1 science study, got ${science.length}`);

    console.log('✅ PASS: getByCategory() filters correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 5: getByTag
async function test_getByTag_filter() {
  console.log('TEST: getByTag() filters studies by tag');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test' });

  try {
    await StudyRepository.create({ title: 'S1', content: 'A', sourceVideoIds: ['dQw4w9WgXcQ'], tags: ['philosophy', 'ethics'] });
    await StudyRepository.create({ title: 'S2', content: 'B', sourceVideoIds: ['dQw4w9WgXcQ'], tags: ['science'] });
    await StudyRepository.create({ title: 'S3', content: 'C', sourceVideoIds: ['dQw4w9WgXcQ'], tags: ['Ethics'] }); // case-insensitive

    const ethicsStudies = await StudyRepository.getByTag('ethics');
    if (ethicsStudies.length !== 2) throw new Error(`Expected 2 ethics studies, got ${ethicsStudies.length}`);

    console.log('✅ PASS: getByTag() filters correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 6: search (text-only)
async function test_search_textOnly() {
  console.log('TEST: search() text-only returns ranked results');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test' });

  try {
    await StudyRepository.create({ title: 'Power Dynamics', content: 'Analysis of power structures', sourceVideoIds: ['dQw4w9WgXcQ'], tags: [] });
    await StudyRepository.create({ title: 'Economics', content: 'Market power and financialization', sourceVideoIds: ['dQw4w9WgXcQ'], tags: [] });
    await StudyRepository.create({ title: 'Biology', content: 'Cell structure', sourceVideoIds: ['dQw4w9WgXcQ'], tags: [] });

    const results = await StudyRepository.search('power');
    if (results.length < 2) throw new Error(`Expected ≥2 results for "power", got ${results.length}`);
    // Title match (Power Dynamics) should rank higher than content match (Economics)
    if (results[0].study.title !== 'Power Dynamics') throw new Error(`Expected "Power Dynamics" first, got ${results[0].study.title}`);

    console.log('✅ PASS: search() text-only works correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 7: Error on invalid title
async function test_create_invalidTitle() {
  console.log('TEST: create() throws error on invalid title');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test' });

  try {
    try {
      await StudyRepository.create({ title: '', content: 'Content', sourceVideoIds: ['dQw4w9WgXcQ'], tags: [] });
      console.log('❌ FAIL: Should throw on empty title');
      return false;
    } catch (error) {
      if (!error.message.toLowerCase().includes('title')) throw new Error(`Wrong error: ${error.message}`);
    }

    try {
      await StudyRepository.create({ title: 'x'.repeat(201), content: 'Content', sourceVideoIds: ['dQw4w9WgXcQ'], tags: [] });
      console.log('❌ FAIL: Should throw on title > 200 chars');
      return false;
    } catch (error) {
      if (!error.message.toLowerCase().includes('title')) throw new Error(`Wrong error: ${error.message}`);
    }

    console.log('✅ PASS: create() validates title correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 8: Error on missing source videos
async function test_create_missingSourceVideos() {
  console.log('TEST: create() throws error when no source videos provided');

  await clearDatabase();
  await initDatabase();

  try {
    await StudyRepository.create({ title: 'Test', content: 'Content', sourceVideoIds: [], tags: [] });
    console.log('❌ FAIL: Should throw on empty sourceVideoIds');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('video')) throw new Error(`Wrong error: ${error.message}`);
    console.log('✅ PASS: create() validates source videos');
    return true;
  }
}

// Test 9: Error on too many tags
async function test_create_tooManyTags() {
  console.log('TEST: create() throws error when more than 10 tags provided');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test' });

  try {
    await StudyRepository.create({
      title: 'Test', content: 'Content', sourceVideoIds: ['dQw4w9WgXcQ'],
      tags: ['tag1', 'tag2', 'tag3', 'tag4', 'tag5', 'tag6', 'tag7', 'tag8', 'tag9', 'tag10', 'tag11']
    });
    console.log('❌ FAIL: Should throw on more than 10 tags');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('tag')) throw new Error(`Wrong error: ${error.message}`);
    console.log('✅ PASS: create() validates tag count');
    return true;
  }
}

// Test 10: Update non-existent study
async function test_update_nonExistentStudy() {
  console.log('TEST: update() throws error when study does not exist');

  await clearDatabase();
  await initDatabase();

  try {
    await StudyRepository.update('00000000-0000-4000-8000-000000000000', { tags: ['new'] });
    console.log('❌ FAIL: Should throw when study not found');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('not found')) throw new Error(`Wrong error: ${error.message}`);
    console.log('✅ PASS: update() validates study existence');
    return true;
  }
}

// Test 11: Update preserves unspecified fields
async function test_update_preservesUnspecified() {
  console.log('TEST: update() preserves fields not in updates object');

  await clearDatabase();
  await initDatabase();
  await saveTestVideo({ youtubeId: 'dQw4w9WgXcQ', title: 'Test' });

  try {
    const studyId = await StudyRepository.create({
      title: 'Original Title',
      content: 'Original content',
      sourceVideoIds: ['dQw4w9WgXcQ'],
      category: 'philosophy',
      tags: ['original']
    });

    // Update only tags — content and category should remain unchanged
    const updated = await StudyRepository.update(studyId, { tags: ['updated'] });
    if (updated.content !== 'Original content') throw new Error(`Content was overwritten: ${updated.content}`);
    if (updated.category !== 'philosophy') throw new Error(`Category was overwritten: ${updated.category}`);
    if (updated.tags[0] !== 'updated') throw new Error(`Tags not updated: ${updated.tags}`);

    console.log('✅ PASS: update() preserves unspecified fields');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Run all tests
async function runAllTests() {
  console.log('\n=== StudyRepository Contract Tests ===\n');

  const results = [];
  results.push(await test_create_validData());
  results.push(await test_update_replacesAppend());
  results.push(await test_getAll_sortedByLastModified());
  results.push(await test_getByCategory_filter());
  results.push(await test_getByTag_filter());
  results.push(await test_search_textOnly());
  results.push(await test_create_invalidTitle());
  results.push(await test_create_missingSourceVideos());
  results.push(await test_create_tooManyTags());
  results.push(await test_update_nonExistentStudy());
  results.push(await test_update_preservesUnspecified());

  const passed = results.filter(r => r).length;
  const total = results.length;

  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  return passed === total;
}

if (typeof window !== 'undefined') {
  window.runStudyRepositoryTests = runAllTests;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runAllTests };
}
