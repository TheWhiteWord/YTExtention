// CRUD.test.js - Integration tests for CRUD Intent
// Tests: PipelineOrchestrator._executeCRUD

import PipelineOrchestrator from '../../services/PipelineOrchestrator.js';

/**
 * Mock VideoEntryRepository
 */
class MockVideoEntryRepository {
  constructor() {
    this.videos = new Map();
    this.videos.set('v1', { videoEntryId: 'v1', title: 'Video 1', tags: [], notes: '' });
  }

  async addTag(id, tag) {
    const v = this.videos.get(id);
    if (v) {
      v.tags.push(tag); // Store tag name for simplicity in mock
    }
  }

  async removeTag(id, tag) {
    const v = this.videos.get(id);
    if (v) {
      v.tags = v.tags.filter(t => t !== tag);
    }
  }

  async updateNotes(id, notes) {
    const v = this.videos.get(id);
    if (v) {
      v.notes = notes;
    }
  }
}

/**
 * Mock other dependencies
 */
class MockEmbeddingStore {}
class MockStudyRepository {}
class MockOllamaClient { async generate() { return { response: '{}' }; } }
class MockRAGService {}

class CRUDTestSuite {
  constructor() {
    this.testResults = [];
    this.passed = 0;
    this.failed = 0;
    
    this.videoEntryRepo = new MockVideoEntryRepository();
    this.orchestrator = new PipelineOrchestrator({
      embeddingStore: new MockEmbeddingStore(),
      studyRepo: new MockStudyRepository(),
      videoEntryRepo: this.videoEntryRepo,
      ollamaClient: new MockOllamaClient(),
      ragService: new MockRAGService()
    });
  }

  async runAll() {
    console.log('\n🧪 CRUD Integration Tests');
    console.log('=' .repeat(70));

    await this.testAddTag();
    await this.testRemoveTag();
    await this.testUpdateNotes();
    await this.testDeleteConfirmation();

    this.printSummary();
  }

  async testAddTag() {
    console.log('\n📝 Test: Add Tag');
    console.log('-'.repeat(70));

    try {
      const context = { items: [{ type: 'video', id: 'v1' }] };
      const result = await this.orchestrator._executeCRUD('Add tag "cool" to this video', context);

      if (result.type !== 'crud') throw new Error(`Expected type crud, got ${result.type}`);
      if (!result.message.includes('Added tag "cool"')) throw new Error('Message mismatch');

      const video = this.videoEntryRepo.videos.get('v1');
      if (!video.tags.includes('cool')) throw new Error('Tag not added to repo');

      console.log(`   ✓ Tag added successfully`);
      this.pass('Add Tag');
    } catch (error) {
      this.fail('Add Tag', error.message);
    }
  }

  async testRemoveTag() {
    console.log('\n📝 Test: Remove Tag');
    console.log('-'.repeat(70));

    try {
      const context = { items: [{ type: 'video', id: 'v1' }] };
      // Setup: ensure tag exists
      this.videoEntryRepo.videos.get('v1').tags.push('boring');

      const result = await this.orchestrator._executeCRUD('Remove tag "boring"', context);

      if (result.type !== 'crud') throw new Error(`Expected type crud, got ${result.type}`);
      if (!result.message.includes('Removed tag "boring"')) throw new Error('Message mismatch');

      const video = this.videoEntryRepo.videos.get('v1');
      if (video.tags.includes('boring')) throw new Error('Tag not removed from repo');

      console.log(`   ✓ Tag removed successfully`);
      this.pass('Remove Tag');
    } catch (error) {
      this.fail('Remove Tag', error.message);
    }
  }

  async testUpdateNotes() {
    console.log('\n📝 Test: Update Notes');
    console.log('-'.repeat(70));

    try {
      const context = { items: [{ type: 'video', id: 'v1' }] };
      const result = await this.orchestrator._executeCRUD('Update notes: This is a great video', context);

      if (result.type !== 'crud') throw new Error(`Expected type crud, got ${result.type}`);
      if (!result.message.includes('Updated notes')) throw new Error('Message mismatch');

      const video = this.videoEntryRepo.videos.get('v1');
      if (video.notes !== 'This is a great video') throw new Error('Notes not updated in repo');

      console.log(`   ✓ Notes updated successfully`);
      this.pass('Update Notes');
    } catch (error) {
      this.fail('Update Notes', error.message);
    }
  }

  async testDeleteConfirmation() {
    console.log('\n📝 Test: Delete Confirmation');
    console.log('-'.repeat(70));

    try {
      const context = { items: [{ type: 'video', id: 'v1' }] };
      const result = await this.orchestrator._executeCRUD('Delete this video', context);

      if (result.type !== 'crud') throw new Error(`Expected type crud, got ${result.type}`);
      if (!result.requiresConfirmation) throw new Error('Expected confirmation request');
      if (result.action !== 'delete_videos') throw new Error('Action mismatch');

      console.log(`   ✓ Confirmation requested`);
      this.pass('Delete Confirmation');
    } catch (error) {
      this.fail('Delete Confirmation', error.message);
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
    console.log('📊 CRUD Test Summary');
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
  const suite = new CRUDTestSuite();
  suite.runAll().then(() => {
    process.exit(suite.failed > 0 ? 1 : 0);
  });
}
