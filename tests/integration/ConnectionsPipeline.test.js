import ConnectionsPipeline from '../../services/pipelines/ConnectionsPipeline.js';

// Mock dependencies
const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    videoEntryId: id,
    title: id === 'v2' ? 'Neural Networks Part 2' : 'Neural Networks Part 1',
    channelTitle: 'AI Channel',
    description: 'Description',
    embedding: new Float32Array(768).map(() => Math.random() * 0.1)
  }),
  getAll: async () => [
    { id: 'v1', videoEntryId: 'v1', title: 'Neural Networks Part 1', channelTitle: 'AI Channel', embedding: new Float32Array(768).map(() => Math.random() * 0.1) },
    { id: 'v2', videoEntryId: 'v2', title: 'Neural Networks Part 2', channelTitle: 'AI Channel', embedding: new Float32Array(768).map(() => Math.random() * 0.1) },
    { id: 'v3', videoEntryId: 'v3', title: 'Other Video', channelTitle: 'Other Channel' }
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
  findUserPatternConnections: async () => [],
  findEmbeddingSimilarityConnections: async (source, candidates) => {
    // Only produce embedding connections when source has an embedding
    if (!source.embedding) return [];
    return candidates
      .filter(c => c.embedding && c.id !== source.id)
      .map(c => ({
        targetVideoId: c.id,
        connectionType: 'thematic-embedding',
        confidence: 0.85,
        strength: 8,
        rationale: 'Embedding similarity: 85%',
        evidence: ['L1 embedding dot product: 0.850'],
        recommendedAction: 'view-next',
        metadata: { discoveryStrategy: 'embedding-similarity', similarityScore: 0.85 }
      }));
  }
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

  // Test 2: Embedding connections appear in results
  await test('Connections: Embedding Similarity', async () => {
    const result = await pipeline.execute('v2');

    if (result.status !== 'completed') throw new Error('Pipeline failed');

    // v2 has embedding, v1 has embedding, v3 does not → embedding strategy should find v1
    const embeddingConnections = result.result.connectionMap.similar.filter(
      c => c.connectionType === 'thematic-embedding'
    );

    if (embeddingConnections.length === 0) throw new Error('Missing thematic-embedding connections');
    if (embeddingConnections[0].targetVideoId !== 'v1') throw new Error('Wrong embedding target');
    if (embeddingConnections[0].metadata.discoveryStrategy !== 'embedding-similarity') throw new Error('Wrong strategy');
  });

  // Test 3: Save-time persistence — discovery results persisted to store
  await test('Connections: Save-time persistence', async () => {
    const { KnowledgeConnectionRepository } = await import('../../models/KnowledgeConnectionRepository.js');
    const { ConnectionDiscovery } = await import('../../services/ConnectionDiscovery.js');
    const mockIDB = (await import('../mocks/idb-mock.js')).default;
    mockIDB.cleanup();

    const videoRepo = {
      findById: async (id) => ({
        id,
        videoEntryId: id,
        title: 'Test Video',
        channelTitle: 'Test Channel',
        embedding: new Float32Array(768).fill(0.1)
      }),
      getAll: async () => [
        { id: 'v1', videoEntryId: 'v1', title: 'Test Video', channelTitle: 'Test Channel', embedding: new Float32Array(768).fill(0.1) },
        { id: 'v2', videoEntryId: 'v2', title: 'Test Video 2', channelTitle: 'Test Channel', embedding: new Float32Array(768).fill(0.1) }
      ]
    };

    const knowledgeConnRepo = new KnowledgeConnectionRepository();
    await knowledgeConnRepo.initialize();
    const connectionDiscovery = new ConnectionDiscovery();

    // Simulate _runConnectionsDiscovery
    const sourceVideo = await videoRepo.findById('v1');
    if (!sourceVideo) throw new Error('Source video not found');

    const candidates = (await videoRepo.getAll()).filter(v => v.videoEntryId !== 'v1');
    await knowledgeConnRepo.deleteConnectionsForVideo('v1');

    const result = await connectionDiscovery.discoverConnections({
      sourceVideoId: 'v1',
      maxSuggestions: 10,
      minConfidence: 0.5
    });

    for (const suggestion of result.suggestions) {
      await knowledgeConnRepo.create({
        sourceVideoId: 'v1',
        targetVideoId: suggestion.targetVideoId,
        connectionType: suggestion.connectionType,
        similarityScore: suggestion.confidence,
        matchingStrategy: suggestion.metadata?.discoveryStrategy || 'unknown',
        relationship: {
          strength: suggestion.strength,
          direction: 'bidirectional',
          topicOverlap: suggestion.metadata?.commonThemes || []
        },
        analysis: {
          confidence: suggestion.confidence,
          reasoning: suggestion.rationale
        }
      });
    }

    const connections = await knowledgeConnRepo.getConnectionsForVideo('v1');
    if (connections.all.length === 0) throw new Error('No connections persisted');
    console.log(`     📊 Persisted ${connections.all.length} connections`);
  });

  // Test 4: Invalidation on re-save — old connections deleted before re-discovery
  await test('Connections: Invalidation on re-save', async () => {
    const { KnowledgeConnectionRepository } = await import('../../models/KnowledgeConnectionRepository.js');
    const mockIDB = (await import('../mocks/idb-mock.js')).default;
    mockIDB.cleanup();

    const knowledgeConnRepo = new KnowledgeConnectionRepository();
    await knowledgeConnRepo.initialize();

    // Create initial connection
    await knowledgeConnRepo.create({
      sourceVideoId: 'v1',
      targetVideoId: 'v2',
      connectionType: 'thematic-similarity',
      similarityScore: 0.8,
      matchingStrategy: 'content',
      relationship: { strength: 7, direction: 'bidirectional', topicOverlap: [] },
      analysis: { confidence: 0.8, reasoning: 'test' }
    });

    let connections = await knowledgeConnRepo.getConnectionsForVideo('v1');
    if (connections.all.length !== 1) throw new Error('Expected 1 connection before invalidation');

    // Invalidate
    await knowledgeConnRepo.deleteConnectionsForVideo('v1');
    connections = await knowledgeConnRepo.getConnectionsForVideo('v1');
    if (connections.all.length !== 0) throw new Error('Expected 0 connections after invalidation');
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
}

runTests().catch(console.error);
