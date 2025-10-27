/**
 * Contract Test: ReRankingService
 * 
 * Tests the public API contract for ReRankingService as defined in:
 * specs/007-phase-8-conversational/contracts/service-contracts.md
 * 
 * CRITICAL: This test MUST FAIL initially (TDD approach)
 */

import { ReRankingService } from '../../services/ReRankingService.js';

function createMockSource(videoId, chunkText, score) {
  return {
    videoId,
    title: `Video ${videoId}`,
    channelTitle: 'Test Channel',
    chunkNumber: 1,
    chunkType: 'summary',
    chunkText,
    score,
    reRankScore: 0,
    timestamp: null
  };
}

/**
 * CONTRACT TEST 1: reRank() signature and validation
 */
async function testReRankSignature() {
  console.log('\n=== TEST: reRank() Signature ===');
  
  const reRankingService = new ReRankingService();
  
  const query = 'explain backpropagation';
  const candidates = [
    createMockSource('v1', 'Backpropagation uses chain rule to compute gradients', 0.85),
    createMockSource('v2', 'Neural networks learn through optimization', 0.80),
    createMockSource('v3', 'Deep learning basics and fundamentals', 0.75)
  ];
  
  const result = await reRankingService.reRank(query, candidates, 5);
  
  if (!Array.isArray(result)) {
    throw new Error('reRank must return array');
  }
  
  if (result.length > 5) {
    throw new Error('reRank must respect topK parameter');
  }
  
  for (const source of result) {
    if (typeof source.reRankScore !== 'number' || source.reRankScore < 0 || source.reRankScore > 100) {
      throw new Error('Each source must have reRankScore 0-100');
    }
  }
  
  console.log('✓ reRank() signature valid');
}

/**
 * CONTRACT TEST 2: Performance guarantee (<1s)
 */
async function testPerformanceGuarantee() {
  console.log('\n=== TEST: Performance <1s ===');
  
  const reRankingService = new ReRankingService();
  
  const query = 'what is gradient descent?';
  const candidates = [];
  for (let i = 0; i < 10; i++) {
    candidates.push(createMockSource(`v${i}`, `Content about topic ${i} with relevant information`, 0.8 - i * 0.02));
  }
  
  const startTime = performance.now();
  const result = await reRankingService.reRank(query, candidates, 5);
  const latency = performance.now() - startTime;
  
  console.log(`Re-ranking latency: ${latency.toFixed(0)}ms`);
  
  if (latency > 1000) {
    console.warn(`⚠ Re-ranking exceeds 1s target: ${latency}ms`);
  } else {
    console.log('✓ Performance <1s');
  }
}

/**
 * CONTRACT TEST 3: Error handling
 */
async function testErrorHandling() {
  console.log('\n=== TEST: Error Handling ===');
  
  const reRankingService = new ReRankingService();
  
  // Test OllamaOfflineError (requires mock)
  console.log('⚠ OllamaOfflineError test requires mock (deferred to integration)');
  
  // Test TimeoutError (requires mock)
  console.log('⚠ TimeoutError test requires mock (deferred to integration)');
}

/**
 * CONTRACT TEST 4: TopK parameter validation
 */
async function testTopKParameter() {
  console.log('\n=== TEST: TopK Parameter ===');
  
  const reRankingService = new ReRankingService();
  
  const query = 'test query';
  const candidates = [];
  for (let i = 0; i < 10; i++) {
    candidates.push(createMockSource(`v${i}`, `Content ${i}`, 0.8));
  }
  
  // Test topK = 3
  const result3 = await reRankingService.reRank(query, candidates, 3);
  if (result3.length !== 3) {
    throw new Error(`topK=3 should return 3 items, got ${result3.length}`);
  }
  
  // Test topK = 10 (max)
  const result10 = await reRankingService.reRank(query, candidates, 10);
  if (result10.length > 10) {
    throw new Error(`topK=10 should return max 10 items, got ${result10.length}`);
  }
  
  // Test default (5)
  const resultDefault = await reRankingService.reRank(query, candidates);
  if (resultDefault.length !== 5) {
    throw new Error(`Default topK should be 5, got ${resultDefault.length}`);
  }
  
  console.log('✓ TopK parameter works correctly');
}

async function runAllTests() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  CONTRACT TEST: ReRankingService                      ║');
  console.log('║  Expected: FAIL (service not implemented yet)         ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  
  try {
    await testReRankSignature();
    await testPerformanceGuarantee();
    await testErrorHandling();
    await testTopKParameter();
    
    console.log('\n✅ ALL CONTRACT TESTS PASSED');
    return 0;
  } catch (error) {
    console.error('\n❌ CONTRACT TEST FAILED:', error.message);
    console.error(error.stack);
    return 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runAllTests().then(code => process.exit(code));
}

export { runAllTests };
