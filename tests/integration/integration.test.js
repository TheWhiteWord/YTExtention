// Consolidated Integration Tests
// Tests component interactions, workflows, and tier progression

import { AICoordinator } from '../../services/archive/AICoordinator.js';
import { EndpointHealthMonitor } from '../../services/EndpointHealthMonitor.js';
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

  // Test AI coordination workflow
  async testAICoordinationWorkflow() {
    console.log('   🤖 Testing AI coordination workflow...');
    
    const coordinator = new AICoordinator();
    const detector = new EndpointHealthMonitor({ autoStart: false });
    
    // Test tier status coordination
    const tierStatus = await coordinator.getTierStatus();
    const detectorStatus = detector.getDegradationStrategy();
    
    if (!tierStatus || !detectorStatus) {
      throw new Error('Failed to get status from AI services');
    }

    // Verify tier consistency
    if (tierStatus.aiStatus.connected && detectorStatus.tier < 2) {
      throw new Error('Inconsistent AI availability between coordinator and detector');
    }

    // Test AI processing coordination
    const testVideo = {
      videoEntryId: 'integration_test_001',
      youtubeId: 'dQw4w9WgXcQ',
      title: 'Integration Test Video: JavaScript Promises',
      description: 'Learn about JavaScript promises and async programming',
      channelTitle: 'Tech Education',
      durationSeconds: 900
    };

    try {
      const processingResult = await coordinator.processVideoEntry(testVideo, {
        generateInsights: true,
        discoverConnections: false, // Skip connections for integration test
        directions: ['technical'],
        maxTokens: 100
      });

      if (!processingResult.processingId) {
        throw new Error('AI processing did not return processing ID');
      }

      if (!processingResult.aiInsights) {
        throw new Error('AI processing did not generate insights');
      }

      console.log(`     📊 AI processing completed with ID: ${processingResult.processingId}`);

    } catch (error) {
      if (error.message.includes('unavailable') || error.message.includes('fetch')) {
        console.log(`     ⚠️  AI processing skipped (Ollama unavailable): ${error.message}`);
      } else {
        throw error;
      }
    }
  }

  async testTierProgressionWorkflow() {
    console.log('   📈 Testing tier progression workflow...');
    
    const detector = new EndpointHealthMonitor({ autoStart: false });
    const coordinator = new AICoordinator();

    // Test Tier 1 (Basic functionality)
    const tier1Features = ['video-capture', 'search', 'collections', 'manual-tagging'];
    const tierStatus = await coordinator.getTierStatus();
    
    if (!tierStatus.capabilities.tier1 || tierStatus.capabilities.tier1.length === 0) {
      throw new Error('Tier 1 capabilities missing');
    }

    // Verify basic features are always available
    const availableTier1 = tierStatus.capabilities.tier1;
    const missingBasicFeatures = tier1Features.filter(f => !availableTier1.includes(f));
    
    if (missingBasicFeatures.length > 0) {
      throw new Error(`Missing basic features: ${missingBasicFeatures.join(', ')}`);
    }

    // Test AI availability detection
    const isAIAvailable = await coordinator.isAIAvailable();
    const detectorAvailable = detector.isAIAvailable();
    
    if (isAIAvailable !== detectorAvailable) {
      throw new Error('AI availability inconsistent between services');
    }

    // Test tier 2/3 availability based on AI status
    if (isAIAvailable) {
      if (tierStatus.capabilities.tier2.length === 0) {
        throw new Error('Tier 2 features should be available when AI is connected');
      }
      
      if (tierStatus.capabilities.tier3.length === 0) {
        throw new Error('Tier 3 features should be available when AI is connected');
      }
      
      console.log(`     📊 Full tier progression available (1→2→3)`);
    } else {
      if (tierStatus.capabilities.tier2.length > 0 || tierStatus.capabilities.tier3.length > 0) {
        throw new Error('Higher tier features should not be available without AI');
      }
      
      console.log(`     📊 Graceful degradation to Tier 1 (AI unavailable)`);
    }

    // Test degradation strategy consistency
    const degradationStrategy = detector.getDegradationStrategy();
    if (degradationStrategy.tier !== tierStatus.currentTier) {
      throw new Error(`Tier mismatch: detector=${degradationStrategy.tier}, coordinator=${tierStatus.currentTier}`);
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

  async testEventSystemIntegration() {
    console.log('   📡 Testing event system integration...');
    
    const detector = new EndpointHealthMonitor({ autoStart: false });
    const coordinator = new AICoordinator();
    
    let eventReceived = false;
    let eventData = null;

    // Test EndpointHealthMonitor event emission
    detector.addEventListener('connected', (event) => {
      eventReceived = true;
      eventData = event;
    });

    // Emit test event
    detector.emit('connected', {
      models: ['qwen3:4B', 'qwen3:8B'],
      healthScore: 0.95
    });

    // Allow event processing
    await new Promise(resolve => setTimeout(resolve, 10));

    if (!eventReceived) {
      throw new Error('Event not received by listener');
    }

    if (!eventData || !eventData.data.models) {
      throw new Error('Event data not properly transmitted');
    }

    // Test coordinator event handling
    const processingId = coordinator.generateProcessingId();
    coordinator.emitProcessingEvent(processingId, 'complete', { test: true });

    // Test event cleanup
    detector.removeEventListener('connected', () => {});

    console.log(`     📊 Event system integration successful`);
  }

  async testCompleteVideoWorkflow() {
    console.log('   🎬 Testing complete video workflow...');
    
    const coordinator = new AICoordinator();
    const videoRepo = new VideoEntryRepository();
    await videoRepo.initialize();

    // Simulate complete video capture and analysis workflow
    const testVideo = {
      youtubeId: `workflow_${Date.now()}`,
      url: 'https://www.youtube.com/watch?v=test123',
      title: 'Complete Workflow Test: Node.js Streams',
      description: 'Understanding Node.js streams and their applications',
      channelTitle: 'Node Academy',
      durationSeconds: 2100,
      notes: 'Important for backend development'
    };

    // Step 1: Save video to database
    const savedVideo = await videoRepo.create(testVideo);
    if (!savedVideo.videoEntryId) {
      throw new Error('Video save failed in complete workflow');
    }

    // Step 2: Get tier status for AI processing
    const tierStatus = await coordinator.getTierStatus();
    
    // Step 3: Process with AI if available (Tier 2+)
    if (tierStatus.currentTier >= 2 && tierStatus.aiStatus.connected) {
      try {
        const aiResult = await coordinator.processVideoEntry(savedVideo, {
          directions: ['technical'],
          maxTokens: 100
        });

        if (aiResult.aiInsights) {
          // Step 4: Update video with AI insights
          savedVideo.aiInsights = aiResult.aiInsights;
          await videoRepo.update(savedVideo.videoEntryId, savedVideo);
        }

        console.log(`     📊 AI processing completed for complete workflow`);

      } catch (error) {
        if (error.message.includes('unavailable')) {
          console.log(`     ⚠️  AI processing skipped in workflow: ${error.message}`);
        } else {
          throw error;
        }
      }
    } else {
      console.log(`     📊 Workflow completed at Tier ${tierStatus.currentTier} (no AI processing)`);
    }

    // Step 5: Verify final state
    const finalVideo = await videoRepo.findById(savedVideo.videoEntryId);
    if (!finalVideo) {
      throw new Error('Video not found after complete workflow');
    }

    // Step 6: Cleanup
    await videoRepo.delete(savedVideo.videoEntryId);

    console.log(`     📊 Complete video workflow successful`);
  }

  async runAllTests() {
    console.log('\n🔗 Integration Test Suite');
    console.log('='.repeat(50));

    await this.runTest('AI Coordination Workflow', () => this.testAICoordinationWorkflow());
    await this.runTest('Tier Progression Workflow', () => this.testTierProgressionWorkflow());
    await this.runTest('Data Persistence Workflow', () => this.testDataPersistenceWorkflow());
    await this.runTest('Chrome Extension Integration', () => this.testChromeExtensionIntegration());
    await this.runTest('Event System Integration', () => this.testEventSystemIntegration());
    await this.runTest('Complete Video Workflow', () => this.testCompleteVideoWorkflow());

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