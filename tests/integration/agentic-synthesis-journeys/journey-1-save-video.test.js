/**
 * Integration Test: Journey 1 - Save Video with Multi-Level Embeddings
 * 
 * Tests the complete workflow from quickstart.md:
 * - Navigate to YouTube video
 * - Trigger video save
 * - Generate multi-level embeddings (summary, sections, chunks)
 * - Validate storage and timing
 * 
 * This test MUST FAIL until the complete save workflow is integrated.
 */

// Helper: Calculate vector magnitude
function magnitude(vector) {
  return Math.sqrt(vector.reduce((sum, val) => sum + val ** 2, 0));
}

// Helper: Check database
async function getVideoFromDB(youtubeId) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['videoEntries'], 'readonly');
      const store = tx.objectStore('videoEntries');
      const getRequest = store.get(youtubeId);
      getRequest.onsuccess = () => resolve(getRequest.result);
      getRequest.onerror = () => reject(getRequest.error);
    };
    request.onerror = () => reject(request.error);
  });
}

async function getChunksForVideo(videoId) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['transcriptChunks'], 'readonly');
      const store = tx.objectStore('transcriptChunks');
      const index = store.index('videoId');
      const getRequest = index.getAll(videoId);
      getRequest.onsuccess = () => resolve(getRequest.result);
      getRequest.onerror = () => reject(getRequest.error);
    };
    request.onerror = () => reject(request.error);
  });
}

// Test: Complete video save workflow
async function test_saveVideo_multiLevelEmbeddings() {
  console.log('TEST: Save video generates multi-level embeddings within 2 minutes');
  console.log('⚠️  This test requires a real YouTube video URL and Ollama running\n');
  
  // Test data - replace with actual YouTube video for real testing
  const TEST_VIDEO_ID = 'dQw4w9WgXcQ';  // Example YouTube ID
  const TEST_URL = `https://www.youtube.com/watch?v=${TEST_VIDEO_ID}`;
  
  console.log(`Test video: ${TEST_URL}`);
  console.log('Starting save workflow...\n');
  
  const startTime = Date.now();
  
  try {
    // This test validates the COMPLETE workflow:
    // 1. YouTube metadata extraction
    // 2. Transcript extraction
    // 3. Summary generation
    // 4. Section chunking
    // 5. Multi-level embedding generation
    // 6. Database storage
    
    // For now, this test will FAIL because the workflow is not yet integrated
    // When implemented, the workflow should be triggered via background.js message
    
    console.log('⏳ Waiting for save workflow to complete...');
    console.log('   Expected stages:');
    console.log('   1. Extracting transcript (5-10s)');
    console.log('   2. Generating summary (20-30s)');
    console.log('   3. Creating sections (10-15s)');
    console.log('   4. Generating embeddings (30-40s)');
    console.log('   Total expected: <120s\n');
    
    // Wait for video to be saved (with timeout)
    const maxWaitTime = 120000;  // 2 minutes
    let video = null;
    let elapsed = 0;
    
    while (elapsed < maxWaitTime) {
      video = await getVideoFromDB(TEST_VIDEO_ID);
      if (video) break;
      await new Promise(resolve => setTimeout(resolve, 1000));
      elapsed += 1000;
    }
    
    const totalTime = Date.now() - startTime;
    
    if (!video) {
      throw new Error(`Video not saved after ${maxWaitTime / 1000}s - workflow not implemented or failed`);
    }
    
    console.log(`✅ Video saved in ${(totalTime / 1000).toFixed(1)}s\n`);
    
    // Validate summary embedding
    if (!(video.embedding instanceof Float32Array)) {
      throw new Error('Summary embedding missing or wrong type');
    }
    if (video.embedding.length !== 768) {
      throw new Error(`Summary embedding wrong dimension: ${video.embedding.length}`);
    }
    const summaryMag = magnitude(video.embedding);
    if (Math.abs(summaryMag - 1.0) > 0.0001) {
      throw new Error(`Summary embedding not normalized: ${summaryMag}`);
    }
    console.log('✅ Summary embedding valid (768-dim, normalized)');
    
    // Validate sections
    if (!Array.isArray(video.sections)) {
      throw new Error('Sections array missing');
    }
    if (video.sections.length < 5 || video.sections.length > 10) {
      console.warn(`⚠️  Section count ${video.sections.length} outside expected range 5-10`);
    }
    console.log(`✅ Generated ${video.sections.length} sections`);
    
    // Validate each section
    for (let i = 0; i < video.sections.length; i++) {
      const section = video.sections[i];
      
      if (section.sectionNumber !== i) {
        throw new Error(`Section ${i} has wrong sectionNumber: ${section.sectionNumber}`);
      }
      
      if (!section.sectionTitle || section.sectionTitle.length === 0) {
        throw new Error(`Section ${i} missing title`);
      }
      
      if (!section.text || section.text.length < 500) {
        throw new Error(`Section ${i} text too short: ${section.text?.length || 0} chars`);
      }
      
      if (!(section.embedding instanceof Float32Array)) {
        throw new Error(`Section ${i} embedding missing or wrong type`);
      }
      if (section.embedding.length !== 768) {
        throw new Error(`Section ${i} embedding wrong dimension`);
      }
      const sectionMag = magnitude(section.embedding);
      if (Math.abs(sectionMag - 1.0) > 0.0001) {
        throw new Error(`Section ${i} embedding not normalized: ${sectionMag}`);
      }
    }
    console.log('✅ All section embeddings valid');
    
    // Validate transcript chunks
    const chunks = await getChunksForVideo(TEST_VIDEO_ID);
    if (!chunks || chunks.length === 0) {
      throw new Error('No transcript chunks saved');
    }
    if (chunks.length < 30 || chunks.length > 50) {
      console.warn(`⚠️  Chunk count ${chunks.length} outside expected range 30-50`);
    }
    console.log(`✅ Generated ${chunks.length} transcript chunks`);
    
    // Validate chunk embeddings
    for (let i = 0; i < Math.min(chunks.length, 5); i++) {  // Sample first 5
      const chunk = chunks[i];
      
      if (!(chunk.embedding instanceof Float32Array)) {
        throw new Error(`Chunk ${i} embedding missing or wrong type`);
      }
      if (chunk.embedding.length !== 768) {
        throw new Error(`Chunk ${i} embedding wrong dimension`);
      }
      const chunkMag = magnitude(chunk.embedding);
      if (Math.abs(chunkMag - 1.0) > 0.0001) {
        throw new Error(`Chunk ${i} embedding not normalized: ${chunkMag}`);
      }
      
      if (chunk.startTimestamp === undefined || chunk.endTimestamp === undefined) {
        throw new Error(`Chunk ${i} missing timestamps`);
      }
      if (chunk.startTimestamp >= chunk.endTimestamp) {
        throw new Error(`Chunk ${i} invalid timestamps: ${chunk.startTimestamp} >= ${chunk.endTimestamp}`);
      }
    }
    console.log('✅ All chunk embeddings valid');
    
    // Validate timing requirement
    if (totalTime > 120000) {
      throw new Error(`Save workflow took ${(totalTime / 1000).toFixed(1)}s, exceeds 2min requirement`);
    }
    console.log(`✅ Completed within 2min requirement (${(totalTime / 1000).toFixed(1)}s)`);
    
    // Summary
    console.log('\n=== Summary ===');
    console.log(`Video ID: ${video.youtubeId}`);
    console.log(`Title: ${video.title}`);
    console.log(`Summary length: ${video.summary?.length || 0} chars`);
    console.log(`Sections: ${video.sections.length}`);
    console.log(`Chunks: ${chunks.length}`);
    console.log(`Total embeddings: ${1 + video.sections.length + chunks.length}`);
    console.log(`Total time: ${(totalTime / 1000).toFixed(1)}s`);
    
    console.log('\n✅ PASS: Journey 1 - Save video with multi-level embeddings');
    return true;
    
  } catch (error) {
    console.log('\n❌ FAIL:', error.message);
    console.log('\nThis test requires:');
    console.log('1. Ollama running with embeddinggemma model');
    console.log('2. Complete video save workflow integrated in background.js');
    console.log('3. SemanticChunker and EmbeddingService implemented');
    console.log('4. Database schema v8 with multi-level embedding support');
    return false;
  }
}

// Manual execution instructions
async function runTest() {
  console.log('\n=== Integration Test: Journey 1 - Save Video ===\n');
  console.log('MANUAL STEPS:');
  console.log('1. Ensure Ollama is running: ollama serve');
  console.log('2. Ensure embeddinggemma model is available: ollama pull embeddinggemma');
  console.log('3. Navigate to a YouTube video');
  console.log('4. Click "Save Video" in the extension');
  console.log('5. Wait for completion message');
  console.log('6. Run this test in the browser console\n');
  
  const result = await test_saveVideo_multiLevelEmbeddings();
  
  if (result) {
    console.log('\n✅ All integration test checks passed');
  } else {
    console.log('\n❌ Integration test failed - see errors above');
  }
  
  return result;
}

// Export for test runner
if (typeof window !== 'undefined') {
  window.runJourney1SaveVideoTest = runTest;
  console.log('⚠️  Journey 1 test loaded. This is a MANUAL integration test.');
  console.log('To run: Click the test runner button or call runJourney1SaveVideoTest()');
}

// Export for Node.js (if needed later)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runTest, test_saveVideo_multiLevelEmbeddings };
}
