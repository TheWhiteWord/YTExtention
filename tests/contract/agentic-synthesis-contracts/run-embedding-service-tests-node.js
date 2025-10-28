#!/usr/bin/env node

/**
 * Node.js Test Runner for EmbeddingService Contract Tests
 * 
 * Runs the contract tests outside of the browser to verify implementation.
 * Requires Ollama running at http://127.0.0.1:11434
 */

import { EmbeddingService } from '../../../services/EmbeddingService.js';

// Helper: Calculate vector magnitude
function magnitude(vector) {
  return Math.sqrt(vector.reduce((sum, val) => sum + val ** 2, 0));
}

// Test 1: Generate multi-level embeddings for complete video
async function test_generateMultiLevelEmbeddings_completeness() {
  console.log('\nTEST 1: generateMultiLevelEmbeddings returns all three levels with normalized vectors');
  
  const videoData = {
    summary: "Gerontocracy refers to a system where elderly individuals hold power. " +
             "This video explores how societies governed by older generations often face " +
             "economic stagnation and intergenerational conflicts. The elderly control " +
             "resources through property ownership, pension systems, and political influence. " +
             "Young people are marginalized in decision-making despite being more affected " +
             "by long-term consequences. Historical examples include late-stage civilizations " +
             "where ruling classes aged while societies declined. The concept connects to " +
             "broader theories of civilizational cycles and power dynamics. " +
             "This pattern appears across cultures and time periods, suggesting fundamental " +
             "human tendencies rather than specific cultural phenomena. Understanding " +
             "gerontocracy helps explain contemporary political and economic challenges.",
    sections: [
      { 
        text: "Introduction to gerontocracy: This section defines the core concept. " +
              "Gerontocracy literally means 'rule by the elderly.' The term comes from " +
              "Greek roots combining 'geron' (old man) and 'kratia' (power). Modern usage " +
              "extends beyond literal political rule to encompass economic and social " +
              "dominance by older generations. Examples include corporate boards, " +
              "legislative bodies, and wealth concentration among elderly demographics. " +
              "The phenomenon manifests differently across societies but shares common " +
              "features: resource hoarding, risk aversion, and short-term thinking."
      },
      { 
        text: "Economic mechanisms of gerontocratic control: Elderly populations maintain " +
              "power through property ownership and financial asset accumulation. Real estate " +
              "represents a key instrument, as older generations purchased property during " +
              "periods of affordability while younger cohorts face inflated markets. Pension " +
              "systems transfer wealth from workers to retirees, creating structural dependencies. " +
              "Stock market concentration among elderly investors gives them voting power in " +
              "corporate governance. These mechanisms create feedback loops reinforcing " +
              "generational inequality and limiting youth economic mobility."
      },
      {
        text: "Historical patterns of gerontocracy: Ancient Rome, late Byzantine Empire, and " +
              "contemporary democracies all show similar patterns. As societies age demographically, " +
              "political power concentrates in older hands. This creates policy priorities favoring " +
              "current retirees over future generations."
      }
    ],
    transcriptChunks: [
      { transcriptText: "Welcome to this exploration of gerontocracy. Today we'll examine how societies governed by the elderly face unique challenges." },
      { transcriptText: "The term gerontocracy comes from Greek, meaning rule by old men. But its modern meaning extends beyond literal political power." }
    ]
  };

  try {
    const result = await EmbeddingService.generateMultiLevelEmbeddings(videoData);
    
    // Assert summary embedding
    if (!(result.summaryEmbedding instanceof Float32Array)) {
      throw new Error('summaryEmbedding is not Float32Array');
    }
    if (result.summaryEmbedding.length !== 768) {
      throw new Error(`summaryEmbedding has wrong length: ${result.summaryEmbedding.length}`);
    }
    const summaryMag = magnitude(result.summaryEmbedding);
    if (Math.abs(summaryMag - 1.0) > 0.0001) {
      throw new Error(`summaryEmbedding not normalized: magnitude = ${summaryMag}`);
    }
    
    // Assert section embeddings
    if (result.sectionEmbeddings.length !== 3) {
      throw new Error(`Expected 3 section embeddings, got ${result.sectionEmbeddings.length}`);
    }
    for (let i = 0; i < result.sectionEmbeddings.length; i++) {
      if (!(result.sectionEmbeddings[i] instanceof Float32Array)) {
        throw new Error(`sectionEmbeddings[${i}] is not Float32Array`);
      }
      if (result.sectionEmbeddings[i].length !== 768) {
        throw new Error(`sectionEmbeddings[${i}] has wrong length`);
      }
      const sectionMag = magnitude(result.sectionEmbeddings[i]);
      if (Math.abs(sectionMag - 1.0) > 0.0001) {
        throw new Error(`sectionEmbeddings[${i}] not normalized: magnitude = ${sectionMag}`);
      }
    }
    
    // Assert chunk embeddings
    if (result.chunkEmbeddings.length !== 2) {
      throw new Error(`Expected 2 chunk embeddings, got ${result.chunkEmbeddings.length}`);
    }
    for (let i = 0; i < result.chunkEmbeddings.length; i++) {
      if (!(result.chunkEmbeddings[i] instanceof Float32Array)) {
        throw new Error(`chunkEmbeddings[${i}] is not Float32Array`);
      }
      if (result.chunkEmbeddings[i].length !== 768) {
        throw new Error(`chunkEmbeddings[${i}] has wrong length`);
      }
      const chunkMag = magnitude(result.chunkEmbeddings[i]);
      if (Math.abs(chunkMag - 1.0) > 0.0001) {
        throw new Error(`chunkEmbeddings[${i}] not normalized: magnitude = ${chunkMag}`);
      }
    }
    
    console.log('✅ PASS: generateMultiLevelEmbeddings returns normalized vectors');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 2: Normalization produces unit vectors
async function test_normalize_unitVector() {
  console.log('\nTEST 2: normalize() produces unit vectors');
  
  const rawEmbedding = new Array(768).fill(0).map(() => Math.random());
  
  try {
    const normalized = EmbeddingService.normalize(rawEmbedding);
    
    if (!(normalized instanceof Float32Array)) {
      throw new Error('normalize() did not return Float32Array');
    }
    if (normalized.length !== 768) {
      throw new Error(`normalize() returned wrong length: ${normalized.length}`);
    }
    
    const mag = magnitude(normalized);
    if (Math.abs(mag - 1.0) > 0.000001) {
      throw new Error(`normalize() did not produce unit vector: magnitude = ${mag}`);
    }
    
    console.log('✅ PASS: normalize() produces unit vectors');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 3: Error on zero vector
async function test_normalize_zeroVector() {
  console.log('\nTEST 3: normalize() throws error on zero vector');
  
  const zeroVector = new Array(768).fill(0);
  
  try {
    const normalized = EmbeddingService.normalize(zeroVector);
    console.log('❌ FAIL: normalize() should throw on zero vector but did not');
    return false;
  } catch (error) {
    if (error.message.includes('zero') || error.message.includes('Zero')) {
      console.log('✅ PASS: normalize() throws error on zero vector');
      return true;
    } else {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
  }
}

// Test 4: Error on invalid dimension
async function test_normalize_invalidDimension() {
  console.log('\nTEST 4: normalize() throws error on invalid dimension');
  
  const wrongDimension = new Array(512).fill(1);
  
  try {
    const normalized = EmbeddingService.normalize(wrongDimension);
    console.log('❌ FAIL: normalize() should throw on wrong dimension but did not');
    return false;
  } catch (error) {
    if (error.message.includes('768') || error.message.includes('dimension') || error.message.includes('length')) {
      console.log('✅ PASS: normalize() throws error on invalid dimension');
      return true;
    } else {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
  }
}

// Run all tests
async function runAllTests() {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║  EmbeddingService Contract Tests (T015 & T016)            ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  console.log('\n📋 Prerequisites:');
  console.log('  - Ollama running at http://127.0.0.1:11434');
  console.log('  - embeddinggemma model pulled (ollama pull embeddinggemma)');
  
  const results = [];
  
  // Quick tests (no Ollama required)
  results.push(await test_normalize_unitVector());
  results.push(await test_normalize_zeroVector());
  results.push(await test_normalize_invalidDimension());
  
  // Integration test (requires Ollama)
  console.log('\n⚠️  Next test requires Ollama to be running...');
  results.push(await test_generateMultiLevelEmbeddings_completeness());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log(`║  Results: ${passed}/${total} tests passed${' '.repeat(39 - passed.toString().length - total.toString().length)}║`);
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  if (passed === total) {
    console.log('\n✅ All contract tests passed - T015 & T016 implementation correct!\n');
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
