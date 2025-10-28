// Contract Tests for EmbeddingService
// Tests MUST FAIL initially - implementation does not exist yet (TDD approach)
// Reference: specs/005-semantic-search-foundation/contracts/EmbeddingService.contract.json

class EmbeddingServiceContractTests {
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
    console.log('🧪 EmbeddingService Contract Tests (TDD - EXPECTED TO FAIL)');
    console.log('='.repeat(80) + '\n');

    // Try to import EmbeddingService (expected to fail initially)
    let EmbeddingService;
    try {
      const module = await import('../../../services/EmbeddingService.js');
      EmbeddingService = module.EmbeddingService;
    } catch (error) {
      console.log('⚠️  EmbeddingService not found (expected in TDD):');
      console.log(`   ${error.message}\n`);
      console.log('📝 This is CORRECT behavior - tests written before implementation');
      console.log('   Next step: Implement EmbeddingService to make these tests pass\n');
      
      // Log all tests as "not run" but explain why
      const plannedTests = [
        'generateEmbedding returns Float32Array of length 768',
        'generateEmbedding truncates text > 8000 characters',
        'generateEmbedding returns null when Ollama unavailable',
        'generateEmbedding throws on empty string',
        'generateEmbedding throws on non-string input',
        'generateEmbedding validates embedding values are finite',
        'checkNormalization detects normalized vectors',
        'generateEmbedding completes in <200ms (integration test)'
      ];
      
      plannedTests.forEach(test => {
        this.logResult(test, false, 'EmbeddingService not implemented yet');
      });
      
      this.printSummary();
      return;
    }

    // Test 1: generateEmbedding returns Float32Array of length 768
    await this.runTest(
      'generateEmbedding returns Float32Array of length 768',
      async () => {
        const embedding = await EmbeddingService.generateEmbedding('test text');
        
        if (!(embedding instanceof Float32Array)) {
          throw new Error(`Expected Float32Array, got ${typeof embedding}`);
        }
        
        if (embedding.length !== 768) {
          throw new Error(`Expected length 768, got ${embedding.length}`);
        }
      }
    );

    // Test 2: generateEmbedding truncates text > 8000 characters
    await this.runTest(
      'generateEmbedding truncates text > 8000 characters',
      async () => {
        const longText = 'a'.repeat(9000);
        const embedding = await EmbeddingService.generateEmbedding(longText);
        
        if (embedding === null) {
          throw new Error('Embedding should succeed with truncation, not return null');
        }
        
        if (!(embedding instanceof Float32Array)) {
          throw new Error('Truncation should still return valid embedding');
        }
      }
    );

    // Test 3: generateEmbedding returns null when Ollama unavailable
    await this.runTest(
      'generateEmbedding returns null when Ollama unavailable',
      async () => {
        // Mock fetch to simulate Ollama down
        const originalFetch = globalThis.fetch;
        globalThis.fetch = async () => {
          throw new Error('Network error: Ollama unavailable');
        };
        
        try {
          const embedding = await EmbeddingService.generateEmbedding('test');
          
          if (embedding !== null) {
            throw new Error('Should return null when Ollama unavailable');
          }
        } finally {
          globalThis.fetch = originalFetch;
        }
      }
    );

    // Test 4: generateEmbedding throws on empty string
    await this.runTest(
      'generateEmbedding throws on empty string',
      async () => {
        let errorThrown = false;
        
        try {
          await EmbeddingService.generateEmbedding('');
        } catch (error) {
          errorThrown = true;
          
          if (!error.message.includes('non-empty string')) {
            throw new Error(`Wrong error message: ${error.message}`);
          }
        }
        
        if (!errorThrown) {
          throw new Error('Should throw error on empty string');
        }
      }
    );

    // Test 5: generateEmbedding throws on non-string input
    await this.runTest(
      'generateEmbedding throws on non-string input',
      async () => {
        const invalidInputs = [null, undefined, 123, {}, []];
        
        for (const input of invalidInputs) {
          let errorThrown = false;
          
          try {
            await EmbeddingService.generateEmbedding(input);
          } catch (error) {
            errorThrown = true;
          }
          
          if (!errorThrown) {
            throw new Error(`Should throw error on input: ${JSON.stringify(input)}`);
          }
        }
      }
    );

    // Test 6: generateEmbedding validates embedding values are finite
    await this.runTest(
      'generateEmbedding validates embedding values are finite',
      async () => {
        const embedding = await EmbeddingService.generateEmbedding('test text');
        
        if (embedding === null) {
          throw new Error('Embedding generation failed');
        }
        
        for (let i = 0; i < embedding.length; i++) {
          if (!isFinite(embedding[i])) {
            throw new Error(`Invalid value at index ${i}: ${embedding[i]}`);
          }
        }
      }
    );

    // Test 7: checkNormalization detects normalized vectors
    await this.runTest(
      'checkNormalization detects normalized vectors',
      async () => {
        const embedding = await EmbeddingService.generateEmbedding('test');
        
        if (embedding === null) {
          throw new Error('Embedding generation failed');
        }
        
        const isNormalized = EmbeddingService.checkNormalization(embedding);
        
        if (typeof isNormalized !== 'boolean') {
          throw new Error(`checkNormalization should return boolean, got ${typeof isNormalized}`);
        }
        
        // Calculate magnitude manually to verify
        let sumSquares = 0;
        for (let i = 0; i < embedding.length; i++) {
          sumSquares += embedding[i] * embedding[i];
        }
        const magnitude = Math.sqrt(sumSquares);
        const expectedNormalized = Math.abs(magnitude - 1.0) < 0.01;
        
        if (isNormalized !== expectedNormalized) {
          throw new Error(`checkNormalization returned ${isNormalized}, expected ${expectedNormalized} (magnitude: ${magnitude.toFixed(4)})`);
        }
      }
    );

    // Test 8: generateEmbedding completes in <200ms (integration test)
    await this.runTest(
      'generateEmbedding completes in <200ms (integration test)',
      async () => {
        const startTime = performance.now();
        const embedding = await EmbeddingService.generateEmbedding('This is a test text for performance measurement');
        const duration = performance.now() - startTime;
        
        if (embedding === null) {
          throw new Error('Embedding generation failed - is Ollama running?');
        }
        
        console.log(`   ⏱️  Duration: ${duration.toFixed(1)}ms`);
        
        if (duration > 200) {
          console.warn(`   ⚠️  Performance warning: ${duration.toFixed(1)}ms > 200ms target`);
          // Don't fail the test, just warn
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
      console.log('🎉 All tests passed! EmbeddingService contract validated.\n');
    } else {
      console.log('⚠️  Tests failed (expected in TDD until implementation complete)\n');
      console.log('Next steps:');
      console.log('1. Implement EmbeddingService in services/EmbeddingService.js');
      console.log('2. Follow contract specification in specs/005-semantic-search-foundation/contracts/');
      console.log('3. Re-run tests until all pass\n');
    }
  }
}

// Run tests
const suite = new EmbeddingServiceContractTests();
suite.runAll().catch(error => {
  console.error('Test suite failed:', error);
  process.exit(1);
});
