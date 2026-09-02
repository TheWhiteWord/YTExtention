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
  searchSummaries: async () => [{ videoId: 'v1', score: 0.9 }]
};

const mockEmbeddingService = {
  generateEmbedding: async () => new Float32Array(768).fill(0.1)
};

const mockVideoEntryRepo = {
  findById: async (id) => ({
    id,
    title: `Video ${id}`,
    aiInsights: { summary: `Summary for video ${id}` }
  })
};

const mockTranscriptChunkRepo = {};

const mockAiClient = {
  generate: async (model, prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('Extract 3-5 key')) {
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

  // Test 1: Gap Analysis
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

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
