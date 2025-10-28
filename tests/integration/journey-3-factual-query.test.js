/**
 * Integration Test: Journey 3 - Factual Query (Depth 2)
 * 
 * Tests the workflow from quickstart.md:
 * - Ask "What is X?"
 * - Should use Depth 2 (Qwen 7B)
 * - Should search section embeddings
 * - Should complete in <10 seconds
 * - Should include section-level context
 * 
 * This test MUST FAIL until RAGService with section-level retrieval is implemented.
 */

// Test: Factual query uses Depth 2
async function test_factualQuery_depth2Performance() {
  console.log('TEST: "What is X?" uses Depth 2 and completes in <10s');
  console.log('⚠️  This test requires saved videos with section embeddings and Ollama running\n');
  
  const query = "What is gerontocracy?";
  console.log(`Query: "${query}"\n`);
  
  const startTime = Date.now();
  
  try {
    if (typeof RAGService === 'undefined' || typeof RAGService.executeQuery !== 'function') {
      throw new Error('RAGService.executeQuery() not implemented');
    }
    
    console.log('⏳ Executing query with RAGService...');
    console.log('   Expected: Depth 2 classification');
    console.log('   Expected: Section-level search');
    console.log('   Expected: <10s execution time\n');
    
    const result = await RAGService.executeQuery(query);
    const executionTime = Date.now() - startTime;
    
    console.log(`⏱️  Execution time: ${executionTime}ms\n`);
    
    // Validate tier selection
    if (result.tier !== 2) {
      throw new Error(`Expected Depth 2, got Depth ${result.tier}`);
    }
    console.log('✅ Used Depth 2 (Qwen 7B)');
    
    // Validate model
    if (!result.model || !result.model.includes('7b')) {
      throw new Error(`Expected 7B model, got ${result.model}`);
    }
    console.log(`✅ Model: ${result.model}`);
    
    // Validate retrieval level
    if (result.retrievalLevel !== 'section') {
      throw new Error(`Expected section retrieval, got ${result.retrievalLevel}`);
    }
    console.log('✅ Used section-level retrieval');
    
    // Validate response exists
    if (!result.response || typeof result.response !== 'string') {
      throw new Error('No response text generated');
    }
    console.log(`✅ Generated response (${result.response.length} chars)`);
    
    // Validate sources with section context
    if (!Array.isArray(result.sources)) {
      throw new Error('Sources not returned as array');
    }
    if (result.sources.length === 0) {
      console.warn('⚠️  No sections found - ensure test videos have sections');
    } else {
      console.log(`✅ Found ${result.sources.length} relevant sections`);
      
      // Check if sources include section metadata
      const firstSource = result.sources[0];
      if (firstSource.sectionTitle || firstSource.sectionNumber !== undefined) {
        console.log(`✅ Sources include section metadata (e.g., "${firstSource.sectionTitle}")`);
      } else {
        console.warn('⚠️  Sources missing section metadata');
      }
    }
    
    // Validate response includes conceptual explanation
    const lowerResponse = result.response.toLowerCase();
    const conceptQuery = query.toLowerCase();
    
    // Should contain the concept being asked about
    if (!lowerResponse.includes('gerontocracy')) {
      console.warn('⚠️  Response does not mention the queried concept');
    }
    
    // Should provide definition/explanation (look for common explanation patterns)
    const hasExplanation = 
      lowerResponse.includes('refers to') ||
      lowerResponse.includes('means') ||
      lowerResponse.includes('defined as') ||
      lowerResponse.includes('is a') ||
      lowerResponse.includes('represents');
    
    if (hasExplanation) {
      console.log('✅ Response includes conceptual explanation');
    } else {
      console.warn('⚠️  Response may not include clear explanation');
    }
    
    // Should reference sections but NOT detailed timestamps (that's Depth 3)
    if (lowerResponse.includes('section') || lowerResponse.includes('explains') || lowerResponse.includes('discusses')) {
      console.log('✅ Response references section-level context');
    }
    
    if (/\d+:\d+/.test(result.response)) {
      console.warn('⚠️  Response includes timestamps - should be section-level, not chunk-level');
    }
    
    // Validate timing requirement
    if (executionTime > 10000) {
      throw new Error(`Query took ${executionTime}ms, exceeds 10s requirement`);
    }
    console.log(`✅ Completed within 10s requirement (${executionTime}ms)`);
    
    // Display response preview
    console.log('\n=== Response Preview ===');
    console.log(result.response.substring(0, 500) + (result.response.length > 500 ? '...' : ''));
    
    console.log('\n✅ PASS: Journey 3 - Factual query uses Depth 2');
    return true;
    
  } catch (error) {
    const executionTime = Date.now() - startTime;
    console.log(`\n❌ FAIL (after ${executionTime}ms):`, error.message);
    console.log('\nThis test requires:');
    console.log('1. Ollama running with qwen3:8B model');
    console.log('2. RAGService with section-level retrieval');
    console.log('3. Saved videos with section embeddings');
    console.log('4. EmbeddingStore.searchSections() implemented');
    return false;
  }
}

// Test: Response quality for factual queries
async function test_factualQuery_responseQuality() {
  console.log('\nTEST: Factual query returns substantive explanation');
  
  const query = "Explain what economic stagnation means";
  
  try {
    const result = await RAGService.executeQuery(query);
    
    // Response should be substantive (not just a list)
    if (result.response.length < 100) {
      throw new Error(`Response too short (${result.response.length} chars) for explanation query`);
    }
    
    // Should provide context, not just keywords
    const sentences = result.response.split(/[.!?]+/).filter(s => s.trim().length > 0);
    if (sentences.length < 2) {
      throw new Error('Response should contain multiple sentences for explanation');
    }
    
    console.log(`✅ Response is substantive (${result.response.length} chars, ${sentences.length} sentences)`);
    
    // Check for section context references
    if (result.sources.length > 0 && result.sources[0].sectionText) {
      const sectionLength = result.sources[0].sectionText.length;
      console.log(`✅ Retrieved section context (${sectionLength} chars)`);
    }
    
    return true;
    
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Manual execution instructions
async function runTest() {
  console.log('\n=== Integration Test: Journey 3 - Factual Query ===\n');
  console.log('PREREQUISITES:');
  console.log('1. Ollama running: ollama serve');
  console.log('2. Model available: ollama pull qwen3:8B');
  console.log('3. Videos saved with section embeddings');
  console.log('4. Open extension sidepanel → Chat tab\n');
  
  const results = [];
  
  results.push(await test_factualQuery_depth2Performance());
  results.push(await test_factualQuery_responseQuality());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  
  if (passed === total) {
    console.log('✅ All Journey 3 tests passed');
  } else {
    console.log('❌ Some tests failed - see errors above');
  }
  
  return passed === total;
}

// Auto-run if loaded in browser
if (typeof window !== 'undefined') {
  console.log('\n⚠️  This is a MANUAL integration test');
  console.log('To run: Open sidepanel console and call runTest()');
  console.log('Or ask "What is X?" in the chat and check console\n');
}

// Export for manual execution
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runTest };
}
