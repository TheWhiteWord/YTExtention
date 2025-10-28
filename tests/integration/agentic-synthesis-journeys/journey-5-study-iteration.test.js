/**
 * Integration Test: Journey 5 - Study Iteration (Append)
 * 
 * Tests the workflow from quickstart.md:
 * - Request "Add section on Y to study Z"
 * - Should recognize existing study reference
 * - Should append content to existing study
 * - Should increment version
 * - Should update changeHistory
 * 
 * This test MUST FAIL until StudyRepository.append() is integrated with chat.
 */

// Helper: Get study from database
async function getStudyById(studyId) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['studies'], 'readonly');
      const store = tx.objectStore('studies');
      const getRequest = store.get(studyId);
      getRequest.onsuccess = () => resolve(getRequest.result);
      getRequest.onerror = () => reject(getRequest.error);
    };
    request.onerror = () => reject(request.error);
  });
}

// Test: Append content to existing study
async function test_appendToStudy_versioning() {
  console.log('TEST: Appending content to study increments version and updates history');
  console.log('⚠️  This test requires an existing study and ToolCallingAgent with append_to_study tool\n');
  
  try {
    // Create initial study for testing
    if (typeof StudyRepository === 'undefined' || typeof StudyRepository.create !== 'function') {
      throw new Error('StudyRepository not available');
    }
    
    console.log('⏳ Creating initial study for test...');
    const studyId = await StudyRepository.create({
      title: 'Power Dynamics Test Study',
      content: '# Initial Analysis\n\nThis is the original content about power structures.',
      sourceVideoIds: ['test-video-1'],
      tags: ['test']
    });
    
    console.log(`✅ Created study: ${studyId}\n`);
    
    // Simulate chat query requesting append
    const query = "Add a section about economic financialization to the Power Dynamics Test Study";
    console.log(`Query: "${query}"\n`);
    
    const startTime = Date.now();
    
    console.log('⏳ Executing append request...');
    
    // This should trigger tool-calling agent to use append_to_study tool
    const result = await RAGService.executeQuery(query);
    const executionTime = Date.now() - startTime;
    
    console.log(`⏱️  Execution time: ${executionTime}ms\n`);
    
    // Validate response acknowledges append
    if (!result.response) {
      throw new Error('No response generated');
    }
    
    const lowerResponse = result.response.toLowerCase();
    if (!lowerResponse.includes('add') && !lowerResponse.includes('append') && !lowerResponse.includes('update')) {
      console.warn('⚠️  Response does not acknowledge append operation');
    } else {
      console.log('✅ Response acknowledges append operation');
    }
    
    // Wait for database update
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Retrieve updated study
    const updatedStudy = await getStudyById(studyId);
    
    if (!updatedStudy) {
      throw new Error('Study not found after append');
    }
    
    // Validate version increment
    if (updatedStudy.version !== 2) {
      throw new Error(`Expected version 2, got ${updatedStudy.version}`);
    }
    console.log(`✅ Version incremented to ${updatedStudy.version}`);
    
    // Validate content was appended
    if (!updatedStudy.content.includes('Initial Analysis')) {
      throw new Error('Original content lost during append');
    }
    
    if (updatedStudy.content === '# Initial Analysis\n\nThis is the original content about power structures.') {
      console.warn('⚠️  Content appears unchanged - append may not have executed');
    } else {
      console.log('✅ Content was appended');
      console.log(`   Original length: ~100 chars`);
      console.log(`   Updated length: ${updatedStudy.content.length} chars`);
    }
    
    // Validate changeHistory
    if (updatedStudy.changeHistory.length !== 2) {
      throw new Error(`Expected 2 changeHistory entries, got ${updatedStudy.changeHistory.length}`);
    }
    
    if (updatedStudy.changeHistory[1].operation !== 'append') {
      throw new Error(`Expected 'append' operation, got ${updatedStudy.changeHistory[1].operation}`);
    }
    console.log('✅ changeHistory updated correctly');
    
    // Validate lastModified timestamp updated
    if (updatedStudy.lastModified <= updatedStudy.createdDate) {
      throw new Error('lastModified not updated');
    }
    console.log('✅ lastModified timestamp updated');
    
    // Display study metadata
    console.log('\n=== Updated Study ===');
    console.log(`Title: ${updatedStudy.title}`);
    console.log(`Version: ${updatedStudy.version}`);
    console.log(`Content length: ${updatedStudy.content.length} chars`);
    console.log(`Change history: ${updatedStudy.changeHistory.map(h => h.operation).join(' → ')}`);
    
    console.log('\n✅ PASS: Journey 5 - Study append increments version correctly');
    return true;
    
  } catch (error) {
    console.log('\n❌ FAIL:', error.message);
    console.log('\nThis test requires:');
    console.log('1. StudyRepository.create() and append() implemented');
    console.log('2. ToolCallingAgent with append_to_study tool');
    console.log('3. RAGService integration with study context awareness');
    return false;
  }
}

// Test: Study reference recognition
async function test_appendToStudy_recognition() {
  console.log('\nTEST: Agent recognizes study references in queries');
  
  try {
    // Create a study with distinct title
    const studyId = await StudyRepository.create({
      title: 'Gerontocracy Analysis',
      content: 'Original analysis content',
      sourceVideoIds: ['test-video-1'],
      tags: []
    });
    
    // Query that references the study by title
    const query = "Add more information to my Gerontocracy Analysis study";
    
    const result = await RAGService.executeQuery(query);
    
    // Should recognize study reference
    const lowerResponse = result.response.toLowerCase();
    if (lowerResponse.includes('gerontocracy analysis') || lowerResponse.includes('study')) {
      console.log('✅ Agent recognized study reference');
    } else {
      console.warn('⚠️  Agent may not have recognized study reference');
    }
    
    // Check if append was executed
    await new Promise(resolve => setTimeout(resolve, 500));
    const updated = await getStudyById(studyId);
    
    if (updated && updated.version > 1) {
      console.log('✅ Append operation executed');
    } else {
      console.warn('⚠️  Append may not have executed');
    }
    
    return true;
    
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Manual execution instructions
async function runTest() {
  console.log('\n=== Integration Test: Journey 5 - Study Iteration ===\n');
  console.log('PREREQUISITES:');
  console.log('1. StudyRepository.create() and append() implemented');
  console.log('2. ToolCallingAgent with append_to_study tool');
  console.log('3. Agent can parse study references from queries');
  console.log('4. Open extension sidepanel → Chat tab\n');
  
  const results = [];
  
  results.push(await test_appendToStudy_versioning());
  results.push(await test_appendToStudy_recognition());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  
  if (passed === total) {
    console.log('✅ All Journey 5 tests passed');
  } else {
    console.log('❌ Some tests failed - see errors above');
  }
  
  return passed === total;
}

// Export for test runner
if (typeof window !== 'undefined') {
  window.runJourney5StudyIterationTest = runTest;
  console.log('⚠️  Journey 5 test loaded. This is a MANUAL integration test.');
}

// Export for Node.js (if needed later)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runTest };
}
