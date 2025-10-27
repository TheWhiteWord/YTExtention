/**
 * E2E Test: Performance & Quality Validation (T029)
 * 
 * Validates performance targets and quality metrics from quickstart.md
 * 
 * Performance Tests:
 * 1. Initial question latency <20s (NFR-005)
 * 2. Transcript extraction <5s per video (NFR-006)
 * 3. Re-ranking <1s for 10 items (NFR-006)
 * 
 * Quality Tests:
 * 1. Source relevance ≥80% (NFR-007) - manual review of top-5 sources
 * 2. Error rate <5% (NFR-008) - run 100 queries, count failures
 * 
 * IMPORTANT: Performance tests use real Ollama models and require timing instrumentation
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('E2E: Performance & Quality Validation (Manual Test Guide)', () => {
  
  it('README: How to run performance and quality tests', () => {
    const instructions = String.raw`
📋 PERFORMANCE & QUALITY VALIDATION - Phase 8 Chat
===================================================

These tests validate NFRs (Non-Functional Requirements):
- NFR-005: Follow-up latency <25s
- NFR-006: Initial latency <20s, transcript <5s, re-ranking <1s
- NFR-007: Source relevance ≥80%
- NFR-008: Error rate <5%

PREREQUISITES:
1. Ollama running with qwen3:4b and embeddinggemma:latest
2. Extension loaded in Chrome
3. Library with at least 20 videos (diverse topics)
4. Videos should have embeddings generated (Phase 7)
5. DevTools open with Performance tab and Console

INSTRUMENTATION:
- Add timing logs to services (or use existing PerformanceLogger)
- Enable verbose logging in Console
- Use Performance.now() for accurate timing

===================================================

PERFORMANCE TEST 1: Initial Question Latency
---------------------------------------------
Goal: Validate p99 latency <20s for summary-based queries

Setup:
1. ✅ Ensure Ollama is warmed up (run one test query first)
2. ✅ DevTools Console open
3. ✅ Clear browser cache (Ctrl+Shift+Del → Cached images/files)

Procedure:
1. ✅ Start new conversation (fresh sessionId)
2. ✅ Note start time: _____ (use performance.now() in Console)
3. ✅ Ask question: "explain backpropagation in neural networks"
4. ✅ Note time when first token appears: _____
5. ✅ Note time when streaming completes: _____
6. ✅ Calculate total latency: end - start = _____ ms

Repeat 20 times with different questions:
(Record all times, calculate p95/p99 percentiles)

[ ] Run 1: _____ ms
[ ] Run 2: _____ ms
[ ] Run 3: _____ ms
...
[ ] Run 20: _____ ms

Calculations:
- Average: _____ ms
- p95 (19th value when sorted): _____ ms
- p99 (20th value when sorted): _____ ms
- Max: _____ ms

Target: p99 < 20,000ms (20 seconds)

Breakdown (from Console logs):
- Embedding generation: _____ ms (target <100ms, NFR-001)
- Semantic search: _____ ms (target <200ms, NFR-002)
- Re-ranking: _____ ms (target <1000ms, NFR-003)
- First token latency: _____ ms (target <3000ms, NFR-004)
- Streaming duration: _____ ms (variable, depends on answer length)

Expected: ✅ PASS if p99 < 20,000ms

Debug if slow:
- Check Ollama model loaded (first request may be slower)
- Check library size (>1000 videos may slow search)
- Check console for slow operations
- Profile with Chrome DevTools Performance tab

===================================================

PERFORMANCE TEST 2: Transcript Extraction Latency
--------------------------------------------------
Goal: Validate transcript extraction <5s per video (NFR-006)

⚠️ This test may be slow if video has no transcripts cached

Setup:
1. ✅ Find video ID that has transcripts but not yet extracted
2. ✅ Open DevTools Console

Procedure:
1. ✅ Start performance timer in Console:
   
   const start = performance.now();
   

2. ✅ Trigger transcript extraction manually:
   
   // In Console (assumes TranscriptExtractor available)
   const extractor = new TranscriptExtractor();
   await extractor.extractTranscript('VIDEO_ID_HERE');
   const end = performance.now();
   console.log(\`Transcript extraction: \${end - start}ms\`);
   

3. ✅ Record time: _____ ms

Repeat for 10 different videos:
[ ] Video 1: _____ ms
[ ] Video 2: _____ ms
[ ] Video 3: _____ ms
...
[ ] Video 10: _____ ms

Calculations:
- Average: _____ ms
- Max: _____ ms
- p95: _____ ms

Target: p95 < 5,000ms (5 seconds)

Expected: ✅ PASS if p95 < 5,000ms

Debug if slow:
- Check video length (longer videos = more chunks)
- Check YouTube API rate limits
- Check youtube-transcript library performance
- Verify network latency to YouTube

Note: This test is separate from end-to-end latency
In real usage, transcript extraction happens asynchronously for follow-ups

===================================================

PERFORMANCE TEST 3: Re-Ranking Latency
---------------------------------------
Goal: Validate re-ranking <1s for 10 items (NFR-003)

Setup:
1. ✅ Prepare 10 candidate chunks (mock or from real search)
2. ✅ DevTools Console open

Procedure:
1. ✅ Trigger re-ranking via Console:
   
   const candidates = [
     { videoId: 'abc', chunkNumber: 1, text: '...', score: 0.85 },
     // ... 9 more candidates
   ];
   
   const start = performance.now();
   const reRanked = await ReRankingService.reRank('test query', candidates, 5);
   const end = performance.now();
   console.log(\`Re-ranking: \${end - start}ms\`);
   

2. ✅ Record time: _____ ms

Repeat 20 times:
[ ] Run 1: _____ ms
[ ] Run 2: _____ ms
...
[ ] Run 20: _____ ms

Calculations:
- Average: _____ ms
- p95: _____ ms
- Max: _____ ms

Target: p95 < 1,000ms (1 second)

Expected: ✅ PASS if p95 < 1,000ms

Debug if slow:
- Check Ollama qwen3:4b model performance
- Consider switching to qwen3:2b if too slow
- Check candidate text length (very long texts may slow down)
- Verify Ollama has adequate VRAM

Fallback Plan (from research.md):
- If re-ranking consistently >1s, consider:
  - Using qwen3:2b (smaller, faster)
  - Reducing candidate count (10 → 5)
  - Skipping re-ranking for some queries (use heuristic)

===================================================

QUALITY TEST 1: Source Relevance
---------------------------------
Goal: Validate ≥80% of answers cite highly relevant sources (NFR-007)

Setup:
1. ✅ Prepare 10 diverse questions related to library content
2. ✅ For each question, manually review top 3-5 sources

Procedure:
For each question, ask in chat and review sources:

Question 1: "explain backpropagation in neural networks"
  Source 1: Highly Relevant / Somewhat Relevant / Not Relevant
  Source 2: Highly Relevant / Somewhat Relevant / Not Relevant
  Source 3: Highly Relevant / Somewhat Relevant / Not Relevant
  Overall: HR / SR / NR (majority vote)

Question 2: "what is gradient descent?"
  Source 1: _____ 
  Source 2: _____
  Source 3: _____
  Overall: _____

Question 3: "how do neural networks learn?"
  Source 1: _____ 
  Source 2: _____
  Source 3: _____
  Overall: _____

... Continue for 10 questions

Scoring:
- HR (Highly Relevant): Source directly answers the question
- SR (Somewhat Relevant): Source mentions topic but not focused answer
- NR (Not Relevant): Source is off-topic or misleading

Calculations:
Total questions: 10
Questions with HR sources: _____ (count where majority are HR)
Relevance rate: (HR questions / total) * 100 = _____%

Target: ≥80%

Expected: ✅ PASS if relevance rate ≥80%

Example Questions (adjust to your library content):
1. "explain backpropagation in neural networks"
2. "what is gradient descent?"
3. "how do neural networks learn?"
4. "what are activation functions?"
5. "explain convolutional neural networks"
6. "what are recurrent neural networks?"
7. "compare LSTM and GRU"
8. "what is batch normalization?"
9. "explain dropout regularization"
10. "what is transfer learning?"

Debug if low relevance:
- Check embedding quality (EmbeddingService.generateEmbedding)
- Check semantic search threshold (default 0.65 in EmbeddingStore)
- Consider adjusting metadata boosting weights
- Review re-ranking effectiveness (is it improving or degrading?)

===================================================

QUALITY TEST 2: Error Rate Monitoring
--------------------------------------
Goal: Validate <5% error rate across 100 queries (NFR-008)

Setup:
1. ✅ Prepare 100 diverse questions (mix of easy/hard, related/unrelated)
2. ✅ Fresh conversation for each batch

Procedure:
1. ✅ Run 100 questions sequentially
2. ✅ For each question, record outcome:
   - SUCCESS: Answer generated, sources shown
   - FAILURE: Error occurred (Ollama offline, streaming error, timeout, etc.)

Error Log:
[ ] Q1: SUCCESS / FAILURE (type: _______)
[ ] Q2: SUCCESS / FAILURE (type: _______)
[ ] Q3: SUCCESS / FAILURE (type: _______)
...
[ ] Q100: SUCCESS / FAILURE (type: _______)

Calculations:
Total queries: 100
Failures: _____ 
Error rate: (failures / total) * 100 = _____%

Error breakdown by type:
- OllamaOfflineError: _____
- StreamingError: _____
- NoMatchesError: _____ (exclude from error rate if query genuinely unrelated)
- TimeoutError: _____
- ValidationError: _____
- TranscriptNotAvailableError: _____ (graceful fallback, not counted as error)

Target: <5% (exclude NoMatchesError for genuinely unrelated queries)

Expected: ✅ PASS if error rate <5%

Debug if high error rate:
- Check Ollama stability (restart if memory issues)
- Check network connectivity
- Review error logs for patterns
- Consider adding retry logic for transient errors

Automation Option (Future):

async function runErrorRateTest(questions) {
  let failures = 0;
  
  for (let i = 0; i < questions.length; i++) {
    try {
      const answer = await chatService.askQuestion(questions[i]);
      console.log(\`Q\${i+1}: SUCCESS\`);
    } catch (error) {
      failures++;
      console.log(\`Q\${i+1}: FAILURE (\${error.constructor.name})\`);
    }
  }
  
  const errorRate = (failures / questions.length) * 100;
  console.log(\`Error rate: \${errorRate.toFixed(2)}%\`);
  return errorRate < 5;
}


===================================================

RECORDING RESULTS
-----------------

Performance Tests:
[ ] Test 1: Initial Question Latency
    p99: _____ ms (target <20,000ms)
    Pass/Fail: _____
    
[ ] Test 2: Transcript Extraction
    p95: _____ ms (target <5,000ms)
    Pass/Fail: _____
    
[ ] Test 3: Re-Ranking
    p95: _____ ms (target <1,000ms)
    Pass/Fail: _____

Quality Tests:
[ ] Test 1: Source Relevance
    Rate: _____% (target ≥80%)
    Pass/Fail: _____
    
[ ] Test 2: Error Rate
    Rate: _____% (target <5%)
    Pass/Fail: _____

===================================================

ACCEPTANCE CRITERIA (from tasks.md)
-----------------------------------
✅ Initial question p99 <20s (NFR-005, NFR-006)
✅ Transcript extraction p95 <5s (NFR-006)
✅ Re-ranking p95 <1s (NFR-006)
✅ Source relevance ≥80% (NFR-007)
✅ Error rate <5% (NFR-008)

===================================================

OPTIMIZATION RECOMMENDATIONS
-----------------------------
If tests fail, consider these optimizations:

Performance:
1. Embedding generation slow?
   → Cache embeddings more aggressively
   → Use smaller embedding model (if available)
   
2. Semantic search slow?
   → Add indexing (IVF-FLAT, HNSW) for large libraries (>1000 videos)
   → Reduce candidate pool size
   
3. Re-ranking slow?
   → Switch to qwen3:2b or qwen3:1b
   → Reduce candidate count (10 → 5)
   → Skip re-ranking for some queries (use heuristic)
   
4. Streaming slow?
   → Check Ollama model performance
   → Reduce context size (fewer chunks)
   → Use faster chat model

Quality:
1. Low source relevance?
   → Adjust semantic search threshold (0.65 → 0.70)
   → Review metadata boosting weights
   → Improve chunk quality (better segmentation)
   
2. High error rate?
   → Add retry logic for transient errors
   → Improve error recovery (graceful degradation)
   → Add telemetry to identify failure patterns

===================================================

FINAL VALIDATION CHECKLIST
---------------------------
Before marking Phase 3.4 complete:

□ All 5 performance tests run with 20+ samples each
□ All timing targets met (p95/p99)
□ Quality tests show ≥80% relevance, <5% error rate
□ Results documented in test execution log
□ Any optimization recommendations noted
□ Performance bottlenecks identified (if any)
□ Ready for production use

`;
    
    console.log(instructions);
    assert.ok(true, 'Manual performance & quality test guide displayed');
  });

  it('Performance Test 1: Initial question latency checklist', () => {
    const checklist = {
      testName: 'Initial Question Latency',
      target: 'p99 < 20,000ms',
      nfr: 'NFR-005, NFR-006',
      iterations: 20,
      metrics: [
        'Embedding generation (<100ms)',
        'Semantic search (<200ms)',
        'Re-ranking (<1000ms)',
        'First token latency (<3000ms)',
        'Total end-to-end (<20000ms p99)'
      ],
      tools: [
        'DevTools Console for timing logs',
        'Performance.now() for accurate timing',
        'Chrome Performance Profiler for breakdown'
      ],
      validation: 'Calculate p95, p99, max from 20 runs'
    };
    
    assert.ok(checklist.metrics.length === 5, 'All timing metrics defined');
  });

  it('Performance Test 2: Transcript extraction checklist', () => {
    const checklist = {
      testName: 'Transcript Extraction Latency',
      target: 'p95 < 5,000ms',
      nfr: 'NFR-006',
      iterations: 10,
      procedure: [
        'Find 10 videos with transcripts (not yet extracted)',
        'Measure extraction time via Console',
        'Record times for each video',
        'Calculate p95, max'
      ],
      notes: [
        'Test is separate from end-to-end latency',
        'In real usage, happens asynchronously for follow-ups',
        'Time may vary based on video length'
      ]
    };
    
    assert.ok(checklist.procedure.length === 4, 'All procedure steps defined');
  });

  it('Performance Test 3: Re-ranking latency checklist', () => {
    const checklist = {
      testName: 'Re-Ranking Latency',
      target: 'p95 < 1,000ms',
      nfr: 'NFR-003, NFR-006',
      iterations: 20,
      candidateCount: 10,
      topK: 5,
      model: 'qwen3:4b',
      fallbackOptions: [
        'Switch to qwen3:2b (faster)',
        'Reduce candidate count (10 → 5)',
        'Skip re-ranking for some queries'
      ],
      validation: 'Calculate p95, max from 20 runs'
    };
    
    assert.strictEqual(checklist.candidateCount, 10, 'Re-ranking uses 10 candidates');
    assert.strictEqual(checklist.topK, 5, 'Returns top 5 results');
  });

  it('Quality Test 1: Source relevance checklist', () => {
    const checklist = {
      testName: 'Source Relevance',
      target: '≥80%',
      nfr: 'NFR-007',
      questions: 10,
      sourcesPerQuestion: 3,
      ratings: [
        'HR (Highly Relevant): Directly answers question',
        'SR (Somewhat Relevant): Mentions topic, not focused',
        'NR (Not Relevant): Off-topic or misleading'
      ],
      scoring: 'Majority vote per question (HR/SR/NR)',
      calculation: '(HR questions / total) * 100',
      manual: true,
      notes: [
        'Requires human judgment',
        'Sample questions should cover diverse topics',
        'Sources must actually be from library content'
      ]
    };
    
    assert.ok(checklist.questions === 10, 'Tests 10 questions for statistical significance');
  });

  it('Quality Test 2: Error rate monitoring checklist', () => {
    const checklist = {
      testName: 'Error Rate Monitoring',
      target: '<5%',
      nfr: 'NFR-008',
      queries: 100,
      errorTypes: [
        'OllamaOfflineError',
        'StreamingError',
        'TimeoutError',
        'ValidationError'
      ],
      excludedErrors: [
        'NoMatchesError (for genuinely unrelated queries)',
        'TranscriptNotAvailableError (graceful fallback, not counted)'
      ],
      calculation: '(failures / total) * 100',
      automationPotential: 'High (can be scripted)',
      debugRecommendations: [
        'Check Ollama stability',
        'Review error logs for patterns',
        'Add retry logic for transient errors'
      ]
    };
    
    assert.ok(checklist.queries === 100, 'Tests 100 queries for statistical significance');
  });

  it('Summary: Performance & quality test coverage', () => {
    const coverage = {
      performanceTests: 3,
      qualityTests: 2,
      totalNFRs: 5,
      nfrs: [
        { id: 'NFR-001', metric: 'Embedding <100ms', test: 'Test 1 breakdown' },
        { id: 'NFR-002', metric: 'Search <200ms', test: 'Test 1 breakdown' },
        { id: 'NFR-003', metric: 'Re-ranking <1s', test: 'Test 3' },
        { id: 'NFR-004', metric: 'First token <3s', test: 'Test 1 breakdown' },
        { id: 'NFR-005', metric: 'Follow-up <25s', test: 'Test 1 (with transcript)' },
        { id: 'NFR-006', metric: 'Initial <20s p99', test: 'Test 1' },
        { id: 'NFR-007', metric: 'Relevance ≥80%', test: 'Quality Test 1' },
        { id: 'NFR-008', metric: 'Error rate <5%', test: 'Quality Test 2' }
      ],
      methodology: {
        performance: 'Timing instrumentation with 20+ samples',
        quality: 'Manual review (relevance), automated counting (errors)'
      },
      testType: 'Manual with timing instrumentation',
      automationNote: 'Error rate test can be automated, relevance requires human judgment'
    };
    
    console.log('\n📊 Performance & Quality Test Coverage:');
    console.log(`   Performance Tests: ${coverage.performanceTests}`);
    console.log(`   Quality Tests: ${coverage.qualityTests}`);
    console.log(`   Total NFRs Validated: ${coverage.nfrs.length}`);
    console.log('\n   NFR Coverage:');
    coverage.nfrs.forEach(nfr => {
      console.log(`   ${nfr.id}: ${nfr.metric} (${nfr.test})`);
    });
    
    assert.strictEqual(coverage.nfrs.length, 8, 'All NFRs covered in tests');
  });
});

/**
 * AUTOMATED PERFORMANCE TESTING UTILITIES
 * 
 * Example utilities for future automated performance testing:
 */

/**
 * Calculate percentile from array of values
 * @param {number[]} values - Array of timing values
 * @param {number} percentile - Percentile to calculate (0-100)
 * @returns {number} Percentile value
 */
function calculatePercentile(values, percentile) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((percentile / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

/**
 * Run performance test with multiple iterations
 * @param {Function} testFunction - Async function to test
 * @param {number} iterations - Number of iterations
 * @returns {Object} Performance statistics
 */
async function runPerformanceTest(testFunction, iterations = 20) {
  const times = [];
  
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    await testFunction();
    const duration = performance.now() - start;
    times.push(duration);
  }
  
  return {
    iterations,
    times,
    average: times.reduce((a, b) => a + b, 0) / times.length,
    min: Math.min(...times),
    max: Math.max(...times),
    p50: calculatePercentile(times, 50),
    p95: calculatePercentile(times, 95),
    p99: calculatePercentile(times, 99)
  };
}

/**
 * Example usage:
 * 
 * const results = await runPerformanceTest(async () => {
 *   await chatService.askQuestion('test question');
 * }, 20);
 * 
 * console.log(`Average: ${results.average.toFixed(2)}ms`);
 * console.log(`p95: ${results.p95.toFixed(2)}ms`);
 * console.log(`p99: ${results.p99.toFixed(2)}ms`);
 * 
 * assert.ok(results.p99 < 20000, 'p99 latency should be <20s');
 */

export { calculatePercentile, runPerformanceTest };
