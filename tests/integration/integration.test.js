// Consolidated Integration Tests
// Tests component interactions, workflows, and tier progression

import { VideoEntryRepository } from '../../models/VideoEntryRepository.js';
import { CollectionRepository } from '../../models/CollectionRepository.js';
import { setupMockIDB } from '../mocks/idb-mock.js';

class IntegrationTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
    
    // Setup mock IDB for Node.js testing
    setupMockIDB();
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

  async testDataPersistenceWorkflow() {
    console.log('   💾 Testing data persistence workflow...');
    
    const videoRepo = new VideoEntryRepository();
    const collectionRepo = new CollectionRepository();
    
    // Initialize repositories
    await Promise.all([
      videoRepo.initialize(),
      collectionRepo.initialize()
    ]);

    // Test complete video saving workflow
    const testVideo = {
      youtubeId: `integration_${Date.now()}`,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'Integration Test Video: React Hooks',
      description: 'Learn React hooks with practical examples',
      channelTitle: 'React Masters',
      durationSeconds: 1500,
      thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      notes: 'Excellent tutorial for React beginners',
      customTags: ['react', 'hooks', 'javascript'],
      personalRating: 5,
      watchStatus: 'unwatched'
    };

    // Save video
    const savedVideo = await videoRepo.create(testVideo);
    if (!savedVideo || !savedVideo.videoEntryId) {
      throw new Error('Failed to save video in persistence workflow');
    }

    // Test collection creation and association
    const testCollection = {
      name: `Integration Test Collection ${Date.now()}`,
      description: 'Collection for integration testing',
      videoCount: 0
    };

    const savedCollection = await collectionRepo.create(testCollection);
    if (!savedCollection || !savedCollection.collectionId) {
      throw new Error('Failed to save collection in persistence workflow');
    }

    // Associate video with collection
    savedVideo.collections = [savedCollection.collectionId];
    await videoRepo.update(savedVideo.videoEntryId, savedVideo);

    // Update collection video count
    savedCollection.videoCount = 1;
    await collectionRepo.update(savedCollection.collectionId, savedCollection);

    // Verify associations
    const retrievedVideo = await videoRepo.findById(savedVideo.videoEntryId);
    const retrievedCollection = await collectionRepo.findById(savedCollection.collectionId);

    if (!retrievedVideo.collections.includes(savedCollection.collectionId)) {
      throw new Error('Video-collection association not persisted');
    }

    if (retrievedCollection.videoCount !== 1) {
      throw new Error('Collection video count not updated');
    }

    // Test search across repositories
    const searchResults = await videoRepo.search('react');
    const foundVideo = searchResults.find(v => v.videoEntryId === savedVideo.videoEntryId);
    
    if (!foundVideo) {
      throw new Error('Saved video not found in search results');
    }

    // Cleanup
    await videoRepo.delete(savedVideo.videoEntryId);
    await collectionRepo.delete(savedCollection.collectionId);

    console.log(`     📊 Complete data persistence workflow successful`);
  }

  async testChromeExtensionIntegration() {
    console.log('   🌐 Testing Chrome extension integration...');
    
    // Test extension structure validation
    const fs = await import('fs');
    const path = await import('path');
    const { fileURLToPath } = await import('url');
    
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const manifestPath = path.resolve(__dirname, '../../manifest.json');
    
    if (!fs.existsSync(manifestPath)) {
      throw new Error('Extension manifest.json not found');
    }

    // Test manifest parsing
    const manifestContent = fs.readFileSync(manifestPath, 'utf8');
    const manifest = JSON.parse(manifestContent);
    
    if (manifest.manifest_version !== 3) {
      throw new Error('Extension must use Manifest V3');
    }

    if (!manifest.background || !manifest.background.service_worker) {
      throw new Error('Service worker not defined in manifest');
    }

    if (!manifest.content_scripts || manifest.content_scripts.length === 0) {
      throw new Error('Content scripts not defined in manifest');
    }

    // Test required files exist
    const requiredFiles = [
      '../../background.js',
      '../../sidepanel.js',
      '../../sidepanel.html',
      '../../content.js'
    ];

    for (const file of requiredFiles) {
      const filePath = path.resolve(__dirname, file);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Required extension file missing: ${file}`);
      }
    }

    // Test message passing contracts
    const sampleMessage = {
      action: 'capture-video',
      data: {
        videoData: {
          youtubeId: 'dQw4w9WgXcQ',
          title: 'Test Video'
        }
      },
      requestId: 'test_request_001',
      source: 'popup'
    };

    // Validate message structure (basic validation)
    if (!sampleMessage.action || !sampleMessage.requestId || !sampleMessage.source) {
      throw new Error('Extension message missing required fields');
    }

    const validSources = ['popup', 'content', 'background', 'sidepanel'];
    if (!validSources.includes(sampleMessage.source)) {
      throw new Error(`Invalid message source: ${sampleMessage.source}`);
    }

    console.log(`     📊 Chrome extension integration validated`);
  }

  async runAllTests() {
    console.log('\n🔗 Integration Test Suite');
    console.log('='.repeat(50));

    await this.runTest('Data Persistence Workflow', () => this.testDataPersistenceWorkflow());
    await this.runTest('Chrome Extension Integration', () => this.testChromeExtensionIntegration());

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'Integration',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export { IntegrationTestSuite };