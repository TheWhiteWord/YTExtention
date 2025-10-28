/**
 * Performance Test: Tool-Calling Model Comparison
 * 
 * Purpose: Empirically determine which model size handles tool-calling best
 * 
 * Research Question:
 * Can smaller models (4B, 7B) reliably invoke tools, or do we need 14B?
 * If 7B works, we save 4GB VRAM and gain 2-3x speed improvement.
 * 
 * Hypothesis:
 * - 4B (Depth 1): Too small for reliable JSON generation → Likely fails
 * - 7B (Depth 2): May handle simple tool calls → Worth testing
 * - 14B (Depth 3): Reliable but slow and VRAM-heavy → Baseline
 * 
 * Test Methodology:
 * 1. Run same queries across all 3 model sizes
 * 2. Measure: Success rate, JSON validity, execution time, tool selection accuracy
 * 3. Compare: Speed vs. reliability tradeoff
 * 
 * Success Criteria:
 * - JSON validity: >95% of responses parse correctly
 * - Tool selection: Correct tool chosen for query intent
 * - Speed: Measured end-to-end execution time
 * - VRAM: Verified via ollama ps during execution
 * 
 * Usage:
 * This is a MANUAL performance test (not automated unit test).
 * Run in browser console with Ollama running and DB populated.
 * 
 * Related: research.md (R2, R4), plan.md (Model Tier Selection)
 */

import { ToolCallingAgent } from '../../services/ToolCallingAgent.js';
import { ModelTierManager } from '../../services/ModelTierManager.js';
import { OllamaAPIClient } from '../../services/OllamaAPIClient.js';

/**
 * Test queries covering different tool-calling scenarios
 */
const TEST_QUERIES = [
  {
    id: 'simple_search',
    query: 'What videos discuss gerontocracy?',
    expectedTool: 'semantic_search',
    complexity: 'SIMPLE'
  },
  {
    id: 'detailed_extraction',
    query: 'Get specific quotes about power from video abc123',
    expectedTool: 'get_detailed_chunks',
    complexity: 'MODERATE'
  },
  {
    id: 'comparison',
    query: 'Compare how videos discuss economic control mechanisms',
    expectedTool: 'compare_perspectives',
    complexity: 'COMPLEX'
  },
  {
    id: 'study_creation',
    query: 'Create a study about power dynamics across all videos',
    expectedTool: 'create_study',
    complexity: 'COMPLEX'
  },
  {
    id: 'multi_step',
    query: 'Search for gerontocracy videos, extract key quotes, and compare their perspectives',
    expectedTool: 'semantic_search', // First tool in chain
    complexity: 'COMPLEX',
    expectsMultipleTools: true
  }
];

/**
 * Model configurations to test
 */
const MODEL_TIERS = [
  { tier: 1, name: 'qwen3:4B', vram: 3, description: 'Depth 1 (Fast)' },
  { tier: 2, name: 'qwen3:8B', vram: 5, description: 'Depth 2 (Balanced)' },
  { tier: 3, name: 'qwen3:14B', vram: 9, description: 'Depth 3 (Synthesis)' }
];

/**
 * Main test runner
 */
async function runModelComparisonTest() {
  console.log('🧪 Starting Tool-Calling Model Comparison Test');
  console.log('='.repeat(60));
  console.log('');
  
  // Verify prerequisites
  console.log('📋 Checking prerequisites...');
  const prereqCheck = await checkPrerequisites();
  if (!prereqCheck.passed) {
    console.error('❌ Prerequisites not met:', prereqCheck.errors);
    return;
  }
  console.log('✅ Prerequisites passed\n');
  
  const results = [];
  
  // Test each model tier
  for (const modelTier of MODEL_TIERS) {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`🤖 Testing ${modelTier.description} (${modelTier.name})`);
    console.log(`VRAM: ${modelTier.vram}GB | Tier: ${modelTier.tier}`);
    console.log(`${'='.repeat(60)}\n`);
    
    const tierResults = {
      tier: modelTier.tier,
      model: modelTier.name,
      vram: modelTier.vram,
      queryResults: [],
      summary: {}
    };
    
    // Test each query
    for (const testQuery of TEST_QUERIES) {
      console.log(`\n📝 Query: "${testQuery.query}"`);
      console.log(`   Expected tool: ${testQuery.expectedTool} (${testQuery.complexity})`);
      
      const queryResult = await testQueryWithModel(testQuery, modelTier.tier);
      tierResults.queryResults.push(queryResult);
      
      // Display result
      if (queryResult.success) {
        console.log(`   ✅ SUCCESS`);
        console.log(`      JSON valid: ${queryResult.jsonValid}`);
        console.log(`      Tool used: ${queryResult.toolUsed || 'none (direct answer)'}`);
        console.log(`      Execution time: ${queryResult.executionTime}ms`);
        console.log(`      Correct tool: ${queryResult.correctTool ? 'YES' : 'NO'}`);
      } else {
        console.log(`   ❌ FAILED: ${queryResult.error}`);
      }
    }
    
    // Calculate tier summary
    tierResults.summary = calculateTierSummary(tierResults.queryResults);
    results.push(tierResults);
    
    console.log(`\n📊 ${modelTier.description} Summary:`);
    console.log(`   Success rate: ${tierResults.summary.successRate}%`);
    console.log(`   JSON validity: ${tierResults.summary.jsonValidityRate}%`);
    console.log(`   Tool accuracy: ${tierResults.summary.toolAccuracyRate}%`);
    console.log(`   Avg execution time: ${tierResults.summary.avgExecutionTime}ms`);
    console.log(`   Multi-tool capability: ${tierResults.summary.multiToolCapable ? 'YES' : 'NO'}`);
    
    // Check VRAM usage
    const vramUsage = await checkVRAMUsage();
    console.log(`   VRAM usage: ${vramUsage.used}GB / ${vramUsage.total}GB`);
  }
  
  // Final comparison
  console.log('\n\n' + '='.repeat(60));
  console.log('📊 FINAL COMPARISON');
  console.log('='.repeat(60));
  
  displayComparisonTable(results);
  
  // Recommendation
  const recommendation = generateRecommendation(results);
  console.log('\n💡 RECOMMENDATION:');
  console.log(recommendation);
  
  return results;
}

/**
 * Test single query with specific model tier
 */
async function testQueryWithModel(testQuery, tier) {
  const agent = new ToolCallingAgent();
  const startTime = Date.now();
  
  try {
    // Execute query
    const result = await agent.executeQuery(testQuery.query, tier);
    const executionTime = Date.now() - startTime;
    
    // Analyze result
    const toolUsed = result.toolsUsed && result.toolsUsed.length > 0 
      ? result.toolsUsed[0] 
      : null;
    
    const correctTool = toolUsed === testQuery.expectedTool;
    
    const multiToolUsed = result.toolsUsed && result.toolsUsed.length > 1;
    
    return {
      queryId: testQuery.id,
      success: true,
      jsonValid: true, // If we got here, JSON parsing worked
      toolUsed,
      correctTool,
      multiToolUsed,
      executionTime,
      response: result.response
    };
    
  } catch (error) {
    const executionTime = Date.now() - startTime;
    
    return {
      queryId: testQuery.id,
      success: false,
      jsonValid: !error.message.includes('JSON') && !error.message.includes('parse'),
      error: error.message,
      executionTime
    };
  }
}

/**
 * Calculate summary statistics for tier
 */
function calculateTierSummary(queryResults) {
  const total = queryResults.length;
  const successful = queryResults.filter(r => r.success).length;
  const jsonValid = queryResults.filter(r => r.jsonValid).length;
  const correctTools = queryResults.filter(r => r.correctTool).length;
  const multiToolQueries = queryResults.filter(r => r.multiToolUsed);
  
  const totalTime = queryResults.reduce((sum, r) => sum + r.executionTime, 0);
  
  return {
    successRate: Math.round((successful / total) * 100),
    jsonValidityRate: Math.round((jsonValid / total) * 100),
    toolAccuracyRate: Math.round((correctTools / total) * 100),
    avgExecutionTime: Math.round(totalTime / total),
    multiToolCapable: multiToolQueries.length > 0
  };
}

/**
 * Display comparison table
 */
function displayComparisonTable(results) {
  console.log('\n┌─────────────┬──────────┬──────────────┬───────────────┬──────────────┬─────────────┐');
  console.log('│ Model       │ VRAM     │ Success Rate │ JSON Validity │ Tool Accuracy│ Avg Time    │');
  console.log('├─────────────┼──────────┼──────────────┼───────────────┼──────────────┼─────────────┤');
  
  for (const result of results) {
    const modelName = result.model.padEnd(11);
    const vram = `${result.vram}GB`.padEnd(8);
    const success = `${result.summary.successRate}%`.padEnd(12);
    const jsonValid = `${result.summary.jsonValidityRate}%`.padEnd(13);
    const toolAcc = `${result.summary.toolAccuracyRate}%`.padEnd(12);
    const avgTime = `${result.summary.avgExecutionTime}ms`.padEnd(11);
    
    console.log(`│ ${modelName} │ ${vram} │ ${success} │ ${jsonValid} │ ${toolAcc} │ ${avgTime} │`);
  }
  
  console.log('└─────────────┴──────────┴──────────────┴───────────────┴──────────────┴─────────────┘');
}

/**
 * Generate recommendation based on results
 */
function generateRecommendation(results) {
  // Find best model based on success rate and speed
  const tier1 = results.find(r => r.tier === 1);
  const tier2 = results.find(r => r.tier === 2);
  const tier3 = results.find(r => r.tier === 3);
  
  let recommendation = '';
  
  // Check if Tier 2 (7B) is viable
  if (tier2.summary.successRate >= 90 && tier2.summary.toolAccuracyRate >= 85) {
    const speedup = (tier3.summary.avgExecutionTime / tier2.summary.avgExecutionTime).toFixed(1);
    const vramSavings = tier3.vram - tier2.vram;
    
    recommendation = `
🌟 Use Tier 2 (${tier2.model}) for tool-calling!

Rationale:
- Success rate: ${tier2.summary.successRate}% (acceptable threshold: >90%)
- Tool accuracy: ${tier2.summary.toolAccuracyRate}% (acceptable threshold: >85%)
- ${speedup}x faster than Tier 3 (${tier2.summary.avgExecutionTime}ms vs ${tier3.summary.avgExecutionTime}ms)
- Saves ${vramSavings}GB VRAM (${tier2.vram}GB vs ${tier3.vram}GB)

Recommended architecture:
- Depth 1 (4B): Query classification only
- Depth 2 (7B): Tool-calling + most queries ⭐ PRIMARY
- Depth 3 (14B): Reserved for complex synthesis (user can force with /power)

Performance impact:
- 2-3x faster tool execution
- Lower VRAM pressure enables longer model keep-alive
- Better user experience (queries feel instant)
`;
  } else if (tier2.summary.successRate >= 70) {
    recommendation = `
⚠️ Tier 2 (${tier2.model}) shows promise but needs improvement

Results:
- Success rate: ${tier2.summary.successRate}% (below 90% threshold)
- Tool accuracy: ${tier2.summary.toolAccuracyRate}% (target: >85%)

Recommendation:
- Use Tier 3 (${tier3.model}) as default for tool-calling
- Consider improved prompting for Tier 2
- Possible enhancement: Fine-tune 7B model on tool-calling examples

Rationale:
- Reliability is critical for tool orchestration
- JSON parsing errors break entire query flow
- Stick with proven 14B model until 7B can be optimized
`;
  } else {
    recommendation = `
✅ Use Tier 3 (${tier3.model}) for tool-calling (as designed)

Results:
- Tier 1 (4B): ${tier1.summary.successRate}% success (too unreliable)
- Tier 2 (7B): ${tier2.summary.successRate}% success (needs improvement)
- Tier 3 (14B): ${tier3.summary.successRate}% success ⭐

Rationale:
- Smaller models lack consistent JSON generation
- Tool-calling requires structured output reliability
- VRAM cost (9GB) justified by task complexity

Current architecture is optimal.
`;
  }
  
  return recommendation;
}

/**
 * Check prerequisites before running test
 */
async function checkPrerequisites() {
  const errors = [];
  
  // Check Ollama is running
  try {
    const ollamaClient = new OllamaAPIClient();
    const available = await ollamaClient.isAvailable({ timeout: 3000 });
    if (!available) {
      errors.push('Ollama not running. Start with: ollama serve');
    }
  } catch (error) {
    errors.push(`Ollama check failed: ${error.message}`);
  }
  
  // Check models are pulled
  try {
    const ollamaClient = new OllamaAPIClient();
    const tags = await ollamaClient.getTags({ timeout: 3000 });
    const modelNames = tags.models.map(m => m.name);
    
    for (const tier of MODEL_TIERS) {
      if (!modelNames.includes(tier.name)) {
        errors.push(`Model ${tier.name} not pulled. Run: ollama pull ${tier.name}`);
      }
    }
  } catch (error) {
    errors.push(`Model check failed: ${error.message}`);
  }
  
  // Check database has videos
  try {
    const db = await indexedDB.open('YouTubeCollections', 8);
    db.onsuccess = async () => {
      const tx = db.result.transaction(['videoEntries'], 'readonly');
      const count = await tx.objectStore('videoEntries').count();
      if (count.result === 0) {
        errors.push('No videos in database. Save at least 3 videos to test properly.');
      }
    };
  } catch (error) {
    errors.push(`Database check failed: ${error.message}`);
  }
  
  return {
    passed: errors.length === 0,
    errors
  };
}

/**
 * Check current VRAM usage via Ollama API
 */
async function checkVRAMUsage() {
  try {
    const response = await fetch('http://127.0.0.1:11434/api/ps');
    const data = await response.json();
    
    const used = (data.models || []).reduce((sum, m) => 
      sum + (m.size_vram / 1e9), 0
    );
    
    return { total: 16, used: used.toFixed(2) };
  } catch (error) {
    return { total: 16, used: 'unknown' };
  }
}

/**
 * Export for manual execution
 */
if (typeof window !== 'undefined') {
  window.runToolCallingModelComparison = runModelComparisonTest;
}

export { runModelComparisonTest, TEST_QUERIES, MODEL_TIERS };

/**
 * MANUAL TEST INSTRUCTIONS
 * 
 * 1. Prerequisites:
 *    - Start Ollama: ollama serve
 *    - Pull models: ollama pull qwen3:4B qwen3:8B qwen3:14B embeddinggemma
 *    - Save 3-5 YouTube videos to database
 * 
 * 2. Run test:
 *    - Open browser console (F12)
 *    - Load this file: import('./tests/performance/tool-calling-model-comparison.test.js')
 *    - Execute: await runToolCallingModelComparison()
 * 
 * 3. Observe:
 *    - Console output shows detailed results
 *    - VRAM usage via: ollama ps (in terminal)
 *    - Execution times for each model
 * 
 * 4. Interpret:
 *    - Success rate: % of queries that complete without errors
 *    - JSON validity: % of responses with valid JSON tool calls
 *    - Tool accuracy: % of queries that call correct tool
 *    - Avg time: Mean execution time across all queries
 * 
 * 5. Expected outcome:
 *    - If Tier 2 (7B) achieves >90% success + >85% accuracy:
 *      → UPDATE plan to use 7B for tool-calling (huge performance win)
 *    - If Tier 2 shows 70-90% success:
 *      → Investigate prompt improvements, consider fine-tuning
 *    - If Tier 2 <70% success:
 *      → Stick with Tier 3 (14B) as designed
 * 
 * Estimated runtime: 5-10 minutes (5 queries × 3 models × ~30s each)
 */

console.log(`
ℹ️ Tool-Calling Model Comparison Test

This is a MANUAL performance test to determine optimal model size for tool-calling.

To run:
1. Ensure Ollama is running with all 3 models pulled
2. Populate database with 3-5 videos
3. Execute in console: await runToolCallingModelComparison()

Goal: Find the smallest model that reliably handles tool invocation
Impact: If 7B works, we get 2-3x speedup + 4GB VRAM savings

Expected runtime: 5-10 minutes
`);
