/**
 * validators.js - Phase 8 Entity Validators
 * ==========================================
 * 
 * Validation functions for Phase 8 conversational chat entities.
 * Ensures data integrity before saving to IndexedDB.
 * 
 * Entities validated:
 * - Conversation (sessionId, timestamps, status)
 * - Message (content, senderType, sources)
 * - TranscriptChunk (text, timestamps, embeddings)
 * - Source (video metadata, scores)
 * 
 * Version: 1.0.0 - Phase 8 Implementation
 * Target: Chrome Extension MV3, Vanilla JavaScript
 */

/**
 * Validate Conversation object before save
 * 
 * @param {Object} conversation - Conversation object to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 * 
 * @example
 * const result = validateConversation({
 *   sessionId: 'abc-123-def-456',
 *   createdAt: Date.now(),
 *   lastMessageAt: Date.now(),
 *   messageCount: 0,
 *   status: 'active'
 * });
 * if (!result.valid) {
 *   console.error('Validation errors:', result.errors);
 * }
 */
export function validateConversation(conversation) {
  const errors = [];
  
  // Required fields
  if (!conversation.sessionId || typeof conversation.sessionId !== 'string') {
    errors.push('sessionId is required and must be string');
  } else {
    // Validate UUID v4 format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(conversation.sessionId)) {
      errors.push('sessionId must be valid UUID v4');
    }
  }
  
  if (!conversation.createdAt || typeof conversation.createdAt !== 'number') {
    errors.push('createdAt must be timestamp (number)');
  }
  
  if (!conversation.lastMessageAt || typeof conversation.lastMessageAt !== 'number') {
    errors.push('lastMessageAt must be timestamp (number)');
  }
  
  // Timestamp validation
  if (conversation.createdAt && conversation.lastMessageAt) {
    if (conversation.createdAt > conversation.lastMessageAt) {
      errors.push('createdAt must be <= lastMessageAt');
    }
  }
  
  // Message count validation
  if (typeof conversation.messageCount !== 'number' || conversation.messageCount < 0) {
    errors.push('messageCount must be non-negative number');
  }
  
  // Status validation
  if (!['active', 'archived'].includes(conversation.status)) {
    errors.push('status must be "active" or "archived"');
  }
  
  // Summary validation (optional field)
  if (conversation.summary !== null && conversation.summary !== undefined) {
    if (typeof conversation.summary !== 'string') {
      errors.push('summary must be string or null');
    } else if (conversation.summary.length > 5000) {
      errors.push('summary cannot exceed 5000 characters');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate Message object before save
 * 
 * @param {Object} message - Message object to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 * 
 * @example
 * const result = validateMessage({
 *   messageId: crypto.randomUUID(),
 *   sessionId: 'abc-123',
 *   senderType: 'user',
 *   content: 'What is this video about?',
 *   timestamp: Date.now()
 * });
 */
export function validateMessage(message) {
  const errors = [];
  
  // Required fields
  if (!message.messageId || typeof message.messageId !== 'string') {
    errors.push('messageId is required and must be string');
  } else {
    // Validate UUID v4 format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(message.messageId)) {
      errors.push('messageId must be valid UUID v4');
    }
  }
  
  if (!message.sessionId || typeof message.sessionId !== 'string') {
    errors.push('sessionId is required and must be string');
  }
  
  if (!['user', 'ai'].includes(message.senderType)) {
    errors.push('senderType must be "user" or "ai"');
  }
  
  if (!message.content || typeof message.content !== 'string') {
    errors.push('content is required and must be string');
  } else {
    if (message.content.length === 0) {
      errors.push('content must be at least 1 character');
    }
    if (message.content.length > 10000) {
      errors.push('content cannot exceed 10,000 characters');
    }
  }
  
  if (!message.timestamp || typeof message.timestamp !== 'number') {
    errors.push('timestamp must be timestamp (number)');
  }
  
  // Optional fields validation
  if (message.tokenCount !== undefined && message.tokenCount !== null) {
    if (typeof message.tokenCount !== 'number' || message.tokenCount < 0) {
      errors.push('tokenCount must be non-negative number');
    }
  }
  
  // AI-specific validation
  if (message.senderType === 'ai') {
    if (message.sources !== undefined && message.sources !== null) {
      if (!Array.isArray(message.sources)) {
        errors.push('sources must be array for AI messages');
      } else {
        // Validate each source
        message.sources.forEach((source, i) => {
          const sourceErrors = validateSource(source);
          if (!sourceErrors.valid) {
            errors.push(`sources[${i}]: ${sourceErrors.errors.join(', ')}`);
          }
        });
      }
    }
  } else {
    // User messages should not have sources
    if (message.sources && message.sources.length > 0) {
      errors.push('user messages cannot have sources');
    }
  }
  
  // RegeneratedFrom validation (optional)
  if (message.regeneratedFrom !== undefined && message.regeneratedFrom !== null) {
    if (typeof message.regeneratedFrom !== 'string') {
      errors.push('regeneratedFrom must be string (messageId) or null');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate TranscriptChunk object before save
 * 
 * @param {Object} chunk - TranscriptChunk object to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 * 
 * @example
 * const result = validateTranscriptChunk({
 *   videoId: 'abc123',
 *   chunkNumber: 0,
 *   transcriptText: 'This is the transcript text...',
 *   startTimestamp: 0,
 *   endTimestamp: 30,
 *   embedding: new Float32Array(768),
 *   extractionDate: Date.now(),
 *   language: 'en'
 * });
 */
export function validateTranscriptChunk(chunk) {
  const errors = [];
  
  // Required fields
  if (!chunk.videoId || typeof chunk.videoId !== 'string') {
    errors.push('videoId is required and must be string');
  }
  
  if (typeof chunk.chunkNumber !== 'number' || chunk.chunkNumber < 0) {
    errors.push('chunkNumber must be non-negative number');
  }
  
  if (!chunk.transcriptText || typeof chunk.transcriptText !== 'string') {
    errors.push('transcriptText is required and must be string');
  } else {
    if (chunk.transcriptText.length < 50) {
      errors.push('transcriptText must be at least 50 characters');
    }
    if (chunk.transcriptText.length > 1000) {
      errors.push('transcriptText cannot exceed 1000 characters');
    }
  }
  
  if (typeof chunk.startTimestamp !== 'number' || chunk.startTimestamp < 0) {
    errors.push('startTimestamp must be non-negative number');
  }
  
  if (typeof chunk.endTimestamp !== 'number') {
    errors.push('endTimestamp must be number');
  } else if (chunk.startTimestamp !== undefined && chunk.endTimestamp <= chunk.startTimestamp) {
    errors.push('endTimestamp must be greater than startTimestamp');
  }
  
  if (!chunk.extractionDate || typeof chunk.extractionDate !== 'number') {
    errors.push('extractionDate must be timestamp (number)');
  }
  
  // Embedding validation (optional field, but if present must be valid)
  if (chunk.embedding !== null && chunk.embedding !== undefined) {
    if (!(chunk.embedding instanceof Float32Array)) {
      errors.push('embedding must be Float32Array or null');
    } else if (chunk.embedding.length !== 768) {
      errors.push(`embedding must be 768 dimensions, got ${chunk.embedding.length}`);
    } else {
      // Validate values (no NaN or Infinity)
      for (let i = 0; i < chunk.embedding.length; i++) {
        if (!isFinite(chunk.embedding[i])) {
          errors.push(`Invalid value in embedding at index ${i}: ${chunk.embedding[i]}`);
          break; // Only report first invalid value
        }
      }
      
      // Optional: Validate normalization (L2 norm should be ~1.0)
      const norm = Math.sqrt(
        chunk.embedding.reduce((sum, val) => sum + val * val, 0)
      );
      if (Math.abs(norm - 1.0) > 0.01) {
        errors.push(`embedding should be normalized (L2 norm = 1.0), got ${norm.toFixed(4)}`);
      }
    }
  }
  
  // Language validation (optional)
  if (chunk.language !== undefined && chunk.language !== null) {
    if (typeof chunk.language !== 'string') {
      errors.push('language must be string or null');
    } else {
      // Validate ISO 639-1 format (2-letter code)
      if (!/^[a-z]{2}$/.test(chunk.language)) {
        errors.push('language must be ISO 639-1 code (e.g., "en", "es")');
      }
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate Source object (used in AI message sources)
 * 
 * @param {Object} source - Source object to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 * 
 * @example
 * const result = validateSource({
 *   videoId: 'abc123',
 *   chunkNumber: 5,
 *   chunkType: 'summary',
 *   score: 0.87,
 *   reRankScore: 95
 * });
 */
export function validateSource(source) {
  const errors = [];
  
  // Required fields
  if (!source.videoId || typeof source.videoId !== 'string') {
    errors.push('videoId is required and must be string');
  }
  
  if (typeof source.chunkNumber !== 'number' || source.chunkNumber < 0) {
    errors.push('chunkNumber must be non-negative number');
  }
  
  if (!['summary', 'transcript'].includes(source.chunkType)) {
    errors.push('chunkType must be "summary" or "transcript"');
  }
  
  if (typeof source.score !== 'number' || source.score < 0 || source.score > 1) {
    errors.push('score must be number between 0 and 1');
  }
  
  // Optional fields validation
  if (source.reRankScore !== undefined && source.reRankScore !== null) {
    if (typeof source.reRankScore !== 'number' || source.reRankScore < 0 || source.reRankScore > 100) {
      errors.push('reRankScore must be number between 0 and 100');
    }
  }
  
  if (source.timestamp !== undefined && source.timestamp !== null) {
    if (typeof source.timestamp !== 'number' || source.timestamp < 0) {
      errors.push('timestamp must be non-negative number');
    }
  }
  
  // Video metadata validation (optional but recommended)
  if (source.title !== undefined && source.title !== null) {
    if (typeof source.title !== 'string') {
      errors.push('title must be string');
    }
  }
  
  if (source.channelTitle !== undefined && source.channelTitle !== null) {
    if (typeof source.channelTitle !== 'string') {
      errors.push('channelTitle must be string');
    }
  }
  
  if (source.chunkText !== undefined && source.chunkText !== null) {
    if (typeof source.chunkText !== 'string') {
      errors.push('chunkText must be string');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate QueryContext object (ephemeral, not persisted)
 * 
 * @param {Object} context - QueryContext object to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 */
export function validateQueryContext(context) {
  const errors = [];
  
  if (!context.queryText || typeof context.queryText !== 'string') {
    errors.push('queryText is required and must be string');
  }
  
  if (context.queryEmbedding !== undefined && context.queryEmbedding !== null) {
    if (!(context.queryEmbedding instanceof Float32Array) || context.queryEmbedding.length !== 768) {
      errors.push('queryEmbedding must be Float32Array[768]');
    }
  }
  
  if (context.detectedTopics !== undefined && context.detectedTopics !== null) {
    if (!Array.isArray(context.detectedTopics)) {
      errors.push('detectedTopics must be array');
    }
  }
  
  if (context.conversationContext !== undefined && context.conversationContext !== null) {
    if (!Array.isArray(context.conversationContext)) {
      errors.push('conversationContext must be array');
    } else if (context.conversationContext.length > 10) {
      errors.push('conversationContext max 10 messages');
    }
  }
  
  if (context.isFollowUp !== undefined && context.isFollowUp !== null) {
    if (typeof context.isFollowUp !== 'boolean') {
      errors.push('isFollowUp must be boolean');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate ChatResponse object (return value from ChatService)
 * 
 * @param {Object} response - ChatResponse object to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 */
export function validateChatResponse(response) {
  const errors = [];
  
  if (!response.messageId || typeof response.messageId !== 'string') {
    errors.push('messageId is required and must be string');
  }
  
  if (!response.sessionId || typeof response.sessionId !== 'string') {
    errors.push('sessionId is required and must be string');
  }
  
  if (!response.answer || typeof response.answer !== 'string') {
    errors.push('answer is required and must be string');
  }
  
  if (!Array.isArray(response.sources)) {
    errors.push('sources must be array');
  } else {
    response.sources.forEach((source, i) => {
      const sourceErrors = validateSource(source);
      if (!sourceErrors.valid) {
        errors.push(`sources[${i}]: ${sourceErrors.errors.join(', ')}`);
      }
    });
  }
  
  if (!Array.isArray(response.conversationContext)) {
    errors.push('conversationContext must be array');
  }
  
  if (!response.metadata || typeof response.metadata !== 'object') {
    errors.push('metadata is required and must be object');
  } else {
    if (typeof response.metadata.latency !== 'number') {
      errors.push('metadata.latency must be number');
    }
    if (typeof response.metadata.tokenCount !== 'number') {
      errors.push('metadata.tokenCount must be number');
    }
    if (!response.metadata.model || typeof response.metadata.model !== 'string') {
      errors.push('metadata.model must be string');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Batch validation helper
 * Validates multiple entities at once and returns combined results
 * 
 * @param {Array<{type: string, data: Object}>} entities - Entities to validate
 * @returns {Object} { valid: boolean, results: Array<{type, valid, errors}> }
 * 
 * @example
 * const result = batchValidate([
 *   { type: 'conversation', data: conversation },
 *   { type: 'message', data: message }
 * ]);
 */
export function batchValidate(entities) {
  const validators = {
    conversation: validateConversation,
    message: validateMessage,
    transcriptChunk: validateTranscriptChunk,
    source: validateSource,
    queryContext: validateQueryContext,
    chatResponse: validateChatResponse
  };
  
  const results = entities.map(({ type, data }) => {
    const validator = validators[type];
    if (!validator) {
      return {
        type,
        valid: false,
        errors: [`Unknown entity type: ${type}`]
      };
    }
    
    const result = validator(data);
    return {
      type,
      valid: result.valid,
      errors: result.errors
    };
  });
  
  const allValid = results.every(r => r.valid);
  
  return {
    valid: allValid,
    results
  };
}
