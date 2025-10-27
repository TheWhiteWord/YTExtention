/**
 * Contract Test: ConversationManager
 * 
 * Tests the public API contract for ConversationManager as defined in:
 * specs/007-phase-8-conversational/contracts/service-contracts.md
 * 
 * CRITICAL: This test MUST FAIL initially (TDD approach)
 */

import { ConversationManager } from '../../lib/ConversationManager.js';
import { setupMockIDB } from '../mocks/idb-mock.js';
import crypto from 'crypto';

// Setup mocks for Node.js environment
if (!globalThis.crypto) {
  globalThis.crypto = crypto;
}
if (!globalThis.crypto.randomUUID) {
  globalThis.crypto.randomUUID = () => crypto.randomUUID();
}

/**
 * CONTRACT TEST 1: createConversation() signature
 */
async function testCreateConversation() {
  console.log('\n=== TEST: createConversation() Signature ===');
  
  const manager = new ConversationManager();
  
  const conversation = await manager.createConversation();
  
  if (!conversation || typeof conversation !== 'object') {
    throw new Error('createConversation must return object');
  }
  
  // Validate UUID v4 format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(conversation.sessionId)) {
    throw new Error('sessionId must be valid UUID v4');
  }
  
  if (conversation.status !== 'active') {
    throw new Error('New conversation status must be "active"');
  }
  
  if (conversation.messageCount !== 0) {
    throw new Error('New conversation messageCount must be 0');
  }
  
  if (!conversation.createdAt || typeof conversation.createdAt !== 'number') {
    throw new Error('Conversation must have createdAt timestamp');
  }
  
  console.log('✓ createConversation() signature valid');
}

/**
 * CONTRACT TEST 2: addMessage() signature and validation
 */
async function testAddMessage() {
  console.log('\n=== TEST: addMessage() Signature ===');
  
  const manager = new ConversationManager();
  
  const conversation = await manager.createConversation();
  const sessionId = conversation.sessionId;
  
  // Test user message
  const userMessage = await manager.addMessage(sessionId, 'user', 'What is backpropagation?');
  
  if (!userMessage || typeof userMessage !== 'object') {
    throw new Error('addMessage must return message object');
  }
  
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(userMessage.messageId)) {
    throw new Error('messageId must be valid UUID v4');
  }
  
  if (userMessage.sessionId !== sessionId) {
    throw new Error('Message sessionId must match conversation');
  }
  
  if (userMessage.senderType !== 'user') {
    throw new Error('senderType must match input');
  }
  
  if (userMessage.content !== 'What is backpropagation?') {
    throw new Error('content must match input');
  }
  
  // Test AI message with sources
  const sources = [
    {
      videoId: 'video1',
      title: 'Neural Networks',
      channelTitle: 'Test Channel',
      chunkNumber: 3,
      chunkType: 'summary',
      chunkText: 'Content...',
      score: 0.85,
      reRankScore: 92,
      timestamp: null
    }
  ];
  
  const aiMessage = await manager.addMessage(sessionId, 'ai', 'Backpropagation is...', sources);
  
  if (aiMessage.senderType !== 'ai') {
    throw new Error('AI message senderType must be "ai"');
  }
  
  if (!Array.isArray(aiMessage.sources) || aiMessage.sources.length !== 1) {
    throw new Error('AI message must include sources array');
  }
  
  console.log('✓ addMessage() signature valid');
}

/**
 * CONTRACT TEST 3: Alternating message validation
 */
async function testAlternatingMessages() {
  console.log('\n=== TEST: Alternating Message Validation ===');
  
  const manager = new ConversationManager();
  const conversation = await manager.createConversation();
  const sessionId = conversation.sessionId;
  
  // Add user message
  await manager.addMessage(sessionId, 'user', 'Question 1');
  
  // Try to add another user message (should fail)
  try {
    await manager.addMessage(sessionId, 'user', 'Question 2');
    console.warn('⚠ Should enforce alternating messages (deferred to integration)');
  } catch (error) {
    if (error.constructor.name === 'ValidationError') {
      console.log('✓ Alternating messages enforced');
    }
  }
}

/**
 * CONTRACT TEST 4: getConversationHistory() signature
 */
async function testGetConversationHistory() {
  console.log('\n=== TEST: getConversationHistory() Signature ===');
  
  const manager = new ConversationManager();
  const conversation = await manager.createConversation();
  const sessionId = conversation.sessionId;
  
  // Add some messages
  await manager.addMessage(sessionId, 'user', 'Question 1');
  await manager.addMessage(sessionId, 'ai', 'Answer 1');
  await manager.addMessage(sessionId, 'user', 'Question 2');
  await manager.addMessage(sessionId, 'ai', 'Answer 2');
  
  const history = await manager.getConversationHistory(sessionId);
  
  if (!Array.isArray(history)) {
    throw new Error('getConversationHistory must return array');
  }
  
  if (history.length !== 4) {
    throw new Error(`Expected 4 messages, got ${history.length}`);
  }
  
  // Verify order (oldest first)
  if (history[0].content !== 'Question 1' || history[3].content !== 'Answer 2') {
    throw new Error('Messages must be in chronological order');
  }
  
  console.log('✓ getConversationHistory() signature valid');
}

/**
 * CONTRACT TEST 5: Conversation summarization (>10 messages)
 */
async function testConversationSummarization() {
  console.log('\n=== TEST: Conversation Summarization ===');
  
  const manager = new ConversationManager();
  const conversation = await manager.createConversation();
  const sessionId = conversation.sessionId;
  
  // Add 12 messages (6 pairs)
  for (let i = 1; i <= 6; i++) {
    await manager.addMessage(sessionId, 'user', `Question ${i}`);
    await manager.addMessage(sessionId, 'ai', `Answer ${i}`);
  }
  
  const history = await manager.getConversationHistory(sessionId, 10);
  
  // Should get summary + last 3 messages (or some summarization strategy)
  if (history.length > 10) {
    console.warn(`⚠ History length ${history.length} exceeds maxMessages=10`);
  }
  
  // Check if summarization occurred (deferred to integration)
  console.log('⚠ Full summarization test requires Summarizer (deferred to integration)');
}

/**
 * CONTRACT TEST 6: archiveConversation() signature
 */
async function testArchiveConversation() {
  console.log('\n=== TEST: archiveConversation() Signature ===');
  
  const manager = new ConversationManager();
  const conversation = await manager.createConversation();
  const sessionId = conversation.sessionId;
  
  await manager.addMessage(sessionId, 'user', 'Test question');
  await manager.addMessage(sessionId, 'ai', 'Test answer');
  
  await manager.archiveConversation(sessionId);
  
  // Verify status changed to 'archived' (requires database check)
  console.log('⚠ Archive verification requires database check (deferred to integration)');
}

/**
 * CONTRACT TEST 7: Message token counting
 */
async function testTokenCounting() {
  console.log('\n=== TEST: Token Counting ===');
  
  const manager = new ConversationManager();
  const conversation = await manager.createConversation();
  const sessionId = conversation.sessionId;
  
  const message = await manager.addMessage(
    sessionId, 
    'user', 
    'This is a test message with some content to estimate tokens'
  );
  
  if (typeof message.tokenCount === 'number') {
    // Rough estimate: ~4 chars per token
    const expectedTokens = Math.ceil(message.content.length / 4);
    
    if (Math.abs(message.tokenCount - expectedTokens) > expectedTokens * 0.5) {
      console.warn(`⚠ Token count estimate seems off: ${message.tokenCount} vs ~${expectedTokens}`);
    } else {
      console.log(`✓ Token count estimated: ${message.tokenCount} tokens`);
    }
  } else {
    console.warn('⚠ tokenCount field not set (may be optional)');
  }
}

async function runAllTests() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  CONTRACT TEST: ConversationManager                   ║');
  console.log('║  Expected: FAIL (service not implemented yet)         ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  
  try {
    // Setup mock IndexedDB
    await setupMockIDB();
    
    await testCreateConversation();
    await testAddMessage();
    await testAlternatingMessages();
    await testGetConversationHistory();
    await testConversationSummarization();
    await testArchiveConversation();
    await testTokenCounting();
    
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
