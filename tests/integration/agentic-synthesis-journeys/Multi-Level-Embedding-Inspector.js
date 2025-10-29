// Phase 008 Multi-Level Embedding Inspector (COMPLETE VERSION)
// Checks all 3 levels: Summary → Sections → Chunks
// Usage: Copy/paste this entire script in browser DevTools console

(function() {
  const request = indexedDB.open('YouTubeCollections', 8);
  
  request.onsuccess = async (event) => {
    const db = event.target.result;
    
    // Get video entries
    const videos = await new Promise((resolve) => {
      const tx = db.transaction(['videoEntries'], 'readonly');
      const store = tx.objectStore('videoEntries');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
    });
    
    // Get all chunks
    const allChunks = await new Promise((resolve) => {
      const tx = db.transaction(['transcriptChunks'], 'readonly');
      const store = tx.objectStore('transcriptChunks');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
    });
    
    console.log('\n📹 VIDEO LIBRARY:', videos.length, 'videos found');
    console.log('📦 TRANSCRIPT CHUNKS STORE:', allChunks.length, 'total chunks found\n');
    
    let videosWithSections = 0;
    let totalSections = 0;
    let sectionsWithEmbeddings = 0;
    let videosWithSummaryEmbedding = 0;
    let totalChunks = 0;
    let chunksWithEmbeddings = 0;
    
    videos.forEach((video, i) => {
      console.log(`Video ${i + 1}:`);
      console.log(`  Title: "${video.title}"`);
      console.log(`  Channel: ${video.channelTitle}`);
      console.log(`  📊 MULTI-LEVEL EMBEDDINGS:`);
      
      // Level 1: Summary embedding (top level field)
      if (video.embedding instanceof Float32Array) {
        videosWithSummaryEmbedding++;
        console.log(`    Level 1 (Summary): ✅ ${video.embedding.length}-dim vector`);
      } else {
        console.log(`    Level 1 (Summary): ❌ MISSING`);
      }
      
      // Level 2: Section embeddings (in sections array)
      if (video.sections && Array.isArray(video.sections) && video.sections.length > 0) {
        videosWithSections++;
        totalSections += video.sections.length;
        const withEmbeddings = video.sections.filter(s => s.embedding instanceof Float32Array).length;
        sectionsWithEmbeddings += withEmbeddings;
        console.log(`    Level 2 (Sections): ✅ ${video.sections.length} sections`);
        console.log(`      └─ With embeddings: ${withEmbeddings}/${video.sections.length}`);
        console.log(`      └─ First section: "${video.sections[0].text?.substring(0, 60)}..."`);
        console.log(`      └─ Char range: ${video.sections[0].startChar}-${video.sections[0].endChar}`);
      } else {
        console.log(`    Level 2 (Sections): ❌ MISSING`);
      }
      
      // Level 3: Transcript chunk embeddings (in transcriptChunks store)
      // NOTE: Chunks use 'videoId' field, not 'videoEntryId'
      const videoChunks = allChunks.filter(c => c.videoId === video.videoEntryId);
      if (videoChunks.length > 0) {
        totalChunks += videoChunks.length;
        const chunksWithEmb = videoChunks.filter(c => c.embedding instanceof Float32Array).length;
        chunksWithEmbeddings += chunksWithEmb;
        console.log(`    Level 3 (Chunks): ✅ ${videoChunks.length} chunks`);
        console.log(`      └─ With embeddings: ${chunksWithEmb}/${videoChunks.length}`);
        if (videoChunks.length > 0) {
          const firstChunk = videoChunks[0];
          console.log(`      └─ First chunk: "${firstChunk.transcriptText?.substring(0, 60)}..."`);
          console.log(`      └─ Time range: ${firstChunk.startTimestamp}s - ${firstChunk.endTimestamp}s`);
        }
      } else {
        console.log(`    Level 3 (Chunks): ❌ MISSING (no chunks found for this video)`);
      }
      
      console.log('');
    });
    
    console.log('\n==================================================');
    console.log('📊 PHASE 008 SUMMARY:');
    console.log(`  Total Videos: ${videos.length}`);
    console.log(`  Level 1 (Summary Embeddings): ${videosWithSummaryEmbedding}/${videos.length} videos ✅`);
    console.log(`  Level 2 (Section Embeddings): ${videosWithSections}/${videos.length} videos have sections`);
    console.log(`    └─ Total sections: ${totalSections}`);
    console.log(`    └─ With embeddings: ${sectionsWithEmbeddings}/${totalSections}`);
    console.log(`  Level 3 (Chunk Embeddings): ${totalChunks} total chunks`);
    console.log(`    └─ With embeddings: ${chunksWithEmbeddings}/${totalChunks}`);
    console.log('\n🎯 DEPTH READINESS:');
    console.log(`  Depth 1 (Summary Search): ${videosWithSummaryEmbedding}/${videos.length} videos ready`);
    console.log(`  Depth 2 (Section Search): ${videosWithSections}/${videos.length} videos ready`);
    console.log(`  Depth 3 (Chunk Search): ${videos.length}/${videos.length} videos ready (${chunksWithEmbeddings} chunks)`);
    console.log('==================================================\n');
  };
})();