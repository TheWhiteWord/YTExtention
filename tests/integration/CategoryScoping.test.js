// Task 5 Tests: Category Scoping
// Tests VideoEntryRepository.getVideoIdsByCategoryId, EmbeddingStore.allowedIds,
// AnalysisPipeline category scoping, and CategoryRepository.findSimilarCategories.

import { saveActiveProfile } from '../../services/ProviderProfile.js';
import { setupMockIDB, default as mockIDB } from '../mocks/idb-mock.js';
import { VideoEntryRepository } from '../../models/VideoEntryRepository.js';
import { EmbeddingStore } from '../../services/EmbeddingStore.js';
import { EmbeddingService } from '../../services/EmbeddingService.js';
import { CategoryRepository } from '../../models/CategoryRepository.js';
import AnalysisPipeline from '../../services/pipelines/AnalysisPipeline.js';

const DIM = 768;

// Set static state for searchSummaries
EmbeddingService._resolvedDimensions = DIM;
EmbeddingService._resolvedModel = 'test-model';

// Seed a provider profile so resolveTaskCall works
await saveActiveProfile({
  preset: 'Toolbox',
  baseUrl: 'http://127.0.0.1:8000',
  model: 'qwen-4b',
  embedModel: 'embedding'
});

setupMockIDB();

// Seed test data directly into the mock DB
const CATEGORY_A = 'cat-a-001';
const CATEGORY_B = 'cat-b-002';

const testVideos = [
  { videoEntryId: 'v1', title: 'React Hooks Tutorial', embedding: new Float32Array(DIM).fill(0.1), aiInsights: { summary: 'React hooks', suggestedCategoryId: CATEGORY_A } },
  { videoEntryId: 'v2', title: 'Vue Composition API', embedding: new Float32Array(DIM).fill(0.15), aiInsights: { summary: 'Vue composition', suggestedCategoryId: CATEGORY_A } },
  { videoEntryId: 'v3', title: 'Python ML Intro', embedding: new Float32Array(DIM).fill(0.2), aiInsights: { summary: 'Python ML', suggestedCategoryId: CATEGORY_B } },
  { videoEntryId: 'v4', title: 'Rust Basics', embedding: new Float32Array(DIM).fill(0.05), aiInsights: { summary: 'Rust intro', suggestedCategoryId: null } }
];

async function seedTestData() {
  const videoRepo = new VideoEntryRepository();
  await videoRepo.initialize();

  const db = await mockIDB.openDB('YouTubeCollections', 11, {
    upgrade: (db) => {
      if (!db.objectStoreNames.contains('videoEntries')) {
        db.createObjectStore('videoEntries', { keyPath: 'videoEntryId' });
      }
    }
  });

  for (const v of testVideos) {
    await db.add('videoEntries', {
      ...v,
      youtubeId: `yt_${v.videoEntryId}`,
      embeddingModel: 'test-model',
      embeddingDim: DIM,
      collections: []
    });
  }
}

// Mock embedding service
const mockEmbeddingService = {
  generateEmbedding: async () => new Float32Array(DIM).fill(0.1),
  normalize: (embedding) => {
    const norm = Math.sqrt(embedding.reduce((s, v) => s + v * v, 0));
    return norm > 0 ? embedding.map(v => v / norm) : embedding;
  },
  resolvedDim: DIM,
  resolvedModel: 'test-model'
};

// Mock AI client
const mockAiClient = {
  generate: async (model, prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('Group these chunks')) return { content: '{"Theme A": [1]}' };
      if (prompt.includes('Respond ONLY with JSON')) return { content: '{"queries": ["refined"]}' };
      if (prompt.includes('Generate 3-5 relevant tags')) return { content: '["tag1"]' };
      return { content: '[1]' };
    }
    if (prompt.includes('determine if it is highly relevant')) return { content: '{"verified": [1]}' };
    return { content: 'Generated analysis content' };
  }
};

class CategoryScopingTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
  }

  async runTest(testName, testFunction) {
    try {
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error.message);
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);

    if (passed) {
      this.passed++;
      console.log(`  ✅ ${testName}`);
    } else {
      this.failed++;
      console.error(`  ❌ ${testName}: ${message}`);
    }
  }

  assert(condition, msg) {
    if (!condition) throw new Error(msg || 'Assertion failed');
  }

  async runAllTests() {
    console.log('\n🧪 Task 5: Category Scoping Tests\n');

    await seedTestData();

    // ========== Test Group 1: VideoEntryRepository.getVideoIdsByCategoryId ==========

    console.log('📂 VideoEntryRepository.getVideoIdsByCategoryId');

    const videoRepo = new VideoEntryRepository();

    await this.runTest('returns correct video IDs for a populated category', async () => {
      const ids = await videoRepo.getVideoIdsByCategoryId(CATEGORY_A);
      this.assert(ids.length === 2, `Expected 2 IDs, got ${ids.length}`);
      this.assert(ids.includes('v1') && ids.includes('v2'), `Expected v1 and v2, got ${ids}`);
    });

    await this.runTest('returns empty array for non-existent category', async () => {
      const ids = await videoRepo.getVideoIdsByCategoryId('nonexistent-cat');
      this.assert(ids.length === 0, `Expected 0 IDs, got ${ids.length}`);
    });

    await this.runTest('returns empty array when categoryId is null', async () => {
      const ids = await videoRepo.getVideoIdsByCategoryId(null);
      this.assert(ids.length === 0, `Expected 0 IDs, got ${ids.length}`);
    });

    // ========== Test Group 2: EmbeddingStore.searchSummaries with allowedIds ==========

    console.log('\n🔍 EmbeddingStore.searchSummaries with allowedIds');

    const embeddingStore = new EmbeddingStore({ embeddingService: mockEmbeddingService });

    await this.runTest('allowedIds filters results to allowed set', async () => {
      const results = await embeddingStore.searchSummaries(new Float32Array(DIM).fill(0.1), 10, { allowedIds: ['v1', 'v2'] });
      this.assert(results.length === 2, `Expected 2 results, got ${results.length}`);
      for (const r of results) {
        this.assert(r.videoId === 'v1' || r.videoId === 'v2', `Unexpected videoId: ${r.videoId}`);
      }
    });

    await this.runTest('allowedIds: null returns all results (backward compatible)', async () => {
      const results = await embeddingStore.searchSummaries(new Float32Array(DIM).fill(0.1), 10, { allowedIds: null });
      this.assert(results.length === 4, `Expected 4 results, got ${results.length}`);
    });

    await this.runTest('allowedIds: [] returns empty results', async () => {
      const results = await embeddingStore.searchSummaries(new Float32Array(DIM).fill(0.1), 10, { allowedIds: [] });
      this.assert(results.length === 0, `Expected 0 results, got ${results.length}`);
    });

    // ========== Test Group 3: AnalysisPipeline category scoping ==========

    console.log('\n🎯 AnalysisPipeline category scoping');

    const mockVideoEntryRepo2 = {
      findById: async (id) => testVideos.find(v => v.videoEntryId === id) || null,
      getVideoIdsByCategoryId: async (categoryId) => {
        return testVideos.filter(v => v.aiInsights.suggestedCategoryId === categoryId).map(v => v.videoEntryId);
      }
    };

    const mockTranscriptChunkRepo = {
      getChunksByVideoId: async () => [],
      searchByEmbedding: async () => []
    };

    const mockEmbeddingStore2 = {
      searchSummaries: async (query, topK, { allowedIds = null } = {}) => {
        let videos = testVideos;
        if (allowedIds !== null) {
          const set = new Set(allowedIds);
          videos = videos.filter(v => set.has(v.videoEntryId));
        }
        return videos.map(v => ({
          videoId: v.videoEntryId,
          videoTitle: v.title,
          score: 0.85,
          summary: v.aiInsights.summary
        }));
      },
      computeSimilarity: () => 0.85
    };

    const pipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore2,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo2,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient
    });

    await this.runTest('analyze with categoryId scopes results to category videos', async () => {
      const result = await pipeline.execute('analyze', {
        topic: 'programming',
        categoryId: CATEGORY_A,
        depth: 'quick'
      });

      this.assert(result.status === 'completed', `Expected completed, got ${result.status}`);
      this.assert(result.result.sources.length === 2, `Expected 2 sources, got ${result.result.sources.length}`);
      for (const src of result.result.sources) {
        this.assert(src === 'v1' || src === 'v2', `Unexpected source: ${src}`);
      }
    });

    await this.runTest('analyze with empty category returns NO_VIDEOS_FOUND', async () => {
      const result = await pipeline.execute('analyze', {
        topic: 'programming',
        categoryId: 'nonexistent-cat',
        depth: 'quick'
      });

      this.assert(result.status === 'failed', `Expected failed, got ${result.status}`);
      this.assert(result.error.message === 'NO_VIDEOS_FOUND', `Expected NO_VIDEOS_FOUND, got: ${result.error.message}`);
    });

    await this.runTest('analyze without categoryId returns all videos (unchanged behavior)', async () => {
      const result = await pipeline.execute('analyze', {
        topic: 'programming',
        depth: 'quick'
      });

      this.assert(result.status === 'completed', `Expected completed, got ${result.status}`);
      this.assert(result.result.sources.length === 4, `Expected 4 sources, got ${result.result.sources.length}`);
    });

    // ========== Test Group 4: CategoryRepository.findSimilarCategories ==========

    console.log('\n🔗 CategoryRepository.findSimilarCategories');

    const catRepo = new CategoryRepository();

    await this.runTest('findSimilarCategories returns similar categories above threshold', async () => {
      const embed1 = new Float32Array(DIM).fill(0.1);
      const norm1 = Math.sqrt(embed1.reduce((s, v) => s + v * v, 0));
      embed1.forEach((v, i) => embed1[i] = v / norm1);

      const embed2 = new Float32Array(DIM).fill(0.1);
      embed2[0] = 0.1001;
      const norm2 = Math.sqrt(embed2.reduce((s, v) => s + v * v, 0));
      embed2.forEach((v, i) => embed2[i] = v / norm2);

      const embed3 = new Float32Array(DIM);
      for (let i = 0; i < DIM; i++) embed3[i] = i % 2 === 0 ? 0.9 : -0.9;
      const norm3 = Math.sqrt(embed3.reduce((s, v) => s + v * v, 0));
      embed3.forEach((v, i) => embed3[i] = v / norm3);

      const cat1 = await catRepo.create({ name: 'Machine Learning' });
      await catRepo.update(cat1.categoryId, { embedding: embed1, embeddingModel: 'test' });

      const cat2 = await catRepo.create({ name: 'Deep Learning' });
      await catRepo.update(cat2.categoryId, { embedding: embed2, embeddingModel: 'test' });

      const cat3 = await catRepo.create({ name: 'Cooking' });
      await catRepo.update(cat3.categoryId, { embedding: embed3, embeddingModel: 'test' });

      await catRepo.incrementUsage(cat1.categoryId);
      await catRepo.incrementUsage(cat2.categoryId);
      await catRepo.incrementUsage(cat3.categoryId);

      const similar = await catRepo.findSimilarCategories(cat1.categoryId, 0.85);
      this.assert(similar.length >= 1, `Expected at least 1 similar category, got ${similar.length}`);
      const cat2InResults = similar.find(s => s.categoryId === cat2.categoryId);
      this.assert(cat2InResults, `Expected cat2 to be in similar results`);
      const cat3InResults = similar.find(s => s.categoryId === cat3.categoryId);
      this.assert(!cat3InResults, `Expected cat3 NOT to be in similar results`);
    });

    await this.runTest('findSimilarCategories returns empty for category without embedding', async () => {
      const catNoEmbed = await catRepo.create({ name: 'No Embed' });
      await catRepo.incrementUsage(catNoEmbed.categoryId);
      const similar = await catRepo.findSimilarCategories(catNoEmbed.categoryId);
      this.assert(similar.length === 0, `Expected 0 similar, got ${similar.length}`);
    });

    // ========== Test Group 5: Fuzzy Matching in AnalysisPipeline ==========

    console.log('\n🎯 AnalysisPipeline fuzzy category matching');

    const fuzzyVideoEntryRepo = {
      findById: async (id) => testVideos.find(v => v.videoEntryId === id) || null,
      getVideoIdsByCategoryId: async (categoryId) => {
        if (categoryId === CATEGORY_A) return ['v1', 'v2'];
        if (categoryId === CATEGORY_B) return ['v3'];
        return [];
      }
    };

    await this.runTest('fuzzyMatch expands category scope to similar categories', async () => {
      const fuzzyPipeline = new AnalysisPipeline({
        embeddingStore: mockEmbeddingStore2,
        embeddingService: mockEmbeddingService,
        videoEntryRepo: fuzzyVideoEntryRepo,
        transcriptChunkRepo: mockTranscriptChunkRepo,
        aiClient: mockAiClient
      });

      fuzzyPipeline.categoryRepo = {
        findSimilarCategories: async (categoryId) => {
          if (categoryId === CATEGORY_A) {
            return [{ categoryId: CATEGORY_B, name: 'Similar Category', score: 0.95 }];
          }
          return [];
        }
      };

      const result = await fuzzyPipeline.execute('analyze', {
        topic: 'programming',
        categoryId: CATEGORY_A,
        fuzzyMatch: true,
        depth: 'quick'
      });

      this.assert(result.status === 'completed', `Expected completed, got ${result.status}`);
      this.assert(result.result.sources.length === 3, `Expected 3 sources, got ${result.result.sources.length}`);
    });

    await this.runTest('fuzzyMatch: false only includes exact category', async () => {
      const fuzzyPipeline = new AnalysisPipeline({
        embeddingStore: mockEmbeddingStore2,
        embeddingService: mockEmbeddingService,
        videoEntryRepo: fuzzyVideoEntryRepo,
        transcriptChunkRepo: mockTranscriptChunkRepo,
        aiClient: mockAiClient
      });

      fuzzyPipeline.categoryRepo = {
        findSimilarCategories: async (categoryId) => {
          if (categoryId === CATEGORY_A) {
            return [{ categoryId: CATEGORY_B, name: 'Similar Category', score: 0.95 }];
          }
          return [];
        }
      };

      const result = await fuzzyPipeline.execute('analyze', {
        topic: 'programming',
        categoryId: CATEGORY_A,
        fuzzyMatch: false,
        depth: 'quick'
      });

      this.assert(result.status === 'completed', `Expected completed, got ${result.status}`);
      this.assert(result.result.sources.length === 2, `Expected 2 sources, got ${result.result.sources.length}`);
    });

    console.log(`\n📊 Final Test Summary: ${this.passed}/${this.passed + this.failed} Passed`);

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'Category Scoping Tests (017 Task 5)',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: (this.passed + this.failed) > 0 ? Math.round((this.passed / (this.passed + this.failed)) * 100) : 0,
      results: this.results
    };
  }
}

export { CategoryScopingTestSuite };
