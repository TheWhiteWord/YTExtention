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
  searchSummaries: async () => [{ videoId: 'v1', score: 0.9 }],
  dotProduct: (a, b) => {
    // Simple mock: return high similarity for matching test
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }
};

const mockEmbeddingService = {
  generateEmbedding: async (text) => new Float32Array(768).fill(0.1),
  normalize: (embedding) => {
    let sumSquares = 0;
    for (let i = 0; i < embedding.length; i++) {
      sumSquares += embedding[i] * embedding[i];
    }
    const magnitude = Math.sqrt(sumSquares);
    const normalized = new Float32Array(embedding.length);
    for (let i = 0; i < embedding.length; i++) {
      normalized[i] = embedding[i] / magnitude;
    }
    return normalized;
  }
};

const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    videoEntryId: id,
    title: `Video ${id}`,
    aiInsights: { summary: `Summary for video ${id}` },
    sections: [
      {
        title: 'Introduction',
        text: 'This section covers the basics',
        embedding: new Float32Array(768).fill(0.1),
        repStart: 0,
        repEnd: 120
      },
      {
        title: 'Advanced Topics',
        text: 'Deep dive into complex material',
        embedding: new Float32Array(768).fill(0.1),
        repStart: 120,
        repEnd: 300
      }
    ]
  })
};

const mockTranscriptChunkRepo = {};

const mockAiClient = {
  generate: async (model, prompt, options) => {
    if (options?.format === 'json') {
      // Curriculum generation
      if (prompt.includes('complete introductory-to-intermediate curriculum')) {
        return {
          content: JSON.stringify({
            foundations: ['HTML', 'CSS', 'JavaScript Basics'],
            core: ['React', 'State Management', 'API Integration'],
            advanced: ['Performance Optimization', 'Server-Side Rendering']
          })
        };
      }
      // Batch concept extraction
      if (prompt.includes('extract 3-5 key') || prompt.includes('Extract 3-5 key')) {
        // Check if it's a batch prompt (multiple VIDEO entries)
        const videoCount = (prompt.match(/VIDEO \d+:/g) || []).length;
        if (videoCount > 1) {
          // Batch response
          const concepts = [];
          for (let i = 0; i < videoCount; i++) {
            concepts.push({ videoIndex: i, concepts: [`Concept${i}a`, `Concept${i}b`] });
          }
          return { content: JSON.stringify({ concepts }) };
        }
        // Single video fallback
        return { content: '["HTML", "CSS"]' };
      }
      if (prompt.includes('Reference curriculum')) {
        return {
          content: JSON.stringify({
            wellCovered: { concepts: ['HTML'], percentage: 50 },
            partiallyCovered: { concepts: [{ name: 'CSS', suggestion: 'More flexbox' }], percentage: 30 },
            missing: { concepts: [{ name: 'JS', priority: 'high' }], percentage: 20 },
            recommendations: 'Learn JS'
          })
        };
      }
    }
    return { content: 'Content' };
  }
};

// Test Suite
async function runTests() {
  console.log('🧪 Starting GapAnalysis Integration Tests...');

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

  // Test 1: Gap Analysis (basic)
  await test('Gap Analysis: Web Development', async () => {
    const result = await pipeline.execute('gaps', {
      domain: 'web development',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!result.result.metadata.coverage) throw new Error('Missing coverage metadata');

    const { wellCovered, partiallyCovered, missing } = result.result.metadata.coverage;
    const totalPct = wellCovered.percentage + partiallyCovered.percentage + missing.percentage;

    if (Math.abs(totalPct - 100) > 1) throw new Error(`Percentages sum to ${totalPct}, expected 100`);
    if (!result.result.content.includes('Learn JS')) throw new Error('Missing recommendations');
  });

  // Test 2: Batch extraction returns concepts for all videos
  await test('Batch extraction returns concepts for all videos', async () => {
    const videos = [
      { title: 'Video 1', aiInsights: { summary: 'Summary 1' } },
      { title: 'Video 2', aiInsights: { summary: 'Summary 2' } },
      { title: 'Video 3', aiInsights: { summary: 'Summary 3' } }
    ];

    const result = await pipeline._extractConceptsBatch(videos, 'test domain');

    if (!Array.isArray(result)) throw new Error('Result is not an array');
    if (result.length !== 3) throw new Error(`Expected 3 concept arrays, got ${result.length}`);
    if (!result.every(arr => Array.isArray(arr))) throw new Error('Not all results are arrays');
  });

  // Test 3: Batch count mismatch triggers fallback
  await test('Batch count mismatch triggers fallback', async () => {
    const videos = [
      { title: 'Video 1', aiInsights: { summary: 'Summary 1' } },
      { title: 'Video 2', aiInsights: { summary: 'Summary 2' } },
      { title: 'Video 3', aiInsights: { summary: 'Summary 3' } }
    ];

    // Mock aiClient to return incomplete batch
    const originalGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (options?.format === 'json' && prompt.includes('extract 3-5 key')) {
        const videoCount = (prompt.match(/VIDEO \d+:/g) || []).length;
        if (videoCount > 1) {
          // Return only 2 of 3
          return {
            content: JSON.stringify({
              concepts: [
                { videoIndex: 0, concepts: ['A'] },
                { videoIndex: 1, concepts: ['B'] }
              ]
            })
          };
        }
        return { content: '["Fallback"]' };
      }
      return originalGenerate(model, prompt, options);
    };

    const result = await pipeline._extractConceptsBatch(videos, 'test domain');

    mockAiClient.generate = originalGenerate;

    if (result.length !== 3) throw new Error(`Expected 3 concept arrays after fallback, got ${result.length}`);
    if (result[2].length === 0) throw new Error('Fallback did not fill missing video');
  });

  // Test 4: Embedding matching identifies coverage levels
  await test('Embedding matching identifies coverage levels', async () => {
    const concepts = ['machine learning', 'neural networks'];
    const domainVideos = [
      {
        videoEntryId: 'v1',
        title: 'ML Intro',
        sections: [
          {
            title: 'Basics',
            text: 'Introduction to machine learning',
            embedding: new Float32Array(768).fill(0.1),
            repStart: 0,
            repEnd: 100
          }
        ]
      }
    ];

    const result = await pipeline._matchConceptsEmbeddings(concepts, domainVideos);

    if (result.length !== 2) throw new Error(`Expected 2 results, got ${result.length}`);
    if (!result[0].coverage) throw new Error('Missing coverage level');
    if (!['deeply_covered', 'mentioned', 'absent'].includes(result[0].coverage)) {
      throw new Error(`Invalid coverage level: ${result[0].coverage}`);
    }
  });

  // Test 5: Section-level coverage with timestamps
  await test('Section-level coverage includes timestamps', async () => {
    const concepts = ['deep learning'];
    const domainVideos = [
      {
        videoEntryId: 'v1',
        title: 'DL Video',
        sections: [
          {
            title: 'Neural Networks',
            text: 'Deep learning fundamentals',
            embedding: new Float32Array(768).fill(0.1),
            repStart: 60,
            repEnd: 180
          }
        ]
      }
    ];

    const result = await pipeline._matchConceptsEmbeddings(concepts, domainVideos);

    if (result[0].sections.length === 0) throw new Error('No sections returned');
    const section = result[0].sections[0];
    if (typeof section.repStart !== 'number') throw new Error('Missing repStart');
    if (typeof section.repEnd !== 'number') throw new Error('Missing repEnd');
    if (!section.sectionTitle) throw new Error('Missing section title');
  });

  // Test 6: Gaps pipeline uses 3 LLM calls (not N+1)
  await test('Gaps pipeline uses 3 LLM calls', async () => {
    const result = await pipeline.execute('gaps', {
      domain: 'web development',
      depth: 'standard'
    });

    if (result.result.metadata.llmCalls !== 3) {
      throw new Error(`Expected 3 LLM calls, got ${result.result.metadata.llmCalls}`);
    }
  });

  // Test 7: Embedding matching handles absent concepts
  await test('Embedding matching identifies absent concepts', async () => {
    const concepts = ['quantum computing'];
    const domainVideos = [
      {
        videoEntryId: 'v1',
        title: 'Cooking Video',
        sections: [
          {
            title: 'Recipe',
            text: 'How to bake a cake',
            embedding: new Float32Array(768).fill(0.001), // Very different embedding
            repStart: 0,
            repEnd: 100
          }
        ]
      }
    ];

    // Override dotProduct to return low similarity for this test
    const originalDotProduct = mockEmbeddingStore.dotProduct;
    mockEmbeddingStore.dotProduct = () => 0.3; // Below 0.65 threshold

    const result = await pipeline._matchConceptsEmbeddings(concepts, domainVideos);

    mockEmbeddingStore.dotProduct = originalDotProduct;

    if (result[0].coverage !== 'absent') {
      throw new Error(`Expected 'absent' coverage, got '${result[0].coverage}'`);
    }
  });

  // Test 8: Concept clustering merges synonyms
  await test('Concept clustering merges synonyms', async () => {
    const concepts = ['SGD', 'gradient descent', 'stochastic gradient descent'];

    // Mock: return embeddings where similar text → similar embeddings
    // We'll use a simple hash-based mock: words share dimensions
    const synonymDotProduct = (a, b) => {
      // All mock embeddings are normalized Float32Array(768).fill(0.1) → dot = 768 * 0.01 / normalized
      // Actually with normalization: 0.1 → normalized to unit length
      // For 768 dims: sumSquares = 768 * 0.01 = 7.68, magnitude = 2.77
      // normalized[i] = 0.1 / 2.77 = 0.036
      // dot = 768 * (0.036)^2 = 0.997
      // So identical embeddings give ~1.0
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
      return sum;
    };

    const originalDotProduct = mockEmbeddingStore.dotProduct;
    mockEmbeddingStore.dotProduct = synonymDotProduct;

    const result = await pipeline._clusterConcepts(concepts);
    mockEmbeddingStore.dotProduct = originalDotProduct;

    if (result.length !== 1) throw new Error(`Expected 1 cluster, got ${result.length}`);
    if (result[0] !== 'SGD') throw new Error(`Expected canonical 'SGD', got '${result[0]}'`);
  });

  // Test 9: Distinct concepts remain separate
  await test('Distinct concepts remain separate', async () => {
    const concepts = ['HTML', 'quantum computing', 'neural networks'];

    // Mock: return distinct embeddings (low dot product)
    const distinctDotProduct = (a, b) => {
      // Return 0.5 (below 0.88 threshold) to simulate distinct concepts
      return 0.5;
    };

    const originalDotProduct = mockEmbeddingStore.dotProduct;
    mockEmbeddingStore.dotProduct = distinctDotProduct;

    const result = await pipeline._clusterConcepts(concepts);
    mockEmbeddingStore.dotProduct = originalDotProduct;

    if (result.length !== 3) throw new Error(`Expected 3 clusters, got ${result.length}`);
    // All three should be present
    if (!result.includes('HTML')) throw new Error('HTML missing');
    if (!result.includes('quantum computing')) throw new Error('quantum computing missing');
    if (!result.includes('neural networks')) throw new Error('neural networks missing');
  });

  // Test 10: Canonical name = shortest variant
  await test('Canonical name is shortest variant', async () => {
    const concepts = ['stochastic gradient descent', 'SGD'];

    // High similarity mock
    const highDotProduct = () => 0.95;
    const originalDotProduct = mockEmbeddingStore.dotProduct;
    mockEmbeddingStore.dotProduct = highDotProduct;

    const result = await pipeline._clusterConcepts(concepts);
    mockEmbeddingStore.dotProduct = originalDotProduct;

    if (result.length !== 1) throw new Error(`Expected 1 cluster, got ${result.length}`);
    if (result[0] !== 'SGD') throw new Error(`Expected canonical 'SGD', got '${result[0]}'`);
  });

  // Test 11: Empty input returns empty array
  await test('Empty input returns empty array', async () => {
    const result = await pipeline._clusterConcepts([]);
    if (!Array.isArray(result) || result.length !== 0) {
      throw new Error(`Expected empty array, got ${JSON.stringify(result)}`);
    }
  });

  // Test 13: Curriculum generation returns structured curriculum
  await test('Curriculum generation returns structured curriculum', async () => {
    const curriculum = await pipeline._generateCurriculum('web development');

    if (!curriculum.foundations || !Array.isArray(curriculum.foundations)) {
      throw new Error('Missing foundations array');
    }
    if (!curriculum.core || !Array.isArray(curriculum.core)) {
      throw new Error('Missing core array');
    }
    if (!curriculum.advanced || !Array.isArray(curriculum.advanced)) {
      throw new Error('Missing advanced array');
    }
    if (curriculum.foundations.length === 0) throw new Error('Foundations should not be empty');
  });

  // Test 14: Curriculum generation failure uses fallback
  await test('Curriculum generation failure uses fallback', async () => {
    const originalGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('complete introductory-to-intermediate curriculum')) {
        throw new Error('LLM failure');
      }
      return originalGenerate(model, prompt, options);
    };

    const curriculum = await pipeline._generateCurriculum('web development');

    mockAiClient.generate = originalGenerate;

    if (!curriculum.foundations || !Array.isArray(curriculum.foundations)) {
      throw new Error('Fallback should provide foundations array');
    }
    if (curriculum.foundations.length !== 0) {
      throw new Error('Fallback foundations should be empty');
    }
  });

  // Test 15: Coverage analysis accepts curriculum
  await test('Coverage analysis accepts curriculum parameter', async () => {
    const curriculum = { foundations: ['HTML'], core: ['React'], advanced: ['SSR'] };
    const concepts = ['HTML', 'CSS'];

    const result = await pipeline._analyzeCoverage(concepts, 'web development', curriculum);

    if (!result.wellCovered || !result.missing) {
      throw new Error('Coverage result missing expected fields');
    }
    if (result.wellCovered.concepts[0] !== 'HTML') {
      throw new Error('WellCovered should include HTML');
    }
  });

  // Test 12: Concepts with empty strings are filtered
  await test('Empty strings are filtered', async () => {
    const concepts = ['SGD', '', '  ', null, undefined];

    const highDotProduct = () => 0.95;
    const originalDotProduct = mockEmbeddingStore.dotProduct;
    mockEmbeddingStore.dotProduct = highDotProduct;

    const result = await pipeline._clusterConcepts(concepts);
    mockEmbeddingStore.dotProduct = originalDotProduct;

    // Only 'SGD' should survive filtering
    if (result.length !== 1) throw new Error(`Expected 1 cluster, got ${result.length}`);
    if (result[0] !== 'SGD') throw new Error(`Expected 'SGD', got '${result[0]}'`);
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
