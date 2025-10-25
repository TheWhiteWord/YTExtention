/**
 * Manual Test: SPA Navigation Debounce
 * Task: T025 - Test 500ms debounce for rapid video navigation
 * 
 * This is a manual test because it requires timing validation.
 * Run in browser console on a YouTube video page.
 */

console.log('🧪 SPA Navigation Debounce Test (T025)');
console.log('=========================================\n');

// Test 1: Single extraction (no debounce needed)
console.log('Test 1: Single extraction');
console.log('Expected: Extraction happens after 500ms');

const extractor = new YouTubeExtractor();
let extractionCount = 0;

extractor.extractWithDebounce('dQw4w9WgXcQ', {}, (err, metadata) => {
  if (err) {
    console.error('❌ Test 1 FAILED:', err);
  } else {
    extractionCount++;
    console.log(`✅ Test 1 PASSED: Extraction completed (count: ${extractionCount})`);
    console.log(`   Video: ${metadata.title}\n`);
    
    // Test 2: Rapid navigation (A → B → C)
    setTimeout(() => {
      console.log('Test 2: Rapid navigation (A → B → C within 500ms)');
      console.log('Expected: Only Video C extracted (2 aborts + 1 extraction)');
      
      extractionCount = 0;
      
      // Navigate to Video A (will be aborted)
      extractor.extractWithDebounce('videoA', {}, (err, metadata) => {
        console.error('❌ Test 2 FAILED: Video A should have been aborted');
      });
      
      // Navigate to Video B after 100ms (will abort A, then be aborted by C)
      setTimeout(() => {
        extractor.extractWithDebounce('videoB', {}, (err, metadata) => {
          console.error('❌ Test 2 FAILED: Video B should have been aborted');
        });
      }, 100);
      
      // Navigate to Video C after 200ms (will abort B, then complete)
      setTimeout(() => {
        extractor.extractWithDebounce('jNQXAC9IVRw', {}, (err, metadata) => {
          if (err) {
            console.error('❌ Test 2 FAILED:', err);
          } else {
            extractionCount++;
            console.log(`✅ Test 2 PASSED: Only Video C extracted (aborted A & B)`);
            console.log(`   Video: ${metadata.title}`);
            console.log(`   Extraction count: ${extractionCount} (should be 1)\n`);
            
            console.log('All tests complete!');
          }
        });
      }, 200);
    }, 1000);
  }
});

console.log('\n⏱️ Waiting for debounce timer (500ms)...\n');

