import PipelineOrchestrator from '../../services/PipelineOrchestrator.js';

// Mock dependencies
const mockEmbeddingStore = {};
const mockVideoEntryRepo = {};
const mockCollectionRepo = {};
const mockConnectionDiscovery = {};
const mockRagService = {};

const mockStudyRepo = {
  create: async (study) => {
    if (!study.title || !study.content || !study.sourceVideoIds) throw new Error('Invalid study');
    return 'study-uuid-123';
  }
};

const mockOllamaClient = {
  generate: async () => ({ response: '{"type": "save-study", "confidence": 0.95}' })
};

// Test Suite
async function runTests() {
  console.log('🧪 Starting Save Study Integration Tests...');
  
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

  // Test 1: Save with quoted title
  await test('Save Study: Quoted Title', async () => {
    const context = {
      messages: [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hi there' }
      ],
      items: [{ type: 'video', id: 'v1' }]
    };
    
    const result = await orchestrator.executeChat('save study as "My Chat"', context);
    
    if (result.type !== 'save-study') throw new Error(`Expected type 'save-study', got '${result.type}'`);
    if (result.studyId !== 'study-uuid-123') throw new Error('Expected studyId');
    if (!result.message.includes('My Chat')) throw new Error('Message should contain title');
  });

  // Test 2: Save with command
  await test('Save Study: Command', async () => {
    const context = {
      messages: [{ role: 'user', content: 'Hi' }],
      items: [{ type: 'video', id: 'v1' }]
    };
    
    const result = await orchestrator.executeChat('/save-study My Command Title', context);
    
    if (result.type !== 'save-study') throw new Error(`Expected type 'save-study', got '${result.type}'`);
  });

  // Test 3: Missing Title
  await test('Save Study: Missing Title', async () => {
    const result = await orchestrator.executeChat('save study', {});
    
    if (result.type !== 'conversation') throw new Error(`Expected type 'conversation', got '${result.type}'`);
    if (!result.message.includes('What should I title')) throw new Error('Should ask for title');
  });

  // Test 4: Missing Videos
  await test('Save Study: Missing Videos', async () => {
    const context = {
      messages: [{ role: 'user', content: 'Hi' }],
      items: [] // No videos
    };
    
    const result = await orchestrator.executeChat('save study as "Fail"', context);
    
    if (result.type !== 'error') throw new Error(`Expected type 'error', got '${result.type}'`);
    if (!result.message.includes('No videos')) throw new Error('Should complain about missing videos');
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
