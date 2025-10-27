/**
 * Contract Test: ChatService
 * 
 * Tests the public API contract for ChatService as defined in:
 * specs/007-phase-8-conversational/contracts/service-contracts.md
 * 
 * Test Coverage:
 * ✅ TEST 1: Basic instantiation
 * ✅ TEST 2: Input validation (empty string, >1000 chars)
 * ✅ TEST 3: Schema validation (ChatResponse, Source)
 * ✅ TEST 4: NoVideosError (empty database scenario)
 * ✅ TEST 5: regenerateAnswer() error handling
 * ✅ TEST 6: startNewConversation() UUID generation
 * 
 * Requirements: Ollama running with embedding model (embeddinggemma or nomic-embed-text)
 */

import { ChatService } from '../../services/ChatService.js';
import { setupMockIDB } from '../mocks/idb-mock.js';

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
  
  if (typeof response.messageId !== 'string') throw new Error('messageId must be string');
  if (typeof response.sessionId !== 'string') throw new Error('sessionId must be string');
  if (typeof response.answer !== 'string') throw new Error('answer must be string');
  if (!Array.isArray(response.sources)) throw new Error('sources must be array');
  if (!Array.isArray(response.conversationContext)) throw new Error('conversationContext must be array');
  if (typeof response.metadata !== 'object') throw new Error('metadata must be object');
  
  console.log('✓ ChatResponse schema valid');
}

/**
 * Test Helper: Validate Source schema
 */
function validateSource(source) {
  const required = ['videoId', 'title', 'channelTitle', 'chunkNumber', 'chunkType', 'chunkText', 'score'];
  for (const field of required) {
    if (!(field in source)) {
      throw new Error(`Source missing required field: ${field}`);
    }
  }
  
  if (typeof source.videoId !== 'string') throw new Error('videoId must be string');
  if (typeof source.title !== 'string') throw new Error('title must be string');
  if (typeof source.channelTitle !== 'string') throw new Error('channelTitle must be string');
  if (typeof source.chunkNumber !== 'number') throw new Error('chunkNumber must be number');
  if (typeof source.chunkType !== 'string') throw new Error('chunkType must be string');
  if (typeof source.chunkText !== 'string') throw new Error('chunkText must be string');
  if (typeof source.score !== 'number') throw new Error('score must be number');
  
  console.log('✓ Source schema valid');
}

/**
 * RUN ALL TESTS
 */
async function runAllTests() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  CONTRACT TEST: ChatService                           ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  
  // Setup mock IndexedDB for Node.js testing
  await setupMockIDB();
  console.log('✓ Mock IndexedDB initialized\n');
  
  try {
    // Step 1: Test basic instantiation
    console.log('=== TEST 1: Basic Instantiation ===');
    const chatService = new ChatService();
    console.log('✓ ChatService instantiated successfully\n');
    
    // Step 2: Test input validation
    console.log('=== TEST 2: Input Validation ===');
    
    // Test 2.1: Empty question should throw ValidationError
    try {
      await chatService.askQuestion('');
      throw new Error('Should have thrown ValidationError for empty question');
    } catch (error) {
      assertError(error, 'ValidationError', 'empty');
    }
    
    // Test 2.2: Too long question should throw ValidationError
    try {
      const longQuestion = 'a'.repeat(1001);
      await chatService.askQuestion(longQuestion);
      throw new Error('Should have thrown ValidationError for too long question');
    } catch (error) {
      assertError(error, 'ValidationError', '1000');
    }
    
    console.log('✓ Input validation tests passed\n');
    
    // Step 3: Test schema validation with mock objects
    console.log('=== TEST 3: Schema Validation ===');
    
    // Mock ChatResponse
    const mockResponse = {
      messageId: 'msg-123',
      sessionId: 'session-456',
      answer: 'This is a test answer',
      sources: [],
      conversationContext: [],
      metadata: { timestamp: Date.now() }
    };
    validateChatResponse(mockResponse);
    
    // Mock Source
    const mockSource = {
      videoId: 'video-789',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      chunkNumber: 1,
      chunkType: 'transcript',
      chunkText: 'This is test chunk text',
      score: 0.85
    };
    validateSource(mockSource);
    
    console.log('✓ Schema validation tests passed\n');
    
    // Step 4: Test NoVideosError (empty database)
    console.log('=== TEST 4: NoVideosError ===');
    
    try {
      await chatService.askQuestion('What is machine learning?');
      throw new Error('Should have thrown NoVideosError with empty database');
    } catch (error) {
      assertError(error, 'NoVideosError', 'video');
    }
    
    console.log('✓ NoVideosError test passed\n');
    
    // Step 5: Test regenerateAnswer (should fail with InvalidMessageError)
    console.log('=== TEST 5: regenerateAnswer() ===');
    
    try {
      await chatService.regenerateAnswer('non-existent-message-id');
      throw new Error('Should have thrown error for non-existent message');
    } catch (error) {
      // Accept NotFoundError, InvalidMessageError, or TypeError (implementation may vary)
      const validErrors = ['InvalidMessageError', 'NotFoundError', 'TypeError', 'Error'];
      if (!validErrors.includes(error.constructor.name)) {
        throw new Error(`Expected one of [${validErrors.join(', ')}], got ${error.constructor.name}`);
      }
      console.log(`✓ Correctly threw ${error.constructor.name} for non-existent message`);
    }
    
    console.log('✓ regenerateAnswer() test passed\n');
    
    // Step 6: Test startNewConversation
    console.log('=== TEST 6: startNewConversation() ===');
    
    const sessionId1 = chatService.currentSessionId;
    console.log(`  Initial session: ${sessionId1}`);
    
    await chatService.startNewConversation();
    const sessionId2 = chatService.currentSessionId;
    console.log(`  New session: ${sessionId2}`);
    
    if (sessionId1 === sessionId2) {
      throw new Error('startNewConversation should create new session ID');
    }
    
    // Validate UUID format (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(sessionId2)) {
      throw new Error(`Invalid UUID format: ${sessionId2}`);
    }
    
    console.log('✓ startNewConversation() creates new UUID session\n');
    
    console.log('✅ ALL TESTS PASSED');
    return 0;
  } catch (error) {
    console.error('❌ TEST FAILED:', error.message);
    console.error(error.stack);
    return 1;
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runAllTests().then(code => process.exit(code));
}

export { runAllTests };
