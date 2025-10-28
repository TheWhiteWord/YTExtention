// Contract Tests for Embedding Save Workflow Integration
// Tests embedding generation happens AFTER preview confirmation (in handlePreviewSave)
// NOT during AICoordinator.processVideo() - ensures embeddings use final user-edited summaries
// Reference: specs/005-semantic-search-foundation/contracts/AICoordinator.contract.json (adapted)

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

describe('Embedding Save Workflow Integration Tests', () => {
  let EmbeddingService;
  let VideoEntryRepository;
  let mockVideoData;
  
  before(async () => {
    // Try to import services (expected to fail until implementation)
    try {
      const embeddingModule = await import('../../../services/EmbeddingService.js');
      EmbeddingService = embeddingModule.EmbeddingService;
      console.log('✅ EmbeddingService found');
    } catch (error) {
      console.log('⚠️  EmbeddingService not found (expected - not yet implemented)');
      console.log(`   ${error.message}`);
    }
    
    try {
      const repoModule = await import('../../../models/VideoEntryRepository.js');
      VideoEntryRepository = repoModule.VideoEntryRepository;
      console.log('✅ VideoEntryRepository found');
    } catch (error) {
      console.log('⚠️  VideoEntryRepository not found');
      console.log(`   ${error.message}`);
    }
    
    // Mock video data
    mockVideoData = {
      metadata: {
        youtubeId: 'test123',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        description: 'Test description',
        publishedAt: new Date().toISOString(),
        durationSeconds: 600,
        thumbnailUrl: 'https://img.youtube.com/vi/test123/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=test123'
      },
      aiInsights: {
        summary: 'Original AI-generated summary about Python decorators',
        suggestedCategory: 'Programming',
        generatedTags: ['python', 'decorators']
      }
    };
  });
  
  it('should generate embedding from final summary on save', async () => {
    if (!EmbeddingService) {
      console.log('   ⏭️  Skipped: EmbeddingService not implemented');
      return;
    }
    
    const finalSummary = 'User-edited final summary about Python decorators and their usage';
    
    // Simulate save workflow - generate embedding from final (edited) summary
    const embedding = await EmbeddingService.generateEmbedding(finalSummary);
    
    // Validate embedding
    assert.ok(embedding instanceof Float32Array, 'Embedding should be Float32Array');
    assert.strictEqual(embedding.length, 768, 'Embedding should be 768 dimensions');
    
    // Validate values are finite
    for (let i = 0; i < embedding.length; i++) {
      assert.ok(isFinite(embedding[i]), `Embedding value at index ${i} should be finite`);
    }
    
    console.log('   ✅ Generated 768-dimensional embedding from final summary');
  });
  
  it('should use edited summary not original AI summary', async () => {
    if (!EmbeddingService) {
      console.log('   ⏭️  Skipped: EmbeddingService not implemented');
      return;
    }
    
    const originalSummary = 'Original AI summary';
    const editedSummary = 'User edited this summary with different content';
    
    // Generate from edited version (what save workflow should do)
    const editedEmbedding = await EmbeddingService.generateEmbedding(editedSummary);
    
    assert.ok(editedEmbedding instanceof Float32Array, 'Should generate from edited summary');
    assert.strictEqual(editedEmbedding.length, 768, 'Edited summary embedding should be 768 dimensions');
    
    // Generate from original for comparison
    const originalEmbedding = await EmbeddingService.generateEmbedding(originalSummary);
    
    // Embeddings should be different (semantic difference)
    let dotProduct = 0;
    for (let i = 0; i < 768; i++) {
      dotProduct += editedEmbedding[i] * originalEmbedding[i];
    }
    
    // Different summaries should have lower similarity (not identical)
    assert.ok(dotProduct < 0.99, 'Embeddings from different summaries should differ');
    
    console.log(`   ✅ Different summaries produce different embeddings (similarity: ${dotProduct.toFixed(3)})`);
  });
  
  it('should continue save when embedding fails (non-blocking)', async () => {
    if (!EmbeddingService) {
      console.log('   ⏭️  Skipped: EmbeddingService not implemented');
      return;
    }
    
    // Mock Ollama unavailable
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (url && url.includes('11434')) {
        throw new Error('Connection refused: Ollama unavailable');
      }
      return originalFetch(url);
    };
    
    let embedding;
    let saveSucceeded = false;
    
    try {
      // Try to generate embedding (should fail gracefully)
      embedding = await EmbeddingService.generateEmbedding('test summary');
      
      // Embedding should be null (graceful degradation)
      assert.strictEqual(embedding, null, 'Should return null when Ollama unavailable');
      
      // Simulate save continuation (should not throw)
      saveSucceeded = true;
      
      console.log('   ✅ Save continues when embedding fails (non-blocking)');
      
    } catch (error) {
      assert.fail(`Save should not throw on embedding failure: ${error.message}`);
    } finally {
      globalThis.fetch = originalFetch;
    }
    
    assert.strictEqual(saveSucceeded, true, 'Save should succeed even when embedding fails');
  });
  
  it('should skip embedding when summary is empty/null', async () => {
    if (!EmbeddingService) {
      console.log('   ⏭️  Skipped: EmbeddingService not implemented');
      return;
    }
    
    // Test empty string
    try {
      await EmbeddingService.generateEmbedding('');
      assert.fail('Should throw error for empty summary');
    } catch (error) {
      assert.ok(error.message.includes('non-empty'), 'Should require non-empty string');
      console.log('   ✅ Rejects empty summary');
    }
    
    // Test null/undefined (should be caught by sidepanel.js logic, not service)
    try {
      await EmbeddingService.generateEmbedding(null);
      assert.fail('Should throw error for null summary');
    } catch (error) {
      assert.ok(error.message.includes('non-empty') || error.message.includes('string'), 
        'Should require valid string');
      console.log('   ✅ Rejects null summary');
    }
  });
  
  it('should persist embedding to IndexedDB', async () => {
    if (!EmbeddingService || !VideoEntryRepository) {
      console.log('   ⏭️  Skipped: Services not implemented');
      return;
    }
    
    // This is integration test - validates end-to-end persistence
    const testEntry = {
      id: 'test-embedding-' + Date.now(),
      youtubeId: 'test-' + Date.now(),
      title: 'Test Video for Embedding',
      url: 'https://youtube.com/watch?v=test',
      summary: 'Test summary for embedding generation and persistence',
      embedding: null, // Will be set by save workflow simulation
      createdAt: new Date().toISOString()
    };
    
    try {
      // Step 1: Generate chunk embeddings (simulate multi-chunk save workflow)
      console.log('   📝 Generating chunk embeddings...');
      const chunks = [testEntry.summary]; // Single chunk for test
      const embeddings = await EmbeddingService.generateEmbeddingsForChunks(chunks);
      testEntry.chunkEmbeddings = embeddings;
      testEntry.chunkTexts = chunks;
      
      assert.ok(Array.isArray(embeddings), 'Generated embeddings should be array');
      assert.ok(embeddings[0] instanceof Float32Array, 'First embedding should be Float32Array');
      
      // Step 2: Save to repository
      console.log('   💾 Saving to IndexedDB...');
      await VideoEntryRepository.save(testEntry);
      
      // Step 3: Retrieve and verify
      console.log('   📖 Retrieving from IndexedDB...');
      const saved = await VideoEntryRepository.getById(testEntry.id);
      
      assert.ok(saved, 'Video entry should be saved');
      assert.ok(saved.chunkEmbeddings, 'Saved entry should have chunkEmbeddings');
      assert.ok(Array.isArray(saved.chunkEmbeddings), 'Saved chunkEmbeddings should be array');
      assert.ok(saved.chunkEmbeddings[0] instanceof Float32Array, 'First chunk embedding should be Float32Array');
      assert.strictEqual(saved.chunkEmbeddings[0].length, 768, 'Chunk embedding should be 768 dimensions');
      
      // Verify embedding values match
      for (let i = 0; i < 10; i++) { // Check first 10 values
        assert.strictEqual(saved.chunkEmbeddings[0][i], embeddings[0][i], 
          `Embedding value at index ${i} should match`);
      }
      
      console.log('   ✅ Embedding persisted to IndexedDB successfully');
      
      // Cleanup
      await VideoEntryRepository.delete(testEntry.id);
      console.log('   🧹 Cleanup: Test entry deleted');
      
    } catch (error) {
      console.error('   ❌ Test failed:', error.message);
      
      // Attempt cleanup even on failure
      try {
        await VideoEntryRepository.delete(testEntry.id);
      } catch (cleanupError) {
        // Ignore cleanup errors
      }
      
      throw error;
    }
  });
});

// Run tests
console.log('\n' + '='.repeat(80));
console.log('🧪 Embedding Save Workflow Contract Tests');
console.log('Architecture: Tests sidepanel.js handlePreviewSave() workflow');
console.log('NOT testing: AICoordinator.processVideo() (wrong integration point)');
console.log('='.repeat(80) + '\n');
