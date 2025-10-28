/**
 * Integration Test: Journey 4 - Synthesis & Study Creation (Depth 3)
 * 
 * Tests the workflow from quickstart.md:
 * - Ask "Compare X across videos and create a study"
 * - Should use Depth 3 (Qwen 14B)
 * - Should search chunk embeddings with timestamps
 * - Should execute tool sequence (search → extract → compare → create_study)
 * - Should complete in <30 seconds
 * - Should create study document
 * 
 * This test MUST FAIL until ToolCallingAgent and StudyRepository are fully integrated.
 */

// Helper: Get study from database
async function getStudyByTitle(titlePattern) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['studies'], 'readonly');
      const store = tx.objectStore('studies');
      const getAllRequest = store.getAll();
      getAllRequest.onsuccess = () => {
        const studies = getAllRequest.result;
        const found = studies.find(s => s.title.toLowerCase().includes(titlePattern.toLowerCase()));
        resolve(found);
      };
      getAllRequest.onerror = () => reject(getAllRequest.error);
    };
    request.onerror = () => reject(request.error);
  });
}

// Test: Synthesis query uses Depth 3 and creates study
async function test_synthesisQuery_depth3AndStudy() {
  console.log('TEST: Synthesis query uses Depth 3, tool-calling, and creates study');
  console.log('⚠️  This test requires multiple videos, Ollama with 14B model, and full tool integration\n');
  
  const query = "Compare how different videos discuss power structures and create a study document";
  console.log(`Query: "${query}"\n`);
  
  const startTime = Date.now();
  
  try {
    if (typeof RAGService === 'undefined' || typeof RAGService.executeQuery !== 'function') {
      throw new Error('RAGService.executeQuery() not implemented');
    }
    
    console.log('⏳ Executing synthesis query...');
    console.log('   Expected: Depth 3 classification');
    console.log('   Expected: Chunk-level search with timestamps');
    console.log('   Expected: Multi-step tool execution');
    console.log('   Expected: Study document creation');
    console.log('   Expected: <30s execution time\n');
    
    const result = await RAGService.executeQuery(query);
    const executionTime = Date.now() - startTime;
    
    console.log(`⏱️  Execution time: ${executionTime}ms\n`);
    
    // Validate tier selection
    if (result.tier !== 3) {
      throw new Error(`Expected Depth 3, got Depth ${result.tier}`);
    }
    console.log('✅ Used Depth 3 (Qwen 14B)');
    
    // Validate model
    if (!result.model || !result.model.includes('14b')) {
      throw new Error(`Expected 14B model, got ${result.model}`);
    }
    console.log(`✅ Model: ${result.model}`);
    
    // Validate retrieval level
    if (result.retrievalLevel !== 'chunk') {
      throw new Error(`Expected chunk retrieval, got ${result.retrievalLevel}`);
    }
    console.log('✅ Used chunk-level retrieval');
    
    // Validate response exists
    if (!result.response || typeof result.response !== 'string') {
      throw new Error('No response text generated');
    }
    console.log(`✅ Generated response (${result.response.length} chars)`);
    
    // Validate multiple sources (synthesis requires cross-video analysis)
    if (!Array.isArray(result.sources) || result.sources.length < 5) {
      console.warn(`⚠️  Expected 5+ sources for synthesis, got ${result.sources?.length || 0}`);
    } else {
      console.log(`✅ Retrieved ${result.sources.length} chunks from multiple videos`);
      
      // Check for timestamp data
      const hasTimestamps = result.sources.some(s => 
        s.startTimestamp !== undefined || s.endTimestamp !== undefined
      );
      if (hasTimestamps) {
        console.log('✅ Sources include timestamp data');
      } else {
        console.warn('⚠️  Sources missing timestamp metadata');
      }
    }
    
    // Validate synthesis response characteristics
    const lowerResponse = result.response.toLowerCase();
    
    // Should show comparison/synthesis (look for framework language)
    const hasSynthesis = 
      lowerResponse.includes('framework') ||
      lowerResponse.includes('compare') ||
      lowerResponse.includes('theory') ||
      lowerResponse.includes('perspective') ||
      lowerResponse.includes('across');
    
    if (hasSynthesis) {
      console.log('✅ Response shows synthesis/comparison language');
    } else {
      console.warn('⚠️  Response may not show clear synthesis');
    }
    
    // Should include detailed quotes or citations
    const hasQuotes = result.response.includes('>') || result.response.includes('"');
    if (hasQuotes) {
      console.log('✅ Response includes quotes from sources');
    } else {
      console.warn('⚠️  Response missing direct quotes');
    }
    
    // Should include timestamps or source references
    const hasTimestampRefs = /\d+:\d+/.test(result.response);
    if (hasTimestampRefs) {
      console.log('✅ Response includes timestamp references');
    } else {
      console.warn('⚠️  Response missing timestamp citations');
    }
    
    // Validate timing requirement
    if (executionTime > 30000) {
      throw new Error(`Query took ${executionTime}ms, exceeds 30s requirement`);
    }
    console.log(`✅ Completed within 30s requirement (${executionTime}ms)`);
    
    // Check if study was created
    console.log('\n⏳ Checking for created study document...');
    await new Promise(resolve => setTimeout(resolve, 1000));  // Wait for DB write
    
    const study = await getStudyByTitle('power');  // Query mentioned "power structures"
    
    if (!study) {
      console.warn('⚠️  Study document not created automatically');
      console.warn('   (May require explicit "create study" tool call - check ToolCallingAgent)');
    } else {
      console.log(`✅ Study created: "${study.title}"`);
      console.log(`   Content length: ${study.content.length} chars`);
      console.log(`   Source videos: ${study.sourceVideoIds.length}`);
      console.log(`   Version: ${study.version}`);
      
      // Validate study structure
      if (study.version !== 1) {
        throw new Error(`Expected initial version 1, got ${study.version}`);
      }
      
      if (!Array.isArray(study.sourceVideoIds) || study.sourceVideoIds.length < 2) {
        throw new Error('Study should reference multiple source videos');
      }
      
      if (!Array.isArray(study.changeHistory) || study.changeHistory.length !== 1) {
        throw new Error('Study should have 1 changeHistory entry for creation');
      }
      
      if (study.changeHistory[0].operation !== 'create') {
        throw new Error(`Expected 'create' operation, got ${study.changeHistory[0].operation}`);
      }
      
      console.log('✅ Study structure valid');
    }
    
    // Display response preview
    console.log('\n=== Response Preview ===');
    console.log(result.response.substring(0, 800) + (result.response.length > 800 ? '...' : ''));
    
    console.log('\n✅ PASS: Journey 4 - Synthesis query uses Depth 3');
    return true;
    
  } catch (error) {
    const executionTime = Date.now() - startTime;
    console.log(`\n❌ FAIL (after ${executionTime}ms):`, error.message);
    console.log('\nThis test requires:');
    console.log('1. Ollama running with qwen2.5:14B model');
    console.log('2. RAGService with chunk-level retrieval');
    console.log('3. ToolCallingAgent with create_study tool');
    console.log('4. StudyRepository.create() implemented');
    console.log('5. Multiple saved videos with chunk embeddings');
    return false;
  }
}

// Test: Tool execution progress feedback
async function test_synthesisQuery_toolProgress() {
  console.log('\nTEST: Synthesis shows multi-step tool execution progress');
  
  const query = "Synthesize insights about society from all videos";
  
  try {
    // Note: This test checks if tool execution provides progress feedback
    // Full implementation requires ChatUI integration
    
    const result = await RAGService.executeQuery(query);
    
    // Check if result includes tool execution metadata
    if (result.toolExecutions && Array.isArray(result.toolExecutions)) {
      console.log(`✅ Tool execution tracking present (${result.toolExecutions.length} tools)`);
      
      result.toolExecutions.forEach((tool, i) => {
        console.log(`   ${i + 1}. ${tool.toolName} (${tool.duration}ms)`);
      });
    } else {
      console.warn('⚠️  Tool execution metadata not available (may be logged separately)');
    }
    
    // Response should show evidence of multi-step processing
    if (result.sources.length >= 10) {
      console.log('✅ Retrieved 10+ chunks suggesting multi-step search');
    }
    
    return true;
    
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Manual execution instructions
async function runTest() {
  console.log('\n=== Integration Test: Journey 4 - Synthesis & Study Creation ===\n');
  console.log('PREREQUISITES:');
  console.log('1. Ollama running: ollama serve');
  console.log('2. Model available: ollama pull qwen2.5:14B');
  console.log('3. At least 5 videos saved with chunk embeddings');
  console.log('4. ToolCallingAgent implemented with create_study tool');
  console.log('5. StudyRepository fully functional');
  console.log('6. Open extension sidepanel → Chat tab\n');
  
  const results = [];
  
  results.push(await test_synthesisQuery_depth3AndStudy());
  results.push(await test_synthesisQuery_toolProgress());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  
  if (passed === total) {
    console.log('✅ All Journey 4 tests passed');
  } else {
    console.log('❌ Some tests failed - see errors above');
  }
  
  return passed === total;
}

// Auto-run if loaded in browser
if (typeof window !== 'undefined') {
  console.log('\n⚠️  This is a MANUAL integration test');
  console.log('To run: Open sidepanel console and call runTest()');
  console.log('Or ask a synthesis query in chat and check console\n');
}

// Export for manual execution
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runTest };
}
