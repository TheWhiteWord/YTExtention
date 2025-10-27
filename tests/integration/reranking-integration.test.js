/**
 * Integration Test: ReRankingService with Ollama
 * 
 * Tests real-world usage patterns with actual Ollama API
 * Requires: Ollama running locally with qwen3:4b model
 */

import { ReRankingService } from '../../services/ReRankingService.js';
import { OllamaAPIClient } from '../../services/OllamaAPIClient.js';

function createMockSource(videoId, title, chunkText, embeddingScore) {
  return {
    videoId,
    title,
    channelTitle: 'Test Channel',
    chunkNumber: 1,
    chunkType: 'summary',
    chunkText,
    score: embeddingScore,
    reRankScore: 0,
    timestamp: null
  };
}

async function testBasicReRanking() {
  console.log('\n=== TEST: Basic Re-Ranking ===');
  
  const service = new ReRankingService({ debug: true });
  
  const query = 'explain neural network backpropagation';
  
  const candidates = [
    createMockSource('v1', 'Backprop Tutorial', 
      'Backpropagation uses the chain rule to compute gradients for training neural networks', 0.85),
    createMockSource('v2', 'ML Overview', 
      'Machine learning encompasses many techniques including supervised and unsupervised learning', 0.80),
    createMockSource('v3', 'Deep Learning', 
      'Neural networks are trained using gradient descent and backpropagation algorithms', 0.83),
    createMockSource('v4', 'Random Topic', 
      'Python programming basics and syntax fundamentals for beginners', 0.75)
  ];
  
  const results = await service.reRank(query, candidates, 3);
  
  console.log('\nRe-ranking results:');
  results.forEach((r, i) => {
    console.log(`${i + 1}. [${r.videoId}] ${r.title}`);
    console.log(`   Score: ${r.reRankScore}/100 (embedding: ${(r.score * 100).toFixed(0)})`);
    console.log(`   Text: "${r.chunkText.substring(0, 60)}..."`);
  });
  
  // Verify top result is actually about backpropagation
  if (!results[0].chunkText.toLowerCase().includes('backprop')) {
    throw new Error('Top result should be about backpropagation');
  }
  
  console.log('✓ Re-ranking improved relevance');
}

async function testPerformanceBenchmark() {
  console.log('\n=== TEST: Performance Benchmark (10 candidates) ===');
  
  const service = new ReRankingService({ debug: true });
  
  const query = 'how does gradient descent work?';
  const candidates = [];
  
  for (let i = 0; i < 10; i++) {
    candidates.push(createMockSource(
      `v${i}`,
      `Video ${i}`,
      `This is content chunk ${i} with some information about machine learning and optimization`,
      0.8 - i * 0.02
    ));
  }
  
  const startTime = performance.now();
  const results = await service.reRank(query, candidates, 5);
  const latency = performance.now() - startTime;
  
  console.log(`\nPerformance: ${latency.toFixed(0)}ms for 10 candidates`);
  console.log(`Target: <1000ms (NFR-006)`);
  
  if (latency > 1000) {
    console.warn('⚠ Performance exceeds 1s target - consider qwen3:2b or qwen3:1b');
  } else {
    console.log('✓ Performance within target');
  }
  
  console.log(`\nReturned ${results.length} results (expected 5)`);
  if (results.length !== 5) {
    throw new Error('Should return exactly 5 results');
  }
}

async function testFallbackBehavior() {
  console.log('\n=== TEST: Fallback Behavior (Invalid Model) ===');
  
  // Use non-existent model to trigger fallback
  const service = new ReRankingService({ 
    model: 'nonexistent-model-xyz',
    debug: true 
  });
  
  const query = 'test query';
  const candidates = [
    createMockSource('v1', 'Video 1', 'Some content', 0.9),
    createMockSource('v2', 'Video 2', 'Other content', 0.7)
  ];
  
  try {
    const results = await service.reRank(query, candidates, 2);
    
    // Should still return results using embedding scores
    console.log('\nFallback results:');
    results.forEach((r, i) => {
      console.log(`${i + 1}. Score: ${r.reRankScore}/100 (embedding: ${(r.score * 100).toFixed(0)})`);
    });
    
    // Verify fallback uses embedding scores
    if (results[0].reRankScore !== 90) { // 0.9 * 100
      throw new Error('Fallback should use embedding scores');
    }
    
    console.log('✓ Fallback to embedding scores works');
    
  } catch (error) {
    console.error('Fallback test failed:', error.message);
    throw error;
  }
}

async function runAllTests() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  INTEGRATION TEST: ReRankingService with Ollama      ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  
  // Check Ollama availability
  console.log('\nChecking Ollama availability...');
  const client = new OllamaAPIClient();
  const isAvailable = await client.isAvailable({ timeout: 3000 });
  
  if (!isAvailable) {
    console.error('❌ Ollama is not available. Please start Ollama and ensure qwen3:4b is installed.');
    console.log('\nTo install qwen3:4b:');
    console.log('  ollama pull qwen3:4b');
    return 1;
  }
  
  console.log('✓ Ollama is available');
  
  try {
    await testBasicReRanking();
    await testPerformanceBenchmark();
    await testFallbackBehavior();
    
    console.log('\n✅ ALL INTEGRATION TESTS PASSED');
    return 0;
    
  } catch (error) {
    console.error('\n❌ INTEGRATION TEST FAILED:', error.message);
    console.error(error.stack);
    return 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runAllTests().then(code => process.exit(code));
}

export { runAllTests };
