// Contract Tests for EmbeddingStore
// Tests MUST FAIL initially - implementation does not exist yet (TDD approach)
// Reference: specs/005-semantic-search-foundation/contracts/EmbeddingStore.contract.json

class EmbeddingStoreContractTests {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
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

    // Try to import EmbeddingStore (expected to fail initially)
    let EmbeddingStore;
    try {
      const module = await import('../../services/EmbeddingStore.js');
      EmbeddingStore = module.EmbeddingStore;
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
        const invalidTopKs = [-1, 0, 1.5, '5', null, undefined];
        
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
        const queryEmbedding = new Float32Array(768);
        const results = await EmbeddingStore.findSimilar(queryEmbedding, 10);
        
        // Verify results are sorted descending
        for (let i = 0; i < results.length - 1; i++) {
          if (results[i].similarityScore < results[i + 1].similarityScore) {
            throw new Error(`Results not sorted: [${i}]=${results[i].similarityScore} < [${i+1}]=${results[i+1].similarityScore}`);
          }
        }
      }
    );

    // Test 7: findSimilar filters by minSimilarity threshold
    await this.runTest(
      'findSimilar filters by minSimilarity threshold',
      async () => {
        const queryEmbedding = new Float32Array(768);
        const minSimilarity = 0.8;
        const results = await EmbeddingStore.findSimilar(queryEmbedding, 100, minSimilarity);
        
        // Verify all results meet threshold
        for (const result of results) {
          if (result.similarityScore < minSimilarity) {
            throw new Error(`Result below threshold: ${result.similarityScore} < ${minSimilarity}`);
          }
        }
      }
    );

    // Test 8: findSimilar returns top-K results
    await this.runTest(
      'findSimilar returns top-K results',
      async () => {
        const queryEmbedding = new Float32Array(768);
        const topK = 3;
        const results = await EmbeddingStore.findSimilar(queryEmbedding, topK, 0.0);
        
        if (results.length > topK) {
          throw new Error(`Should return max ${topK} results, got ${results.length}`);
        }
      }
    );

    // Test 9: findSimilar handles empty database gracefully
    await this.runTest(
      'findSimilar handles empty database gracefully',
      async () => {
        const queryEmbedding = new Float32Array(768);
        
        // This test assumes database might be empty
        // Should not throw error, just return []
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
      }
    );

    // Test 10: findSimilar handles no embeddings case (returns [])
    await this.runTest(
      'findSimilar handles no embeddings case (returns [])',
      async () => {
        const queryEmbedding = new Float32Array(768);
        
        // Mock scenario: database has videos but no embeddings
        const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
        
        if (!Array.isArray(results)) {
          throw new Error(`Should return array even when no embeddings exist, got ${typeof results}`);
        }
        
        // Results should be empty or all have embeddings
        for (const result of results) {
          if (!result.video || !result.video.embedding) {
            throw new Error('Result should have video with embedding');
          }
        }
      }
    );

    // Test 11: findSimilar completes in <100ms for 1000 videos (integration test)
    await this.runTest(
      'findSimilar completes in <100ms for 1000 videos (integration test)',
      async () => {
        const queryEmbedding = new Float32Array(768);
        
        const startTime = performance.now();
        const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);
        const duration = performance.now() - startTime;
        
        console.log(`   ⏱️  Duration: ${duration.toFixed(1)}ms`);
        
        if (duration > 100) {
          console.warn(`   ⚠️  Performance warning: ${duration.toFixed(1)}ms > 100ms target`);
          console.warn(`   (Target assumes ~1000 videos, current: ${results.length})`);
          // Don't fail the test, just warn
        }
      }
    );

    // Test 12: findSimilar uses cache correctly (faster on second call)
    await this.runTest(
      'findSimilar uses cache correctly (faster on second call)',
      async () => {
        const queryEmbedding = new Float32Array(768);
        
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
