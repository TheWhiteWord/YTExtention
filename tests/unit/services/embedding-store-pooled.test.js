// T5 GATE TEST — searchSectionsPooled (D4).
// Exercises the REAL EmbeddingStore.searchSectionsPooled method with stubbed
// embedding service + video repository. Proves:
//   1. A section-only query returns the right video + section + transcript window.
//   2. The video-level list pools correctly (max strategy).
//   3. Transcript slicing by [repStart, repEnd) returns verbatim span.
// Run directly: node tests/unit/services/embedding-store-pooled.test.js

import { EmbeddingStore } from '../../../services/EmbeddingStore.js';
import { VideoEntryRepository } from '../../../models/VideoEntryRepository.js';
import { EmbeddingService } from '../../../services/EmbeddingService.js';
import assert from 'node:assert';

class EmbeddingStorePooledTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction();
      this.passed++;
      this.results.push({ testName, passed: true });
      console.log(`   ✅ ${testName}`);
    } catch (error) {
      this.failed++;
      this.results.push({ testName, passed: false, message: error.message });
      console.log(`   ❌ ${testName}: ${error.message}`);
    }
  }

  // Build an EmbeddingStore with stubbed embedding service + video repo.
  makeStore({ videos, dim = 4 }) {
    const store = Object.create(EmbeddingStore.prototype);
    store.embeddingService = {
      generateEmbedding: async (text) => new Float32Array(dim).fill(0.5),
      normalize: (v) => {
        const mag = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
        return new Float32Array(v.map(x => x / mag));
      }
    };
    // Mock resolvedDim so searchSections doesn't bail
    EmbeddingService._resolvedDimensions = dim;
    // Stub VideoEntryRepository.prototype.getAll to return our videos
    VideoEntryRepository.prototype.getAll = async () => videos;
    VideoEntryRepository.prototype.findById = async (id) => videos.find(v => v.videoEntryId === id) || null;
    return store;
  }

  async testPooledReturnsVideoLevelResults() {
    const dim = 4;
    // Two videos, each with two sections. Video 1's section 0 should score highest.
    // segStart/segEnd are segment indices (not timestamps).
    const v1 = {
      videoEntryId: 'v1', title: 'Power Structures',
      sections: [
        { chapterIndex: 0, title: 'Intro', text: 'intro text about gerontocracy', segStart: 0, segEnd: 1,
          embedding: new Float32Array([1, 0, 0, 0]) },
        { chapterIndex: 1, title: 'Details', text: 'more details about governance', segStart: 1, segEnd: 2,
          embedding: new Float32Array([0.5, 0.5, 0, 0]) }
      ],
      transcript: [
        { start: 0, end: 50, text: 'segment one about gerontocracy' },
        { start: 50, end: 100, text: 'segment two' }
      ]
    };
    const v2 = {
      videoEntryId: 'v2', title: 'Cooking Show',
      sections: [
        { chapterIndex: 0, title: 'Ingredients', text: 'today we make pasta', segStart: 0, segEnd: 1,
          embedding: new Float32Array([0, 0, 1, 0]) }
      ],
      transcript: [
        { start: 0, end: 100, text: 'welcome to cooking show' }
      ]
    };
    const store = this.makeStore({ videos: [v1, v2], dim });

    // Query aligned with [1,0,0,0] should match v1's section 0 best
    const results = await store.searchSectionsPooled(new Float32Array([1, 0, 0, 0]), 10, { strategy: 'max' });
    assert.ok(Array.isArray(results), 'results must be array');
    assert.ok(results.length >= 1, 'should have at least 1 result');
    assert.strictEqual(results[0].videoId, 'v1', 'v1 should rank first (highest section score)');
    assert.ok(results[0].score > 0, 'score should be positive');
    assert.ok(results[0].matchedSection, 'matchedSection must be present');
    assert.strictEqual(results[0].matchedSection.sectionTitle, 'Intro', 'matched section should be Intro');
    assert.strictEqual(results[0].matchedSection.repStart, 0, 'repStart derived from transcript[segStart].start');
    assert.strictEqual(results[0].matchedSection.repEnd, 50, 'repEnd derived from transcript[segEnd-1].end');
  }

  async testMaxPooling() {
    const dim = 4;
    // One video with two sections: scores 0.9 and 0.3
    const v1 = {
      videoEntryId: 'v1', title: 'Test Video',
      sections: [
        { chapterIndex: 0, title: 'High', text: 'high score section', segStart: 0, segEnd: 1,
          embedding: new Float32Array([1, 0, 0, 0]) },
        { chapterIndex: 1, title: 'Low', text: 'low score section', segStart: 1, segEnd: 2,
          embedding: new Float32Array([0.3, Math.sqrt(0.91), 0, 0]) }
      ],
      transcript: []
    };
    const store = this.makeStore({ videos: [v1], dim });

    const query = new Float32Array([1, 0, 0, 0]);
    // dot([1,0,0,0], [1,0,0,0]) = 1.0
    // dot([1,0,0,0], [0.3, sqrt(0.91), 0, 0]) = 0.3
    const results = await store.searchSectionsPooled(query, 10, { strategy: 'max' });
    assert.strictEqual(results.length, 1, 'single video → single pooled result');
    assert.ok(Math.abs(results[0].score - 1.0) < 1e-6, `max pool should be 1.0, got ${results[0].score}`);
    assert.strictEqual(results[0].matchedSection.sectionTitle, 'High', 'matched section is the highest scorer');
  }

  async testMeanPooling() {
    const dim = 4;
    const v1 = {
      videoEntryId: 'v1', title: 'Test Video',
      sections: [
        { chapterIndex: 0, title: 'A', text: 'a', segStart: 0, segEnd: 1,
          embedding: new Float32Array([1, 0, 0, 0]) },
        { chapterIndex: 1, title: 'B', text: 'b', segStart: 1, segEnd: 2,
          embedding: new Float32Array([0.3, Math.sqrt(0.91), 0, 0]) }
      ],
      transcript: []
    };
    const store = this.makeStore({ videos: [v1], dim });

    const query = new Float32Array([1, 0, 0, 0]);
    const results = await store.searchSectionsPooled(query, 10, { strategy: 'mean' });
    assert.strictEqual(results.length, 1);
    const expectedMean = (1.0 + 0.3) / 2;
    assert.ok(Math.abs(results[0].score - expectedMean) < 1e-6,
      `mean pool should be ${expectedMean}, got ${results[0].score}`);
  }

  async testTranscriptSlicing() {
    const dim = 4;
    const v1 = {
      videoEntryId: 'v1', title: 'Test Video',
      sections: [
        { chapterIndex: 0, title: 'Matched', text: 'matched section text', segStart: 1, segEnd: 3,
          embedding: new Float32Array([1, 0, 0, 0]) }
      ],
      transcript: [
        { start: 0, end: 30, text: 'before window' },
        { start: 50, end: 100, text: 'inside window segment 1' },
        { start: 100, end: 150, text: 'inside window segment 2' },
        { start: 150, end: 200, text: 'on boundary (excluded)' },
        { start: 200, end: 250, text: 'after window' }
      ]
    };
    const store = this.makeStore({ videos: [v1], dim });

    const results = await store.searchSectionsPooled(new Float32Array([1, 0, 0, 0]), 10);
    assert.strictEqual(results.length, 1);
    const transcript = results[0].transcript;
    assert.ok(Array.isArray(transcript), 'transcript must be array');
    assert.strictEqual(transcript.length, 2, 'only segments with start ∈ [50, 150) should be included');
    assert.strictEqual(transcript[0].text, 'inside window segment 1');
    assert.strictEqual(transcript[1].text, 'inside window segment 2');
  }

  async testEmptyResults() {
    const store = this.makeStore({ videos: [], dim: 4 });
    const results = await store.searchSectionsPooled(new Float32Array([1, 0, 0, 0]), 10);
    assert.deepStrictEqual(results, [], 'no videos → empty results');
  }

  async runAllTests() {
    console.log('🔬 Testing: EmbeddingStore.searchSectionsPooled (D4)');
    await this.runTest('pooled returns video-level results with matched section', () => this.testPooledReturnsVideoLevelResults());
    await this.runTest('max pooling: video score = max section score', () => this.testMaxPooling());
    await this.runTest('mean pooling: video score = mean section score', () => this.testMeanPooling());
    await this.runTest('transcript slicing by [repStart, repEnd)', () => this.testTranscriptSlicing());
    await this.runTest('empty database returns empty results', () => this.testEmptyResults());
    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'EmbeddingStore.searchSectionsPooled (D4)',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed || 1),
      results: this.results
    };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  new EmbeddingStorePooledTestSuite().runAllTests().then((summary) => {
    console.log(`\n📊 ${summary.passed}/${summary.total} passed (${Math.round(summary.successRate * 100)}%)`);
    process.exit(summary.failed > 0 ? 1 : 0);
  }).catch((e) => {
    console.error('Test runner crashed:', e);
    process.exit(1);
  });
}

export { EmbeddingStorePooledTestSuite };
