// background.js - Service Worker for Chrome Extension
// Vanilla JavaScript - integrates ALL converted TypeScript backend services

// Static imports (allowed in module-type service workers)
import { VideoEntryRepository } from './models/VideoEntryRepository.js';
import { CollectionRepository } from './models/CollectionRepository.js';
import { CategoryRepository } from './models/CategoryRepository.js';
import { TagRepository } from './models/TagRepository.js';
import { AIStatusManager } from './lib/AIStatusManager.js';
import { AICoordinator } from './services/AICoordinator.js';
import { SaveWorkflowLogger } from './lib/SaveWorkflowLogger.js';
import { SaveDataValidator } from './lib/SaveDataValidator.js';
import { PreviewDataTransformer } from './lib/PreviewDataTransformer.js';

// Initialize save workflow utilities
const saveLogger = new SaveWorkflowLogger('background');
const saveValidator = new SaveDataValidator();
const saveTransformer = new PreviewDataTransformer();

class YouTubeCollectionsBackground {
  constructor() {
    // Services will be lazy loaded when needed
    this.summarizer = null;
    this.connectionDiscovery = null;
    this.videoRepo = null;
    this.collectionRepo = null;
    this.categoryRepo = null;
    this.tagRepo = null;
    this.messaging = null;
    this.aiCoordinator = null;
    this.aiStatusManager = new AIStatusManager({
      instanceId: 'background',
      enableDomBridge: false,
      enableRuntimeBridge: false,
      autoBroadcast: true,
      autoCleanup: true,
      immediateSnapshotOnSubscribe: false
    });
    this.activeProcessing = new Map();

    this.aiStatusManager.updateOllamaStatus({
      connected: null,
      message: 'Checking AI availability...'
    });
    
    console.log('🎯 YouTube Collections Background Service Worker Started!');
    this.init();
  }

  async init() {
    console.log('YouTube Collections extension loaded');
    console.log('🎯 Using converted TypeScript backend services!');
    
    // Initialize database
    await this.initDatabase();
    
    // Set up message listeners FIRST (before heavy initialization)
    // This ensures sidepanel can connect immediately
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      console.log('📬 Message received in background:', message?.kind || message?.action || 'unknown');
      
      // Handle async message processing INLINE to maintain proper response context
      this.handleMessage(message, sender, sendResponse)
        .then(() => {
          // Response already sent in handleMessage
        })
        .catch(error => {
          console.error('❌ Error in message handler:', error);
          try {
            sendResponse({ success: false, error: error.message });
          } catch (e) {
            console.error('❌ Failed to send error response:', e);
          }
        });
      
      return true; // Keep connection open for async response
    });
    
    console.log('✅ Message listener installed');
    
    // Initialize repositories (now using v3 database schema)
    console.log('🔄 Initializing repositories...');
    this.repositoryInitPromise = this.initializeRepositories();

    // Set up sidepanel
    this.setupSidePanel();

    // Set up context menus
    this.setupContextMenus();
    
    // Keep service worker alive
    this.setupKeepAlive();

    await this.bootstrapAIStatus();
  }

  async initializeRepositories() {
    try {
      console.log('🔄 Creating repository instances...');
      
      // Create repository instances
      this.videoRepo = new VideoEntryRepository();
      this.collectionRepo = new CollectionRepository();
      this.categoryRepo = new CategoryRepository();
      this.tagRepo = new TagRepository();
      
      console.log('✅ Repositories initialized:', {
        videoRepo: !!this.videoRepo,
        collectionRepo: !!this.collectionRepo,
        categoryRepo: !!this.categoryRepo,
        tagRepo: !!this.tagRepo
      });
      
    } catch (error) {
      console.error('❌ Failed to initialize repositories:', error);
      // Set to null on failure
      this.videoRepo = null;
      this.collectionRepo = null;
      this.categoryRepo = null;
      this.tagRepo = null;
    }
  }

  async initDatabase() {
    try {
      // Close any existing database connection first
      if (this.db) {
        console.log('🔒 Closing existing database connection...');
        this.db.close();
        this.db = null;
      }
      
      // Simple approach: Delete old database if version mismatch detected
      try {
        // Try to open and check version
        const checkDb = await this.openIndexedDB('YouTubeCollections', 3);
        this.db = checkDb;
        console.log('✅ Database initialized (version 3)');
      } catch (error) {
        if (error.message && error.message.includes('version')) {
          // Version conflict - delete and recreate
          console.log('�️ Version conflict detected, deleting old database...');
          await this.deleteDatabase('YouTubeCollections');
          console.log('✅ Old database deleted, creating fresh v3...');
          this.db = await this.openIndexedDB('YouTubeCollections', 3);
          console.log('✅ Database initialized (version 3)');
        } else {
          throw error;
        }
      }
    } catch (error) {
      console.error('❌ Failed to initialize database:', error);
      console.error('Error details:', error.message, error.stack);
    }
  }

  async deleteDatabase(dbName) {
    return new Promise((resolve, reject) => {
      const deleteReq = indexedDB.deleteDatabase(dbName);
      deleteReq.onsuccess = () => {
        console.log(`✅ Database "${dbName}" deleted successfully`);
        resolve();
      };
      deleteReq.onerror = () => {
        console.error(`❌ Failed to delete database "${dbName}"`);
        reject(new Error(`Failed to delete database "${dbName}"`));
      };
      deleteReq.onblocked = () => {
        console.warn('⚠️ Database deletion blocked - close all tabs using this extension');
        // Force resolve after warning
        setTimeout(resolve, 1000);
      };
    });
  }

  async ensureDatabaseReady() {
    // If database is already initialized, return immediately
    if (this.db) return;

    // Wait up to 3 seconds for database to initialize
    const startTime = Date.now();
    while (!this.db && (Date.now() - startTime) < 3000) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  async openIndexedDB(name, version) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, version);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        // Video entries store (v3 schema - matches VideoEntryRepository)
        if (!db.objectStoreNames.contains('videoEntries')) {
          const videoStore = db.createObjectStore('videoEntries', { keyPath: 'videoEntryId' });
          videoStore.createIndex('byYoutubeId', 'youtubeId', { unique: true });
          videoStore.createIndex('byUpdatedAt', 'updatedAt');
          videoStore.createIndex('byWatchStatus', 'watchStatus');
          videoStore.createIndex('byCollection', 'collections', { multiEntry: true });
          videoStore.createIndex('byProcessingStatus', 'aiInsights.processingStatus');
          videoStore.createIndex('byBookmark', 'uiMetadata.bookmarked');
          videoStore.createIndex('byLastViewed', 'uiMetadata.lastViewed');
        }

        // Collections store (v3 schema - matches CollectionRepository)
        if (!db.objectStoreNames.contains('collections')) {
          const collectionStore = db.createObjectStore('collections', { keyPath: 'collectionId' });
          
          // Required indexes for CollectionRepository
          collectionStore.createIndex('byName', 'name', { unique: true });
          collectionStore.createIndex('byUpdatedAt', 'updatedAt');
          collectionStore.createIndex('byParentId', 'hierarchy.parentId');
          collectionStore.createIndex('byLevel', 'hierarchy.level');
        }

        // Categories store (v3 addition)
        if (!db.objectStoreNames.contains('categories')) {
          const categoryStore = db.createObjectStore('categories', { keyPath: 'categoryId' });
          categoryStore.createIndex('byNormalizedName', 'normalizedName', { unique: true });
          categoryStore.createIndex('byUsageCount', 'usageCount');
          categoryStore.createIndex('byCreatedAt', 'createdAt');
          categoryStore.createIndex('byCreatedBy', 'createdBy');
        }

        // Tags store (v3 addition)
        if (!db.objectStoreNames.contains('tags')) {
          const tagStore = db.createObjectStore('tags', { keyPath: 'tagId' });
          tagStore.createIndex('byNormalizedName', 'normalizedName', { unique: true });
          tagStore.createIndex('byUsageCount', 'usageCount');
          tagStore.createIndex('byLastUsed', 'lastUsed');
          tagStore.createIndex('byCreatedBy', 'createdBy');
        }

        // User queries store (v3)
        if (!db.objectStoreNames.contains('userQueries')) {
          const queryStore = db.createObjectStore('userQueries', { keyPath: 'queryId' });
          queryStore.createIndex('bySession', 'sessionId');
          queryStore.createIndex('byIntent', 'intent');
          queryStore.createIndex('byCreatedAt', 'createdAt');
        }

        // Knowledge connections store (v3)
        if (!db.objectStoreNames.contains('knowledgeConnections')) {
          const connectionStore = db.createObjectStore('knowledgeConnections', { keyPath: 'connectionId' });
          connectionStore.createIndex('bySource', 'sourceVideoId');
          connectionStore.createIndex('byTarget', 'targetVideoId');
          connectionStore.createIndex('byStrength', 'relationship.strength');
          connectionStore.createIndex('byType', 'connectionType');
        }

        // UI state store (v3)
        if (!db.objectStoreNames.contains('uiState')) {
          const uiStore = db.createObjectStore('uiState', { keyPath: 'userId' });
          uiStore.createIndex('byLastActive', 'lastActive');
        }

        // AI insights store
        if (!db.objectStoreNames.contains('insights')) {
          const insightStore = db.createObjectStore('insights', { keyPath: 'videoId' });
        }

        // Preferences store
        if (!db.objectStoreNames.contains('preferences')) {
          const prefStore = db.createObjectStore('preferences', { keyPath: 'id' });
        }
      };
    });
  }

  async handleMessage(message, sender, sendResponse) {
    try {
      const action = message?.kind || message?.action;
      console.log('📨 Handling message with converted services:', action);

      if (!action) {
        console.warn('⚠️ Message missing kind/action property:', message);
        sendResponse({ success: false, error: 'Message must include kind or action' });
        return;
      }

      switch (action) {
        case 'save-video':
          const savedVideo = await this.saveVideo(message.payload);
          sendResponse({ success: true, video: savedVideo });
          break;

        case 'create-collection':
          const collection = await this.createCollection(message.payload);
          sendResponse({ success: true, collection });
          break;

        case 'get-collections':
          console.log('🔄 Processing get-collections request...');
          const collections = await this.getCollections();
          console.log(`✅ Got ${collections.length} collections, sending response`);
          console.log('📦 Collections data:', JSON.stringify(collections, null, 2));
          // Deep clone to ensure serializable
          const collectionsResponse = {
            success: true,
            collections: JSON.parse(JSON.stringify(collections))
          };
          console.log('📤 Sending collections response with', collectionsResponse.collections.length, 'collections');
          console.log('📤 Response keys:', Object.keys(collectionsResponse));
          try {
            sendResponse(collectionsResponse);
            console.log('✅ sendResponse completed successfully');
          } catch (error) {
            console.error('❌ sendResponse failed:', error);
            throw error;
          }
          break;

        case 'get-videos':
          const videos = await this.getVideos(message.payload?.collectionId);
          // Deep clone to ensure serializable (Chrome structured cloning requirement)
          const videosResponse = { 
            success: true, 
            videos: JSON.parse(JSON.stringify(videos))
          };
          sendResponse(videosResponse);
          break;

        case 'search-videos':
          const searchResults = await this.searchVideos(message.payload?.query, message.payload?.filters);
          sendResponse({ success: true, results: searchResults });
          break;

        case 'discover-connections':
          const connections = await this.discoverConnections(message.payload?.videoId, message.payload?.options);
          sendResponse({ success: true, connections });
          break;

        case 'generate-preview-insights': {
          // Generate AI insights for preview modal before saving
          const videoMetadata = message.payload?.videoMetadata;
          if (!videoMetadata) {
            throw new Error('Missing videoMetadata for generate-preview-insights');
          }

          const processingId = `preview-${videoMetadata.youtubeId}-${Date.now()}`;
          
          // Ensure AICoordinator is initialized
          if (!this.aiCoordinator) {
            this.aiCoordinator = new AICoordinator();
          }

          // Prepare video data for AICoordinator
          const videoData = {
            youtubeId: videoMetadata.youtubeId,
            title: videoMetadata.title,
            channelTitle: videoMetadata.channelTitle,
            description: videoMetadata.description || '',
            duration: videoMetadata.duration,
            publishedAt: videoMetadata.publishedAt
          };

          const options = {
            generateSummary: true,
            generateCategory: true,
            generateTags: true,
            guidance: message.payload?.userContext?.naturalInput || '',
            onProgress: (progress, stage, data) => {
              // Send progress updates back to sidepanel via runtime message
              chrome.runtime.sendMessage({
                kind: 'ai-preview-progress',
                payload: {
                  processingId,
                  progress,
                  stage,
                  data
                }
              }).catch(() => {
                // Sidepanel might not be listening, that's ok
              });
            }
          };

          try {
            const result = await this.aiCoordinator.processVideo(videoData, options);
            
            // Transform result to match expected preview insights format
            const insights = {
              summary: result.aiInsights.summary,
              suggestedCategory: result.aiInsights.suggestedCategory,
              generatedTags: result.aiInsights.generatedTags || [],
              confidence: result.aiInsights.confidence || 0,
              processingStatus: result.aiInsights.processingStatus,
              ollamaModel: result.aiInsights.ollamaModel,
              errorMessage: result.aiInsights.errorMessage
            };

            sendResponse({ 
              success: true, 
              insights,
              processingId,
              metadata: result.processingMetadata
            });
          } catch (error) {
            console.error('❌ Failed to generate preview insights:', error);
            sendResponse({ 
              success: false, 
              error: error.message,
              processingId
            });
          }
          break;
        }

        case 'regenerate-ai-field': {
          // Regenerate specific AI field with user feedback
          const { videoEntryId, field, feedback } = message.payload;
          
          if (!videoEntryId) {
            throw new Error('Missing videoEntryId for regenerate-ai-field');
          }
          
          if (!field || !['summary', 'category', 'tags'].includes(field)) {
            throw new Error('Invalid field for regeneration. Must be summary, category, or tags');
          }

          console.log(`🔄 Regenerating ${field} for video ${videoEntryId}`);
          console.log(`💬 User feedback: ${feedback || '(none)'}`);

          try {
            // Call VideoEntryRepository.regenerateAIInsights
            const updatedEntry = await this.videoRepo.regenerateAIInsights(
              videoEntryId,
              field,
              feedback || null
            );

            // Extract the regenerated value
            let newValue;
            if (field === 'summary') {
              newValue = updatedEntry.aiInsights.summary;
            } else if (field === 'category') {
              newValue = updatedEntry.aiInsights.suggestedCategory;
            } else if (field === 'tags') {
              newValue = updatedEntry.aiInsights.generatedTags;
            }

            console.log(`✅ ${field} regenerated successfully:`, newValue);

            sendResponse({
              success: true,
              data: {
                videoEntryId,
                field,
                newValue,
                updatedEntry: {
                  aiInsights: updatedEntry.aiInsights,
                  uiMetadata: updatedEntry.uiMetadata
                }
              }
            });
          } catch (error) {
            console.error(`❌ Failed to regenerate ${field}:`, error);
            sendResponse({
              success: false,
              error: error.message
            });
          }
          break;
        }

        case 'generate-ai-field': {
          // Generate AI field for UNSAVED video (preview before save)
          const { field, feedback, videoMetadata, currentValue } = message.payload;
          
          if (!field || !['summary', 'category', 'tags'].includes(field)) {
            throw new Error('Invalid field for generation. Must be summary, category, or tags');
          }

          if (!videoMetadata) {
            throw new Error('Missing videoMetadata for generate-ai-field');
          }

          console.log(`🎨 Generating ${field} for unsaved video`);
          console.log(`💬 User feedback: ${feedback || '(none)'}`);

          try {
            // Ensure AICoordinator is initialized
            if (!this.aiCoordinator) {
              this.aiCoordinator = new AICoordinator();
            }

            // Prepare video data
            const videoData = {
              youtubeId: videoMetadata.youtubeId,
              title: videoMetadata.title,
              channelTitle: videoMetadata.channelTitle,
              description: videoMetadata.description || '',
              duration: videoMetadata.duration,
              publishedAt: videoMetadata.publishedAt
            };

            // Build refinement prompt with feedback
            const refinementContext = {
              videoData,
              currentValue,
              feedback
            };

            const prompt = this.aiCoordinator.services.promptTemplates.generateRegenerationPrompt(
              field,
              videoData,
              currentValue,
              feedback,
              refinementContext
            );

            // Select model for this task
            const modelSelection = await this.aiCoordinator.services.modelSelector.selectModel(
              field === 'summary' ? 'summary' : field === 'category' ? 'category' : 'tags'
            );

            // Call Ollama
            const response = await fetch('http://127.0.0.1:11434/api/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: modelSelection.model,
                prompt,
                stream: false,
                options: {
                  temperature: 0.3,
                  num_ctx: 4096
                }
              })
            });

            if (!response.ok) {
              throw new Error(`Ollama API error: ${response.statusText}`);
            }

            const data = await response.json();
            const aiResponse = data.response;

            // Parse field-specific response
            let newValue;
            if (field === 'summary') {
              newValue = aiResponse.trim();
            } else if (field === 'category') {
              newValue = this.aiCoordinator.services.promptTemplates.parseCategoryResponse(aiResponse);
            } else if (field === 'tags') {
              newValue = this.aiCoordinator.services.promptTemplates.parseTagsResponse(aiResponse);
            }

            console.log(`✅ ${field} generated successfully:`, newValue);

            sendResponse({
              success: true,
              data: {
                field,
                newValue,
                model: modelSelection.model
              }
            });
          } catch (error) {
            console.error(`❌ Failed to generate ${field}:`, error);
            sendResponse({
              success: false,
              error: error.message
            });
          }
          break;
        }

        case 'generate-insights': {
          const videoId = message.payload?.videoId;
          if (!videoId) {
            throw new Error('Missing videoId for generate-insights');
          }

          const processingId = message.payload?.processingId || `manual-${videoId}-${Date.now()}`;
          const options = {
            ...(message.payload?.options || {}),
            processingId,
            trigger: message.payload?.trigger || message.source || 'manual',
            source: message.source || message.kind || 'popup'
          };

          const insights = await this.generateInsightsWithConvertedServices(videoId, options);
          sendResponse({ success: true, insights, processingId });
          break;
        }

        case 'video-detected':
          await this.handleVideoDetected(message.payload);
          sendResponse({ success: true });
          break;

        case 'update-watch-progress':
          await this.updateWatchProgress(message.payload);
          sendResponse({ success: true });
          break;

        case 'get-statistics':
          const stats = await this.getStatistics();
          sendResponse({ success: true, stats });
          break;

        case 'get-tier-status':
          const tierStatus = await this.getTierStatus();
          sendResponse({ success: true, data: tierStatus });
          break;

        case 'get-preferences':
          const preferences = await this.getPreferences();
          sendResponse({ success: true, preferences });
          break;

        case 'save-preferences':
          await this.savePreferences(message.payload);
          sendResponse({ success: true });
          break;

        case 'export-data':
          const exportData = await this.exportData(message.payload);
          sendResponse({ success: true, data: exportData });
          break;

        case 'import-data':
          await this.importData(message.payload);
          sendResponse({ success: true });
          break;

        case 'clear-cache':
          await this.clearCache();
          sendResponse({ success: true });
          break;

        case 'ai-status-request':
          sendResponse({
            success: true,
            data: this.aiStatusManager ? this.aiStatusManager.getSnapshot() : null,
            source: 'background'
          });
          break;

        case 'ai-status-update':
          if (this.aiStatusManager) {
            this.aiStatusManager.applySnapshot(message.data || {}, {
              broadcast: false,
              source: message.source || 'ui'
            });
          }
          sendResponse({ success: true });
          break;

        case 'delete-video':
          console.log('🗑️ Deleting video:', message.payload.videoId);
          await this.deleteVideoFromDB(message.payload.videoId);
          sendResponse({ success: true });
          break;

        case 'get-ollama-info':
          const ollamaInfo = await this.getOllamaInfo();
          sendResponse({ success: true, info: ollamaInfo });
          break;

        case 'test-ai-processing':
          console.log('🧪 Testing AI processing manually...');
          const testVideo = {
            id: 'test_' + Date.now(),
            title: 'Test Video',
            channelTitle: 'Test Channel',
            description: 'This is a test video for AI processing'
          };
          const testResult = await this.processVideoWithAI(testVideo, {
            processingId: `diagnostic-${Date.now()}`,
            trigger: 'diagnostic',
            source: 'background'
          });
          sendResponse({ success: true, result: testResult });
          break;

        case 'test-ollama-direct':
          console.log('🧪 Testing direct Ollama call...');
          try {
            const directResponse = await fetch('http://127.0.0.1:11434/api/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: 'summary:latest',
                prompt: 'Test prompt',
                stream: false
              })
            });
            console.log('📡 Direct test response status:', directResponse.status);
            if (directResponse.ok) {
              const result = await directResponse.json();
              console.log('✅ Direct test successful:', result.response.substring(0, 100));
              sendResponse({ success: true, result: 'Direct test worked' });
            } else {
              const errorText = await directResponse.text();
              console.error('❌ Direct test failed:', directResponse.status, errorText);
              sendResponse({ success: false, error: `${directResponse.status}: ${errorText}` });
            }
          } catch (error) {
            console.error('❌ Direct test exception:', error);
            sendResponse({ success: false, error: error.message });
          }
          break;

        case 'get-stats':
          console.log('🔄 Getting extension statistics...');
          const statsData = await this.getStats();
          sendResponse({ success: true, data: statsData });
          break;

        case 'export-data':
          console.log('🔄 Exporting data...');
          const allData = await this.exportAllData();
          sendResponse({ success: true, data: allData });
          break;

        case 'import-data':
          console.log('🔄 Importing data...');
          await this.importAllData(message.payload);
          sendResponse({ success: true });
          break;

        case 'clear-cache':
          console.log('🔄 Clearing cache...');
          await this.clearCacheData();
          sendResponse({ success: true });
          break;

        default:
          console.log('Unknown message kind:', message.kind);
          sendResponse({ error: 'Unknown message kind' });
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
        // Remove existing menus first to prevent duplicates
        chrome.contextMenus.removeAll(() => {
          chrome.contextMenus.create({
            id: 'save-youtube-video',
            title: 'Save to Collections',
            contexts: ['page'],
            documentUrlPatterns: ['*://www.youtube.com/watch*']
          });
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
    saveLogger.group('📊 Save Video Workflow');
    saveLogger.info('�', `Saving video: ${data.metadata?.title || data.video?.title || 'Unknown'}`);
    saveLogger.debug('📊', 'Raw save data received', data);

    try {
      // Wait for repositories to initialize if still in progress
      if (this.repositoryInitPromise) {
        saveLogger.info('⏳', 'Waiting for repository initialization...');
        try {
          await Promise.race([
            this.repositoryInitPromise,
            new Promise((_, reject) => setTimeout(() => reject(new Error('Repository init timeout')), 5000))
          ]);
          saveLogger.success('Repositories initialized');
        } catch (error) {
          saveLogger.warn('⚠️', 'Repository init timeout, attempting save anyway');
        }
      }

      // Check repository availability
      if (!this.videoRepo) {
        saveLogger.error('❌', 'VideoEntryRepository not initialized');
        throw new Error('VideoEntryRepository not available - cannot save video');
      }

      // 1. Validate input data
      saveLogger.info('🔍', 'Validating input data...');
      const inputValidation = saveValidator.validateInput(data);
      if (!inputValidation.valid) {
        saveLogger.error('❌', 'Input validation failed', inputValidation.errors);
        return { success: false, errors: inputValidation.errors };
      }
      saveLogger.success('Input validation passed');

      // 2. Transform to repository format
      saveLogger.info('🔄', 'Transforming data to v3 schema...');
      let transformed;
      try {
        transformed = saveTransformer.transform(data);
        saveLogger.debug('📊', 'Transformed data', transformed);
      } catch (error) {
        saveLogger.error('❌', 'Transformation failed', error.message);
        return { success: false, errors: [error.message] };
      }

      // 3. Validate transformation
      saveLogger.info('🔍', 'Validating transformed data...');
      const transformValidation = saveValidator.validateTransformation(transformed);
      if (!transformValidation.valid) {
        saveLogger.error('❌', 'Transformation validation failed', transformValidation.errors);
        return { success: false, errors: transformValidation.errors };
      }
      saveLogger.success('Transformation validation passed');

      // 4. Check for duplicates
      saveLogger.info('🔍', 'Checking for duplicate video...');
      const existingEntry = await this.videoRepo.findByYoutubeId(transformed.youtubeId);
      if (existingEntry) {
        saveLogger.warn('⚠️', `Duplicate video found: ${existingEntry.title}`);
        // For now, we'll update the existing entry
        // TODO: In future, prompt user for update vs cancel
        saveLogger.info('🔄', 'Updating existing entry instead of creating new one');
        transformed.videoEntryId = existingEntry.videoEntryId;
      }

      // 5. Save using repository (this handles category/tag name → ID conversion)
      saveLogger.info('💾', 'Saving to database via repository...');
      const entry = await this.videoRepo.create(transformed);
      saveLogger.debug('📊', 'Saved entry', entry);

      // 6. Validate post-save
      saveLogger.info('🔍', 'Validating saved entry...');
      const saveValidation = saveValidator.validatePostSave(entry);
      if (!saveValidation.valid) {
        saveLogger.warn('⚠️', 'Post-save validation found issues', saveValidation.issues);
        // Log issues but don't fail - entry is already saved
      } else {
        saveLogger.success('Post-save validation passed');
      }

      saveLogger.success(`Video saved successfully: ${entry.title}`, { videoEntryId: entry.videoEntryId });
      saveLogger.groupEnd();

      // Trigger AI processing in background if needed
      if (transformed.aiInsights?.processingStatus !== 'complete') {
        this.processVideoWithAI(entry, {
          processingId: `auto-${entry.videoEntryId}-${Date.now()}`,
          trigger: 'auto-save',
          source: 'background'
        }).catch(err => saveLogger.error('❌', 'Background AI processing failed', err.message));
      }

      return { success: true, entry };

    } catch (error) {
      saveLogger.error('❌', 'Save workflow failed', error.message);
      saveLogger.groupEnd();
      return { success: false, errors: [error.message] };
    }
  }

  // Helper methods for IndexedDB operations
  async putInStore(storeName, value) {
    // Ensure database is ready before accessing
    if (!this.db) {
      console.log(`⏳ Database not ready for putInStore('${storeName}'), waiting...`);
      await this.ensureDatabaseReady();
    }
    
    if (!this.db) {
      throw new Error('Database not initialized');
    }
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.put(value);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      } catch (error) {
        console.error(`❌ Error creating transaction for store '${storeName}':`, error);
        reject(error);
      }
    });
  }

  async getFromStore(storeName, key) {
    // Ensure database is ready before accessing
    if (!this.db) {
      console.log(`⏳ Database not ready for getFromStore('${storeName}'), waiting...`);
      await this.ensureDatabaseReady();
    }
    
    if (!this.db) {
      throw new Error('Database not initialized');
    }
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([storeName], 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.get(key);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      } catch (error) {
        console.error(`❌ Error creating transaction for store '${storeName}':`, error);
        reject(error);
      }
    });
  }

  async getAllFromStore(storeName) {
    // Ensure database is ready before accessing
    if (!this.db) {
      console.log(`⏳ Database not ready for getAllFromStore('${storeName}'), waiting...`);
      await this.ensureDatabaseReady();
    }
    
    if (!this.db) {
      throw new Error('Database not initialized');
    }
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([storeName], 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.getAll();
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      } catch (error) {
        console.error(`❌ Error creating transaction for store '${storeName}':`, error);
        reject(error);
      }
    });
  }



  async getVideos(collectionId = null) {
    try {
      // Wait for repositories to finish initializing if still in progress (with timeout)
      if (this.repositoryInitPromise) {
        try {
          await Promise.race([
            this.repositoryInitPromise,
            new Promise((_, reject) => setTimeout(() => reject(new Error('Repository init timeout')), 5000))
          ]);
        } catch (error) {
          console.warn('⚠️ Repository init timeout, using fallback');
          this.videoRepo = null; // Force fallback
        }
      }
      
      // Wait for database to be ready
      if (!this.db) {
        console.log('⏳ Database not ready, waiting for initialization...');
        await this.ensureDatabaseReady();
      }
      
      if (!this.db) {
        console.error('❌ Database still not available after waiting');
        return [];
      }

      // Try to get from 'videos' store (current implementation)
      let allVideos = [];
      try {
        allVideos = await this.getAllFromStore('videoEntries');
      } catch (error) {
        console.log('Videos store not found, trying videoEntries...');
        // Fallback to videoEntries if using repository structure
        try {
          allVideos = await this.getAllFromStore('videoEntries');
        } catch (e) {
          console.error('Could not access video data:', e);
          return [];
        }
      }
      
      // Filter by collection if specified
      let videos = collectionId ? 
        allVideos.filter(video => {
          // Handle both old and new schema
          return video.collection === collectionId || 
                 (video.collections && video.collections.includes(collectionId));
        }) : 
        allVideos;
      
      // Populate category and tag names if repositories available
      if (this.categoryRepo && this.tagRepo) {
        console.log('📚 Populating category and tag names for', videos.length, 'videos');
        videos = await Promise.all(videos.map(async (video) => {
          const enriched = { ...video };
          
          // Populate category name
          if (video.category) {
            try {
              const category = await this.categoryRepo.findById(video.category);
              enriched.categoryName = category?.name || null;
            } catch (error) {
              console.warn('Failed to lookup category:', video.category);
            }
          }
          
          // Populate tag names
          if (video.tags && Array.isArray(video.tags) && video.tags.length > 0) {
            enriched.tagNames = [];
            for (const tagId of video.tags) {
              try {
                const tag = await this.tagRepo.findById(tagId);
                if (tag) {
                  enriched.tagNames.push(tag.name);
                }
              } catch (error) {
                console.warn('Failed to lookup tag:', tagId);
              }
            }
          }
          
          return enriched;
        }));
      }
      
      return videos;
    } catch (error) {
      console.error('Error getting videos:', error);
      return [];
    }
  }

  async processVideoWithAI(videoEntry, context = {}) {
    const processingId = context.processingId || `video-${videoEntry?.id || Date.now()}`;
    const triggerSource = context.trigger || 'manual';
    const startTime = Date.now();

    this.activeProcessing.set(processingId, { videoEntryId: videoEntry?.id });

    try {
      console.log('🤖 Processing video with AI...');

      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 5,
        stage: 'initializing',
        videoEntryId: videoEntry?.id,
        title: videoEntry?.title,
        metadata: { trigger: triggerSource }
      });

      // Check Ollama availability and get available models
      const availableModels = await this.getOllamaModels();
      if (!availableModels) {
        console.log('⚠️ Ollama not available, skipping AI insights');
        this.aiStatusManager?.handleProcessingUpdate({
          processingId,
          status: 'offline',
          progress: 0,
          currentTask: 'connectOllama',
          message: 'AI offline. Start Ollama to resume analysis.'
        });
        return null;
      }

      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 20,
        currentTask: 'selectModel',
        message: `Selecting optimal model from ${availableModels.length} options.`
      });

      console.log('🎯 Available Ollama models:', availableModels.map(m => m.name).join(', '));
      
      // Select best model for summarization
      const selectedModel = this.selectBestModel(availableModels);
      console.log('✨ Selected model:', selectedModel);
      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 30,
        currentTask: 'preparePrompt',
        message: `Preparing AI prompt for ${selectedModel}.`
      });
      
      // Continue with AI processing

      // Simple AI prompt
      const prompt = `Analyze this YouTube video and provide a brief summary:

Title: ${videoEntry.title}
Channel: ${videoEntry.channelTitle}
Description: ${videoEntry.description.substring(0, 500)}

Please provide:
1. A brief summary (2-3 sentences)
2. Key takeaways (3-5 bullet points)
3. Relevant tags

Format your response clearly.`;

      console.log('🚀 Calling Ollama API with prompt...');
      console.log('📝 Prompt preview:', prompt.substring(0, 200) + '...');
      console.log('🎯 Using model:', selectedModel);

      // Simple approach - just try to generate directly
      // Ollama will auto-load the model if it exists

      // Prepare request payload
      const requestPayload = {
        model: selectedModel,
        prompt: prompt,
        stream: false,
        options: {
          temperature: 0.7,
          num_predict: 500
        }
      };

      console.log('📤 Request payload:', JSON.stringify(requestPayload, null, 2));

      // Call Ollama API with selected model
      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 45,
        currentTask: 'requestAnalysis',
        message: `Requesting analysis from ${selectedModel}.`
      });

      const response = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestPayload)
      });

      console.log('📡 Ollama response status:', response.status, response.statusText);

      if (response.ok) {
        const result = await response.json();
        console.log('🎉 Ollama response received, length:', result.response?.length || 0);
        
        const insights = {
          videoId: videoEntry.id,
          summary: result.response,
          generatedAt: new Date().toISOString(),
          model: selectedModel,
          modelInfo: availableModels.find(m => m.name === selectedModel)
        };

        this.aiStatusManager?.handleProcessingUpdate({
          processingId,
          status: 'processing',
          progress: 85,
          currentTask: 'storeResults',
          message: 'Storing AI insights...'
        });

        await this.putInStore('insights', insights);
        console.log('✨ AI insights saved for:', videoEntry.title);
        console.log('📊 Summary preview:', result.response.substring(0, 150) + '...');
        this.aiStatusManager?.handleProcessingUpdate({
          processingId,
          status: 'complete',
          progress: 100,
          completedAt: Date.now(),
          results: {
            aiInsights: this.formatInsightsForManager(insights)
          },
          metadata: {
            trigger: triggerSource,
            durationMs: Date.now() - startTime,
            model: selectedModel
          },
          message: 'AI analysis complete.'
        });
        
        return insights;
      } else {
        const errorText = await response.text();
        console.error('❌ Ollama API error:', response.status, errorText);
        
        // Handle specific error cases
        if (response.status === 404) {
          console.log('� Model not found, trying a fallback model...');
          
          // Try with a different available model
          const fallbackModels = ['qwen3:14B', 'qwen3:8B', 'qwen3:4B'];
          for (const fallbackModel of fallbackModels) {
            if (availableModels.find(m => m.name === fallbackModel)) {
              console.log(`🔄 Retrying with fallback model: ${fallbackModel}`);
              
              const fallbackResponse = await fetch('http://127.0.0.1:11434/api/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  model: fallbackModel,
                  prompt: prompt,
                  stream: false,
                  options: {
                    temperature: 0.7,
                    num_predict: 500,
                    top_k: 40,
                    top_p: 0.9
                  }
                })
              });
              
              if (fallbackResponse.ok) {
                const fallbackResult = await fallbackResponse.json();
                console.log('✅ Fallback model worked!');
                
                const insights = {
                  videoId: videoEntry.id,
                  summary: fallbackResult.response,
                  generatedAt: new Date().toISOString(),
                  model: fallbackModel,
                  modelInfo: availableModels.find(m => m.name === fallbackModel),
                  fallbackUsed: true
                };

                await this.putInStore('insights', insights);
                console.log('✨ AI insights saved with fallback model:', videoEntry.title);
                this.aiStatusManager?.handleProcessingUpdate({
                  processingId,
                  status: 'complete',
                  progress: 100,
                  completedAt: Date.now(),
                  results: {
                    aiInsights: this.formatInsightsForManager(insights)
                  },
                  metadata: {
                    trigger: triggerSource,
                    durationMs: Date.now() - startTime,
                    model: fallbackModel,
                    fallback: true
                  },
                  message: `AI analysis complete using fallback model ${fallbackModel}.`
                });
                return insights;
              }
            }
          }
        }
        
        if (response.status === 403) {
          console.log('🔍 403 Forbidden - trying simplified request and fallback models...');
          
          // Try simplified request first
          try {
            const simplePayload = {
              model: selectedModel,
              prompt: prompt,
              stream: false
            };
            
            console.log('🔄 Retrying with simplified payload');
            
            const retryResponse = await fetch('http://127.0.0.1:11434/api/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(simplePayload)
            });
            
            if (retryResponse.ok) {
              const retryResult = await retryResponse.json();
              console.log('✅ Simplified request succeeded!');
              
              const insights = {
                videoId: videoEntry.id,
                summary: retryResult.response,
                generatedAt: new Date().toISOString(),
                model: selectedModel,
                modelInfo: availableModels.find(m => m.name === selectedModel),
                simplifiedRequest: true
              };

              await this.putInStore('insights', insights);
              console.log('✨ AI insights saved with simplified request:', videoEntry.title);
              this.aiStatusManager?.handleProcessingUpdate({
                processingId,
                status: 'complete',
                progress: 100,
                completedAt: Date.now(),
                results: {
                  aiInsights: this.formatInsightsForManager(insights)
                },
                metadata: {
                  trigger: triggerSource,
                  durationMs: Date.now() - startTime,
                  model: selectedModel,
                  simplifiedRequest: true
                },
                message: 'AI analysis complete (simplified request).'
              });
              return insights;
            }
          } catch (retryError) {
            console.error('❌ Simplified request failed:', retryError);
          }
          
          // If simplified request fails, try fallback models
          console.log('🔄 Trying fallback models for 403 error...');
          const fallbackModels = ['qwen3:4B', 'qwen3:8B', 'qwen3:2B'];
          for (const fallbackModel of fallbackModels) {
            if (availableModels.find(m => m.name === fallbackModel)) {
              console.log(`🔄 Trying fallback model for 403: ${fallbackModel}`);
              
              try {
                const fallbackResponse = await fetch('http://127.0.0.1:11434/api/generate', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    model: fallbackModel,
                    prompt: prompt,
                    stream: false
                  })
                });
                
                if (fallbackResponse.ok) {
                  const fallbackResult = await fallbackResponse.json();
                  console.log('✅ Fallback model worked for 403!');
                  
                  const insights = {
                    videoId: videoEntry.id,
                    summary: fallbackResult.response,
                    generatedAt: new Date().toISOString(),
                    model: fallbackModel,
                    modelInfo: availableModels.find(m => m.name === fallbackModel),
                    fallbackUsed: true,
                    originalError: '403 Forbidden'
                  };

                  await this.putInStore('insights', insights);
                  console.log('✨ AI insights saved with fallback for 403:', videoEntry.title);
                  this.aiStatusManager?.handleProcessingUpdate({
                    processingId,
                    status: 'complete',
                    progress: 100,
                    completedAt: Date.now(),
                    results: {
                      aiInsights: this.formatInsightsForManager(insights)
                    },
                    metadata: {
                      trigger: triggerSource,
                      durationMs: Date.now() - startTime,
                      model: fallbackModel,
                      fallback: true,
                      originalError: '403 Forbidden'
                    },
                    message: `AI analysis complete using fallback model ${fallbackModel}.`
                  });
                  return insights;
                }
              } catch (fallbackError) {
                console.error(`❌ Fallback model ${fallbackModel} also failed:`, fallbackError);
              }
            }
          }
          
          throw new Error('All models failed with 403 Forbidden - check Ollama server configuration');
        }
        
        throw new Error(`Ollama API error: ${response.status} - ${errorText}`);
      }

    } catch (error) {
      console.error('❌ Error processing AI insights:', error);
      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'error',
        progress: 0,
        error: { message: error.message },
        message: `AI processing failed: ${error.message}`
      });
      throw error;
    } finally {
      this.activeProcessing.delete(processingId);
    }
  }

  formatInsightsForManager(insights) {
    if (!insights) return null;

    const formatted = {
      directionalSummaries: {},
      confidence: insights.confidence ?? 0.75,
      lastProcessed: insights.generatedAt || new Date().toISOString(),
      ollamaModel: insights.model || null
    };

    if (insights.summary) {
      formatted.directionalSummaries.overview = insights.summary;
    }

    if (Array.isArray(insights.keyTakeaways) && insights.keyTakeaways.length > 0) {
      formatted.directionalSummaries.takeaways = insights.keyTakeaways.join('\n');
    }

    if (Array.isArray(insights.tags) && insights.tags.length > 0) {
      formatted.tags = insights.tags;
    }

    if (insights.model) {
      formatted.model = insights.model;
    }

    return formatted;
  }

  getTierLabel(tier) {
    switch (tier) {
      case 3:
        return 'Tier 3 - Conversational AI';
      case 2:
        return 'Tier 2 - AI Enhanced';
      default:
        return 'Tier 1 - Basic Features';
    }
  }

  async generateInsightsWithConvertedServices(videoId, options = {}) {
    // Simplified version - will be enhanced later with converted services
    const videoEntry = await this.getFromStore('videos', videoId);
    if (!videoEntry) {
      throw new Error(`Video ${videoId} not found`);
    }

    const processingId = options.processingId || `manual-${videoId}-${Date.now()}`;

    this.aiStatusManager?.handleProcessingUpdate({
      processingId,
      status: 'queued',
      progress: 0,
      videoEntryId: videoEntry.id,
      title: videoEntry.title,
      currentTask: 'queue',
      message: 'Preparing AI analysis request...'
    });
    
    return await this.processVideoWithAI(videoEntry, {
      processingId,
      trigger: options.trigger || options.source || 'manual',
      source: options.source || 'background'
    });
  }

  async discoverConnections(videoId, options = {}) {
    try {
      console.log('🔍 Discovering connections (simplified version)...');

      // Get all videos to find connections
      const allVideos = await this.getAllFromStore('videoEntries');
      const sourceVideo = allVideos.find(v => v.id === videoId);
      
      if (!sourceVideo) {
        throw new Error(`Video ${videoId} not found`);
      }

      // Simple similarity matching by tags and channel
      const connections = allVideos
        .filter(v => v.id !== videoId)
        .map(video => {
          let score = 0;
          
          // Same channel bonus
          if (video.channelTitle === sourceVideo.channelTitle) score += 0.3;
          
          // Tag overlap
          const commonTags = video.tags.filter(tag => sourceVideo.tags.includes(tag));
          score += commonTags.length * 0.1;
          
          // Title similarity (simple word matching)
          const sourceWords = sourceVideo.title.toLowerCase().split(' ');
          const videoWords = video.title.toLowerCase().split(' ');
          const commonWords = sourceWords.filter(word => videoWords.includes(word) && word.length > 3);
          score += commonWords.length * 0.05;
          
          return { video, score };
        })
        .filter(conn => conn.score > 0.2)
        .sort((a, b) => b.score - a.score)
        .slice(0, options.maxSuggestions || 5);

      console.log(`🎯 Found ${connections.length} connections`);
      return { suggestions: connections };

    } catch (error) {
      console.error('❌ Error discovering connections:', error);
      throw error;
    }
  }

  async searchVideos(query, filters = {}) {
    try {
      console.log('� Searching videos...');

      const allVideos = await this.getAllFromStore('videoEntries');
      
      if (!query) return allVideos;
      
      const queryLower = query.toLowerCase();
      const results = allVideos.filter(video => 
        video.title.toLowerCase().includes(queryLower) ||
        video.channelTitle.toLowerCase().includes(queryLower) ||
        video.description.toLowerCase().includes(queryLower) ||
        video.tags.some(tag => tag.toLowerCase().includes(queryLower))
      );

      console.log(`📊 Found ${results.length} matching videos`);
      return results;

    } catch (error) {
      console.error('❌ Error searching videos:', error);
      throw error;
    }
  }



  async getCollections() {
    try {
      // Wait for repositories to finish initializing if still in progress (with timeout)
      if (this.repositoryInitPromise) {
        console.log('⏳ Waiting for repository initialization...');
        try {
          await Promise.race([
            this.repositoryInitPromise,
            new Promise((_, reject) => setTimeout(() => reject(new Error('Repository init timeout')), 5000))
          ]);
          console.log('✅ Repository initialization complete');
        } catch (error) {
          console.warn('⚠️ Repository init timeout or failed, using fallback:', error.message);
          this.collectionRepo = null; // Force fallback
        }
      }
      
      // Check if repository is available
      if (!this.collectionRepo) {
        console.log('📁 Getting collections (fallback - repo not available)...');
        
        // Wait for database to be ready
        if (!this.db) {
          console.log('⏳ Database not ready for collections, waiting...');
          await this.ensureDatabaseReady();
        }
        
        if (!this.db) {
          console.error('❌ Database still not available for collections');
          return [];
        }

        let collections = [];
        try {
          collections = await this.getAllFromStore('collections');
        } catch (error) {
          console.error('❌ Error accessing collections store:', error.name, error.message);
          console.error('Error details:', error);
          // If store doesn't exist, return empty array
          collections = [];
        }
        
        // Add default collections if none exist
        if (collections.length === 0) {
          const defaults = [
            { id: 'watch-later', name: '📺 Watch Later', description: 'Videos to watch later' },
            { id: 'tutorials', name: '🎓 Tutorials', description: 'Educational content' },
            { id: 'entertainment', name: '🎬 Entertainment', description: 'Fun videos' }
          ];

          for (const collection of defaults) {
            await this.createCollection(collection);
          }

          collections = await this.getAllFromStore('collections');
        }

        return collections;
      }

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
      console.error('❌ Error getting collections:', error.name, '-', error.message);
      console.error('Full error:', error);
      console.error('Database status:', {
        dbExists: !!this.db,
        dbName: this.db?.name,
        dbVersion: this.db?.version,
        objectStoreNames: this.db ? Array.from(this.db.objectStoreNames) : []
      });
      return [];
    }
  }

  async createCollection(data) {
    try {
      // Use repository if available
      if (this.collectionRepo) {
        console.log('➕ Creating collection using converted repository...');
        const collection = await this.collectionRepo.create({
          name: data.name,
          description: data.description || '',
          color: data.color || '#3B82F6'
        });
        console.log('✅ Collection created:', collection.name);
        return collection;
      }

      // Fallback to direct database access
      console.log('➕ Creating collection (fallback method)...');
      if (!this.db) throw new Error('Database not initialized');

      const newCollection = {
        id: data.id || `collection_${Date.now()}`,
        name: data.name,
        description: data.description || '',
        color: data.color || '#3B82F6',
        createdAt: new Date().toISOString()
      };

      await this.putInStore('collections', newCollection);
      console.log('✅ Collection created:', newCollection.name);
      return newCollection;

    } catch (error) {
      console.error('❌ Error creating collection:', error);
      throw error;
    }
  }

  async handleVideoDetected(videoData) {
    try {
      console.log('📺 Video detected:', videoData.title);
      // Just log for now - could be enhanced later
    } catch (error) {
      console.error('❌ Error handling video detection:', error);
    }
  }

  async updateWatchProgress(progressData) {
    try {
      console.log(`⏱️ Updating watch progress: ${progressData.progress}%`);
      
      // Find and update video
      const video = await this.getFromStore('videos', progressData.videoId);
      if (video) {
        video.watchPercent = progressData.progress;
        
        // Update watch status based on progress
        if (progressData.progress < 20) {
          video.watchStatus = 'unwatched';
        } else if (progressData.progress < 90) {
          video.watchStatus = 'in-progress';
        } else {
          video.watchStatus = 'watched';
        }
        
        video.lastWatchedAt = new Date().toISOString();
        
        await this.putInStore('videos', video);
        console.log(`✅ Watch progress updated for: ${video.title}`);
      }

    } catch (error) {
      console.error('❌ Error updating watch progress:', error);
    }
  }

  async getStatistics() {
    try {
      const videos = await this.getAllFromStore('videoEntries');
      const collections = await this.getAllFromStore('collections');
      const insights = await this.getAllFromStore('insights');

      // Calculate connections (simplified)
      let totalConnections = 0;
      videos.forEach(video => {
        totalConnections += (video.tags || []).length * 2; // Rough estimate
      });

      return {
        videos: videos.length,
        collections: collections.length,
        insights: insights.length,
        connections: totalConnections
      };
    } catch (error) {
      console.error('Error getting statistics:', error);
      return { videos: 0, collections: 0, insights: 0, connections: 0 };
    }
  }

  async getTierStatus() {
    try {
      const models = await this.getOllamaModels({ silent: false });
      const availableModels = Array.isArray(models) ? models.map(model => model.name || model) : [];

      let currentTier = 1;
      let ollamaAvailable = false;

      if (Array.isArray(models)) {
        currentTier = 2;
        if (availableModels.length > 0) {
          currentTier = 3;
          ollamaAvailable = true;
        }
      }

      const tierLabel = this.getTierLabel(currentTier);
      this.aiStatusManager?.updateTierStatus({
        currentTier,
        tierLabel,
        ollamaAvailable
      });

      return {
        currentTier,
        ollamaAvailable,
        availableModels
      };
    } catch (error) {
      console.error('Error getting tier status:', error);
      this.aiStatusManager?.updateTierStatus({
        currentTier: 1,
        tierLabel: this.getTierLabel(1),
        ollamaAvailable: false
      });
      return {
        currentTier: 1,
        ollamaAvailable: false,
        availableModels: []
      };
    }
  }

  async getPreferences() {
    try {
      let preferences = await this.getFromStore('preferences', 'default');
      if (!preferences) {
        // Create default preferences
        preferences = {
          id: 'default',
          defaultDirection: 'technical',
          insightDepth: 'standard',
          defaultCollection: 'watch-later',
          connectionSensitivity: 'balanced',
          createdAt: new Date().toISOString()
        };
        await this.putInStore('preferences', preferences);
      }
      return preferences;
    } catch (error) {
      console.error('Error getting preferences:', error);
      return {};
    }
  }

  async savePreferences(newPreferences) {
    try {
      const existing = await this.getPreferences();
      const updated = {
        ...existing,
        ...newPreferences,
        updatedAt: new Date().toISOString()
      };
      await this.putInStore('preferences', updated);
      console.log('✅ Preferences saved');
    } catch (error) {
      console.error('Error saving preferences:', error);
      throw error;
    }
  }

  async exportData(options = {}) {
    try {
      const videos = await this.getAllFromStore('videoEntries');
      const collections = await this.getAllFromStore('collections');
      const insights = options.includeInsights !== false ? await this.getAllFromStore('insights') : [];
      const preferences = await this.getPreferences();

      return {
        metadata: {
          version: '1.0',
          exportedAt: new Date().toISOString(),
          totalVideos: videos.length,
          totalCollections: collections.length
        },
        videos,
        collections,
        insights,
        preferences
      };
    } catch (error) {
      console.error('Error exporting data:', error);
      throw error;
    }
  }

  async importData(importPayload) {
    try {
      const { data } = importPayload;
      
      if (!data || !data.metadata) {
        throw new Error('Invalid import data format');
      }

      // Import collections first
      if (data.collections) {
        for (const collection of data.collections) {
          await this.putInStore('collections', collection);
        }
      }

      // Import videos
      if (data.videos) {
        for (const video of data.videos) {
          await this.putInStore('videos', video);
        }
      }

      // Import insights
      if (data.insights) {
        for (const insight of data.insights) {
          await this.putInStore('insights', insight);
        }
      }

      // Import preferences
      if (data.preferences) {
        await this.putInStore('preferences', data.preferences);
      }

      console.log('✅ Data imported successfully');
    } catch (error) {
      console.error('Error importing data:', error);
      throw error;
    }
  }

  async deleteVideoFromDB(videoId) {
    try {
      await this.ensureDatabaseReady();
      const tx = this.db.transaction(['videos'], 'readwrite');
      const store = tx.objectStore('videos');
      await store.delete(videoId);
      console.log('✅ Video deleted from database:', videoId);
    } catch (error) {
      console.error('Error deleting video:', error);
      throw error;
    }
  }

  async clearCache() {
    try {
      // Clear any cached data (for now, just log)
      console.log('🧹 Cache cleared (placeholder implementation)');
      
      // Could clear specific caches like:
      // - YouTube extractor cache
      // - AI processing cache
      // - Thumbnail cache
      // But preserve user data (videos, collections, etc.)
      
    } catch (error) {
      console.error('Error clearing cache:', error);
      throw error;
    }
  }

  async getOllamaModels(options = {}) {
    const { silent = false } = options;
    const startTime = Date.now();

    try {
      const response = await fetch('http://127.0.0.1:11434/api/tags');
      if (!response.ok) {
        if (!silent) {
          this.aiStatusManager?.updateOllamaStatus({
            connected: false,
            message: `AI offline (status ${response.status}).`,
            raw: { status: response.status }
          });
        }
        return null;
      }
      
      const data = await response.json();
      const models = data.models || [];
      console.log('📋 Available Ollama models:', JSON.stringify(data, null, 2));

      if (!silent) {
        this.aiStatusManager?.updateOllamaStatus({
          connected: true,
          models: models.map(model => model.name || model),
          latency: Date.now() - startTime,
          message: models.length ? `AI connected • ${models.length} models available.` : 'AI connected. No models detected.',
          raw: data
        });
      }
      
      return models;
    } catch (error) {
      if (!silent) {
        this.aiStatusManager?.updateOllamaStatus({
          connected: false,
          message: 'AI offline. Start Ollama to enable insights.',
          raw: { error: error.message }
        });
      }
      console.error('Failed to get Ollama models:', error);
      return null;
    }
  }

  selectBestModel(availableModels) {
    if (!availableModels || availableModels.length === 0) {
      return 'qwen3:4B'; // fallback
    }

    // Priority order for model selection (best to fallback)
    const modelPriorities = [
      // Fine-tuned summarization models (highest priority)
      /^summary/i,  // Your fine-tuned model!
      /summariz/i,
      /instruct/i,
      
      // Large Qwen models (your collection)
      /qwen3:14b/i,  // 14.8B - best quality
      /qwen3:8b/i,   // 8.2B - good balance
      /gpt-oss:20b/i, // 20.9B - very large
      
      // Medium Qwen models
      /qwen3:4b/i,   // 4.0B 
      /qwen3:2b/i,   // 1.7B
      /qwen.*7b/i,   // Vision models if needed
      
      // General models
      /lexi/i,       // Your custom model
      /llama/i,
      /mixtral/i,
      /phi/i,
      /gemma/i,
      
      // Small models (last resort)  
      /qwen3:1b/i,   // 596M - smallest
      /.*3b/i,
      /.*1b/i
    ];

    // Find the best available model
    for (const priority of modelPriorities) {
      const match = availableModels.find(model => 
        priority.test(model.name) && !model.name.includes('embed')
      );
      if (match) {
        console.log(`🎯 Selected model: ${match.name} (${match.size ? this.formatBytes(match.size) : 'size unknown'})`);
        return match.name;
      }
    }

    // Fallback to first non-embedding model
    const fallback = availableModels.find(model => !model.name.includes('embed'));
    if (fallback) {
      console.log(`🔄 Fallback model: ${fallback.name}`);
      return fallback.name;
    }

    return 'llama3.2:3b';
  }

  setupSidePanel() {
    // Open sidepanel when extension icon is clicked
    chrome.action.onClicked.addListener(async (tab) => {
      try {
        await chrome.sidePanel.open({ windowId: tab.windowId });
        console.log('📋 Side panel opened');
      } catch (error) {
        console.error('Failed to open side panel:', error);
      }
    });

    // Enable sidepanel for all tabs
    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete') {
        try {
          await chrome.sidePanel.setOptions({
            tabId,
            enabled: true
          });
        } catch (error) {
          console.log('SidePanel API not available or already configured');
        }
      }
    });
  }

  setupKeepAlive() {
    // Create alarm to keep service worker alive (every 30 seconds)
    chrome.alarms.create('keepAlive', { periodInMinutes: 0.5 });
    
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === 'keepAlive') {
        console.log('🔄 Service worker keep-alive ping:', new Date().toISOString());
        // Perform a small operation to keep worker active
        this.getAllFromStore('preferences').catch(() => {});
      }
    });
    
    // Handle service worker events
    chrome.runtime.onStartup.addListener(() => {
      console.log('🚀 Service worker started');
    });
    
    chrome.runtime.onInstalled.addListener(() => {
      console.log('🔧 Extension installed/updated');
    });
    
    // Keep worker alive on message activity
    setInterval(() => {
      // Heartbeat to prevent idle timeout
      console.log('💓 Background heartbeat');
    }, 25000); // Every 25 seconds
  }

  async bootstrapAIStatus() {
    try {
      await this.getTierStatus();
    } catch (error) {
      console.error('Failed to bootstrap AI status:', error);
    }
  }

  formatBytes(bytes) {
    if (!bytes) return 'unknown size';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  }

  async getOllamaInfo() {
    try {
      const models = await this.getOllamaModels();
      if (!models) {
        return { 
          available: false, 
          error: 'Ollama not accessible at http://127.0.0.1:11434' 
        };
      }

      const selectedModel = this.selectBestModel(models);
      
      // Categorize models
      const categories = {
        summarization: [],
        general: [],
        code: [], 
        embedding: [],
        other: []
      };

      models.forEach(model => {
        const name = model.name.toLowerCase();
        if (name.includes('embed')) {
          categories.embedding.push(model);
        } else if (name.includes('summariz') || name.includes('summary')) {
          categories.summarization.push(model);
        } else if (name.includes('code') || name.includes('instruct')) {
          categories.code.push(model);
        } else if (name.includes('llama') || name.includes('mistral') || name.includes('phi')) {
          categories.general.push(model);
        } else {
          categories.other.push(model);
        }
      });

      return {
        available: true,
        selectedModel,
        totalModels: models.length,
        categories,
        allModels: models.map(m => ({
          name: m.name,
          size: m.size ? this.formatBytes(m.size) : 'unknown',
          modified: m.modified_at
        }))
      };

    } catch (error) {
      return { 
        available: false, 
        error: error.message 
      };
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

  // Settings and Data Management Methods
  async getStats() {
    try {
      await this.ensureDatabaseReady();
      
      const videos = await this.getVideos();
      const collections = await this.getCollections();
      
      // Count AI insights (videos with insights)
      const videosWithInsights = videos.filter(v => v.insights || v.summary).length;
      
      // Count connections (videos with connections array)
      const totalConnections = videos.reduce((sum, v) => 
        sum + (v.connections?.length || 0), 0
      );

      return {
        totalVideos: videos.length,
        totalCollections: collections.length,
        aiInsights: videosWithInsights,
        connections: totalConnections
      };
    } catch (error) {
      console.error('Error getting stats:', error);
      return {
        totalVideos: 0,
        totalCollections: 0,
        aiInsights: 0,
        connections: 0
      };
    }
  }

  async exportAllData() {
    try {
      await this.ensureDatabaseReady();
      
      const videos = await this.getVideos();
      const collections = await this.getCollections();
      const settings = await chrome.storage.sync.get(null);

      return {
        version: '1.0',
        exportDate: new Date().toISOString(),
        videos,
        collections,
        settings
      };
    } catch (error) {
      console.error('Error exporting data:', error);
      throw error;
    }
  }

  async importAllData(data) {
    try {
      await this.ensureDatabaseReady();

      if (!data || !data.version) {
        throw new Error('Invalid import data format');
      }

      // Import videos
      if (data.videos && Array.isArray(data.videos)) {
        const tx = this.db.transaction(['videos'], 'readwrite');
        const store = tx.objectStore('videos');
        
        for (const video of data.videos) {
          await store.put(video);
        }
        
        await tx.complete;
        console.log(`Imported ${data.videos.length} videos`);
      }

      // Import collections
      if (data.collections && Array.isArray(data.collections)) {
        const tx = this.db.transaction(['collections'], 'readwrite');
        const store = tx.objectStore('collections');
        
        for (const collection of data.collections) {
          await store.put(collection);
        }
        
        await tx.complete;
        console.log(`Imported ${data.collections.length} collections`);
      }

      // Import settings
      if (data.settings) {
        await chrome.storage.sync.set(data.settings);
        console.log('Imported settings');
      }

      return true;
    } catch (error) {
      console.error('Error importing data:', error);
      throw error;
    }
  }

  async clearCacheData() {
    try {
      // Clear any cached AI responses
      await chrome.storage.local.remove(['aiCache', 'ollamaCache']);
      console.log('Cache cleared');
      return true;
    } catch (error) {
      console.error('Error clearing cache:', error);
      throw error;
    }
  }
}

// Initialize background service
new YouTubeCollectionsBackground();