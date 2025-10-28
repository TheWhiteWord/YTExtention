#!/usr/bin/env node

/**
 * Node.js Test Runner for ReRankingService Contract Tests
 * 
 * Usage:
 *   node tests/contract/agentic-synthesis-contracts/run-re-ranking-service-tests-node.js
 * 
 * Requirements:
 *   - Ollama running at http://127.0.0.1:11434
 *   - Model qwen3:4b pulled and available
 */

import { ReRankingService } from '../../../services/ReRankingService.js';

// Mock sections data
const mockSections = [
  {
    videoId: 'abc123',
    sectionNumber: 0,
    sectionTitle: 'Introduction to Gerontocracy',
    text: 'Gerontocracy refers to a form of oligarchical rule in which an entity is ruled by leaders who are significantly older than most of the adult population. This system often emerges when elderly individuals accumulate power through property ownership, political seniority, and institutional control.',
    embedding: new Float32Array(768).fill(0.5),
    score: 0.85
  },
  {
    videoId: 'abc123',
    sectionNumber: 1,
    sectionTitle: 'Economic Control Mechanisms',
    text: 'The elderly maintain power through property ownership and stock holdings, creating economic barriers for younger generations. Real estate concentration, pension systems, and corporate governance structures all favor older demographics.',
    embedding: new Float32Array(768).fill(0.4),
    score: 0.75
  },
  {
    videoId: 'def456',
    sectionNumber: 0,
    sectionTitle: 'Power Structures Overview',
    text: 'Understanding power structures requires examining how control flows through finance, intelligence, and religion. These three pillars form the foundation of elite power in modern societies.',
    embedding: new Float32Array(768).fill(0.3),
    score: 0.65
  }
];

// Mock chunks data
const mockChunks = [
  {
    videoId: 'abc123',
    chunkNumber: 0,
    transcriptText: 'Welcome to this exploration of gerontocracy. Today we will examine how societies governed by the elderly face unique challenges related to economic stagnation and youth exploitation.',
    startTimestamp: 0,
    endTimestamp: 30,
    embedding: new Float32Array(768).fill(0.6),
    score: 0.88
  },
  {
    videoId: 'abc123',
    chunkNumber: 1,
    transcriptText: 'The concept of gerontocracy has ancient roots, dating back to tribal societies where elders held all decision-making authority. This pattern repeats throughout history.',
    startTimestamp: 30,
    endTimestamp: 60,
    embedding: new Float32Array(768).fill(0.5),
    score: 0.72
  },
  {
    videoId: 'def456',
    chunkNumber: 0,
    transcriptText: 'Power flows through three main channels: finance, intelligence, and religious institutions. The elite use these channels to maintain control over populations.',
    startTimestamp: 0,
    endTimestamp: 30,
    embedding: new Float32Array(768).fill(0.4),
    score: 0.60
  }
];

// Test 1: reRankSections returns re-ranked results with reRankScore
async function test_reRankSections_completeness() {
  console.log('\nTEST 1: reRankSections() returns sections with reRankScore field');
  
  try {
    const service = new ReRankingService({ debug: false });
    const result = await service.reRankSections(mockSections, 'What is gerontocracy?');
    
    // Validate structure
    if (!Array.isArray(result)) {
      throw new Error('Expected array result');
    }
    
    if (result.length !== mockSections.length) {
      throw new Error(`Expected ${mockSections.length} results, got ${result.length}`);
    }
    
    // Validate all sections have reRankScore
    const allHaveScore = result.every(r => typeof r.reRankScore === 'number');
    if (!allHaveScore) {
      throw new Error('Not all sections have reRankScore field');
    }
    
    // Validate scores are in valid range (0-100)
    const validScores = result.every(r => r.reRankScore >= 0 && r.reRankScore <= 100);
    if (!validScores) {
      throw new Error('reRankScore values must be 0-100');
    }
    
    // Validate no temporary chunkText field leaked
    const noTempFields = result.every(r => !r.hasOwnProperty('chunkText'));
    if (!noTempFields) {
      throw new Error('Temporary chunkText field should not be present in output');
    }
    
    // Validate original fields preserved
    const hasOriginalFields = result.every(r => 
      r.hasOwnProperty('videoId') &&
      r.hasOwnProperty('sectionNumber') &&
      r.hasOwnProperty('sectionTitle') &&
      r.hasOwnProperty('text') &&
      r.hasOwnProperty('score')
    );
    if (!hasOriginalFields) {
      throw new Error('Original section fields must be preserved');
    }
    
    console.log('✅ PASS: reRankSections returns properly formatted results');
    console.log(`   Top result: "${result[0].sectionTitle}" (${result[0].reRankScore}/100)`);
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 2: reRankChunks returns re-ranked results with reRankScore
async function test_reRankChunks_completeness() {
  console.log('\nTEST 2: reRankChunks() returns chunks with reRankScore field');
  
  try {
    const service = new ReRankingService({ debug: false });
    const result = await service.reRankChunks(mockChunks, 'gerontocracy definition');
    
    // Validate structure
    if (!Array.isArray(result)) {
      throw new Error('Expected array result');
    }
    
    if (result.length !== mockChunks.length) {
      throw new Error(`Expected ${mockChunks.length} results, got ${result.length}`);
    }
    
    // Validate all chunks have reRankScore
    const allHaveScore = result.every(r => typeof r.reRankScore === 'number');
    if (!allHaveScore) {
      throw new Error('Not all chunks have reRankScore field');
    }
    
    // Validate scores are in valid range (0-100)
    const validScores = result.every(r => r.reRankScore >= 0 && r.reRankScore <= 100);
    if (!validScores) {
      throw new Error('reRankScore values must be 0-100');
    }
    
    // Validate no temporary chunkText field leaked
    const noTempFields = result.every(r => !r.hasOwnProperty('chunkText'));
    if (!noTempFields) {
      throw new Error('Temporary chunkText field should not be present in output');
    }
    
    // Validate original fields preserved
    const hasOriginalFields = result.every(r => 
      r.hasOwnProperty('videoId') &&
      r.hasOwnProperty('chunkNumber') &&
      r.hasOwnProperty('transcriptText') &&
      r.hasOwnProperty('startTimestamp') &&
      r.hasOwnProperty('endTimestamp') &&
      r.hasOwnProperty('score')
    );
    if (!hasOriginalFields) {
      throw new Error('Original chunk fields must be preserved');
    }
    
    console.log('✅ PASS: reRankChunks returns properly formatted results');
    console.log(`   Top result: Chunk ${result[0].chunkNumber} at ${result[0].startTimestamp}-${result[0].endTimestamp}s (${result[0].reRankScore}/100)`);
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 3: Empty inputs return empty arrays
async function test_emptyInputs_handledGracefully() {
  console.log('\nTEST 3: Empty inputs return empty arrays without errors');
  
  try {
    const service = new ReRankingService({ debug: false });
    
    const emptySections = await service.reRankSections([], 'test topic');
    const emptyChunks = await service.reRankChunks([], 'test topic');
    
    if (!Array.isArray(emptySections) || emptySections.length !== 0) {
      throw new Error('Empty sections input should return empty array');
    }
    
    if (!Array.isArray(emptyChunks) || emptyChunks.length !== 0) {
      throw new Error('Empty chunks input should return empty array');
    }
    
    console.log('✅ PASS: Empty inputs handled gracefully');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 4: Invalid inputs throw ValidationError
async function test_invalidInputs_throwValidationError() {
  console.log('\nTEST 4: Invalid inputs throw ValidationError');
  
  const service = new ReRankingService({ debug: false });
  let errorCount = 0;
  
  // Test 4a: Empty topic for sections
  try {
    await service.reRankSections(mockSections, '');
  } catch (error) {
    if (error.name === 'ValidationError') {
      errorCount++;
    } else {
      throw new Error(`Expected ValidationError, got ${error.name}`);
    }
  }
  
  // Test 4b: Null topic for chunks
  try {
    await service.reRankChunks(mockChunks, null);
  } catch (error) {
    if (error.name === 'ValidationError') {
      errorCount++;
    } else {
      throw new Error(`Expected ValidationError, got ${error.name}`);
    }
  }
  
  if (errorCount !== 2) {
    throw new Error(`Expected 2 validation errors, caught ${errorCount}`);
  }
  
  console.log('✅ PASS: Invalid inputs properly rejected');
  return true;
}

// Test 5: Results are sorted by reRankScore descending
async function test_results_sortedByScore() {
  console.log('\nTEST 5: Results are sorted by reRankScore (descending)');
  
  try {
    const service = new ReRankingService({ debug: false });
    
    const sectionsResult = await service.reRankSections(mockSections, 'gerontocracy economics');
    
    // Check sections sorted
    for (let i = 0; i < sectionsResult.length - 1; i++) {
      if (sectionsResult[i].reRankScore < sectionsResult[i + 1].reRankScore) {
        throw new Error(`Sections not sorted: ${sectionsResult[i].reRankScore} < ${sectionsResult[i + 1].reRankScore}`);
      }
    }
    
    console.log('✅ PASS: Results sorted by reRankScore descending');
    console.log(`   Scores: ${sectionsResult.map(s => s.reRankScore).join(' ≥ ')}`);
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Run all tests
async function runAllTests() {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║  ReRankingService Contract Tests (T025)                   ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  console.log('\n📋 Prerequisites:');
  console.log('  - Ollama running at http://127.0.0.1:11434');
  console.log('  - qwen3:4b model pulled (ollama pull qwen3:4b)');
  
  const results = [];
  
  // Quick tests (no Ollama calls, just validation)
  results.push(await test_emptyInputs_handledGracefully());
  results.push(await test_invalidInputs_throwValidationError());
  
  // Integration tests (require Ollama)
  console.log('\n⚠️  Next tests require Ollama to be running...');
  results.push(await test_reRankSections_completeness());
  results.push(await test_reRankChunks_completeness());
  results.push(await test_results_sortedByScore());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log(`║  Results: ${passed}/${total} tests passed${' '.repeat(39 - passed.toString().length - total.toString().length)}║`);
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  if (passed === total) {
    console.log('\n✅ All contract tests passed - T025 implementation correct!\n');
    process.exit(0);
  } else {
    console.log('\n❌ Some tests failed - review implementation\n');
    process.exit(1);
  }
}

// Run tests
runAllTests().catch(error => {
  console.error('\n❌ Test runner error:', error);
  process.exit(1);
});
