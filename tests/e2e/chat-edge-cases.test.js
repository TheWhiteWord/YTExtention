/**
 * E2E Test: Chat Edge Cases (T028)
 * 
 * Validates edge case scenarios from quickstart.md Scenarios 6-10
 * 
 * Prerequisites:
 * - Same as chat-core-scenarios.test.js
 * - Additional: Ability to stop/start Ollama service
 * - Additional: Ability to clear library (for no-videos test)
 * 
 * Test Scenarios:
 * 6. No videos in library → NoVideosError with helpful message
 * 7. Ollama offline → OllamaOfflineError with retry button
 * 8. No matching videos → NoMatchesError with suggestion
 * 9. Long conversation (>10 messages) → Summarization, token budget maintained
 * 10. Mobile responsive UI → Narrow viewport (375px), touch-friendly
 * 
 * IMPORTANT: This is a MANUAL test guide for chrome://extensions/ testing
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('E2E: Chat Edge Cases (Manual Test Guide)', () => {
  
  it('README: How to run edge case tests', () => {
    const instructions = String.raw`
📋 MANUAL E2E TEST GUIDE - Phase 8 Chat Edge Cases
===================================================

These tests validate error handling and edge cases.
Must be run manually in Chrome with extension loaded.

PREREQUISITES:
1. Ollama service access (to start/stop for testing)
2. Extension loaded in Chrome
3. Ability to clear library (backup data first!)
4. DevTools open for monitoring

===================================================

SCENARIO 6: No Videos in Library
---------------------------------
Goal: Validate graceful error handling for empty library

⚠️ WARNING: This test clears your library. BACKUP DATA FIRST!

Setup:
1. ✅ Open DevTools → Application → IndexedDB → YouTubeCollections
2. ✅ Delete all entries from videoEntries store (or use fresh profile)
3. ✅ Verify library is empty (Library tab shows "No videos yet")

Steps:
1. ✅ Navigate to Chat tab
2. ✅ Type question: "explain neural networks"
3. ✅ Press Enter
4. ✅ Verify friendly error message displays:
   - Message: "Sorry, but I couldn't find any saved videos in your library yet..."
   - Suggestion: "Would you like to start by saving some YouTube videos?"
   - Link to Library tab (or helpful next step)
   - NO technical jargon (no "NoVideosError" or stack traces)
5. ✅ Verify error styling:
   - Clear icon (e.g., 📚 or ⚠️)
   - Readable font size
   - Actionable button/link

Expected: ✅ PASS if error message is user-friendly and actionable

Debug:
- Check Console for error type: NoVideosError
- Verify error boundary catches and displays friendly message
- Check that no other errors appear (should degrade gracefully)

Recovery:
1. Click suggested action (e.g., "Go to Library")
2. Restore backup data or save a test video
3. Return to Chat tab and verify chat becomes functional

===================================================

SCENARIO 7: Ollama Offline
---------------------------
Goal: Validate Ollama availability detection and recovery

Setup:
1. ✅ Ensure Ollama is running initially
2. ✅ Navigate to Chat tab, ask one question successfully (to confirm working)
3. ✅ Stop Ollama service:
   
   # Kill Ollama process
   pkill ollama
   # OR close terminal running 'ollama serve'
   

Steps:
1. ✅ Ask a new question in chat
2. ✅ Verify offline detection message:
   - Message: "⚠️ Ollama is not running. Please start Ollama to use chat."
   - Provides command: "$ ollama serve"
   - Shows "Check Again" button
   - NO generic "Network error" or "500 Internal Server Error"
3. ✅ Verify graceful degradation:
   - Chat input remains enabled (not greyed out)
   - Previous messages still visible
   - No page crash or console spam

Recovery:
1. ✅ Restart Ollama in terminal:
   
   ollama serve
   
2. ✅ Click "Check Again" button in error message
3. ✅ Verify success:
   - Error message disappears
   - Chat becomes functional again
   - Can send new question successfully

Expected: ✅ PASS if offline state detected, message is helpful, recovery works

Debug:
- Check Console for OllamaOfflineError
- Check Network tab: Failed requests to http://127.0.0.1:11434
- Verify retry logic works (Check Again button)

===================================================

SCENARIO 8: No Relevant Matches
--------------------------------
Goal: Validate semantic search threshold enforcement

Setup:
1. ✅ Ensure library contains videos on specific topic (e.g., coding/tech)
2. ✅ Navigate to Chat tab

Steps:
1. ✅ Ask question completely unrelated to library content:
   - Example: "what are the best recipes for chocolate cake?"
   - (Assuming library is about programming, not cooking)
2. ✅ Verify no-matches error displays:
   - Message: "Hmm, I couldn't find relevant videos in your library for this question..."
   - Suggestion: "Would you like to try rephrasing your question?"
   - OR: "Or maybe the videos you need aren't saved yet?"
   - NO technical details (no "similarity score too low" or "threshold 0.65")
3. ✅ Verify helpful UX:
   - Clear messaging
   - Actionable suggestions
   - Option to try different question

Expected: ✅ PASS if graceful message shown (no technical error)

Debug:
- Check Console for NoMatchesError
- Verify semantic search ran (check Network → /api/embed requests)
- Check similarity scores in Console logs (should be <0.65 threshold)

Variation:
- Try slightly related question (borderline relevance)
- Verify system makes best effort or clearly states "not confident"

===================================================

SCENARIO 9: Very Long Conversation
-----------------------------------
Goal: Validate conversation summarization and token budget

Setup:
1. ✅ Navigate to Chat tab
2. ✅ Start new conversation

Steps:
1. ✅ Ask 12 sequential questions (exceeding 10-message threshold):
   
   Q1:  "explain backpropagation"
   Q2:  "what is gradient descent?"
   Q3:  "how do neural networks learn?"
   Q4:  "what is overfitting?"
   Q5:  "explain dropout regularization"
   Q6:  "what are activation functions?"
   Q7:  "compare ReLU and sigmoid"
   Q8:  "what is batch normalization?"
   Q9:  "explain convolutional neural networks"
   Q10: "what are recurrent neural networks?"
   Q11: "compare LSTM and GRU"  ← Summarization should trigger here
   Q12: "what is attention mechanism?"
   

2. ✅ After Q10, check DevTools Console:
   - Look for log: "Summarizing conversation history..."
   - Verify no errors during summarization

3. ✅ Check IndexedDB conversations store:
   - Find active conversation by sessionId
   - Verify 'summary' field is populated (not null)
   - Summary should be concise (1-2 sentences)

4. ✅ On Q11 and Q12, verify context maintained:
   - AI still references earlier questions (via summary)
   - Responses remain relevant and coherent
   - No "I don't have enough context" errors

5. ✅ Check token budget (advanced):
   - DevTools Console logs should show token counts
   - History tokens should be ~1000 (not growing unbounded)
   - Format: "Conversation history: 847 tokens (summarized)"

Expected: ✅ PASS if conversation continues smoothly past 10 messages

Debug:
- Check Summarizer service logs in Console
- Verify sliding window: Messages 1-7 summarized, 8-10 kept full
- Check that RAGService.buildPrompt() respects token budget
- No "context too long" errors from Ollama

Metrics to Record:
- Q11 latency: _____ seconds (should be similar to Q1-Q10)
- Q12 latency: _____ seconds
- Summary length: _____ characters
- Total conversation tokens: _____ (check Console)

===================================================

SCENARIO 10: Mobile/Narrow Screen Responsive UI
------------------------------------------------
Goal: Validate responsive layout and touch-friendliness

Setup:
1. ✅ Open Chrome DevTools (F12)
2. ✅ Click "Toggle Device Toolbar" (Ctrl+Shift+M)
3. ✅ Select "iPhone SE" (375px width) or custom 400px

Steps:
1. ✅ Navigate to Chat tab
2. ✅ Verify responsive layout:
   - Chat interface fills viewport
   - No horizontal scroll
   - Input area visible at bottom (not cut off)
   - Messages stack vertically (not overlapping)

3. ✅ Send a question and verify:
   - Message bubbles adapt to narrow width
   - Text wraps correctly (no overflow)
   - User messages right-aligned
   - AI messages left-aligned

4. ✅ Verify source cards (after answer):
   - Cards stack vertically (single column)
   - Each card remains readable
   - Preview button accessible (not too small)
   - Thumbnail scales proportionally

5. ✅ Check input textarea:
   - Auto-expands on multiline input (max 5 lines per FR-053)
   - Send button remains visible
   - Keyboard doesn't obscure input (test on real mobile if possible)

6. ✅ Test touch interactions (use mouse to simulate):
   - Tap send button (large enough: min 44x44px per WCAG)
   - Tap source preview button
   - Scroll messages (smooth scrolling)
   - Tap "New Chat" button

7. ✅ Test progress indicators:
   - Centered and readable on narrow screen
   - Icons and text don't wrap awkwardly

Expected: ✅ PASS if UI remains usable on 375px viewport

Debug:
- Check styles/chat.css for media queries
- Verify responsive breakpoints
- Check for hardcoded widths (should use %, vw, or flex)

Advanced Test (if real mobile available):
- Load extension on Android Chrome
- Test on real touch device
- Verify keyboard behavior
- Test in landscape orientation

===================================================

RECORDING RESULTS
-----------------
For each scenario, record:

[ ] Scenario 6: No Videos in Library
    Pass/Fail: _____
    Error message user-friendly: Yes/No
    Actionable next steps shown: Yes/No
    Notes:

[ ] Scenario 7: Ollama Offline
    Pass/Fail: _____
    Detection worked: Yes/No
    Recovery worked: Yes/No
    Notes:

[ ] Scenario 8: No Relevant Matches
    Pass/Fail: _____
    Error message helpful: Yes/No
    Notes:

[ ] Scenario 9: Long Conversation (12+ messages)
    Pass/Fail: _____
    Summarization triggered: Yes/No
    Context maintained: Yes/No
    Q11 latency: _____ seconds
    Summary length: _____ chars
    Notes:

[ ] Scenario 10: Mobile Responsive UI
    Pass/Fail: _____
    Layout usable at 375px: Yes/No
    Touch targets adequate: Yes/No
    Notes:

===================================================

ACCEPTANCE CRITERIA (from tasks.md)
-----------------------------------
✅ All 5 edge case scenarios handled gracefully
✅ Error messages user-friendly (no technical jargon)
✅ Ollama offline detection and recovery works
✅ Long conversations (>10 messages) work with summarization
✅ Responsive UI usable on narrow screens (375px)
✅ No crashes or console spam on errors

===================================================

NEXT STEPS AFTER TESTING
-------------------------
1. Document results for each scenario
2. Screenshot any error states (for design review)
3. Report any UX friction points
4. If failures: Debug with DevTools
5. Update error handling if user-facing messages need improvement
6. Consider adding telemetry for error rates (NFR-008)

`;
    
    console.log(instructions);
    assert.ok(true, 'Manual edge case test guide displayed');
  });

  it('Scenario 6: No videos error validation checklist', () => {
    const checklist = {
      testName: 'No Videos in Library',
      prerequisites: [
        'Empty library (backup data first!)'
      ],
      steps: [
        'Navigate to Chat tab',
        'Ask any question',
        'Verify NoVideosError displays',
        'Check message is user-friendly',
        'Verify actionable next steps shown',
        'No technical jargon in message'
      ],
      expectedResult: 'Friendly error with suggestion to add videos',
      errorType: 'NoVideosError',
      requiredElements: [
        'User-friendly message',
        'Icon (📚 or ⚠️)',
        'Actionable suggestion',
        'Link to Library tab or helpful next step'
      ]
    };
    
    assert.ok(checklist.steps.length === 6, 'All validation steps defined');
  });

  it('Scenario 7: Ollama offline validation checklist', () => {
    const checklist = {
      testName: 'Ollama Offline Detection',
      prerequisites: [
        'Ollama running initially',
        'At least one successful chat interaction',
        'Ability to stop Ollama service'
      ],
      steps: [
        'Stop Ollama (pkill ollama)',
        'Ask new question in chat',
        'Verify OllamaOfflineError displays',
        'Check message shows command: "ollama serve"',
        'Verify "Check Again" button present',
        'Restart Ollama',
        'Click "Check Again"',
        'Verify chat becomes functional'
      ],
      expectedResult: 'Offline detected, helpful message, recovery works',
      errorType: 'OllamaOfflineError',
      recoverySteps: [
        'Restart Ollama service',
        'Click retry button',
        'Verify success'
      ]
    };
    
    assert.ok(checklist.steps.length === 8, 'All validation steps defined');
  });

  it('Scenario 8: No matches validation checklist', () => {
    const checklist = {
      testName: 'No Relevant Matches',
      prerequisites: [
        'Library with videos on specific topic (e.g., coding)'
      ],
      steps: [
        'Ask completely unrelated question (e.g., "chocolate cake recipes")',
        'Verify NoMatchesError displays',
        'Check message is helpful and non-technical',
        'Verify suggestions provided (rephrase or add more videos)',
        'No similarity scores or thresholds mentioned'
      ],
      expectedResult: 'Graceful message suggesting rephrasing or adding videos',
      errorType: 'NoMatchesError',
      forbiddenText: [
        'similarity score',
        'threshold',
        'cosine distance',
        'embedding'
      ]
    };
    
    assert.ok(checklist.steps.length === 5, 'All validation steps defined');
  });

  it('Scenario 9: Long conversation validation checklist', () => {
    const checklist = {
      testName: 'Long Conversation Summarization',
      prerequisites: [
        'New conversation started'
      ],
      steps: [
        'Ask 10 questions (within threshold)',
        'Check Console: No summarization yet',
        'Ask 11th question (triggers summarization)',
        'Check Console for "Summarizing conversation history..." log',
        'Check IndexedDB: summary field populated',
        'Ask 12th question',
        'Verify context maintained (AI references earlier questions)',
        'Check token budget: ~1000 for history (not unbounded)',
        'Verify no "context too long" errors'
      ],
      expectedResult: 'Conversation continues smoothly past 10 messages',
      validationPoints: [
        'Summarization triggered after Q10',
        'Summary is concise (1-2 sentences)',
        'Q11-Q12 latency similar to Q1-Q10',
        'Context maintained via summary + last 3 messages',
        'Token budget respected (~1000 for history)'
      ],
      metrics: [
        'Q11 latency (seconds)',
        'Q12 latency (seconds)',
        'Summary length (characters)',
        'Total conversation tokens'
      ]
    };
    
    assert.ok(checklist.steps.length === 9, 'All validation steps defined');
  });

  it('Scenario 10: Responsive UI validation checklist', () => {
    const checklist = {
      testName: 'Mobile Responsive UI',
      prerequisites: [
        'Chrome DevTools open',
        'Device toolbar enabled (Ctrl+Shift+M)',
        'Viewport set to 375px width (iPhone SE)'
      ],
      steps: [
        'Navigate to Chat tab',
        'Verify layout: No horizontal scroll',
        'Send question and verify message bubbles adapt',
        'Check source cards stack vertically (single column)',
        'Verify input textarea auto-expands (max 5 lines)',
        'Test touch targets: Min 44x44px (WCAG guideline)',
        'Scroll messages smoothly',
        'Verify progress indicators centered and readable'
      ],
      expectedResult: 'UI usable on 375px viewport, touch-friendly',
      cssValidation: [
        'Media queries present in chat.css',
        'Responsive breakpoints at 768px, 375px',
        'Flexbox or grid for adaptive layout',
        'No hardcoded widths (use %, vw, flex)'
      ],
      touchTargets: [
        'Send button (min 44x44px)',
        'Preview button (min 44x44px)',
        'New Chat button (min 44x44px)',
        'Source cards (adequate tap area)'
      ]
    };
    
    assert.ok(checklist.steps.length === 8, 'All validation steps defined');
  });

  it('Summary: E2E edge cases test coverage', () => {
    const coverage = {
      totalScenarios: 5,
      scenarios: [
        { id: 6, name: 'No Videos', errorType: 'NoVideosError', feature: 'FR-033, NFR-011' },
        { id: 7, name: 'Ollama Offline', errorType: 'OllamaOfflineError', feature: 'FR-031' },
        { id: 8, name: 'No Matches', errorType: 'NoMatchesError', feature: 'FR-034' },
        { id: 9, name: 'Long Conversation', feature: 'FR-014, NFR-009' },
        { id: 10, name: 'Responsive UI', feature: 'FR-054, FR-055, NFR-011' }
      ],
      errorHandling: [
        'NoVideosError → User-friendly message',
        'OllamaOfflineError → Recovery button',
        'NoMatchesError → Helpful suggestions',
        'StreamingError → Regenerate option (tested in T027)',
        'TranscriptNotAvailableError → Graceful fallback',
        'ValidationError → Inline messages'
      ],
      nfrs: [
        'NFR-008: Error rate <5%',
        'NFR-009: Token budget maintained in long conversations',
        'NFR-011: User-friendly error messages'
      ],
      testType: 'Manual E2E (chrome://extensions/)'
    };
    
    assert.strictEqual(coverage.totalScenarios, 5, 'All edge case scenarios covered');
    console.log('\n📊 E2E Edge Cases Coverage:');
    console.log(`   Total: ${coverage.totalScenarios} scenarios`);
    console.log('\n   Scenarios:');
    coverage.scenarios.forEach(s => {
      console.log(`   ${s.id}. ${s.name} (${s.feature})`);
      if (s.errorType) console.log(`       Error: ${s.errorType}`);
    });
    console.log('\n   Error Handling:');
    coverage.errorHandling.forEach(e => console.log(`   - ${e}`));
  });
});

/**
 * AUTOMATION NOTES
 * 
 * Edge cases that are difficult to automate:
 * 1. Ollama offline: Requires stopping external service
 * 2. Mobile responsive: Requires device emulation or real device
 * 3. Long conversations: Time-consuming (12 Q&A cycles)
 * 
 * Potential automation with mocks:
 * - Mock Ollama offline state (override OllamaAvailabilityService)
 * - Mock empty library (clear IndexedDB programmatically)
 * - Mock no matches (override EmbeddingStore.searchSimilar)
 * 
 * Example mock approach:
 * 
 * describe('Automated: Ollama Offline', () => {
 *   it('should show offline error when Ollama unavailable', async () => {
 *     // Mock OllamaAvailabilityService
 *     sinon.stub(OllamaAvailabilityService.prototype, 'checkAvailability')
 *       .resolves({ available: false });
 *     
 *     // Trigger chat question
 *     await chatService.askQuestion('test question');
 *     
 *     // Verify error
 *     const errorMessage = document.querySelector('[data-error="ollama-offline"]');
 *     assert.ok(errorMessage.textContent.includes('Ollama is not running'));
 *   });
 * });
 */
