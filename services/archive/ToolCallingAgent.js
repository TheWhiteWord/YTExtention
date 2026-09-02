/**
 * ToolCallingAgent - Structured tool-calling framework for local LLMs
 * 
 * Uses Ollama's native tool calling API (added July 2024) for function invocation.
 * Enables complex multi-step queries across video library with structured tool execution.
 * 
 * Architecture:
 * - Tool definitions in OpenAI-compatible format
 * - Ollama handles prompt engineering internally
 * - Structured tool_calls response (no JSON parsing needed)
 * - Agent executes tools and feeds results back
 * - Final synthesis generates user-facing answer
 * 
 * Tools (5 core operations):
 * 1. semantic_search: Search video library by semantic similarity
 * 2. get_detailed_chunks: Get precise transcript chunks for videos
 * 3. compare_perspectives: Compare how videos discuss same topic
 * 4. create_study: Create new markdown study document
 * 5. append_to_study: Add content to existing study
 * 
 * Design Rationale:
 * - Ollama native tool calling (since v0.1.38, July 2024)
 * - Qwen2.5 has built-in Hermes-style tool support
 * - OpenAI-compatible format enables future migration
 * - Models fine-tuned for structured tool responses
 * 
 * Usage:
 * ```javascript
 * const agent = new ToolCallingAgent();
 * const result = await agent.executeQuery("Compare power theories across all videos", 3);
 * // Executes: semantic_search → get_detailed_chunks → compare_perspectives → create_study
 * ```
 * 
 * References: https://ollama.com/blog/tool-support, plan.md (Tool-Calling Agent section)
 */

import { OllamaAPIClient } from './OllamaAPIClient.js';
import { EmbeddingService } from './EmbeddingService.js';
import { EmbeddingStore } from './EmbeddingStore.js';
import { ModelTierManager } from './ModelTierManager.js';
import { VideoEntryRepository } from '../models/VideoEntryRepository.js';
import { TranscriptChunkRepository } from '../models/TranscriptChunkRepository.js';
import { StudyRepository } from '../models/StudyRepository.js';

export class ToolCallingAgent {
  constructor(videoEntryRepo, transcriptChunkRepo, studyRepo) {
    // Repository instances (create if not provided - for ease of use)
    this.videoEntryRepo = videoEntryRepo || new VideoEntryRepository();
    this.transcriptChunkRepo = transcriptChunkRepo || new TranscriptChunkRepository();
    this.studyRepo = studyRepo || new StudyRepository();
    
    // Tool definitions in OpenAI-compatible format
    // https://ollama.com/blog/tool-support
    this.tools = [
      {
        type: "function",
        function: {
          name: "semantic_search",
          description: "Search video library by semantic similarity to find relevant videos. Returns array of results with {youtubeId, videoTitle, channelTitle, score}. Use the youtubeId values in subsequent tool calls.",
          parameters: {
            type: "object",
            properties: {
              query: { type: "string", description: "Search query or topic" },
              topK: { type: "integer", description: "Number of results to return (default: 10)" },
              level: { type: "string", description: "Search level: 'summary', 'section', or 'chunk' (default: 'section')", enum: ["summary", "section", "chunk"] }
            },
            required: ["query"]
          }
        }
      },
      {
        type: "function",
        function: {
          name: "get_detailed_chunks",
          description: "Get precise transcript chunks with timestamps for specific videos. IMPORTANT: Use actual youtubeId values from semantic_search results, not placeholder IDs.",
          parameters: {
            type: "object",
            properties: {
              videoIds: { type: "array", items: { type: "string" }, description: "Array of ACTUAL video IDs from semantic_search results (youtubeId field) - never use placeholders like 'videoId1'" },
              topic: { type: "string", description: "Topic to focus chunk retrieval on" },
              topK: { type: "integer", description: "Number of chunks per video (default: 5)" }
            },
            required: ["videoIds"]
          }
        }
      },
      {
        type: "function",
        function: {
          name: "compare_perspectives",
          description: "Compare how multiple videos discuss the same topic or concept. IMPORTANT: Use actual youtubeId values from semantic_search results, not placeholder IDs.",
          parameters: {
            type: "object",
            properties: {
              topic: { type: "string", description: "Topic or concept to compare across videos" },
              videoIds: { type: "array", items: { type: "string" }, description: "ACTUAL video IDs from semantic_search results (youtubeId field) - never use placeholders like 'videoId1'. If empty, will search for relevant videos." }
            },
            required: ["topic"]
          }
        }
      },
      {
        type: "function",
        function: {
          name: "create_study",
          description: "Create a new markdown study document with synthesized knowledge. MUST be called when user explicitly asks to 'create a study' or 'make a study'. This saves the study to the Studies tab for later reference.",
          parameters: {
            type: "object",
            properties: {
              title: { type: "string", description: "Study title" },
              content: { type: "string", description: "Markdown-formatted study content with actual video titles and data from tool responses" },
              sourceVideoIds: { type: "array", items: { type: "string" }, description: "(Optional) YouTube video IDs referenced in study. If omitted, uses videos from compare_perspectives call." },
              tags: { type: "array", items: { type: "string" }, description: "Tags for study categorization (max 10)" }
            },
            required: ["title", "content"]
          }
        }
      },
      {
        type: "function",
        function: {
          name: "append_to_study",
          description: "Add content to an existing study document",
          parameters: {
            type: "object",
            properties: {
              studyId: { type: "string", description: "UUID of study to append to" },
              additionalContent: { type: "string", description: "Markdown content to append" },
              newVideoIds: { type: "array", items: { type: "string" }, description: "New video IDs referenced in added content" }
            },
            required: ["studyId", "additionalContent"]
          }
        }
      }
    ];
    
    this.ollamaClient = new OllamaAPIClient();
    this.maxToolCalls = 5; // Prevent infinite loops
  }
  
  /**
   * Execute query with tool-calling capability (main entry point)
   * 
   * Uses Ollama's native tool calling API:
   * 1. Send query with tool definitions to LLM
   * 2. Receive structured tool_calls in response
   * 3. Execute tool and collect result
   * 4. Feed result back to LLM for synthesis
   * 5. Repeat until LLM provides final answer
   * 
   * @param {string} userQuery - User's natural language question/request
   * @param {number} modelTier - Model tier to use (1/2/3, default: 3 for tool-calling)
   * @returns {Promise<{response: string, toolsUsed: Array, executionLog: Array}>}
   * 
   * @example
   * const result = await agent.executeQuery("Compare gerontocracy across videos", 3);
   * // Returns: { response: "I analyzed 3 videos...", toolsUsed: ['semantic_search', 'compare_perspectives'], ... }
   */
  async executeQuery(userQuery, modelTier = 3) {
    if (!userQuery || typeof userQuery !== 'string') {
      throw new Error('userQuery must be non-empty string');
    }
    
    if (![1, 2, 3].includes(modelTier)) {
      throw new Error(`Invalid modelTier: ${modelTier}. Must be 1, 2, or 3.`);
    }
    
    console.log(`🤖 ToolAgent: Starting query execution (Tier ${modelTier})`);
    console.log(`🤖 ToolAgent: Query: "${userQuery}"`);
    
    const executionLog = [];
    const toolsUsed = [];
    let messages = [
      {
        role: 'system',
        content: 'You are a knowledge synthesis assistant. When using tools:\n\n' +
                 'WORKFLOW:\n' +
                 '1. Use semantic_search to find relevant videos\n' +
                 '2. Extract youtubeId from each result (11-char strings like "dQw4w9WgXcQ")\n' +
                 '3. Pass those youtubeId values to compare_perspectives or get_detailed_chunks\n' +
                 '4. When user asks to "create a study", call create_study with title and content\n' +
                 '5. sourceVideoIds is optional - system tracks videos automatically\n\n' +
                 'Use actual video titles and quotes from tool responses in your analysis.'
      },
      { role: 'user', content: userQuery }
    ];
    
    try {
      // Ensure model is loaded
      const modelName = await ModelTierManager.ensureModelLoaded(modelTier);
      
      let toolCallCount = 0;
      let finalResponse = null;
      
      // Tool-calling loop (max iterations to prevent infinite loops)
      while (toolCallCount < this.maxToolCalls) {
        console.log(`🤖 ToolAgent: Iteration ${toolCallCount + 1}/${this.maxToolCalls}`);
        
        // Get LLM response with tool definitions
        const response = await this.ollamaClient.chat(modelName, messages, {
          tools: this.tools,
          temperature: 0.7,
          think: false
        });
        
        const message = response.message;
        
        executionLog.push({
          iteration: toolCallCount + 1,
          role: message.role,
          contentPreview: message.content?.slice(0, 200) + (message.content?.length > 200 ? '...' : ''),
          toolCallsCount: message.tool_calls?.length || 0
        });
        
        // Check if model wants to call tools
        if (!message.tool_calls || message.tool_calls.length === 0) {
          // No tool call - this is the final answer
          console.log(`🤖 ToolAgent: No tool calls, treating as final answer`);
          finalResponse = message.content;
          break;
        }
        
        // Process tool calls (Ollama returns structured array)
        for (const toolCall of message.tool_calls) {
          const toolName = toolCall.function.name;
          const toolParams = toolCall.function.arguments;
          
          console.log(`🤖 ToolAgent: Tool call detected: ${toolName}`);
          console.log(`📋 ToolAgent: Tool params:`, toolParams);
          toolsUsed.push(toolName);
          
          // Execute tool
          const toolResult = await this.executeTool(toolName, toolParams);
          
          // Log first result to help debug ID issues
          if (toolName === 'semantic_search' && Array.isArray(toolResult) && toolResult.length > 0) {
            console.log(`📋 ToolAgent: semantic_search returned ${toolResult.length} results. First result:`, toolResult[0]);
          }
          
          executionLog.push({
            iteration: toolCallCount + 1,
            toolName,
            params: toolParams,
            result: toolResult,  // Store full result for metadata extraction
            resultSummary: typeof toolResult === 'string' 
              ? toolResult.slice(0, 100) + '...'
              : `${Array.isArray(toolResult) ? toolResult.length : 1} items`
          });
          
          // Add assistant message with tool call
          messages.push(message);
          
          // Add tool result message
          messages.push({
            role: 'tool',
            content: JSON.stringify(toolResult, null, 2),
            tool_name: toolName
          });
        }
        
        toolCallCount++;
      }
      
      if (!finalResponse) {
        // Max iterations reached without final answer
        console.warn(`⚠️ ToolAgent: Max iterations reached, requesting synthesis`);
        messages.push({
          role: 'user',
          content: 'Please provide your final synthesized answer now.'
        });
        
        const response = await this.ollamaClient.chat(modelName, messages, {
          temperature: 0.7,
          think: false
        });
        finalResponse = response.message.content;
      }
      
      console.log(`✅ ToolAgent: Query completed with ${toolsUsed.length} tool calls`);
      
      // Extract studyId from create_study tool results (if any)
      const createStudyResult = executionLog.find(log => log.toolName === 'create_study');
      const studyId = createStudyResult?.result?.studyId || null;
      
      if (studyId) {
        console.log(`📚 ToolAgent: Study created with ID: ${studyId}`);
      }
      
      return {
        response: finalResponse,
        toolsUsed,
        executionLog,
        studyId  // Include studyId for UI to auto-open study viewer
      };
      
    } catch (error) {
      console.error(`❌ ToolAgent: Query failed - ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Get tool names for validation
   * 
   * @returns {Array<string>} Array of available tool names
   */
  getToolNames() {
    return this.tools.map(t => t.function.name);
  }
  
  /**
   * Execute tool by name with parameters
   * 
   * Dispatches to appropriate service based on tool name. Validates parameters
   * against tool schema and handles errors gracefully.
   * 
   * @param {string} toolName - Tool to execute
   * @param {Object} params - Tool parameters
   * @returns {Promise<any>} Tool execution result
   * @throws {Error} If tool unknown or execution fails
   * 
   * @example
   * const result = await agent.executeTool('semantic_search', { query: 'power', topK: 5 });
   * // Returns: [{ videoId: 'abc', title: '...', score: 0.87 }, ...]
   */
  async executeTool(toolName, params) {
    const validTools = this.getToolNames();
    if (!validTools.includes(toolName)) {
      throw new Error(`Unknown tool: ${toolName}`);
    }
    
    console.log(`🔧 ToolAgent: Executing ${toolName} with params:`, params);
    const startTime = Date.now();
    
    try {
      let result;
      
      switch (toolName) {
        case 'semantic_search':
          result = await this._toolSemanticSearch(params);
          break;
        
        case 'get_detailed_chunks':
          result = await this._toolGetDetailedChunks(params);
          break;
        
        case 'compare_perspectives':
          result = await this._toolComparePerspectives(params);
          break;
        
        case 'create_study':
          result = await this._toolCreateStudy(params);
          break;
        
        case 'append_to_study':
          result = await this._toolAppendToStudy(params);
          break;
        
        default:
          throw new Error(`Tool ${toolName} not implemented`);
      }
      
      const elapsed = Date.now() - startTime;
      console.log(`✅ ToolAgent: ${toolName} completed in ${elapsed}ms`);
      
      return result;
      
    } catch (error) {
      console.error(`❌ ToolAgent: ${toolName} failed - ${error.message}`);
      throw new Error(`Tool execution failed: ${error.message}`);
    }
  }
  
  // ==================== PRIVATE HELPER METHODS ====================
  
  /**
   * Tool: semantic_search
   * Search video library by semantic similarity
   * 
   * @param {Object} params - { query, topK?, level? }
   * @returns {Promise<Array>} Search results
   * @private
   */
  async _toolSemanticSearch(params) {
    const { query, topK = 10, level = 'section' } = params;
    
    if (!query) {
      throw new Error('semantic_search requires "query" parameter');
    }
    
    // Generate query embedding
    const queryEmbedding = await EmbeddingService.generateEmbedding(query);
    const normalizedQuery = EmbeddingService.normalize(queryEmbedding);
    
    // Search at appropriate level
    let results;
    switch (level) {
      case 'summary':
        results = await EmbeddingStore.searchSummaries(normalizedQuery, topK);
        break;
      case 'section':
        results = await EmbeddingStore.searchSections(normalizedQuery, topK);
        break;
      case 'chunk':
        results = await EmbeddingStore.searchChunks(normalizedQuery, topK);
        break;
      default:
        throw new Error(`Invalid level: ${level}. Must be 'summary', 'section', or 'chunk'.`);
    }
    
    // Get video metadata to enrich results
    const videoMetadataMap = {};
    const uniqueVideoIds = [...new Set(results.map(r => r.videoId || r.youtubeId).filter(Boolean))];
    for (const videoId of uniqueVideoIds) {
      const video = await this.videoEntryRepo.findById(videoId);
      if (video) {
        videoMetadataMap[videoId] = {
          title: video.title,
          channelTitle: video.channelTitle,
          youtubeId: video.youtubeId
        };
      }
    }
    
    // Format results for LLM consumption with video metadata
    return results.map(r => {
      const videoId = r.videoId || r.youtubeId;
      const metadata = videoMetadataMap[videoId] || {};
      
      return {
        youtubeId: metadata.youtubeId,
        videoTitle: metadata.title || r.title || r.videoTitle || 'Unknown Video',
        channelTitle: metadata.channelTitle || 'Unknown Channel',
        score: r.score,
        ...(r.sectionTitle && { sectionTitle: r.sectionTitle }),
        ...(r.text && { text: r.text }),
        ...(r.transcriptText && { transcriptText: r.transcriptText }),
        ...(r.startTimestamp !== undefined && { timestamp: r.startTimestamp })
      };
    });
  }
  
  /**
   * Tool: get_detailed_chunks
   * Get precise transcript chunks for specific videos
   * 
   * @param {Object} params - { videoIds, topic?, topK? }
   * @returns {Promise<Array>} Transcript chunks with timestamps
   * @private
   */
  async _toolGetDetailedChunks(params) {
    const { videoIds, topic, topK = 5 } = params;
    
    if (!videoIds || !Array.isArray(videoIds) || videoIds.length === 0) {
      throw new Error('get_detailed_chunks requires "videoIds" array parameter');
    }
    
    // Convert YouTube IDs (11-char) to internal UUIDs if needed
    const allVideos = await this.videoEntryRepo.getAll();
    const youtubeIdMap = new Map(allVideos.map(v => [v.youtubeId, v.videoEntryId]));
    
    const internalVideoIds = videoIds.map(id => {
      // If it's an 11-char YouTube ID, convert to internal UUID
      if (id.length === 11 && youtubeIdMap.has(id)) {
        const internalId = youtubeIdMap.get(id);
        console.log(`🔄 Converting ${id} → ${internalId.slice(0, 8)}...`);
        return internalId;
      }
      // Otherwise assume it's already an internal UUID
      return id;
    }).filter(Boolean); // Remove any nulls
    
    if (internalVideoIds.length === 0) {
      throw new Error(`get_detailed_chunks: No valid video IDs found. Received: ${JSON.stringify(videoIds)}`);
    }
    
    const chunks = [];
    
    for (const videoId of internalVideoIds) {
      // Get all chunks for this video (using internal UUID)
      const videoChunks = await this.transcriptChunkRepo.getChunksByVideoId(videoId);
      
      if (videoChunks.length === 0) {
        continue;
      }
      
      // If topic specified, filter/rank by relevance
      if (topic) {
        const topicEmbedding = await EmbeddingService.generateEmbedding(topic);
        const normalizedTopic = EmbeddingService.normalize(topicEmbedding);
        
        // Score chunks by similarity to topic
        const scoredChunks = videoChunks.map(chunk => ({
          ...chunk,
          score: this._dotProduct(normalizedTopic, chunk.embedding)
        }));
        
        // Sort and take topK
        scoredChunks.sort((a, b) => b.score - a.score);
        chunks.push(...scoredChunks.slice(0, topK));
      } else {
        // No topic - just take first topK chunks
        chunks.push(...videoChunks.slice(0, topK));
      }
    }
    
    // Get video metadata for context
    const videoMetadataMap = {};
    const uniqueVideoIds = [...new Set(chunks.map(c => c.videoId))];
    for (const videoId of uniqueVideoIds) {
      const video = await this.videoEntryRepo.findById(videoId);
      if (video) {
        videoMetadataMap[videoId] = {
          title: video.title,
          channelTitle: video.channelTitle,
          youtubeId: video.youtubeId
        };
      }
    }
    
    // Format for LLM with video metadata and internal videoId for grouping
    return chunks.map(c => ({
      videoId: c.videoId, // Keep internal ID for grouping in compare_perspectives
      videoTitle: videoMetadataMap[c.videoId]?.title || 'Unknown Video',
      channelTitle: videoMetadataMap[c.videoId]?.channelTitle || 'Unknown Channel',
      youtubeId: videoMetadataMap[c.videoId]?.youtubeId,
      chunkNumber: c.chunkNumber,
      text: c.transcriptText,
      timestamp: c.startTimestamp,
      formattedTime: this._formatTimestamp(c.startTimestamp),
      ...(c.score && { relevanceScore: c.score })
    }));
  }
  
  /**
   * Tool: compare_perspectives
   * Compare how multiple videos discuss a topic
   * 
   * @param {Object} params - { topic, videoIds? }
   * @returns {Promise<Object>} Comparison analysis
   * @private
   */
  async _toolComparePerspectives(params) {
    const { topic, videoIds } = params;
    
    if (!topic) {
      throw new Error('compare_perspectives requires "topic" parameter');
    }
    
    // Convert videoIds to internal UUIDs if needed
    let targetVideoIds = videoIds;
    let videoMetadataFromSearch = {};
    
    // Fetch all videos once for ID conversion and metadata
    const allVideos = await this.videoEntryRepo.getAll();
    const youtubeIdMap = new Map(allVideos.map(v => [v.youtubeId, v.videoEntryId]));
    const uuidToVideoMap = new Map(allVideos.map(v => [v.videoEntryId, v]));
    
    if (!targetVideoIds || targetVideoIds.length === 0) {
      // No videoIds provided, search for relevant videos
      const searchResults = await this._toolSemanticSearch({ query: topic, topK: 5, level: 'section' });
      
      // Extract internal video IDs and store metadata
      for (const result of searchResults) {
        const video = allVideos.find(v => v.youtubeId === result.youtubeId);
        if (video) {
          videoMetadataFromSearch[video.videoEntryId] = {
            title: result.videoTitle,
            channelTitle: result.channelTitle,
            youtubeId: result.youtubeId
          };
        }
      }
      
      targetVideoIds = Object.keys(videoMetadataFromSearch); // Internal UUIDs
    } else {
      // VideoIds provided by AI - convert YouTube IDs to internal UUIDs
      targetVideoIds = targetVideoIds.map(id => {
        if (id.length === 11 && youtubeIdMap.has(id)) {
          // It's a YouTube ID, convert to internal UUID
          const internalId = youtubeIdMap.get(id);
          const video = uuidToVideoMap.get(internalId);
          if (video) {
            // Cache metadata for later use
            videoMetadataFromSearch[internalId] = {
              title: video.title,
              channelTitle: video.channelTitle,
              youtubeId: video.youtubeId
            };
          }
          console.log(`🔄 Converting ${id} → ${internalId.slice(0, 8)}...`);
          return internalId;
        }
        // Already an internal UUID
        return id;
      }).filter(Boolean); // Remove nulls
    }
    
    if (targetVideoIds.length === 0) {
      throw new Error(`compare_perspectives: No valid video IDs after conversion. Original: ${JSON.stringify(videoIds)}`);
    }
    
    // Get detailed chunks for each video on this topic
    const chunks = await this._toolGetDetailedChunks({ 
      videoIds: targetVideoIds, 
      topic, 
      topK: 3 
    });
    
    // Group chunks by video
    const byVideo = {};
    for (const chunk of chunks) {
      if (!byVideo[chunk.videoId]) {
        byVideo[chunk.videoId] = [];
      }
      byVideo[chunk.videoId].push(chunk);
    }
    
    // Get video metadata (merge with pre-fetched data from search)
    const videoMetadata = { ...videoMetadataFromSearch };
    for (const videoId of targetVideoIds) {
      if (!videoMetadata[videoId]) {
        const video = await this.videoEntryRepo.findById(videoId);
        if (video) {
          videoMetadata[videoId] = {
            title: video.title,
            channelTitle: video.channelTitle,
            youtubeId: video.youtubeId
          };
        }
      }
    }
    
    // Build perspectives array with actual video metadata
    const perspectives = [];
    for (const [videoId, chunks] of Object.entries(byVideo)) {
      const metadata = videoMetadata[videoId];
      if (metadata && chunks.length > 0) {
        perspectives.push({
          videoTitle: metadata.title,
          channelTitle: metadata.channelTitle,
          youtubeId: metadata.youtubeId,
          relevantChunks: chunks.map(c => ({
            chunkNumber: c.chunkNumber,
            text: c.text,
            timestamp: c.timestamp,
            formattedTime: c.formattedTime,
            ...(c.relevanceScore && { relevanceScore: c.relevanceScore })
          }))
        });
      }
    }
    
    // Store video IDs for potential study creation (so AI doesn't need to specify sourceVideoIds)
    this.lastCompareVideos = targetVideoIds;
    
    return {
      topic,
      videosCompared: perspectives.length,
      perspectives
    };
  }
  
  /**
   * Tool: create_study
   * Create new markdown study document
   * 
   * @param {Object} params - { title, content, sourceVideoIds, tags? }
   * @returns {Promise<Object>} Created study metadata
   * @private
   */
  async _toolCreateStudy(params) {
    const { title, content, sourceVideoIds, tags = [] } = params;
    
    if (!title || !content) {
      throw new Error('create_study requires "title" and "content" parameters');
    }

    // If sourceVideoIds not provided, try to extract from lastCompareVideos (set by compare_perspectives)
    let videoIdsToUse = sourceVideoIds || this.lastCompareVideos || [];
    
    // If sourceVideoIds contains youtubeIds (11-char strings), convert to internal IDs
    // Fetch all videos once (optimize for bulk conversion)
    const allVideos = await this.videoEntryRepo.getAll();
    const youtubeIdMap = new Map(allVideos.map(v => [v.youtubeId, v.videoEntryId]));
    
    const internalIds = [];
    for (const id of videoIdsToUse) {
      // Check if it's a YouTube ID (11 chars) or internal UUID
      if (id.length === 11 && youtubeIdMap.has(id)) {
        // It's a YouTube ID, convert to internal UUID
        internalIds.push(youtubeIdMap.get(id));
      } else if (id.length > 11) {
        // It's already an internal UUID
        internalIds.push(id);
      }
      // Skip invalid IDs (neither 11-char YouTube ID nor valid UUID)
    }

    const studyId = await this.studyRepo.create({
      title,
      content,
      sourceVideoIds: internalIds,
      tags
    });
    
    return {
      studyId,
      title,
      sourceCount: internalIds.length,
      contentLength: content.length,
      message: `Study "${title}" created successfully. You can find it in the Studies tab.`
    };
  }
  
  /**
   * Tool: append_to_study
   * Add content to existing study (now routes through update())
   *
   * @param {Object} params - { studyId, additionalContent, newVideoIds? }
   * @returns {Promise<Object>} Updated study metadata
   * @private
   */
  async _toolAppendToStudy(params) {
    const { studyId, additionalContent, newVideoIds = [] } = params;

    if (!studyId || !additionalContent) {
      throw new Error('append_to_study requires "studyId" and "additionalContent" parameters');
    }

    const updatedStudy = await this.studyRepo.update(studyId, {
      content: additionalContent,
      sourceVideoIds: newVideoIds
    });

    return {
      studyId: updatedStudy.studyId,
      title: updatedStudy.title,
      version: updatedStudy.version,
      contentLength: updatedStudy.content.length,
      message: `Study "${updatedStudy.title}" updated to version ${updatedStudy.version}.`
    };
  }
  
  /**
   * Compute dot product of two vectors
   * 
   * @param {Float32Array|Array} a - First vector
   * @param {Float32Array|Array} b - Second vector
   * @returns {number} Dot product
   * @private
   */
  _dotProduct(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }
  
  /**
   * Format timestamp as MM:SS or HH:MM:SS
   * 
   * @param {number} seconds - Timestamp in seconds
   * @returns {string} Formatted timestamp
   * @private
   */
  _formatTimestamp(seconds) {
    if (typeof seconds !== 'number' || seconds < 0) {
      return '0:00';
    }
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    } else {
      return `${minutes}:${secs.toString().padStart(2, '0')}`;
    }
  }
}
