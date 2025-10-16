// Consolidated Data Models Test Suite
// Tests all database repositories and data persistence

// Load mock IDB for Node.js environment
import mockIDB from '../../mocks/idb-mock.js';

import { VideoEntryRepository } from '../../../models/VideoEntryRepository.js';
import { CollectionRepository } from '../../../models/CollectionRepository.js';
import { UserQueryRepository } from '../../../models/UserQueryRepository.js';
import { KnowledgeConnectionRepository } from '../../../models/KnowledgeConnectionRepository.js';

class DataModelsTestSuite {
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

  // Test data generators
  generateTestVideoEntry() {
    return {
      youtubeId: `test_${Date.now()}`,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'Test Video: Advanced JavaScript Concepts',
      description: 'A comprehensive guide to advanced JavaScript programming concepts including closures, prototypes, and async patterns.',
      channel: 'JavaScript Mastery',
      duration: 1800, // 30 minutes
      thumbnail: 'https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      publishDate: new Date().toISOString(),
      notes: 'Great tutorial for intermediate developers',
      tags: ['javascript', 'advanced', 'programming'], // Tag names, will be converted to IDs
      collections: [],
      watchStatus: 'unwatched',
      // Enhanced v3 fields
      aiInsights: {
        summary: 'Covers advanced JavaScript concepts with practical examples.',
        suggestedCategory: null, // Will be category ID if set
        generatedTags: [], // Will be tag IDs if set
        directionalSummaries: {
          technical: 'Technical implementation details...',
          educational: 'Learning objectives and outcomes...',
          business: null,
          research: null,
          personal: null,
          creative: null
        },
        confidence: 0.85,
        processingStatus: 'complete',
        lastProcessed: new Date().toISOString(),
        ollamaModel: 'qwen3:4B',
        promptVersion: '1.0.0',
        errorMessage: null
      },
      connections: {
        relatedVideos: [],
        similarityScores: {},
        learningPath: {
          prerequisites: [],
          nextSteps: []
        }
      },
      uiMetadata: {
        lastViewed: new Date().toISOString(),
        viewCount: 0,
        searchKeywords: ['javascript', 'programming', 'tutorial'],
        bookmarked: false,
        editHistory: []
      }
    };
  }

  generateTestCollection() {
    return {
      name: `Test Collection ${Date.now()}`,
      description: 'Test collection for unit testing',
      videoCount: 0,
      // Enhanced fields
      hierarchy: {
        parentId: null,
        childIds: [],
        path: '',
        level: 0
      },
      aiMetadata: {
        suggestedTags: ['javascript', 'tutorial'],
        topicSummary: 'Collection focused on JavaScript programming',
        learningOutcomes: ['Master JavaScript concepts', 'Build practical projects'],
        difficulty: 'intermediate',
        estimatedDuration: 3600,
        completionRate: 0
      },
      analytics: {
        accessCount: 0,
        lastAccessed: new Date(),
        averageRating: 0,
        completionMetrics: {
          videosWatched: 0,
          totalVideos: 0,
          progressPercentage: 0
        }
      }
    };
  }

  generateTestUserQuery() {
    return {
      sessionId: `session_${Date.now()}`,
      userInput: 'Show me videos about JavaScript async programming',
      intent: 'search',
      context: {
        currentVideo: null,
        activeCollection: null,
        recentVideos: [],
        searchHistory: ['javascript', 'async']
      },
      response: {
        answer: 'I found several videos about JavaScript async programming...',
        relevantVideos: [],
        suggestedQueries: ['What is async/await?', 'Promise vs async/await'],
        confidence: 0.8,
        processingTime: 250
      },
      outcome: {
        userSatisfaction: null,
        followupAction: 'none',
        learningGoal: 'Learn JavaScript async programming',
        knowledgeGap: ['error handling', 'performance optimization']
      }
    };
  }

  generateTestKnowledgeConnection() {
    return {
      sourceVideoId: 'test_video_1',
      targetVideoId: 'test_video_2',
      connectionType: 'topical',
      similarityScore: 0.75,
      matchingStrategy: 'content',
      relationship: {
        strength: 'strong',
        direction: 'bidirectional',
        learningSequence: 'parallel',
        topicOverlap: ['javascript', 'async'],
        conceptProgression: {
          sharedConcepts: ['promises'],
          advancedConcepts: ['async/await'],
          prerequisiteConcepts: ['callbacks']
        }
      },
      userFeedback: {
        validated: false,
        rating: null,
        notes: '',
        lastReviewed: null
      },
      analysis: {
        confidence: 0.85,
        reasoning: 'Both videos cover JavaScript async programming concepts',
        ollamaModel: 'qwen3:4B',
        promptVersion: '1.0.0',
        alternativeConnections: []
      }
    };
  }

  // VideoEntryRepository Tests
  async testVideoEntryRepository() {
    const repo = new VideoEntryRepository();
    
    // Test instantiation
    if (!repo || !repo.initialize) {
      throw new Error('VideoEntryRepository failed to instantiate');
    }

    // Test initialization
    await repo.initialize();

    // Test data creation
    const testEntry = this.generateTestVideoEntry();
    const saved = await repo.create(testEntry);
    
    if (!saved || !saved.videoEntryId) {
      throw new Error('Failed to create video entry');
    }

    if (saved.title !== testEntry.title) {
      throw new Error('Video entry data not preserved during save');
    }

    // Test v3 schema fields
    if (!saved.aiInsights || !saved.connections || !saved.uiMetadata) {
      throw new Error('Enhanced schema fields missing');
    }
    
    // Test that tags are stored as IDs (v3 schema)
    if (saved.tags && saved.tags.length > 0) {
      // Tags should be UUIDs, not strings like 'javascript'
      const firstTag = saved.tags[0];
      if (firstTag === 'javascript' || firstTag === 'advanced' || firstTag === 'programming') {
        throw new Error('Tags should be stored as IDs, not names (v3 schema violation)');
      }
    }

    // Test retrieval with joined data
    const retrieved = await repo.findById(saved.videoEntryId);
    if (!retrieved || retrieved.videoEntryId !== saved.videoEntryId) {
      throw new Error('Failed to retrieve saved video entry');
    }
    
    // Test that joined tag details are present
    if (retrieved.tags && retrieved.tags.length > 0 && retrieved.tagDetails) {
      if (retrieved.tagDetails.length !== retrieved.tags.length) {
        throw new Error('Tag details count mismatch');
      }
    }

    // Test update (pass only the fields we want to update, not the whole object)
    const updated = await repo.update(retrieved.videoEntryId, {
      watchStatus: 'watched'
    });
    
    if (!updated || updated.watchStatus !== 'watched') {
      throw new Error('Failed to update video entry');
    }

    // Test search
    const searchResults = await repo.search('javascript');
    if (!Array.isArray(searchResults)) {
      throw new Error('Search results must be an array');
    }
    
    // Test regenerateAIInsights
    const regenerated = await repo.regenerateAIInsights(saved.videoEntryId, 'Make summary more technical');
    if (!regenerated || regenerated.aiInsights.processingStatus !== 'pending') {
      throw new Error('Failed to mark video for AI regeneration');
    }

    // Test deletion (should clean up tag references)
    const deleted = await repo.delete(saved.videoEntryId);
    if (!deleted) {
      throw new Error('Failed to delete video entry');
    }

    console.log(`     📊 CRUD operations successful for VideoEntry (v3 schema)`);
  }

  async testCollectionRepository() {
    const repo = new CollectionRepository();
    
    // Test instantiation and initialization
    if (!repo || !repo.initialize) {
      throw new Error('CollectionRepository failed to instantiate');
    }

    await repo.initialize();

    // Test data creation
    const testCollection = this.generateTestCollection();
    const saved = await repo.create(testCollection);
    
    if (!saved || !saved.collectionId) {
      throw new Error('Failed to create collection');
    }

    // Test enhanced schema fields
    if (!saved.hierarchy || !saved.aiMetadata || !saved.analytics) {
      throw new Error('Enhanced collection schema fields missing');
    }

    // Test hierarchy functionality
    if (saved.hierarchy.level !== 0) {
      throw new Error('Root collection should have level 0');
    }

    // Test retrieval
    const retrieved = await repo.findById(saved.collectionId);
    if (!retrieved || retrieved.collectionId !== saved.collectionId) {
      throw new Error('Failed to retrieve saved collection');
    }

    // Test update with analytics
    retrieved.analytics.accessCount = 5;
    retrieved.analytics.lastAccessed = new Date();
    const updated = await repo.update(retrieved.collectionId, retrieved);
    
    if (!updated || updated.analytics.accessCount !== 5) {
      throw new Error('Failed to update collection analytics');
    }

    // Test deletion
    const deleted = await repo.delete(saved.collectionId);
    if (!deleted) {
      throw new Error('Failed to delete collection');
    }

    console.log(`     📊 CRUD operations successful for Collection`);
  }

  async testUserQueryRepository() {
    const repo = new UserQueryRepository();
    
    // Test instantiation and initialization
    if (!repo || !repo.initialize) {
      throw new Error('UserQueryRepository failed to instantiate');
    }

    await repo.initialize();

    // Test data creation
    const testQuery = this.generateTestUserQuery();
    const saved = await repo.create(testQuery);
    
    if (!saved || !saved.queryId) {
      throw new Error('Failed to create user query');
    }

    // Test schema fields
    if (!saved.context || !saved.response || !saved.outcome) {
      throw new Error('UserQuery schema fields missing');
    }

    // Test session-based retrieval
    const sessionQueries = await repo.findBySession(saved.sessionId);
    if (!Array.isArray(sessionQueries) || sessionQueries.length === 0) {
      throw new Error('Failed to retrieve queries by session');
    }

    // Test intent-based search
    const searchQueries = await repo.findByIntent('search');
    if (!Array.isArray(searchQueries)) {
      throw new Error('Failed to retrieve queries by intent');
    }

    // Test deletion
    const deleted = await repo.delete(saved.queryId);
    if (!deleted) {
      throw new Error('Failed to delete user query');
    }

    console.log(`     📊 CRUD operations successful for UserQuery`);
  }

  async testKnowledgeConnectionRepository() {
    const repo = new KnowledgeConnectionRepository();
    
    // Test instantiation and initialization
    if (!repo || !repo.initialize) {
      throw new Error('KnowledgeConnectionRepository failed to instantiate');
    }

    await repo.initialize();

    // Test data creation
    const testConnection = this.generateTestKnowledgeConnection();
    const saved = await repo.create(testConnection);
    
    if (!saved || !saved.connectionId) {
      throw new Error('Failed to create knowledge connection');
    }

    // Test schema fields
    if (!saved.relationship || !saved.userFeedback || !saved.analysis) {
      throw new Error('KnowledgeConnection schema fields missing');
    }

    // Test relationship validation
    if (saved.sourceVideoId === saved.targetVideoId) {
      throw new Error('Self-referential connection should be prevented');
    }

    // Test connection retrieval by video
    const connections = await repo.findBySourceVideo(saved.sourceVideoId);
    if (!Array.isArray(connections) || connections.length === 0) {
      throw new Error('Failed to retrieve connections by source video');
    }

    // Test bidirectional search
    const allConnections = await repo.findByVideo(saved.sourceVideoId);
    if (!Array.isArray(allConnections)) {
      throw new Error('Failed to retrieve bidirectional connections');
    }

    // Test deletion
    const deleted = await repo.delete(saved.connectionId);
    if (!deleted) {
      throw new Error('Failed to delete knowledge connection');
    }

    console.log(`     📊 CRUD operations successful for KnowledgeConnection`);
  }

  async testDataIntegrity() {
    console.log('   🔗 Testing cross-repository data integrity...');
    
    const videoRepo = new VideoEntryRepository();
    const collectionRepo = new CollectionRepository();
    
    await Promise.all([
      videoRepo.initialize(),
      collectionRepo.initialize()
    ]);

    // Create test video and collection
    const testVideo = this.generateTestVideoEntry();
    const testCollection = this.generateTestCollection();

    const savedVideo = await videoRepo.create(testVideo);
    const savedCollection = await collectionRepo.create(testCollection);

    // Test video-collection association
    savedVideo.collections = [savedCollection.collectionId];
    await videoRepo.update(savedVideo.videoEntryId, savedVideo);

    savedCollection.videoCount = 1;
    await collectionRepo.update(savedCollection.collectionId, savedCollection);

    // Verify associations
    const updatedVideo = await videoRepo.findById(savedVideo.videoEntryId);
    const updatedCollection = await collectionRepo.findById(savedCollection.collectionId);

    if (!updatedVideo.collections.includes(savedCollection.collectionId)) {
      throw new Error('Video-Collection association failed');
    }

    if (updatedCollection.videoCount !== 1) {
      throw new Error('Collection video count not updated');
    }

    // Cleanup
    await videoRepo.delete(savedVideo.videoEntryId);
    await collectionRepo.delete(savedCollection.collectionId);

    console.log(`     📊 Data integrity validation successful`);
  }

  async runAllTests() {
    console.log('\n🗄️  Data Models Test Suite');
    console.log('='.repeat(50));

    await this.runTest('VideoEntryRepository CRUD', () => this.testVideoEntryRepository());
    await this.runTest('CollectionRepository CRUD', () => this.testCollectionRepository());
    await this.runTest('UserQueryRepository CRUD', () => this.testUserQueryRepository());
    await this.runTest('KnowledgeConnectionRepository CRUD', () => this.testKnowledgeConnectionRepository());
    await this.runTest('Cross-Repository Data Integrity', () => this.testDataIntegrity());

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'Data Models',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export { DataModelsTestSuite };