// Run this in the SERVICE WORKER console to delete orphaned chunks
// chrome://extensions/ → Click "service worker" → Paste this script

console.log('🧹 Cleaning up orphaned transcript chunks...');

const dbRequest = indexedDB.open('YouTubeCollections', 8);

dbRequest.onsuccess = async (event) => {
  const db = event.target.result;
  
  // Get all videos and chunks
  const videoTx = db.transaction(['videoEntries'], 'readonly');
  const videoStore = videoTx.objectStore('videoEntries');
  const videos = await new Promise((resolve) => {
    const req = videoStore.getAll();
    req.onsuccess = () => resolve(req.result);
  });
  
  const chunkTx = db.transaction(['transcriptChunks'], 'readonly');
  const chunkStore = chunkTx.objectStore('transcriptChunks');
  const chunks = await new Promise((resolve) => {
    const req = chunkStore.getAll();
    req.onsuccess = () => resolve(req.result);
  });
  
  console.log(`📹 Videos: ${videos.length}`);
  console.log(`🧩 Chunks: ${chunks.length}`);
  
  // Find orphaned chunks
  const videoIds = new Set(videos.map(v => v.videoEntryId));
  const orphaned = chunks.filter(c => !videoIds.has(c.videoId));
  
  console.log(`❌ Orphaned chunks: ${orphaned.length}`);
  
  if (orphaned.length === 0) {
    console.log('✅ No orphaned chunks found!');
    db.close();
    return;
  }
  
  // Delete orphaned chunks
  console.log('🗑️ Deleting orphaned chunks...');
  
  const deleteTx = db.transaction(['transcriptChunks'], 'readwrite');
  const deleteStore = deleteTx.objectStore('transcriptChunks');
  
  let deleted = 0;
  for (const chunk of orphaned) {
    await new Promise((resolve) => {
      const req = deleteStore.delete([chunk.videoId, chunk.chunkNumber]);
      req.onsuccess = () => {
        deleted++;
        resolve();
      };
    });
  }
  
  await new Promise((resolve) => {
    deleteTx.oncomplete = resolve;
  });
  
  console.log(`✅ Deleted ${deleted} orphaned chunks`);
  console.log('🎉 Cleanup complete!');
  
  // Verify
  const verifyTx = db.transaction(['transcriptChunks'], 'readonly');
  const verifyStore = verifyTx.objectStore('transcriptChunks');
  const remaining = await new Promise((resolve) => {
    const req = verifyStore.getAll();
    req.onsuccess = () => resolve(req.result);
  });
  
  console.log(`📊 Remaining chunks: ${remaining.length}`);
  
  db.close();
};

dbRequest.onerror = () => {
  console.error('❌ Failed to open database:', dbRequest.error);
};
