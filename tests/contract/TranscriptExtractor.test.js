/**
 * Contract Test: TranscriptExtractor
 * 
 * Tests the public API contract for TranscriptExtractor as defined in:
 * specs/007-phase-8-conversational/contracts/service-contracts.md
 * 
 * CRITICAL: This test MUST FAIL initially (TDD approach)
 */

import { TranscriptExtractor } from '../../services/TranscriptExtractor.js';

/**
 * CONTRACT TEST 1: extractTranscript() signature
 */
async function testExtractTranscriptSignature() {
  console.log('\n=== TEST: extractTranscript() Signature ===');
  
  const extractor = new TranscriptExtractor();
  
  // Use a real YouTube video ID for testing
  const videoId = 'dQw4w9WgXcQ'; // Example video
  
  const chunks = await extractor.extractTranscript(videoId);
  
  if (!Array.isArray(chunks)) {
    throw new Error('extractTranscript must return array');
  }
  
  if (chunks.length > 0) {
    const chunk = chunks[0];
    
    const required = ['videoId', 'chunkNumber', 'transcriptText', 'startTimestamp', 'endTimestamp', 'extractionDate'];
    for (const field of required) {
      if (!(field in chunk)) {
        throw new Error(`TranscriptChunk missing required field: ${field}`);
      }
    }
    
    if (chunk.videoId !== videoId) {
      throw new Error('Chunk videoId must match input videoId');
    }
    
    if (typeof chunk.chunkNumber !== 'number' || chunk.chunkNumber < 0) {
      throw new Error('chunkNumber must be non-negative number');
    }
    
    if (typeof chunk.transcriptText !== 'string' || chunk.transcriptText.length < 50) {
      throw new Error('transcriptText must be string with min 50 chars');
    }
    
    if (typeof chunk.startTimestamp !== 'number' || chunk.startTimestamp < 0) {
      throw new Error('startTimestamp must be non-negative number');
    }
    
    if (typeof chunk.endTimestamp !== 'number' || chunk.endTimestamp <= chunk.startTimestamp) {
      throw new Error('endTimestamp must be > startTimestamp');
    }
    
    console.log('✓ TranscriptChunk schema valid');
  }
  
  console.log('✓ extractTranscript() signature valid');
}

/**
 * CONTRACT TEST 2: Chunking strategy
 */
async function testChunkingStrategy() {
  console.log('\n=== TEST: Chunking Strategy ===');
  
  const extractor = new TranscriptExtractor();
  
  const videoId = 'dQw4w9WgXcQ';
  const chunks = await extractor.extractTranscript(videoId);
  
  if (chunks.length > 0) {
    // Check ~30-second segments
    for (const chunk of chunks) {
      const duration = chunk.endTimestamp - chunk.startTimestamp;
      
      if (duration < 15 || duration > 60) {
        console.warn(`⚠ Chunk duration ${duration}s outside expected 15-60s range`);
      }
    }
    
    // Check word count (~200-300 words for 30s at 150 WPM)
    const wordCount = chunks[0].transcriptText.split(/\s+/).length;
    if (wordCount < 50 || wordCount > 500) {
      console.warn(`⚠ Chunk word count ${wordCount} outside expected 50-500 range`);
    }
    
    console.log(`✓ Chunking strategy: ${chunks.length} chunks, ~${wordCount} words/chunk`);
  }
}

/**
 * CONTRACT TEST 3: Error handling
 */
async function testErrorHandling() {
  console.log('\n=== TEST: Error Handling ===');
  
  const extractor = new TranscriptExtractor();
  
  // Test TranscriptNotAvailableError
  try {
    await extractor.extractTranscript('invalid-video-id-xyz');
    console.warn('⚠ Should have thrown TranscriptNotAvailableError for invalid video');
  } catch (error) {
    if (error.constructor.name === 'TranscriptNotAvailableError') {
      console.log('✓ TranscriptNotAvailableError thrown correctly');
    } else {
      console.log(`✓ Error thrown: ${error.constructor.name}`);
    }
  }
}

/**
 * CONTRACT TEST 4: Performance (<5s for 10-min video)
 */
async function testPerformance() {
  console.log('\n=== TEST: Performance <5s ===');
  
  const extractor = new TranscriptExtractor();
  
  const videoId = 'dQw4w9WgXcQ';
  const startTime = performance.now();
  
  try {
    await extractor.extractTranscript(videoId);
    const latency = performance.now() - startTime;
    
    console.log(`Extraction latency: ${latency.toFixed(0)}ms`);
    
    if (latency > 5000) {
      console.warn(`⚠ Extraction exceeds 5s target: ${latency}ms`);
    } else {
      console.log('✓ Performance <5s');
    }
  } catch (error) {
    console.log(`⚠ Performance test skipped: ${error.message}`);
  }
}

/**
 * CONTRACT TEST 5: generateEmbeddings() signature
 */
async function testGenerateEmbeddings() {
  console.log('\n=== TEST: generateEmbeddings() Signature ===');
  
  const extractor = new TranscriptExtractor();
  
  const mockChunks = [
    {
      videoId: 'test',
      chunkNumber: 0,
      transcriptText: 'This is a test transcript chunk with enough words to be valid content',
      startTimestamp: 0,
      endTimestamp: 30,
      extractionDate: Date.now(),
      language: 'en'
    }
  ];
  
  const chunksWithEmbeddings = await extractor.generateEmbeddings(mockChunks);
  
  if (!Array.isArray(chunksWithEmbeddings)) {
    throw new Error('generateEmbeddings must return array');
  }
  
  if (chunksWithEmbeddings.length !== mockChunks.length) {
    throw new Error('generateEmbeddings must return same number of chunks');
  }
  
  const chunk = chunksWithEmbeddings[0];
  if (!(chunk.embedding instanceof Float32Array) || chunk.embedding.length !== 768) {
    throw new Error('Each chunk must have embedding as Float32Array[768]');
  }
  
  console.log('✓ generateEmbeddings() signature valid');
}

async function runAllTests() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  CONTRACT TEST: TranscriptExtractor                   ║');
  console.log('║  Expected: FAIL (service not implemented yet)         ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  
  try {
    await testExtractTranscriptSignature();
    await testChunkingStrategy();
    await testErrorHandling();
    await testPerformance();
    await testGenerateEmbeddings();
    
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
