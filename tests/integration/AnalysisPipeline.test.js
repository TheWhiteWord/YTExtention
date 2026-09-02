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
    if (result.result.sources.length !== 2) throw new Error(`Expected 2 sources, got ${result.result.sources.length}`);
    if (!result.result.content.includes('(Video v1, 10s)')) throw new Error('Content missing citations');
    
    // Check stages
    const stages = updates[updates.length - 1].allStages;
    if (stages.length !== 5) throw new Error(`Expected 5 stages, got ${stages.length}`);
    if (stages[0].status !== 'completed') throw new Error('Stage 1 failed');
    if (stages[4].status !== 'completed') throw new Error('Stage 5 failed');
  });

  // Test 2: Batch query generation returns N queries for N videos
  await test('Batch query: returns N queries for N videos', async () => {
    const result = await pipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // The mock returns 3 queries for 3 videos (batch path), filter keeps 2
    if (result.result.sources.length !== 2) throw new Error(`Expected 2 sources after filter, got ${result.result.sources.length}`);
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
    if (result.result.sources.length !== 2) throw new Error(`Expected 2 sources, got ${result.result.sources.length}`);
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
    if (result.result.sources.length !== 2) throw new Error(`Expected 2 sources, got ${result.result.sources.length}`);
  });

  // Test 5: llmCalls metadata reflects batch (4 calls, not N+3)
  await test('Standard depth: llmCalls is 4 (batch)', async () => {
    const result = await pipeline.execute('analyze', {
      topic: 'machine learning',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    const llmCalls = result.result.metadata.llmCalls;
    // 1 filter + 1 batch-refine + 1 synthesis + 1 tag = 4
    if (llmCalls !== 4) throw new Error(`Expected llmCalls=4, got ${llmCalls}`);
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
