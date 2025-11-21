import ConnectionsPipeline from '../../services/pipelines/ConnectionsPipeline.js';

// Mock dependencies
const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    title: id === 'v2' ? 'Neural Networks Part 2' : 'Neural Networks Part 1',
    channelTitle: 'AI Channel',
    description: 'Description'
  }),
  findAll: async () => [
    { id: 'v1', title: 'Neural Networks Part 1', channelTitle: 'AI Channel' },
    { id: 'v2', title: 'Neural Networks Part 2', channelTitle: 'AI Channel' },
    { id: 'v3', title: 'Other Video', channelTitle: 'Other Channel' }
  ]
};

const mockConnectionDiscovery = {
  findThematicConnections: async () => [{ targetVideoId: 'v3', connectionType: 'thematic-similarity', confidence: 0.8, strength: 5, rationale: 'Similar' }],
  findSequentialConnections: async (source) => {
    if (source.id === 'v2') {
      return [{ targetVideoId: 'v1', connectionType: 'leads-to', confidence: 0.9, strength: 8, rationale: 'Part 1' }];
    }
    return [];
  },
  findAuthorConnections: async () => [{ targetVideoId: 'v1', connectionType: 'same-author', confidence: 0.8, strength: 6, rationale: 'Same author' }],
  findComplementaryConnections: async () => [],
  findUserPatternConnections: async () => []
};

// Test Suite
async function runTests() {
  console.log('🧪 Starting ConnectionsPipeline Integration Tests...');
  
  const pipeline = new ConnectionsPipeline({
    connectionDiscovery: mockConnectionDiscovery,
    videoEntryRepo: mockVideoEntryRepo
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

  // Test 1: Connections Discovery
  await test('Connections: Discovery', async () => {
    const start = Date.now();
    const result = await pipeline.execute('v2');
    const duration = Date.now() - start;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (duration > 5000) throw new Error(`Took too long: ${duration}ms`);
    
    // Check prerequisites (Part 2 should have Part 1 as prerequisite)
    // Note: 'leads-to' maps to prerequisites in my implementation?
    // Let's check _groupByType:
    // case 'leads-to': map.prerequisites.push(conn);
    // Yes.
    
    if (result.result.connectionMap.prerequisites.length === 0) throw new Error('Missing prerequisite');
    if (result.result.connectionMap.prerequisites[0].targetVideoId !== 'v1') throw new Error('Wrong prerequisite');
    
    // Check same author
    if (result.result.connectionMap.sameAuthor.length === 0) throw new Error('Missing same author');
    
    // Check content
    if (!result.result.content.includes('Neural Networks Part 1')) throw new Error('Content missing title');
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
