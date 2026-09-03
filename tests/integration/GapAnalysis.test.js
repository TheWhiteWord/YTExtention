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
      if (prompt.includes('Compare these covered concepts')) {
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

  // Test 6: Gaps pipeline uses 2 LLM calls (not N+1)
  await test('Gaps pipeline uses 2 LLM calls', async () => {
    const result = await pipeline.execute('gaps', {
      domain: 'web development',
      depth: 'standard'
    });

    if (result.result.metadata.llmCalls !== 2) {
      throw new Error(`Expected 2 LLM calls, got ${result.result.metadata.llmCalls}`);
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

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
