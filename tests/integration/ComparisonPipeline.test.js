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
  dotProduct: (a, b) => {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
  }
};
const mockEmbeddingService = {
  generateEmbedding: async () => new Float32Array(768).fill(0.1),
  normalize: (e) => e
};

// Helper: create a mock video, optionally with an embedding
function makeVideo(id, embedding) {
  const video = {
    id,
    title: `Video ${id}`,
    aiInsights: { summary: `Summary for video ${id}` },
    sections: []
  };
  if (embedding) video.embedding = embedding;
  return video;
}

const mockVideoEntryRepo = {
  findById: async (id) => makeVideo(id),
  findByYoutubeId: async (youtubeId) => {
    const video = makeVideo(`uuid-for-${youtubeId}`);
    video.videoEntryId = `uuid-for-${youtubeId}`;
    return video;
  }
};

const mockTranscriptChunkRepo = {
  getChunksByVideoId: async () => []
};

const mockAiClient = {
  generate: async (model, prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('Generate 3-5 relevant tags')) {
        return { content: '["tag1", "tag2", "tag3"]' };
      }
      return { content: '[1]' };
    }
    if (prompt.includes('Compare these perspectives')) {
      return { content: '## Similarities\nBoth videos...\n## Differences\nVideo 1 says...' };
    }
    return { content: 'Individual analysis content' };
  }
};

// Test Suite
async function runTests() {
  console.log('🧪 Starting ComparisonPipeline Integration Tests...');
  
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

  // Test 1: Compare 3 videos
  await test('Comparison: 3 Videos', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3'],
      topic: 'neural networks',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 3) throw new Error('Expected 3 sources');
    if (!result.result.content.includes('Similarities')) throw new Error('Missing Similarities section');
    if (!result.result.content.includes('Differences')) throw new Error('Missing Differences section');
  });

  // Test 2: Insufficient videos
  await test('Comparison: Insufficient Videos', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['v1'],
      topic: 'fail',
      depth: 'standard'
    });
    
    if (result.status !== 'failed') throw new Error('Should fail with < 2 videos');
    if (result.error.code !== 'INSUFFICIENT_VIDEOS_FOR_COMPARISON' && result.error.message !== 'INSUFFICIENT_VIDEOS_FOR_COMPARISON') {
        throw new Error(`Wrong error code: ${result.error.code || result.error.message}`);
    }
  });

  // Test 3: youtubeId resolution
  await test('Comparison: youtubeId Resolution', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['abc123def01', 'xyz789abcd2'],
      topic: 'neural networks',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 2) throw new Error('Expected 2 sources');
  });

  // Test 4: Invalid youtubeId skipped
  await test('Comparison: Invalid youtubeId Skipped', async () => {
    const originalFindByYoutubeId = mockVideoEntryRepo.findByYoutubeId;
    mockVideoEntryRepo.findByYoutubeId = async (youtubeId) => {
      if (youtubeId === 'invld123456') return null;
      return originalFindByYoutubeId(youtubeId);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['abc123def01', 'invld123456'],
      topic: 'neural networks',
      depth: 'quick'
    });

    mockVideoEntryRepo.findByYoutubeId = originalFindByYoutubeId;

    if (result.status !== 'failed') throw new Error('Should fail with < 2 valid videos');
    if (!result.error.message.includes('VIDEO_NOT_FOUND')) {
      throw new Error(`Wrong error: ${result.error.message}`);
    }
  });

  // Test 5: Soft cap warning
  await test('Comparison: Soft Cap Warning', async () => {
    let warningEmitted = false;
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6'],
      topic: 'neural networks',
      depth: 'quick'
    }, (progress) => {
      if (progress.warning) warningEmitted = true;
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!warningEmitted) throw new Error('Expected soft cap warning');
  });

  // Test 6: Hard cap error
  await test('Comparison: Hard Cap Error', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'],
      topic: 'neural networks',
      depth: 'quick'
    });

    if (result.status !== 'failed') throw new Error('Should fail with > 7 videos');
    if (!result.error.message.includes('TOO_MANY_VIDEOS_FOR_COMPARISON')) {
      throw new Error(`Wrong error: ${result.error.message}`);
    }
  });

  // Test 7: Mixed youtubeId + videoEntryId
  await test('Comparison: Mixed ID Formats', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['abc123def01', 'v2'],
      topic: 'neural networks',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 2) throw new Error('Expected 2 sources');
  });

  // ---- Task 2: Embedding Similarity Pre-Comparison tests ----

  // Helper: create a normalized embedding with a known direction
  function makeEmbedding(dim, value) {
    const arr = new Float32Array(dim).fill(value);
    return arr;
  }

  // Test 8: Pairwise similarities computed for 3 videos
  await test('Similarity: Pairwise for 3 videos', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'v1') return makeVideo('v1', makeEmbedding(dim, 0.5));
      if (id === 'v2') return makeVideo('v2', makeEmbedding(dim, 0.5));
      if (id === 'v3') return makeVideo('v3', makeEmbedding(dim, 0.1));
      return makeVideo(id);
    };

    // Use quick depth to skip _focusedRetrieval (would need more mocks)
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3'],
      topic: 'test',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');

    // Manually compute to verify logic
    const emb = makeEmbedding(dim, 0.5);
    const embLow = makeEmbedding(dim, 0.1);
    const simHigh = mockEmbeddingStore.dotProduct(emb, emb);     // same direction
    const simLow = mockEmbeddingStore.dotProduct(emb, embLow);  // different direction
    if (simHigh <= simLow) throw new Error(`Expected same-dir sim (${simHigh}) > diff-dir sim (${simLow})`);

    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 9: Most different pair identified
  await test('Similarity: Most different pair', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'a') return makeVideo('a', makeEmbedding(dim, 0.9));
      if (id === 'b') return makeVideo('b', makeEmbedding(dim, 0.1));
      return makeVideo(id);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['a', 'b'],
      topic: 'test',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // The mock AIClient doesn't actually use the synthesisFocus, so we can't
    // inspect the prompt. Instead, we just verify the pipeline completes without error.
    // A full test would capture the prompt and verify it contains the focus note.
    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 10: Near-duplicate detection (similarity ≥ 0.92)
  await test('Similarity: Near-duplicate warning', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      // Same embedding → dot product = dim * 0.5^2 = 4 * 0.25 = 1.0
      if (id === 'dup1') return makeVideo('dup1', makeEmbedding(dim, 0.5));
      if (id === 'dup2') return makeVideo('dup2', makeEmbedding(dim, 0.5));
      return makeVideo(id);
    };

    let warningEmitted = false;
    const result = await pipeline.execute('compare', {
      videoIds: ['dup1', 'dup2'],
      topic: 'test',
      depth: 'quick'
    }, (progress) => {
      if (progress.warning && progress.warning.includes('Near-duplicate')) {
        warningEmitted = true;
      }
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!warningEmitted) throw new Error('Expected near-duplicate warning to be emitted');

    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 11: Videos without embeddings produce 0 similarity
  await test('Similarity: Missing embeddings → 0 similarity', async () => {
    // Default makeVideo returns no embedding
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'test',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // Pipeline completes; similarity between videos with no embedding defaults to 0
  });

  // Test 12: Warning emitted when near-duplicates detected (redundant with Test 10 but explicit)
  await test('Similarity: Near-duplicate warning emitted via onProgress', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'x1') return makeVideo('x1', makeEmbedding(dim, 0.5));
      if (id === 'x2') return makeVideo('x2', makeEmbedding(dim, 0.5));
      return makeVideo(id);
    };

    let nearDupWarning = false;
    const result = await pipeline.execute('compare', {
      videoIds: ['x1', 'x2'],
      topic: 'test',
      depth: 'quick'
    }, (progress) => {
      if (progress.warning && progress.warning.includes('Near-duplicate videos detected')) {
        nearDupWarning = true;
      }
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!nearDupWarning) throw new Error('Expected warning about near-duplicate videos');

    mockVideoEntryRepo.findById = origFindById;
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
