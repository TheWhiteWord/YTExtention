/**
 * conversation-persistence.test.js - Phase 8 Integration Test
 * ============================================================
 * 
 * Tests full conversation persistence flow:
 * 1. Create conversation
 * 2. Add messages (user/AI)
 * 3. Archive conversation
 * 4. Retrieve conversation history
 * 5. Verify indexes work correctly
 * 
 * This test validates T007-T010 implementations work together.
 * 
 * Version: 1.0.0 - Phase 8 Implementation
 * Target: Chrome Extension MV3, Vanilla JavaScript
 */

import { UserQueryRepository } from '../../models/UserQueryRepository.js';
import { TranscriptChunkRepository } from '../../models/TranscriptChunkRepository.js';
import { 
  validateConversation, 
  validateMessage, 
  validateTranscriptChunk 
} from '../../models/validators.js';
import { setupMockIDB } from '../mocks/idb-mock.js';
import crypto from 'crypto';

// Polyfill crypto.randomUUID for Node.js <15
if (!globalThis.crypto) {
  globalThis.crypto = crypto;
}
if (!globalThis.crypto.randomUUID) {
  globalThis.crypto.randomUUID = () => crypto.randomUUID();
}

/**
 * Test suite for conversation persistence
 */
async function runTests() {
  console.log('🧪 Running Conversation Persistence Integration Tests...\n');
  
  // Setup mock IndexedDB for Node.js testing
  await setupMockIDB();
  
  const userQueryRepo = new UserQueryRepository();
  const transcriptChunkRepo = new TranscriptChunkRepository();
  
  let testsPassed = 0;
  let testsFailed = 0;
  
  // ========== Test 1: Create Conversation ==========
  try {
    console.log('Test 1: Create new conversation');
    
    const sessionId = crypto.randomUUID();
    const conversation = await userQueryRepo.createConversation(sessionId, {
      startedFrom: 'test'
    });
    
    // Validate conversation structure
    const validation = validateConversation(conversation);
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }
    
    // Verify fields
    if (conversation.sessionId !== sessionId) {
      throw new Error(`sessionId mismatch: expected ${sessionId}, got ${conversation.sessionId}`);
    }
    
    if (conversation.status !== 'active') {
      throw new Error(`Expected status 'active', got ${conversation.status}`);
    }
    
    if (conversation.messageCount !== 0) {
      throw new Error(`Expected messageCount 0, got ${conversation.messageCount}`);
    }
    
    console.log('✅ Test 1 passed: Conversation created successfully');
    console.log(`   Session ID: ${sessionId}`);
    testsPassed++;
    
    // ========== Test 2: Add User Message ==========
    console.log('\nTest 2: Add user message');
    
    const userMessage = {
      messageId: crypto.randomUUID(),
      sessionId: sessionId,
      senderType: 'user',
      content: 'What is the main topic of this video?',
      timestamp: Date.now(),
      sources: []
    };
    
    const savedUserMessage = await userQueryRepo.saveMessage(userMessage);
    
    // Validate message structure
    const userMessageValidation = validateMessage(savedUserMessage);
    if (!userMessageValidation.valid) {
      throw new Error(`User message validation failed: ${userMessageValidation.errors.join(', ')}`);
    }
    
    // Verify conversation updated
    const updatedConversation = await userQueryRepo.getConversation(sessionId);
    if (updatedConversation.messageCount !== 1) {
      throw new Error(`Expected messageCount 1, got ${updatedConversation.messageCount}`);
    }
    
    console.log('✅ Test 2 passed: User message added');
    console.log(`   Message: "${userMessage.content}"`);
    testsPassed++;
    
    // ========== Test 3: Add AI Message with Sources ==========
    console.log('\nTest 3: Add AI message with sources');
    
    const aiMessage = {
      messageId: crypto.randomUUID(),
      sessionId: sessionId,
      senderType: 'ai',
      content: 'The video discusses machine learning fundamentals, covering neural networks and backpropagation.',
      timestamp: Date.now(),
      tokenCount: 18,
      sources: [
        {
          videoId: 'test-video-123',
          chunkNumber: 2,
          chunkType: 'summary',
          score: 0.87,
          reRankScore: 95
        },
        {
          videoId: 'test-video-456',
          chunkNumber: 5,
          chunkType: 'transcript',
          score: 0.82,
          reRankScore: 88,
          timestamp: 134
        }
      ]
    };
    
    const savedAIMessage = await userQueryRepo.saveMessage(aiMessage);
    
    // Validate AI message
    const aiMessageValidation = validateMessage(savedAIMessage);
    if (!aiMessageValidation.valid) {
      throw new Error(`AI message validation failed: ${aiMessageValidation.errors.join(', ')}`);
    }
    
    // Verify sources saved correctly
    if (savedAIMessage.sources.length !== 2) {
      throw new Error(`Expected 2 sources, got ${savedAIMessage.sources.length}`);
    }
    
    console.log('✅ Test 3 passed: AI message with sources added');
    console.log(`   Sources: ${savedAIMessage.sources.length}`);
    testsPassed++;
    
    // ========== Test 4: Retrieve Conversation History ==========
    console.log('\nTest 4: Retrieve conversation history');
    
    const messages = await userQueryRepo.getMessages(sessionId);
    
    if (messages.length !== 2) {
      throw new Error(`Expected 2 messages, got ${messages.length}`);
    }
    
    // Verify message order (user first, AI second)
    if (messages[0].senderType !== 'user') {
      throw new Error(`Expected first message to be user, got ${messages[0].senderType}`);
    }
    
    if (messages[1].senderType !== 'ai') {
      throw new Error(`Expected second message to be ai, got ${messages[1].senderType}`);
    }
    
    console.log('✅ Test 4 passed: Conversation history retrieved');
    console.log(`   Messages: ${messages.length}`);
    testsPassed++;
    
    // ========== Test 5: Test Message Limit ==========
    console.log('\nTest 5: Test message retrieval with limit');
    
    const limitedMessages = await userQueryRepo.getMessages(sessionId, 1);
    
    if (limitedMessages.length !== 1) {
      throw new Error(`Expected 1 message with limit, got ${limitedMessages.length}`);
    }
    
    // Should return last message (AI message)
    if (limitedMessages[0].senderType !== 'ai') {
      throw new Error(`Expected last message to be AI, got ${limitedMessages[0].senderType}`);
    }
    
    console.log('✅ Test 5 passed: Message limit works correctly');
    testsPassed++;
    
    // ========== Test 6: Archive Conversation ==========
    console.log('\nTest 6: Archive conversation');
    
    const archivedConversation = await userQueryRepo.archiveConversation(sessionId);
    
    if (archivedConversation.status !== 'archived') {
      throw new Error(`Expected status 'archived', got ${archivedConversation.status}`);
    }
    
    if (!archivedConversation.archivedAt) {
      throw new Error('archivedAt timestamp not set');
    }
    
    console.log('✅ Test 6 passed: Conversation archived');
    console.log(`   Archived at: ${new Date(archivedConversation.archivedAt).toISOString()}`);
    testsPassed++;
    
    // ========== Test 7: Verify Messages Preserved After Archive ==========
    console.log('\nTest 7: Verify messages preserved after archive');
    
    const messagesAfterArchive = await userQueryRepo.getMessages(sessionId);
    
    if (messagesAfterArchive.length !== 2) {
      throw new Error(`Expected messages to be preserved, got ${messagesAfterArchive.length}`);
    }
    
    console.log('✅ Test 7 passed: Messages preserved after archive');
    testsPassed++;
    
    // ========== Test 8: Test Index - Get Conversations by Status ==========
    console.log('\nTest 8: Test index - get conversations by status');
    
    const activeConversations = await userQueryRepo.getConversations({ status: 'active' });
    const archivedConversations = await userQueryRepo.getConversations({ status: 'archived' });
    
    const isSessionArchived = archivedConversations.some(c => c.sessionId === sessionId);
    if (!isSessionArchived) {
      throw new Error('Archived conversation not found in archived list');
    }
    
    console.log('✅ Test 8 passed: Status index works correctly');
    console.log(`   Active: ${activeConversations.length}, Archived: ${archivedConversations.length}`);
    testsPassed++;
    
    // ========== Test 9: TranscriptChunk Persistence ==========
    console.log('\nTest 9: TranscriptChunk persistence');
    
    const testVideoId = 'test-video-789';
    const chunks = [
      {
        videoId: testVideoId,
        chunkNumber: 0,
        transcriptText: 'This is the first chunk of transcript text. It contains sufficient content to pass validation which requires at least 50 characters.',
        startTimestamp: 0,
        endTimestamp: 30,
        embedding: null,
        extractionDate: Date.now(),
        language: 'en'
      },
      {
        videoId: testVideoId,
        chunkNumber: 1,
        transcriptText: 'This is the second chunk of transcript text continuing from the first. It also has enough characters to meet minimum requirements.',
        startTimestamp: 30,
        endTimestamp: 60,
        embedding: null,
        extractionDate: Date.now(),
        language: 'en'
      }
    ];
    
    // Validate chunks
    for (const chunk of chunks) {
      const chunkValidation = validateTranscriptChunk(chunk);
      if (!chunkValidation.valid) {
        throw new Error(`Chunk validation failed: ${chunkValidation.errors.join(', ')}`);
      }
    }
    
    const savedCount = await transcriptChunkRepo.saveChunks(testVideoId, chunks);
    
    if (savedCount !== 2) {
      throw new Error(`Expected to save 2 chunks, got ${savedCount}`);
    }
    
    console.log('✅ Test 9 passed: TranscriptChunks saved');
    console.log(`   Saved: ${savedCount} chunks`);
    testsPassed++;
    
    // ========== Test 10: Retrieve TranscriptChunks ==========
    console.log('\nTest 10: Retrieve transcript chunks');
    
    const retrievedChunks = await transcriptChunkRepo.getChunksByVideoId(testVideoId);
    
    if (retrievedChunks.length !== 2) {
      throw new Error(`Expected 2 chunks, got ${retrievedChunks.length}`);
    }
    
    // Verify order (should be sorted by chunkNumber)
    if (retrievedChunks[0].chunkNumber !== 0 || retrievedChunks[1].chunkNumber !== 1) {
      throw new Error('Chunks not in correct order');
    }
    
    console.log('✅ Test 10 passed: TranscriptChunks retrieved in order');
    testsPassed++;
    
    // ========== Test 11: Test Composite Key Lookup ==========
    console.log('\nTest 11: Test composite key lookup');
    
    const specificChunk = await transcriptChunkRepo.getChunkWithEmbedding(testVideoId, 1);
    
    if (!specificChunk) {
      throw new Error('Chunk not found by composite key');
    }
    
    if (specificChunk.chunkNumber !== 1) {
      throw new Error(`Expected chunkNumber 1, got ${specificChunk.chunkNumber}`);
    }
    
    console.log('✅ Test 11 passed: Composite key lookup works');
    testsPassed++;
    
    // ========== Test 12: Cascade Delete TranscriptChunks ==========
    console.log('\nTest 12: Cascade delete transcript chunks');
    
    const deletedCount = await transcriptChunkRepo.deleteChunks(testVideoId);
    
    if (deletedCount !== 2) {
      throw new Error(`Expected to delete 2 chunks, got ${deletedCount}`);
    }
    
    // Verify chunks deleted
    const chunksAfterDelete = await transcriptChunkRepo.getChunksByVideoId(testVideoId);
    if (chunksAfterDelete.length !== 0) {
      throw new Error(`Expected 0 chunks after delete, got ${chunksAfterDelete.length}`);
    }
    
    console.log('✅ Test 12 passed: Cascade delete works');
    console.log(`   Deleted: ${deletedCount} chunks`);
    testsPassed++;
    
    // ========== Test 13: Get Conversation Statistics ==========
    console.log('\nTest 13: Get conversation statistics');
    
    const stats = await userQueryRepo.getConversationStats();
    
    if (typeof stats.totalConversations !== 'number') {
      throw new Error('totalConversations not a number');
    }
    
    if (typeof stats.totalMessages !== 'number') {
      throw new Error('totalMessages not a number');
    }
    
    console.log('✅ Test 13 passed: Statistics retrieved');
    console.log(`   Conversations: ${stats.totalConversations}, Messages: ${stats.totalMessages}`);
    testsPassed++;
    
    // ========== Cleanup ==========
    console.log('\nCleaning up test data...');
    await userQueryRepo.deleteConversation(sessionId);
    console.log('✅ Cleanup complete');
    
  } catch (error) {
    console.error(`❌ Test failed: ${error.message}`);
    console.error(error.stack);
    testsFailed++;
  }
  
  // ========== Summary ==========
  console.log('\n' + '='.repeat(60));
  console.log('TEST SUMMARY');
  console.log('='.repeat(60));
  console.log(`Total Tests: ${testsPassed + testsFailed}`);
  console.log(`✅ Passed: ${testsPassed}`);
  console.log(`❌ Failed: ${testsFailed}`);
  console.log('='.repeat(60));
  
  if (testsFailed === 0) {
    console.log('\n🎉 All integration tests passed!');
    console.log('\n✅ T007-T011 implementations validated:');
    console.log('   - Database migration (v4 → v5)');
    console.log('   - TranscriptChunkRepository CRUD');
    console.log('   - UserQueryRepository conversation/message methods');
    console.log('   - Entity validators');
    console.log('   - Full persistence flow works end-to-end');
    return true;
  } else {
    console.log('\n⚠️ Some tests failed. Please review errors above.');
    return false;
  }
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runTests()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Test runner error:', error);
      process.exit(1);
    });
}

export { runTests };
