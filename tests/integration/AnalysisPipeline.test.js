import AnalysisPipeline from '../../services/pipelines/AnalysisPipeline.js';
import { saveActiveProfile } from '../../services/ProviderProfile.js';

// Seed a provider profile so resolveTaskCall works in test env
await saveActiveProfile({
  preset: 'Toolbox',
  baseUrl: 'http://127.0.0.1:8000',
  model: 'qwen-4b',
  embedModel: 'embedding'
});

// Mock dependencies
const mockEmbeddingStore = {
  searchSummaries: async () => [
    { videoId: 'v1', score: 0.9 },
    { videoId: 'v2', score: 0.85 },
    { videoId: 'v3', score: 0.8 }
  ],
  computeSimilarity: (a, b, normalized = false) => {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }
};

const mockEmbeddingService = {
  generateEmbedding: async () => new Float32Array(768).fill(0.1),
  normalize: (embedding) => {
    const norm = Math.sqrt(embedding.reduce((s, v) => s + v * v, 0));
    return norm > 0 ? embedding.map(v => v / norm) : embedding;
  }
};

const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    title: `Video ${id}`,
    aiInsights: { summary: `Summary for video ${id}` },
    sections: [
      { text: 'Section about JavaScript', embedding: new Float32Array(768).fill(0.2), embeddingModel: 'test-model', embeddingDim: 768 }
    ]
  })
};

const mockTranscriptChunkRepo = {
  getChunksByVideoId: async () => []
};

const mockAiClient = {
  generate: async (model, prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('determine if it is highly relevant')) {
        return { content: '{"verified": [1]}' };
      }
      if (prompt.includes('Respond ONLY with JSON')) {
        return { content: '{"queries": ["Query 1", "Query 2", "Query 3"]}' };
      }
      if (prompt.includes('Generate 3-5 relevant tags')) {
        return { content: '["tag1", "tag2", "tag3"]' };
      }
      return { content: '[1, 2]' }; // Filter keeps first 2
    }
    return { content: 'Analysis content with (Video v1, 10s).' };
  }
};

// Test Suite
async function runTests() {
  console.log('🧪 Starting AnalysisPipeline Integration Tests...');
  
  const pipeline = new AnalysisPipeline({
    embeddingStore: mockEmbeddingStore,
    embeddingService: mockEmbeddingService,
    videoEntryRepo: mockVideoEntryRepo,
    transcriptChunkRepo: mockTranscriptChunkRepo,
    aiClient: mockAiClient
  });

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`✅ ${name}`);
      passed++;
    } catch (error) {
      console.error(`❌ ${name}:`, error.message);
    }
  }

  // Test 1: Standard Analysis
  await test('Analysis: Standard Depth', async () => {
    const updates = [];
    const result = await pipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    }, (update) => updates.push(update));

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 3) throw new Error(`Expected 3 sources, got ${result.result.sources.length}`);
    if (!result.result.content.includes('(Video v1, 10s)')) throw new Error('Content missing citations');

    // Check stages (4 stages: retrieval, focused, synthesis, tagging — no filtering)
    const stages = updates[updates.length - 1].allStages;
    if (stages.length !== 4) throw new Error(`Expected 4 stages, got ${stages.length}`);
    if (stages[0].status !== 'completed') throw new Error('Stage 1 failed');
    if (stages[3].status !== 'completed') throw new Error('Stage 4 failed');
  });

  // Test 2: Batch query generation returns N queries for N videos
  await test('Batch query: returns N queries for N videos', async () => {
    const result = await pipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // Threshold filtering keeps all 3 candidates (scores 0.9, 0.85, 0.8 > 0.65)
    if (result.result.sources.length !== 3) throw new Error(`Expected 3 sources after threshold, got ${result.result.sources.length}`);
  });

  // Test 3: Batch query count mismatch triggers fallback
  await test('Batch query: count mismatch triggers fallback', async () => {
    const mismatchAiClient = {
      generate: async (model, prompt, options) => {
        if (options?.format === 'json') {
          if (prompt.includes('Respond ONLY with JSON')) {
            // Return only 2 queries for 3 videos (count mismatch)
            return { content: '{"queries": ["Q1", "Q2"]}' };
          }
          if (prompt.includes('Generate 3-5 relevant tags')) {
            return { content: '["tag1", "tag2", "tag3"]' };
          }
          return { content: '[1, 2]' };
        }
        if (prompt.includes('Generate a search query')) {
          return { content: 'Fallback query' };
        }
        return { content: 'Analysis content with (Video v1, 10s).' };
      }
    };

    const mismatchPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mismatchAiClient
    });

    const result = await mismatchPipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 3) throw new Error(`Expected 3 sources, got ${result.result.sources.length}`);
  });

  // Test 4: Batch generation failure falls back to individual
  await test('Batch query: failure falls back to individual', async () => {
    const failureAiClient = {
      generate: async (model, prompt, options) => {
        if (options?.format === 'json') {
          if (prompt.includes('Respond ONLY with JSON')) {
            // Return invalid JSON to trigger parse failure
            return { content: 'not valid json' };
          }
          if (prompt.includes('Generate 3-5 relevant tags')) {
            return { content: '["tag1", "tag2", "tag3"]' };
          }
          return { content: '[1, 2]' };
        }
        if (prompt.includes('Generate a search query')) {
          return { content: 'Fallback query' };
        }
        return { content: 'Analysis content with (Video v1, 10s).' };
      }
    };

    const failurePipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: failureAiClient
    });

    const result = await failurePipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 3) throw new Error(`Expected 3 sources, got ${result.result.sources.length}`);
  });

  // Test 5: llmCalls metadata reflects threshold filtering (3 calls, not 4)
  await test('Standard depth: llmCalls is 3 (threshold, no filter)', async () => {
    const result = await pipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    const llmCalls = result.result.metadata.llmCalls;
    // 1 batch-refine + 1 synthesis + 1 tag = 3 (no filter call)
    if (llmCalls !== 3) throw new Error(`Expected llmCalls=3, got ${llmCalls}`);
  });

  // ========== Task 4: Embedding Threshold Filtering ==========

  await test('Task 4: Threshold filtering keeps candidates above threshold', async () => {
    const thresholdStore = {
      searchSummaries: async () => [
        { videoId: 'v1', score: 0.9 },
        { videoId: 'v2', score: 0.5 },  // below standard threshold 0.65
        { videoId: 'v3', score: 0.7 }
      ],
      computeSimilarity: mockEmbeddingStore.computeSimilarity
    };

    const thresholdPipeline = new AnalysisPipeline({
      embeddingStore: thresholdStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient
    });

    const result = await thresholdPipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // v2 (0.5) should be filtered out; v1 (0.9) and v3 (0.7) remain
    if (result.result.sources.length !== 2) throw new Error(`Expected 2 sources, got ${result.result.sources.length}`);
    if (result.result.sources.includes('v2')) throw new Error('v2 should have been filtered out');
    if (result.result.metadata.filterFallback !== false) throw new Error('filterFallback should be false');
  });

  await test('Task 4: Threshold filtering falls back to top 5 when all below threshold', async () => {
    const lowScoreStore = {
      searchSummaries: async () => [
        { videoId: 'v1', score: 0.3 },
        { videoId: 'v2', score: 0.2 },
        { videoId: 'v3', score: 0.1 }
      ],
      computeSimilarity: mockEmbeddingStore.computeSimilarity
    };

    const lowScorePipeline = new AnalysisPipeline({
      embeddingStore: lowScoreStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient
    });

    const result = await lowScorePipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // All below threshold → graceful degradation: keep top 5 (all 3)
    if (result.result.sources.length !== 3) throw new Error(`Expected 3 sources (fallback), got ${result.result.sources.length}`);
    if (result.result.metadata.filterFallback !== true) throw new Error(`Expected filterFallback=true, got ${result.result.metadata.filterFallback}`);
  });

  await test('Task 4: Depth-specific thresholds (standard=0.65, deep=0.58)', async () => {
    const thresholdStore = {
      searchSummaries: async () => [
        { videoId: 'v1', score: 0.60 },  // passes deep (0.58), fails standard (0.65)
        { videoId: 'v2', score: 0.72 },  // passes both
        { videoId: 'v3', score: 0.55 }   // fails both
      ],
      computeSimilarity: mockEmbeddingStore.computeSimilarity
    };

    const thresholdPipeline = new AnalysisPipeline({
      embeddingStore: thresholdStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient
    });

    // Standard: v1 (0.60 < 0.65 ✗), v2 (0.72 ✓), v3 (0.55 ✗) → 1 source
    const standardResult = await thresholdPipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });
    if (standardResult.result.sources.length !== 1) throw new Error(`Standard: expected 1 source, got ${standardResult.result.sources.length}`);

    // Deep: v1 (0.60 >= 0.58 ✓), v2 (0.72 ✓), v3 (0.55 ✗) → 2 sources
    const deepResult = await thresholdPipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'deep'
    });
    if (deepResult.result.sources.length !== 2) throw new Error(`Deep: expected 2 sources, got ${deepResult.result.sources.length}`);
  });

  // ========== Task 2: Parallel Theme Synthesis + Streaming ==========

  await test('Task 2: _synthesizeMulti runs themes in parallel (concurrent calls)', async () => {
    let activeCalls = 0;
    let maxConcurrent = 0;

    const concurrentAiClient = {
      generate: async (model, prompt, options) => {
        activeCalls++;
        maxConcurrent = Math.max(maxConcurrent, activeCalls);
        await new Promise(resolve => setTimeout(resolve, 50));
        activeCalls--;
        if (options?.format === 'json') {
          if (prompt.includes('Respond ONLY with JSON')) return { content: '{"queries": ["Query 1"]}' };
          if (prompt.includes('Generate 3-5 relevant tags')) return { content: '["tag1"]' };
          if (prompt.includes('Group these chunks')) return { content: '{"Theme A": [1], "Theme B": [2]}' };
          return { content: '[1]' };
        }
        return { content: 'Theme analysis content' };
      }
    };

    const concurrentPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: concurrentAiClient
    });

    const themes = {
      'Theme A': [{ text: 'content A', videoTitle: 'Video 1' }],
      'Theme B': [{ text: 'content B', videoTitle: 'Video 1' }],
      'Theme C': [{ text: 'content C', videoTitle: 'Video 1' }]
    };

    await concurrentPipeline._synthesizeMulti(themes, 'test topic');

    if (maxConcurrent < 2) {
      throw new Error(`Expected concurrent calls, max was ${maxConcurrent} (serial)`);
    }
  });

  await test('Task 2: _synthesizeMulti emits per-theme progress via onProgress', async () => {
    const progressUpdates = [];

    await pipeline._synthesizeMulti(
      {
        'Theme A': [{ text: 'content A', videoTitle: 'Video 1' }],
        'Theme B': [{ text: 'content B', videoTitle: 'Video 1' }]
      },
      'test topic',
      (update) => progressUpdates.push(update),
      'test-pipeline-id',
      Date.now()
    );

    const partialUpdates = progressUpdates.filter(u => u.partialResults);
    if (partialUpdates.length !== 2) {
      throw new Error(`Expected 2 partial result updates, got ${partialUpdates.length}`);
    }

    const first = partialUpdates[0].partialResults;
    if (!first.themeName || !first.themeSummary || typeof first.completed !== 'number' || typeof first.total !== 'number') {
      throw new Error('partialResults missing required fields');
    }
    if (first.total !== 2) throw new Error(`Expected total=2, got ${first.total}`);
  });

  await test('Task 2: _synthesizeMulti handles all-theme failure gracefully', async () => {
    const failingAiClient = {
      generate: async () => { throw new Error('LLM service unavailable'); }
    };

    const failingPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: failingAiClient
    });

    const result = await failingPipeline._synthesizeMulti(
      {
        'Theme A': [{ text: 'content A', videoTitle: 'Video 1' }],
        'Theme B': [{ text: 'content B', videoTitle: 'Video 1' }]
      },
      'test topic'
    );

    if (!result.includes('Theme analysis failed for all')) {
      throw new Error(`Expected fallback message, got: ${result}`);
    }
  });

  await test('Task 2: _synthesizeMulti handles partial failure (some themes fail)', async () => {
    const partialFailAiClient = {
      generate: async (model, prompt, options) => {
        if (prompt.includes('Theme: "Theme A"')) throw new Error('Theme A failed');
        return { content: 'Theme B analysis content' };
      }
    };

    const partialPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: partialFailAiClient
    });

    const result = await partialPipeline._synthesizeMulti(
      {
        'Theme A': [{ text: 'content A', videoTitle: 'Video 1' }],
        'Theme B': [{ text: 'content B', videoTitle: 'Video 1' }]
      },
      'test topic'
    );

    if (!result.includes('Theme B analysis content')) {
      throw new Error(`Expected Theme B content in result, got: ${result}`);
    }
  });

  // ========== Task 3: Batch Deep Verification ==========

  await test('Task 3: Batch verification returns indices that map to correct items', async () => {
    const distinctItemsClient = {
      generate: async (model, prompt, options) => {
        if (options?.format === 'json') {
          if (prompt.includes('determine if it is highly relevant')) {
            return { content: '{"verified": [2, 3]}' };
          }
          if (prompt.includes('Respond ONLY with JSON')) {
            return { content: '{"queries": ["Query 1"]}' };
          }
          if (prompt.includes('Generate 3-5 relevant tags')) {
            return { content: '["tag1"]' };
          }
          return { content: '[1]' };
        }
        return { content: 'Analysis content' };
      }
    };

    const itemsPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: distinctItemsClient
    });

    const videoSections = [
      {
        videoId: 'v1',
        video: { title: 'Video 1' },
        sections: [
          { text: 'First item', embedding: new Float32Array(768).fill(0.3) },
          { text: 'Second item', embedding: new Float32Array(768).fill(0.6) },
          { text: 'Third item', embedding: new Float32Array(768).fill(0.9) }
        ],
        chunks: []
      }
    ];

    const result = await itemsPipeline._deepRetrieval(videoSections, 'test topic');

    // Top 3 by score: Third (0.9), Second (0.6), First (0.3)
    // Verified [2, 3] → Second item, First item
    if (result.length !== 2) throw new Error(`Expected 2 verified items, got ${result.length}`);
    if (result[0].text !== 'Second item') throw new Error(`Expected 'Second item', got '${result[0]?.text}'`);
    if (result[1].text !== 'First item') throw new Error(`Expected 'First item', got '${result[1]?.text}'`);
  });

  await test('Task 3: Batch verification JSON parse failure falls back to top 3', async () => {
    const failParseClient = {
      generate: async (model, prompt, options) => {
        if (options?.format === 'json') {
          if (prompt.includes('determine if it is highly relevant')) {
            return { content: 'this is not valid json' };
          }
          if (prompt.includes('Respond ONLY with JSON')) {
            return { content: '{"queries": ["Query 1"]}' };
          }
          if (prompt.includes('Generate 3-5 relevant tags')) {
            return { content: '["tag1"]' };
          }
          return { content: '[1]' };
        }
        return { content: 'Analysis content' };
      }
    };

    const failPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: failParseClient
    });

    const videoSections = [
      {
        videoId: 'v1',
        video: { title: 'Video 1' },
        sections: [
          { text: 'First item', embedding: new Float32Array(768).fill(0.3) },
          { text: 'Second item', embedding: new Float32Array(768).fill(0.6) },
          { text: 'Third item', embedding: new Float32Array(768).fill(0.9) },
          { text: 'Fourth item', embedding: new Float32Array(768).fill(0.1) }
        ],
        chunks: []
      }
    ];

    const result = await failPipeline._deepRetrieval(videoSections, 'test topic');

    // Top 3 by score: Third (0.9), Second (0.6), First (0.3)
    if (result.length !== 3) throw new Error(`Expected 3 fallback items, got ${result.length}`);
    if (result[0].text !== 'Third item') throw new Error(`Expected 'Third item' first, got '${result[0]?.text}'`);
  });

  await test('Task 3: Verified items preserve score field for downstream theme organization', async () => {
    const result = await pipeline._deepRetrieval(
      [
        {
          videoId: 'v1',
          video: { title: 'Video 1' },
          sections: [
            { text: 'Item with score', embedding: new Float32Array(768).fill(0.5) }
          ],
          chunks: []
        }
      ],
      'test topic'
    );

    if (result.length === 0) throw new Error('Expected at least 1 verified item');
    if (typeof result[0].score !== 'number') throw new Error(`Expected score field, got ${typeof result[0].score}`);
  });

  // ========== Task 6: Result Cache with Video-Set Fingerprinting ==========

  // Mock StudyRepository for cache tests
  function createMockStudyRepo() {
    const studies = new Map();
    let idCounter = 0;
    return {
      studies, // exposed for test assertions
      findByCacheKey: async (cacheKey) => {
        for (const study of studies.values()) {
          if (study.metadata?.cacheKey === cacheKey) return study;
        }
        return null;
      },
      create: async (params) => {
        const studyId = `study-${++idCounter}`;
        const study = {
          studyId,
          ...params,
          createdDate: Date.now(),
          lastModified: Date.now(),
          version: 1,
          changeHistory: [],
          embedding: null,
          embeddingModel: null,
          embeddingDim: null
        };
        studies.set(studyId, study);
        return studyId;
      },
      getAll: async () => Array.from(studies.values()),
      deleteExpiredCacheEntries: async (ttlDays = 30) => {
        const TTL_MS = ttlDays * 24 * 60 * 60 * 1000;
        const now = Date.now();
        let count = 0;
        for (const [id, study] of studies) {
          if (study.metadata?.type === 'analysis-cache' && (now - study.createdDate) > TTL_MS) {
            studies.delete(id);
            count++;
          }
        }
        return count;
      },
      clear: () => studies.clear()
    };
  }

  await test('Task 6: Cache hit returns cached result without LLM calls', async () => {
    const mockStudyRepo = createMockStudyRepo();
    const llmCallCount = { count: 0 };
    const countingAiClient = {
      generate: async (model, prompt, options) => {
        llmCallCount.count++;
        if (options?.format === 'json') {
          if (prompt.includes('Respond ONLY with JSON')) return { content: '{"queries": ["Query 1"]}' };
          if (prompt.includes('Generate 3-5 relevant tags')) return { content: '["tag1"]' };
          return { content: '[1]' };
        }
        return { content: 'Analysis content' };
      }
    };

    const cachePipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: countingAiClient,
      studyRepo: mockStudyRepo
    });

    // First run: cache miss, runs full analysis
    const result1 = await cachePipeline.execute('analyze', { topic: 'machine learning', depth: 'standard' });
    if (result1.status !== 'completed') throw new Error('First run failed');
    const firstRunLlmCalls = llmCallCount.count;

    // Second run: cache hit, no LLM calls
    const result2 = await cachePipeline.execute('analyze', { topic: 'machine learning', depth: 'standard' });
    if (result2.status !== 'completed') throw new Error('Second run failed');
    if (result2.result.metadata.fromCache !== true) throw new Error('Expected fromCache=true');
    if (llmCallCount.count !== firstRunLlmCalls) {
      throw new Error(`Cache hit made ${llmCallCount.count - firstRunLlmCalls} LLM calls (expected 0)`);
    }
  });

  await test('Task 6: Cache miss runs full analysis and stores result', async () => {
    const mockStudyRepo = createMockStudyRepo();
    const cachePipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      studyRepo: mockStudyRepo
    });

    const result = await cachePipeline.execute('analyze', { topic: 'machine learning', depth: 'standard' });
    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.metadata.fromCache !== undefined) throw new Error('Expected fromCache undefined on miss');

    // Verify cache entry was stored
    const cachedStudies = Array.from(mockStudyRepo.studies.values());
    if (cachedStudies.length !== 1) throw new Error(`Expected 1 cached study, got ${cachedStudies.length}`);
    if (cachedStudies[0].metadata.type !== 'analysis-cache') throw new Error('Wrong metadata.type');
    if (!cachedStudies[0].metadata.cacheKey.startsWith('analyze::machine-learning::standard::')) {
      throw new Error(`Wrong cache key format: ${cachedStudies[0].metadata.cacheKey}`);
    }
  });

  await test('Task 6: Cache invalidated when library changes (different fingerprint)', async () => {
    const mockStudyRepo = createMockStudyRepo();
    const cachePipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      studyRepo: mockStudyRepo
    });

    // First run
    await cachePipeline.execute('analyze', { topic: 'machine learning', depth: 'standard' });
    if (mockStudyRepo.studies.size !== 1) throw new Error('Expected 1 cache entry');

    // Change video summary → fingerprint changes
    const changedVideoRepo = {
      findById: async (id) => ({
        id,
        title: `Video ${id}`,
        aiInsights: { summary: `CHANGED summary for video ${id}` }, // Different summary = different fingerprint
        sections: [
          { text: 'Section about JavaScript', embedding: new Float32Array(768).fill(0.2), embeddingModel: 'test-model', embeddingDim: 768 }
        ]
      })
    };

    const changedPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: changedVideoRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      studyRepo: mockStudyRepo
    });

    await changedPipeline.execute('analyze', { topic: 'machine learning', depth: 'standard' });
    if (mockStudyRepo.studies.size !== 2) throw new Error(`Expected 2 cache entries (different fingerprint), got ${mockStudyRepo.studies.size}`);
  });

  await test('Task 6: Cache expired after TTL returns null', async () => {
    const mockStudyRepo = createMockStudyRepo();
    const cachePipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      studyRepo: mockStudyRepo
    });

    // First run
    await cachePipeline.execute('analyze', { topic: 'machine learning', depth: 'standard' });
    if (mockStudyRepo.studies.size !== 1) throw new Error('Expected 1 cache entry');

    // Manually expire the cache entry (set createdDate to 31 days ago)
    const cachedStudy = Array.from(mockStudyRepo.studies.values())[0];
    cachedStudy.createdDate = Date.now() - (31 * 24 * 60 * 60 * 1000);

    // Second run: cache expired, should re-run
    await cachePipeline.execute('analyze', { topic: 'machine learning', depth: 'standard' });
    // Should still have 1 entry (old expired one is skipped during lookup, new one stored)
    const allStudies = Array.from(mockStudyRepo.studies.values());
    const validEntries = allStudies.filter(s => Date.now() - s.createdDate < 30 * 24 * 60 * 60 * 1000);
    if (validEntries.length !== 1) throw new Error(`Expected 1 valid cache entry after expiry, got ${validEntries.length}`);
  });

  await test('Task 6: Cache key includes normalized topic + depth + fingerprint', async () => {
    const mockStudyRepo = createMockStudyRepo();
    const cachePipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      studyRepo: mockStudyRepo
    });

    await cachePipeline.execute('analyze', { topic: '  Machine Learning  ', depth: 'standard' });
    const cachedStudy = Array.from(mockStudyRepo.studies.values())[0];
    const cacheKey = cachedStudy.metadata.cacheKey;

    // Check format: analyze::machine-learning::standard::<fingerprint>
    if (!cacheKey.startsWith('analyze::machine-learning::standard::')) {
      throw new Error(`Cache key not normalized correctly: ${cacheKey}`);
    }
  });

  await test('Task 6: _computeLibraryFingerprint hashes only contributing videos (above threshold)', async () => {
    const candidates = [
      { videoId: 'v1', relevance: 0.9, video: { aiInsights: { summary: 'Summary A' } } },
      { videoId: 'v2', relevance: 0.5, video: { aiInsights: { summary: 'Summary B' } } }, // below standard threshold
      { videoId: 'v3', relevance: 0.7, video: { aiInsights: { summary: 'Summary C' } } }
    ];

    const fingerprint = cachePipeline._computeLibraryFingerprint(candidates, 'standard');

    // Fingerprint should only include v1 (0.9) and v3 (0.7) — v2 (0.5 < 0.65) is excluded
    // The fingerprint is deterministic, so we verify it's a string and changes when relevant video changes
    if (typeof fingerprint !== 'string') throw new Error('Fingerprint should be string');
    if (fingerprint.length === 0) throw new Error('Fingerprint should not be empty');

    // Verify it changes when an above-threshold video changes
    const candidatesChanged = [
      { videoId: 'v1', relevance: 0.9, video: { aiInsights: { summary: 'CHANGED' } } },
      { videoId: 'v2', relevance: 0.5, video: { aiInsights: { summary: 'Summary B' } } },
      { videoId: 'v3', relevance: 0.7, video: { aiInsights: { summary: 'Summary C' } } }
    ];
    const fingerprintChanged = cachePipeline._computeLibraryFingerprint(candidatesChanged, 'standard');
    if (fingerprintChanged === fingerprint) throw new Error('Fingerprint should change when above-threshold video changes');

    // Verify it does NOT change when a below-threshold video changes
    const candidatesBelowChanged = [
      { videoId: 'v1', relevance: 0.9, video: { aiInsights: { summary: 'Summary A' } } },
      { videoId: 'v2', relevance: 0.5, video: { aiInsights: { summary: 'CHANGED' } } },
      { videoId: 'v3', relevance: 0.7, video: { aiInsights: { summary: 'Summary C' } } }
    ];
    const fingerprintBelowChanged = cachePipeline._computeLibraryFingerprint(candidatesBelowChanged, 'standard');
    if (fingerprintBelowChanged !== fingerprint) throw new Error('Fingerprint should NOT change when only below-threshold video changes');
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
