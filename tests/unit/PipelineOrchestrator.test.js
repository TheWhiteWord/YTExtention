// PipelineOrchestrator.test.js - Unit tests for PipelineOrchestrator
// Tests: Intent detection, routing, error handling

import PipelineOrchestrator from '../../services/PipelineOrchestrator.js';

/**
 * Mock Ollama Client
 */
class MockOllamaClient {
  constructor() {
    this.responses = {};
  }

  setResponse(promptIncludes, response) {
    this.responses[promptIncludes] = response;
  }

  async generate(model, prompt, options) {
    for (const [key, value] of Object.entries(this.responses)) {
      if (prompt.includes(key)) {
        return { content: JSON.stringify(value) };
      }
    }
    // Default response
    return { content: JSON.stringify({ type: 'conversation', confidence: 0.5 }) };
  }
}

/**
 * PipelineOrchestratorTestSuite
 */
class PipelineOrchestratorTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
    
    this.mockDependencies = {
      embeddingStore: {},
      videoEntryRepo: {},
      studyRepo: {},
      collectionRepo: {},
      connectionDiscovery: {},
      knowledgeConnectionRepo: {},
      aiClient: new MockOllamaClient(),
      ragService: {},
      embeddingService: {},
      transcriptChunkRepo: {}
    };
  }

  async runAll() {
    console.log('\n🧪 PipelineOrchestrator Tests');
    console.log('=' .repeat(70));

    await this.testIntentDetection();

    this.printSummary();
  }

  async testIntentDetection() {
    console.log('\n📝 Test: Intent Detection');
    console.log('-'.repeat(70));

    try {
      const orchestrator = new PipelineOrchestrator(this.mockDependencies);

      // Test cases
      const cases = [
        {
          message: "Find videos about React",
          expected: "retrieval",
          mockResponse: { type: "retrieval", confidence: 0.9 }
        },
        {
          message: "Tag this video as tutorial",
          expected: "crud",
          mockResponse: { type: "crud", confidence: 0.95 }
        },
        {
          message: "What have I watched recently?",
          expected: "exploration",
          mockResponse: { type: "exploration", confidence: 0.85 }
        },
        {
          message: "Save this conversation as a study",
          expected: "save-study",
          mockResponse: { type: "save-study", confidence: 0.99 }
        },
        {
          message: "Explain how closures work",
          expected: "conversation",
          mockResponse: { type: "conversation", confidence: 0.8 }
        }
      ];

      for (const testCase of cases) {
        // Setup mock
        this.mockDependencies.aiClient.setResponse(testCase.message, testCase.mockResponse);

        // Execute
        const result = await orchestrator._detectChatIntent(testCase.message, {});

        // Assert
        if (result.type !== testCase.expected) {
          throw new Error(`Expected ${testCase.expected} for "${testCase.message}", got ${result.type}`);
        }
        
        console.log(`   ✓ "${testCase.message}" -> ${result.type}`);
      }

      this.pass('Intent detection accuracy');
    } catch (error) {
      this.fail('Intent detection accuracy', error.message);
    }
  }

  pass(testName) {
    this.testResults.push({ name: testName, passed: true });
    this.passed++;
  }

  fail(testName, error) {
    console.log(`❌ FAILED: ${error}`);
    this.testResults.push({ name: testName, passed: false, error });
    this.failed++;
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 PipelineOrchestrator Test Summary');
    console.log('='.repeat(70));
    console.log(`Total Tests: ${this.passed + this.failed}`);
    console.log(`✅ Passed: ${this.passed}`);
    console.log(`❌ Failed: ${this.failed}`);
    
    if (this.failed > 0) {
      console.log('\n❌ Failed Tests:');
      this.testResults.filter(r => !r.passed).forEach(r => {
        console.log(`   - ${r.name}: ${r.error}`);
      });
    }
    console.log('='.repeat(70) + '\n');
  }
}

// Run tests if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new PipelineOrchestratorTestSuite();
  suite.runAll().then(() => {
    process.exit(suite.failed > 0 ? 1 : 0);
  });
}
