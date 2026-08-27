/**
 * ConversationManager.js - Phase 8 Conversational Chat
 * ======================================================
 * 
 * Manages conversation state, message history, and automatic summarization
 * for the YouTube Knowledge Shelf conversational chat interface.
 * 
 * Features:
 * - Conversation lifecycle (create, archive, retrieve)
 * - Message management with validation (user/AI alternating)
 * - Automatic summarization for long conversations (>10 messages)
 * - Token-aware context windowing
 * 
 * Version: 1.0.0
 * Target: Chrome Extension MV3, IndexedDB, Vanilla JavaScript
 */

import { UserQueryRepository } from '../models/UserQueryRepository.js';
import { Summarizer } from '../services/Summarizer.js';

class ConversationManager {
  constructor() {
    this.repository = new UserQueryRepository();
    this.summarizer = new Summarizer();
    this.maxMessagesBeforeSummarization = 10; // Threshold for auto-summarization
    this.conversationContextWindow = 10; // Max messages in context
    this.maxTokensPerMessage = 1000; // Rough estimate for token budget
  }

  /**
   * Create new conversation session
   * 
   * @param {Object} metadata - Optional metadata (e.g., startedFrom)
   * @returns {Promise<Conversation>} Created conversation object
   * 
   * @example
   * const conversation = await manager.createConversation({ startedFrom: 'sidepanel' });
   */
  async createConversation(metadata = {}) {
    // Generate UUID v4
    const sessionId = this._generateUUID();
    
    const conversation = await this.repository.createConversation(sessionId, metadata);
    
    console.log('✅ ConversationManager: Created conversation', sessionId);
    return conversation;
  }

  /**
   * Add message to conversation
   * 
   * @param {string} sessionId - Parent conversation session ID
   * @param {string} senderType - 'user' or 'ai'
   * @param {string} content - Message text
   * @param {Array<Source>} sources - Video sources (AI messages only)
   * @returns {Promise<Message>} Saved message object
   * 
   * @example
   * const userMsg = await manager.addMessage(sessionId, 'user', 'What is backpropagation?');
   * const aiMsg = await manager.addMessage(sessionId, 'ai', 'Backpropagation is...', sources);
   */
  async addMessage(sessionId, senderType, content, sources = []) {
    // Validate inputs
    this._validateMessageInput(sessionId, senderType, content, sources);
    
    // Validate alternating messages
    await this._enforceAlternatingMessages(sessionId, senderType);
    
    // Strip <think> tags from AI responses before saving
    let cleanedContent = content;
    if (senderType === 'ai') {
      cleanedContent = this._stripThinkTags(content);
    }
    
    // Generate message ID
    const messageId = this._generateUUID();
    
    // Estimate token count
    const tokenCount = this._estimateTokens(cleanedContent);
    
    // Build message object
    const message = {
      messageId,
      sessionId,
      senderType,
      content: cleanedContent,
      timestamp: Date.now(),
      tokenCount,
      sources: senderType === 'ai' ? sources : [],
      regeneratedFrom: null
    };
    
    // Save to repository
    const savedMessage = await this.repository.saveMessage(message);
    
    console.log('✅ ConversationManager: Added', senderType, 'message to', sessionId);
    
    // Check if summarization needed (async, non-blocking)
    this._checkAndSummarizeIfNeeded(sessionId).catch(err => {
      console.warn('⚠️ Auto-summarization failed:', err);
    });
    
    return savedMessage;
  }

  /**
   * Get conversation history with optional summarization
   * 
   * @param {string} sessionId - Conversation session ID
   * @param {number} maxMessages - Max messages to return (default: 10)
   * @param {boolean} includeArchived - Include archived conversations (default: false)
   * @returns {Promise<Array<Message>>} Messages (may include synthetic summary message)
   * 
   * @example
   * const history = await manager.getConversationHistory(sessionId, 10);
   */
  async getConversationHistory(sessionId, maxMessages = 10, includeArchived = false) {
    // Validate session exists
    const conversation = await this.repository.getConversation(sessionId);
    if (!conversation) {
      throw new Error(`Conversation ${sessionId} not found`);
    }
    
    // Check if conversation is archived
    if (conversation.status === 'archived' && !includeArchived) {
      console.warn('⚠️ Conversation is archived, returning empty history');
      return [];
    }
    
    // Get all messages (pass null to get all, not maxMessages here)
    const allMessages = await this.repository.getMessages(sessionId, null);
    
    // If conversation has <10 messages, return all (up to maxMessages limit)
    if (allMessages.length < this.maxMessagesBeforeSummarization) {
      console.log(`📋 Returning all ${allMessages.length} messages (no summarization needed)`);
      return allMessages.slice(-maxMessages);
    }
    
    // Conversation has ≥10 messages: Apply sliding window with summarization
    // Strategy: Summarize messages 1-7, return last 3 full
    const summaryMessage = await this._getSummaryMessage(sessionId, allMessages);
    const recentMessages = allMessages.slice(-3);
    
    const history = [summaryMessage, ...recentMessages];
    
    console.log(`📋 Returning summarized history: 1 summary + ${recentMessages.length} recent`);
    return history;
  }

  /**
   * Archive conversation (soft delete)
   * Sets status to 'archived', preserves messages
   * 
   * @param {string} sessionId - Conversation to archive
   * @returns {Promise<Conversation>} Updated conversation
   * 
   * @example
   * await manager.archiveConversation(sessionId);
   */
  async archiveConversation(sessionId) {
    const conversation = await this.repository.archiveConversation(sessionId);
    
    console.log('✅ ConversationManager: Archived conversation', sessionId);
    return conversation;
  }

  /**
   * Get conversation metadata
   * 
   * @param {string} sessionId - Session ID to retrieve
   * @returns {Promise<Conversation|null>} Conversation object or null
   */
  async getConversation(sessionId) {
    return await this.repository.getConversation(sessionId);
  }

  /**
   * Get all conversations (active or archived)
   * 
   * @param {Object} filters - Optional filters
   * @param {string} filters.status - Filter by status ('active'|'archived')
   * @param {number} filters.limit - Max conversations to return
   * @returns {Promise<Array<Conversation>>} Conversations ordered by lastMessageAt (desc)
   */
  async getConversations(filters = {}) {
    return await this.repository.getConversations(filters);
  }

  /**
   * Delete conversation and all its messages (hard delete)
   * 
   * @param {string} sessionId - Conversation to delete
   * @returns {Promise<Object>} Deletion result { conversationDeleted: true, messagesDeleted: number }
   */
  async deleteConversation(sessionId) {
    const result = await this.repository.deleteConversation(sessionId);
    
    console.log('✅ ConversationManager: Deleted conversation', sessionId);
    return result;
  }

  /**
   * Regenerate AI message (for "Regenerate" button)
   * 
   * @param {string} messageId - Original AI message ID
   * @returns {Promise<string>} New message ID for regenerated message
   */
  async regenerateMessage(messageId) {
    // Get original message
    const allMessages = await this.repository.getMessages(sessionId);
    const originalMessage = allMessages.find(m => m.messageId === messageId);
    
    if (!originalMessage) {
      throw new Error(`Message ${messageId} not found`);
    }
    
    if (originalMessage.senderType !== 'ai') {
      throw new Error('Can only regenerate AI messages');
    }
    
    // Generate new message ID
    const newMessageId = this._generateUUID();
    
    // Return new ID (ChatService will handle actual regeneration)
    return newMessageId;
  }

  // ==================== PRIVATE HELPERS ====================

  /**
   * Validate message input
   * @private
   */
  _validateMessageInput(sessionId, senderType, content, sources) {
    if (!sessionId || typeof sessionId !== 'string') {
      throw new ValidationError('sessionId is required and must be string', 'sessionId');
    }
    
    if (!['user', 'ai'].includes(senderType)) {
      throw new ValidationError('senderType must be "user" or "ai"', 'senderType');
    }
    
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      throw new ValidationError('content is required and must be non-empty string', 'content');
    }
    
    if (content.length > 10000) {
      throw new ValidationError('content cannot exceed 10,000 characters', 'content');
    }
    
    if (senderType === 'user' && sources.length > 0) {
      throw new ValidationError('User messages cannot have sources', 'sources');
    }
    
    if (senderType === 'ai' && !Array.isArray(sources)) {
      throw new ValidationError('AI message sources must be array', 'sources');
    }
  }

  /**
   * Enforce alternating user/AI messages
   * @private
   */
  async _enforceAlternatingMessages(sessionId, senderType) {
    const messages = await this.repository.getMessages(sessionId);
    
    if (messages.length === 0) {
      // First message must be user
      if (senderType !== 'user') {
        throw new ValidationError('First message must be from user', 'senderType');
      }
      return;
    }
    
    const lastMessage = messages[messages.length - 1];
    
    if (lastMessage.senderType === senderType) {
      throw new ValidationError(
        `Messages must alternate. Last message was ${lastMessage.senderType}, cannot add another ${senderType} message`,
        'senderType'
      );
    }
  }

  /**
   * Estimate token count (rough: 1 token ≈ 4 chars)
   * @private
   */
  _estimateTokens(text) {
    if (!text) return 0;
    return Math.ceil(text.length / 4);
  }

  /**
   * Generate UUID v4
   * @private
   */
  _generateUUID() {
    // Use crypto.randomUUID() if available (modern browsers)
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    
    // Fallback: Manual UUID v4 generation
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Check if summarization needed and create summary
   * @private
   */
  async _checkAndSummarizeIfNeeded(sessionId) {
    const conversation = await this.repository.getConversation(sessionId);
    
    // Only summarize if ≥10 messages and no summary exists yet
    if (conversation.messageCount >= this.maxMessagesBeforeSummarization && !conversation.summary) {
      console.log('📝 Auto-summarizing conversation', sessionId);
      
      const messages = await this.repository.getMessages(sessionId);
      const messagesToSummarize = messages.slice(0, -3); // Summarize all except last 3
      
      const summary = await this._generateConversationSummary(messagesToSummarize);
      
      // Update conversation with summary
      const db = await this.repository.getDatabase();
      conversation.summary = summary;
      await db.put('conversations', conversation);
      
      console.log('✅ Conversation summary generated:', summary.substring(0, 100) + '...');
    }
  }

  /**
   * Generate conversation summary using Summarizer
   * @private
   */
  async _generateConversationSummary(messages) {
    // Combine all messages into conversation transcript
    const transcript = messages.map(m => {
      const prefix = m.senderType === 'user' ? 'User' : 'AI';
      return `${prefix}: ${m.content}`;
    }).join('\n\n');
    
    // Summarize the conversation transcript via the chunk-based summarizer. transcript is a
    // single combined string, wrapped as one segment.
    const result = await this.summarizer.summarizeByChunks([{ text: transcript }]);
    
    return result.summary;
  }

  /**
   * Get or create summary message for conversation
   * @private
   */
  async _getSummaryMessage(sessionId, allMessages) {
    const conversation = await this.repository.getConversation(sessionId);
    
    // If summary already exists, return synthetic summary message
    if (conversation.summary) {
      return {
        messageId: 'summary_' + sessionId,
        sessionId,
        senderType: 'system',
        content: `**Earlier conversation summary**: ${conversation.summary}`,
        timestamp: allMessages[0]?.timestamp || Date.now(),
        tokenCount: this._estimateTokens(conversation.summary),
        sources: [],
        isSynthetic: true
      };
    }
    
    // Generate summary on-the-fly
    const messagesToSummarize = allMessages.slice(0, -3);
    const summary = await this._generateConversationSummary(messagesToSummarize);
    
    // Cache summary for future use
    const db = await this.repository.getDatabase();
    conversation.summary = summary;
    await db.put('conversations', conversation);
    
    return {
      messageId: 'summary_' + sessionId,
      sessionId,
      senderType: 'system',
      content: `**Earlier conversation summary**: ${summary}`,
      timestamp: allMessages[0]?.timestamp || Date.now(),
      tokenCount: this._estimateTokens(summary),
      sources: [],
      isSynthetic: true
    };
  }
  
  /**
   * Strip <think> tags from AI model output
   * Models may use <think>...</think> for internal reasoning that shouldn't be saved
   * @private
   * @param {string} text - Text that may contain <think> tags
   * @returns {string} Text with <think> tags removed
   */
  _stripThinkTags(text) {
    if (!text) return '';
    
    // Debug: log if think tags are found
    const hasThinkTags = /<think>/i.test(text);
    if (hasThinkTags) {
      console.log('🔍 ConversationManager: Found <think> tags, stripping...');
      console.log('Before:', text.substring(0, 100));
    }
    
    // Remove <think>...</think> blocks (case-insensitive, multiline)
    const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    
    if (hasThinkTags) {
      console.log('After:', cleaned.substring(0, 100));
      console.log('Removed', text.length - cleaned.length, 'characters');
    }
    
    return cleaned;
  }
}

/**
 * Custom error class for validation errors
 */
class ValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

export { ConversationManager, ValidationError };
