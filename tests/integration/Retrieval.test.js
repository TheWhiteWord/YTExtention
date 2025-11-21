// Retrieval.test.js - Integration tests for Retrieval Intent
// Tests: PipelineOrchestrator._executeRetrieval

import PipelineOrchestrator from '../../services/PipelineOrchestrator.js';

/**
 * Mock EmbeddingStore
 */
class MockEmbeddingStore {
  async searchSummaries(query, topK) {
    // Return fake video results
    return [
      {
        videoId: 'v1',
        videoTitle: 'Understanding AI',
        channelTitle: 'Tech Channel',
        description: 'A video about AI',
        summary: 'AI is changing the world...',
        score: 0.95
      },
      {
        videoId: 'v2',
        videoTitle: 'Machine Learning Basics',
        channelTitle: 'Edu Channel',
        description: 'Intro to ML',
        summary: 'ML is a subset of AI...',
        score: 0.85
      }
    ];
  }
}

/**
 * Mock StudyRepository
 */
class MockStudyRepository {
  async getAll() {
    return [
      {
        studyId: 's1',
        title: 'AI Synthesis',
        content: 'This study synthesizes AI concepts including Understanding AI video.',
        tags: ['ai', 'synthesis']
      },
      {
        studyId: 's2',
        title: 'Cooking Recipes',
        content: 'How to cook pasta.',
        tags: ['cooking']
      }
    ];
  }
}

/**
 * Mock Ollama Client (needed for Orchestrator constructor)
 */
class MockOllamaClient {
  async generate() { return { response: '{}' }; }
}

/**
 * Mock RAG Service (needed for Orchestrator constructor)
 */
class MockRAGService {}

/**
 * Mock VideoEntryRepository (needed for Orchestrator constructor)
 */
class MockVideoEntryRepository {}

class RetrievalTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
    
    this.embeddingStore = new MockEmbeddingStore();
    this.studyRepo = new MockStudyRepository();
    this.ollamaClient = new MockOllamaClient();
    this.ragService = new MockRAGService();
    this.videoEntryRepo = new MockVideoEntryRepository();
  }

  async runAll() {
    console.log('\n🧪 Retrieval Integration Tests');
    console.log('=' .repeat(70));

    await this.testRetrievalExecution();

    this.printSummary();
  }

  async testRetrievalExecution() {
    console.log('\n📝 Test: Execute Retrieval');
    console.log('-'.repeat(70));

    try {
      const orchestrator = new PipelineOrchestrator({
        embeddingStore: this.embeddingStore,
        studyRepo: this.studyRepo,
        videoEntryRepo: this.videoEntryRepo,
        ollamaClient: this.ollamaClient,
        ragService: this.ragService
      });

      // Test query that matches both video and study
      const query = "AI";
      const result = await orchestrator._executeRetrieval(query);

      // Verify result structure
      if (result.type !== 'retrieval') {
        throw new Error(`Expected type retrieval, got ${result.type}`);
      }

      if (!result.cards || !Array.isArray(result.cards)) {
        throw new Error('Result missing cards array');
      }

      console.log(`   Found ${result.cards.length} cards`);

      // Verify Video Card
      const videoCard = result.cards.find(c => c.type === 'video');
      if (!videoCard) throw new Error('No video card found');
      if (videoCard.title !== 'Understanding AI') throw new Error('Video title mismatch');
      if (videoCard.relevance !== 0.95) throw new Error('Video relevance mismatch');

      // Verify Study Card
      const studyCard = result.cards.find(c => c.type === 'study');
      if (!studyCard) throw new Error('No study card found');
      if (studyCard.title !== 'AI Synthesis') throw new Error('Study title mismatch');
      if (studyCard.icon !== '📄') throw new Error('Study icon missing');

      console.log(`   ✓ Video card found: "${videoCard.title}"`);
      console.log(`   ✓ Study card found: "${studyCard.title}" with icon ${studyCard.icon}`);
      
      this.pass('Execute Retrieval');
    } catch (error) {
      this.fail('Execute Retrieval', error.message);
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
    console.log('📊 Retrieval Test Summary');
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const suite = new RetrievalTestSuite();
  suite.runAll().then(() => {
    process.exit(suite.failed > 0 ? 1 : 0);
  });
}
