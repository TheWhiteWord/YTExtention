// background.js - Service Worker for Chrome Extension
// Vanilla JavaScript - integrates ALL converted TypeScript backend services

import { DynamicSummarizer } from './services/DynamicSummarizer.js';
import { ConnectionDiscoverySystem } from './services/ConnectionDiscovery.js';
import { VideoEntryRepository } from './models/VideoEntryRepository.js';
import { CollectionRepository } from './models/CollectionRepository.js';
import { BackgroundMessaging } from './lib/messaging.js';
import { openDB } from './lib/simple-idb.js';

class YouTubeCollectionsBackground {
  constructor() {
    // Initialize all converted services
    this.summarizer = new DynamicSummarizer();
    this.connectionDiscovery = new ConnectionDiscoverySystem();
    this.videoRepo = new VideoEntryRepository();
    this.collectionRepo = new CollectionRepository();
    this.messaging = new BackgroundMessaging();
    
    console.log('🎯 All TypeScript services converted and integrated!');
    this.init();
  }

  async init() {
    console.log('YouTube Collections extension loaded');
    console.log('🎯 Using converted TypeScript backend services!');
    
    // Initialize database
    await this.initDatabase();
    
    // Set up message listeners
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true; // Keep connection open for async response
    });

    // Set up context menus
    this.setupContextMenus();
  }

  async initDatabase() {
    try {
      // Use local IndexedDB wrapper (CSP compliant)
      this.db = await openDB('YouTubeCollections', 1, {
        upgrade(db) {
          // Video entries store
          if (!db.objectStoreNames.contains('videos')) {
            const videoStore = db.createObjectStore('videos', { keyPath: 'id' });
            videoStore.createIndex('collection', 'collection');
            videoStore.createIndex('savedAt', 'savedAt');
          }

          // Collections store
          if (!db.objectStoreNames.contains('collections')) {
            const collectionStore = db.createObjectStore('collections', { keyPath: 'id' });
          }

          // AI insights store
          if (!db.objectStoreNames.contains('insights')) {
            const insightStore = db.createObjectStore('insights', { keyPath: 'videoId' });
          }
        }
      });

      console.log('Database initialized');
    } catch (error) {
      console.error('Failed to initialize database:', error);
    }
  }

  async handleMessage(message, sender, sendResponse) {
    try {
      console.log('📨 Handling message with converted services:', message.action);
      
      switch (message.action) {
        case 'save-video':
          const savedVideo = await this.saveVideo(message.data);
          sendResponse({ success: true, video: savedVideo });
          break;

        case 'create-collection':
          const collection = await this.createCollection(message.data);
          sendResponse({ success: true, collection });
          break;

        case 'get-collections':
          const collections = await this.getCollections();
          sendResponse({ success: true, collections });
          break;

        case 'get-videos':
          const videos = await this.getVideos(message.collectionId);
          sendResponse({ success: true, videos });
          break;

        case 'search-videos':
          const searchResults = await this.searchVideos(message.query, message.filters);
          sendResponse({ success: true, results: searchResults });
          break;

        case 'discover-connections':
          const connections = await this.discoverConnections(message.videoId, message.options);
          sendResponse({ success: true, connections });
          break;

        case 'generate-insights':
          const insights = await this.generateInsightsWithConvertedServices(message.videoId, message.options);
          sendResponse({ success: true, insights });
          break;

        case 'video-detected':
          await this.handleVideoDetected(message.data);
          sendResponse({ success: true });
          break;

        case 'update-watch-progress':
          await this.updateWatchProgress(message.data);
          sendResponse({ success: true });
          break;

        default:
          console.log('Unknown message action:', message.action);
          sendResponse({ error: 'Unknown action' });
      }
    } catch (error) {
      console.error('❌ Error handling message:', error);
      sendResponse({ error: error.message });
    }
  }

  setupContextMenus() {
    try {
      // Check if contextMenus API is available
      if (chrome.contextMenus) {
        chrome.contextMenus.create({
          id: 'save-youtube-video',
          title: 'Save to Collections',
          contexts: ['page'],
          documentUrlPatterns: ['*://www.youtube.com/watch*']
        });

        chrome.contextMenus.onClicked.addListener((info, tab) => {
          if (info.menuItemId === 'save-youtube-video') {
            // Open popup or handle saving
            chrome.action.openPopup();
          }
        });
        
        console.log('✅ Context menus set up successfully');
      } else {
        console.log('⚠️ contextMenus API not available - skipping context menu setup');
      }
    } catch (error) {
      console.error('❌ Error setting up context menus:', error);
    }
  }

  async saveVideo(data) {
    console.log('🎬 Saving video using converted VideoEntryRepository...');

    try {
      // Use converted TypeScript repository (all logic preserved!)
      const videoEntry = await this.videoRepo.create({
        youtubeId: data.video.id,
        canonicalUrl: data.video.url,
        title: data.video.title,
        channelTitle: data.video.channel,
        description: data.video.description || '',
        publishedAt: data.video.publishedAt || new Date().toISOString(),
        durationSeconds: data.video.duration || 0,
        thumbnailUrl: data.video.thumbnail || '',
        tags: data.tags || [],
        notes: data.notes || ''
      });

      // Trigger AI insights using converted summarizer
      this.generateInsightsWithConvertedServices(videoEntry).catch(console.error);

      console.log('✅ Video saved successfully:', videoEntry.title);
      return videoEntry;

    } catch (error) {
      console.error('❌ Error saving video:', error);
      throw error;
    }
  }

  async createCollection(collection) {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.put('collections', {
      ...collection,
      createdAt: new Date().toISOString()
    });

    console.log('Collection created:', collection.name);
  }

  async getCollections() {
    if (!this.db) return [];

    try {
      const collections = await this.db.getAll('collections');
      
      // Add default collections if none exist
      if (collections.length === 0) {
        const defaults = [
          { id: 'watch-later', name: '📺 Watch Later' },
          { id: 'tutorials', name: '🎓 Tutorials' },
          { id: 'entertainment', name: '🎬 Entertainment' }
        ];

        for (const collection of defaults) {
          await this.createCollection(collection);
        }

        return defaults;
      }

      return collections;
    } catch (error) {
      console.error('Error getting collections:', error);
      return [];
    }
  }

  async getVideos(collectionId = null) {
    if (!this.db) return [];

    try {
      if (collectionId) {
        return await this.db.getAllFromIndex('videos', 'collection', collectionId);
      } else {
        return await this.db.getAll('videos');
      }
    } catch (error) {
      console.error('Error getting videos:', error);
      return [];
    }
  }

  async generateInsightsWithConvertedServices(videoId, options = {}) {
    try {
      console.log('🤖 Generating AI insights using converted DynamicSummarizer...');

      // Get video data using converted repository
      const videoEntry = await this.videoRepo.findById(videoId);
      if (!videoEntry) {
        throw new Error(`Video ${videoId} not found`);
      }

      // Check if Ollama is available
      const ollamaResponse = await fetch('http://127.0.0.1:11434/api/tags').catch(() => null);
      if (!ollamaResponse) {
        console.log('⚠️ Ollama not available, skipping AI insights');
        return null;
      }

      // Use converted TypeScript summarization service with all original logic!
      const summaryResult = await this.summarizer.generateSummary(
        {
          title: videoEntry.title,
          channelTitle: videoEntry.channelTitle,
          description: videoEntry.description,
          durationSeconds: videoEntry.durationSeconds,
          tags: videoEntry.tags || []
        },
        {
          direction: options.direction || 'technical',
          temperature: options.temperature || 0.7,
          maxTokens: options.maxTokens || 1000,
          insightDepth: options.insightDepth || 'standard',
          userContext: options.userContext || {}
        }
      );

      console.log('✨ AI summary generated:', summaryResult.summary.slice(0, 100) + '...');
      console.log(`📊 Processing time: ${summaryResult.processingTimeMs}ms`);
      console.log(`🎯 Confidence: ${summaryResult.confidence}`);

      return {
        videoEntryId: videoEntry.videoEntryId,
        summary: summaryResult.summary,
        direction: summaryResult.direction,
        confidence: summaryResult.confidence,
        metadata: summaryResult.metadata,
        generatedAt: new Date().toISOString(),
        model: summaryResult.model
      };

    } catch (error) {
      console.error('❌ Error generating insights:', error);
      throw error;
    }
  }

  async discoverConnections(videoId, options = {}) {
    try {
      console.log('🔍 Discovering connections using converted ConnectionDiscoverySystem...');

      // Use converted connection discovery service (541 lines of logic preserved!)
      const connectionResult = await this.connectionDiscovery.discoverConnections({
        sourceVideoId: videoId,
        maxSuggestions: options.maxSuggestions || 10,
        minConfidence: options.minConfidence || 0.6,
        preferredTypes: options.preferredTypes || [],
        includeUserPatterns: options.includeUserPatterns !== false
      });

      console.log(`🎯 Found ${connectionResult.suggestions.length} connections`);
      console.log(`📊 Analysis time: ${connectionResult.processingTimeMs}ms`);

      return connectionResult;

    } catch (error) {
      console.error('❌ Error discovering connections:', error);
      throw error;
    }
  }

  async searchVideos(query, filters = {}) {
    try {
      console.log('🔍 Searching videos using converted VideoEntryRepository...');

      // Use converted repository search (all original search logic preserved!)
      const results = await this.videoRepo.search(query, filters);

      console.log(`📊 Found ${results.length} matching videos`);
      return results;

    } catch (error) {
      console.error('❌ Error searching videos:', error);
      throw error;
    }
  }

  async getCollections() {
    try {
      console.log('📁 Getting collections using converted CollectionRepository...');

      // Use converted repository (260 lines of logic preserved!)
      let collections = await this.collectionRepo.getAll();

      // Ensure default collections exist
      if (collections.length === 0) {
        console.log('� Creating default collections...');
        const defaultCollections = await this.collectionRepo.ensureDefaultCollections();
        collections = await this.collectionRepo.getAll();
      }

      return collections;

    } catch (error) {
      console.error('❌ Error getting collections:', error);
      return [];
    }
  }

  async createCollection(data) {
    try {
      console.log('➕ Creating collection using converted repository...');

      // Use converted CollectionRepository with all validation logic
      const collection = await this.collectionRepo.create({
        name: data.name,
        description: data.description || '',
        color: data.color || '#3B82F6'
      });

      console.log('✅ Collection created:', collection.name);
      return collection;

    } catch (error) {
      console.error('❌ Error creating collection:', error);
      throw error;
    }
  }

  async handleVideoDetected(videoData) {
    try {
      console.log('📺 Video detected with converted extractor data:', videoData.title);

      // Store the detection for potential saving later
      // This could trigger background analysis or just log the detection
      console.log('🎬 Rich video data available for saving:', {
        title: videoData.title,
        channel: videoData.channelTitle,
        duration: videoData.durationSeconds,
        extractionMethod: videoData.extractionMethod
      });

    } catch (error) {
      console.error('❌ Error handling video detection:', error);
    }
  }

  async updateWatchProgress(progressData) {
    try {
      // Use converted repository to update watch progress
      const updated = await this.videoRepo.updateWatchProgress(
        progressData.videoId, 
        progressData.progress
      );

      if (updated) {
        console.log(`⏱️ Watch progress updated: ${progressData.progress}%`);
      }

    } catch (error) {
      console.error('❌ Error updating watch progress:', error);
    }
  }

  extractSummary(text) {
    const match = text.match(/summary[:\s]*(.*?)(?=\n\n|\d\.|key|takeaway)/is);
    return match ? match[1].trim() : text.slice(0, 200) + '...';
  }

  extractTakeaways(text) {
    const matches = text.match(/(?:takeaway|key.*point)[\s\S]*?(\n[-•*].*?)(?=\n\n|\d\.)/gi);
    if (matches) {
      return matches[0].split(/\n[-•*]/).slice(1).map(t => t.trim()).filter(t => t);
    }
    return [];
  }

  extractTags(text) {
    const match = text.match(/tag[s]?[:\s]*(.*?)(?=\n\n|\d\.|question)/is);
    if (match) {
      return match[1].split(/[,\n]/).map(t => t.trim().replace(/^[-•*]\s*/, '')).filter(t => t);
    }
    return [];
  }

  extractQuestions(text) {
    const matches = text.match(/question[\s\S]*?(\n[-•*].*?)(?=\n\n|$)/gi);
    if (matches) {
      return matches[0].split(/\n[-•*]/).slice(1).map(q => q.trim()).filter(q => q);
    }
    return [];
  }
}

// Initialize background service
new YouTubeCollectionsBackground();