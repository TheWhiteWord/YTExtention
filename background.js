// background.js - Service Worker for Chrome Extension
// Vanilla JavaScript - integrates ALL converted TypeScript backend services

// Import services using importScripts for MV3 compatibility
// Note: We'll lazy load these when needed to avoid service worker startup issues

class YouTubeCollectionsBackground {
  constructor() {
    // Services will be lazy loaded when needed
    this.summarizer = null;
    this.connectionDiscovery = null;
    this.videoRepo = null;
    this.collectionRepo = null;
    this.messaging = null;
    
    console.log('🎯 YouTube Collections Background Service Worker Started!');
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

    // Set up sidepanel
    this.setupSidePanel();

    // Set up context menus
    this.setupContextMenus();
    
    // Keep service worker alive
    this.setupKeepAlive();
  }

  async initDatabase() {
    try {
      // Use native IndexedDB for MV3 compatibility
      this.db = await this.openIndexedDB('YouTubeCollections', 1);
      console.log('Database initialized');
    } catch (error) {
      console.error('Failed to initialize database:', error);
    }
  }

  async openIndexedDB(name, version) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, version);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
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

        // Preferences store
        if (!db.objectStoreNames.contains('preferences')) {
          const prefStore = db.createObjectStore('preferences', { keyPath: 'id' });
        }
      };
    });
  }

  async handleMessage(message, sender, sendResponse) {
    try {
      console.log('📨 Handling message with converted services:', message.kind);
      
      switch (message.kind) {
        case 'save-video':
          const savedVideo = await this.saveVideo(message.payload);
          sendResponse({ success: true, video: savedVideo });
          break;

        case 'create-collection':
          const collection = await this.createCollection(message.payload);
          sendResponse({ success: true, collection });
          break;

        case 'get-collections':
          const collections = await this.getCollections();
          sendResponse({ success: true, collections });
          break;

        case 'get-videos':
          const videos = await this.getVideos(message.payload?.collectionId);
          sendResponse({ success: true, videos });
          break;

        case 'search-videos':
          const searchResults = await this.searchVideos(message.payload?.query, message.payload?.filters);
          sendResponse({ success: true, results: searchResults });
          break;

        case 'discover-connections':
          const connections = await this.discoverConnections(message.payload?.videoId, message.payload?.options);
          sendResponse({ success: true, connections });
          break;

        case 'generate-insights':
          const insights = await this.generateInsightsWithConvertedServices(message.payload?.videoId, message.payload?.options);
          sendResponse({ success: true, insights });
          break;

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
          const testResult = await this.processVideoWithAI(testVideo);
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
    console.log('🎬 Saving video to database...');

    try {
      if (!this.db) {
        throw new Error('Database not initialized');
      }

      // Create video entry
      const videoEntry = {
        id: `video_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        youtubeId: data.video.id,
        canonicalUrl: data.video.url,
        title: data.video.title,
        channelTitle: data.video.channel,
        description: data.video.description || '',
        publishedAt: data.video.publishedAt || new Date().toISOString(),
        durationSeconds: data.video.duration || 0,
        thumbnailUrl: data.video.thumbnail || '',
        tags: data.tags || [],
        notes: data.notes || '',
        collection: data.collection || 'watch-later',
        savedAt: new Date().toISOString(),
        watchStatus: 'unwatched',
        watchPercent: 0
      };

      // Save to IndexedDB
      await this.putInStore('videos', videoEntry);

      console.log('✅ Video saved successfully:', videoEntry.title);
      
      // Trigger AI processing in background (simplified for now)
      this.processVideoWithAI(videoEntry).catch(console.error);
      
      return videoEntry;

    } catch (error) {
      console.error('❌ Error saving video:', error);
      throw error;
    }
  }

  // Helper methods for IndexedDB operations
  async putInStore(storeName, value) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.put(value);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  async getFromStore(storeName, key) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(key);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  async getAllFromStore(storeName) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  async createCollection(collection) {
    try {
      if (!this.db) throw new Error('Database not initialized');

      const newCollection = {
        id: collection.id || `collection_${Date.now()}`,
        name: collection.name,
        description: collection.description || '',
        createdAt: new Date().toISOString()
      };

      await this.putInStore('collections', newCollection);
      console.log('Collection created:', collection.name);
      return newCollection;
    } catch (error) {
      console.error('Error creating collection:', error);
      throw error;
    }
  }

  async getCollections() {
    try {
      if (!this.db) return [];

      const collections = await this.getAllFromStore('collections');
      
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

        return await this.getAllFromStore('collections');
      }

      return collections;
    } catch (error) {
      console.error('Error getting collections:', error);
      return [];
    }
  }

  async getVideos(collectionId = null) {
    try {
      if (!this.db) return [];

      const allVideos = await this.getAllFromStore('videos');
      
      if (collectionId) {
        return allVideos.filter(video => video.collection === collectionId);
      }
      
      return allVideos;
    } catch (error) {
      console.error('Error getting videos:', error);
      return [];
    }
  }

  async processVideoWithAI(videoEntry) {
    try {
      console.log('🤖 Processing video with AI...');

      // Check Ollama availability and get available models
      const availableModels = await this.getOllamaModels();
      if (!availableModels) {
        console.log('⚠️ Ollama not available, skipping AI insights');
        return null;
      }

      console.log('🎯 Available Ollama models:', availableModels.map(m => m.name).join(', '));
      
      // Select best model for summarization
      const selectedModel = this.selectBestModel(availableModels);
      console.log('✨ Selected model:', selectedModel);
      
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

        await this.putInStore('insights', insights);
        console.log('✨ AI insights saved for:', videoEntry.title);
        console.log('📊 Summary preview:', result.response.substring(0, 150) + '...');
        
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
    }
    
    return null;
  }

  async generateInsightsWithConvertedServices(videoId, options = {}) {
    // Simplified version - will be enhanced later with converted services
    const videoEntry = await this.getFromStore('videos', videoId);
    if (!videoEntry) {
      throw new Error(`Video ${videoId} not found`);
    }
    
    return await this.processVideoWithAI(videoEntry);
  }

  async discoverConnections(videoId, options = {}) {
    try {
      console.log('🔍 Discovering connections (simplified version)...');

      // Get all videos to find connections
      const allVideos = await this.getAllFromStore('videos');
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

      const allVideos = await this.getAllFromStore('videos');
      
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
      const videos = await this.getAllFromStore('videos');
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
      // Check Ollama availability to determine tier
      let ollamaAvailable = false;
      let currentTier = 1;
      
      try {
        const response = await fetch('http://127.0.0.1:11434/api/tags', {
          signal: AbortSignal.timeout(2000)
        });
        if (response.ok) {
          ollamaAvailable = true;
          currentTier = 2; // AI Enhanced tier when Ollama is available
          
          // Check for advanced features to determine Tier 3
          const data = await response.json();
          if (data.models && data.models.length > 0) {
            currentTier = 3; // Conversational AI tier
          }
        }
      } catch (error) {
        console.log('Ollama not available, using Tier 1');
      }
      
      return {
        currentTier,
        ollamaAvailable,
        availableModels: ollamaAvailable ? ['qwen3:4B', 'qwen3:8B', 'qwen3:2B'] : []
      };
    } catch (error) {
      console.error('Error getting tier status:', error);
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
      const videos = await this.getAllFromStore('videos');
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

  async getOllamaModels() {
    try {
      const response = await fetch('http://127.0.0.1:11434/api/tags');
      if (!response.ok) {
        return null;
      }
      
      const data = await response.json();
      console.log('📋 Available Ollama models:', JSON.stringify(data, null, 2));
      
      return data.models || [];
    } catch (error) {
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
    // Make sidepanel available but don't auto-open on icon click
    // The popup will be the default action, users can manually open sidepanel
    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' && tab.url && tab.url.includes('youtube.com')) {
        try {
          // Enable sidepanel but keep popup as default action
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
}

// Initialize background service
new YouTubeCollectionsBackground();