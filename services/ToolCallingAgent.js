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
          description: "Search video library by semantic similarity to find relevant videos",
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
          description: "Get precise transcript chunks with timestamps for specific videos",
          parameters: {
            type: "object",
            properties: {
              videoIds: { type: "array", items: { type: "string" }, description: "Array of video IDs to retrieve chunks from" },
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
          description: "Compare how multiple videos discuss the same topic or concept",
          parameters: {
            type: "object",
            properties: {
              topic: { type: "string", description: "Topic or concept to compare across videos" },
              videoIds: { type: "array", items: { type: "string" }, description: "Video IDs to compare (if empty, searches for relevant videos)" }
            },
            required: ["topic"]
          }
        }
      },
      {
        type: "function",
        function: {
          name: "create_study",
          description: "Create a new markdown study document with synthesized knowledge",
          parameters: {
            type: "object",
            properties: {
              title: { type: "string", description: "Study title" },
              content: { type: "string", description: "Markdown-formatted study content" },
              sourceVideoIds: { type: "array", items: { type: "string" }, description: "Video IDs referenced in study" },
              tags: { type: "array", items: { type: "string" }, description: "Tags for study categorization (max 10)" }
            },
            required: ["title", "content", "sourceVideoIds"]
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
          toolsUsed.push(toolName);
          
          // Execute tool
          const toolResult = await this.executeTool(toolName, toolParams);
          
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
    
    // Format results for LLM consumption
    return results.map(r => ({
      videoId: r.videoId || r.youtubeId,
      title: r.title || r.videoTitle,
      score: r.score,
      ...(r.sectionTitle && { sectionTitle: r.sectionTitle }),
      ...(r.text && { text: r.text }),
      ...(r.transcriptText && { transcriptText: r.transcriptText }),
      ...(r.startTimestamp !== undefined && { timestamp: r.startTimestamp })
    }));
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
    
    const chunks = [];
    
    for (const videoId of videoIds) {
      // Get all chunks for this video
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
    
    // Format for LLM
    return chunks.map(c => ({
      videoId: c.videoId,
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
    
    // If videoIds not provided, search for relevant videos
    let targetVideoIds = videoIds;
    if (!targetVideoIds || targetVideoIds.length === 0) {
      const searchResults = await this._toolSemanticSearch({ query: topic, topK: 5, level: 'section' });
      targetVideoIds = [...new Set(searchResults.map(r => r.videoId))]; // Unique video IDs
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
    
    // Get video metadata
    const videoMetadata = {};
    for (const videoId of targetVideoIds) {
      const video = await this.videoEntryRepo.findById(videoId);
      if (video) {
        videoMetadata[videoId] = {
          title: video.title,
          channelTitle: video.channelTitle
        };
      }
    }
    
    return {
      topic,
      videosCompared: targetVideoIds.length,
      perspectives: Object.entries(byVideo).map(([videoId, chunks]) => ({
        videoId,
        ...videoMetadata[videoId],
        relevantChunks: chunks
      }))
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
    
    if (!title || !content || !sourceVideoIds) {
      throw new Error('create_study requires "title", "content", and "sourceVideoIds" parameters');
    }

    const studyId = await this.studyRepo.create({
      title,
      content,
      sourceVideoIds,
      tags
    });
    
    return {
      studyId,
      title,
      sourceCount: sourceVideoIds.length,
      contentLength: content.length,
      message: `Study "${title}" created successfully. You can find it in the Studies tab.`
    };
  }
  
  /**
   * Tool: append_to_study
   * Add content to existing study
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

    const updatedStudy = await this.studyRepo.append(studyId, additionalContent, newVideoIds);    return {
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
