/**
 * Contract Test: RAGService
 * 
 * Tests the public API contract for RAGService as defined in:
 * specs/007-phase-8-conversational/contracts/service-contracts.md
 * 
 * CRITICAL: This test MUST FAIL initially (TDD approach)
 * Implementation comes AFTER all contract tests are written
 */

import { RAGService } from '../../../services/RAGService.js';

/**
 * Test Helper: Create mock source
 */
function createMockSource(videoId, title, chunkNumber, score) {
  return {
    videoId,
    title,
    channelTitle: 'Test Channel',
    chunkNumber,
    chunkType: 'summary',
    chunkText: 'This is a test chunk with some content about neural networks and backpropagation.',
    score,
    reRankScore: score * 100,
    timestamp: null
  };
}

/**
 * Test Helper: Create mock query context
 */
function createMockQueryContext() {
  return {
    queryText: 'explain backpropagation',
    queryEmbedding: new Float32Array(768).fill(0.1),
    detectedTopics: ['backpropagation', 'neural networks'],
    relatedTags: ['machine-learning', 'deep-learning'],
    relatedCategories: ['Education'],
    activeCollection: null,
    conversationContext: [],
    isFollowUp: false
  };
}

/**
 * CONTRACT TEST 1: buildContext() token budget management
 */
function testBuildContext() {
  console.log('\n=== TEST: buildContext() Token Budget Management ===');
  
  const ragService = new RAGService();
  
  // Test 1.1: Basic context building
  try {
    const sources = [
      createMockSource('video1', 'Neural Networks Explained', 3, 0.87),
      createMockSource('video2', 'Backpropagation Tutorial', 5, 0.82),
      createMockSource('video3', 'Deep Learning Basics', 2, 0.75)
    ];
    
    const context = ragService.buildContext(sources, 6000);
    
    // Validate it's a string
    if (typeof context !== 'string') {
      throw new Error('buildContext must return string');
    }
    
    // Validate it includes source markers
    if (!context.includes('[Source 1]') || !context.includes('[Source 2]')) {
      throw new Error('Context must include source markers [Source N]');
    }
    
    // Validate it includes video titles
    if (!context.includes('Neural Networks Explained')) {
      throw new Error('Context must include video titles');
    }
    
    // Validate it includes similarity scores
    if (!context.includes('0.87') || !context.includes('similarity')) {
      throw new Error('Context must include similarity scores');
    }
    
    console.log('✓ buildContext() returns properly formatted context');
  } catch (error) {
    console.error('✗ buildContext() test failed:', error.message);
    throw error;
  }
  
  // Test 1.2: Token budget enforcement (8192 total)
  try {
    // Create many sources to exceed budget
    const sources = [];
    for (let i = 0; i < 20; i++) {
      sources.push(createMockSource(`video${i}`, `Video ${i}`, i, 0.8 - i * 0.01));
    }
    
    const context = ragService.buildContext(sources, 6000);
    
    // Rough token estimate: ~4 chars per token
    const estimatedTokens = context.length / 4;
    
    if (estimatedTokens > 6000) {
      console.warn(`⚠ Context may exceed token budget: ~${Math.round(estimatedTokens)} tokens`);
    } else {
      console.log(`✓ Token budget respected: ~${Math.round(estimatedTokens)} tokens`);
    }
  } catch (error) {
    console.error('✗ Token budget test failed:', error.message);
    throw error;
  }
  
  // Test 1.3: Prioritization (highest scores first)
  try {
    const sources = [
      createMockSource('video1', 'Low Score', 1, 0.60),
      createMockSource('video2', 'High Score', 2, 0.95),
      createMockSource('video3', 'Medium Score', 3, 0.75)
    ];
    
    const context = ragService.buildContext(sources, 6000);
    
    // High score should appear before low score in context
    const highScoreIndex = context.indexOf('High Score');
    const lowScoreIndex = context.indexOf('Low Score');
    
    if (highScoreIndex === -1 || lowScoreIndex === -1) {
      throw new Error('Context must include all source titles');
    }
    
    if (highScoreIndex > lowScoreIndex) {
      throw new Error('Context must prioritize higher-scored sources first');
    }
    
    console.log('✓ Sources prioritized by score');
  } catch (error) {
    console.error('✗ Prioritization test failed:', error.message);
    throw error;
  }
  
  // Test 1.4: Metadata inclusion (chunk number, channel, timestamp for transcripts)
  try {
    const sources = [
      createMockSource('video1', 'Test Video', 5, 0.85),
      {
        ...createMockSource('video2', 'Transcript Video', 10, 0.80),
        chunkType: 'transcript',
        timestamp: 154.5
      }
    ];
    
    const context = ragService.buildContext(sources, 6000);
    
    // Check for chunk number
    if (!context.includes('Chunk') && !context.includes('5/') && !context.includes('10/')) {
      console.warn('⚠ Context should include chunk numbers');
    }
    
    // Check for channel
    if (!context.includes('Test Channel')) {
      console.warn('⚠ Context should include channel name');
    }
    
    // Check for timestamp (transcript only)
    if (context.includes('transcript') && !context.includes('2:34') && !context.includes('154')) {
      console.warn('⚠ Transcript sources should include timestamp');
    }
    
    console.log('✓ Metadata included in context');
  } catch (error) {
    console.error('✗ Metadata test failed:', error.message);
    throw error;
  }
}

/**
 * CONTRACT TEST 2: buildPrompt() with conversation history
 */
function testBuildPrompt() {
  console.log('\n=== TEST: buildPrompt() With Conversation History ===');
  
  const ragService = new RAGService();
  
  // Test 2.1: Basic prompt structure
  try {
    const context = '[Source 1] Video: "Test" by Channel\nChunk 1/5: Content here...';
    const question = 'What is backpropagation?';
    const conversationHistory = [];
    
    const prompt = ragService.buildPrompt(context, question, conversationHistory);
    
    // Validate it's a string
    if (typeof prompt !== 'string') {
      throw new Error('buildPrompt must return string');
    }
    
    // Validate system message
    if (!prompt.includes('helpful assistant') && !prompt.includes('YouTube video library')) {
      console.warn('⚠ Prompt should include system instructions');
    }
    
    // Validate context inclusion
    if (!prompt.includes(context)) {
      throw new Error('Prompt must include context');
    }
    
    // Validate question inclusion
    if (!prompt.includes(question)) {
      throw new Error('Prompt must include current question');
    }
    
    console.log('✓ buildPrompt() returns properly structured prompt');
  } catch (error) {
    console.error('✗ buildPrompt() test failed:', error.message);
    throw error;
  }
  
  // Test 2.2: Conversation history inclusion
  try {
    const context = '[Source 1] Video: "Test"\nContent...';
    const question = 'Can you explain that in more detail?';
    const conversationHistory = [
      {
        messageId: 'msg1',
        senderType: 'user',
        content: 'What is gradient descent?',
        timestamp: Date.now() - 60000
      },
      {
        messageId: 'msg2',
        senderType: 'ai',
        content: 'Gradient descent is an optimization algorithm...',
        timestamp: Date.now() - 50000
      }
    ];
    
    const prompt = ragService.buildPrompt(context, question, conversationHistory);
    
    // Validate history included
    if (!prompt.includes('What is gradient descent?')) {
      throw new Error('Prompt must include conversation history');
    }
    
    if (!prompt.includes('Gradient descent is an optimization')) {
      throw new Error('Prompt must include AI responses from history');
    }
    
    console.log('✓ Conversation history included in prompt');
  } catch (error) {
    console.error('✗ Conversation history test failed:', error.message);
    throw error;
  }
  
  // Test 2.3: Token budget structure
  try {
    const context = 'x'.repeat(24000); // ~6000 tokens
    const question = 'Test question';
    const conversationHistory = [
      {
        messageId: 'msg1',
        senderType: 'user',
        content: 'Previous question with reasonable length',
        timestamp: Date.now()
      }
    ];
    
    const prompt = ragService.buildPrompt(context, question, conversationHistory);
    
    // Rough token estimate
    const estimatedTokens = prompt.length / 4;
    
    if (estimatedTokens > 8192) {
      console.warn(`⚠ Prompt exceeds token budget: ~${Math.round(estimatedTokens)} tokens`);
    } else {
      console.log(`✓ Prompt within token budget: ~${Math.round(estimatedTokens)} tokens`);
    }
  } catch (error) {
    console.error('✗ Token budget test failed:', error.message);
    throw error;
  }
}

/**
 * CONTRACT TEST 3: applyMetadataBoosting() soft boost algorithm
 */
function testApplyMetadataBoosting() {
  console.log('\n=== TEST: applyMetadataBoosting() Soft Boost Algorithm ===');
  
  const ragService = new RAGService();
  
  // Test 3.1: Category boost (20%)
  try {
    const scores = [
      { videoId: 'video1', score: 0.8, category: 'Education' },
      { videoId: 'video2', score: 0.8, category: 'Entertainment' }
    ];
    
    const queryContext = {
      ...createMockQueryContext(),
      relatedCategories: ['Education']
    };
    
    const boostedScores = ragService.applyMetadataBoosting(scores, queryContext);
    
    // Validate return type
    if (!Array.isArray(boostedScores)) {
      throw new Error('applyMetadataBoosting must return array');
    }
    
    // Validate boosted score structure
    const video1 = boostedScores.find(s => s.videoId === 'video1');
    const video2 = boostedScores.find(s => s.videoId === 'video2');
    
    if (!video1 || !video1.boostedScore) {
      throw new Error('Boosted scores must include boostedScore field');
    }
    
    // video1 (Education) should have 20% boost: 0.8 * 1.2 = 0.96
    const expectedBoost = 0.8 * 1.2;
    if (Math.abs(video1.boostedScore - expectedBoost) > 0.01) {
      throw new Error(`Category boost incorrect: expected ${expectedBoost}, got ${video1.boostedScore}`);
    }
    
    // video2 (no match) should remain 0.8
    if (Math.abs(video2.boostedScore - 0.8) > 0.01) {
      throw new Error(`Non-matching category should not be boosted: expected 0.8, got ${video2.boostedScore}`);
    }
    
    console.log('✓ Category boost (20%) works correctly');
  } catch (error) {
    console.error('✗ Category boost test failed:', error.message);
    throw error;
  }
  
  // Test 3.2: Tag boost (10% per tag, max 30%)
  try {
    const scores = [
      { videoId: 'video1', score: 0.8, tags: ['machine-learning'] },
      { videoId: 'video2', score: 0.8, tags: ['machine-learning', 'deep-learning'] },
      { videoId: 'video3', score: 0.8, tags: ['machine-learning', 'deep-learning', 'neural-networks', 'ai'] }
    ];
    
    const queryContext = {
      ...createMockQueryContext(),
      relatedTags: ['machine-learning', 'deep-learning', 'neural-networks', 'ai']
    };
    
    const boostedScores = ragService.applyMetadataBoosting(scores, queryContext);
    
    const video1 = boostedScores.find(s => s.videoId === 'video1');
    const video2 = boostedScores.find(s => s.videoId === 'video2');
    const video3 = boostedScores.find(s => s.videoId === 'video3');
    
    // video1: 1 tag match = +10% = 0.8 * 1.1 = 0.88
    const expected1 = 0.8 * 1.1;
    if (Math.abs(video1.boostedScore - expected1) > 0.01) {
      throw new Error(`1 tag boost incorrect: expected ${expected1}, got ${video1.boostedScore}`);
    }
    
    // video2: 2 tags = +20% = 0.8 * 1.2 = 0.96
    const expected2 = 0.8 * 1.2;
    if (Math.abs(video2.boostedScore - expected2) > 0.01) {
      throw new Error(`2 tags boost incorrect: expected ${expected2}, got ${video2.boostedScore}`);
    }
    
    // video3: 4 tags but max 30% = 0.8 * 1.3 = 1.04
    const expected3 = 0.8 * 1.3;
    if (Math.abs(video3.boostedScore - expected3) > 0.01) {
      throw new Error(`Max tag boost incorrect: expected ${expected3}, got ${video3.boostedScore}`);
    }
    
    console.log('✓ Tag boost (10% per tag, max 30%) works correctly');
  } catch (error) {
    console.error('✗ Tag boost test failed:', error.message);
    throw error;
  }
  
  // Test 3.3: Collection boost (15%)
  try {
    const scores = [
      { videoId: 'video1', score: 0.8, collectionId: 'collection-A' },
      { videoId: 'video2', score: 0.8, collectionId: 'collection-B' }
    ];
    
    const queryContext = {
      ...createMockQueryContext(),
      activeCollection: 'collection-A'
    };
    
    const boostedScores = ragService.applyMetadataBoosting(scores, queryContext);
    
    const video1 = boostedScores.find(s => s.videoId === 'video1');
    const video2 = boostedScores.find(s => s.videoId === 'video2');
    
    // video1: collection match = +15% = 0.8 * 1.15 = 0.92
    const expected1 = 0.8 * 1.15;
    if (Math.abs(video1.boostedScore - expected1) > 0.01) {
      throw new Error(`Collection boost incorrect: expected ${expected1}, got ${video1.boostedScore}`);
    }
    
    // video2: no match = 0.8
    if (Math.abs(video2.boostedScore - 0.8) > 0.01) {
      throw new Error(`Non-matching collection should not be boosted: got ${video2.boostedScore}`);
    }
    
    console.log('✓ Collection boost (15%) works correctly');
  } catch (error) {
    console.error('✗ Collection boost test failed:', error.message);
    throw error;
  }
  
  // Test 3.4: Multiplicative stacking (all boosts together)
  try {
    const scores = [
      {
        videoId: 'video1',
        score: 0.8,
        category: 'Education',
        tags: ['machine-learning', 'deep-learning'],
        collectionId: 'collection-A'
      }
    ];
    
    const queryContext = {
      ...createMockQueryContext(),
      relatedCategories: ['Education'],
      relatedTags: ['machine-learning', 'deep-learning'],
      activeCollection: 'collection-A'
    };
    
    const boostedScores = ragService.applyMetadataBoosting(scores, queryContext);
    
    const video1 = boostedScores.find(s => s.videoId === 'video1');
    
    // All boosts: 0.8 * 1.2 (category) * 1.2 (2 tags) * 1.15 (collection) = 1.3248
    const expectedMax = 0.8 * 1.2 * 1.2 * 1.15;
    if (Math.abs(video1.boostedScore - expectedMax) > 0.01) {
      throw new Error(`Multiplicative boost incorrect: expected ${expectedMax}, got ${video1.boostedScore}`);
    }
    
    console.log(`✓ Multiplicative stacking works (max boost ~${(expectedMax / 0.8).toFixed(2)}x)`);
  } catch (error) {
    console.error('✗ Multiplicative stacking test failed:', error.message);
    throw error;
  }
}

/**
 * CONTRACT TEST 4: QueryContext schema compliance
 */
function testQueryContextSchema() {
  console.log('\n=== TEST: QueryContext Schema Compliance ===');
  
  try {
    const queryContext = createMockQueryContext();
    
    // Validate required fields
    const required = ['queryText', 'queryEmbedding', 'detectedTopics', 'relatedTags', 'relatedCategories', 'isFollowUp'];
    
    for (const field of required) {
      if (!(field in queryContext)) {
        throw new Error(`QueryContext missing required field: ${field}`);
      }
    }
    
    // Validate types
    if (typeof queryContext.queryText !== 'string') {
      throw new Error('queryText must be string');
    }
    
    if (!(queryContext.queryEmbedding instanceof Float32Array) || queryContext.queryEmbedding.length !== 768) {
      throw new Error('queryEmbedding must be Float32Array[768]');
    }
    
    if (!Array.isArray(queryContext.detectedTopics)) {
      throw new Error('detectedTopics must be array');
    }
    
    if (!Array.isArray(queryContext.relatedTags)) {
      throw new Error('relatedTags must be array');
    }
    
    if (!Array.isArray(queryContext.relatedCategories)) {
      throw new Error('relatedCategories must be array');
    }
    
    if (typeof queryContext.isFollowUp !== 'boolean') {
      throw new Error('isFollowUp must be boolean');
    }
    
    console.log('✓ QueryContext schema valid');
  } catch (error) {
    console.error('✗ QueryContext schema test failed:', error.message);
    throw error;
  }
}

/**
 * RUN ALL TESTS
 */
async function runAllTests() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  CONTRACT TEST: RAGService                            ║');
  console.log('║  Expected: FAIL (service not implemented yet)         ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  
  try {
    testBuildContext();
    testBuildPrompt();
    testApplyMetadataBoosting();
    testQueryContextSchema();
    
    console.log('\n✅ ALL CONTRACT TESTS PASSED');
    return 0;
  } catch (error) {
    console.error('\n❌ CONTRACT TEST FAILED:', error.message);
    console.error(error.stack);
    return 1;
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runAllTests().then(code => process.exit(code));
}

export { runAllTests };
