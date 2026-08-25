// background.js - Service Worker for Chrome Extension
// Vanilla JavaScript - integrates ALL converted TypeScript backend services

// Static imports (allowed in module-type service workers)
import { VideoEntryRepository } from './models/VideoEntryRepository.js';
import { CollectionRepository } from './models/CollectionRepository.js';
import { CategoryRepository } from './models/CategoryRepository.js';
import { TagRepository } from './models/TagRepository.js';
import { StudyRepository } from './models/StudyRepository.js';
import { AIStatusManager } from './lib/AIStatusManager.js';
// import { AICoordinator } from './services/AICoordinator.js';
import { SaveWorkflowLogger } from './lib/SaveWorkflowLogger.js';
import { SaveDataValidator } from './lib/SaveDataValidator.js';
import { PreviewDataTransformer } from './lib/PreviewDataTransformer.js';
import { EmbeddingService } from './services/EmbeddingService.js';
import { EmbeddingStore } from './services/EmbeddingStore.js';
import { SemanticChunker } from './services/SemanticChunker.js';
import { TranscriptChunkRepository } from './models/TranscriptChunkRepository.js';
import PipelineOrchestrator from './services/PipelineOrchestrator.js';
import { Summarizer } from './services/Summarizer.js';
import { PromptTemplates } from './services/PromptTemplates.js';
import { AIClient } from './services/AIClient.js';
import { RAGService } from './services/RAGService.js';
import { ConnectionDiscovery } from './services/ConnectionDiscovery.js';

/**
 * Session-only embedding cache for performance optimization
 * Cleared on Service Worker restart
 * 
 * Architecture Note (Phase 7 - Semantic Search Foundation):
 * - Cache key: videoEntryId (string)
 * - Cache value: Float32Array[768] embedding
 * - Population: On first database read in EmbeddingStore.findSimilar()
 * - Eviction: Automatic on Service Worker restart (session-only)
 * - Memory: ~3MB for 1000 videos (768 * 4 bytes * 1000)
 * - Performance: Reduces search time from ~50-100ms to ~10-20ms on cached queries
 */
const embeddingCache = new Map(); // videoEntryId -> Float32Array

/**
 * Get embeddings from cache or database (cache-first strategy)
 * Used by EmbeddingStore.findSimilar() for performance optimization
 * 
 * @param {Array<string>} videoIds - Video IDs to load embeddings for
 * @returns {Promise<Map<string, Float32Array>>} Map of videoId -> embedding
 * 
 * @example
 * const embeddings = await getEmbeddingsWithCache(['video1', 'video2']);
 * for (const [id, embedding] of embeddings) {
 *   console.log(`Video ${id}: ${embedding.length} dimensions`);
 * }
 */
export async function getEmbeddingsWithCache(videoIds) {
  const result = new Map();
  const toLoad = [];
  
  // Check cache first
  for (const id of videoIds) {
    if (embeddingCache.has(id)) {
      result.set(id, embeddingCache.get(id));
    } else {
      toLoad.push(id);
    }
  }
  
  // Load missing embeddings from database
  if (toLoad.length > 0) {
    try {
      const repository = new VideoEntryRepository();
      const videos = await repository.getAll();
      
      for (const video of videos) {
        if (toLoad.includes(video.videoEntryId) && video.chunkEmbeddings) {
          // Populate cache with chunk embeddings
          const cacheData = {
            chunkEmbeddings: video.chunkEmbeddings,
            chunkTexts: video.chunkTexts
          };
          embeddingCache.set(video.videoEntryId, cacheData);
          result.set(video.videoEntryId, cacheData);
        }
      }
      
      if (toLoad.length > 0) {
        console.log(`📦 Cached ${result.size - (videoIds.length - toLoad.length)} embeddings from database (cache size: ${embeddingCache.size})`);
      }
    } catch (error) {
      console.error('❌ Failed to load embeddings from database:', error);
    }
  }
  
  return result;
}

/**
 * Clear embedding cache (for testing or manual cache invalidation)
 * Normally cleared automatically on Service Worker restart
 */
export function clearEmbeddingCache() {
  const size = embeddingCache.size;
  embeddingCache.clear();
  console.log(`🧹 Cleared embedding cache (${size} entries)`);
}

/**
 * Get embedding cache statistics
 * @returns {{size: number, memoryEstimateMB: number}}
 */
export function getEmbeddingCacheStats() {
  const size = embeddingCache.size;
  const memoryEstimateMB = (size * 768 * 4) / (1024 * 1024); // Float32Array is 4 bytes per element
  return { size, memoryEstimateMB };
}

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
    this.transcriptChunkRepo = null;
    this.embeddingService = null;
    // Note: SemanticChunker uses only static methods, no instance needed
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
    console.log('🎯 YouTube Collections loaded');
    
    // Set up message listeners FIRST
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse)
        .then(() => {})
        .catch(error => {
          console.error('❌ Message handler error:', error.message);
          try {
            sendResponse({ success: false, error: error.message });
          } catch (e) {}
        });
      
      return true;
    });
    
    // Initialize repositories
    await this.initializeRepositories();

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
      
      // Initialize database schema first
      await this.initializeDatabase();
      
      // Create repository instances
      this.videoRepo = new VideoEntryRepository();
      this.collectionRepo = new CollectionRepository();
      this.categoryRepo = new CategoryRepository();
      this.tagRepo = new TagRepository();
      this.transcriptChunkRepo = new TranscriptChunkRepository();
      
      // Initialize Phase 008 services for multi-level embeddings
      this.embeddingService = EmbeddingService;
      // Note: SemanticChunker uses only static methods, no instance needed
      
      // Initialize Pipeline Orchestrator (Phase 9)
      this.studyRepo = new StudyRepository();
      this.aiClient = new AIClient();
      this.ragService = new RAGService();
      this.connectionDiscovery = new ConnectionDiscovery();
      this.embeddingStore = new EmbeddingStore({ embeddingService: this.embeddingService });
      
      // Initialize Summarizer and PromptTemplates for extensive AI processing
      this.summarizer = new Summarizer();
      this.promptTemplates = new PromptTemplates();

      this.pipelineOrchestrator = new PipelineOrchestrator({
        embeddingStore: this.embeddingStore,
        videoEntryRepo: this.videoRepo,
        studyRepo: this.studyRepo,
        collectionRepo: this.collectionRepo,
        connectionDiscovery: this.connectionDiscovery,
        aiClient: this.aiClient,
        ragService: this.ragService,
        embeddingService: this.embeddingService,
        transcriptChunkRepo: this.transcriptChunkRepo
      });
      
      console.log('✅ Services initialized: EmbeddingService, PipelineOrchestrator');
      
    } catch (error) {
      console.error('❌ Repository initialization failed:', error);
      this.videoRepo = null;
      this.collectionRepo = null;
      this.categoryRepo = null;
      this.tagRepo = null;
      this.transcriptChunkRepo = null;
      this.embeddingService = null;
    }
  }

  /**
   * Initialize database schema
   * Creates all required object stores if they don't exist
   * Handles upgrades and ensures schema consistency
   */
  async initializeDatabase() {
    return new Promise((resolve, reject) => {
      const dbName = 'YouTubeCollections';
      const version = 9; // Phase 8: Added optimization indexes (v9)
      
      const request = indexedDB.open(dbName, version);
      
      request.onerror = () => {
        console.error('❌ Database initialization failed:', request.error);
        reject(request.error);
      };
      
      request.onsuccess = () => {
        console.log('✅ Database initialized successfully');
        request.result.close();
        resolve();
      };
      
      request.onupgradeneeded = (event) => {
        console.log('🔧 Database schema upgrade needed:', event.oldVersion, '→', event.newVersion);
        const db = event.target.result;
        const oldVersion = event.oldVersion;
        const newVersion = event.newVersion;
        const transaction = event.target.transaction;
        
        // Create videoEntries store
        if (!db.objectStoreNames.contains('videoEntries')) {
          const store = db.createObjectStore('videoEntries', { keyPath: 'videoEntryId' });
          store.createIndex('byYoutubeId', 'youtubeId', { unique: true });
          store.createIndex('byUpdatedAt', 'updatedAt');
          store.createIndex('byWatchStatus', 'watchStatus');
          store.createIndex('byCollection', 'collections', { multiEntry: true });
          store.createIndex('byProcessingStatus', 'aiInsights.processingStatus');
          store.createIndex('byBookmark', 'uiMetadata.bookmarked');
          store.createIndex('byLastViewed', 'uiMetadata.lastViewed');
          console.log('✅ VideoEntries store created');
        }
        
        // Create collections store
        if (!db.objectStoreNames.contains('collections')) {
          const store = db.createObjectStore('collections', { keyPath: 'collectionId' });
          store.createIndex('byName', 'name', { unique: true });
          store.createIndex('byUpdatedAt', 'updatedAt');
          store.createIndex('byParentId', 'hierarchy.parentId');
          store.createIndex('byLevel', 'hierarchy.level');
          console.log('✅ Collections store created');
        }
        
        // Create categories store
        if (!db.objectStoreNames.contains('categories')) {
          const store = db.createObjectStore('categories', { keyPath: 'categoryId' });
          store.createIndex('byNormalizedName', 'normalizedName', { unique: true });
          store.createIndex('byUsageCount', 'usageCount');
          store.createIndex('byCreatedAt', 'createdAt');
          store.createIndex('byCreatedBy', 'createdBy');
          console.log('✅ Categories store created');
        }
        
        // Create tags store
        if (!db.objectStoreNames.contains('tags')) {
          const store = db.createObjectStore('tags', { keyPath: 'tagId' });
          store.createIndex('byNormalizedName', 'normalizedName', { unique: true });
          store.createIndex('byUsageCount', 'usageCount');
          store.createIndex('byLastUsed', 'lastUsed');
          store.createIndex('byCreatedBy', 'createdBy');
          console.log('✅ Tags store created');
        }
        
        // Create userQueries store
        if (!db.objectStoreNames.contains('userQueries')) {
          const store = db.createObjectStore('userQueries', { keyPath: 'queryId' });
          store.createIndex('bySession', 'sessionId');
          store.createIndex('byIntent', 'intent');
          store.createIndex('byCreatedAt', 'createdAt');
          console.log('✅ UserQueries store created');
        }
        
        // Create knowledgeConnections store
        if (!db.objectStoreNames.contains('knowledgeConnections')) {
          const store = db.createObjectStore('knowledgeConnections', { keyPath: 'connectionId' });
          store.createIndex('bySource', 'sourceVideoId');
          store.createIndex('byTarget', 'targetVideoId');
          store.createIndex('byStrength', 'relationship.strength');
          store.createIndex('byType', 'connectionType');
          console.log('✅ KnowledgeConnections store created');
        }
        
        // Create uiState store
        if (!db.objectStoreNames.contains('uiState')) {
          const store = db.createObjectStore('uiState', { keyPath: 'userId' });
          store.createIndex('byLastActive', 'lastActive');
          console.log('✅ UIState store created');
        }
        
        // Create preferences store
        if (!db.objectStoreNames.contains('preferences')) {
          db.createObjectStore('preferences', { keyPath: 'id' });
          console.log('✅ Preferences store created');
        }
        
        // Phase 8: Conversational Chat stores
        // v7→v8 migration: Add studies store, ensure all stores exist
        if (oldVersion < 8) {
          console.log(`🔄 Migrating v${oldVersion}→v8: Adding studies store and ensuring all stores...`);
        }
        
        // Ensure all stores exist (idempotent - checks before creating)
        
        if (!db.objectStoreNames.contains('conversations')) {
          const store = db.createObjectStore('conversations', { keyPath: 'sessionId' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('lastMessageAt', 'lastMessageAt', { unique: false });
          console.log('✅ Conversations store created (Phase 8)');
        }
        
        if (!db.objectStoreNames.contains('messages')) {
          const store = db.createObjectStore('messages', { keyPath: 'messageId' });
          store.createIndex('sessionId', 'sessionId', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
          store.createIndex('senderType', 'senderType', { unique: false });
          console.log('✅ Messages store created (Phase 8)');
        }
        
        if (!db.objectStoreNames.contains('transcriptChunks')) {
          const store = db.createObjectStore('transcriptChunks', { keyPath: ['videoId', 'chunkNumber'] });
          store.createIndex('videoId', 'videoId', { unique: false });
          store.createIndex('extractionDate', 'extractionDate', { unique: false });
          console.log('✅ TranscriptChunks store created (Phase 8)');
        }
        
        // Create studies store (Phase 8)
        if (!db.objectStoreNames.contains('studies')) {
          const store = db.createObjectStore('studies', { keyPath: 'studyId' });
          store.createIndex('title', 'title', { unique: false });
          store.createIndex('createdDate', 'createdDate', { unique: false });
          store.createIndex('lastModified', 'lastModified', { unique: false });
          console.log('✅ Studies store created (Phase 8)');
        }

        // Phase 8: Optimization Indexes (v9)
        if (oldVersion < 9) {
          console.log('🔄 Migrating to v9: Adding optimization indexes...');
          
          if (transaction) {
            const store = transaction.objectStore('videoEntries');
            
            if (!store.indexNames.contains('byTitle')) {
              store.createIndex('byTitle', 'title');
              console.log('✅ Created byTitle index');
            }
            
            if (!store.indexNames.contains('byCreatedAt')) {
              store.createIndex('byCreatedAt', 'createdAt');
              console.log('✅ Created byCreatedAt index');
            }
            
            if (!store.indexNames.contains('byTags')) {
              store.createIndex('byTags', 'tags', { multiEntry: true });
              console.log('✅ Created byTags index');
            }
          } else {
            console.warn('⚠️ Cannot add indexes: transaction missing');
          }
          
          console.log('✅ Migration to v9 complete!');
        }
        
        console.log('✅ Database schema setup complete');
      };
    });
  }

  // OLD DATABASE METHODS REMOVED - NOW USING REPOSITORIES ONLY
  // Removed: initDatabase(), openIndexedDB(), deleteDatabase(), ensureDatabaseReady()
  // Removed: getAllFromStore(), getFromStore(), putInStore()
  // All data access now goes through VideoEntryRepository, CollectionRepository, etc.

  async handleMessage(message, sender, sendResponse) {
    try {
      const action = message?.kind || message?.action;

      if (!action) {
        sendResponse({ success: false, error: 'Message must include kind or action' });
        return;
      }

      switch (action) {
        case 'save-video':
          const saveResult = await this.saveVideo(message.payload);
          if (saveResult.success) {
            sendResponse({ success: true, video: saveResult.entry });
          } else {
            sendResponse({ success: false, error: saveResult.errors?.join(', ') || 'Save failed' });
          }
          break;

        case 'update-video': {
          // Update existing video entry
          const { videoEntryId, updates } = message.payload;
          
          if (!videoEntryId) {
            throw new Error('Missing videoEntryId for update-video');
          }

          console.log(`🔄 Updating video entry: ${videoEntryId}`);
          
          try {
            // Use VideoEntryRepository to update the entry
            const updatedVideo = await this.videoRepo.update(videoEntryId, {
              ...updates.metadata,
              aiInsights: updates.aiInsights,
              userInputs: updates.userInputs,
              collections: updates.userInputs?.collections || [],
              lastModified: new Date().toISOString()
            });

            console.log(`✅ Video updated successfully:`, updatedVideo.title);

            sendResponse({ 
              success: true, 
              video: updatedVideo 
            });
          } catch (error) {
            console.error(`❌ Failed to update video:`, error);
            sendResponse({
              success: false,
              error: error.message
            });
          }
          break;
        }

        case 'create-collection':
          const collection = await this.createCollection(message.payload);
          sendResponse({ success: true, collection });
          break;

        case 'get-collections':
          const collections = await this.getCollections();
          const collectionsResponse = {
            success: true,
            collections: JSON.parse(JSON.stringify(collections))
          };
          sendResponse(collectionsResponse)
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

        case 'get-video-details': {
          const videoId = message.payload?.videoId;
          if (!videoId) {
            throw new Error('Missing videoId for get-video-details');
          }
          
          // Use repository to find video by ID (handles both UUID and YouTube ID if needed)
          // Try UUID first
          let videoDetails = await this.videoRepo.findById(videoId);
          
          // If not found, try by YouTube ID
          if (!videoDetails) {
            videoDetails = await this.videoRepo.findByYoutubeId(videoId);
          }
          
          if (videoDetails) {
            sendResponse({ 
              success: true, 
              video: JSON.parse(JSON.stringify(videoDetails)) 
            });
          } else {
            sendResponse({ success: false, error: 'Video not found' });
          }
          break;
        }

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
          const userContext = message.payload?.userContext || {};
          
          if (!videoMetadata) {
            throw new Error('Missing videoMetadata for generate-preview-insights');
          }

          const processingId = `preview-${videoMetadata.youtubeId}-${Date.now()}`;
          
          // Helper to send progress updates
          const sendProgress = (message) => {
            chrome.runtime.sendMessage({
              kind: 'ai-progress',
              payload: { message }
            }).catch(() => {}); // Ignore errors if sidepanel closed
          };

          // Check if Ollama is available
          try {
             sendProgress('Checking AI availability...');
             const availableModels = await this.getOllamaModels();
             if (!availableModels || availableModels.length === 0) {
                throw new Error('Ollama not connected or no models available');
             }
             
             // 1. Enrich metadata with transcript if missing
             let transcript = videoMetadata.transcript;
             if (!transcript) {
               console.log('📝 Transcript missing in metadata, attempting to fetch from tab...');
               sendProgress('Fetching video transcript...');
               transcript = await this._fetchTranscriptFromTab(videoMetadata.youtubeId);
               if (transcript) {
                 console.log(`✅ Fetched transcript with ${transcript.length} segments`);
                 videoMetadata.transcript = transcript;
                 sendProgress(`Transcript fetched (${transcript.length} segments)...`);
               } else {
                 console.log('⚠️ Could not fetch transcript, proceeding with description only');
                 sendProgress('Transcript unavailable, using description...');
               }
             }

             // 2. Generate Summary using Summarizer (Extensive Implementation)
             console.log('🧠 Generating extensive summary...');
             sendProgress('Generating smart summary...');
             const summaryResult = await this.summarizer.generateSummary(videoMetadata);
             const summary = summaryResult.summary;
             console.log('✅ Summary generated');

             // 3. Generate Category using PromptTemplates
             console.log('🏷️ Generating category...');
             sendProgress('Analyzing category...');
             // Get existing categories for context
             const existingCategories = await this.categoryRepo.getAll();
             const categoryNames = existingCategories.map(c => c.name);
             
             const categoryPrompt = this.promptTemplates.generateCategoryPrompt(videoMetadata, {
               summary: summary,
               existingCategories: categoryNames
             });
             
             const categoryResponse = await this.aiClient.generate(this.summarizer.model, categoryPrompt, {
               temperature: 0.3
             });
             
             const suggestedCategoryName = this.promptTemplates.parseCategoryResponse(categoryResponse.content);
             console.log(`✅ Category suggested: ${suggestedCategoryName}`);

             // 4. Generate Tags using PromptTemplates
             console.log('🏷️ Generating tags...');
             sendProgress('Generating relevant tags...');
             // Get existing tags for context
             const existingTags = await this.tagRepo.getAll();
             const tagNames = existingTags.map(t => t.name);
             
             const tagsPrompt = this.promptTemplates.generateTagsPrompt(videoMetadata, {
               summary: summary,
               category: suggestedCategoryName,
               existingTags: tagNames,
               userTags: userContext.naturalInput ? [] : [], // Could extract from natural input
               maxTags: 8
             });
             
             const tagsResponse = await this.aiClient.generate(this.summarizer.model, tagsPrompt, {
               temperature: 0.5
             });
             
             const suggestedTagNames = this.promptTemplates.parseTagsResponse(tagsResponse.content);
             console.log(`✅ Tags suggested: ${suggestedTagNames.join(', ')}`);

             const insights = {
                summary: summary,
                suggestedCategory: null, // ID is unknown, pass name to be handled by UI
                suggestedCategoryName: suggestedCategoryName,
                generatedTags: [], // IDs are unknown
                suggestedTagNames: suggestedTagNames,
                confidence: summaryResult.summaryConfidence || 0.8,
                processingStatus: 'complete',
                ollamaModel: this.summarizer.model,
                metadata: summaryResult.metadata
              };

              sendResponse({ 
                success: true, 
                insights,
                processingId,
                transcript: transcript // Return transcript so UI can store it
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
            /*
            if (!this.aiCoordinator) {
              this.aiCoordinator = new AICoordinator();
            }
            */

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

            /*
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
            */
            throw new Error("AICoordinator archived. AI field generation unavailable.");
            
            /*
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
            */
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

        case 'get-provider-profile': {
          const { getActiveProfile } = await import('./services/ProviderProfile.js');
          sendResponse({ success: true, profile: await getActiveProfile() });
          break;
        }

        case 'save-provider-profile': {
          const { saveActiveProfile } = await import('./services/ProviderProfile.js');
          try {
            const profile = await saveActiveProfile(message.payload || {});
            // Ensure host permission for the origin before probing (FR-6).
            // Localhost origins are always allowed by Chrome; remote origins
            // require optional_host_permissions + a user-gesture-initiated request.
            try {
              if (chrome?.permissions?.request && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(profile.baseUrl)) {
                const originPattern = new URL(profile.baseUrl).origin + '/*';
                const granted = await chrome.permissions.request({ origins: [originPattern] });
                if (!granted) throw new Error('Host permission denied for ' + originPattern);
              }
            } catch (permError) {
              sendResponse({ success: false, error: permError.message });
              break;
            }
            // Reachability probe (non-fatal: save stands even if unreachable)
            let reachable = false;
            try {
              const { AIClient } = await import('./services/AIClient.js');
              reachable = await new AIClient({ profile }).isAvailable();
            } catch (_) { reachable = false; }
            sendResponse({ success: true, profile, reachable });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

        case 'list-provider-models': {
          try {
            const { AIClient } = await import('./services/AIClient.js');
            const { baseUrl, apiKey } = message.payload || {};
            if (!baseUrl) throw new Error('Base URL required');
            // Same permission gate as save (FR-6)
            if (chrome?.permissions?.request && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(baseUrl)) {
              const originPattern = new URL(baseUrl).origin + '/*';
              await chrome.permissions.request({ origins: [originPattern] });
            }
            const client = new AIClient({
              profile: { preset: 'custom', baseUrl, apiKey: apiKey || '', model: '', embedModel: '' }
            });
            const { models } = await client.listModels();
            sendResponse({ success: true, models });
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
          break;
        }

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
          const videoRepo = new VideoEntryRepository();
          await videoRepo.delete(message.payload.videoId);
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
              console.log('✅ Direct test successful:', result.content.substring(0, 100));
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

        case 'execute-chat':
          // Handle chat execution via PipelineOrchestrator
          if (!this.pipelineOrchestrator) {
            throw new Error('PipelineOrchestrator not initialized');
          }
          
          const { message: userMessage, context } = message.payload;
          
          // Execute chat with streaming callback
          const chatResult = await this.pipelineOrchestrator.executeChat(
            userMessage, 
            context,
            (chunk) => {
              // Stream chunk back to sidepanel
              chrome.runtime.sendMessage({
                kind: 'chat-stream-chunk',
                payload: { chunk }
              }).catch(() => {}); // Ignore if sidepanel closed
            }
          );
          
          sendResponse({ success: true, result: chatResult });
          break;

        case 'execute-agent-command':
          // Handle agent command via PipelineOrchestrator
          if (!this.pipelineOrchestrator) {
            throw new Error('PipelineOrchestrator not initialized');
          }
          
          const { command } = message.payload;
          
          // Execute agent command with progress callback
          const agentResult = await this.pipelineOrchestrator.executeAgent(
            command,
            (progress) => {
              // Send progress update back to sidepanel
              chrome.runtime.sendMessage({
                kind: 'agent-progress',
                payload: progress
              }).catch(() => {}); // Ignore if sidepanel closed
            }
          );
          
          sendResponse({ success: true, result: agentResult });
          break;

        case 'save-study':
          // Handle saving study (e.g. from Agent Mode result)
          if (!this.pipelineOrchestrator) {
            throw new Error('PipelineOrchestrator not initialized');
          }
          
          const studyResult = await this.pipelineOrchestrator.saveStudy(message.payload);
          sendResponse(studyResult);
          break;

        case 'check-ollama-status':
          // Check Ollama availability and return status
          const ollamaStatus = this.aiStatusManager ? this.aiStatusManager.getSnapshot() : null;
          sendResponse({ 
            success: true, 
            status: ollamaStatus,
            connected: ollamaStatus?.ollama?.connected ?? false
          });
          break;

        case 'extraction-priority-1-complete':
        case 'extraction-priority-2-complete':
        case 'extraction-priority-3-complete':
          // These are informational messages from content script
          // No action needed, just acknowledge
          sendResponse({ success: true });
          break;

        case 'check-video-saved':
          const { videoId } = message.payload;
          if (!videoId) {
            sendResponse({ success: false, error: 'Missing videoId' });
            return;
          }
          
          try {
            const existingEntry = await this.videoRepo.findByYoutubeId(videoId);
            sendResponse({ 
              success: true, 
              saved: !!existingEntry,
              entryId: existingEntry ? existingEntry.videoEntryId : null
            });
          } catch (error) {
            console.error('Error checking video saved status:', error);
            sendResponse({ success: false, error: error.message });
          }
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
        console.error('🔍 VALIDATION ERRORS:', inputValidation.errors);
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
      
      // 7. Save transcript chunks with embeddings (depth 3 search)
      if (transformed.transcript) {
        console.log('📝 Starting transcript chunk processing...');
        try {
          await this.saveTranscriptChunks(entry.videoEntryId, transformed.transcript);
          console.log('✅ Transcript chunk processing complete');
        } catch (err) {
          console.error('❌ Transcript chunk saving failed:', err);
          console.error('Stack trace:', err.stack);
          saveLogger.error('❌', 'Transcript chunk saving failed', err.message);
          // Don't throw - video is already saved, chunks are optional for now
        }
      } else {
        console.log('⚠️ No transcript data available for chunk processing');
      }
      
      // 8. Generate multi-level embeddings (Phase 008 - Agentic Knowledge Synthesis)
      // This runs ALWAYS, regardless of AI insights status
      if (transformed.aiInsights?.summary) {
        console.log('📊 Generating multi-level embeddings (summary → sections → chunks)...');
        try {
          // Get transcript chunks if available
          const transcriptChunks = await this.transcriptChunkRepo.getChunksByVideoId(entry.videoEntryId);
          
          // Chunk the summary into sections
          console.log('🔪 Chunking summary into sections...');
          const sections = await SemanticChunker.chunkSummary(
            transformed.aiInsights.summary, 
            entry.chapters || []
          );
          console.log(`✅ Generated ${sections.length} sections from summary`);
          
          // Generate multi-level embeddings
          console.log('🧠 Generating embeddings for all levels...');
          const embeddings = await EmbeddingService.generateMultiLevelEmbeddings({
            summary: transformed.aiInsights.summary,
            sections: sections,
            transcriptChunks: transcriptChunks
          });
          console.log(`✅ Generated embeddings: ${embeddings.sectionEmbeddings.length} sections, ${embeddings.chunkEmbeddings.length} chunks`);
          
          // Attach embeddings to sections
          const sectionsWithEmbeddings = sections.map((section, i) => ({
            ...section,
            embedding: embeddings.sectionEmbeddings[i]
          }));
          
          // Update video entry with sections (including embeddings)
          await this.videoRepo.update(entry.videoEntryId, {
            sections: sectionsWithEmbeddings
          });
          console.log('✅ Sections saved to video entry');
          
          // Update transcript chunks with embeddings (if not already done in saveTranscriptChunks)
          if (transcriptChunks.length > 0 && embeddings.chunkEmbeddings.length > 0) {
            for (let i = 0; i < transcriptChunks.length; i++) {
              const chunk = transcriptChunks[i];
              const chunkEmbedding = embeddings.chunkEmbeddings[i];
              if (chunkEmbedding && !chunk.embedding) { // Only update if not already embedded
                await this.transcriptChunkRepo.updateEmbedding(chunk.videoId, chunk.chunkNumber, chunkEmbedding);
              }
            }
            console.log('✅ Chunk embeddings updated');
          }

          console.log('✨ Multi-level embeddings generated and stored successfully');
        } catch (embeddingError) {
          console.error('❌ Error generating multi-level embeddings:', embeddingError);
          console.error('Stack trace:', embeddingError.stack);
          console.error('Service state:', {
            embeddingService: !!this.embeddingService,
            transcriptChunkRepo: !!this.transcriptChunkRepo,
            semanticChunkerAvailable: typeof SemanticChunker !== 'undefined'
          });
          saveLogger.error('❌', 'Multi-level embedding generation failed', embeddingError.message);
          // Don't throw - video is already saved, embeddings are enhancement
        }
      } else {
        console.log('⚠️ No AI summary available, skipping multi-level embeddings');
      }
      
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

  /**
   * Save transcript chunks with embeddings for depth 3 semantic search
   * Chunks the transcript, generates embeddings, and saves to transcriptChunks store
   * 
   * @param {string} videoEntryId - Video entry ID
   * @param {Array|string} transcript - Transcript data (array of segments or text)
   */
  async saveTranscriptChunks(videoEntryId, transcript) {
    try {
      console.log(`📝 Saving transcript chunks for video ${videoEntryId}...`);
      
      // Check if chunks already exist for this video to prevent duplicates
      const existingChunks = await this.transcriptChunkRepo.getChunksByVideoId(videoEntryId);
      if (existingChunks && existingChunks.length > 0) {
        console.log(`⚠️ Transcript chunks already exist for video ${videoEntryId} (${existingChunks.length} chunks), skipping...`);
        return;
      }
      
      // Extract transcript segments with timestamps
      let transcriptSegments = [];
      if (Array.isArray(transcript)) {
        transcriptSegments = transcript.map(seg => ({
          text: seg.text || seg,
          start: seg.start || 0,
          duration: seg.duration || 0
        }));
      } else if (typeof transcript === 'string') {
        // Plain string without timestamps
        transcriptSegments = [{ text: transcript, start: 0, duration: 0 }];
      } else {
        console.warn('⚠️ Invalid transcript format, skipping chunk saving');
        return;
      }

      const transcriptText = transcriptSegments.map(seg => seg.text).join(' ');
      
      if (!transcriptText || transcriptText.length < 100) {
        console.log('⚠️ Transcript too short, skipping chunk saving');
        return;
      }

      // Chunk the transcript (500-1000 chars per chunk for optimal embedding)
      const chunkSize = 800;
      const chunks = [];
      let currentChunk = { text: '', segments: [], chunkNumber: 0 };
      let chunkNumber = 0;
      
      // Group segments into chunks by character count
      for (const segment of transcriptSegments) {
        const segmentText = segment.text;
        
        // If adding this segment would exceed chunk size, finalize current chunk
        if (currentChunk.text.length > 0 && currentChunk.text.length + segmentText.length > chunkSize) {
          chunks.push({
            chunkNumber: chunkNumber++,
            text: currentChunk.text.trim(),
            startTimestamp: currentChunk.segments[0]?.start || 0,
            endTimestamp: (currentChunk.segments[currentChunk.segments.length - 1]?.start || 0) + 
                         (currentChunk.segments[currentChunk.segments.length - 1]?.duration || 0.1)
          });
          currentChunk = { text: segmentText, segments: [segment], chunkNumber };
        } else {
          currentChunk.text += (currentChunk.text ? ' ' : '') + segmentText;
          currentChunk.segments.push(segment);
        }
      }
      
      // Add final chunk
      if (currentChunk.text.trim()) {
        chunks.push({
          chunkNumber: chunkNumber++,
          text: currentChunk.text.trim(),
          startTimestamp: currentChunk.segments[0]?.start || 0,
          endTimestamp: (currentChunk.segments[currentChunk.segments.length - 1]?.start || 0) + 
                       (currentChunk.segments[currentChunk.segments.length - 1]?.duration || 0.1)
        });
      }

      // Generate embeddings for each chunk using static method
      const embeddedChunks = [];
      
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        
        try {
          // Generate embedding for this chunk using static method
          const embedding = await EmbeddingService.generateEmbedding(chunk.text);
          
          embeddedChunks.push({
            videoId: videoEntryId,
            chunkNumber: chunk.chunkNumber,
            transcriptText: chunk.text,
            startTimestamp: chunk.startTimestamp,
            endTimestamp: chunk.endTimestamp,
            embedding: embedding,
            extractionDate: Date.now(),
            language: 'en' // TODO: Detect language
          });
        } catch (error) {
          console.error(`❌ Chunk ${i} embedding failed:`, error.message);
        }
      }

      console.log(`✅ Generated ${embeddedChunks.length}/${chunks.length} transcript chunk embeddings`);

      // Save chunks to database
      let savedCount = 0;
      for (const chunk of embeddedChunks) {
        try {
          await this.transcriptChunkRepo.saveChunk(chunk);
          savedCount++;
        } catch (error) {
          console.error(`❌ Chunk ${chunk.chunkNumber} save failed:`, error.message);
        }
      }

      if (savedCount > 0) {
        console.log(`✅ Saved ${savedCount} transcript chunks`);
      }

    } catch (error) {
      console.error('❌ Error saving transcript chunks:', error);
      throw error;
    }
  }

  // OLD DATABASE HELPER METHODS REMOVED
  // Removed: getAllFromStore(), getFromStore(), putInStore()
  // All data access now through repositories

  async getVideos(collectionId = null) {
    try {
      // ALWAYS use repository - no fallback to direct DB access
      if (!this.videoRepo) {
        // Wait for repositories to finish initializing (with timeout)
        if (this.repositoryInitPromise) {
          try {
            await Promise.race([
              this.repositoryInitPromise,
              new Promise((_, reject) => setTimeout(() => reject(new Error('Repository init timeout')), 5000))
            ]);
          } catch (error) {
            console.error('❌ Repository initialization failed:', error);
            throw new Error('VideoEntryRepository not initialized. Please reload the extension.');
          }
        }
        
        if (!this.videoRepo) {
          throw new Error('VideoEntryRepository not initialized. Please wait for extension to fully load.');
        }
      }

      console.log('📹 Getting videos using VideoEntryRepository...');

      // Use repository ONLY - it handles enrichment internally
      let videos = await this.videoRepo.getAll();
      
      // Filter by collection if specified (v3 schema uses collections array)
      if (collectionId) {
        videos = videos.filter(video => 
          video.collections && video.collections.includes(collectionId)
        );
        console.log(`✅ Filtered to ${videos.length} videos in collection ${collectionId}`);
      } else {
        console.log(`✅ Loaded ${videos.length} total videos from repository`);
      }
      
      return videos;
    } catch (error) {
      console.error('Error getting videos:', error);
      throw error; // Don't silently return empty array - force caller to handle error
    }
  }

  /**
   * Helper to save AI insights to video entry
   * @private
   */
  async _saveInsightsToVideo(videoId, insights) {
    if (!this.videoRepo || !videoId) {
      console.warn('⚠️ Cannot save insights: missing repo or videoId');
      return;
    }
    
    try {
      await this.videoRepo.update(videoId, {
        aiInsights: {
          summary: insights.summary,
          summaryGeneratedAt: insights.generatedAt,
          ollamaModel: insights.model,
          processingStatus: 'complete',
          lastProcessed: new Date().toISOString()
        }
      });
      console.log('✨ AI insights saved for video:', videoId);
    } catch (err) {
      console.warn('⚠️ Could not update video entry with insights (might be a test video):', err.message);
    }
  }

  async processVideoWithAI(videoEntry, context = {}) {
    const videoId = videoEntry?.videoEntryId || videoEntry?.id;
    const processingId = context.processingId || `video-${videoId || Date.now()}`;
    const triggerSource = context.trigger || 'manual';
    const startTime = Date.now();

    this.activeProcessing.set(processingId, { videoEntryId: videoId });

    try {
      console.log('🤖 Processing video with AI...');

      this.aiStatusManager?.handleProcessingUpdate({
        processingId,
        status: 'processing',
        progress: 5,
        stage: 'initializing',
        videoEntryId: videoId,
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
        console.log('🎉 Ollama response received, length:', result.content?.length || 0);
        
        const insights = {
          videoId: videoId,
          summary: result.content,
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

        await this._saveInsightsToVideo(videoId, insights);
        console.log('✨ AI insights saved for:', videoEntry.title);
        console.log('📊 Summary preview:', result.content.substring(0, 150) + '...');

        // Generate multi-level embeddings after summary is saved
        try {
          this.aiStatusManager?.handleProcessingUpdate({
            processingId,
            status: 'processing',
            progress: 90,
            currentTask: 'generateEmbeddings',
            message: 'Generating semantic embeddings...'
          });

          // Get transcript chunks if available
          const transcriptChunks = await this.transcriptChunkRepo.getChunksByVideoId(videoEntry.videoEntryId);
          
          // Chunk the summary into sections
          const sections = await SemanticChunker.chunkSummary(
            insights.summary,
            videoEntry.chapters || []
          );
          
          // Generate multi-level embeddings
          const embeddings = await EmbeddingService.generateMultiLevelEmbeddings({
            summary: insights.summary,
            sections: sections,
            transcriptChunks: transcriptChunks
          });
          
          // Attach embeddings to sections
          const sectionsWithEmbeddings = sections.map((section, i) => ({
            ...section,
            embedding: embeddings.sectionEmbeddings[i]
          }));
          
          // Update video entry with sections
          await this.videoRepo.update(videoEntry.videoEntryId, {
            sections: sectionsWithEmbeddings
          });
          
          // Update transcript chunks with embeddings
          if (transcriptChunks.length > 0 && embeddings.chunkEmbeddings.length > 0) {
            for (let i = 0; i < transcriptChunks.length; i++) {
              const chunk = transcriptChunks[i];
              const chunkEmbedding = embeddings.chunkEmbeddings[i];
              if (chunkEmbedding && !chunk.embedding) {
                await this.transcriptChunkRepo.updateEmbedding(chunk.videoId, chunk.chunkNumber, chunkEmbedding);
              }
            }
          }

          console.log('✨ Multi-level embeddings generated and stored');
        } catch (embeddingError) {
          console.error('❌ Error generating embeddings:', embeddingError);
          // Don't fail the entire process for embedding errors
        }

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
        
        // Save insights directly to video entry
        await this._saveInsightsToVideo(videoId, insights);
        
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
                  videoId: videoId,
                  summary: fallbackResult.content,
                  generatedAt: new Date().toISOString(),
                  model: fallbackModel,
                  modelInfo: availableModels.find(m => m.name === fallbackModel),
                  fallbackUsed: true
                };

                await this._saveInsightsToVideo(videoId, insights);
                console.log('✨ AI insights saved with fallback model:', videoEntry.title);

                // Generate multi-level embeddings after summary is saved
                try {
                  this.aiStatusManager?.handleProcessingUpdate({
                    processingId,
                    status: 'processing',
                    progress: 90,
                    currentTask: 'generateEmbeddings',
                    message: 'Generating semantic embeddings...'
                  });

                  // Get transcript chunks if available
                  const transcriptChunks = await this.transcriptChunkRepo.getChunksByVideoId(videoEntry.videoEntryId);
                  
                  // Chunk the summary into sections
                  const sections = await SemanticChunker.chunkSummary(
                    insights.summary,
                    videoEntry.chapters || []
                  );
                  
                  // Generate multi-level embeddings
                  const embeddings = await EmbeddingService.generateMultiLevelEmbeddings({
                    summary: insights.summary,
                    sections: sections,
                    transcriptChunks: transcriptChunks
                  });
                  
                  // Attach embeddings to sections
                  const sectionsWithEmbeddings = sections.map((section, i) => ({
                    ...section,
                    embedding: embeddings.sectionEmbeddings[i]
                  }));
                  
                  // Update video entry with sections
                  await this.videoRepo.update(videoEntry.videoEntryId, {
                    sections: sectionsWithEmbeddings
                  });
                  
                  // Update transcript chunks with embeddings
                  if (transcriptChunks.length > 0 && embeddings.chunkEmbeddings.length > 0) {
                    for (let i = 0; i < transcriptChunks.length; i++) {
                      const chunk = transcriptChunks[i];
                      const chunkEmbedding = embeddings.chunkEmbeddings[i];
                      if (chunkEmbedding && !chunk.embedding) {
                        await this.transcriptChunkRepo.updateEmbedding(chunk.videoId, chunk.chunkNumber, chunkEmbedding);
                      }
                    }
                  }

                  console.log('✨ Multi-level embeddings generated and stored');
                } catch (embeddingError) {
                  console.error('❌ Error generating embeddings:', embeddingError);
                  // Don't fail the entire process for embedding errors
                }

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
                videoId: videoId,
                summary: retryResult.content,
                generatedAt: new Date().toISOString(),
                model: selectedModel,
                modelInfo: availableModels.find(m => m.name === selectedModel),
                simplifiedRequest: true
              };

              await this._saveInsightsToVideo(videoId, insights);
              console.log('✨ AI insights saved with simplified request:', videoEntry.title);

              // Generate multi-level embeddings after summary is saved
              try {
                this.aiStatusManager?.handleProcessingUpdate({
                  processingId,
                  status: 'processing',
                  progress: 90,
                  currentTask: 'generateEmbeddings',
                  message: 'Generating semantic embeddings...'
                });

                // Get transcript chunks if available
                const transcriptChunks = await this.transcriptChunkRepo.getChunksByVideoId(videoEntry.videoEntryId);
                
                // Chunk the summary into sections
                const sections = await SemanticChunker.chunkSummary(
                  insights.summary,
                  videoEntry.chapters || []
                );
                
                // Generate multi-level embeddings
                const embeddings = await EmbeddingService.generateMultiLevelEmbeddings({
                  summary: insights.summary,
                  sections: sections,
                  transcriptChunks: transcriptChunks
                });
                
                // Attach embeddings to sections
                const sectionsWithEmbeddings = sections.map((section, i) => ({
                  ...section,
                  embedding: embeddings.sectionEmbeddings[i]
                }));
                
                // Update video entry with sections
                await this.videoRepo.update(videoEntry.videoEntryId, {
                  sections: sectionsWithEmbeddings
                });
                
                // Update transcript chunks with embeddings
                if (transcriptChunks.length > 0 && embeddings.chunkEmbeddings.length > 0) {
                  for (let i = 0; i < transcriptChunks.length; i++) {
                    const chunk = transcriptChunks[i];
                    const chunkEmbedding = embeddings.chunkEmbeddings[i];
                    if (chunkEmbedding && !chunk.embedding) {
                      await this.transcriptChunkRepo.updateEmbedding(chunk.videoId, chunk.chunkNumber, chunkEmbedding);
                    }
                  }
                }

                console.log('✨ Multi-level embeddings generated and stored');
              } catch (embeddingError) {
                console.error('❌ Error generating embeddings:', embeddingError);
                // Don't fail the entire process for embedding errors
              }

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
                    videoId: videoId,
                    summary: fallbackResult.content,
                    generatedAt: new Date().toISOString(),
                    model: fallbackModel,
                    modelInfo: availableModels.find(m => m.name === fallbackModel),
                    fallbackUsed: true,
                    originalError: '403 Forbidden'
                  };

                  await this._saveInsightsToVideo(videoId, insights);
                  console.log('✨ AI insights saved with fallback for 403:', videoEntry.title);

                  // Generate multi-level embeddings after summary is saved
                  try {
                    this.aiStatusManager?.handleProcessingUpdate({
                      processingId,
                      status: 'processing',
                      progress: 90,
                      currentTask: 'generateEmbeddings',
                      message: 'Generating semantic embeddings...'
                    });

                    // Get transcript chunks if available
                    const transcriptChunks = await this.transcriptChunkRepo.getChunksByVideoId(videoEntry.videoEntryId);
                    
                    // Chunk the summary into sections
                    const sections = await SemanticChunker.chunkSummary(
                      insights.summary,
                      videoEntry.chapters || []
                    );
                    
                    // Generate multi-level embeddings
                    const embeddings = await EmbeddingService.generateMultiLevelEmbeddings({
                      summary: insights.summary,
                      sections: sections,
                      transcriptChunks: transcriptChunks
                    });
                    
                    // Attach embeddings to sections
                    const sectionsWithEmbeddings = sections.map((section, i) => ({
                      ...section,
                      embedding: embeddings.sectionEmbeddings[i]
                    }));
                    
                    // Update video entry with sections
                    await this.videoRepo.update(videoEntry.videoEntryId, {
                      sections: sectionsWithEmbeddings
                    });
                    
                    // Update transcript chunks with embeddings
                    if (transcriptChunks.length > 0 && embeddings.chunkEmbeddings.length > 0) {
                      for (let i = 0; i < transcriptChunks.length; i++) {
                        const chunk = transcriptChunks[i];
                        const chunkEmbedding = embeddings.chunkEmbeddings[i];
                        if (chunkEmbedding && !chunk.embedding) {
                          await this.transcriptChunkRepo.updateEmbedding(chunk.videoId, chunk.chunkNumber, chunkEmbedding);
                        }
                      }
                    }

                    console.log('✨ Multi-level embeddings generated and stored');
                  } catch (embeddingError) {
                    console.error('❌ Error generating embeddings:', embeddingError);
                    // Don't fail the entire process for embedding errors
                  }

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
      const allVideos = await this.videoRepo.getAll();
      const sourceVideo = allVideos.find(v => v.videoEntryId === videoId);
      
      if (!sourceVideo) {
        throw new Error(`Video ${videoId} not found`);
      }

      // Simple similarity matching by tags and channel
      const connections = allVideos
        .filter(v => v.videoEntryId !== videoId)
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
        .slice(0, options.maxSuggestions ||  5);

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
      // ALWAYS use repository - no fallback to direct DB access
      if (!this.collectionRepo) {
        // Wait for repositories to finish initializing (with timeout)
        if (this.repositoryInitPromise) {
          console.log('⏳ Waiting for repository initialization...');
          try {
            await Promise.race([
              this.repositoryInitPromise,
              new Promise((_, reject) => setTimeout(() => reject(new Error('Repository init timeout')), 5000))
            ]);
            console.log('✅ Repository initialization complete');
          } catch (error) {
            console.error('❌ Repository initialization failed:', error);
            throw new Error('CollectionRepository not initialized. Please reload the extension.');
          }
        }
        
        if (!this.collectionRepo) {
          throw new Error('CollectionRepository not initialized. Please wait for extension to fully load.');
        }
      }

      console.log('📁 Getting collections using CollectionRepository...');

      // Use repository ONLY - it handles all logic internally
      let collections = await this.collectionRepo.getAll();

      // Ensure default collections exist
      if (collections.length === 0) {
        console.log('📦 Creating default collections...');
        await this.collectionRepo.ensureDefaultCollections();
        collections = await this.collectionRepo.getAll();
      }

      console.log(`✅ Loaded ${collections.length} collections from repository`);
      return collections;

    } catch (error) {
      console.error('❌ Error getting collections:', error);
      throw error; // Don't silently return empty array - force caller to handle error
    }
  }

  async createCollection(data) {
    try {
      // ALWAYS use repository - no fallback
      if (!this.collectionRepo) {
        throw new Error('CollectionRepository not initialized');
      }

      console.log('➕ Creating collection using CollectionRepository...');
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
      console.log('📺 Video detected:', videoData.title);
      // Just log for now - could be enhanced later
    } catch (error) {
      console.error('❌ Error handling video detection:', error);
    }
  }

  async updateWatchProgress(progressData) {
    try {
      const video = await this.videoRepo.findByYoutubeId(progressData.videoId);
      if (video) {
        await this.videoRepo.update(video.videoEntryId, {
          watchPercent: progressData.progress,
          watchStatus: progressData.progress < 20 ? 'unwatched' : 
                      progressData.progress < 90 ? 'in-progress' : 'watched',
          lastWatchedAt: new Date().toISOString()
        });
      }
    } catch (error) {
      console.error('❌ Watch progress update failed:', error.message);
    }
  }

  async getStatistics() {
    try {
      const videos = await this.videoRepo.getAll();
      const collections = await this.collectionRepo.getAll();
      const insights = []; // Insights not yet in repository pattern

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
      // Use repository to access database
      const db = await this.videoRepo.getDatabase();
      let preferences = await db.get('preferences', 'default');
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
        await db.put('preferences', preferences);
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
      const db = await this.videoRepo.getDatabase();
      await db.put('preferences', updated);
      console.log('✅ Preferences saved');
    } catch (error) {
      console.error('Error saving preferences:', error);
      throw error;
    }
  }

  async exportData(options = {}) {
    try {
      const videos = await this.videoRepo.getAll();
      const collections = await this.collectionRepo.getAll();
      const insights = []; // Insights not yet in repository pattern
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

      const db = await this.videoRepo.getDatabase();

      // Import collections first
      if (data.collections) {
        for (const collection of data.collections) {
          await db.put('collections', collection);
        }
      }

      // Import videos
      if (data.videos) {
        for (const video of data.videos) {
          await db.put('videoEntries', video);
        }
      }

      // Import insights (deprecated store, but handle if present)
      if (data.insights) {
        // Insights are now embedded in videoEntries.
        // If importing old data, we might need to migrate, but for now just ignore or log.
        console.log('⚠️ Skipping standalone insights import (now embedded in videos)');
      }

      // Import preferences
      if (data.preferences) {
        await db.put('preferences', data.preferences);
      }

      console.log('✅ Data imported successfully');
    } catch (error) {
      console.error('Error importing data:', error);
      throw error;
    }
  }

  async deleteVideoFromDB(videoId) {
    try {
      // Use repository for deletion
      if (!this.videoRepo) {
        throw new Error('VideoEntryRepository not initialized');
      }
      
      await this.videoRepo.delete(videoId);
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
      if (!silent) console.log(`✅ Ollama: ${models.length} models available`);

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
    // Keep service worker alive (every 30 seconds)
    chrome.alarms.create('keepAlive', { periodInMinutes: 0.5 });
    
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === 'keepAlive') {
        this.getPreferences().catch(() => {});
      }
    });
    
    // Handle service worker events
    chrome.runtime.onStartup.addListener(() => {
      // Service worker started
    });
    
    chrome.runtime.onInstalled.addListener(() => {
      // Extension installed/updated
    });
    
    // Keep worker alive (silent heartbeat)
    setInterval(() => {}, 25000);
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

  /**
   * Helper to fetch transcript from active tab if missing
   * @private
   */
  async _fetchTranscriptFromTab(videoId) {
    try {
      // Try to find the tab with this video
      const tabs = await chrome.tabs.query({ url: `*://www.youtube.com/watch?v=${videoId}*` });
      
      if (tabs.length > 0) {
        // Prefer active tab if multiple
        const activeTab = tabs.find(t => t.active) || tabs[0];
        return await this._requestTranscriptFromTab(activeTab.id, videoId);
      }
      
      // Fallback: check current active tab even if URL match isn't perfect (e.g. playlist)
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab && activeTab.url.includes(videoId)) {
        return await this._requestTranscriptFromTab(activeTab.id, videoId);
      }
      
      return null;
    } catch (error) {
      console.warn('Failed to fetch transcript from tab:', error);
      return null;
    }
  }

  async _requestTranscriptFromTab(tabId, videoId) {
    try {
      // Use a timeout promise to prevent hanging
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Transcript request timeout')), 5000)
      );
      
      const requestPromise = new Promise((resolve) => {
        chrome.tabs.sendMessage(tabId, { 
          kind: 'extract-transcript',
          payload: { videoId }
        }, (response) => {
          if (chrome.runtime.lastError) {
            console.warn('Tab message error:', chrome.runtime.lastError);
            resolve({ error: chrome.runtime.lastError });
          } else {
            resolve(response);
          }
        });
      });
      
      let response = await Promise.race([requestPromise, timeoutPromise]);
      
      // If connection failed, try to inject content script and retry
      if (response && response.error && response.error.message && 
          response.error.message.includes('Receiving end does not exist')) {
        console.log('🔄 Content script missing, attempting to inject...');
        
        try {
          await chrome.scripting.executeScript({
            target: { tabId },
            files: ['content.js']
          });
          
          // Wait a moment for script to initialize
          await new Promise(resolve => setTimeout(resolve, 500));
          
          console.log('🔄 Retrying transcript request...');
          response = await new Promise((resolve) => {
            chrome.tabs.sendMessage(tabId, { 
              kind: 'extract-transcript',
              payload: { videoId }
            }, (resp) => {
              if (chrome.runtime.lastError) {
                console.warn('Retry failed:', chrome.runtime.lastError);
                resolve(null);
              } else {
                resolve(resp);
              }
            });
          });
        } catch (injectError) {
          console.error('❌ Failed to inject content script:', injectError);
        }
      }
      
      if (response && response.success && response.data) {
        return response.data.segments; // Array of {text, start, duration}
      }
      return null;
    } catch (error) {
      console.warn(`Transcript request to tab ${tabId} failed:`, error);
      return null;
    }
  }
}

// Initialize background service
new YouTubeCollectionsBackground();

// Expose embedding-related utilities globally for Service Worker console access
// This allows manual testing via chrome://extensions/ Service Worker inspector
globalThis.EmbeddingService = EmbeddingService;
globalThis.EmbeddingStore = EmbeddingStore;
globalThis.getEmbeddingCacheStats = getEmbeddingCacheStats;
globalThis.clearEmbeddingCache = clearEmbeddingCache;
globalThis.getEmbeddingsWithCache = getEmbeddingsWithCache;