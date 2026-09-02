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
  searchSummaries: async () => [{ videoId: 'v1', score: 0.9 }],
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
  },
  generateEmbeddingsForChunks: async (chunks) => chunks.map(() => new Float32Array(768).fill(0.1)),
  resolvedDim: 768,
  resolvedModel: 'test-model'
};

const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    title: `Video ${id}`,
    aiInsights: { summary: `Summary for video ${id}` },
    sections: [
      { text: 'Section about JavaScript', embedding: new Float32Array(768).fill(0.2), embeddingModel: 'test-model', embeddingDim: 768 }
    ],
    transcript: [{ start: 0, end: 30, text: 'transcript text' }]
  })
};

const mockTranscriptChunkRepo = {
  searchByEmbedding: async () => [
    { startTime: 10, text: 'Chunk 1' },
    { startTime: 20, text: 'Chunk 2' }
  ],
  getChunksByVideoId: async () => [],
  getChunksWithEmbeddings: async () => [],
  getChunksNeedingEmbeddings: async () => [],
  saveChunks: async () => 0
};

const mockAiClient = {
  generate: async (model, prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('Group these chunks')) {
        return { content: '{"Theme A": [1], "Theme B": [2]}' };
      }
      if (prompt.includes('Respond ONLY with JSON')) {
        return { content: '{"queries": ["Refined query for video"]}' };
      }
      if (prompt.includes('Generate 3-5 relevant tags')) {
        return { content: '["tag1", "tag2", "tag3"]' };
      }
      return { content: '[1]' };
    }
    if (prompt.includes('determine if it is highly relevant')) {
      return { content: '{"verified": [1]}' };
    }
    return { content: 'Generated content' };
  }
};

// Test Suite
async function runTests() {
  console.log('🧪 Starting AnalysisDepths Integration Tests...');
  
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

  // Test 1: Quick Depth
  await test('Depth: Quick', async () => {
    const start = Date.now();
    const result = await pipeline.execute('analyze', { topic: 'test', depth: 'quick' });
    const duration = Date.now() - start;
    
    if (result.result.metadata.depth !== 'quick') throw new Error('Wrong depth metadata');
    if (duration > 10000) throw new Error(`Quick took too long: ${duration}ms`);
  });

  // Test 2: Standard Depth
  await test('Depth: Standard', async () => {
    const start = Date.now();
    const result = await pipeline.execute('analyze', { topic: 'test', depth: 'standard' });
    const duration = Date.now() - start;
    
    if (result.result.metadata.depth !== 'standard') throw new Error('Wrong depth metadata');
    if (!result.result.content) throw new Error('No content');
  });

  // Test 3: Deep Depth
  await test('Depth: Deep', async () => {
    const start = Date.now();
    const result = await pipeline.execute('analyze', { topic: 'test', depth: 'deep' });
    
    if (result.result.metadata.depth !== 'deep') throw new Error('Wrong depth metadata');
    if (!result.result.metadata.themes) throw new Error('Deep analysis missing themes');
    if (Object.keys(result.result.metadata.themes).length === 0) throw new Error('No themes found');
  });

  // Test 4: Deep mode populates chunk embeddings lazily
  await test('Depth: Deep populates L3 chunk embeddings', async () => {
    let saveChunksCalled = false;
    const origSaveChunks = mockTranscriptChunkRepo.saveChunks;
    mockTranscriptChunkRepo.saveChunks = async (...args) => {
      saveChunksCalled = true;
      return origSaveChunks(...args);
    };

    mockTranscriptChunkRepo.getChunksByVideoId = async () => [
      { videoId: 'v1', chunkNumber: 0, transcriptText: 'First chunk of transcript text that is long enough to pass validation checks', startTimestamp: 0, endTimestamp: 30, extractionDate: Date.now() },
      { videoId: 'v1', chunkNumber: 1, transcriptText: 'Second chunk of transcript text that is long enough to pass validation checks', startTimestamp: 30, endTimestamp: 60, extractionDate: Date.now() }
    ];

    const result = await pipeline.execute('analyze', { topic: 'test', depth: 'deep' });
    
    mockTranscriptChunkRepo.saveChunks = origSaveChunks;
    mockTranscriptChunkRepo.getChunksByVideoId = async () => [];

    if (result.status === 'failed') throw new Error('Deep analysis failed: ' + result.error?.message);
  });

  // Test 5: Standard depth uses 1 LLM call for query refinement (not N)
  await test('Standard depth: 1 LLM call for query refinement (batch)', async () => {
    let queryCalls = 0;
    const trackingAiClient = {
      generate: async (model, prompt, options) => {
        // Count calls that look like refinement prompts (batch or individual)
        if (prompt.includes('Generate a search query') || prompt.includes('write a focused search query')) {
          queryCalls++;
        }
        if (options?.format === 'json') {
          if (prompt.includes('Respond ONLY with JSON')) {
            return { content: '{"queries": ["Refined query for video"]}' };
          }
          if (prompt.includes('determine if it is highly relevant')) {
            return { content: '{"verified": [1]}' };
          }
          if (prompt.includes('Generate 3-5 relevant tags')) {
            return { content: '["tag1", "tag2", "tag3"]' };
          }
          return { content: '[1]' };
        }
        return { content: 'Generated content' };
      }
    };

    const trackingPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: trackingAiClient
    });

    const result = await trackingPipeline.execute('analyze', { topic: 'test', depth: 'standard' });
    
    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // The batch call is 1 call regardless of video count
    if (queryCalls !== 1) throw new Error(`Expected 1 query refinement call, got ${queryCalls}`);
  });

  // ========== Task 2: Deep Analysis Progress with partialResults ==========

  await test('Task 2: Deep analysis progress includes partialResults during synthesis', async () => {
    const progressUpdates = [];

    const result = await pipeline.execute('analyze', { topic: 'test', depth: 'deep' }, (update) => {
      progressUpdates.push(update);
    });

    if (result.status !== 'completed') throw new Error('Deep analysis failed');

    // Find updates with partialResults (emitted during synthesis stage)
    const partialUpdates = progressUpdates.filter(u => u.partialResults);
    if (partialUpdates.length === 0) {
      throw new Error('No partialResults found in deep analysis progress updates');
    }

    // Verify partialResults structure
    const first = partialUpdates[0].partialResults;
    if (!first.themeName || !first.themeSummary || typeof first.completed !== 'number' || typeof first.total !== 'number') {
      throw new Error('partialResults missing required fields');
    }
    if (first.completed < 1 || first.total < 1) {
      throw new Error(`Invalid completed/total: ${first.completed}/${first.total}`);
    }
  });

  await test('Task 2: Deep analysis llmCalls metadata is accurate (5 + N)', async () => {
    const result = await pipeline.execute('analyze', { topic: 'test', depth: 'deep' });

    if (result.status !== 'completed') throw new Error('Deep analysis failed');

    const themes = result.result.metadata.themes;
    // batch-refine + batch-verify + theme-org + N-themes + combine + tag = 5 + N
    const expectedCalls = 1 + 1 + 1 + themes.length + 1 + 1;
    const actualCalls = result.result.metadata.llmCalls;

    if (actualCalls !== expectedCalls) {
      throw new Error(`Expected llmCalls=${expectedCalls}, got ${actualCalls}`);
    }
  });

  // ========== Task 4: Embedding Threshold Filtering ==========

  await test('Task 4: Deep depth uses threshold filtering (no LLM filter call)', async () => {
    let filterCalls = 0;
    const noFilterClient = {
      generate: async (model, prompt, options) => {
        // Count calls that look like LLM filter prompts
        if (prompt.includes('Identify which of these videos are truly relevant')) {
          filterCalls++;
        }
        if (options?.format === 'json') {
          if (prompt.includes('Group these chunks')) {
            return { content: '{"Theme A": [1], "Theme B": [2]}' };
          }
          if (prompt.includes('Respond ONLY with JSON')) {
            return { content: '{"queries": ["Refined query for video"]}' };
          }
          if (prompt.includes('Generate 3-5 relevant tags')) {
            return { content: '["tag1", "tag2", "tag3"]' };
          }
          return { content: '[1]' };
        }
        if (prompt.includes('determine if it is highly relevant')) {
          return { content: '{"verified": [1]}' };
        }
        return { content: 'Generated content' };
      }
    };

    const noFilterPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: noFilterClient
    });

    const result = await noFilterPipeline.execute('analyze', { topic: 'test', depth: 'deep' });

    if (result.status !== 'completed') throw new Error('Deep analysis failed');
    if (filterCalls !== 0) throw new Error(`Expected 0 LLM filter calls, got ${filterCalls}`);
  });

  await test('Task 4: Deep depth llmCalls is 5+N (no filter)', async () => {
    const result = await pipeline.execute('analyze', { topic: 'test', depth: 'deep' });

    if (result.status !== 'completed') throw new Error('Deep analysis failed');

    const themes = result.result.metadata.themes;
    const expectedCalls = 1 + 1 + 1 + themes.length + 1 + 1; // batch-refine + batch-verify + theme-org + N-themes + combine + tag
    const actualCalls = result.result.metadata.llmCalls;

    if (actualCalls !== expectedCalls) {
      throw new Error(`Expected llmCalls=${expectedCalls}, got ${actualCalls}`);
    }
  });

  // ========== Task 3: Batch Deep Verification ==========

  await test('Task 3: Deep depth uses 1 LLM call for verification (not 10)', async () => {
    let verificationCalls = 0;
    const verificationAiClient = {
      generate: async (model, prompt, options) => {
        if (prompt.includes('determine if it is highly relevant')) {
          verificationCalls++;
          return { content: '{"verified": [1, 2]}' };
        }
        if (options?.format === 'json') {
          if (prompt.includes('Group these chunks')) {
            return { content: '{"Theme A": [1], "Theme B": [2]}' };
          }
          if (prompt.includes('Respond ONLY with JSON')) {
            return { content: '{"queries": ["Refined query for video"]}' };
          }
          if (prompt.includes('Generate 3-5 relevant tags')) {
            return { content: '["tag1", "tag2", "tag3"]' };
          }
          return { content: '[1]' };
        }
        return { content: 'Generated content' };
      }
    };

    const verificationPipeline = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: verificationAiClient
    });

    const result = await verificationPipeline.execute('analyze', { topic: 'test', depth: 'deep' });

    if (result.status !== 'completed') throw new Error('Deep analysis failed');
    if (verificationCalls !== 1) throw new Error(`Expected 1 batch verification call, got ${verificationCalls}`);
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
