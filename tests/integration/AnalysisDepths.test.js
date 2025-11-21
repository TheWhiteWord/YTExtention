import AnalysisPipeline from '../../services/pipelines/AnalysisPipeline.js';

// Mock dependencies
const mockEmbeddingStore = {
  searchSummaries: async () => [{ id: 'v1', score: 0.9 }]
};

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
    { startTime: 10, text: 'Chunk 1' },
    { startTime: 20, text: 'Chunk 2' }
  ]
};

const mockOllamaClient = {
  generate: async (prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('Group these chunks')) {
        return { response: '{"Theme A": [1], "Theme B": [2]}' };
      }
      return { response: '[1]' };
    }
    if (prompt.includes('YES or NO')) return { response: 'YES' };
    return { response: 'Generated content' };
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
    // Note: In mock env, this is fast, but we check logic flow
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

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
