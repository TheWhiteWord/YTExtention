import { describe, test, beforeEach } from 'node:test';
import assert from 'node:assert';
import TimelinePipeline from '../../services/pipelines/TimelinePipeline.js';

// Mock dependencies
class MockEmbeddingStore {
  async search(query, options) {
    // Return mock search results
    return [
      { item: { videoId: 'v1' }, score: 0.9 },
      { item: { videoId: 'v2' }, score: 0.85 },
      { item: { videoId: 'v3' }, score: 0.8 },
      { item: { videoId: 'v4' }, score: 0.75 }
    ];
  }
}

class MockConnectionDiscovery {
  async findSequentialConnections(source, candidates) {
    // Mock sequential relationships
    // v1 -> v2 (v1 is prereq for v2)
    // v2 -> v3
    
    if (source.id === 'v1') {
      // v1 leads to v2
      const v2 = candidates.find(c => c.id === 'v2');
      if (v2) {
        return [{
          targetVideoId: 'v2',
          connectionType: 'leads-to',
          rationale: 'v1 is a prerequisite for v2'
        }];
      }
    }
    
    if (source.id === 'v2') {
      // v2 leads to v3
      const v3 = candidates.find(c => c.id === 'v3');
      if (v3) {
        return [{
          targetVideoId: 'v3',
          connectionType: 'leads-to',
          rationale: 'v2 is a prerequisite for v3'
        }];
      }
    }

    return [];
  }
}

class MockVideoEntryRepo {
  constructor() {
    this.videos = new Map([
      ['v1', { id: 'v1', title: 'Video 1 (Foundational)', channelTitle: 'Channel A' }],
      ['v2', { id: 'v2', title: 'Video 2 (Core)', channelTitle: 'Channel A' }],
      ['v3', { id: 'v3', title: 'Video 3 (Advanced)', channelTitle: 'Channel B' }],
      ['v4', { id: 'v4', title: 'Video 4 (Unrelated)', channelTitle: 'Channel C' }]
    ]);
  }

  async findById(id) {
    return this.videos.get(id);
  }
}

// Test Suite
describe('TimelinePipeline Integration', () => {
  let pipeline;
  let embeddingStore;
  let connectionDiscovery;
  let videoEntryRepo;

  beforeEach(() => {
    embeddingStore = new MockEmbeddingStore();
    connectionDiscovery = new MockConnectionDiscovery();
    videoEntryRepo = new MockVideoEntryRepo();
    
    pipeline = new TimelinePipeline({
      embeddingStore,
      connectionDiscovery,
      videoEntryRepo,
      ollamaClient: null // Optional
    });
  });

  test('should execute full pipeline successfully', async () => {
    const progressUpdates = [];
    const onProgress = (update) => progressUpdates.push(update);

    const result = await pipeline.execute('test topic', onProgress);

    // Verify result structure
    assert.strictEqual(result.type, 'timeline');
    assert.strictEqual(result.status, 'completed');
    assert.strictEqual(result.result.title, 'Learning Path: test topic');
    assert.strictEqual(result.result.metadata.videoCount, 4);
    assert.strictEqual(result.result.sources.length, 4);
    
    // Verify content contains video titles
    assert.ok(result.result.content.includes('Video 1'));
    assert.ok(result.result.content.includes('Video 2'));
    assert.ok(result.result.content.includes('Video 3'));
    
    // Verify stages
    assert.ok(result.result.content.includes('Prerequisites:'));
    
    // Verify progress updates
    assert.ok(progressUpdates.length > 0);
    assert.strictEqual(progressUpdates[0].mode, 'timeline');
    assert.ok(progressUpdates.some(u => u.currentStage.id === 'retrieval'));
    assert.ok(progressUpdates.some(u => u.currentStage.id === 'structure'));
    assert.ok(progressUpdates.some(u => u.currentStage.id === 'path'));
    assert.ok(progressUpdates.some(u => u.currentStage.id === 'format'));
  });

  test('should handle empty search results', async () => {
    // Override search to return empty
    embeddingStore.search = async () => [];

    const result = await pipeline.execute('unknown topic');

    assert.strictEqual(result.status, 'completed');
    assert.strictEqual(result.result.metadata.videoCount, 0);
    assert.ok(result.result.content.includes('No relevant videos found'));
  });
});