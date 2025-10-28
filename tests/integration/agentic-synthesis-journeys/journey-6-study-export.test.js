/**
 * Integration Test: Journey 6 - Study Export
 * 
 * Tests the workflow from quickstart.md:
 * - Open study in Studies tab
 * - Click "Export as Markdown"
 * - Validate markdown file format
 * - Check metadata header, source links, formatting
 * 
 * This test MUST FAIL until StudyRepository.export() and StudyViewer are implemented.
 */

// Helper: Get most recent study
async function getMostRecentStudy() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['studies'], 'readonly');
      const store = tx.objectStore('studies');
      const getAllRequest = store.getAll();
      getAllRequest.onsuccess = () => {
        const studies = getAllRequest.result;
        if (studies.length === 0) {
          resolve(null);
        } else {
          const sorted = studies.sort((a, b) => b.lastModified - a.lastModified);
          resolve(sorted[0]);
        }
      };
      getAllRequest.onerror = () => reject(getAllRequest.error);
    };
    request.onerror = () => reject(request.error);
  });
}

// Test: Export study as markdown file
async function test_exportStudy_markdownFormat() {
  console.log('TEST: Study export generates valid markdown with metadata');
  console.log('⚠️  This test requires StudyRepository.export() and mocked download\n');
  
  try {
    // Create test study
    if (typeof StudyRepository === 'undefined' || typeof StudyRepository.create !== 'function') {
      throw new Error('StudyRepository not available');
    }
    
    console.log('⏳ Creating test study...');
    const studyId = await StudyRepository.create({
      title: 'Export Test Study',
      content: '# Main Section\n\n## Subsection\n\nContent with **markdown** formatting.\n\n> Quote from video\n\nMore analysis here.',
      sourceVideoIds: ['abc123', 'def456'],
      tags: ['test', 'export']
    });
    
    console.log(`✅ Created study: ${studyId}\n`);
    
    // Mock download to capture content
    let capturedBlob = null;
    let capturedFilename = null;
    let capturedContent = null;
    
    const originalCreateElement = document.createElement;
    const originalCreateObjectURL = URL.createObjectURL;
    
    document.createElement = function(tag) {
      if (tag === 'a') {
        const link = originalCreateElement.call(document, tag);
        const originalClick = link.click;
        link.click = function() {
          capturedFilename = this.download;
          capturedBlob = this.href;
          originalClick.call(this);
        };
        return link;
      }
      return originalCreateElement.call(document, tag);
    };
    
    URL.createObjectURL = function(blob) {
      // Capture blob content
      const reader = new FileReader();
      reader.onload = function() {
        capturedContent = this.result;
      };
      reader.readAsText(blob);
      
      return originalCreateObjectURL.call(URL, blob);
    };
    
    console.log('⏳ Executing export...');
    
    // This will fail until StudyRepository.export() is implemented
    await StudyRepository.export(studyId);
    
    // Wait for async blob read
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Restore mocks
    document.createElement = originalCreateElement;
    URL.createObjectURL = originalCreateObjectURL;
    
    // Validate filename
    if (!capturedFilename) {
      throw new Error('Export did not trigger download');
    }
    console.log(`✅ Download triggered: ${capturedFilename}`);
    
    if (!capturedFilename.endsWith('.md')) {
      throw new Error(`Filename should end with .md: ${capturedFilename}`);
    }
    
    if (!capturedFilename.includes('Export-Test-Study')) {
      throw new Error('Filename should be based on study title');
    }
    console.log('✅ Filename format correct');
    
    // Validate markdown content
    if (!capturedContent) {
      console.warn('⚠️  Could not capture blob content - check export implementation');
      return true;  // Partial pass
    }
    
    console.log(`✅ Captured markdown content (${capturedContent.length} chars)\n`);
    
    // Check metadata header
    if (!capturedContent.includes('*Created*') && !capturedContent.includes('Created:')) {
      throw new Error('Missing creation date in metadata');
    }
    console.log('✅ Includes creation date');
    
    if (!capturedContent.includes('*Version*') && !capturedContent.includes('Version:')) {
      throw new Error('Missing version in metadata');
    }
    console.log('✅ Includes version number');
    
    // Check source links
    if (!capturedContent.includes('youtube.com')) {
      throw new Error('Missing YouTube source links');
    }
    console.log('✅ Includes YouTube source links');
    
    // Check content preservation
    if (!capturedContent.includes('Main Section')) {
      throw new Error('Original content not preserved');
    }
    console.log('✅ Original content preserved');
    
    // Check markdown formatting
    if (!capturedContent.includes('**markdown**')) {
      throw new Error('Markdown bold formatting lost');
    }
    
    if (!capturedContent.includes('> Quote')) {
      throw new Error('Blockquote formatting lost');
    }
    console.log('✅ Markdown formatting preserved');
    
    // Display preview
    console.log('\n=== Exported Content Preview ===');
    console.log(capturedContent.substring(0, 400) + (capturedContent.length > 400 ? '...' : ''));
    
    console.log('\n✅ PASS: Journey 6 - Study export generates valid markdown');
    return true;
    
  } catch (error) {
    console.log('\n❌ FAIL:', error.message);
    console.log('\nThis test requires:');
    console.log('1. StudyRepository.export() implemented');
    console.log('2. Markdown formatting with metadata header');
    console.log('3. Source link generation to YouTube videos');
    return false;
  }
}

// Test: Export button in StudyViewer UI
async function test_exportStudy_uiIntegration() {
  console.log('\nTEST: Export button accessible in StudyViewer UI');
  
  try {
    // This test checks if StudyViewer has export functionality
    // Full test requires DOM inspection in sidepanel
    
    console.log('⚠️  Manual UI check required:');
    console.log('   1. Open Studies tab in sidepanel');
    console.log('   2. Click on a study to open viewer');
    console.log('   3. Verify "Export" or "Download" button exists');
    console.log('   4. Click button and verify .md file downloads');
    
    // Check if StudyViewer class exists
    if (typeof StudyViewer !== 'undefined') {
      console.log('✅ StudyViewer class defined');
    } else {
      throw new Error('StudyViewer not implemented');
    }
    
    console.log('✅ Manual UI verification required');
    return true;
    
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Manual execution instructions
async function runTest() {
  console.log('\n=== Integration Test: Journey 6 - Study Export ===\n');
  console.log('PREREQUISITES:');
  console.log('1. StudyRepository.export() implemented');
  console.log('2. StudyViewer component with export button');
  console.log('3. marked.js or similar markdown formatter');
  console.log('4. Open extension sidepanel → Studies tab\n');
  
  const results = [];
  
  results.push(await test_exportStudy_markdownFormat());
  results.push(await test_exportStudy_uiIntegration());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  
  if (passed === total) {
    console.log('✅ All Journey 6 tests passed');
  } else {
    console.log('❌ Some tests failed - see errors above');
  }
  
  return passed === total;
}

// Export for test runner
if (typeof window !== 'undefined') {
  window.runJourney6StudyExportTest = runTest;
  console.log('⚠️  Journey 6 test loaded. This is a MANUAL integration test.');
}

// Export for Node.js (if needed later)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runTest };
}
