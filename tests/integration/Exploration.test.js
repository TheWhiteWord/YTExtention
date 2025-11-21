import PipelineOrchestrator from '../../services/PipelineOrchestrator.js';

// Mock dependencies
const mockEmbeddingStore = {
  searchSummaries: async () => []
};

const mockVideoEntryRepo = {
  getAll: async () => [],
  addTag: async () => {},
  removeTag: async () => {},
  updateNotes: async () => {},
  addToCollection: async () => {},
  removeFromCollection: async () => {}
};

const mockStudyRepo = {
  getAll: async () => []
};

const mockCollectionRepo = {
  findByName: async () => null
};

const mockConnectionDiscovery = {
  discoverConnections: async () => ({
    suggestions: [
      { targetVideoId: 'v2', confidence: 0.8, rationale: 'Similar topic', connectionType: 'thematic', strength: 8 }
    ]
  })
};

const mockOllamaClient = {
  generate: async () => ({ response: '{"type": "exploration", "confidence": 0.9}' })
};

const mockRagService = {};

// Test Suite
async function runTests() {
  console.log('🧪 Starting Exploration Integration Tests...');
  
  const orchestrator = new PipelineOrchestrator({
    embeddingStore: mockEmbeddingStore,
    videoEntryRepo: mockVideoEntryRepo,
    studyRepo: mockStudyRepo,
    collectionRepo: mockCollectionRepo,
    connectionDiscovery: mockConnectionDiscovery,
    ollamaClient: mockOllamaClient,
    ragService: mockRagService
  });

  let passed = 0;
  let total = 0;

  // Helper to run test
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

  // Setup mock data
  const now = new Date();
  const oldDate = new Date(now);
  oldDate.setDate(now.getDate() - 40); // 40 days ago
  
  const recentDate = new Date(now);
  recentDate.setDate(now.getDate() - 5); // 5 days ago

  const mockVideos = [
    {
      videoEntryId: 'v1',
      title: 'Old Unwatched Video',
      createdAt: oldDate.toISOString(),
      watchStatus: 'unwatched',
      watchPercent: 0
    },
    {
      videoEntryId: 'v2',
      title: 'Recent Unwatched Video',
      createdAt: recentDate.toISOString(),
      watchStatus: 'unwatched',
      watchPercent: 0
    },
    {
      videoEntryId: 'v3',
      title: 'Old Watched Video',
      createdAt: oldDate.toISOString(),
      watchStatus: 'watched',
      watchPercent: 100
    }
  ];

  mockVideoEntryRepo.getAll = async () => mockVideos;

  // Test 1: Unwatched Old Videos
  await test('Exploration: Unwatched Old Videos', async () => {
    // Mock intent detection to return exploration
    mockOllamaClient.generate = async () => ({ response: '{"type": "exploration", "confidence": 0.95}' });
    
    const result = await orchestrator.executeChat('Show me unwatched videos from a long time ago');
    
    if (result.type !== 'exploration') throw new Error(`Expected type 'exploration', got '${result.type}'`);
    if (!result.cards || result.cards.length !== 1) throw new Error(`Expected 1 card, got ${result.cards?.length}`);
    if (result.cards[0].id !== 'v1') throw new Error(`Expected video v1, got ${result.cards[0].id}`);
    if (!result.message.includes('Found 1 videos')) throw new Error('Message should mention found videos');
  });

  // Test 2: No Unwatched Old Videos
  await test('Exploration: No Unwatched Old Videos', async () => {
    mockVideoEntryRepo.getAll = async () => [mockVideos[1], mockVideos[2]]; // Only recent or watched
    
    const result = await orchestrator.executeChat('Show me forgotten videos');
    
    if (result.type !== 'exploration') throw new Error(`Expected type 'exploration', got '${result.type}'`);
    if (result.cards && result.cards.length > 0) throw new Error('Expected no cards');
    if (!result.message.includes('caught up')) throw new Error('Message should say caught up');
  });

  // Test 3: Missing Topics
  await test('Exploration: Missing Topics', async () => {
    // Mock intent
    mockOllamaClient.generate = async (model, prompt) => {
      if (prompt && prompt.includes('intent')) return { response: '{"type": "exploration", "confidence": 0.95}' };
      if (prompt && prompt.includes('Analyze these tags')) return { response: '**Domain**: Tech\n**Missing Topics**: Testing' };
      return { response: '' };
    };
    
    // Mock videos and tags
    mockVideoEntryRepo.getAll = async () => Array(10).fill({ tags: ['t1', 't2'] });
    mockVideoEntryRepo.tagRepo = {
      getAll: async () => [
        { tagId: 't1', displayName: 'javascript' },
        { tagId: 't2', displayName: 'react' }
      ]
    };
    
    const result = await orchestrator.executeChat('What topics am I missing?');
    
    if (result.type !== 'exploration') throw new Error(`Expected type 'exploration', got '${result.type}'`);
    if (!result.message.includes('Missing Topics')) throw new Error('Message should contain analysis');
  });

  // Test 4: Recommendations
  await test('Exploration: Recommendations', async () => {
    // Mock intent
    mockOllamaClient.generate = async (model, prompt) => {
      if (prompt && prompt.includes('intent')) return { response: '{"type": "exploration", "confidence": 0.95}' };
      return { response: '' };
    };
    
    // Mock recently viewed
    mockVideoEntryRepo.getRecentlyViewedVideos = async () => [{ videoEntryId: 'v1', title: 'Source Video' }];
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'v2') return { videoEntryId: 'v2', title: 'Recommended Video' };
      return null;
    };
    
    const result = await orchestrator.executeChat('Recommend something');
    
    if (result.type !== 'exploration') throw new Error(`Expected type 'exploration', got '${result.type}'`);
    if (!result.cards || result.cards.length !== 1) throw new Error(`Expected 1 card, got ${result.cards?.length}`);
    if (result.cards[0].id !== 'v2') throw new Error(`Expected video v2, got ${result.cards[0].id}`);
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
