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
const mockEmbeddingStore = {};
const mockEmbeddingService = {
  generateEmbedding: async () => new Float32Array(768).fill(0.1),
  normalize: (e) => e
};

const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    title: `Video ${id}`,
    aiInsights: { summary: `Summary for video ${id}` },
    sections: []
  }),
  findByYoutubeId: async (youtubeId) => ({
    videoEntryId: `uuid-for-${youtubeId}`,
    id: `uuid-for-${youtubeId}`,
    title: `Video ${youtubeId}`,
    aiInsights: { summary: `Summary for video ${youtubeId}` },
    sections: []
  })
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

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
