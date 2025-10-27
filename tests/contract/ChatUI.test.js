/**
 * Contract Test: ChatUI
 * 
 * Tests the public API contract for ChatUI as defined in:
 * specs/007-phase-8-conversational/contracts/service-contracts.md
 * 
 * CRITICAL: This test MUST FAIL initially (TDD approach)
 */

import { ChatUI } from '../../lib/ChatUI.js';

/**
 * CONTRACT TEST 1: renderUserMessage() DOM structure
 */
function testRenderUserMessage() {
  console.log('\n=== TEST: renderUserMessage() DOM Structure ===');
  
  const chatUI = new ChatUI();
  
  const element = chatUI.renderUserMessage('What is backpropagation?');
  
  if (!(element instanceof HTMLElement)) {
    throw new Error('renderUserMessage must return HTMLElement');
  }
  
  if (!element.classList.contains('message') || !element.classList.contains('user-message')) {
    throw new Error('User message must have "message" and "user-message" classes');
  }
  
  const content = element.querySelector('.message-content');
  if (!content || content.textContent !== 'What is backpropagation?') {
    throw new Error('Message must have .message-content with text');
  }
  
  const timestamp = element.querySelector('.message-timestamp');
  if (!timestamp) {
    throw new Error('Message must have .message-timestamp');
  }
  
  console.log('✓ renderUserMessage() DOM structure valid');
}

/**
 * CONTRACT TEST 2: renderAIMessageStreaming() token appending
 */
function testRenderAIMessageStreaming() {
  console.log('\n=== TEST: renderAIMessageStreaming() Token Appending ===');
  
  const chatUI = new ChatUI();
  
  const controller = chatUI.renderAIMessageStreaming();
  
  if (!controller || typeof controller !== 'object') {
    throw new Error('renderAIMessageStreaming must return controller object');
  }
  
  if (typeof controller.appendChunk !== 'function') {
    throw new Error('Controller must have appendChunk() method');
  }
  
  if (typeof controller.finish !== 'function') {
    throw new Error('Controller must have finish() method');
  }
  
  if (typeof controller.showError !== 'function') {
    throw new Error('Controller must have showError() method');
  }
  
  // Test appending chunks
  controller.appendChunk('Backpropagation ');
  controller.appendChunk('is ');
  controller.appendChunk('a ');
  controller.appendChunk('fundamental ');
  controller.appendChunk('algorithm.');
  
  // Verify content was appended (requires DOM inspection)
  console.log('⚠ Content verification requires DOM (deferred to integration)');
  
  console.log('✓ renderAIMessageStreaming() controller structure valid');
}

/**
 * CONTRACT TEST 3: renderSources() citation cards
 */
function testRenderSources() {
  console.log('\n=== TEST: renderSources() Citation Cards ===');
  
  const chatUI = new ChatUI();
  
  const sources = [
    {
      videoId: 'video1',
      title: 'Neural Networks Explained',
      channelTitle: '3Blue1Brown',
      chunkNumber: 3,
      chunkType: 'summary',
      chunkText: 'Content about backpropagation...',
      score: 0.87,
      reRankScore: 92,
      timestamp: null
    },
    {
      videoId: 'video2',
      title: 'Gradient Descent Tutorial',
      channelTitle: 'StatQuest',
      chunkNumber: 7,
      chunkType: 'transcript',
      chunkText: 'Chain rule derivation...',
      score: 0.82,
      reRankScore: 88,
      timestamp: 154.5
    }
  ];
  
  const element = chatUI.renderSources(sources);
  
  if (!(element instanceof HTMLElement)) {
    throw new Error('renderSources must return HTMLElement');
  }
  
  if (!element.classList.contains('sources-container')) {
    throw new Error('Sources container must have "sources-container" class');
  }
  
  const sourceCards = element.querySelectorAll('.source-card');
  if (sourceCards.length !== 2) {
    throw new Error(`Expected 2 source cards, got ${sourceCards.length}`);
  }
  
  // Validate first source card structure
  const firstCard = sourceCards[0];
  
  const sourceNumber = firstCard.querySelector('.source-number');
  if (!sourceNumber || sourceNumber.textContent !== '1') {
    throw new Error('Source card must have numbered .source-number');
  }
  
  const sourceTitle = firstCard.querySelector('.source-title');
  if (!sourceTitle || !sourceTitle.textContent.includes('Neural Networks')) {
    throw new Error('Source card must have .source-title');
  }
  
  const sourceMeta = firstCard.querySelector('.source-meta');
  if (!sourceMeta) {
    throw new Error('Source card must have .source-meta');
  }
  
  const previewBtn = firstCard.querySelector('.preview-btn');
  if (!previewBtn) {
    throw new Error('Source card must have .preview-btn');
  }
  
  // Validate transcript source includes timestamp
  const secondCard = sourceCards[1];
  const secondMeta = secondCard.querySelector('.source-meta');
  if (!secondMeta.textContent.includes('2:34') && !secondMeta.textContent.includes('154')) {
    console.warn('⚠ Transcript source should include timestamp');
  }
  
  console.log('✓ renderSources() citation cards structure valid');
}

/**
 * CONTRACT TEST 4: showProgressIndicator() 3-phase transitions
 */
function testShowProgressIndicator() {
  console.log('\n=== TEST: showProgressIndicator() 3-Phase Transitions ===');
  
  const chatUI = new ChatUI();
  
  const phases = ['embedding', 'search', 'streaming'];
  const expectedMessages = {
    embedding: '🔍 Searching',
    search: '📚 Finding',
    streaming: '✨ Crafting'
  };
  
  for (const phase of phases) {
    const element = chatUI.showProgressIndicator(phase);
    
    if (!(element instanceof HTMLElement)) {
      throw new Error('showProgressIndicator must return HTMLElement');
    }
    
    // Check for expected emoji/text
    const text = element.textContent;
    if (!text.includes(expectedMessages[phase])) {
      console.warn(`⚠ Phase "${phase}" should include "${expectedMessages[phase]}"`);
    }
  }
  
  // Test hideProgressIndicator
  if (typeof chatUI.hideProgressIndicator !== 'function') {
    throw new Error('ChatUI must have hideProgressIndicator() method');
  }
  
  chatUI.hideProgressIndicator();
  
  console.log('✓ showProgressIndicator() 3-phase transitions valid');
}

/**
 * CONTRACT TEST 5: Message action buttons
 */
function testMessageActions() {
  console.log('\n=== TEST: Message Action Buttons ===');
  
  const chatUI = new ChatUI();
  
  // Render AI message
  const controller = chatUI.renderAIMessageStreaming();
  controller.appendChunk('Test answer content');
  controller.finish([]);
  
  // Verify action buttons exist (requires DOM access)
  console.log('⚠ Action buttons verification requires DOM (deferred to integration)');
  
  // Test copy functionality
  if (typeof chatUI.copyMessage === 'function') {
    console.log('✓ copyMessage() method exists');
  } else {
    console.warn('⚠ copyMessage() method not found');
  }
  
  // Test regenerate functionality  
  if (typeof chatUI.regenerateMessage === 'function') {
    console.log('✓ regenerateMessage() method exists');
  } else {
    console.warn('⚠ regenerateMessage() method not found');
  }
}

/**
 * CONTRACT TEST 6: Scroll behavior
 */
function testScrollBehavior() {
  console.log('\n=== TEST: Scroll Behavior ===');
  
  const chatUI = new ChatUI();
  
  if (typeof chatUI.scrollToBottom !== 'function') {
    throw new Error('ChatUI must have scrollToBottom() method');
  }
  
  // Test auto-scroll on new message
  chatUI.renderUserMessage('Test question');
  chatUI.scrollToBottom();
  
  console.log('✓ scrollToBottom() method exists');
}

/**
 * CONTRACT TEST 7: Error display
 */
function testErrorDisplay() {
  console.log('\n=== TEST: Error Display ===');
  
  const chatUI = new ChatUI();
  
  if (typeof chatUI.showError !== 'function') {
    throw new Error('ChatUI must have showError() method');
  }
  
  const errorTypes = [
    'OllamaOfflineError',
    'NoVideosError',
    'NoMatchesError',
    'StreamingError'
  ];
  
  for (const errorType of errorTypes) {
    const element = chatUI.showError(errorType, 'Test error message');
    
    if (!(element instanceof HTMLElement)) {
      throw new Error('showError must return HTMLElement');
    }
  }
  
  console.log('✓ showError() handles all error types');
}

/**
 * RUN ALL TESTS
 */
function runAllTests() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  CONTRACT TEST: ChatUI                                ║');
  console.log('║  Expected: FAIL (component not implemented yet)       ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  
  try {
    testRenderUserMessage();
    testRenderAIMessageStreaming();
    testRenderSources();
    testShowProgressIndicator();
    testMessageActions();
    testScrollBehavior();
    testErrorDisplay();
    
    console.log('\n✅ ALL CONTRACT TESTS PASSED');
    return 0;
  } catch (error) {
    console.error('\n❌ CONTRACT TEST FAILED:', error.message);
    console.error(error.stack);
    return 1;
  }
}

// Note: These tests require DOM environment (browser or jsdom)
// Running in Node.js will fail due to HTMLElement references
if (typeof window !== 'undefined') {
  if (import.meta.url === `file://${process.argv[1]}`) {
    runAllTests().then(code => process.exit(code));
  }
} else {
  console.log('⚠ ChatUI tests require DOM environment (run in browser or with jsdom)');
  console.log('Expected: FAIL (ChatUI.js not implemented)');
  process.exit(1);
}

export { runAllTests };
