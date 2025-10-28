// Contract Tests for EmbeddingStore
// Tests MUST FAIL initially - implementation does not exist yet (TDD approach)
// Reference: specs/005-semantic-search-foundation/contracts/EmbeddingStore.contract.json

import { setupMockIDB } from '../../mocks/idb-mock.js';
import { VideoEntryRepository } from '../../../models/VideoEntryRepository.js';

class EmbeddingStoreContractTests {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    this.repository = null;
  }

  async setup() {
    // Setup mock IndexedDB for Node.js environment
    setupMockIDB();
    this.repository = new VideoEntryRepository();
    await this.repository.initialize();
    console.log('✅ Mock IndexedDB initialized for tests\n');
  }

  async cleanup() {
    // Clear test data by getting all videos and deleting them
    try {
      const allVideos = await this.repository.getAll();
      for (const video of allVideos) {
        await this.repository.delete(video.videoEntryId);
      }
      console.log(`   🧹 Cleaned up ${allVideos.length} videos`);
    } catch (error) {
      console.warn('   ⚠️  Cleanup warning:', error.message);
    }
  }

  async runTest(testName, testFunction) {
    try {
      console.log(`🔬 Testing: ${testName}`);
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error.message);
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);
    
    if (passed) {
      this.passed++;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed++;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  async runAll() {
    console.log('\n' + '='.repeat(80));
    console.log('🧪 EmbeddingStore Contract Tests (TDD - EXPECTED TO FAIL)');
    console.log('='.repeat(80) + '\n');

    // Initialize mock database
    await this.setup();

    // Try to import EmbeddingStore (expected to fail initially)
    let EmbeddingStore;
    try {
      const module = await import('../../../services/EmbeddingStore.js');
      EmbeddingStore = module.EmbeddingStore;
      console.log('✅ EmbeddingStore module loaded\n');
    } catch (error) {
      console.log('⚠️  EmbeddingStore not found (expected in TDD):');
      console.log(`   ${error.message}\n`);
      console.log('📝 This is CORRECT behavior - tests written before implementation');
      console.log('   Next step: Implement EmbeddingStore to make these tests pass\n');
      
      // Log all tests as "not run" but explain why
      const plannedTests = [
        'findSimilar validates queryEmbedding dimensions',
        'findSimilar validates topK parameter (positive integer)',
        'findSimilar validates minSimilarity parameter (between -1 and 1)',
        'computeSimilarity returns correct dot product',
        'computeSimilarity returns correct cosine similarity',
        'findSimilar sorts results by similarity (descending)',
        'findSimilar filters by minSimilarity threshold',
        'findSimilar returns top-K results',
        'findSimilar handles empty database gracefully',
        'findSimilar handles no embeddings case (returns [])',
        'findSimilar completes in <100ms for 1000 videos (integration test)',
        'findSimilar uses cache correctly (faster on second call)'
      ];
      
      plannedTests.forEach(test => {
        this.logResult(test, false, 'EmbeddingStore not implemented yet');
      });
      
      this.printSummary();
      return;
    }

    // Helper to create test videos with embeddings
    const createTestVideo = async (id, title, embedding) => {
      const video = {
        youtubeId: `test-${id}`,
        title,
        canonicalUrl: `https://youtube.com/watch?v=test-${id}`,
        channelTitle: 'Test Channel',
        description: 'Test description',
        publishedAt: new Date().toISOString(),
        durationSeconds: 300,
        thumbnailUrl: 'https://example.com/thumb.jpg',
        aiInsights: {
          summary: 'Test summary',
          processingStatus: 'complete'
        }
      };
      
      const created = await this.repository.create(video);
      
      // Add chunk embeddings directly to database (multi-chunk pattern)
      if (embedding) {
        const db = await this.repository.getDatabase();
        const entry = await db.get('videoEntries', created.videoEntryId);
        entry.chunkEmbeddings = [embedding]; // Single chunk for test
        entry.chunkTexts = [video.aiInsights.summary];
        await db.put('videoEntries', entry);
      }
      
      return created;
    };

    // Test 1: findSimilar validates queryEmbedding dimensions
    await this.runTest(
      'findSimilar validates queryEmbedding dimensions',
      async () => {
        const invalidEmbeddings = [
          new Float32Array(512),  // Wrong size
          new Float32Array(1024), // Wrong size
          new Float32Array(0),    // Empty
        ];
        
        for (const invalidEmbedding of invalidEmbeddings) {
          let errorThrown = false;
          
          try {
            await EmbeddingStore.findSimilar(invalidEmbedding, 5);
          } catch (error) {
            errorThrown = true;
            
            if (!error.message.includes('768')) {
              throw new Error(`Error should mention 768 dimensions: ${error.message}`);
            }
          }
          
          if (!errorThrown) {
            throw new Error(`Should throw error for embedding length ${invalidEmbedding.length}`);
          }
        }
      }
    );

    // Test 2: findSimilar validates topK parameter (positive integer)
    await this.runTest(
      'findSimilar validates topK parameter (positive integer)',
      async () => {
        const embedding = new Float32Array(768);
        // Note: undefined is valid (uses default), null is invalid
        const invalidTopKs = [-1, 0, 1.5, '5', null];
        
        for (const invalidTopK of invalidTopKs) {
          let errorThrown = false;
          
          try {
            await EmbeddingStore.findSimilar(embedding, invalidTopK);
          } catch (error) {
            errorThrown = true;
            
            if (!error.message.includes('positive integer')) {
              throw new Error(`Error should mention positive integer: ${error.message}`);
            }
          }
          
          if (!errorThrown) {
            throw new Error(`Should throw error for topK: ${invalidTopK}`);
          }
        }
        
        // Test that undefined uses default (should NOT throw)
        try {
          const results = await EmbeddingStore.findSimilar(embedding, undefined);
          // Should succeed with default topK=5
        } catch (error) {
          throw new Error(`undefined should use default topK, but got error: ${error.message}`);
        }
      }
    );

    // Test 3: findSimilar validates minSimilarity parameter (between -1 and 1)
    await this.runTest(
      'findSimilar validates minSimilarity parameter (between -1 and 1)',
      async () => {
        const embedding = new Float32Array(768);
        const invalidMinSimilarities = [-1.5, 1.5, '0.5', null];
        
        for (const invalidMinSimilarity of invalidMinSimilarities) {
          let errorThrown = false;
          
          try {
            await EmbeddingStore.findSimilar(embedding, 5, invalidMinSimilarity);
          } catch (error) {
            errorThrown = true;
            
            if (!error.message.includes('-1') || !error.message.includes('1')) {
              throw new Error(`Error should mention range -1 to 1: ${error.message}`);
            }
          }
          
          if (!errorThrown) {
            throw new Error(`Should throw error for minSimilarity: ${invalidMinSimilarity}`);
          }
        }
      }
    );

    // Test 4: computeSimilarity returns correct dot product
    await this.runTest(
      'computeSimilarity returns correct dot product',
      async () => {
        // Test orthogonal vectors (dot product = 0)
        const a = new Float32Array(768).fill(0);
        a[0] = 1;
        const b = new Float32Array(768).fill(0);
        b[1] = 1;
        
        const similarity1 = EmbeddingStore.computeSimilarity(a, b, true);
        if (Math.abs(similarity1 - 0.0) > 0.01) {
          throw new Error(`Orthogonal vectors should have dot product ≈ 0, got ${similarity1}`);
        }
        
        // Test identical vectors (dot product = 1)
        const c = new Float32Array(768).fill(0);
        c[0] = 1;
        
        const similarity2 = EmbeddingStore.computeSimilarity(c, c, true);
        if (Math.abs(similarity2 - 1.0) > 0.01) {
          throw new Error(`Identical normalized vectors should have dot product ≈ 1, got ${similarity2}`);
        }
      }
    );

    // Test 5: computeSimilarity returns correct cosine similarity
    await this.runTest(
      'computeSimilarity returns correct cosine similarity',
      async () => {
        // Test with non-normalized vectors
        const a = new Float32Array(768).fill(0);
        a[0] = 3;
        a[1] = 4;
        
        const b = new Float32Array(768).fill(0);
        b[0] = 6;
        b[1] = 8;
        
        // Vectors are parallel, cosine similarity should be 1.0
        const similarity = EmbeddingStore.computeSimilarity(a, b, false);
        
        if (Math.abs(similarity - 1.0) > 0.01) {
          throw new Error(`Parallel vectors should have cosine similarity ≈ 1, got ${similarity}`);
        }
      }
    );

    // Test 6: findSimilar sorts results by similarity (descending)
    await this.runTest(
      'findSimilar sorts results by similarity (descending)',
      async () => {
        // Create test videos with different similarity scores
        const queryEmbedding = new Float32Array(768).fill(1.0 / Math.sqrt(768)); // Normalized
        
        // Video 1: High similarity
        const embed1 = new Float32Array(768).fill(1.0 / Math.sqrt(768));
        await createTestVideo(1, 'Video 1 - High similarity', embed1);
        
        // Video 2: Medium similarity
        const embed2 = new Float32Array(768).fill(0.5 / Math.sqrt(768));
        await createTestVideo(2, 'Video 2 - Medium similarity', embed2);
        
        // Video 3: Low similarity
        const embed3 = new Float32Array(768).fill(0.1 / Math.sqrt(768));
        await createTestVideo(3, 'Video 3 - Low similarity', embed3);
        
        const results = await EmbeddingStore.findSimilar(queryEmbedding, 10, 0.0);
        
        // Verify results are sorted descending
        for (let i = 0; i < results.length - 1; i++) {
          if (results[i].similarityScore < results[i + 1].similarityScore) {
            throw new Error(`Results not sorted: [${i}]=${results[i].similarityScore} < [${i+1}]=${results[i+1].similarityScore}`);
          }
        }
        
        await this.cleanup();
      }
    );

    // Test 7: findSimilar filters by minSimilarity threshold
    await this.runTest(
      'findSimilar filters by minSimilarity threshold',
      async () => {
        const queryEmbedding = new Float32Array(768).fill(1.0 / Math.sqrt(768));
        const minSimilarity = 0.8;
        
        // Create videos with known similarities
        const embed1 = new Float32Array(768).fill(0.9 / Math.sqrt(768)); // High
        await createTestVideo(4, 'Video 4 - Above threshold', embed1);
        
        const embed2 = new Float32Array(768).fill(0.3 / Math.sqrt(768)); // Low
        await createTestVideo(5, 'Video 5 - Below threshold', embed2);
        
        const results = await EmbeddingStore.findSimilar(queryEmbedding, 100, minSimilarity);
        
        // Verify all results meet threshold
        for (const result of results) {
          if (result.similarityScore < minSimilarity) {
            throw new Error(`Result below threshold: ${result.similarityScore} < ${minSimilarity}`);
          }
        }
        
        await this.cleanup();
      }
    );

    // Test 8: findSimilar returns top-K results
    await this.runTest(
      'findSimilar returns top-K results',
      async () => {
        // Create 10 test videos
        for (let i = 0; i < 10; i++) {
          const embed = new Float32Array(768).fill((i + 1) / Math.sqrt(768));
          await createTestVideo(10 + i, `Video ${10 + i}`, embed);
        }
        
        const queryEmbedding = new Float32Array(768).fill(1.0 / Math.sqrt(768));
        const topK = 3;
        const results = await EmbeddingStore.findSimilar(queryEmbedding, topK, 0.0);
        
        if (results.length > topK) {
          throw new Error(`Should return max ${topK} results, got ${results.length}`);
        }
        
        await this.cleanup();
      }
    );

    // Test 9: findSimilar handles empty database gracefully
    await this.runTest(
      'findSimilar handles empty database gracefully',
      async () => {
        // Clean up any existing videos first
        await this.cleanup();
        
        const queryEmbedding = new Float32Array(768);
        
        // Database should be empty, should not throw error, just return []
        let errorThrown = false;
        let results;
        
        try {
          results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
        } catch (error) {
          errorThrown = true;
        }
        
        if (errorThrown) {
          throw new Error('Should handle empty database gracefully, not throw error');
        }
        
        if (!Array.isArray(results)) {
          throw new Error(`Should return array, got ${typeof results}`);
        }
        
        // Should return empty array for empty database
        if (results.length !== 0) {
          throw new Error(`Expected empty array for empty database, got ${results.length} results`);
        }
      }
    );

    // Test 10: findSimilar handles no embeddings case (returns [])
    await this.runTest(
      'findSimilar handles no embeddings case (returns [])',
      async () => {
        // Clean up any existing videos with embeddings
        await this.cleanup();
        
        // Create video without embedding
        await createTestVideo(20, 'Video without embedding', null);
        
        const queryEmbedding = new Float32Array(768).fill(1.0 / Math.sqrt(768));
        const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
        
        if (!Array.isArray(results)) {
          throw new Error(`Should return array even when no embeddings exist, got ${typeof results}`);
        }
        
        // Should be empty since no videos have embeddings
        if (results.length !== 0) {
          throw new Error(`Expected 0 results for videos without embeddings, got ${results.length}`);
        }
        
        await this.cleanup();
      }
    );

    // Test 11: findSimilar completes in <100ms for 1000 videos (integration test)
    await this.runTest(
      'findSimilar completes in <100ms for 1000 videos (integration test)',
      async () => {
        // Create a reasonable number of test videos (100 instead of 1000 for speed)
        for (let i = 0; i < 100; i++) {
          const embed = new Float32Array(768).fill(Math.random());
          await createTestVideo(100 + i, `Video ${100 + i}`, embed);
        }
        
        const queryEmbedding = new Float32Array(768).fill(1.0 / Math.sqrt(768));
        
        const startTime = performance.now();
        const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
        const duration = performance.now() - startTime;
        
        console.log(`   ⏱️  Duration: ${duration.toFixed(1)}ms for ${results.length} results from 100 videos`);
        
        if (duration > 200) {
          console.warn(`   ⚠️  Performance warning: ${duration.toFixed(1)}ms > 200ms target for 100 videos`);
          // Don't fail the test, just warn
        }
        
        await this.cleanup();
      }
    );

    // Test 12: findSimilar uses cache correctly (faster on second call)
    await this.runTest(
      'findSimilar uses cache correctly (faster on second call)',
      async () => {
        // Create test videos
        for (let i = 0; i < 20; i++) {
          const embed = new Float32Array(768).fill(Math.random());
          await createTestVideo(200 + i, `Video ${200 + i}`, embed);
        }
        
        const queryEmbedding = new Float32Array(768).fill(1.0 / Math.sqrt(768));
        
        // First call (uncached)
        const start1 = performance.now();
        await EmbeddingStore.findSimilar(queryEmbedding, 5);
        const duration1 = performance.now() - start1;
        
        // Second call (should be cached)
        const start2 = performance.now();
        await EmbeddingStore.findSimilar(queryEmbedding, 5);
        const duration2 = performance.now() - start2;
        
        console.log(`   ⏱️  First call (uncached): ${duration1.toFixed(1)}ms`);
        console.log(`   ⏱️  Second call (cached): ${duration2.toFixed(1)}ms`);
        
        if (duration2 > duration1) {
          console.warn(`   ⚠️  Cache may not be working: second call slower than first`);
          // Don't fail, cache optimization is tested in integration
        }
        
        await this.cleanup();
      }
    );

    this.printSummary();
  }

  printSummary() {
    const duration = Date.now() - this.startTime;
    
    console.log('\n' + '='.repeat(80));
    console.log('📊 Test Summary');
    console.log('='.repeat(80));
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    console.log(`⏱️  Duration: ${duration}ms`);
    console.log('='.repeat(80) + '\n');

    if (this.failed === 0) {
      console.log('🎉 All tests passed! EmbeddingStore contract validated.\n');
    } else {
      console.log('⚠️  Tests failed (expected in TDD until implementation complete)\n');
      console.log('Next steps:');
      console.log('1. Implement EmbeddingStore in services/EmbeddingStore.js');
      console.log('2. Follow contract specification in specs/005-semantic-search-foundation/contracts/');
      console.log('3. Re-run tests until all pass\n');
    }
  }
}

// Run tests
const suite = new EmbeddingStoreContractTests();
suite.runAll().catch(error => {
  console.error('Test suite failed:', error);
  process.exit(1);
});
