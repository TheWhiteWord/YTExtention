#!/usr/bin/env node

/**
 * Node.js Test Runner for VideoEntryRepository v8 Schema (T030)
 * 
 * Runs contract tests for multi-level embeddings:
 * - sections array validation (3-15 sections)
 * - youtubeChapters array validation
 * - embedding normalization enforcement
 */

// Setup fake-indexeddb for Node.js
import 'fake-indexeddb/auto';

// Polyfill crypto.randomUUID for Node.js < 19
if (!globalThis.crypto) {
  globalThis.crypto = {};
}
if (!globalThis.crypto.randomUUID) {
  globalThis.crypto.randomUUID = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };
}

// Import VideoEntryRepository
import { VideoEntryRepository } from '../../../models/VideoEntryRepository.js';

// Make VideoEntryRepository globally available for tests
globalThis.VideoEntryRepository = VideoEntryRepository;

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

// Repository instance
let repoInstance = null;

async function getRepo() {
  if (!repoInstance) {
    repoInstance = new VideoEntryRepository();
    await repoInstance.initialize();
  }
  return repoInstance;
}

async function clearDatabase() {
  const repo = await getRepo();
  const db = await repo.getDatabase();
  await db.clear('videoEntries');
}

// Test 1: Save video with valid sections array
async function test_save_validSections() {
  console.log('\nTEST 1: save() accepts 3-15 sections with normalized embeddings');
  
  await clearDatabase();
  
  try {
    const repo = await getRepo();
    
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
    
    const videoEntry = await repo.create({
      youtubeId: 'test123',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test description',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      canonicalUrl: 'https://youtube.com/watch?v=test123',
      sections: sections,
      youtubeChapters: [],
      aiInsights: {}
    });
    
    if (!Array.isArray(videoEntry.sections) || videoEntry.sections.length !== 3) {
      throw new Error(`Expected 3 sections, got ${videoEntry.sections?.length}`);
    }
    
    for (let i = 0; i < videoEntry.sections.length; i++) {
      const section = videoEntry.sections[i];
      
      if (!(section.embedding instanceof Float32Array) || section.embedding.length !== 768) {
        throw new Error(`Section ${i} embedding invalid`);
      }
      
      const mag = magnitude(section.embedding);
      if (Math.abs(mag - 1.0) > 0.01) {
        throw new Error(`Section ${i} embedding not normalized: ${mag}`);
      }
    }
    
    console.log('✅ PASS');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 2: Save video with YouTube chapters
async function test_save_youtubeChapters() {
  console.log('\nTEST 2: save() stores youtubeChapters with ascending timestamps');
  
  await clearDatabase();
  
  try {
    const repo = await getRepo();
    
    const chapters = [
      { title: 'Intro', startSeconds: 0 },
      { title: 'What is Gerontocracy?', startSeconds: 120 },
      { title: 'Economic Impacts', startSeconds: 540 }
    ];
    
    const videoEntry = await repo.create({
      youtubeId: 'test456',
      title: 'Test Video with Chapters',
      channelTitle: 'Test Channel',
      description: 'Test description',
      publishedAt: new Date().toISOString(),
      durationSeconds: 1200,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      canonicalUrl: 'https://youtube.com/watch?v=test456',
      sections: Array(3).fill(0).map((_, i) => ({
        sectionNumber: i,
        sectionTitle: `Section ${i}`,
        text: 'Content. '.repeat(60),
        embedding: generateNormalizedEmbedding(),
        startChar: i * 540,
        endChar: (i + 1) * 540
      })),
      youtubeChapters: chapters,
      aiInsights: {}
    });
    
    if (!Array.isArray(videoEntry.youtubeChapters) || videoEntry.youtubeChapters.length !== 3) {
      throw new Error('youtubeChapters not stored correctly');
    }
    
    let lastTimestamp = -1;
    for (const chapter of videoEntry.youtubeChapters) {
      if (chapter.startSeconds <= lastTimestamp) {
        throw new Error('Chapter timestamps not ascending');
      }
      lastTimestamp = chapter.startSeconds;
    }
    
    console.log('✅ PASS');
    return true;
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 3: Error on too few sections
async function test_save_tooFewSections() {
  console.log('\nTEST 3: save() throws error when sections < 3');
  
  await clearDatabase();
  
  try {
    const repo = await getRepo();
    
    await repo.create({
      youtubeId: 'test789',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      canonicalUrl: 'https://youtube.com/watch?v=test789',
      sections: [{
        sectionNumber: 0,
        sectionTitle: 'Only Section',
        text: 'Not enough. '.repeat(50),
        embedding: generateNormalizedEmbedding(),
        startChar: 0,
        endChar: 650
      }],
      youtubeChapters: [],
      aiInsights: {}
    });
    
    console.log('❌ FAIL: Should throw on < 3 sections');
    return false;
  } catch (error) {
    if (!error.message.includes('3') || !error.message.toLowerCase().includes('section')) {
      console.log('❌ FAIL: Wrong error:', error.message);
      return false;
    }
    console.log('✅ PASS');
    return true;
  }
}

// Test 4: Error on too many sections
async function test_save_tooManySections() {
  console.log('\nTEST 4: save() throws error when sections > 15');
  
  await clearDatabase();
  
  try {
    const repo = await getRepo();
    
    const sections = Array(16).fill(0).map((_, i) => ({
      sectionNumber: i,
      sectionTitle: `Section ${i}`,
      text: 'Content. '.repeat(60),
      embedding: generateNormalizedEmbedding(),
      startChar: i * 540,
      endChar: (i + 1) * 540
    }));
    
    await repo.create({
      youtubeId: 'test999',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      canonicalUrl: 'https://youtube.com/watch?v=test999',
      sections: sections,
      youtubeChapters: [],
      aiInsights: {}
    });
    
    console.log('❌ FAIL: Should throw on > 15 sections');
    return false;
  } catch (error) {
    if (!error.message.includes('15') || !error.message.toLowerCase().includes('section')) {
      console.log('❌ FAIL: Wrong error:', error.message);
      return false;
    }
    console.log('✅ PASS');
    return true;
  }
}

// Test 5: Error on section embedding not normalized
async function test_save_sectionEmbeddingNotNormalized() {
  console.log('\nTEST 5: save() throws error when section embedding not normalized');
  
  await clearDatabase();
  
  try {
    const repo = await getRepo();
    
    const nonNormalized = new Float32Array(768).fill(2.0);
    
    await repo.create({
      youtubeId: 'test222',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      description: 'Test',
      publishedAt: new Date().toISOString(),
      durationSeconds: 600,
      thumbnailUrl: 'https://example.com/thumb.jpg',
      canonicalUrl: 'https://youtube.com/watch?v=test222',
      sections: [
        {
          sectionNumber: 0,
          sectionTitle: 'Section 1',
          text: 'Content. '.repeat(60),
          embedding: nonNormalized,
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
      youtubeChapters: [],
      aiInsights: {}
    });
    
    console.log('❌ FAIL: Should throw on non-normalized embedding');
    return false;
  } catch (error) {
    if (!error.message.toLowerCase().includes('normal')) {
      console.log('❌ FAIL: Wrong error:', error.message);
      return false;
    }
    console.log('✅ PASS');
    return true;
  }
}

// Run all tests
async function runAllTests() {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║  VideoEntryRepository v8 Schema Tests (T030)              ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  const results = [];
  
  results.push(await test_save_validSections());
  results.push(await test_save_youtubeChapters());
  results.push(await test_save_tooFewSections());
  results.push(await test_save_tooManySections());
  results.push(await test_save_sectionEmbeddingNotNormalized());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log(`║  Results: ${passed}/${total} tests passed${' '.repeat(39 - passed.toString().length - total.toString().length)}║`);
  console.log('╚════════════════════════════════════════════════════════════╝');
  
  if (passed === total) {
    console.log('\n✅ All tests passed - T030 implementation correct!\n');
    process.exit(0);
  } else {
    console.log('\n❌ Some tests failed - review implementation\n');
    process.exit(1);
  }
}

runAllTests().catch(error => {
  console.error('\n❌ Test runner error:', error);
  console.error(error.stack);
  process.exit(1);
});
