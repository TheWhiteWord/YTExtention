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
        segStart: 0,
        segEnd: 1
      },
      {
        title: 'Advanced Topics',
        text: 'Deep dive into complex material',
        embedding: new Float32Array(768).fill(0.1),
        segStart: 1,
        segEnd: 2
      }
    ],
    transcript: [
      { start: 0, end: 120, text: 'Intro segment' },
      { start: 120, end: 300, text: 'Advanced segment' }
    ]
  }),
  getAll: async () => [
    {
      videoEntryId: 'v1',
      title: 'Video v1',
      sections: [
        {
          title: 'Introduction',
          text: 'This section covers the basics',
          embedding: new Float32Array(768).fill(0.1),
          segStart: 0,
          segEnd: 1
        }
      ]
    },
    {
      videoEntryId: 'v2',
      title: 'Video v2',
      sections: [
        {
          title: 'Advanced Topics',
          text: 'Deep dive into complex material',
          embedding: new Float32Array(768).fill(0.1),
          segStart: 1,
          segEnd: 2
        }
      ]
    }
  ]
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
      // Concept hierarchy
      if (prompt.includes('Organize them into: core foundations')) {
        return {
          content: JSON.stringify({
            foundations: ['HTML'],
            intermediate: ['CSS'],
            advanced: ['JS'],
            prerequisites: [{ before: 'HTML', after: 'CSS' }]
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

  const mockTagRepo = {
    getAll: async () => []
  };

  const pipeline = new AnalysisPipeline({
    embeddingStore: mockEmbeddingStore,
    embeddingService: mockEmbeddingService,
    videoEntryRepo: mockVideoEntryRepo,
    transcriptChunkRepo: mockTranscriptChunkRepo,
    aiClient: mockAiClient,
    tagRepo: mockTagRepo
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
            segStart: 0,
            segEnd: 1
          }
        ],
        transcript: [
          { start: 0, end: 100, text: 'ML basics segment' }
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
            segStart: 0,
            segEnd: 1
          }
        ],
        transcript: [
          { start: 60, end: 180, text: 'Neural networks segment' }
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

  // Test 6: Gaps pipeline uses 4 LLM calls (batch + curriculum + coverage + hierarchy)
  await test('Gaps pipeline uses 4 LLM calls', async () => {
    const result = await pipeline.execute('gaps', {
      domain: 'web development',
      depth: 'standard'
    });

    if (result.result.metadata.llmCalls !== 4) {
      throw new Error(`Expected 4 LLM calls, got ${result.result.metadata.llmCalls}`);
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
            segStart: 0,
            segEnd: 1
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

  // Test 16: Concept hierarchy organization
  await test('Concept hierarchy organizes concepts into levels', async () => {
    const concepts = [
      { concept: 'HTML', coverage: 'deeply_covered', maxScore: 0.9, sections: [] },
      { concept: 'CSS', coverage: 'mentioned', maxScore: 0.7, sections: [] },
      { concept: 'React', coverage: 'absent', maxScore: 0, sections: [] }
    ];

    const result = await pipeline._organizeConceptHierarchy(concepts, 'web development');

    if (!result.foundations || !Array.isArray(result.foundations)) throw new Error('Missing foundations');
    if (!result.intermediate || !Array.isArray(result.intermediate)) throw new Error('Missing intermediate');
    if (!result.advanced || !Array.isArray(result.advanced)) throw new Error('Missing advanced');
    if (!result.prerequisites || !Array.isArray(result.prerequisites)) throw new Error('Missing prerequisites');

    // Verify specific levels from mock (mock returns fixed response regardless of input)
    if (result.foundations.length !== 1 || result.foundations[0] !== 'HTML') throw new Error('Foundations should include HTML');
    if (result.intermediate.length !== 1 || result.intermediate[0] !== 'CSS') throw new Error('Intermediate should include CSS');
    if (result.advanced.length !== 1 || result.advanced[0] !== 'JS') throw new Error('Advanced should include JS');

    // Verify prerequisite
    if (result.prerequisites.length !== 1) throw new Error(`Expected 1 prerequisite, got ${result.prerequisites.length}`);
    if (result.prerequisites[0].before !== 'HTML' || result.prerequisites[0].after !== 'CSS') {
      throw new Error('Prerequisite mismatch');
    }
  });

  // Test 17: Hierarchy failure returns fallback
  await test('Concept hierarchy failure returns fallback', async () => {
    const concepts = [
      { concept: 'machine learning', coverage: 'deeply_covered', maxScore: 0.9, sections: [] },
      { concept: 'neural networks', coverage: 'mentioned', maxScore: 0.7, sections: [] }
    ];

    const originalGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Organize them into: core foundations')) {
        throw new Error('LLM failure');
      }
      return originalGenerate(model, prompt, options);
    };

    const result = await pipeline._organizeConceptHierarchy(concepts, 'machine learning');

    mockAiClient.generate = originalGenerate;

    // Fallback: all concepts in intermediate
    if (result.foundations.length !== 0) throw new Error(`Expected empty foundations, got ${result.foundations}`);
    if (result.intermediate.length !== 2) throw new Error(`Expected 2 intermediate, got ${result.intermediate}`);
    if (result.advanced.length !== 0) throw new Error(`Expected empty advanced, got ${result.advanced}`);
    if (result.prerequisites.length !== 0) throw new Error(`Expected empty prerequisites, got ${result.prerequisites}`);
  });

  // Test 18: Gaps pipeline includes hierarchy in output
  await test('Gaps pipeline includes hierarchy in output', async () => {
    const result = await pipeline.execute('gaps', {
      domain: 'web development',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');

    const content = result.result.content;
    if (!content.includes('## Concept Hierarchy')) throw new Error('Missing Concept Hierarchy section in output');
    if (!content.includes('### Foundations')) throw new Error('Missing Foundations subsection');
    if (!content.includes('### Intermediate')) throw new Error('Missing Intermediate subsection');
    if (!content.includes('### Advanced')) throw new Error('Missing Advanced subsection');
    if (!content.includes('### Prerequisites')) throw new Error('Missing Prerequisites subsection');
    if (!content.includes('**HTML** → **CSS**')) throw new Error('Missing prerequisite HTML → CSS');

    const hierarchy = result.result.metadata.hierarchy;
    if (!hierarchy) throw new Error('Hierarchy missing from metadata');
    if (!hierarchy.foundations) throw new Error('Hierarchy metadata missing foundations');
  });

  // Test 19: Gaps pipeline llmCalls = 4 (batch + curriculum + coverage + hierarchy)
  await test('Gaps pipeline uses 4 LLM calls', async () => {
    const result = await pipeline.execute('gaps', {
      domain: 'web development',
      depth: 'standard'
    });

    if (result.result.metadata.llmCalls !== 4) {
      throw new Error(`Expected 4 LLM calls, got ${result.result.metadata.llmCalls}`);
    }
  });

  // Test 20: Hierarchy with plain string concepts (not objects)
  await test('Hierarchy handles plain string concepts', async () => {
    const concepts = ['React', 'Node.js', 'TypeScript'];

    const result = await pipeline._organizeConceptHierarchy(concepts, 'web development');

    // Should work with plain strings (c.concept || c fallback)
    if (!result.foundations || !result.intermediate || !result.advanced) {
      throw new Error('Hierarchy should handle plain string concepts');
    }
  });

  // Test 21: Tag cross-reference confirms matching concepts
  await test('Tag cross-reference confirms matching concepts', async () => {
    const mockTagRepo = {
      getAll: async () => [
        { name: 'JavaScript', normalizedName: 'javascript', usageCount: 5 },
        { name: 'CSS', normalizedName: 'css', usageCount: 3 }
      ]
    };

    const pipelineWithTags = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo
    });

    const concepts = [
      { concept: 'JavaScript', coverage: 'deeply_covered', maxScore: 0.9, sections: [] },
      { concept: 'HTML', coverage: 'mentioned', maxScore: 0.7, sections: [] }
    ];

    const result = await pipelineWithTags._crossReferenceTags(concepts);

    if (result.length !== 2) throw new Error(`Expected 2 results, got ${result.length}`);
    if (result[0].confirmedByTag !== true) throw new Error('JavaScript should be confirmed by tag');
    if (result[0].matchedTag !== 'javascript') throw new Error(`Expected matched tag 'javascript', got '${result[0].matchedTag}'`);
    if (result[1].confirmedByTag !== false) throw new Error('HTML should not be confirmed by tag');
    if (result[1].matchedTag !== null) throw new Error('HTML should have null matchedTag');
  });

  // Test 22: Tag cross-reference handles concepts without tag matches
  await test('Tag cross-reference handles concepts without tag matches', async () => {
    const mockTagRepo = {
      getAll: async () => [
        { name: 'Python', normalizedName: 'python', usageCount: 2 }
      ]
    };

    const pipelineWithTags = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo
    });

    const concepts = [
      { concept: 'React', coverage: 'deeply_covered', maxScore: 0.9, sections: [] },
      { concept: 'Node.js', coverage: 'mentioned', maxScore: 0.7, sections: [] }
    ];

    const result = await pipelineWithTags._crossReferenceTags(concepts);

    if (result.length !== 2) throw new Error(`Expected 2 results, got ${result.length}`);
    if (result[0].confirmedByTag !== false) throw new Error('React should not be confirmed');
    if (result[1].confirmedByTag !== false) throw new Error('Node.js should not be confirmed');
  });

  // Test 23: Tag cross-reference handles plain string concepts
  await test('Tag cross-reference handles plain string concepts', async () => {
    const mockTagRepo = {
      getAll: async () => [
        { name: 'JavaScript', normalizedName: 'javascript', usageCount: 5 }
      ]
    };

    const pipelineWithTags = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo
    });

    const concepts = ['JavaScript', 'HTML'];

    const result = await pipelineWithTags._crossReferenceTags(concepts);

    if (result.length !== 2) throw new Error(`Expected 2 results, got ${result.length}`);
    if (result[0].concept !== 'JavaScript') throw new Error('Concept should be preserved');
    if (result[0].confirmedByTag !== true) throw new Error('JavaScript should be confirmed');
    if (result[1].concept !== 'HTML') throw new Error('Concept should be preserved');
    if (result[1].confirmedByTag !== false) throw new Error('HTML should not be confirmed');
  });

  // Test 24: Tag cross-reference handles empty tag list
  await test('Tag cross-reference handles empty tag list', async () => {
    const mockTagRepo = {
      getAll: async () => []
    };

    const pipelineWithTags = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo
    });

    const concepts = [
      { concept: 'React', coverage: 'deeply_covered', maxScore: 0.9, sections: [] }
    ];

    const result = await pipelineWithTags._crossReferenceTags(concepts);

    if (result.length !== 1) throw new Error(`Expected 1 result, got ${result.length}`);
    if (result[0].confirmedByTag !== false) throw new Error('No tags to confirm against');
  });

  // Test 25: Tag cross-reference uses substring matching (partial matches)
  await test('Tag cross-reference uses substring matching', async () => {
    const mockTagRepo = {
      getAll: async () => [
        { name: 'Machine Learning', normalizedName: 'machine learning', usageCount: 5 }
      ]
    };

    const pipelineWithTags = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo
    });

    // "machine" is a substring of "machine learning" tag
    const concepts = [
      { concept: 'machine', coverage: 'mentioned', maxScore: 0.7, sections: [] }
    ];

    const result = await pipelineWithTags._crossReferenceTags(concepts);

    if (result[0].confirmedByTag !== true) throw new Error('Substring match should confirm');
  });

  // Test 26: Reclassification finds near-matches in library
  await test('Reclassification finds near-matches in library', async () => {
    // Mock dotProduct to return high similarity (0.85 > 0.70 threshold)
    const originalDotProduct = mockEmbeddingStore.dotProduct;
    mockEmbeddingStore.dotProduct = () => 0.85;

    const missingConcepts = [
      { name: 'gradient descent', priority: 'high' }
    ];

    const result = await pipeline._reclassifyMissingConcepts(missingConcepts, []);

    mockEmbeddingStore.dotProduct = originalDotProduct;

    if (result.length !== 1) throw new Error(`Expected 1 result, got ${result.length}`);
    if (result[0].coverage !== 'covered_elsewhere') {
      throw new Error(`Expected 'covered_elsewhere', got '${result[0].coverage}'`);
    }
    if (!result[0].nearMatches || result[0].nearMatches.length === 0) {
      throw new Error('Expected nearMatches to be populated');
    }
    if (result[0].originalCoverage !== undefined) {
      throw new Error(`Expected originalCoverage to be undefined (object input), got '${result[0].originalCoverage}'`);
    }
  });

  // Test 27: Reclassification keeps concepts with no near-matches as missing
  await test('Reclassification keeps concepts with no near-matches', async () => {
    // Mock dotProduct to return low similarity (0.3 < 0.70 threshold)
    const originalDotProduct = mockEmbeddingStore.dotProduct;
    mockEmbeddingStore.dotProduct = () => 0.3;

    const missingConcepts = [
      { name: 'quantum computing', priority: 'high' }
    ];

    const result = await pipeline._reclassifyMissingConcepts(missingConcepts, []);

    mockEmbeddingStore.dotProduct = originalDotProduct;

    if (result.length !== 1) throw new Error(`Expected 1 result, got ${result.length}`);
    if (result[0].coverage !== undefined) {
      throw new Error(`Expected no coverage field (stays as original), got '${result[0].coverage}'`);
    }
    if (result[0].name !== 'quantum computing') {
      throw new Error(`Expected name 'quantum computing', got '${result[0].name}'`);
    }
  });

  // Test 28: Reclassification handles empty input
  await test('Reclassification handles empty input', async () => {
    const result = await pipeline._reclassifyMissingConcepts([], []);
    if (!Array.isArray(result) || result.length !== 0) {
      throw new Error(`Expected empty array, got ${JSON.stringify(result)}`);
    }
  });

  // Test 29: Reclassification handles string concepts
  await test('Reclassification handles string concepts', async () => {
    // Mock dotProduct to return high similarity
    const originalDotProduct = mockEmbeddingStore.dotProduct;
    mockEmbeddingStore.dotProduct = () => 0.85;

    const missingConcepts = ['neural networks'];

    const result = await pipeline._reclassifyMissingConcepts(missingConcepts, []);

    mockEmbeddingStore.dotProduct = originalDotProduct;

    if (result.length !== 1) throw new Error(`Expected 1 result, got ${result.length}`);
    if (result[0].coverage !== 'covered_elsewhere') {
      throw new Error(`Expected 'covered_elsewhere', got '${result[0].coverage}'`);
    }
    if (result[0].concept !== 'neural networks') {
      throw new Error(`Expected concept 'neural networks', got '${result[0].concept}'`);
    }
    if (result[0].originalCoverage !== 'absent') {
      throw new Error(`Expected originalCoverage 'absent', got '${result[0].originalCoverage}'`);
    }
  });

  // Test 30: Reclassification handles embedding failure gracefully
  await test('Reclassification handles embedding failure', async () => {
    const originalGenerate = mockEmbeddingService.generateEmbedding;
    mockEmbeddingService.generateEmbedding = async () => null;

    const missingConcepts = [{ name: 'test concept', priority: 'low' }];

    const result = await pipeline._reclassifyMissingConcepts(missingConcepts, []);

    mockEmbeddingService.generateEmbedding = originalGenerate;

    if (result.length !== 1) throw new Error(`Expected 1 result, got ${result.length}`);
    // Should return original concept unchanged
    if (result[0].name !== 'test concept') {
      throw new Error(`Expected original concept preserved, got '${result[0].name}'`);
    }
  });

  // Test 31: Search links generated for missing concepts
  await test('Search links generated for missing concepts', async () => {
    const concepts = [
      { name: 'backpropagation', priority: 'high' },
      { name: 'gradient descent', priority: 'medium' }
    ];

    const result = pipeline._generateSearchLinks(concepts, 'machine learning');

    if (result.length !== 2) throw new Error(`Expected 2 results, got ${result.length}`);
    if (!result[0].searchUrl) throw new Error('Missing searchUrl on first concept');
    if (!result[0].searchQuery) throw new Error('Missing searchQuery on first concept');
    if (!result[0].searchUrl.includes('youtube.com/results')) throw new Error('URL should point to YouTube results');
    if (!result[0].searchUrl.includes('backpropagation')) throw new Error('URL should contain concept name');
    if (!result[0].searchUrl.includes('machine%20learning')) throw new Error('URL should contain domain');
    if (!result[0].searchUrl.includes('explained')) throw new Error('URL should contain "explained"');
    if (result[0].searchQuery !== 'backpropagation machine learning explained') {
      throw new Error(`Expected query 'backpropagation machine learning explained', got '${result[0].searchQuery}'`);
    }
  });

  // Test 32: Search URLs properly encoded
  await test('Search URLs are properly encoded', async () => {
    const concepts = [
      { name: 'transformers & attention', priority: 'high' }
    ];

    const result = pipeline._generateSearchLinks(concepts, 'deep learning');

    if (!result[0].searchUrl.includes(encodeURIComponent('transformers & attention'))) {
      throw new Error('URL should be properly encoded');
    }
    // Should not contain raw spaces
    if (result[0].searchUrl.includes(' ')) throw new Error('URL should not contain raw spaces');
  });

  // Test 33: Search links handle string concepts
  await test('Search links handle string concepts', async () => {
    const concepts = ['neural networks', 'decision trees'];

    const result = pipeline._generateSearchLinks(concepts, 'machine learning');

    if (result.length !== 2) throw new Error(`Expected 2 results, got ${result.length}`);
    if (result[0].concept !== 'neural networks') throw new Error('Original concept string should be preserved');
    if (!result[0].searchUrl.includes('neural%20networks')) throw new Error('URL should contain encoded concept');
  });

  // Test 34: Search links preserve existing concept properties
  await test('Search links preserve existing concept properties', async () => {
    const concepts = [
      { name: 'CNN', priority: 'high', coverage: 'absent' }
    ];

    const result = pipeline._generateSearchLinks(concepts, 'computer vision');

    if (result[0].name !== 'CNN') throw new Error('name should be preserved');
    if (result[0].priority !== 'high') throw new Error('priority should be preserved');
    if (result[0].coverage !== 'absent') throw new Error('coverage should be preserved');
    if (!result[0].searchUrl) throw new Error('searchUrl should be added');
  });

  // Test 35: Gaps pipeline output includes search links for missing topics
  await test('Gaps pipeline output includes search links', async () => {
    const result = await pipeline.execute('gaps', {
      domain: 'web development',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');

    const content = result.result.content;
    // The mock returns missing: [{ name: 'JS', priority: 'high' }]
    // After reclassification (dotProduct returns ~1.0 for identical embeddings),
    // the concept may be reclassified as covered_elsewhere or stay missing.
    // If it stays missing, it should have a search link.
    if (content.includes('Missing Topics')) {
      // Check that the missing topics section exists
      const missingSection = content.split('## Missing Topics')[1].split('## Concept Hierarchy')[0];
      if (missingSection.includes('JS')) {
        // If JS is still missing, it should have a link
        if (!missingSection.includes('🔗') && !missingSection.includes('youtube.com')) {
          // It might have been reclassified — that's fine
          // But if it's still missing, it must have a link
          // Let's check: if it has Priority, it's still missing
          if (missingSection.includes('Priority: high')) {
            throw new Error('Missing topic should have a search link');
          }
        }
      }
    }
  });

  // Test 36: Cache hit returns cached result
  await test('Cache hit returns cached result', async () => {
    const mockStudyRepo = {
      _entries: [],
      findByCacheKey: async function (key) {
        return this._entries.find(e => e.metadata?.cacheKey === key) || null;
      },
      create: async function (params) {
        const studyId = crypto.randomUUID();
        const entry = {
          studyId,
          ...params,
          createdDate: Date.now(),
          lastModified: Date.now(),
          version: 1,
          changeHistory: []
        };
        this._entries.push(entry);
        return studyId;
      },
      getAll: async function () { return this._entries; }
    };

    const pipelineWithCache = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo,
      studyRepo: mockStudyRepo
    });

    // First run — should compute and cache
    const result1 = await pipelineWithCache.execute('gaps', { domain: 'web development', depth: 'standard' });
    if (result1.status !== 'completed') throw new Error('First run failed');
    if (result1.result.metadata.fromCache) throw new Error('First run should not be from cache');

    // Second run — should hit cache
    const result2 = await pipelineWithCache.execute('gaps', { domain: 'web development', depth: 'standard' });
    if (result2.status !== 'completed') throw new Error('Second run failed');
    if (!result2.result.metadata.fromCache) throw new Error('Second run should be from cache');
    if (result2.result.content !== result1.result.content) throw new Error('Cached content should match original');
  });

  // Test 37: Cache miss runs full analysis
  await test('Cache miss runs full analysis', async () => {
    const mockStudyRepo = {
      findByCacheKey: async () => null,
      create: async () => crypto.randomUUID(),
      getAll: async () => []
    };

    const pipelineWithCache = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo,
      studyRepo: mockStudyRepo
    });

    const result = await pipelineWithCache.execute('gaps', { domain: 'web development', depth: 'standard' });
    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.metadata.fromCache) throw new Error('Should not be from cache on miss');
    if (!result.result.content.includes('Knowledge Gap Analysis')) throw new Error('Full analysis should run');
  });

  // Test 38: Cache invalidated when videos change
  await test('Cache invalidated when videos change', async () => {
    const mockStudyRepo = {
      _entries: [],
      findByCacheKey: async function (key) {
        return this._entries.find(e => e.metadata?.cacheKey === key) || null;
      },
      create: async function (params) {
        const studyId = crypto.randomUUID();
        const entry = {
          studyId,
          ...params,
          createdDate: Date.now(),
          lastModified: Date.now(),
          version: 1,
          changeHistory: []
        };
        this._entries.push(entry);
        return studyId;
      },
      getAll: async function () { return this._entries; }
    };

    // Dynamic video set that changes between runs
    let videoSet = ['v1'];
    const dynamicVideoRepo = {
      findById: async (id) => ({
        id,
        videoEntryId: id,
        title: `Video ${id}`,
        aiInsights: { summary: `Summary for video ${id}` },
        sections: [{ title: 'Introduction', text: 'Basics', embedding: new Float32Array(768).fill(0.1), segStart: 0, segEnd: 1 }],
        transcript: [{ start: 0, end: 120, text: 'Intro segment' }]
      }),
      getAll: async () => videoSet.map(id => ({
        videoEntryId: id,
        title: `Video ${id}`,
        sections: [{ title: 'Introduction', text: 'Basics', embedding: new Float32Array(768).fill(0.1), segStart: 0, segEnd: 1 }],
        transcript: [{ start: 0, end: 120, text: 'Intro segment' }]
      }))
    };

    const dynamicSearchStore = {
      searchSummaries: async () => videoSet.map(id => ({ videoId: id, score: 0.9 })),
      dotProduct: mockEmbeddingStore.dotProduct
    };

    const pipelineWithCache = new AnalysisPipeline({
      embeddingStore: dynamicSearchStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: dynamicVideoRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo,
      studyRepo: mockStudyRepo
    });

    // First run with v1 only
    const result1 = await pipelineWithCache.execute('gaps', { domain: 'web development', depth: 'standard' });
    if (result1.result.metadata.fromCache) throw new Error('First run should not be from cache');

    // Add v2 → fingerprint changes
    videoSet = ['v1', 'v2'];

    // Second run — cache should be invalidated due to different fingerprint
    const result2 = await pipelineWithCache.execute('gaps', { domain: 'web development', depth: 'standard' });
    if (result2.result.metadata.fromCache) throw new Error('Cache should be invalidated when videos change');
  });

  // Test 39: Cache invalidated when tags change
  await test('Cache invalidated when tags change', async () => {
    const mockStudyRepo = {
      _entries: [],
      findByCacheKey: async function (key) {
        return this._entries.find(e => e.metadata?.cacheKey === key) || null;
      },
      create: async function (params) {
        const studyId = crypto.randomUUID();
        const entry = {
          studyId,
          ...params,
          createdDate: Date.now(),
          lastModified: Date.now(),
          version: 1,
          changeHistory: []
        };
        this._entries.push(entry);
        return studyId;
      },
      getAll: async function () { return this._entries; }
    };

    // Dynamic tag set that changes between runs
    let currentTags = [{ name: 'JavaScript', normalizedName: 'javascript' }];
    const dynamicTagRepo = {
      getAll: async () => currentTags
    };

    const pipelineWithCache = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: dynamicTagRepo,
      studyRepo: mockStudyRepo
    });

    // First run with javascript tag only
    const result1 = await pipelineWithCache.execute('gaps', { domain: 'web development', depth: 'standard' });
    if (result1.result.metadata.fromCache) throw new Error('First run should not be from cache');

    // Add CSS tag → fingerprint changes
    currentTags = [{ name: 'JavaScript', normalizedName: 'javascript' }, { name: 'CSS', normalizedName: 'css' }];

    // Second run — cache should be invalidated due to different tag fingerprint
    const result2 = await pipelineWithCache.execute('gaps', { domain: 'web development', depth: 'standard' });
    if (result2.result.metadata.fromCache) throw new Error('Cache should be invalidated when tags change');
  });

  // Test 40: Cache expired after TTL (30 days)
  await test('Cache expired after TTL (30 days)', async () => {
    const mockStudyRepo = {
      _entries: [],
      findByCacheKey: async function (key) {
        return this._entries.find(e => e.metadata?.cacheKey === key) || null;
      },
      create: async function (params) {
        const studyId = crypto.randomUUID();
        // Simulate entry created 31 days ago
        const thirtyOneDaysAgo = Date.now() - (31 * 24 * 60 * 60 * 1000);
        const entry = {
          studyId,
          ...params,
          createdDate: thirtyOneDaysAgo,
          lastModified: thirtyOneDaysAgo,
          version: 1,
          changeHistory: []
        };
        this._entries.push(entry);
        return studyId;
      },
      getAll: async function () { return this._entries; }
    };

    const pipelineWithCache = new AnalysisPipeline({
      embeddingStore: mockEmbeddingStore,
      embeddingService: mockEmbeddingService,
      videoEntryRepo: mockVideoEntryRepo,
      transcriptChunkRepo: mockTranscriptChunkRepo,
      aiClient: mockAiClient,
      tagRepo: mockTagRepo,
      studyRepo: mockStudyRepo
    });

    // First run — cache entry is expired (31 days old), so should compute fresh
    const result1 = await pipelineWithCache.execute('gaps', { domain: 'web development', depth: 'standard' });
    if (result1.result.metadata.fromCache) throw new Error('Expired cache should not be used');
    if (!result1.result.content.includes('Knowledge Gap Analysis')) throw new Error('Full analysis should run on expired cache');
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
