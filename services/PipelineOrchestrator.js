import { PromptTemplates } from './PromptTemplates.js';
import ChatPipeline from './pipelines/ChatPipeline.js';
import AnalysisPipeline from './pipelines/AnalysisPipeline.js';
import ConnectionsPipeline from './pipelines/ConnectionsPipeline.js';
import TimelinePipeline from './pipelines/TimelinePipeline.js';
import { resolveTaskModel, resolveTaskCall } from './AIConfiguration.js';

/**
 * PipelineOrchestrator.js
 * 
 * Single entry point for all Chat and Agent Mode operations.
 * Replaces AICoordinator, ChatService, and ToolCallingAgent.
 */
class PipelineOrchestrator {
  /**
   * @param {Object} dependencies
   * @param {Object} dependencies.embeddingStore - For semantic search
   * @param {Object} dependencies.videoEntryRepo - For CRUD operations
   * @param {Object} dependencies.studyRepo - For study creation/retrieval
   * @param {Object} dependencies.collectionRepo - For collection operations
   * @param {Object} dependencies.connectionDiscovery - For recommendations
   * @param {Object} dependencies.knowledgeConnectionRepo - For connection persistence
   * @param {Object} dependencies.aiClient - For LLM calls
   * @param {Object} dependencies.ragService - For prompt building (simplified)
   * @param {Object} dependencies.embeddingService - For embedding generation (needed for pipelines)
   * @param {Object} dependencies.transcriptChunkRepo - For chunk retrieval (needed for pipelines)
   */
  constructor(dependencies) {
    this.embeddingStore = dependencies.embeddingStore;
    this.videoEntryRepo = dependencies.videoEntryRepo;
    this.studyRepo = dependencies.studyRepo;
    this.collectionRepo = dependencies.collectionRepo;
    this.connectionDiscovery = dependencies.connectionDiscovery;
    this.knowledgeConnectionRepo = dependencies.knowledgeConnectionRepo;
    this.aiClient = dependencies.aiClient;
    this.ragService = dependencies.ragService;
    this.embeddingService = dependencies.embeddingService;
    this.transcriptChunkRepo = dependencies.transcriptChunkRepo;
    this.promptTemplates = new PromptTemplates();

    // Initialize pipelines
    this.chatPipeline = new ChatPipeline({
      ragService: this.ragService,
      aiClient: this.aiClient
    });

    this.analysisPipeline = new AnalysisPipeline({
      embeddingStore: this.embeddingStore,
      embeddingService: this.embeddingService,
      videoEntryRepo: this.videoEntryRepo,
      transcriptChunkRepo: this.transcriptChunkRepo,
      aiClient: this.aiClient
    });

    this.connectionsPipeline = new ConnectionsPipeline({
      connectionDiscovery: this.connectionDiscovery,
      videoEntryRepo: this.videoEntryRepo
    });

    this.timelinePipeline = new TimelinePipeline({
      embeddingStore: this.embeddingStore,
      connectionDiscovery: this.connectionDiscovery,
      videoEntryRepo: this.videoEntryRepo,
      aiClient: this.aiClient
    });

    if (!this.embeddingStore || !this.videoEntryRepo || !this.studyRepo || !this.aiClient || !this.ragService) {
      console.warn('PipelineOrchestrator: Missing dependencies', dependencies);
    }
  }

  // === PUBLIC API ===

  /**
   * Execute Chat Mode operation
   * @param {string} userMessage - Natural language input
   * @param {Object} context - Attached videos/studies (optional)
   * @param {Function} onStream - Callback for streaming responses
   * @returns {Promise<Object>} ChatResult
   */
  async executeChat(userMessage, context, onStream) {
    if (!userMessage || !userMessage.trim()) {
      return {
        type: 'error',
        error: {
          code: 'EMPTY_MESSAGE',
          message: 'Please enter a message.',
          recoverable: true
        }
      };
    }

    // Handle explicit save confirmation command (internal)
    if (userMessage.startsWith('/confirm-save-note')) {
      return await this._executeSaveNoteConfirmation(userMessage, context);
    }

    if (userMessage.startsWith('/confirm-save-study')) {
      return await this._executeSaveStudyConfirmation(userMessage, context);
    }

    if (userMessage.startsWith('/discard-study')) {
      return await this._executeDiscardStudy(userMessage);
    }

    // Validate context items if present
    if (context && context.items) {
      for (const item of context.items) {
        if (!item.id) {
          return {
            type: 'error',
            error: {
              code: 'INVALID_CONTEXT_ITEM',
              message: 'One or more context items are invalid.',
              recoverable: true
            }
          };
        }
      }
    }

    try {
      // 1. Detect intent (retrieval, crud, exploration, conversation, save-study)
      const intent = await this._detectChatIntent(userMessage, context);
      console.log(`[PipelineOrchestrator] Detected intent: ${intent.type} (${intent.confidence.toFixed(2)})`);

      // 2. Execute appropriate internal method
      switch (intent.type) {
        case 'retrieval':
          return await this._executeRetrieval(userMessage);
        
        case 'crud':
          return await this._executeCRUD(userMessage, context);

        case 'exploration':
          return await this._executeExploration(userMessage, context);

        case 'save-study':
          return await this._executeSaveStudy(userMessage, context);

        case 'save-note':
          return await this._executeSaveNote(userMessage, context);

        case 'conversation':
        default:
          return await this.chatPipeline.execute(userMessage, context, onStream);
      }
    } catch (error) {
      console.error('Pipeline execution failed:', error);
      
      const ollamaError = this._handleOllamaError(error);
      if (ollamaError) {
        return ollamaError;
      }

      return {
        type: 'error',
        error: {
          code: 'PIPELINE_EXECUTION_FAILED',
          message: error.message || 'An unexpected error occurred.',
          recoverable: false
        }
      };
    }
  }

  /**
   * Execute Save Note Confirmation
   * @param {string} commandString 
   * @param {Object} context 
   */
  async _executeSaveNoteConfirmation(commandString, context) {
    try {
      // Parse payload: /confirm-save-note JSON_PAYLOAD
      const jsonStr = commandString.substring('/confirm-save-note'.length).trim();
      if (!jsonStr) {
        return { type: 'error', message: 'Invalid save command.' };
      }

      const payload = JSON.parse(jsonStr);
      const { content, videoIds } = payload;

      if (!content || !videoIds || videoIds.length === 0) {
        return { type: 'error', message: 'Missing content or video IDs for note.' };
      }

      for (const id of videoIds) {
        await this.videoEntryRepo.updateNotes(id, content);
      }

      return { 
        type: 'crud', 
        message: `✅ Saved note to ${videoIds.length} video(s).` 
      };

    } catch (error) {
      console.error('Save note confirmation failed:', error);
      return { type: 'error', message: 'Failed to save note.' };
    }
  }

  /**
   * Execute Save Study Confirmation
   * @param {string} commandString 
   * @param {Object} context 
   */
  async _executeSaveStudyConfirmation(commandString, context) {
    try {
      // Parse payload: /confirm-save-study JSON_PAYLOAD
      const jsonStr = commandString.substring('/confirm-save-study'.length).trim();
      if (!jsonStr) {
        return { type: 'error', message: 'Invalid save command.' };
      }

      const payload = JSON.parse(jsonStr);
      const { title, content, sourceVideoIds, tags, studyId } = payload;

      if (studyId) {
        // Update existing draft study to remove 'draft' tag
        const study = await this.studyRepo.get(studyId);
        if (study) {
          // Remove 'draft' tag
          const newTags = (study.tags || []).filter(t => t !== 'draft');
          // Update study (we need a method for this, or just use append with empty content to trigger update? No, append adds content)
          // StudyRepository doesn't have a generic update method exposed yet, but we can add one or use internal DB access if needed.
          // Actually, let's check StudyRepository. It has create, append, delete.
          // We might need to add 'update' or 'removeTag'.
          // For now, let's assume we can re-save it or use a workaround.
          // Wait, StudyRepository extends BaseRepository. Does BaseRepository have update?
          // BaseRepository usually has generic methods.
          // Let's assume we need to implement updateTags or similar.
          
          // Workaround: We can't easily update tags with current StudyRepo API without adding a method.
          // Let's add a method to StudyRepository or just re-create it? No, ID must persist.
          // Let's try to use the internal DB access if possible, or add the method.
          // Since I can't edit StudyRepository easily right now without reading it again (I did read it),
          // I will add a method to StudyRepository in a separate step if needed.
          // But wait, I can just use `create` with the SAME ID if the repo supports upsert?
          // BaseRepository `add` usually fails if key exists. `put` updates.
          // StudyRepo `create` uses `add`.
          
          // Let's try to use a new method `finalizeStudy` on StudyRepo if I can edit it.
          // Or I can just assume I can add it.
          
          // Let's edit StudyRepository to add `update` method.
          await this.studyRepo.update(studyId, { tags: newTags });
          
          return {
            type: 'save-study',
            studyId,
            message: `✅ Study saved: "${title}"`,
            cards: [{
              type: 'study',
              id: studyId,
              title: title,
              summary: 'Saved conversation study',
              icon: '📄'
            }]
          };
        }
      }

      if (!title || !content) {
        return { type: 'error', message: 'Missing title or content for study.' };
      }

      const newStudyId = await this.studyRepo.create({
        title,
        content,
        sourceVideoIds: sourceVideoIds || [],
        tags: tags || ['chat-archive']
      });

      return {
        type: 'save-study',
        studyId: newStudyId,
        message: `✅ Study created: "${title}"`,
        cards: [{
          type: 'study',
          id: newStudyId,
          title: title,
          summary: 'Saved conversation study',
          icon: '📄'
        }]
      };

    } catch (error) {
      console.error('Save study confirmation failed:', error);
      return { type: 'error', message: 'Failed to save study.' };
    }
  }

  async _executeDiscardStudy(commandString) {
    try {
      const jsonStr = commandString.substring('/discard-study'.length).trim();
      if (!jsonStr) return { type: 'error', message: 'Invalid discard command.' };

      const payload = JSON.parse(jsonStr);
      const { studyId } = payload;

      if (studyId) {
        await this.studyRepo.delete(studyId);
        return {
          type: 'system',
          message: '🗑️ Study discarded.'
        };
      }
      return { type: 'error', message: 'No study ID provided.' };
    } catch (error) {
      console.error('Discard study failed:', error);
      return { type: 'error', message: 'Failed to discard study.' };
    }
  }

  /**
   * Helper to handle Ollama errors
   * @param {Error} error 
   * @returns {Object|null} Error object or null if not an Ollama error
   */
  _handleOllamaError(error) {
    if (error.message && (
        error.message.includes('Failed to fetch') || 
        error.message.includes('NetworkError') || 
        error.message.includes('ECONNREFUSED') ||
        error.message.includes('503') ||
        error.message.includes('timeout'))) {
      return {
        type: 'error',
        error: {
          code: 'OLLAMA_UNAVAILABLE',
          message: 'Ollama is not available. Please ensure the Ollama server is running.',
          recoverable: true
        }
      };
    }
    return null;
  }

  /**
   * Execute CRUD Intent
   * @param {string} userMessage - Natural language input
   * @param {Object} context - Attached videos/studies
   * @returns {Promise<Object>} CRUDResult
   */
  async _executeCRUD(userMessage, context) {
    try {
      const lowerMsg = userMessage.toLowerCase();
      
      // 1. Tag Operations
      if (lowerMsg.includes('tag')) {
        const isAdd = lowerMsg.includes('add') || lowerMsg.includes('create') || lowerMsg.includes('new');
        const isRemove = lowerMsg.includes('remove') || lowerMsg.includes('delete');
        
        // Extract tag name (assume quoted or try to guess)
        const tagMatch = userMessage.match(/['"]([^'"]+)['"]/);
        const tagName = tagMatch ? tagMatch[1] : null;
        
        if (!tagName) {
          return { type: 'crud', message: 'Please specify the tag name in quotes (e.g., "funny").' };
        }
        
        if (!context || !context.items || context.items.length === 0) {
          return { type: 'crud', message: 'Please select a video to tag.' };
        }
        
        const videoIds = context.items.filter(i => i.type === 'video').map(i => i.id);
        
        if (videoIds.length === 0) {
           return { type: 'crud', message: 'No videos selected in context.' };
        }

        if (isAdd) {
          for (const id of videoIds) {
            await this.videoEntryRepo.addTag(id, tagName);
          }
          return { type: 'crud', message: `Added tag "${tagName}" to ${videoIds.length} video(s).` };
        } else if (isRemove) {
          for (const id of videoIds) {
            await this.videoEntryRepo.removeTag(id, tagName);
          }
          return { type: 'crud', message: `Removed tag "${tagName}" from ${videoIds.length} video(s).` };
        }
      }
      
      // 2. Collection Operations
      if (lowerMsg.includes('collection')) {
        const isAdd = lowerMsg.includes('add') || lowerMsg.includes('create') || lowerMsg.includes('new');
        const isRemove = lowerMsg.includes('remove') || lowerMsg.includes('delete');
        
        // Extract collection name (assume quoted or try to guess)
        const collectionMatch = userMessage.match(/['"]([^'"]+)['"]/);
        const collectionName = collectionMatch ? collectionMatch[1] : null;
        
        if (!collectionName) {
          return { type: 'crud', message: 'Please specify the collection name in quotes (e.g., "Favorites").' };
        }
        
        if (!context || !context.items || context.items.length === 0) {
          return { type: 'crud', message: 'Please select a video to manage collections.' };
        }
        
        const videoIds = context.items.filter(i => i.type === 'video').map(i => i.id);
        
        if (videoIds.length === 0) {
           return { type: 'crud', message: 'No videos selected in context.' };
        }

        // Assuming CollectionRepository is available via this.collectionRepo
        if (!this.collectionRepo) {
           return { 
             type: 'error', 
             error: {
               code: 'CRUD_OPERATION_FAILED',
               message: 'Collection repository not available.',
               recoverable: false
             }
           };
        }
        
        const collection = await this.collectionRepo.findByName(collectionName);
        
        if (!collection) {
           // If adding, maybe create it?
           if (isAdd) {
              // Create new collection
              // This requires more logic, maybe just fail for now or stub
              return { type: 'crud', message: `Collection "${collectionName}" not found. Creation not yet supported via chat.` };
           }
           return { type: 'crud', message: `Collection "${collectionName}" not found.` };
        }
        
        const collectionId = collection.collectionId;

        if (isAdd) {
          for (const id of videoIds) {
            await this.videoEntryRepo.addToCollection(id, collectionId);
          }
          return { type: 'crud', message: `Added ${videoIds.length} video(s) to collection "${collectionName}".` };
        } else if (isRemove) {
          for (const id of videoIds) {
            await this.videoEntryRepo.removeFromCollection(id, collectionId);
          }
          return { type: 'crud', message: `Removed ${videoIds.length} video(s) from collection "${collectionName}".` };
        }
      }

      // 3. Category Operations
      if (lowerMsg.includes('category')) {
        // Support various verbs for "setting" the single category
        const isSet = lowerMsg.includes('set') || lowerMsg.includes('change') || lowerMsg.includes('modify') || lowerMsg.includes('switch') || lowerMsg.includes('update') || lowerMsg.includes('add') || lowerMsg.includes('move');
        const isRemove = lowerMsg.includes('remove') || lowerMsg.includes('delete') || lowerMsg.includes('unset') || lowerMsg.includes('clear');
        
        // Extract category name (assume quoted or try to guess)
        const categoryMatch = userMessage.match(/['"]([^'"]+)['"]/);
        const categoryName = categoryMatch ? categoryMatch[1] : null;
        
        if (!categoryName && isSet) {
          return { type: 'crud', message: 'Please specify the category name in quotes (e.g., "Programming").' };
        }
        
        if (!context || !context.items || context.items.length === 0) {
          return { type: 'crud', message: 'Please select a video to manage categories.' };
        }
        
        const videoIds = context.items.filter(i => i.type === 'video').map(i => i.id);
        
        if (videoIds.length === 0) {
           return { type: 'crud', message: 'No videos selected in context.' };
        }

        // Access CategoryRepository via VideoEntryRepository
        const categoryRepo = this.videoEntryRepo.categoryRepo;
        if (!categoryRepo) {
           return { 
             type: 'error', 
             error: {
               code: 'CRUD_OPERATION_FAILED',
               message: 'Category repository not available.',
               recoverable: false
             }
           };
        }
        
        if (isSet) {
          // Get or create category
          const category = await categoryRepo.getOrCreate(categoryName);
          const categoryId = category.categoryId;
          
          for (const id of videoIds) {
            // Get current video to decrement old category usage
            const video = await this.videoEntryRepo.findById(id);
            if (video && video.aiInsights?.suggestedCategoryId) {
              await categoryRepo.decrementUsage(video.aiInsights.suggestedCategoryId);
            }
            
            // Update video with new category
            await this.videoEntryRepo.update(id, {
              aiInsights: {
                suggestedCategory: categoryId // update() handles mapping to suggestedCategoryId
              }
            });
            
            // Increment new category usage
            await categoryRepo.incrementUsage(categoryId);
          }
          return { type: 'crud', message: `Updated category to "${categoryName}" for ${videoIds.length} video(s).` };
          
        } else if (isRemove) {
          for (const id of videoIds) {
            // Get current video to decrement usage
            const video = await this.videoEntryRepo.findById(id);
            if (video && video.aiInsights?.suggestedCategoryId) {
              await categoryRepo.decrementUsage(video.aiInsights.suggestedCategoryId);
              
              // Remove category (set to null)
              await this.videoEntryRepo.update(id, {
                aiInsights: {
                  suggestedCategory: null
                }
              });
            }
          }
          return { type: 'crud', message: `Removed category from ${videoIds.length} video(s).` };
        }
      }
      
      // 4. Notes Operations
      if (lowerMsg.includes('note') || lowerMsg.includes('save')) {
         const history = context.messages || [];
         const lastAiMessage = history.length > 0 && history[history.length - 1].role === 'assistant' 
           ? history[history.length - 1].content 
           : null;

         // Check for confirmation of a draft
         if (lastAiMessage && lastAiMessage.includes('DRAFT NOTE:')) {
            // Check if user is confirming
            const isConfirmation = /yes|save|confirm|ok|good|do it/i.test(userMessage);
            
            if (isConfirmation) {
               // Extract the draft content from the last AI message
               const draftMatch = lastAiMessage.match(/DRAFT NOTE:\s*([\s\S]*?)(?:\n\n|$)/);
               if (draftMatch) {
                  const noteContent = draftMatch[1].trim();
                  
                  if (!context || !context.items || context.items.length === 0) {
                    return { type: 'crud', message: 'Please select a video to save the note to.' };
                  }
                  
                  const videoIds = context.items.filter(i => i.type === 'video').map(i => i.id);
                  
                  if (videoIds.length === 0) {
                     return { type: 'crud', message: 'No videos selected in context.' };
                  }
                  
                  for (const id of videoIds) {
                    await this.videoEntryRepo.updateNotes(id, noteContent);
                  }
                  
                  return { type: 'crud', message: `✅ Saved note to ${videoIds.length} video(s).` };
               }
            }
         }
         
         // Otherwise, delegate to _executeSaveNote
         return await this._executeSaveNote(userMessage, context);
      }
      
      // 4. Delete Operations
      if (lowerMsg.includes('delete') && lowerMsg.includes('video')) {
         if (!context || !context.items || context.items.length === 0) {
          return { type: 'crud', message: 'Please select a video to delete.' };
         }
         
         return { 
           type: 'crud', 
           requiresConfirmation: true, 
           message: 'Are you sure you want to delete these videos?',
           action: 'delete_videos',
           targetIds: context.items.map(i => i.id)
         };
      }

      return { type: 'crud', message: 'Could not understand the CRUD command.' };
    } catch (error) {
      console.error('CRUD operation failed:', error);
      return {
        type: 'error',
        error: {
          code: 'CRUD_OPERATION_FAILED',
          message: `Failed to execute CRUD operation: ${error.message}`,
          recoverable: true
        }
      };
    }
  }

  /**
   * Execute Exploration Intent
   * @param {string} userMessage 
   * @param {Object} context
   * @returns {Promise<Object>} ExplorationResult
   */
  async _executeExploration(userMessage, context) {
    const lowerMsg = userMessage.toLowerCase();
    
    // 1. Unwatched Old Videos (T023)
    // "unwatched", "catch up", "forgotten", "old"
    if (lowerMsg.includes('unwatched') || lowerMsg.includes('catch up') || lowerMsg.includes('forgotten')) {
       const allVideos = await this.videoEntryRepo.getAll();
       const now = new Date();
       const thirtyDaysAgo = new Date(now.setDate(now.getDate() - 30));
       
       const unwatchedOld = allVideos.filter(v => {
         const isUnwatched = v.watchStatus === 'unwatched' || v.watchPercent < 10;
         const savedDate = new Date(v.createdAt);
         const isOld = savedDate < thirtyDaysAgo;
         return isUnwatched && isOld;
       });
       
       // Sort by oldest first
       unwatchedOld.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
       
       const cards = unwatchedOld.slice(0, 5).map(v => ({
         type: 'video',
         id: v.videoEntryId,
         title: v.title,
         relevance: 1.0,
         summary: v.aiInsights?.summary || 'No summary yet.',
         metadata: {
           reason: 'Saved >30 days ago, never watched',
           savedAt: new Date(v.createdAt).toLocaleDateString()
         }
       }));
       
       return {
         type: 'exploration',
         cards: cards,
         message: cards.length > 0 
           ? `Found ${cards.length} videos you saved over 30 days ago but haven't watched.` 
           : "You're all caught up! No old unwatched videos found."
       };
    }
    
    // 2. Missing Topics (T024)
    if (lowerMsg.includes('missing') || lowerMsg.includes('gap') || lowerMsg.includes('coverage')) {
       // 1. Gather stats
       const allVideos = await this.videoEntryRepo.getAll();
       if (allVideos.length < 5) {
         return { type: 'exploration', message: 'Not enough videos to analyze gaps. Save more videos first!' };
       }
       
       // Get all tags
       let tagCounts = {};
       const tagRepo = this.videoEntryRepo.tagRepo;
       
       if (tagRepo) {
         const allTags = await tagRepo.getAll();
         // Map ID to Name
         const tagMap = new Map(allTags.map(t => [t.tagId, t.displayName]));
         
         // Count usage from videos
         for (const video of allVideos) {
           if (video.tags && Array.isArray(video.tags)) {
             for (const tagId of video.tags) {
               const tagName = tagMap.get(tagId);
               if (tagName) {
                 tagCounts[tagName] = (tagCounts[tagName] || 0) + 1;
               }
             }
           }
         }
       } else {
         return { type: 'exploration', message: 'Cannot access tag repository for analysis.' };
       }
       
       // Sort tags by frequency
       const sortedTags = Object.entries(tagCounts)
         .sort((a, b) => b[1] - a[1])
         .slice(0, 30)
         .map(([name, count]) => `${name} (${count})`);
         
       if (sortedTags.length === 0) {
          return { type: 'exploration', message: 'No tags found to analyze. Try tagging your videos first.' };
       }
       
       // 2. Ask LLM
       const prompt = `Analyze these tags from a user's video library:
${sortedTags.join(', ')}

Identify the primary domain(s) of interest.
Then, identify 3-5 key topics or concepts that are MISSING or underrepresented for a well-rounded knowledge base in that domain.
Provide a brief explanation for each missing topic.

Output Format:
**Domain**: [Domain Name]
**Missing Topics**:
1. **[Topic]**: [Reason]
...`;

       const { model, thinkingMode } = await resolveTaskCall('exploration');
       const response = await this.aiClient.generate(model, prompt, { thinkingMode });
       
       return {
         type: 'exploration',
         message: response.content
       };
    }
    
    // 3. Recommendations (T025)
    if (lowerMsg.includes('recommend') || lowerMsg.includes('suggest') || lowerMsg.includes('next')) {
       // Check if we have context to base recommendations on
       let sourceVideoId = null;
       if (context && context.items && context.items.length > 0) {
         const videoItem = context.items.find(i => i.type === 'video');
         if (videoItem) sourceVideoId = videoItem.id;
       }
       
       // If no context, find last watched video
       if (!sourceVideoId) {
         const recentlyViewed = await this.videoEntryRepo.getRecentlyViewedVideos(1);
         if (recentlyViewed.length > 0) {
           sourceVideoId = recentlyViewed[0].videoEntryId;
         }
       }
       
       if (!sourceVideoId) {
         return { type: 'exploration', message: 'Watch some videos first so I can make recommendations!' };
       }
       
       if (!this.connectionDiscovery) {
          return { type: 'exploration', message: 'Recommendation engine not available.' };
       }
       
       // Discover connections
       const result = await this.connectionDiscovery.discoverConnections({
         sourceVideoId: sourceVideoId,
         maxSuggestions: 5,
         minConfidence: 0.5
       });
       
       if (!result.suggestions || result.suggestions.length === 0) {
         return { type: 'exploration', message: 'No strong recommendations found based on your recent activity.' };
       }
       
       // Fetch video details for suggestions
       const cards = [];
       for (const suggestion of result.suggestions) {
         const video = await this.videoEntryRepo.findById(suggestion.targetVideoId);
         if (video) {
           cards.push({
             type: 'video',
             id: video.videoEntryId,
             title: video.title,
             relevance: suggestion.confidence,
             summary: suggestion.rationale,
             metadata: {
               reason: suggestion.connectionType,
               strength: suggestion.strength
             }
           });
         }
       }
       
       return {
         type: 'exploration',
         cards: cards,
         message: `Here are some recommendations based on your activity:`
       };
    }
    
    return { type: 'exploration', message: 'Exploration type not recognized. Try "show unwatched videos" or "recommend something".' };
  }

  /**
   * Execute Save Note Intent
   * @param {string} userMessage 
   * @param {Object} context
   * @returns {Promise<Object>} NoteResult
   */
  async _executeSaveNote(userMessage, context) {
    const history = context?.messages || [];
    
    // Generate a draft note based on conversation history
    const prompt = `You are a research assistant. The user wants to save a note about the selected videos based on the conversation history.
    
History:
${history.map(m => `${m.role}: ${m.content}`).join('\n')}

User Request: "${userMessage}"

Task: Draft a concise, high-quality note that captures the key insight or summary the user wants to save.

Format your response exactly like this:

DRAFT NOTE: [The note content here]

Shall I save this note?`;
    
    const { model, thinkingMode } = await resolveTaskCall('chat');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
    
    // Extract draft content for UI button
    const draftMatch = response.content.match(/DRAFT NOTE:\s*([\s\S]*?)(?:\n\n|$)/);
    const draftContent = draftMatch ? draftMatch[1].trim() : null;
    
    const result = { type: 'conversation', message: response.content };
    
    if (draftContent) {
        result.draft = {
            content: draftContent,
            videoIds: context.items.filter(i => i.type === 'video').map(i => i.id)
        };
    }
    
    return result;
  }

  /**
   * Execute Save Study Intent
   * @param {string} userMessage 
   * @param {Object} context
   * @returns {Promise<Object>} StudyResult
   */
  async _executeSaveStudy(userMessage, context) {
    // Extract title from message (e.g., "save study as 'My Study'")
    // Or "/save-study My Study"
    let title = null;
    
    // Check for quoted title
    const quoteMatch = userMessage.match(/['"]([^'"]+)['"]/);
    if (quoteMatch) {
      title = quoteMatch[1];
    } else {
      // Check for command format /save-study [title]
      const commandMatch = userMessage.match(/\/save-study\s+(.+)/);
      if (commandMatch) {
        title = commandMatch[1].trim();
      } else {
        // Try to extract after "as" keyword, but ignore "as a study" or "as study"
        const asMatch = userMessage.match(/as\s+(.+)/i);
        if (asMatch) {
          const candidate = asMatch[1].trim();
          // Filter out generic terms
          if (!/^a\s+study$/i.test(candidate) && !/^study$/i.test(candidate)) {
             title = candidate;
          }
        }
      }
    }
    
    // Get messages from context
    const messages = context?.messages || [];
    
    if (messages.length === 0) {
      return { type: 'error', message: 'No conversation history to save.' };
    }

    // If no title provided, pass null to let _createStudyFromConversation handle it
    // if (!title) {
    //    title = await this._generateTitleFromHistory(messages);
    // }
    
    return await this._createStudyFromConversation(messages, title, context);
  }

  /**
   * Generate a title from conversation history
   * @param {Array} messages 
   * @returns {Promise<string>}
   */
  async _generateTitleFromHistory(messages) {
    try {
      // Use last 10 messages for context
      const historyText = messages.slice(-10).map(m => `${m.role}: ${m.content}`).join('\n');
      const prompt = `Generate a short, concise title (3-7 words) for a study note based on this conversation. Do not use quotes.
      
Conversation:
${historyText}

Title:`;

      const { model, thinkingMode } = await resolveTaskCall('chat');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
      let title = response.content.trim();
      // Remove quotes if any
      title = title.replace(/^["']|["']$/g, '');
      // Remove "Title:" prefix if present
      title = title.replace(/^Title:\s*/i, '');
      // Remove trailing period
      title = title.replace(/\.$/, '');
      
      return title || `Study ${new Date().toLocaleDateString()}`;
    } catch (error) {
      console.warn('Failed to generate title, using default.', error);
      return `Study ${new Date().toLocaleDateString()}`;
    }
  }

  /**
   * Create study from conversation (LLM generation)
   * @param {Array} messages 
   * @param {string} title 
   * @param {Object} context
   * @returns {Promise<Object>} StudyResult
   */
  async _createStudyFromConversation(messages, title, context) {
    try {
      // Extract source video IDs from context items — convert videoEntryId → youtubeId
      const sourceVideoIds = [];
      if (context && context.items) {
        for (const item of context.items) {
          if (item.type === 'video') {
            const video = await this.videoEntryRepo.findById(item.id);
            if (video && video.youtubeId) {
              sourceVideoIds.push(video.youtubeId);
            }
          }
        }
      }
      
      // Prepare prompt for LLM
      const historyText = messages.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n');
      
      let prompt;
      if (title) {
        prompt = `You are an expert research assistant.
The user wants to convert the following conversation into a structured study document titled "${title}".

Conversation History:
${historyText}

Task:
Create a comprehensive study document based on this conversation.
Structure it with Markdown:
1. # ${title}
2. ## Executive Summary
3. ## Key Concepts Discussed
4. ## Analysis / Details
5. ## Conclusions / Takeaways

Do not include "User:" or "AI:" labels in the output. Make it read like a standalone article or report.
Ensure it captures all the important insights from the chat.

At the very end, on a new line, output relevant tags in this format:
TAGS: tag1, tag2, tag3`;
      } else {
        prompt = `You are an expert research assistant.
The user wants to convert the following conversation into a structured study document.

Conversation History:
${historyText}

Task:
1. Analyze the conversation to determine the most appropriate and descriptive title.
2. Create a comprehensive study document based on this conversation.
3. Generate 3-5 relevant tags.

Structure it with Markdown:
# [Your Generated Title]
## Executive Summary
## Key Concepts Discussed
## Analysis / Details
## Conclusions / Takeaways

Do not include "User:" or "AI:" labels in the output. Make it read like a standalone article or report.
Ensure it captures all the important insights from the chat.

Output the study content directly, ensuring the first line is the title starting with "# ".
At the very end, on a new line, output the tags in this format:
TAGS: tag1, tag2, tag3`;
      }

      const { model, thinkingMode } = await resolveTaskCall('chat');
    const response = await this.aiClient.generate(model, prompt, { thinkingMode });
      let draftContent = response.content;
      
      // Extract Tags
      let tags = ['chat-study'];
      const tagMatch = draftContent.match(/TAGS:\s*(.+)$/i);
      if (tagMatch) {
        const tagString = tagMatch[1];
        const extractedTags = tagString.split(',').map(t => t.trim());
        tags = [...tags, ...extractedTags];
        // Remove tags line from content
        draftContent = draftContent.replace(/TAGS:\s*.+$/i, '').trim();
      }

      // If title wasn't provided, extract it from the generated content
      if (!title) {
        const firstLine = draftContent.split('\n')[0].trim();
        if (firstLine.startsWith('#')) {
          title = firstLine.replace(/^#\s*/, '').trim();
        } else {
          title = 'Untitled Study';
        }
      }

      // Save as FULL study immediately (not draft)
      const studyId = await this.studyRepo.create({
        title: title,
        content: draftContent,
        sourceVideoIds: sourceVideoIds,
        tags: tags
      });

      return {
        type: 'conversation',
        message: `I've created the study "**${title}**".\n        \nYou can view it or discard it below.`,
        cards: [{
          type: 'study',
          id: studyId,
          title: title,
          summary: 'Saved conversation study',
          icon: '📄',
          chunkType: 'study'
        }]
      };
      
    } catch (error) {
      console.error('Failed to draft study:', error);
      return {
        type: 'error',
        error: {
          code: 'STUDY_DRAFT_FAILED',
          message: `Failed to draft study: ${error.message}`,
          recoverable: true
        }
      };
    }
  }

  /**
   * Save conversation as study (Legacy - kept for reference or fallback)
   * @param {Array} messages 
   * @param {string} title 
   * @param {Object} context
   * @returns {Promise<Object>} StudyResult
   */
  async _saveConversationAsStudy(messages, title, context) {
    try {
      // Format content as markdown
      let content = `# ${title}\n\n`;
      content += `*Saved from Chat Conversation on ${new Date().toLocaleDateString()}*\n\n`;
      
      for (const msg of messages) {
        const role = msg.role === 'user' ? 'User' : 'AI';
        content += `### ${role}\n${msg.content}\n\n`;
      }
      
      // Extract source video IDs from context items
      const sourceVideoIds = [];
      if (context && context.items) {
        for (const item of context.items) {
          if (item.type === 'video') {
            sourceVideoIds.push(item.id);
          }
        }
      }
      
      if (sourceVideoIds.length === 0) {
         return { type: 'error', message: 'Cannot save study: No videos attached to this conversation.' };
      }
      
      const studyId = await this.studyRepo.create({
        title,
        content,
        sourceVideoIds,
        tags: ['chat-archive']
      });
      
      return {
        type: 'save-study',
        studyId,
        message: `✅ Study created: "${title}"`,
        cards: [{
          type: 'study',
          id: studyId,
          title: title,
          summary: 'Saved conversation',
          icon: '📄'
        }]
      };
      
    } catch (error) {
      console.error('Failed to save study:', error);
      return {
        type: 'error',
        error: {
          code: 'CRUD_OPERATION_FAILED',
          message: `Failed to save study: ${error.message}`,
          recoverable: true
        }
      };
    }
  }

  /**
   * Save a study (generic)
   * @param {Object} studyData - { title, content, type, metadata, sourceVideoIds, category }
   * @returns {Promise<Object>} StudyResult
   */
  async saveStudy(studyData) {
    try {
      const { title, content, category, type, metadata, sourceVideoIds, tags } = studyData;
      
      if (!title || !content) {
        throw new Error('Title and content are required for a study.');
      }
      
      const studyId = await this.studyRepo.create({
        title,
        content,
        sourceVideoIds: sourceVideoIds || [],
        category: category || null,
        tags: tags || [type || 'manual'],
        metadata: metadata || null
      });
      
      return {
        success: true,
        studyId,
        message: `✅ Study created: "${title}"`
      };
    } catch (error) {
      console.error('Failed to save study:', error);
      return { success: false, message: `Failed to save study: ${error.message}` };
    }
  }

  /**
   * Execute Retrieval Intent
   * @param {string} query - User search query
   * @returns {Promise<Object>} RetrievalResult
   */
  async _executeRetrieval(query) {
    try {
      console.log(`[PipelineOrchestrator] Executing retrieval for: "${query}"`);
      
      // 1. Search for videos using EmbeddingStore (Semantic Search)
      // Use searchSummaries for broad topic match
      const videoResults = await this.embeddingStore.searchSummaries(query, 5);
      
      const videoCards = videoResults.map(result => ({
        type: 'video',
        id: result.videoId,
        videoId: result.videoId,
        title: result.videoTitle,
        relevance: result.score,
        summary: result.summary || 'No summary yet.',
        metadata: {
          channelTitle: result.channelTitle
        }
      }));

      // 2. Search for studies (Keyword Search)
      // Studies don't have embeddings yet, so we use simple text matching
      let studyCards = [];
      if (this.studyRepo) {
        const allStudies = await this.studyRepo.getAll();
        const lowerQuery = query.toLowerCase();
        
        const matchedStudies = allStudies.filter(s => 
          s.title.toLowerCase().includes(lowerQuery) || 
          s.content.toLowerCase().includes(lowerQuery)
        ).slice(0, 3); // Limit to top 3 studies

        studyCards = matchedStudies.map(s => ({
          type: 'study',
          id: s.studyId,
          title: s.title,
          relevance: 1.0, // Keyword match implies high relevance
          summary: s.content.substring(0, 150) + '...',
          icon: '📄' // Distinguish studies from videos
        }));
      }

      const allCards = [...studyCards, ...videoCards];

      if (allCards.length === 0) {
        return {
          type: 'retrieval',
          cards: [],
          message: `No results found for "${query}". Try a broader search term.`,
          error: {
            code: 'NO_RESULTS',
            message: `No results found for "${query}".`,
            recoverable: true
          }
        };
      }

      return {
        type: 'retrieval',
        cards: allCards,
        message: `Found ${allCards.length} relevant items for "${query}".`
      };

    } catch (error) {
      console.error('Retrieval failed:', error);
      
      const ollamaError = this._handleOllamaError(error);
      if (ollamaError) return ollamaError;

      return {
        type: 'error',
        error: {
          code: 'RETRIEVAL_FAILED',
          message: 'Failed to retrieve information. Please try again.',
          recoverable: true
        }
      };
    }
  }

  /**
   * Execute Agent Mode Command
   * @param {string} commandString - Raw command string (e.g., "/analyze 'AI Agents' --depth=deep")
   * @param {Function} onProgress - Callback for progress updates
   * @returns {Promise<Object>} AgentResult
   */
  async executeAgent(commandString, onProgress) {
    try {
      // 1. Parse command
      const { command, parameters, depth } = await this._parseCommand(commandString);
      
      // 2. Execute specific pipeline
      switch (command) {
        case 'analyze':
          return await this.analysisPipeline.execute('analyze', { ...parameters, depth }, onProgress);
        case 'compare':
          return await this.analysisPipeline.execute('compare', { ...parameters, depth }, onProgress);
        case 'gaps':
          // Gaps uses 'domain' parameter but parseCommand returns 'topic'. Map it.
          return await this.analysisPipeline.execute('gaps', { domain: parameters.topic, depth }, onProgress);
        case 'connections':
          return await this.connectionsPipeline.execute(parameters.videoId, onProgress);
        case 'timeline':
          return await this.timelinePipeline.execute(parameters.topic, onProgress);
        default:
          return {
            status: 'failed',
            error: {
              code: 'INVALID_COMMAND',
              message: `Command /${command} not implemented yet.`,
              recoverable: true
            }
          };
      }
    } catch (error) {
      console.error('Agent execution failed:', error);
      
      const ollamaError = this._handleOllamaError(error);
      if (ollamaError) {
        return {
          status: 'failed',
          error: ollamaError.error
        };
      }
      
      // Handle specific error types if they were thrown with codes
      if (error.code) {
        return {
          status: 'failed',
          error: {
            code: error.code,
            message: error.message,
            recoverable: true
          }
        };
      }

      return {
        status: 'failed',
        error: {
          code: 'AGENT_EXECUTION_FAILED',
          message: error.message || 'An unexpected error occurred during agent execution.',
          recoverable: false
        }
      };
    }
  }

  /**
   * Parse agent command string
   * @param {string} commandString 
   * @returns {Promise<Object>} { command, parameters, depth }
   */
  async _parseCommand(commandString) {
    if (!commandString || !commandString.startsWith('/')) {
      const error = new Error('Invalid command format. Commands must start with "/".');
      error.code = 'INVALID_COMMAND';
      throw error;
    }

    // 1. Extract command name
    const commandMatch = commandString.match(/^\/(\w+)/);
    if (!commandMatch) {
      const error = new Error('Unknown command.');
      error.code = 'INVALID_COMMAND';
      throw error;
    }
    const command = commandMatch[1].toLowerCase();

    // 2. Extract depth flag
    let depth = 'standard';
    const depthMatch = commandString.match(/--depth=(\w+)/);
    if (depthMatch) {
      depth = depthMatch[1];
    }

    // 3. Remove command and flags to get raw parameters
    let rawParams = commandString
      .replace(/^\/\w+/, '')
      .replace(/--depth=\w+/, '')
      .trim();

    const parameters = {};

    // 4. Parse parameters based on command
    switch (command) {
      case 'analyze':
      case 'compare':
        // Format: [video-ids] [topic]
        // Topic might be quoted
        
        // Check for quoted topic
        const quoteMatch = rawParams.match(/["']([^"']+)["']/);
        if (quoteMatch) {
          parameters.topic = quoteMatch[1];
          // Remove topic from rawParams to find video IDs
          rawParams = rawParams.replace(quoteMatch[0], '').trim();
        } else {
          // If no quotes, assume everything after video IDs (if any) is topic
          // This is tricky. Let's assume if there are commas, the first part is video IDs
          if (rawParams.includes(',') && !rawParams.includes(' ')) {
             // Only video IDs, no topic?
             parameters.videoIds = rawParams.split(',').map(id => id.trim());
          } else if (rawParams.includes(',')) {
             // Video IDs and topic
             const parts = rawParams.split(' ');
             const potentialIds = parts[0];
             if (potentialIds.includes(',')) {
               parameters.videoIds = potentialIds.split(',').map(id => id.trim());
               parameters.topic = parts.slice(1).join(' ');
             } else {
               parameters.topic = rawParams;
             }
          } else {
            parameters.topic = rawParams;
          }
        }
        
        // If we found video IDs above, good. If not, check remaining rawParams
        if (!parameters.videoIds && rawParams.length > 0 && rawParams !== parameters.topic) {
           parameters.videoIds = rawParams.split(',').map(id => id.trim());
        }

        if (!parameters.topic && !parameters.videoIds) {
           const error = new Error(`Command /${command} requires a topic or video IDs.`);
           error.code = 'MISSING_PARAMETERS';
           throw error;
        }
        break;

      case 'connections':
        // Format: [video-id]
        parameters.videoId = rawParams;
        if (!parameters.videoId) {
           const error = new Error(`Command /${command} requires a video ID.`);
           error.code = 'MISSING_PARAMETERS';
           throw error;
        }
        break;

      case 'timeline':
      case 'gaps':
        // Format: [topic/domain]
        parameters.topic = rawParams.replace(/["']/g, '');
        if (!parameters.topic) {
           const error = new Error(`Command /${command} requires a topic.`);
           error.code = 'MISSING_PARAMETERS';
           throw error;
        }
        break;

      default:
        const error = new Error(`Unknown command: ${command}`);
        error.code = 'INVALID_COMMAND';
        throw error;
    }

    return { command, parameters, depth };
  }

  // === PRIVATE METHODS ===

  /**
   * Detect intent from user message
   * @param {string} userMessage 
   * @param {Object} context 
   * @returns {Promise<Object>} { type, confidence }
   */
  async _detectChatIntent(userMessage, context) {
    try {
      const prompt = this.promptTemplates.generateIntentClassificationPrompt(userMessage, context);
      
      // Intent classification: fast, latency-sensitive → thinking off
      const { model, thinkingMode } = await resolveTaskCall('chat');
      
      const response = await this.aiClient.generate(model, prompt, {
        temperature: 0.1, // Low temperature for classification
        format: 'json', // Force JSON output
        thinkingMode
      });

      let result;
      try {
        result = JSON.parse(response.content);
      } catch (e) {
        console.warn('Failed to parse intent JSON, falling back to conversation', e);
        return { type: 'conversation', confidence: 0.5 };
      }

      return {
        type: result.type || 'conversation',
        confidence: result.confidence || 0.5
      };
    } catch (error) {
      console.error('Intent detection failed:', error);
      
      // If it's an Ollama error, throw it so executeChat can handle it
      if (this._handleOllamaError(error)) {
        throw error;
      }

      return { type: 'conversation', confidence: 0.0 };
    }
  }
}

export default PipelineOrchestrator;
