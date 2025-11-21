import AnalysisPipeline from '../../services/pipelines/AnalysisPipeline.js';

// Mock dependencies
const mockEmbeddingStore = {};
const mockEmbeddingService = {
  generateEmbedding: async () => new Float32Array(768)
};

const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    title: `Video ${id}`,
    description: `Description for video ${id}`
  })
};

const mockTranscriptChunkRepo = {
  searchByEmbedding: async () => [
    { startTime: 10, text: 'Chunk content' }
  ]
};

const mockOllamaClient = {
  generate: async (prompt) => {
    if (prompt.includes('Compare these perspectives')) {
      return { response: '## Similarities\nBoth videos...\n## Differences\nVideo 1 says...' };
    }
    return { response: 'Individual analysis content' };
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
    ollamaClient: mockOllamaClient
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
      console.error(`❌ ${name}:`, error);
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

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
