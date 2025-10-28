/**
 * Integration Test: Journey 2 - Simple Lookup Query (Depth 1)
 * 
 * Tests the workflow from quickstart.md:
 * - Ask "What videos discuss X?"
 * - Should use Depth 1 (Qwen 4B)
 * - Should search summary embeddings only
 * - Should complete in <3 seconds
 * - Should list videos without detailed context
 * 
 * This test MUST FAIL until RAGService and adaptive retrieval are implemented.
 */

// Test: Simple lookup query uses Depth 1
async function test_simpleQuery_depth1Performance() {
  console.log('TEST: "What videos discuss X?" uses Depth 1 and completes in <3s');
  console.log('⚠️  This test requires saved videos with embeddings and Ollama running\n');
  
  const query = "What videos discuss society?";
  console.log(`Query: "${query}"\n`);
  
  const startTime = Date.now();
  
  try {
    // This will fail until ChatService integrates RAGService.executeQuery()
    // For now, we check if the service exists and has the correct interface
    
    if (typeof RAGService === 'undefined') {
      throw new Error('RAGService not defined - implementation missing');
    }
    
    if (typeof RAGService.executeQuery !== 'function') {
      throw new Error('RAGService.executeQuery() not implemented');
    }
    
    console.log('⏳ Executing query with RAGService...');
    console.log('   Expected: Depth 1 classification');
    console.log('   Expected: Summary-level search');
    console.log('   Expected: <3s execution time\n');
    
    const result = await RAGService.executeQuery(query);
    const executionTime = Date.now() - startTime;
    
    console.log(`⏱️  Execution time: ${executionTime}ms\n`);
    
    // Validate tier selection
    if (result.tier !== 1) {
      throw new Error(`Expected Depth 1, got Depth ${result.tier}`);
    }
    console.log('✅ Used Depth 1 (Qwen 4B)');
    
    // Validate model
    if (!result.model || !result.model.includes('4b')) {
      throw new Error(`Expected 4B model, got ${result.model}`);
    }
    console.log(`✅ Model: ${result.model}`);
    
    // Validate retrieval level
    if (result.retrievalLevel !== 'summary') {
      throw new Error(`Expected summary retrieval, got ${result.retrievalLevel}`);
    }
    console.log('✅ Used summary-level retrieval');
    
    // Validate response exists
    if (!result.response || typeof result.response !== 'string') {
      throw new Error('No response text generated');
    }
    console.log(`✅ Generated response (${result.response.length} chars)`);
    
    // Validate sources returned
    if (!Array.isArray(result.sources)) {
      throw new Error('Sources not returned as array');
    }
    if (result.sources.length === 0) {
      console.warn('⚠️  No videos found - ensure test videos are saved');
    } else {
      console.log(`✅ Found ${result.sources.length} relevant videos`);
    }
    
    // Validate response format (should list videos, not detailed quotes)
    const lowerResponse = result.response.toLowerCase();
    if (!lowerResponse.includes('video')) {
      console.warn('⚠️  Response does not mention "video" - may not be listing results');
    }
    
    // Should NOT include detailed timestamps or quotes (that's Depth 3)
    if (result.response.includes(':') && /\d+:\d+/.test(result.response)) {
      console.warn('⚠️  Response includes timestamps - should be summary-level only');
    }
    
    // Validate timing requirement
    if (executionTime > 3000) {
      throw new Error(`Query took ${executionTime}ms, exceeds 3s requirement`);
    }
    console.log(`✅ Completed within 3s requirement (${executionTime}ms)`);
    
    // Display response preview
    console.log('\n=== Response Preview ===');
    console.log(result.response.substring(0, 300) + (result.response.length > 300 ? '...' : ''));
    
    console.log('\n✅ PASS: Journey 2 - Simple lookup uses Depth 1');
    return true;
    
  } catch (error) {
    const executionTime = Date.now() - startTime;
    console.log(`\n❌ FAIL (after ${executionTime}ms):`, error.message);
    console.log('\nThis test requires:');
    console.log('1. Ollama running with qwen3:4B model');
    console.log('2. RAGService.executeQuery() implemented');
    console.log('3. ChatService integrated with RAGService');
    console.log('4. At least one saved video with embeddings');
    return false;
  }
}

// Test: Verify no detailed context in simple queries
async function test_simpleQuery_noDetailedContext() {
  console.log('\nTEST: Simple query returns video list without detailed quotes');
  
  const query = "Which videos mention power?";
  
  try {
    const result = await RAGService.executeQuery(query);
    
    // Should list videos
    if (result.sources.length === 0) {
      console.warn('⚠️  No sources found - skipping detailed context check');
      return true;
    }
    
    // Response should be concise (summary-level, not section-level detail)
    if (result.response.length > 1000) {
      console.warn(`⚠️  Response is long (${result.response.length} chars) - may include too much detail`);
    }
    
    // Should mention video titles
    const hasVideoReference = result.sources.some(source => 
      result.response.includes(source.videoTitle || source.title || '')
    );
    
    if (!hasVideoReference) {
      throw new Error('Response does not reference video titles from sources');
    }
    
    console.log('✅ Response lists videos appropriately');
    return true;
    
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Manual execution instructions
async function runTest() {
  console.log('\n=== Integration Test: Journey 2 - Simple Lookup ===\n');
  console.log('PREREQUISITES:');
  console.log('1. Ollama running: ollama serve');
  console.log('2. Model available: ollama pull qwen3:4B');
  console.log('3. At least 3 videos saved with embeddings');
  console.log('4. Open extension sidepanel → Chat tab\n');
  
  const results = [];
  
  results.push(await test_simpleQuery_depth1Performance());
  results.push(await test_simpleQuery_noDetailedContext());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  
  if (passed === total) {
    console.log('✅ All Journey 2 tests passed');
  } else {
    console.log('❌ Some tests failed - see errors above');
  }
  
  return passed === total;
}

// Auto-run if loaded in browser
if (typeof window !== 'undefined') {
  console.log('\n⚠️  This is a MANUAL integration test');
  console.log('To run: Open sidepanel console and call runTest()');
  console.log('Or type a simple query in the chat and check the console\n');
}

// Export for manual execution
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runTest };
}
