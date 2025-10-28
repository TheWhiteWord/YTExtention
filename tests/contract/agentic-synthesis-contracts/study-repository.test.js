/**
 * Contract Test: StudyRepository
 * 
 * Tests the contract defined in:
 * specs/008-agentic-knowledge-synthesis/contracts/study-repository.contract.md
 * 
 * This test MUST FAIL until StudyRepository CRUD operations are implemented.
 */

// Test database helper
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

// Test 1: Create study with valid data
async function test_create_validData() {
  console.log('TEST: create() creates study with valid UUID and metadata');
  
  await clearDatabase();
  await initDatabase();
  
  await saveTestVideo({ youtubeId: 'abc', title: 'Test Video 1' });
  await saveTestVideo({ youtubeId: 'def', title: 'Test Video 2' });
  
  try {
    // This will fail until StudyRepository.create() is implemented
    const studyId = await StudyRepository.create({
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
    const study = await StudyRepository.get(studyId);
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
    
    if (!study.createdDate || !study.lastModified) {
      throw new Error('Missing timestamp fields');
    }
    
    console.log('✅ PASS: create() creates valid study');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 2: Append content to study
async function test_append_incrementsVersion() {
  console.log('TEST: append() increments version and updates changeHistory');
  
  await clearDatabase();
  await initDatabase();
  
  await saveTestVideo({ youtubeId: 'abc', title: 'Test Video 1' });
  await saveTestVideo({ youtubeId: 'def', title: 'Test Video 2' });
  
  try {
    // This will fail until StudyRepository.append() is implemented
    const studyId = await StudyRepository.create({
      title: 'Test Study',
      content: 'Original content section',
      sourceVideoIds: ['abc'],
      tags: []
    });
    
    await wait(10);  // Ensure different timestamp
    
    const updated = await StudyRepository.append(
      studyId,
      'Additional section with new insights',
      ['def']
    );
    
    if (updated.content !== 'Original content section\n\nAdditional section with new insights') {
      throw new Error(`Content not appended correctly: ${updated.content}`);
    }
    
    if (updated.version !== 2) {
      throw new Error(`Expected version 2, got ${updated.version}`);
    }
    
    if (!updated.sourceVideoIds.includes('abc') || !updated.sourceVideoIds.includes('def')) {
      throw new Error('sourceVideoIds not merged correctly');
    }
    
    if (updated.sourceVideoIds.length !== 2) {
      throw new Error('Duplicate video IDs not deduplicated');
    }
    
    if (updated.changeHistory.length !== 2) {
      throw new Error(`Expected 2 changeHistory entries, got ${updated.changeHistory.length}`);
    }
    
    if (updated.changeHistory[1].operation !== 'append') {
      throw new Error(`Second entry should be 'append', got ${updated.changeHistory[1].operation}`);
    }
    
    if (!Array.isArray(updated.changeHistory[1].videosAdded) || !updated.changeHistory[1].videosAdded.includes('def')) {
      throw new Error('videosAdded not tracked correctly');
    }
    
    if (updated.lastModified <= updated.createdDate) {
      throw new Error('lastModified not updated');
    }
    
    console.log('✅ PASS: append() increments version correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 3: Get all studies sorted by last modified
async function test_getAll_sortedByLastModified() {
  console.log('TEST: getAll() returns studies sorted by lastModified descending');
  
  await clearDatabase();
  await initDatabase();
  
  await saveTestVideo({ youtubeId: 'abc', title: 'Test' });
  
  try {
    // This will fail until StudyRepository.getAll() is implemented
    const id1 = await StudyRepository.create({ 
      title: 'Study 1', 
      content: 'Content A', 
      sourceVideoIds: ['abc'], 
      tags: [] 
    });
    
    await wait(50);
    
    const id2 = await StudyRepository.create({ 
      title: 'Study 2', 
      content: 'Content B', 
      sourceVideoIds: ['abc'], 
      tags: [] 
    });
    
    const all = await StudyRepository.getAll();
    
    if (!Array.isArray(all)) {
      throw new Error('getAll() should return an array');
    }
    
    if (all.length !== 2) {
      throw new Error(`Expected 2 studies, got ${all.length}`);
    }
    
    // Most recent should be first
    if (all[0].studyId !== id2) {
      throw new Error('Studies not sorted by lastModified descending');
    }
    
    if (all[1].studyId !== id1) {
      throw new Error('Studies not sorted correctly');
    }
    
    console.log('✅ PASS: getAll() returns sorted studies');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 4: Export study as markdown
async function test_export_markdownFormat() {
  console.log('TEST: export() generates markdown file with proper formatting');
  
  await clearDatabase();
  await initDatabase();
  
  await saveTestVideo({ youtubeId: 'abc123', title: 'Test Video' });
  
  // Mock download functionality
  let capturedBlob = null;
  let capturedFilename = null;
  
  const originalCreateElement = document.createElement;
  document.createElement = function(tag) {
    if (tag === 'a') {
      const link = originalCreateElement.call(document, tag);
      const originalClick = link.click;
      link.click = function() {
        capturedFilename = this.download;
        // Extract blob data if possible
        originalClick.call(this);
      };
      return link;
    }
    return originalCreateElement.call(document, tag);
  };
  
  try {
    // This will fail until StudyRepository.export() is implemented
    const studyId = await StudyRepository.create({
      title: 'Test Export Study',
      content: '# Main Section\n\nContent here with **markdown**',
      sourceVideoIds: ['abc123'],
      tags: ['test']
    });
    
    await StudyRepository.export(studyId);
    
    if (!capturedFilename) {
      throw new Error('export() did not trigger download');
    }
    
    if (!capturedFilename.endsWith('.md')) {
      throw new Error(`Expected .md extension, got ${capturedFilename}`);
    }
    
    if (!capturedFilename.includes('Test-Export')) {
      throw new Error('Filename should be based on study title');
    }
    
    console.log('✅ PASS: export() triggers markdown download');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  } finally {
    document.createElement = originalCreateElement;
  }
}

// Test 5: Error on invalid title
async function test_create_invalidTitle() {
  console.log('TEST: create() throws error on invalid title');
  
  await clearDatabase();
  await initDatabase();
  
  await saveTestVideo({ youtubeId: 'abc', title: 'Test' });
  
  try {
    // Empty title
    await StudyRepository.create({
      title: '',
      content: 'Content',
      sourceVideoIds: ['abc'],
      tags: []
    });
    console.log('❌ FAIL: Should throw on empty title');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('title')) {
      console.log('❌ FAIL: Wrong error for empty title:', error.message);
      return false;
    }
  }
  
  try {
    // Too long title
    await StudyRepository.create({
      title: 'x'.repeat(201),
      content: 'Content',
      sourceVideoIds: ['abc'],
      tags: []
    });
    console.log('❌ FAIL: Should throw on title > 200 chars');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('title')) {
      console.log('❌ FAIL: Wrong error for long title:', error.message);
      return false;
    }
  }
  
  console.log('✅ PASS: create() validates title correctly');
  return true;
}

// Test 6: Error on missing source videos
async function test_create_missingSourceVideos() {
  console.log('TEST: create() throws error when no source videos provided');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    // This will fail until StudyRepository validates sourceVideoIds
    await StudyRepository.create({
      title: 'Test',
      content: 'Content',
      sourceVideoIds: [],  // Empty array
      tags: []
    });
    console.log('❌ FAIL: Should throw on empty sourceVideoIds');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('video')) {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
    console.log('✅ PASS: create() validates source videos');
    return true;
  }
}

// Test 7: Error on too many tags
async function test_create_tooManyTags() {
  console.log('TEST: create() throws error when more than 10 tags provided');
  
  await clearDatabase();
  await initDatabase();
  
  await saveTestVideo({ youtubeId: 'abc', title: 'Test' });
  
  try {
    // This will fail until StudyRepository validates tag count
    await StudyRepository.create({
      title: 'Test',
      content: 'Content',
      sourceVideoIds: ['abc'],
      tags: ['tag1', 'tag2', 'tag3', 'tag4', 'tag5', 'tag6', 'tag7', 'tag8', 'tag9', 'tag10', 'tag11']
    });
    console.log('❌ FAIL: Should throw on more than 10 tags');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('tag')) {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
    console.log('✅ PASS: create() validates tag count');
    return true;
  }
}

// Test 8: Error on appending to non-existent study
async function test_append_nonExistentStudy() {
  console.log('TEST: append() throws error when study does not exist');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    // This will fail until StudyRepository.append() validates studyId
    await StudyRepository.append('non-existent-uuid', 'Content');
    console.log('❌ FAIL: Should throw when study not found');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('not found') && !error.message.toLowerCase().includes('exist')) {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
    console.log('✅ PASS: append() validates study existence');
    return true;
  }
}

// Run all tests
async function runAllTests() {
  console.log('\n=== StudyRepository Contract Tests ===\n');
  
  const results = [];
  
  results.push(await test_create_validData());
  results.push(await test_append_incrementsVersion());
  results.push(await test_getAll_sortedByLastModified());
  results.push(await test_export_markdownFormat());
  results.push(await test_create_invalidTitle());
  results.push(await test_create_missingSourceVideos());
  results.push(await test_create_tooManyTags());
  results.push(await test_append_nonExistentStudy());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  
  if (passed === total) {
    console.log('✅ All contract tests passed');
  } else {
    console.log('❌ Some tests failed - implementation incomplete');
  }
  
  return passed === total;
}

// Export for test runner
if (typeof window !== 'undefined') {
  window.runStudyRepositoryTests = runAllTests;
}

// Export for Node.js (if needed later)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runAllTests };
}
