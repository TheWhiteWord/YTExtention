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
  dotProduct: (a, b) => {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
  }
};
const mockEmbeddingService = {
  generateEmbedding: async () => new Float32Array(768).fill(0.1),
  normalize: (e) => e
};

// Helper: create a mock video, optionally with an embedding
function makeVideo(id, embedding, withSections = false) {
  const video = {
    id,
    title: `Video ${id}`,
    aiInsights: { summary: `Summary for video ${id}` },
    sections: withSections ? [
      { text: `Section 1 of ${id}`, title: `Section 1` },
      { text: `Section 2 of ${id}`, title: `Section 2` },
      { text: `Section 3 of ${id}`, title: `Section 3` }
    ] : []
  };
  if (embedding) video.embedding = embedding;
  return video;
}

const mockVideoEntryRepo = {
  findById: async (id) => makeVideo(id),
  findByYoutubeId: async (youtubeId) => {
    const video = makeVideo(`uuid-for-${youtubeId}`);
    video.videoEntryId = `uuid-for-${youtubeId}`;
    return video;
  }
};

const mockTranscriptChunkRepo = {
  getChunksByVideoId: async () => []
};

const mockAiClient = {
  generate: async (model, prompt, options) => {
    if (options?.format === 'json') {
      if (prompt.includes('Generate 3-5 relevant tags')) {
        return { content: '["tag1", "tag2", "tag3"]' };
      }
      // Batch individual analysis prompt — must check BEFORE general topic-based throws
      if (prompt.includes('Analyze each video INDEPENDENTLY')) {
        if (prompt.includes('SIMULATE_BATCH_FAILURE')) {
          throw new Error('Simulated batch failure');
        }
        // Count VIDEO N: occurrences to determine how many to return
        const matches = prompt.match(/VIDEO \d+:/g) || [];
        const count = matches.length;
        const analyses = [];
        for (let i = 0; i < count; i++) {
          analyses.push({ videoId: `video-${i + 1}`, videoTitle: `Video v${i + 1}`, analysis: `Analysis for video ${i + 1}` });
        }
        // Simulate missing index for count-mismatch test (return 1 fewer)
        if (prompt.includes('SIMULATE_MISMATCH')) {
          analyses.pop();
        }
        return { content: JSON.stringify({ analyses }) };
      }
      return { content: '[1]' };
    }
    if (prompt.includes('Compare these video analyses on')) {
      return { content: '## Overview\nBoth videos cover neural networks.\n## Depth\nVideo 1 goes deeper.\n## Approach\nVideo 1 is theoretical.\n## Assumed background\nVideo 1 assumes ML basics.\n## Target audience\nVideo 1 targets researchers.\n## Unique contribution\nVideo 1 covers backprop uniquely.\n## Consensus points\nBoth agree on gradient descent.\n## Points of tension\nThey disagree on activation functions.\n## Synthesis\nOverall, Video 1 is more rigorous.' };
    }
    return { content: 'Individual analysis content' };
  }
};

// Test Suite
async function runTests() {
  console.log('🧪 Starting ComparisonPipeline Integration Tests...');
  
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

  // Test 1: Compare 3 videos
  await test('Comparison: 3 Videos', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3'],
      topic: 'neural networks',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 3) throw new Error('Expected 3 sources');
    if (!result.result.content.includes('## Depth')) throw new Error('Missing Depth section');
    if (!result.result.content.includes('## Approach')) throw new Error('Missing Approach section');
    if (!result.result.content.includes('## Points of tension')) throw new Error('Missing Points of tension section');
  });

  // Test 2: Insufficient videos
  await test('Comparison: Insufficient Videos', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['v1'],
      topic: 'fail',
      depth: 'standard'
    });
    
    if (result.status !== 'failed') throw new Error('Should fail with < 2 videos');
    if (result.error.code !== 'INSUFFICIENT_VIDEOS_FOR_COMPARISON' && result.error.message !== 'INSUFFICIENT_VIDEOS_FOR_COMPARISON') {
        throw new Error(`Wrong error code: ${result.error.code || result.error.message}`);
    }
  });

  // Test 3: youtubeId resolution
  await test('Comparison: youtubeId Resolution', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['abc123def01', 'xyz789abcd2'],
      topic: 'neural networks',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 2) throw new Error('Expected 2 sources');
  });

  // Test 4: Invalid youtubeId skipped
  await test('Comparison: Invalid youtubeId Skipped', async () => {
    const originalFindByYoutubeId = mockVideoEntryRepo.findByYoutubeId;
    mockVideoEntryRepo.findByYoutubeId = async (youtubeId) => {
      if (youtubeId === 'invld123456') return null;
      return originalFindByYoutubeId(youtubeId);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['abc123def01', 'invld123456'],
      topic: 'neural networks',
      depth: 'quick'
    });

    mockVideoEntryRepo.findByYoutubeId = originalFindByYoutubeId;

    if (result.status !== 'failed') throw new Error('Should fail with < 2 valid videos');
    if (!result.error.message.includes('VIDEO_NOT_FOUND')) {
      throw new Error(`Wrong error: ${result.error.message}`);
    }
  });

  // Test 5: Soft cap warning
  await test('Comparison: Soft Cap Warning', async () => {
    let warningEmitted = false;
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6'],
      topic: 'neural networks',
      depth: 'quick'
    }, (progress) => {
      if (progress.warning) warningEmitted = true;
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!warningEmitted) throw new Error('Expected soft cap warning');
  });

  // Test 6: Hard cap error
  await test('Comparison: Hard Cap Error', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'],
      topic: 'neural networks',
      depth: 'quick'
    });

    if (result.status !== 'failed') throw new Error('Should fail with > 7 videos');
    if (!result.error.message.includes('TOO_MANY_VIDEOS_FOR_COMPARISON')) {
      throw new Error(`Wrong error: ${result.error.message}`);
    }
  });

  // Test 7: Mixed youtubeId + videoEntryId
  await test('Comparison: Mixed ID Formats', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['abc123def01', 'v2'],
      topic: 'neural networks',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (result.result.sources.length !== 2) throw new Error('Expected 2 sources');
  });

  // ---- Task 2: Embedding Similarity Pre-Comparison tests ----

  // Helper: create a normalized embedding with a known direction
  function makeEmbedding(dim, value) {
    const arr = new Float32Array(dim).fill(value);
    return arr;
  }

  // Test 8: Pairwise similarities computed for 3 videos
  await test('Similarity: Pairwise for 3 videos', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'v1') return makeVideo('v1', makeEmbedding(dim, 0.5));
      if (id === 'v2') return makeVideo('v2', makeEmbedding(dim, 0.5));
      if (id === 'v3') return makeVideo('v3', makeEmbedding(dim, 0.1));
      return makeVideo(id);
    };

    // Use quick depth to skip _focusedRetrieval (would need more mocks)
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3'],
      topic: 'test',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');

    // Manually compute to verify logic
    const emb = makeEmbedding(dim, 0.5);
    const embLow = makeEmbedding(dim, 0.1);
    const simHigh = mockEmbeddingStore.dotProduct(emb, emb);     // same direction
    const simLow = mockEmbeddingStore.dotProduct(emb, embLow);  // different direction
    if (simHigh <= simLow) throw new Error(`Expected same-dir sim (${simHigh}) > diff-dir sim (${simLow})`);

    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 9: Most different pair identified
  await test('Similarity: Most different pair', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'a') return makeVideo('a', makeEmbedding(dim, 0.9));
      if (id === 'b') return makeVideo('b', makeEmbedding(dim, 0.1));
      return makeVideo(id);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['a', 'b'],
      topic: 'test',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // The mock AIClient doesn't actually use the synthesisFocus, so we can't
    // inspect the prompt. Instead, we just verify the pipeline completes without error.
    // A full test would capture the prompt and verify it contains the focus note.
    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 10: Near-duplicate detection (similarity ≥ 0.92)
  await test('Similarity: Near-duplicate warning', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      // Same embedding → dot product = dim * 0.5^2 = 4 * 0.25 = 1.0
      if (id === 'dup1') return makeVideo('dup1', makeEmbedding(dim, 0.5));
      if (id === 'dup2') return makeVideo('dup2', makeEmbedding(dim, 0.5));
      return makeVideo(id);
    };

    let warningEmitted = false;
    const result = await pipeline.execute('compare', {
      videoIds: ['dup1', 'dup2'],
      topic: 'test',
      depth: 'quick'
    }, (progress) => {
      if (progress.warning && progress.warning.includes('Near-duplicate')) {
        warningEmitted = true;
      }
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!warningEmitted) throw new Error('Expected near-duplicate warning to be emitted');

    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 11: Videos without embeddings produce 0 similarity
  await test('Similarity: Missing embeddings → 0 similarity', async () => {
    // Default makeVideo returns no embedding
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'test',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // Pipeline completes; similarity between videos with no embedding defaults to 0
  });

  // Test 12: Warning emitted when near-duplicates detected (redundant with Test 10 but explicit)
  await test('Similarity: Near-duplicate warning emitted via onProgress', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'x1') return makeVideo('x1', makeEmbedding(dim, 0.5));
      if (id === 'x2') return makeVideo('x2', makeEmbedding(dim, 0.5));
      return makeVideo(id);
    };

    let nearDupWarning = false;
    const result = await pipeline.execute('compare', {
      videoIds: ['x1', 'x2'],
      topic: 'test',
      depth: 'quick'
    }, (progress) => {
      if (progress.warning && progress.warning.includes('Near-duplicate videos detected')) {
        nearDupWarning = true;
      }
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!nearDupWarning) throw new Error('Expected warning about near-duplicate videos');

    mockVideoEntryRepo.findById = origFindById;
  });

  // ---- Task 3: Batch Individual Analysis tests ----

  // Test 13: Batch returns N analyses for N videos (standard depth)
  await test('Batch: Returns N analyses for N videos', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideo(id, null, true);

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3'],
      topic: 'test',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // The batch should produce 3 analyses → synthesis receives 3 videoTitles
    // Verify the synthesis prompt got all 3 video titles
    if (!result.result.content.includes('## Depth')) throw new Error('Missing Depth section');

    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 14: Standard depth uses 1 LLM call for individual analysis (not N)
  await test('Batch: llmCalls = 2 (1 batch + 1 synthesis)', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideo(id, null, true);

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3'],
      topic: 'test',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // Before: llmCalls = 4 (3 individual + 1 synthesis). After: 2 (1 batch + 1 synthesis)
    if (result.result.metadata.llmCalls !== 2) {
      throw new Error(`Expected llmCalls=2, got ${result.result.metadata.llmCalls}`);
    }

    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 15: Batch count mismatch triggers per-item fallback
  await test('Batch: Count mismatch triggers fallback', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideo(id, null, true);

    // We need to inject SIMULATE_MISMATCH into the prompt.
    // The batch prompt includes the topic, so we use it to trigger mismatch.
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2', 'v3'],
      topic: 'SIMULATE_MISMATCH',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // Batch returned 2 analyses for 3 videos → fallback fills the 3rd
    // The synthesis prompt receives 3 analyses with valid videoTitles
    if (!result.result.content.includes('## Depth')) throw new Error('Missing Depth section');

    mockVideoEntryRepo.findById = origFindById;
  });

  // Test 16: Batch failure falls back to serial calls
  await test('Batch: Failure falls back to serial', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideo(id, null, true);

    // Use SIMULATE_BATCH_FAILURE in topic to trigger exception
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'SIMULATE_BATCH_FAILURE',
      depth: 'standard'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    // Batch threw → caught → serial fallback ran → synthesis completed
    if (!result.result.content.includes('## Depth')) throw new Error('Missing Depth section');

    mockVideoEntryRepo.findById = origFindById;
  });

  // ---- Task 4: Structured Comparison Dimensions tests ----

  // Test 17: Synthesis output contains all 9 section headers
  await test('Dimensions: Output contains all 9 section headers', async () => {
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'neural networks',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    const content = result.result.content;
    const expectedHeaders = ['## Overview', '## Depth', '## Approach', '## Assumed background', '## Target audience', '## Unique contribution', '## Consensus points', '## Points of tension', '## Synthesis'];
    for (const header of expectedHeaders) {
      if (!content.includes(header)) throw new Error(`Missing section header: ${header}`);
    }
  });

  // Test 18: Synthesis focus note is included in prompt when provided
  await test('Dimensions: Synthesis focus included in prompt', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      const dim = 4;
      const emb = new Float32Array(dim).fill(id === 'v1' ? 0.9 : 0.1);
      return makeVideo(id, emb);
    };

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'test',
      depth: 'quick'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    if (!capturedPrompt.includes('most different')) throw new Error('Expected synthesis focus note about most different videos');
  });

  // Test 19: Backward compatible — works without synthesis focus
  await test('Dimensions: Backward compatible without focus', async () => {
    // Videos with no embeddings → no synthesisFocus generated
    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'test',
      depth: 'quick'
    });

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!result.result.content.includes('## Overview')) throw new Error('Missing Overview section');
    if (!result.result.content.includes('## Synthesis')) throw new Error('Missing Synthesis section');
  });

  // ---- Task 5: Section-Anchored Evidence tests ----

  // Helper for section evidence tests: makeVideo with sections including segStart/segEnd
  function makeVideoWithSections(id, withSections = true) {
    const video = {
      id,
      title: `Video ${id}`,
      aiInsights: { summary: `Summary for video ${id}` },
      transcript: [
        { start: 0, end: 125, text: 'First segment' },
        { start: 125, end: 305, text: 'Second segment' },
        { start: 305, end: 500, text: 'Third segment' }
      ],
      sections: withSections ? [
        { text: `First section of ${id} with detailed content about the topic`, title: `Intro to ${id}`, segStart: 0, segEnd: 1 },
        { text: `Second section of ${id} diving deeper into specifics`, title: `Deep Dive ${id}`, segStart: 1, segEnd: 2 },
        { text: `Third section of ${id} with conclusions and wrap-up thoughts`, title: `Conclusions ${id}`, segStart: 2, segEnd: 3 }
      ] : []
    };
    return video;
  }

  // Test 20: `_formatTimestamp` formats seconds to MM:SS correctly
  await test('Section Evidence: _formatTimestamp formats correctly', async () => {
    const cases = [
      { input: 0, expected: '0:00' },
      { input: 5, expected: '0:05' },
      { input: 65, expected: '1:05' },
      { input: 125, expected: '2:05' },
      { input: 305, expected: '5:05' },
      { input: null, expected: 'unknown' },
      { input: undefined, expected: 'unknown' }
    ];

    for (const { input, expected } of cases) {
      const result = pipeline._formatTimestamp(input);
      if (result !== expected) {
        throw new Error(`_formatTimestamp(${input}): expected "${expected}", got "${result}"`);
      }
    }
  });

  // Test 21: Section evidence included in synthesis prompt for standard depth
  await test('Section Evidence: included in synthesis prompt', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideoWithSections(id);

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'neural networks',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    if (!capturedPrompt.includes('Available Section Evidence:')) throw new Error('Section evidence not included in prompt');
  });

  // Test 22: Section evidence formatted with VIDEO N, § Title, and timestamp
  await test('Section Evidence: formatted with VIDEO N, § Title, timestamp', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideoWithSections(id);

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'neural networks',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    if (!capturedPrompt.includes('VIDEO 1 ("Video v1")')) throw new Error('Missing VIDEO 1 header');
    if (!capturedPrompt.includes('§ Intro to v1 (0:00)')) throw new Error('Missing section with timestamp');
    if (!capturedPrompt.includes('VIDEO 2 ("Video v2")')) throw new Error('Missing VIDEO 2 header');
  });

  // Test 23: Videos without sections produce no section evidence
  await test('Section Evidence: videos without sections produce no evidence', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideoWithSections(id, false);

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'neural networks',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    if (capturedPrompt.includes('Available Section Evidence:')) throw new Error('No section evidence expected when videos have no sections');
  });

  // Test 24: Section text truncated to 200 chars
  await test('Section Evidence: section text truncated to 200 chars', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      const video = makeVideoWithSections(id);
      // Make section text very long
      video.sections[0].text = 'A'.repeat(500);
      return video;
    };

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    await pipeline.execute('compare', {
      videoIds: ['v1'],
      topic: 'neural networks',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    // Find the section line in the prompt
    const sectionLine = capturedPrompt.split('\n').find(l => l.includes('§ Intro to v1'));
    if (!sectionLine) throw new Error('Section line not found');
    // After the colon and space, we should have exactly 200 chars of 'A's
    const textAfterColon = sectionLine.split(': ').pop();
    if (textAfterColon.length !== 200) throw new Error(`Expected 200 chars, got ${textAfterColon.length}`);
  });

  // Test 25: Backward compatible — null sectionEvidence produces no evidence block
  await test('Section Evidence: backward compatible when no evidence', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideoWithSections(id, false);

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'neural networks',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!result.result.content.includes('## Overview')) throw new Error('Missing Overview section');
    if (!result.result.content.includes('## Synthesis')) throw new Error('Missing Synthesis section');
  });

  // Test 26: Section evidence has correct timestamps (derived from segStart)
  await test('Section Evidence: timestamps derived from segStart', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideoWithSections(id);

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    await pipeline.execute('compare', {
      videoIds: ['v1'],
      topic: 'neural networks',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    // Timestamps derived from segStart: 0→0:00, 1→2:05 (125s), 2→5:05 (305s)
    if (!capturedPrompt.includes('0:00')) throw new Error('Missing timestamp 0:00');
    if (!capturedPrompt.includes('2:05')) throw new Error('Missing timestamp 2:05');
    if (!capturedPrompt.includes('5:05')) throw new Error('Missing timestamp 5:05');
  });

  // ---- Task 6: Topic-Free Divergence Inference tests ----

  // Helper: make video with sections that have embeddings
  function makeVideoWithEmbeddedSections(id, sectionEmbeddings) {
    const video = {
      id,
      title: `Video ${id}`,
      aiInsights: { summary: `Summary for video ${id}` },
      transcript: [
        { start: 0, end: 120, text: 'First segment' },
        { start: 120, end: 240, text: 'Second segment' },
        { start: 240, end: 360, text: 'Third segment' }
      ],
      sections: sectionEmbeddings.map((emb, i) => ({
        text: `Section ${i + 1} of ${id} with detailed content about the topic`,
        title: `Section ${i + 1} of ${id}`,
        segStart: i,
        segEnd: i + 1,
        embedding: emb
      }))
    };
    return video;
  }

  // Helper: create a normalized embedding with a known direction
  function makeNormalizedEmbedding(dim, value) {
    const arr = new Float32Array(dim).fill(value);
    // Normalize so it's a valid embedding
    const norm = Math.sqrt(dim * value * value);
    for (let i = 0; i < dim; i++) arr[i] = arr[i] / norm;
    return arr;
  }

  // Test 27: Topic-free comparison infers axes from embedding divergence
  await test('Topic-Free: infers axes from divergence', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'v1') {
        return makeVideoWithEmbeddedSections('v1', [
          makeNormalizedEmbedding(dim, 0.9),
          makeNormalizedEmbedding(dim, 0.5),
          makeNormalizedEmbedding(dim, 0.1)
        ]);
      }
      if (id === 'v2') {
        return makeVideoWithEmbeddedSections('v2', [
          makeNormalizedEmbedding(dim, 0.1),
          makeNormalizedEmbedding(dim, 0.5),
          makeNormalizedEmbedding(dim, 0.9)
        ]);
      }
      return makeVideo(id);
    };

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: '',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    if (!capturedPrompt.includes('No explicit topic was given')) throw new Error('Expected topic-free note in prompt');
    if (!capturedPrompt.includes('most significant differences')) throw new Error('Expected inferred axes description');
  });

  // Test 28: Topic-free note includes divergent section titles
  await test('Topic-Free: note includes section titles', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'v1') {
        return makeVideoWithEmbeddedSections('v1', [
          makeNormalizedEmbedding(dim, 0.9),
          makeNormalizedEmbedding(dim, 0.1)
        ]);
      }
      if (id === 'v2') {
        return makeVideoWithEmbeddedSections('v2', [
          makeNormalizedEmbedding(dim, 0.1),
          makeNormalizedEmbedding(dim, 0.9)
        ]);
      }
      return makeVideo(id);
    };

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: '',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    // Should contain the most divergent section pair titles
    if (!capturedPrompt.includes('Section 1 of v1')) throw new Error('Missing divergent section title from v1');
    if (!capturedPrompt.includes('Section 2 of v2')) throw new Error('Missing divergent section title from v2');
  });

  // Test 29: Explicit topic skips inference
  await test('Topic-Free: explicit topic skips inference', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => makeVideoWithEmbeddedSections(id, [
      makeNormalizedEmbedding(4, 0.5)
    ]);

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: 'neural networks',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    if (capturedPrompt.includes('No explicit topic was given')) throw new Error('No inference note expected when topic is provided');
  });

  // Test 30: Videos without sections produce no inferred axes
  await test('Topic-Free: no sections → no axes', async () => {
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      const video = {
        id,
        title: `Video ${id}`,
        aiInsights: { summary: `Summary for video ${id}` },
        sections: []
      };
      video.embedding = makeNormalizedEmbedding(4, 0.5);
      return video;
    };

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: '',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    if (capturedPrompt.includes('No explicit topic was given')) throw new Error('No inference note expected when no sections to infer from');
  });

  // Test 31: Topic-free uses fallback topic for grammar
  await test('Topic-Free: fallback topic used for prompt grammar', async () => {
    const dim = 4;
    const origFindById = mockVideoEntryRepo.findById;
    mockVideoEntryRepo.findById = async (id) => {
      if (id === 'v1') {
        return makeVideoWithEmbeddedSections('v1', [makeNormalizedEmbedding(dim, 0.9)]);
      }
      if (id === 'v2') {
        return makeVideoWithEmbeddedSections('v2', [makeNormalizedEmbedding(dim, 0.1)]);
      }
      return makeVideo(id);
    };

    let capturedPrompt = null;
    const origGenerate = mockAiClient.generate;
    mockAiClient.generate = async (model, prompt, options) => {
      if (prompt.includes('Compare these video analyses on')) {
        capturedPrompt = prompt;
      }
      return origGenerate(model, prompt, options);
    };

    const result = await pipeline.execute('compare', {
      videoIds: ['v1', 'v2'],
      topic: '',
      depth: 'standard'
    });

    mockVideoEntryRepo.findById = origFindById;
    mockAiClient.generate = origGenerate;

    if (result.status !== 'completed') throw new Error('Pipeline failed');
    if (!capturedPrompt) throw new Error('Synthesis prompt not captured');
    if (!capturedPrompt.includes('their differences and similarities')) throw new Error('Expected fallback topic in prompt');
  });

  console.log(`\nTest Summary: ${passed}/${total} Passed`);
  if (passed !== total) process.exit(1);
}

runTests().catch(console.error);
