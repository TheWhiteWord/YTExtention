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

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
