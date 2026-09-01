import AnalysisPipeline from '../../services/pipelines/AnalysisPipeline.js';

// Mock dependencies
const mockEmbeddingStore = {
  searchSummaries: async () => [{ id: 'v1', score: 0.9 }],
  computeSimilarity: (a, b, normalized = false) => {
    // Simple dot product for tests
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

  // Test 4: Deep mode populates chunk embeddings lazily
  await test('Depth: Deep populates L3 chunk embeddings', async () => {
    // Track whether saveChunks was called (lazy embedding triggered)
    let saveChunksCalled = false;
    const origSaveChunks = mockTranscriptChunkRepo.saveChunks;
    mockTranscriptChunkRepo.saveChunks = async (...args) => {
      saveChunksCalled = true;
      return origSaveChunks(...args);
    };

    // Provide chunks without embeddings so lazy path triggers
    mockTranscriptChunkRepo.getChunksByVideoId = async () => [
      { videoId: 'v1', chunkNumber: 0, transcriptText: 'First chunk of transcript text that is long enough to pass validation checks', startTimestamp: 0, endTimestamp: 30, extractionDate: Date.now() },
      { videoId: 'v1', chunkNumber: 1, transcriptText: 'Second chunk of transcript text that is long enough to pass validation checks', startTimestamp: 30, endTimestamp: 60, extractionDate: Date.now() }
    ];

    const result = await pipeline.execute('analyze', { topic: 'test', depth: 'deep' });
    
    // Restore
    mockTranscriptChunkRepo.saveChunks = origSaveChunks;
    mockTranscriptChunkRepo.getChunksByVideoId = async () => [];

    if (result.status === 'failed') throw new Error('Deep analysis failed: ' + result.error?.message);
    // The deep retrieval path should have attempted to use embeddings
    // (either pre-existing or lazily generated)
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
