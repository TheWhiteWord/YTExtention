/**
 * Task 3 Tests: IndexedDB Data Access Layer
 * Test database schema setup and repository CRUD operations
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initializeDatabase, closeDatabase } from '@backend/services/database';
import {
  videoEntryRepository,
  collectionRepository,
  videoCollectionLinkRepository,
  insightBundleRepository,
  userPreferencesRepository,
  refreshLedgerRepository,
  syncProfileRepository
} from '@backend/models';

// Test data helpers with unique values
let testCounter = 0;

const createTestVideoEntry = (suffix?: string) => ({
  youtubeId: `dQw4w9WgXcQ${suffix || ++testCounter}`,
  canonicalUrl: `https://www.youtube.com/watch?v=dQw4w9WgXcQ${suffix || testCounter}`,
  title: `Never Gonna Give You Up ${suffix || testCounter}`,
  channelTitle: 'RickAstleyVEVO',
  description: 'Rick Astley - Never Gonna Give You Up (Official Video)',
  publishedAt: '2009-10-25T07:53:00.000Z',
  durationSeconds: 213,
  thumbnailUrl: `https://i.ytimg.com/vi/dQw4w9WgXcQ${suffix || testCounter}/maxresdefault.jpg`,
  tags: ['rick astley', 'music', 'pop'],
  notes: 'Classic meme song'
});

const createTestCollection = (suffix?: string) => ({
  name: `Test Collection ${suffix || ++testCounter}`,
  description: 'A test collection for unit tests',
  color: '#FF5733',
  sortOrder: 'recent' as const
});

describe('IndexedDB Data Access Layer', () => {
  beforeEach(async () => {
    // Clean up any existing database
    closeDatabase();
    
    // Clear IndexedDB databases from fake-indexeddb
    // @ts-ignore - fake-indexeddb specific cleanup
    if (global.indexedDB && global.indexedDB._databases) {
      // @ts-ignore
      global.indexedDB._databases.clear();
    }
    
    // Initialize fresh database for each test
    await initializeDatabase();
  });

  afterEach(async () => {
    // Clean up database
    closeDatabase();
  });

  describe('Database Schema and Initialization', () => {
    it('should initialize database with all required stores', async () => {
      const db = await initializeDatabase();
      
      // Check all stores exist
      expect(db.objectStoreNames.contains('videoEntries')).toBe(true);
      expect(db.objectStoreNames.contains('collections')).toBe(true);
      expect(db.objectStoreNames.contains('videoCollectionLinks')).toBe(true);
      expect(db.objectStoreNames.contains('insightBundles')).toBe(true);
      expect(db.objectStoreNames.contains('userPreferences')).toBe(true);
      expect(db.objectStoreNames.contains('refreshLedger')).toBe(true);
      expect(db.objectStoreNames.contains('syncProfiles')).toBe(true);
    });

    it('should have proper indexes on videoEntries store', async () => {
      const db = await initializeDatabase();
      const tx = db.transaction('videoEntries', 'readonly');
      const store = tx.objectStore('videoEntries');
      
      expect(store.indexNames.contains('byYoutubeId')).toBe(true);
      expect(store.indexNames.contains('byUpdatedAt')).toBe(true);
      expect(store.indexNames.contains('byWatchStatus')).toBe(true);
    });

    it('should handle database version upgrades gracefully', async () => {
      // This test ensures the upgrade function works correctly
      const db1 = await initializeDatabase();
      expect(db1.version).toBe(1);
      
      // Close and reopen should use same version
      db1.close();
      const db2 = await initializeDatabase();
      expect(db2.version).toBe(1);
    });
  });

  describe('VideoEntry Repository', () => {
    it('should create and retrieve video entries', async () => {
      const input = createTestVideoEntry();
      const created = await videoEntryRepository.create(input);
      
      expect(created.videoEntryId).toBeDefined();
      expect(created.youtubeId).toBe(input.youtubeId);
      expect(created.title).toBe(input.title);
      expect(created.watchStatus).toBe('unwatched');
      expect(created.syncState).toBe('dirty');
      
      const retrieved = await videoEntryRepository.findById(created.videoEntryId);
      expect(retrieved).toEqual(created);
    });

    it('should enforce YouTube ID uniqueness', async () => {
      const input = createTestVideoEntry('unique');
      await videoEntryRepository.create(input);
      
      // Try to create another with same YouTube ID
      await expect(videoEntryRepository.create(input))
        .rejects.toThrow('already exists');
    });

    it('should find video by YouTube ID', async () => {
      const input = createTestVideoEntry();
      const created = await videoEntryRepository.create(input);
      
      const found = await videoEntryRepository.findByYoutubeId(input.youtubeId);
      expect(found?.videoEntryId).toBe(created.videoEntryId);
    });

    it('should update watch progress and status', async () => {
      const input = createTestVideoEntry();
      const created = await videoEntryRepository.create(input);
      
      // Update to in-progress
      const updated = await videoEntryRepository.updateWatchProgress(
        created.videoEntryId, 
        45
      );
      
      expect(updated.watchPercent).toBe(45);
      expect(updated.watchStatus).toBe('in-progress');
      expect(updated.lastWatchedAt).toBeDefined();
      
      // Update to watched
      const watched = await videoEntryRepository.updateWatchProgress(
        created.videoEntryId, 
        95
      );
      
      expect(watched.watchStatus).toBe('watched');
    });

    it('should search videos by content', async () => {
      const input1 = createTestVideoEntry('search1');
      const input2 = { 
        ...createTestVideoEntry('search2'), 
        title: 'Different Title About Something Else',
        tags: ['different', 'tags'],
        channelTitle: 'DifferentChannel',
        description: 'Different content without the search terms'
      };
      
      await videoEntryRepository.create(input1);
      await videoEntryRepository.create(input2);
      
      // Search for unique content from first video
      const results = await videoEntryRepository.search('Never Gonna Give You Up');
      expect(results).toHaveLength(1);
      expect(results[0].title).toContain('Never Gonna Give You Up');
    });

    it('should delete video and cleanup related data', async () => {
      const input = createTestVideoEntry();
      const created = await videoEntryRepository.create(input);
      
      const deleted = await videoEntryRepository.delete(created.videoEntryId);
      expect(deleted).toBe(true);
      
      const retrieved = await videoEntryRepository.findById(created.videoEntryId);
      expect(retrieved).toBeNull();
    });
  });

  describe('Collection Repository', () => {
    it('should create and retrieve collections', async () => {
      const input = createTestCollection();
      const created = await collectionRepository.create(input);
      
      expect(created.collectionId).toBeDefined();
      expect(created.name).toBe(input.name);
      expect(created.color).toBe(input.color);
      expect(created.syncState).toBe('dirty');
      
      const retrieved = await collectionRepository.findById(created.collectionId);
      expect(retrieved).toEqual(created);
    });

    it('should enforce collection name uniqueness', async () => {
      const input = createTestCollection('unique');
      await collectionRepository.create(input);
      
      // Try to create another with same name
      await expect(collectionRepository.create(input))
        .rejects.toThrow('already exists');
    });

    it('should find collection by name (case-insensitive)', async () => {
      const input = createTestCollection('case-test');
      const created = await collectionRepository.create(input);
      
      // Search with exact name but different case
      const found = await collectionRepository.findByName(input.name.toLowerCase());
      expect(found?.collectionId).toBe(created.collectionId);
    });

    it('should update collection details', async () => {
      const input = createTestCollection();
      const created = await collectionRepository.create(input);
      
      // Add small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));
      
      const updated = await collectionRepository.update(created.collectionId, {
        name: 'Updated Collection',
        color: '#00FF00'
      });
      
      expect(updated.name).toBe('Updated Collection');
      expect(updated.color).toBe('#00FF00');
      expect(updated.updatedAt).not.toBe(created.updatedAt);
    });

    it('should get collection statistics', async () => {
      const collection = await collectionRepository.create(createTestCollection());
      const video = await videoEntryRepository.create(createTestVideoEntry());
      
      await videoCollectionLinkRepository.addVideoToCollection({
        videoEntryId: video.videoEntryId,
        collectionId: collection.collectionId
      });
      
      const stats = await collectionRepository.getStats(collection.collectionId);
      expect(stats?.videoCount).toBe(1);
      expect(stats?.totalDuration).toBe(213);
    });
  });

  describe('VideoCollectionLink Repository', () => {
    let testVideo: any;
    let testCollection: any;

    beforeEach(async () => {
      testVideo = await videoEntryRepository.create(createTestVideoEntry());
      testCollection = await collectionRepository.create(createTestCollection());
    });

    it('should add video to collection', async () => {
      const link = await videoCollectionLinkRepository.addVideoToCollection({
        videoEntryId: testVideo.videoEntryId,
        collectionId: testCollection.collectionId
      });
      
      expect(link.videoEntryId).toBe(testVideo.videoEntryId);
      expect(link.collectionId).toBe(testCollection.collectionId);
      expect(link.position).toBe(0);
      expect(link.addedAt).toBeDefined();
    });

    it('should prevent duplicate video-collection links', async () => {
      await videoCollectionLinkRepository.addVideoToCollection({
        videoEntryId: testVideo.videoEntryId,
        collectionId: testCollection.collectionId
      });
      
      // Try to add same video to same collection again
      await expect(videoCollectionLinkRepository.addVideoToCollection({
        videoEntryId: testVideo.videoEntryId,
        collectionId: testCollection.collectionId
      })).rejects.toThrow('already in this collection');
    });

    it('should remove video from collection', async () => {
      await videoCollectionLinkRepository.addVideoToCollection({
        videoEntryId: testVideo.videoEntryId,
        collectionId: testCollection.collectionId
      });
      
      const removed = await videoCollectionLinkRepository.removeVideoFromCollection(
        testVideo.videoEntryId, 
        testCollection.collectionId
      );
      
      expect(removed).toBe(true);
      
      const link = await videoCollectionLinkRepository.findLink(
        testVideo.videoEntryId, 
        testCollection.collectionId
      );
      expect(link).toBeNull();
    });

    it('should reorder videos in collection', async () => {
      // Add multiple videos
      const video2 = await videoEntryRepository.create({
        ...createTestVideoEntry(),
        youtubeId: 'video2'
      });
      
      await videoCollectionLinkRepository.addVideoToCollection({
        videoEntryId: testVideo.videoEntryId,
        collectionId: testCollection.collectionId
      });
      
      await videoCollectionLinkRepository.addVideoToCollection({
        videoEntryId: video2.videoEntryId,
        collectionId: testCollection.collectionId
      });
      
      // Reorder: put video2 first
      const reordered = await videoCollectionLinkRepository.reorderVideosInCollection(
        testCollection.collectionId,
        [video2.videoEntryId, testVideo.videoEntryId]
      );
      
      expect(reordered[0].videoEntryId).toBe(video2.videoEntryId);
      expect(reordered[0].position).toBe(0);
      expect(reordered[1].videoEntryId).toBe(testVideo.videoEntryId);
      expect(reordered[1].position).toBe(1);
    });
  });

  describe('InsightBundle Repository', () => {
    let testVideo: any;

    beforeEach(async () => {
      testVideo = await videoEntryRepository.create(createTestVideoEntry());
    });

    it('should create insight bundle and link to video', async () => {
      const input = {
        videoEntryId: testVideo.videoEntryId,
        summary: 'This is a summary',
        takeaways: ['Takeaway 1', 'Takeaway 2'],
        relatedTopics: ['topic1', 'topic2'],
        relatedVideos: [{
          title: 'Related Video',
          url: 'https://example.com',
          rationale: 'Similar content'
        }],
        qaPairs: [{
          question: 'What is this about?',
          answer: 'It is about something'
        }],
        model: 'llama3:8b',
        promptVersion: 'v1.0',
        latencyMs: 1500,
        streaming: true
      };
      
      const created = await insightBundleRepository.create(input);
      
      expect(created.insightBundleId).toBeDefined();
      expect(created.summary).toBe(input.summary);
      expect(created.regenCount).toBe(0);
      
      // Check that video entry was updated
      const updatedVideo = await videoEntryRepository.findById(testVideo.videoEntryId);
      expect(updatedVideo?.insightBundleId).toBe(created.insightBundleId);
    });

    it('should find insight by video entry ID', async () => {
      const input = {
        videoEntryId: testVideo.videoEntryId,
        summary: 'Test summary',
        takeaways: ['test'],
        relatedTopics: ['test'],
        relatedVideos: [],
        qaPairs: [],
        model: 'llama3:8b',
        promptVersion: 'v1.0',
        latencyMs: 1000,
        streaming: false
      };
      
      const created = await insightBundleRepository.create(input);
      const found = await insightBundleRepository.findByVideoEntryId(testVideo.videoEntryId);
      
      expect(found?.insightBundleId).toBe(created.insightBundleId);
    });

    it('should replace insight bundle (refresh scenario)', async () => {
      const originalInput = {
        videoEntryId: testVideo.videoEntryId,
        summary: 'Original summary',
        takeaways: ['original'],
        relatedTopics: ['original'],
        relatedVideos: [],
        qaPairs: [],
        model: 'llama3:8b',
        promptVersion: 'v1.0',
        latencyMs: 1000,
        streaming: false
      };
      
      const original = await insightBundleRepository.create(originalInput);
      
      const newInput = {
        ...originalInput,
        summary: 'New summary',
        takeaways: ['new']
      };
      
      const replaced = await insightBundleRepository.replace(testVideo.videoEntryId, newInput);
      
      expect(replaced.insightBundleId).not.toBe(original.insightBundleId);
      expect(replaced.summary).toBe('New summary');
      expect(replaced.regenCount).toBe(1);
      
      // Original should be deleted
      const originalCheck = await insightBundleRepository.findById(original.insightBundleId);
      expect(originalCheck).toBeNull();
    });

    it('should search insights by content', async () => {
      const input = {
        videoEntryId: testVideo.videoEntryId,
        summary: 'A unique summary about machine learning',
        takeaways: ['AI is important'],
        relatedTopics: ['artificial intelligence'],
        relatedVideos: [],
        qaPairs: [],
        model: 'llama3:8b',
        promptVersion: 'v1.0',
        latencyMs: 1000,
        streaming: false
      };
      
      await insightBundleRepository.create(input);
      
      const results = await insightBundleRepository.search('machine learning');
      expect(results).toHaveLength(1);
      expect(results[0].summary).toContain('machine learning');
    });
  });

  describe('UserPreferences Repository', () => {
    it('should create default preferences if none exist', async () => {
      const preferences = await userPreferencesRepository.get();
      
      expect(preferences.preferencesId).toBe('default');
      expect(preferences.aiInsightDepth).toBe('standard');
      expect(preferences.notificationsEnabled).toBe(true);
      expect(preferences.liveReloadHintDismissed).toBe(false);
    });

    it('should update preferences', async () => {
      await userPreferencesRepository.get(); // Create defaults
      
      const updated = await userPreferencesRepository.update({
        aiInsightDepth: 'extended',
        notificationsEnabled: false
      });
      
      expect(updated.aiInsightDepth).toBe('extended');
      expect(updated.notificationsEnabled).toBe(false);
      expect(updated.liveReloadHintDismissed).toBe(false); // Unchanged
    });

    it('should reset preferences to defaults', async () => {
      // Create and update preferences
      await userPreferencesRepository.update({
        aiInsightDepth: 'extended',
        notificationsEnabled: false
      });
      
      // Reset
      const reset = await userPreferencesRepository.reset();
      
      expect(reset.aiInsightDepth).toBe('standard');
      expect(reset.notificationsEnabled).toBe(true);
    });
  });

  describe('RefreshLedger Repository', () => {
    let testVideo: any;

    beforeEach(async () => {
      testVideo = await videoEntryRepository.create(createTestVideoEntry());
    });

    it('should record refresh and track quota', async () => {
      const recorded = await refreshLedgerRepository.recordRefresh(testVideo.videoEntryId);
      
      expect(recorded.videoEntryId).toBe(testVideo.videoEntryId);
      expect(recorded.refreshCount).toBe(1);
      expect(recorded.lastRefreshAt).toBeDefined();
    });

    it('should enforce refresh limits', async () => {
      const videoId = testVideo.videoEntryId;
      
      // Record 3 refreshes (the limit)
      await refreshLedgerRepository.recordRefresh(videoId);
      await refreshLedgerRepository.recordRefresh(videoId);
      await refreshLedgerRepository.recordRefresh(videoId);
      
      const usage = await refreshLedgerRepository.canRefresh(videoId, 3);
      expect(usage.allowed).toBe(false);
      expect(usage.currentCount).toBe(3);
      expect(usage.nextAllowedAt).toBeDefined();
    });

    it('should get current usage for video', async () => {
      const videoId = testVideo.videoEntryId;
      
      await refreshLedgerRepository.recordRefresh(videoId);
      await refreshLedgerRepository.recordRefresh(videoId);
      
      const usage = await refreshLedgerRepository.getCurrentUsage(videoId);
      expect(usage.count).toBe(2);
      expect(usage.lastRefreshAt).toBeDefined();
    });

    it('should get refresh statistics', async () => {
      const videoId = testVideo.videoEntryId;
      
      await refreshLedgerRepository.recordRefresh(videoId);
      await refreshLedgerRepository.recordRefresh(videoId);
      
      const stats = await refreshLedgerRepository.getStats(24);
      expect(stats.totalRefreshes).toBe(2);
      expect(stats.uniqueVideos).toBe(1);
    });
  });

  describe('SyncProfile Repository', () => {
    it('should create sync profile for provider', async () => {
      const input = {
        provider: 'google-drive' as const,
        status: 'manual-only' as const,
        scopesGranted: ['drive.file']
      };
      
      const created = await syncProfileRepository.create(input);
      
      expect(created.syncProfileId).toBeDefined();
      expect(created.provider).toBe('google-drive');
      expect(created.status).toBe('manual-only');
      expect(created.scopesGranted).toEqual(['drive.file']);
    });

    it('should enforce one profile per provider', async () => {
      const input = {
        provider: 'dropbox' as const, // Use dropbox to avoid conflict with other tests
        status: 'disabled' as const
      };
      
      await syncProfileRepository.create(input);
      
      // Try to create another for same provider
      await expect(syncProfileRepository.create(input))
        .rejects.toThrow('already exists');
    });

    it('should find profile by provider', async () => {
      const input = {
        provider: 'dropbox' as const,
        status: 'scheduled' as const,
        schedule: {
          cadence: 'daily' as const,
          nextRunAt: '2025-10-09T12:00:00.000Z'
        }
      };
      
      const created = await syncProfileRepository.create(input);
      const found = await syncProfileRepository.findByProvider('dropbox');
      
      expect(found?.syncProfileId).toBe(created.syncProfileId);
    });

    it('should update sync results', async () => {
      const profile = await syncProfileRepository.create({
        provider: 'google-drive' as const
      });
      
      const updated = await syncProfileRepository.updateSyncResult(
        profile.syncProfileId,
        'success',
        'remote-file-123'
      );
      
      expect(updated.lastSyncResult).toBe('success');
      expect(updated.remoteFileId).toBe('remote-file-123');
      expect(updated.lastSyncAt).toBeDefined();
    });

    it('should get profiles needing scheduled sync', async () => {
      const pastDate = new Date();
      pastDate.setHours(pastDate.getHours() - 1); // 1 hour ago
      
      await syncProfileRepository.create({
        provider: 'google-drive' as const,
        status: 'scheduled',
        schedule: {
          cadence: 'daily',
          nextRunAt: pastDate.toISOString()
        }
      });
      
      const needingSync = await syncProfileRepository.getProfilesNeedingSync();
      expect(needingSync).toHaveLength(1);
    });
  });
});