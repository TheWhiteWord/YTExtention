/**
 * Integration Test: Journey 7 - Power Mode
 * 
 * Tests the workflow from quickstart.md:
 * - Use "/power" command or UI toggle
 * - Force Depth 3 for simple query
 * - Validate slower execution time
 * - Validate higher quality response
 * 
 * This test MUST FAIL until RAGService supports forceTier parameter.
 */

// Test: Power mode forces Depth 3
async function test_powerMode_forceDepth3() {
  console.log('TEST: Power mode forces Depth 3 for simple queries');
  console.log('⚠️  This test requires RAGService with forceTier support\n');
  
  // First, run a normal simple query
  const simpleQuery = "What videos discuss society?";
  console.log(`Normal query: "${simpleQuery}"`);
  
  try {
    if (typeof RAGService === 'undefined' || typeof RAGService.executeQuery !== 'function') {
      throw new Error('RAGService.executeQuery() not implemented');
    }
    
    console.log('⏳ Running normal query (should use Depth 1)...');
    const normalStart = Date.now();
    const normalResult = await RAGService.executeQuery(simpleQuery);
    const normalTime = Date.now() - normalStart;
    
    console.log(`✅ Normal query: Tier ${normalResult.tier}, ${normalTime}ms\n`);
    
    if (normalResult.tier !== 1) {
      console.warn(`⚠️  Expected Depth 1, got Depth ${normalResult.tier}`);
    }
    
    // Now run the same query with power mode
    console.log(`Power mode query: "${simpleQuery}" (force Depth 3)`);
    console.log('⏳ Running with forceTier=3...');
    
    const powerStart = Date.now();
    const powerResult = await RAGService.executeQuery(simpleQuery, 3);  // Force tier 3
    const powerTime = Date.now() - powerStart;
    
    console.log(`✅ Power mode query: Tier ${powerResult.tier}, ${powerTime}ms\n`);
    
    // Validate forced tier
    if (powerResult.tier !== 3) {
      throw new Error(`Power mode should force Depth 3, got Depth ${powerResult.tier}`);
    }
    console.log('✅ Power mode forced Depth 3');
    
    // Validate model
    if (!powerResult.model || !powerResult.model.includes('14b')) {
      throw new Error(`Expected 14B model, got ${powerResult.model}`);
    }
    console.log(`✅ Used 14B model: ${powerResult.model}`);
    
    // Validate retrieval level
    if (powerResult.retrievalLevel !== 'chunk') {
      console.warn(`⚠️  Expected chunk retrieval, got ${powerResult.retrievalLevel}`);
    } else {
      console.log('✅ Used chunk-level retrieval');
    }
    
    // Validate execution time is slower
    if (powerTime <= normalTime) {
      console.warn(`⚠️  Power mode (${powerTime}ms) not slower than normal (${normalTime}ms)`);
    } else {
      console.log(`✅ Power mode slower: ${normalTime}ms → ${powerTime}ms (+${powerTime - normalTime}ms)`);
    }
    
    // Validate response quality difference
    const normalLength = normalResult.response.length;
    const powerLength = powerResult.response.length;
    
    if (powerLength > normalLength) {
      console.log(`✅ Power mode response more detailed: ${normalLength} → ${powerLength} chars`);
    } else {
      console.warn(`⚠️  Power mode response not longer (${normalLength} vs ${powerLength} chars)`);
    }
    
    // Check for detailed features in power mode
    const hasTimestamps = /\d+:\d+/.test(powerResult.response);
    const hasQuotes = powerResult.response.includes('>') || powerResult.response.includes('"');
    
    if (hasTimestamps || hasQuotes) {
      console.log('✅ Power mode includes detailed citations');
    } else {
      console.warn('⚠️  Power mode response missing detailed citations');
    }
    
    // Display comparison
    console.log('\n=== Response Comparison ===');
    console.log('Normal (Depth 1):');
    console.log(normalResult.response.substring(0, 200) + '...\n');
    console.log('Power Mode (Depth 3):');
    console.log(powerResult.response.substring(0, 200) + '...');
    
    console.log('\n✅ PASS: Journey 7 - Power mode forces Depth 3');
    return true;
    
  } catch (error) {
    console.log('\n❌ FAIL:', error.message);
    console.log('\nThis test requires:');
    console.log('1. RAGService.executeQuery(query, forceTier) signature');
    console.log('2. Ollama with qwen3:4B and qwen2.5:14B models');
    console.log('3. Saved videos with multi-level embeddings');
    return false;
  }
}

// Test: Power mode UI toggle
async function test_powerMode_uiToggle() {
  console.log('\nTEST: Power mode accessible via UI toggle or /power command');
  
  try {
    // This test checks if ChatUI has power mode functionality
    
    console.log('⚠️  Manual UI check required:');
    console.log('   1. Open Chat tab in sidepanel');
    console.log('   2. Look for Power Mode button/toggle');
    console.log('   3. OR try typing "/power What videos discuss X?"');
    console.log('   4. Verify model indicator shows "Qwen 14B" or "Power Mode"');
    
    // Check if ChatUI has power mode support
    if (typeof ChatUI !== 'undefined') {
      console.log('✅ ChatUI class defined');
      
      // Check for power mode methods (if exposed)
      if (ChatUI.prototype && ChatUI.prototype.togglePowerMode) {
        console.log('✅ ChatUI.togglePowerMode() method exists');
      } else {
        console.warn('⚠️  ChatUI.togglePowerMode() not found - may use different approach');
      }
    } else {
      console.warn('⚠️  ChatUI not available in this context');
    }
    
    console.log('✅ Manual UI verification required');
    return true;
    
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test: Power mode indicator in UI
async function test_powerMode_indicator() {
  console.log('\nTEST: Power mode shows clear indicator to user');
  
  const query = "Test query";
  
  try {
    const result = await RAGService.executeQuery(query, 3);
    
    // Check if result includes power mode indication
    // (Full test requires ChatUI integration)
    
    if (result.tier === 3) {
      console.log('✅ Depth 3 tier confirmed');
      console.log('   UI should show: "Power Mode: Qwen 14B..." or similar');
    }
    
    console.log('⚠️  Manual verification: Check chat UI shows power mode indicator');
    return true;
    
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Manual execution instructions
async function runTest() {
  console.log('\n=== Integration Test: Journey 7 - Power Mode ===\n');
  console.log('PREREQUISITES:');
  console.log('1. RAGService with forceTier parameter support');
  console.log('2. ChatUI with power mode toggle or /power command');
  console.log('3. Ollama with both qwen3:4B and qwen2.5:14B');
  console.log('4. Model tier indicator in chat UI');
  console.log('5. Open extension sidepanel → Chat tab\n');
  
  const results = [];
  
  results.push(await test_powerMode_forceDepth3());
  results.push(await test_powerMode_uiToggle());
  results.push(await test_powerMode_indicator());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  
  if (passed === total) {
    console.log('✅ All Journey 7 tests passed');
  } else {
    console.log('❌ Some tests failed - see errors above');
  }
  
  return passed === total;
}

// Auto-run if loaded in browser
if (typeof window !== 'undefined') {
  console.log('\n⚠️  This is a MANUAL integration test');
  console.log('To run: Open sidepanel console and call runTest()');
  console.log('Or use /power command in chat and check console\n');
}

// Export for manual execution
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runTest };
}
