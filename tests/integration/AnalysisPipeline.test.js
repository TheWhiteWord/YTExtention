import AnalysisPipeline from '../../services/pipelines/AnalysisPipeline.js';

// Mock dependencies
const mockEmbeddingStore = {
  searchSummaries: async () => [
    { id: 'v1', score: 0.9 },
    { id: 'v2', score: 0.85 },
    { id: 'v3', score: 0.8 }
  ]
};

const mockEmbeddingService = {
  generateEmbedding: async () => new Float32Array(768)
};

const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    title: `Video ${id}`,
    description: `Description for video ${id} about machine learning`
  })
};

const mockTranscriptChunkRepo = {
  searchByEmbedding: async () => [
    { startTime: 10, text: 'Machine learning is great.' },
    { startTime: 60, text: 'Neural networks are powerful.' }
  ]
};

const mockOllamaClient = {
  generate: async (prompt, options) => {
    if (options?.format === 'json') {
      return { response: '[1, 2]' }; // Filter keeps first 2
    }
    return { response: 'Analysis content with (Video v1, 10s).' };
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
    if (stages.length !== 4) throw new Error(`Expected 4 stages, got ${stages.length}`);
    if (stages[0].status !== 'completed') throw new Error('Stage 1 failed');
    if (stages[3].status !== 'completed') throw new Error('Stage 4 failed');
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
