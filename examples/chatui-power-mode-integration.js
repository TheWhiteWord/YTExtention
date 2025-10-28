/**
 * ChatUI Power Mode Integration Example
 * ======================================
 * 
 * Demonstrates how to integrate T041 (Model Tier Indicators) and T042 (Power Mode)
 * with RAGService and ToolCallingAgent for adaptive depth query execution.
 * 
 * @version 1.0.0
 * @date October 28, 2025
 */

import { ChatUI } from '../lib/ChatUI.js';
import { RAGService } from '../services/RAGService.js';
import { ToolCallingAgent } from '../services/ToolCallingAgent.js';

// ============================================================================
// Example 1: Basic ChatUI Setup with Power Mode
// ============================================================================

async function setupChatWithPowerMode() {
  const chatUI = new ChatUI({
    messagesContainer: document.getElementById('chat-messages'),
    progressContainer: document.getElementById('chat-progress'),
    
    // Power Mode toggle callback
    onPowerModeToggle: async (enabled) => {
      console.log(`Power Mode: ${enabled ? 'ON' : 'OFF'}`);
      
      // Persist preference
      await chrome.storage.local.set({ powerMode: enabled });
      
      // Sync with RAGService
      ragService.setForceTier(enabled ? 3 : null);
    }
  });
  
  // Render Power Mode toggle button in chat controls
  const controlsContainer = document.getElementById('chat-controls');
  chatUI.renderPowerModeToggle(controlsContainer);
  
  // Restore Power Mode state on init
  const { powerMode } = await chrome.storage.local.get(['powerMode']);
  if (powerMode) {
    chatUI.setPowerMode(true);
  }
  
  return chatUI;
}

// ============================================================================
// Example 2: Query Execution with Model Tier Indicator (Depth 1 - Simple)
// ============================================================================

async function executeSimpleQuery(chatUI, ragService, userQuery) {
  // User message
  chatUI.renderUserMessage(userQuery);
  
  // Show initial progress
  chatUI.showProgressIndicator('embedding');
  
  // Classify query tier (Depth 1 for simple lookups)
  chatUI.showModelTierIndicator(1, 'classifying');
  const tier = await ragService.classifyQuery(userQuery);
  
  // Execute with Depth 1 (Qwen 4B)
  chatUI.showModelTierIndicator(tier, 'thinking');
  const results = await ragService.executeWithAdaptiveDepth(userQuery);
  
  // Stream response
  chatUI.showModelTierIndicator(tier, 'streaming');
  const streamController = chatUI.renderAIMessageStreaming();
  
  for (const chunk of results.responseChunks) {
    streamController.appendChunk(chunk);
  }
  
  streamController.finish(results.sources);
  chatUI.hideProgressIndicator();
}

// ============================================================================
// Example 3: Synthesis Query with Tool Calling (Depth 3 - Multi-Step)
// ============================================================================

async function executeSynthesisQuery(chatUI, toolAgent, userQuery) {
  // User message
  chatUI.renderUserMessage(userQuery);
  
  // Classify as Depth 3 (synthesis required)
  chatUI.showProgressIndicator('embedding');
  chatUI.showModelTierIndicator(3, 'classifying');
  
  // Execute tool sequence with progress updates
  chatUI.showModelTierIndicator(3, 'thinking');
  
  const toolCallbacks = {
    onToolStart: (toolName, params) => {
      console.log(`Tool started: ${toolName}`, params);
      chatUI.updateToolProgress(toolName, params);
    },
    
    onToolComplete: (toolName, result) => {
      console.log(`Tool completed: ${toolName}`, result);
      chatUI.updateToolProgress(toolName, { status: 'complete' });
    }
  };
  
  // Step 1: Semantic search
  chatUI.updateToolProgress('semantic_search', { count: 10 });
  const searchResults = await toolAgent.executeTool('semantic_search', {
    query: userQuery,
    topK: 10
  });
  
  // Step 2: Extract detailed chunks
  chatUI.updateToolProgress('get_detailed_chunks', { count: 5 });
  const chunks = await toolAgent.executeTool('get_detailed_chunks', {
    videoIds: searchResults.videoIds.slice(0, 5)
  });
  
  // Step 3: Compare perspectives
  chatUI.updateToolProgress('compare_perspectives');
  const comparison = await toolAgent.executeTool('compare_perspectives', {
    chunks: chunks,
    topic: userQuery
  });
  
  // Step 4: Create study (optional)
  if (comparison.shouldCreateStudy) {
    chatUI.updateToolProgress('create_study', { title: comparison.studyTitle });
    await toolAgent.executeTool('create_study', {
      title: comparison.studyTitle,
      content: comparison.synthesizedContent,
      sourceVideoIds: searchResults.videoIds
    });
  }
  
  // Mark complete
  chatUI.updateToolProgress('complete', { status: 'complete' });
  
  // Stream final response
  chatUI.showModelTierIndicator(3, 'streaming');
  const streamController = chatUI.renderAIMessageStreaming();
  
  for (const chunk of comparison.responseChunks) {
    streamController.appendChunk(chunk);
  }
  
  streamController.finish(comparison.sources);
  chatUI.hideProgressIndicator();
}

// ============================================================================
// Example 4: Power Mode Override (Force Depth 3)
// ============================================================================

async function executePowerModeQuery(chatUI, ragService, userQuery) {
  // User message
  chatUI.renderUserMessage(userQuery);
  
  // Check if Power Mode is enabled
  if (!chatUI.isPowerMode) {
    console.warn('Power Mode not enabled, using adaptive depth');
    return executeSimpleQuery(chatUI, ragService, userQuery);
  }
  
  // Force Depth 3 even for simple queries
  chatUI.showProgressIndicator('embedding');
  chatUI.showModelTierIndicator(3, 'classifying');
  
  // Execute with forced tier 3
  chatUI.showModelTierIndicator(3, 'thinking');
  const results = await ragService.executeWithAdaptiveDepth(userQuery, 3);
  
  // Stream response (slower but more comprehensive)
  chatUI.showModelTierIndicator(3, 'streaming');
  const streamController = chatUI.renderAIMessageStreaming();
  
  for (const chunk of results.responseChunks) {
    streamController.appendChunk(chunk);
  }
  
  streamController.finish(results.sources);
  chatUI.hideProgressIndicator();
}

// ============================================================================
// Example 5: Handle /power Command in Chat Input
// ============================================================================

function setupChatInputHandler(chatUI, ragService) {
  const chatInput = document.getElementById('chat-input');
  const sendButton = document.getElementById('chat-send');
  
  async function handleUserInput() {
    const userQuery = chatInput.value.trim();
    
    if (!userQuery) return;
    
    // Check for /power command
    if (userQuery.toLowerCase() === '/power') {
      chatUI.togglePowerMode();
      chatInput.value = '';
      return;
    }
    
    // Execute query with appropriate depth
    if (chatUI.isPowerMode) {
      await executePowerModeQuery(chatUI, ragService, userQuery);
    } else {
      const tier = await ragService.classifyQuery(userQuery);
      
      if (tier === 3) {
        // Synthesis query - use tool calling
        await executeSynthesisQuery(chatUI, toolAgent, userQuery);
      } else {
        // Simple/factual query - use standard RAG
        await executeSimpleQuery(chatUI, ragService, userQuery);
      }
    }
    
    chatInput.value = '';
  }
  
  sendButton.addEventListener('click', handleUserInput);
  chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleUserInput();
    }
  });
}

// ============================================================================
// Example 6: Error Handling with Model Tier Recovery
// ============================================================================

async function executeQueryWithRecovery(chatUI, ragService, userQuery) {
  chatUI.renderUserMessage(userQuery);
  chatUI.showProgressIndicator('embedding');
  
  try {
    // Try Depth 3 first
    chatUI.showModelTierIndicator(3, 'thinking');
    const results = await ragService.executeWithAdaptiveDepth(userQuery, 3);
    
    const streamController = chatUI.renderAIMessageStreaming();
    for (const chunk of results.responseChunks) {
      streamController.appendChunk(chunk);
    }
    streamController.finish(results.sources);
    
  } catch (error) {
    console.error('Depth 3 failed:', error);
    
    // Fallback to Depth 2
    chatUI.showModelTierIndicator(2, 'thinking');
    chatUI._showNotification('Using faster model (Depth 2) - Depth 3 unavailable', 'warning');
    
    const results = await ragService.executeWithAdaptiveDepth(userQuery, 2);
    
    const streamController = chatUI.renderAIMessageStreaming();
    for (const chunk of results.responseChunks) {
      streamController.appendChunk(chunk);
    }
    streamController.finish(results.sources);
  } finally {
    chatUI.hideProgressIndicator();
  }
}

// ============================================================================
// Example 7: Complete Integration with Side Panel
// ============================================================================

async function initializeChatUI() {
  // Initialize services
  const ragService = new RAGService();
  const toolAgent = new ToolCallingAgent();
  
  // Initialize ChatUI with all callbacks
  const chatUI = new ChatUI({
    messagesContainer: document.getElementById('chat-messages'),
    progressContainer: document.getElementById('chat-progress'),
    
    onSourceClick: (source) => {
      // Open video preview modal
      const previewModal = new PreviewModal();
      previewModal.open(source.videoId, source.timestamp);
    },
    
    onCopyMessage: (messageId) => {
      console.log(`Message ${messageId} copied to clipboard`);
    },
    
    onRegenerateMessage: async (messageId) => {
      // Get original user query from previous message
      const userMsgEl = document.getElementById(messageId).previousElementSibling;
      const userQuery = userMsgEl?.querySelector('.message-content')?.textContent;
      
      if (userQuery) {
        await executeSimpleQuery(chatUI, ragService, userQuery);
      }
    },
    
    onPowerModeToggle: async (enabled) => {
      console.log(`Power Mode: ${enabled ? 'ON' : 'OFF'}`);
      await chrome.storage.local.set({ powerMode: enabled });
      ragService.setForceTier(enabled ? 3 : null);
    }
  });
  
  // Render Power Mode toggle
  const controlsContainer = document.getElementById('chat-controls');
  chatUI.renderPowerModeToggle(controlsContainer);
  
  // Restore state
  const { powerMode } = await chrome.storage.local.get(['powerMode']);
  if (powerMode) {
    chatUI.setPowerMode(true);
  }
  
  // Setup input handlers
  setupChatInputHandler(chatUI, ragService);
  
  return chatUI;
}

// ============================================================================
// Export for use in sidepanel.js
// ============================================================================

export {
  setupChatWithPowerMode,
  executeSimpleQuery,
  executeSynthesisQuery,
  executePowerModeQuery,
  setupChatInputHandler,
  executeQueryWithRecovery,
  initializeChatUI
};
