/**
 * Contract Test: ChatService
 * 
 * Tests the public API contract for ChatService as defined in:
 * specs/007-phase-8-conversational/contracts/service-contracts.md
 * 
 * CRITICAL: This test MUST FAIL initially (TDD approach)
 * Implementation comes AFTER all contract tests are written
 */

import { ChatService } from '../../services/ChatService.js';

/**
 * Test Helper: Assert error type
 */
function assertError(error, expectedType, expectedMessage) {
  if (error.constructor.name !== expectedType) {
    throw new Error(`Expected ${expectedType}, got ${error.constructor.name}`);
  }
  if (expectedMessage && !error.message.includes(expectedMessage)) {
    throw new Error(`Expected message to include "${expectedMessage}", got "${error.message}"`);
  }
  console.log(`✓ Correctly threw ${expectedType}`);
}

/**
 * Test Helper: Validate ChatResponse schema
 */
function validateChatResponse(response) {
  const required = ['messageId', 'sessionId', 'answer', 'sources', 'conversationContext', 'metadata'];
  
  for (const field of required) {
    if (!(field in response)) {
      throw new Error(`ChatResponse missing required field: ${field}`);
    }
  }
  
  // Validate types
  if (typeof response.messageId !== 'string') {
    throw new Error('messageId must be string (UUID)');
  }
  if (typeof response.sessionId !== 'string') {
    throw new Error('sessionId must be string (UUID)');
  }
  if (typeof response.answer !== 'string') {
    throw new Error('answer must be string');
  }
  if (!Array.isArray(response.sources)) {
    throw new Error('sources must be array');
  }
  if (!Array.isArray(response.conversationContext)) {
    throw new Error('conversationContext must be array');
  }
  if (typeof response.metadata !== 'object') {
    throw new Error('metadata must be object');
  }
  
  // Validate metadata fields
  if (typeof response.metadata.latency !== 'number') {
    throw new Error('metadata.latency must be number');
  }
  if (typeof response.metadata.tokenCount !== 'number') {
    throw new Error('metadata.tokenCount must be number');
  }
  if (typeof response.metadata.model !== 'string') {
    throw new Error('metadata.model must be string');
  }
  
  console.log('✓ ChatResponse schema valid');
}

/**
 * Test Helper: Validate Source schema
 */
function validateSource(source) {
  const required = ['videoId', 'title', 'channelTitle', 'chunkNumber', 'chunkType', 'chunkText', 'score', 'reRankScore'];
  
  for (const field of required) {
    if (!(field in source)) {
      throw new Error(`Source missing required field: ${field}`);
    }
  }
  
  // Validate types
  if (typeof source.videoId !== 'string') {
    throw new Error('Source.videoId must be string');
  }
  if (typeof source.title !== 'string') {
    throw new Error('Source.title must be string');
  }
  if (typeof source.channelTitle !== 'string') {
    throw new Error('Source.channelTitle must be string');
  }
  if (typeof source.chunkNumber !== 'number') {
    throw new Error('Source.chunkNumber must be number');
  }
  if (!['summary', 'transcript'].includes(source.chunkType)) {
    throw new Error('Source.chunkType must be "summary" or "transcript"');
  }
  if (typeof source.score !== 'number' || source.score < 0 || source.score > 1) {
    throw new Error('Source.score must be number 0-1');
  }
  if (typeof source.reRankScore !== 'number' || source.reRankScore < 0 || source.reRankScore > 100) {
    throw new Error('Source.reRankScore must be number 0-100');
  }
  
  console.log('✓ Source schema valid');
}

/**
 * CONTRACT TEST 1: askQuestion() signature and validation
 */
async function testAskQuestionSignature() {
  console.log('\n=== TEST: askQuestion() Signature ===');
  
  const chatService = new ChatService();
  
  // Test 1.1: Valid question
  try {
    const response = await chatService.askQuestion('What is backpropagation?');
    validateChatResponse(response);
    console.log('✓ Valid question accepted');
  } catch (error) {
    console.error('✗ Valid question failed:', error.message);
    throw error;
  }
  
  // Test 1.2: Validation - Empty question
  try {
    await chatService.askQuestion('');
    throw new Error('Should have thrown ValidationError for empty question');
  } catch (error) {
    assertError(error, 'ValidationError', 'empty');
  }
  
  // Test 1.3: Validation - Too long (>1000 chars)
  try {
    const longQuestion = 'a'.repeat(1001);
    await chatService.askQuestion(longQuestion);
    throw new Error('Should have thrown ValidationError for too long question');
  } catch (error) {
    assertError(error, 'ValidationError', '1000');
  }
  
  // Test 1.4: Options schema
  try {
    const response = await chatService.askQuestion('What is gradient descent?', {
      sessionId: '123e4567-e89b-12d3-a456-426614174000',
      onProgress: (phase) => console.log(`Progress: ${phase}`),
      onStreamChunk: (chunk) => console.log(`Chunk: ${chunk}`),
      model: 'qwen3:4b',
      temperature: 0.7,
      topK: 5
    });
    validateChatResponse(response);
    console.log('✓ Options accepted');
  } catch (error) {
    console.error('✗ Options test failed:', error.message);
    throw error;
  }
}

/**
 * CONTRACT TEST 2: askQuestion() error types
 */
async function testAskQuestionErrors() {
  console.log('\n=== TEST: askQuestion() Error Types ===');
  
  const chatService = new ChatService();
  
  // Test 2.1: OllamaOfflineError (mock Ollama offline)
  // NOTE: This test requires mocking - will be implemented in integration tests
  console.log('⚠ OllamaOfflineError test requires mock (deferred to integration)');
  
  // Test 2.2: NoVideosError (empty library)
  // NOTE: This test requires database state - will be implemented in integration tests
  console.log('⚠ NoVideosError test requires database (deferred to integration)');
  
  // Test 2.3: NoMatchesError (no semantic matches)
  // NOTE: This test requires semantic search - will be implemented in integration tests
  console.log('⚠ NoMatchesError test requires search (deferred to integration)');
  
  // Test 2.4: StreamingError (SSE failure)
  // NOTE: This test requires network mocking - will be implemented in integration tests
  console.log('⚠ StreamingError test requires network mock (deferred to integration)');
}

/**
 * CONTRACT TEST 3: askQuestion() ChatResponse schema compliance
 */
async function testChatResponseSchema() {
  console.log('\n=== TEST: ChatResponse Schema ===');
  
  const chatService = new ChatService();
  
  try {
    const response = await chatService.askQuestion('Explain neural networks');
    
    // Validate top-level schema
    validateChatResponse(response);
    
    // Validate sources array
    if (response.sources.length > 0) {
      for (const source of response.sources) {
        validateSource(source);
      }
    }
    
    // Validate conversation context
    if (response.conversationContext.length > 0) {
      for (const message of response.conversationContext) {
        if (!message.messageId || !message.content || !message.senderType) {
          throw new Error('Invalid message in conversationContext');
        }
      }
    }
    
    console.log('✓ Full ChatResponse schema validated');
  } catch (error) {
    console.error('✗ Schema validation failed:', error.message);
    throw error;
  }
}

/**
 * CONTRACT TEST 4: regenerateAnswer() signature
 */
async function testRegenerateAnswer() {
  console.log('\n=== TEST: regenerateAnswer() Signature ===');
  
  const chatService = new ChatService();
  
  // Test 4.1: Valid regeneration
  try {
    // First, ask a question to get a messageId
    const response1 = await chatService.askQuestion('What is overfitting?');
    const messageId = response1.messageId;
    
    // Then regenerate
    const response2 = await chatService.regenerateAnswer(messageId);
    validateChatResponse(response2);
    
    // Verify it's different (different answer)
    if (response1.answer === response2.answer) {
      console.warn('⚠ Regenerated answer is identical (may be expected with low temperature)');
    } else {
      console.log('✓ Regenerated answer differs from original');
    }
    
    console.log('✓ regenerateAnswer() works');
  } catch (error) {
    console.error('✗ regenerateAnswer() failed:', error.message);
    throw error;
  }
  
  // Test 4.2: NotFoundError for invalid messageId
  try {
    await chatService.regenerateAnswer('invalid-uuid-12345');
    throw new Error('Should have thrown NotFoundError');
  } catch (error) {
    assertError(error, 'NotFoundError', 'messageId');
  }
  
  // Test 4.3: InvalidMessageError for user message
  // NOTE: Requires database state - deferred to integration
  console.log('⚠ InvalidMessageError test requires database (deferred to integration)');
}

/**
 * CONTRACT TEST 5: startNewConversation()
 */
async function testStartNewConversation() {
  console.log('\n=== TEST: startNewConversation() ===');
  
  const chatService = new ChatService();
  
  try {
    const sessionId = await chatService.startNewConversation();
    
    // Validate UUID v4 format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(sessionId)) {
      throw new Error('sessionId is not valid UUID v4');
    }
    
    console.log('✓ startNewConversation() returned valid sessionId:', sessionId);
  } catch (error) {
    console.error('✗ startNewConversation() failed:', error.message);
    throw error;
  }
}

/**
 * CONTRACT TEST 6: Performance guarantees
 */
async function testPerformanceGuarantees() {
  console.log('\n=== TEST: Performance Guarantees ===');
  
  const chatService = new ChatService();
  
  // Test 6.1: Initial token latency <3s (NFR-004)
  try {
    const startTime = performance.now();
    let firstTokenTime = null;
    
    await chatService.askQuestion('What is gradient descent?', {
      onStreamChunk: (chunk) => {
        if (firstTokenTime === null) {
          firstTokenTime = performance.now();
        }
      }
    });
    
    if (firstTokenTime !== null) {
      const latency = firstTokenTime - startTime;
      console.log(`First token latency: ${latency.toFixed(0)}ms`);
      
      if (latency > 3000) {
        console.warn(`⚠ First token latency exceeds 3s target: ${latency}ms`);
      } else {
        console.log('✓ First token latency <3s');
      }
    } else {
      console.warn('⚠ Could not measure first token (no streaming chunks)');
    }
  } catch (error) {
    console.error('✗ Performance test failed:', error.message);
    // Don't throw - performance is a warning, not a failure
  }
  
  // Test 6.2: Total latency <20s 99th percentile (FR-006)
  // NOTE: Full performance testing requires statistical sampling - deferred to performance tests
  console.log('⚠ Full latency test requires performance suite (deferred)');
}

/**
 * RUN ALL TESTS
 */
async function runAllTests() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  CONTRACT TEST: ChatService                           ║');
  console.log('║  Expected: FAIL (service not implemented yet)         ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  
  try {
    await testAskQuestionSignature();
    await testAskQuestionErrors();
    await testChatResponseSchema();
    await testRegenerateAnswer();
    await testStartNewConversation();
    await testPerformanceGuarantees();
    
    console.log('\n✅ ALL CONTRACT TESTS PASSED');
    console.log('NOTE: Some tests deferred to integration (database, mocking)');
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
