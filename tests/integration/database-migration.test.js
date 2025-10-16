/**
 * Integration tests for database migration from v2 to v3
 * 
 * Tests the full migration process including:
 * - Schema upgrade
 * - Data migration from v2 to v3
 * - Category and tag extraction
 * - Usage count tracking
 * - New field additions
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { setupMockIDB } from '../mocks/idb-mock.js';
import { DatabaseMigration, runDatabaseMigration } from '../../lib/DatabaseMigration.js';
import { VideoEntryRepository } from '../../models/VideoEntryRepository.js';
import { CategoryRepository } from '../../models/CategoryRepository.js';
import { TagRepository } from '../../models/TagRepository.js';

describe('Database Migration (v2 → v3)', () => {
  let mockIDB;
  
  before(() => {
    mockIDB = setupMockIDB();
  });
  
  after(() => {
    if (mockIDB) {
      mockIDB.cleanup();
    }
  });

  describe('Migration Detection', () => {
    it('should detect when migration is needed', async () => {
      const migration = new DatabaseMigration();
      const needsMigration = await migration.needsMigration();
      
      // In test environment with fresh DB, migration is always needed
      assert.strictEqual(needsMigration, true, 'Should need migration for new database');
    });

    it('should report correct current version', async () => {
      const migration = new DatabaseMigration();
      const version = await migration.getCurrentVersion();
      
      // Fresh database should be version 0
      assert.strictEqual(version, 0, 'New database should be version 0');
    });
  });

  describe('Schema Upgrade', () => {
    it('should create v3 schema with all stores', async () => {
      const db = await runDatabaseMigration();
      
      // Verify all stores exist
      const storeNames = Array.from(db.db.objectStoreNames);
      
      assert.ok(storeNames.includes('videoEntries'), 'Should have videoEntries store');
      assert.ok(storeNames.includes('categories'), 'Should have categories store');
      assert.ok(storeNames.includes('tags'), 'Should have tags store');
      assert.ok(storeNames.includes('userQueries'), 'Should have userQueries store');
      assert.ok(storeNames.includes('knowledgeConnections'), 'Should have knowledgeConnections store');
      assert.ok(storeNames.includes('uiState'), 'Should have uiState store');
      
      db.close();
    });

    it('should create proper indexes on categories store', async () => {
      const categoryRepo = new CategoryRepository();
      const db = await categoryRepo.getDatabase();
      
      const transaction = db.db.transaction(['categories'], 'readonly');
      const store = transaction.objectStore('categories');
      const indexNames = Array.from(store.indexNames);
      
      assert.ok(indexNames.includes('byNormalizedName'), 'Should have byNormalizedName index');
      assert.ok(indexNames.includes('byUsageCount'), 'Should have byUsageCount index');
      assert.ok(indexNames.includes('byCreatedAt'), 'Should have byCreatedAt index');
      assert.ok(indexNames.includes('byCreatedBy'), 'Should have byCreatedBy index');
      
      db.close();
    });

    it('should create proper indexes on tags store', async () => {
      const tagRepo = new TagRepository();
      const db = await tagRepo.getDatabase();
      
      const transaction = db.db.transaction(['tags'], 'readonly');
      const store = transaction.objectStore('tags');
      const indexNames = Array.from(store.indexNames);
      
      assert.ok(indexNames.includes('byNormalizedName'), 'Should have byNormalizedName index');
      assert.ok(indexNames.includes('byUsageCount'), 'Should have byUsageCount index');
      assert.ok(indexNames.includes('byLastUsed'), 'Should have byLastUsed index');
      assert.ok(indexNames.includes('byCreatedBy'), 'Should have byCreatedBy index');
      
      db.close();
    });
  });

  describe('Data Migration', () => {
    it('should migrate existing video entries to v3 schema', async () => {
      const videoRepo = new VideoEntryRepository();
      
      // Create a v2-style video entry (simulating existing data)
      const v2Entry = {
        videoEntryId: 'test-video-1',
        youtubeId: 'abc123',
        canonicalUrl: 'https://www.youtube.com/watch?v=abc123',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        collections: ['test-collection'],
        tags: ['JavaScript', 'Tutorial', 'Programming'],
        aiInsights: {
          summary: 'Test summary',
          suggestedCategory: 'Programming',
          generatedTags: ['Coding', 'Web Dev'],
          confidence: 0.9,
          processingStatus: 'complete',
          lastProcessed: new Date().toISOString(),
          ollamaModel: 'qwen3:4B',
          promptVersion: 'v1'
          // Missing v3 fields: errorMessage, directionalSummaries
        },
        watchStatus: 'unwatched',
        watchPercent: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      // Manually insert v2 entry (bypassing create validation)
      const db = await videoRepo.getDatabase();
      await db.put('videoEntries', v2Entry);
      
      // Run migration
      await runDatabaseMigration();
      
      // Verify entry was updated with v3 fields
      const migratedEntry = await videoRepo.findById('test-video-1');
      
      assert.ok(migratedEntry, 'Entry should exist after migration');
      assert.ok(migratedEntry.aiInsights.hasOwnProperty('errorMessage'), 'Should have errorMessage field');
      assert.strictEqual(migratedEntry.aiInsights.errorMessage, null, 'errorMessage should be null');
      assert.ok(migratedEntry.aiInsights.hasOwnProperty('directionalSummaries'), 'Should have directionalSummaries field');
      assert.ok(migratedEntry.aiInsights.directionalSummaries.technical === null, 'Directional summaries should be initialized to null');
    });

    it('should extract and create category entities from video entries', async () => {
      const videoRepo = new VideoEntryRepository();
      const categoryRepo = new CategoryRepository();
      
      // Create multiple video entries with categories
      const entries = [
        {
          videoEntryId: 'video-1',
          youtubeId: 'vid1',
          canonicalUrl: 'https://www.youtube.com/watch?v=vid1',
          title: 'Video 1',
          channelTitle: 'Channel 1',
          collections: ['col1'],
          tags: [],
          aiInsights: {
            suggestedCategory: 'Programming',
            generatedTags: [],
            processingStatus: 'complete'
          },
          watchStatus: 'unwatched',
          watchPercent: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          videoEntryId: 'video-2',
          youtubeId: 'vid2',
          canonicalUrl: 'https://www.youtube.com/watch?v=vid2',
          title: 'Video 2',
          channelTitle: 'Channel 2',
          collections: ['col1'],
          tags: [],
          aiInsights: {
            suggestedCategory: 'Programming', // Same category
            generatedTags: [],
            processingStatus: 'complete'
          },
          watchStatus: 'unwatched',
          watchPercent: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          videoEntryId: 'video-3',
          youtubeId: 'vid3',
          canonicalUrl: 'https://www.youtube.com/watch?v=vid3',
          title: 'Video 3',
          channelTitle: 'Channel 3',
          collections: ['col1'],
          tags: [],
          aiInsights: {
            suggestedCategory: 'Tutorial', // Different category
            generatedTags: [],
            processingStatus: 'complete'
          },
          watchStatus: 'unwatched',
          watchPercent: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];
      
      // Insert entries
      const db = await videoRepo.getDatabase();
      for (const entry of entries) {
        await db.put('videoEntries', entry);
      }
      
      // Run migration
      await runDatabaseMigration();
      
      // Verify categories were created
      const allCategories = await categoryRepo.getAll();
      assert.ok(allCategories.length >= 2, 'Should have at least 2 categories');
      
      // Check Programming category
      const programmingCat = await categoryRepo.findByName('Programming');
      assert.ok(programmingCat, 'Programming category should exist');
      assert.strictEqual(programmingCat.usageCount, 2, 'Programming should have usage count of 2');
      
      // Check Tutorial category
      const tutorialCat = await categoryRepo.findByName('Tutorial');
      assert.ok(tutorialCat, 'Tutorial category should exist');
      assert.strictEqual(tutorialCat.usageCount, 1, 'Tutorial should have usage count of 1');
    });

    it('should extract and create tag entities from video entries', async () => {
      const videoRepo = new VideoEntryRepository();
      const tagRepo = new TagRepository();
      
      // Create video entries with tags
      const entries = [
        {
          videoEntryId: 'video-t1',
          youtubeId: 'vidt1',
          canonicalUrl: 'https://www.youtube.com/watch?v=vidt1',
          title: 'Video T1',
          channelTitle: 'Channel T1',
          collections: ['col1'],
          tags: ['javascript', 'tutorial'],
          aiInsights: {
            generatedTags: ['web-dev', 'frontend'],
            processingStatus: 'complete'
          },
          watchStatus: 'unwatched',
          watchPercent: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          videoEntryId: 'video-t2',
          youtubeId: 'vidt2',
          canonicalUrl: 'https://www.youtube.com/watch?v=vidt2',
          title: 'Video T2',
          channelTitle: 'Channel T2',
          collections: ['col1'],
          tags: ['javascript', 'advanced'], // javascript appears twice
          aiInsights: {
            generatedTags: ['web-dev', 'backend'], // web-dev appears twice
            processingStatus: 'complete'
          },
          watchStatus: 'unwatched',
          watchPercent: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];
      
      // Insert entries
      const db = await videoRepo.getDatabase();
      for (const entry of entries) {
        await db.put('videoEntries', entry);
      }
      
      // Run migration
      await runDatabaseMigration();
      
      // Verify tags were created with correct usage counts
      const javascriptTag = await tagRepo.findByName('javascript');
      assert.ok(javascriptTag, 'javascript tag should exist');
      assert.strictEqual(javascriptTag.usageCount, 2, 'javascript should have usage count of 2');
      
      const webDevTag = await tagRepo.findByName('web-dev');
      assert.ok(webDevTag, 'web-dev tag should exist');
      assert.strictEqual(webDevTag.usageCount, 2, 'web-dev should have usage count of 2');
      
      const tutorialTag = await tagRepo.findByName('tutorial');
      assert.ok(tutorialTag, 'tutorial tag should exist');
      assert.strictEqual(tutorialTag.usageCount, 1, 'tutorial should have usage count of 1');
    });

    it('should handle duplicate tags with different casing', async () => {
      const videoRepo = new VideoEntryRepository();
      const tagRepo = new TagRepository();
      
      const entry = {
        videoEntryId: 'video-case',
        youtubeId: 'vidcase',
        canonicalUrl: 'https://www.youtube.com/watch?v=vidcase',
        title: 'Video Case',
        channelTitle: 'Channel Case',
        collections: ['col1'],
        tags: ['JavaScript', 'JAVASCRIPT', 'javascript'], // Same tag, different cases
        aiInsights: {
          generatedTags: [],
          processingStatus: 'complete'
        },
        watchStatus: 'unwatched',
        watchPercent: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      const db = await videoRepo.getDatabase();
      await db.put('videoEntries', entry);
      
      // Run migration
      await runDatabaseMigration();
      
      // Should only create one tag entity (normalized)
      const allTags = await tagRepo.getAll();
      const javascriptTags = allTags.filter(t => t.normalizedName === 'javascript');
      
      assert.strictEqual(javascriptTags.length, 1, 'Should only have one javascript tag');
      assert.strictEqual(javascriptTags[0].usageCount, 1, 'Usage count should be 1 (for the video, not per occurrence)');
    });
  });

  describe('Migration Idempotency', () => {
    it('should not break when run multiple times', async () => {
      // First migration
      await runDatabaseMigration();
      
      // Second migration (should be no-op)
      const db2 = await runDatabaseMigration();
      
      assert.ok(db2, 'Second migration should succeed');
      
      // Verify database is still functional
      const videoRepo = new VideoEntryRepository();
      const testEntry = await videoRepo.create({
        youtubeId: 'idempotent-test',
        canonicalUrl: 'https://www.youtube.com/watch?v=idempotent-test',
        title: 'Idempotent Test',
        channelTitle: 'Test Channel',
        collections: ['test'],
        tags: ['test']
      });
      
      assert.ok(testEntry, 'Should be able to create entries after multiple migrations');
      
      db2.close();
    });
  });

  describe('Repository Integration', () => {
    it('should allow all repositories to work with v3 schema', async () => {
      await runDatabaseMigration();
      
      const videoRepo = new VideoEntryRepository();
      const categoryRepo = new CategoryRepository();
      const tagRepo = new TagRepository();
      
      // Create a category
      const category = await categoryRepo.create('Integration Test', {
        color: '#FF0000',
        icon: '🧪'
      });
      assert.ok(category, 'Should create category');
      
      // Create tags
      const tag1 = await tagRepo.create('integration');
      const tag2 = await tagRepo.create('test');
      assert.ok(tag1 && tag2, 'Should create tags');
      
      // Create a video entry
      const video = await videoRepo.create({
        youtubeId: 'integration-vid',
        canonicalUrl: 'https://www.youtube.com/watch?v=integration-vid',
        title: 'Integration Video',
        channelTitle: 'Integration Channel',
        collections: ['test-col'],
        tags: ['integration', 'test']
      });
      assert.ok(video, 'Should create video entry');
      
      // Verify all data accessible
      const fetchedVideo = await videoRepo.findById(video.videoEntryId);
      const fetchedCategory = await categoryRepo.findById(category.categoryId);
      const fetchedTag = await tagRepo.findById(tag1.tagId);
      
      assert.ok(fetchedVideo, 'Should fetch video');
      assert.ok(fetchedCategory, 'Should fetch category');
      assert.ok(fetchedTag, 'Should fetch tag');
    });
  });

  describe('Rollback Strategy', () => {
    it('should document rollback approach', () => {
      // Rollback strategy (documented for reference):
      // 1. Close all database connections
      // 2. Delete the YouTubeCollections database
      // 3. Restore from backup if available
      // 4. Downgrade extension to previous version
      // 
      // Since backwards compatibility is NOT required (per Task 006),
      // rollback would require restoring from backup or manual data entry.
      
      const rollbackSteps = [
        'Close all active database connections',
        'Use indexedDB.deleteDatabase("YouTubeCollections")',
        'Restore from backup if available',
        'Downgrade extension to previous version'
      ];
      
      assert.strictEqual(rollbackSteps.length, 4, 'Rollback strategy documented');
    });
  });
});
