/**
 * Contract Test: VideoEntryRepository v8 Schema (T030)
 * 
 * Tests the contract for multi-level embeddings:
 * - sections array with embeddings (3-15 sections)
 * - youtubeChapters array
 * - embedding normalization validation
 * 
 * This test validates T030 implementation.
 */

// Helper: Calculate vector norm
function magnitude(vector) {
  return Math.sqrt(vector.reduce((sum, val) => sum + val ** 2, 0));
}

// Helper: Generate normalized random embedding
function generateNormalizedEmbedding() {
  const raw = new Array(768).fill(0).map(() => Math.random() - 0.5);
  const mag = magnitude(raw);
  return new Float32Array(raw.map(v => v / mag));
}

// Test database helper
async function clearDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('YouTubeCollections');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function initDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      
      if (!db.objectStoreNames.contains('videoEntries')) {
        const store = db.createObjectStore('videoEntries', { keyPath: 'youtubeId' });
        store.createIndex('title', 'title', { unique: false });
        store.createIndex('savedDate', 'savedDate', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Test 1: Save video with valid sections array (3-15 sections)
async function test_save_validSections() {
  console.log('TEST: save() accepts 3-15 sections with normalized embeddings');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    // This will fail until VideoEntryRepository supports sections array
    const sections = [
      {
        sectionNumber: 0,
        sectionTitle: 'Introduction to Gerontocracy',
        text: 'Gerontocracy refers to rule by the elderly. '.repeat(20), // ~900 chars
        embedding: generateNormalizedEmbedding(),
        startChar: 0,
        endChar: 900
      },
      {
        sectionNumber: 1,
        sectionTitle: 'Economic Control Mechanisms',
        text: 'The elderly maintain power through property ownership. '.repeat(30), // ~1650 chars
        embedding: generateNormalizedEmbedding(),
        startChar: 900,
        endChar: 2550
      },
      {
        sectionNumber: 2,
        sectionTitle: 'Political Influence',
        text: 'Voting patterns skew towards older demographics. '.repeat(25), // ~1250 chars
        embedding: generateNormalizedEmbedding(),
        startChar: 2550,
        endChar: 3800
      }
    ];
    
    const videoEntry = await VideoEntryRepository.create({
      youtubeId: 'test123',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test description',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      sections: sections,
      youtubeChapters: [],
      aiInsights: {}
    });
    
    // Validate sections stored correctly
    if (!Array.isArray(videoEntry.sections)) {
      throw new Error('sections should be an array');
    }
    
    if (videoEntry.sections.length !== 3) {
      throw new Error(`Expected 3 sections, got ${videoEntry.sections.length}`);
    }
    
    // Validate each section
    for (let i = 0; i < videoEntry.sections.length; i++) {
      const section = videoEntry.sections[i];
      
      if (section.sectionNumber !== i) {
        throw new Error(`Section ${i} has wrong sectionNumber: ${section.sectionNumber}`);
      }
      
      if (!section.sectionTitle || typeof section.sectionTitle !== 'string') {
        throw new Error(`Section ${i} missing sectionTitle`);
      }
      
      if (!section.text || typeof section.text !== 'string') {
        throw new Error(`Section ${i} missing text`);
      }
      
      if (section.text.length < 500 || section.text.length > 3000) {
        throw new Error(`Section ${i} text length out of range: ${section.text.length}`);
      }
      
      if (!(section.embedding instanceof Float32Array)) {
        throw new Error(`Section ${i} embedding is not Float32Array`);
      }
      
      if (section.embedding.length !== 768) {
        throw new Error(`Section ${i} embedding has wrong length: ${section.embedding.length}`);
      }
      
      const mag = magnitude(section.embedding);
      if (Math.abs(mag - 1.0) > 0.01) {
        throw new Error(`Section ${i} embedding not normalized: magnitude = ${mag}`);
      }
    }
    
    console.log('✅ PASS: save() stores sections correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 2: Save video with YouTube chapters
async function test_save_youtubeChapters() {
  console.log('TEST: save() stores youtubeChapters with ascending timestamps');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    // This will fail until VideoEntryRepository supports youtubeChapters
    const chapters = [
      { title: 'Intro', startSeconds: 0 },
      { title: 'What is Gerontocracy?', startSeconds: 120 },
      { title: 'Economic Impacts', startSeconds: 540 },
      { title: 'Political Consequences', startSeconds: 900 }
    ];
    
    const videoEntry = await VideoEntryRepository.create({
      youtubeId: 'test456',
      title: 'Test Video with Chapters',
      channelTitle: 'Test Channel',
      description: 'Test description',
      publishedAt: new Date().toISOString(),
      durationSeconds: 1200,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      sections: [
        {
          sectionNumber: 0,
          sectionTitle: 'Section 1',
          text: 'Content here. '.repeat(50),
          embedding: generateNormalizedEmbedding(),
          startChar: 0,
          endChar: 750
        },
        {
          sectionNumber: 1,
          sectionTitle: 'Section 2',
          text: 'More content. '.repeat(50),
          embedding: generateNormalizedEmbedding(),
          startChar: 750,
          endChar: 1500
        },
        {
          sectionNumber: 2,
          sectionTitle: 'Section 3',
          text: 'Final content. '.repeat(50),
          embedding: generateNormalizedEmbedding(),
          startChar: 1500,
          endChar: 2250
        }
      ],
      youtubeChapters: chapters,
      aiInsights: {}
    });
    
    // Validate chapters stored correctly
    if (!Array.isArray(videoEntry.youtubeChapters)) {
      throw new Error('youtubeChapters should be an array');
    }
    
    if (videoEntry.youtubeChapters.length !== 4) {
      throw new Error(`Expected 4 chapters, got ${videoEntry.youtubeChapters.length}`);
    }
    
    // Validate ascending timestamps
    let lastTimestamp = -1;
    for (let i = 0; i < videoEntry.youtubeChapters.length; i++) {
      const chapter = videoEntry.youtubeChapters[i];
      
      if (!chapter.title || typeof chapter.title !== 'string') {
        throw new Error(`Chapter ${i} missing title`);
      }
      
      if (typeof chapter.startSeconds !== 'number' || chapter.startSeconds < 0) {
        throw new Error(`Chapter ${i} has invalid startSeconds: ${chapter.startSeconds}`);
      }
      
      if (chapter.startSeconds <= lastTimestamp) {
        throw new Error(`Chapter ${i} timestamps not ascending: ${chapter.startSeconds} <= ${lastTimestamp}`);
      }
      
      lastTimestamp = chapter.startSeconds;
    }
    
    console.log('✅ PASS: save() stores youtubeChapters correctly');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    return false;
  }
}

// Test 3: Error on too few sections (< 3)
async function test_save_tooFewSections() {
  console.log('TEST: save() throws error when sections < 3');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    // This will fail until VideoEntryRepository validates section count
    await VideoEntryRepository.create({
      youtubeId: 'test789',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      sections: [
        {
          sectionNumber: 0,
          sectionTitle: 'Only Section',
          text: 'Not enough sections. '.repeat(30),
          embedding: generateNormalizedEmbedding(),
          startChar: 0,
          endChar: 630
        }
      ],
      youtubeChapters: [],
      aiInsights: {}
    });
    
    console.log('❌ FAIL: Should throw on < 3 sections');
    return false;
  } catch (error) {
    if (!error.message.includes('3') || !error.message.toLowerCase().includes('section')) {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
    console.log('✅ PASS: save() validates minimum section count');
    return true;
  }
}

// Test 4: Error on too many sections (> 15)
async function test_save_tooManySections() {
  console.log('TEST: save() throws error when sections > 15');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    // Create 16 sections (too many)
    const sections = [];
    for (let i = 0; i < 16; i++) {
      sections.push({
        sectionNumber: i,
        sectionTitle: `Section ${i}`,
        text: 'Content here. '.repeat(50),
        embedding: generateNormalizedEmbedding(),
        startChar: i * 750,
        endChar: (i + 1) * 750
      });
    }
    
    await VideoEntryRepository.create({
      youtubeId: 'test999',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      sections: sections,
      youtubeChapters: [],
      aiInsights: {}
    });
    
    console.log('❌ FAIL: Should throw on > 15 sections');
    return false;
  } catch (error) {
    if (!error.message.includes('15') || !error.message.toLowerCase().includes('section')) {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
    console.log('✅ PASS: save() validates maximum section count');
    return true;
  }
}

// Test 5: Error on section text too short (< 500 chars)
async function test_save_sectionTextTooShort() {
  console.log('TEST: save() throws error when section text < 500 chars');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    await VideoEntryRepository.create({
      youtubeId: 'test111',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      sections: [
        {
          sectionNumber: 0,
          sectionTitle: 'Section 1',
          text: 'Too short', // Only 9 chars
          embedding: generateNormalizedEmbedding(),
          startChar: 0,
          endChar: 9
        },
        {
          sectionNumber: 1,
          sectionTitle: 'Section 2',
          text: 'Valid content. '.repeat(50),
          embedding: generateNormalizedEmbedding(),
          startChar: 9,
          endChar: 759
        },
        {
          sectionNumber: 2,
          sectionTitle: 'Section 3',
          text: 'Valid content. '.repeat(50),
          embedding: generateNormalizedEmbedding(),
          startChar: 759,
          endChar: 1509
        }
      ],
      youtubeChapters: [],
      aiInsights: {}
    });
    
    console.log('❌ FAIL: Should throw on section text < 500 chars');
    return false;
  } catch (error) {
    if (!error.message.includes('500') || !error.message.toLowerCase().includes('char')) {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
    console.log('✅ PASS: save() validates minimum section text length');
    return true;
  }
}

// Test 6: Error on section embedding not normalized
async function test_save_sectionEmbeddingNotNormalized() {
  console.log('TEST: save() throws error when section embedding not normalized');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    // Create non-normalized embedding (magnitude != 1.0)
    const nonNormalized = new Float32Array(768).fill(2.0); // All values = 2.0
    
    await VideoEntryRepository.create({
      youtubeId: 'test222',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      sections: [
        {
          sectionNumber: 0,
          sectionTitle: 'Section 1',
          text: 'Content here. '.repeat(50),
          embedding: nonNormalized, // Not normalized!
          startChar: 0,
          endChar: 750
        },
        {
          sectionNumber: 1,
          sectionTitle: 'Section 2',
          text: 'Content here. '.repeat(50),
          embedding: generateNormalizedEmbedding(),
          startChar: 750,
          endChar: 1500
        },
        {
          sectionNumber: 2,
          sectionTitle: 'Section 3',
          text: 'Content here. '.repeat(50),
          embedding: generateNormalizedEmbedding(),
          startChar: 1500,
          endChar: 2250
        }
      ],
      youtubeChapters: [],
      aiInsights: {}
    });
    
    console.log('❌ FAIL: Should throw on non-normalized embedding');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('normal')) {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
    console.log('✅ PASS: save() validates embedding normalization');
    return true;
  }
}

// Test 7: Error on chapter timestamps not ascending
async function test_save_chaptersNotAscending() {
  console.log('TEST: save() throws error when chapter timestamps not ascending');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const badChapters = [
      { title: 'Intro', startSeconds: 0 },
      { title: 'Chapter 2', startSeconds: 120 },
      { title: 'Chapter 3', startSeconds: 100 } // WRONG: 100 < 120
    ];
    
    await VideoEntryRepository.create({
      youtubeId: 'test333',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      sections: [
        {
          sectionNumber: 0,
          sectionTitle: 'Section 1',
          text: 'Content. '.repeat(60),
          embedding: generateNormalizedEmbedding(),
          startChar: 0,
          endChar: 540
        },
        {
          sectionNumber: 1,
          sectionTitle: 'Section 2',
          text: 'Content. '.repeat(60),
          embedding: generateNormalizedEmbedding(),
          startChar: 540,
          endChar: 1080
        },
        {
          sectionNumber: 2,
          sectionTitle: 'Section 3',
          text: 'Content. '.repeat(60),
          embedding: generateNormalizedEmbedding(),
          startChar: 1080,
          endChar: 1620
        }
      ],
      youtubeChapters: badChapters,
      aiInsights: {}
    });
    
    console.log('❌ FAIL: Should throw on non-ascending chapter timestamps');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('ascend') && !error.message.toLowerCase().includes('timestamp')) {
      console.log('❌ FAIL: Wrong error message:', error.message);
      return false;
    }
    console.log('✅ PASS: save() validates chapter timestamp order');
    return true;
  }
}

// Run all tests
async function runAllTests() {
  console.log('\n=== VideoEntryRepository v8 Schema Tests (T030) ===\n');
  
  const results = [];
  
  results.push(await test_save_validSections());
  results.push(await test_save_youtubeChapters());
  results.push(await test_save_tooFewSections());
  results.push(await test_save_tooManySections());
  results.push(await test_save_sectionTextTooShort());
  results.push(await test_save_sectionEmbeddingNotNormalized());
  results.push(await test_save_chaptersNotAscending());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log(`\n=== Results: ${passed}/${total} tests passed ===`);
  
  if (passed === total) {
    console.log('✅ All contract tests passed');
  } else {
    console.log('❌ Some tests failed - T030 implementation incomplete');
  }
  
  return passed === total;
}

// Export for test runner
if (typeof window !== 'undefined') {
  window.runVideoEntryRepositoryV8Tests = runAllTests;
}

// Export for Node.js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runAllTests };
}
