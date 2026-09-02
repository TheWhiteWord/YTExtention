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
  const errors = [];  // Required fields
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
    if (!(context.queryEmbedding instanceof Float32Array)) {
      errors.push('queryEmbedding must be Float32Array');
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
   * Validate VideoEntry object with v8 multi-level embeddings (Phase 8)
   * 
   * @param {Object} entry - VideoEntry object to validate
   * @returns {Object} { valid: boolean, errors: string[] }
   * 
   * @example
   * const result = validateVideoEntry({
   *   youtubeId: 'abc123xyz',
   *   title: 'Video Title',
   *   embedding: new Float32Array(768),
   *   sections: [
 *     { sectionNumber: 0, sectionTitle: 'Intro', text: 'text...', embedding: new Float32Array(768), startChar: 0, endChar: 2000 }
 *   ]
 * });
 */
export function validateVideoEntry(entry) {
  const errors = [];
  
  // Required fields
  if (!entry.youtubeId || typeof entry.youtubeId !== 'string') {
    errors.push('youtubeId is required and must be string');
  } else if (entry.youtubeId.length !== 11) {
    errors.push('youtubeId must be 11 characters (YouTube ID format)');
  }
  
  if (!entry.title || typeof entry.title !== 'string') {
    errors.push('title is required and must be string');
  }
  
  // Summary embedding validation — optional (may not be present if embedding generation failed)
  if (entry.embedding !== null && entry.embedding !== undefined) {
    if (!(entry.embedding instanceof Float32Array)) {
      errors.push('embedding must be Float32Array or null');
    } else {
      // Validate normalization (L2 norm should be ~1.0)
      const norm = Math.sqrt(
        entry.embedding.reduce((sum, val) => sum + val * val, 0)
      );
      if (Math.abs(norm - 1.0) > 0.01) {
        errors.push(`embedding should be normalized (L2 norm = 1.0), got ${norm.toFixed(4)}`);
      }
    }
  }

  // Content hash validation — optional (may be null for older entries)
  if (entry.contentHash !== null && entry.contentHash !== undefined) {
    if (typeof entry.contentHash !== 'string') {
      errors.push('contentHash must be string or null');
    }
  }
  
  // Sections validation (v8 new field)
  if (!Array.isArray(entry.sections)) {
    errors.push('sections must be array');
  } else if (entry.sections.length < 3 || entry.sections.length > 15) {
    errors.push(`sections array must have 3-15 elements, got ${entry.sections.length}`);
  } else {
    entry.sections.forEach((section, i) => {
      if (typeof section.sectionNumber !== 'number' || section.sectionNumber !== i) {
        errors.push(`sections[${i}].sectionNumber must be ${i}`);
      }
      if (!section.sectionTitle || typeof section.sectionTitle !== 'string') {
        errors.push(`sections[${i}].sectionTitle is required`);
      }
      if (!section.text || typeof section.text !== 'string') {
        errors.push(`sections[${i}].text is required`);
      } else if (section.text.length < 500 || section.text.length > 3000) {
        errors.push(`sections[${i}].text must be 500-3000 chars, got ${section.text.length}`);
      }
      if (!(section.embedding instanceof Float32Array)) {
        errors.push(`sections[${i}].embedding must be Float32Array`);
      }
      if (typeof section.startChar !== 'number' || typeof section.endChar !== 'number') {
        errors.push(`sections[${i}] must have startChar and endChar numbers`);
      } else if (section.startChar >= section.endChar) {
        errors.push(`sections[${i}].startChar must be < endChar`);
      }
    });
  }
  
  // YouTube chapters validation (optional)
  if (entry.youtubeChapters !== undefined && entry.youtubeChapters !== null) {
    if (!Array.isArray(entry.youtubeChapters)) {
      errors.push('youtubeChapters must be array or null');
    } else {
      entry.youtubeChapters.forEach((chapter, i) => {
        if (!chapter.title || typeof chapter.title !== 'string') {
          errors.push(`youtubeChapters[${i}].title is required`);
        }
        if (typeof chapter.startSeconds !== 'number' || chapter.startSeconds < 0) {
          errors.push(`youtubeChapters[${i}].startSeconds must be non-negative number`);
        }
        // Validate ascending order
        if (i > 0 && chapter.startSeconds <= entry.youtubeChapters[i-1].startSeconds) {
          errors.push(`youtubeChapters[${i}].startSeconds must be > previous chapter`);
        }
      });
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

  /**
   * Validate Study object (Phase 8 v8 schema)
   * 
   * @param {Object} study - Study object to validate
   * @returns {Object} { valid: boolean, errors: string[] }
   * 
   * @example
   * const result = validateStudy({
   *   studyId: crypto.randomUUID(),
   *   title: 'Power Dynamics',
   *   content: '# Study content...',
 *   sourceVideoIds: ['abc', 'def'],
 *   tags: ['philosophy'],
 *   version: 1,
 *   changeHistory: [{ timestamp: Date.now(), operation: 'create', contentLength: 100, videosAdded: [] }]
 * });
 */
export function validateStudy(study) {
  const errors = [];
  
  // UUID validation
  if (!study.studyId || typeof study.studyId !== 'string') {
    errors.push('studyId is required and must be string');
  } else {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(study.studyId)) {
      errors.push('studyId must be valid UUID v4');
    }
  }
  
  // Title validation
  if (!study.title || typeof study.title !== 'string') {
    errors.push('title is required and must be string');
  } else if (study.title.length > 200) {
    errors.push('title cannot exceed 200 characters');
  }
  
  // Content validation
  if (typeof study.content !== 'string') {
    errors.push('content must be string');
  } else if (study.content.length === 0) {
    errors.push('content cannot be empty');
  } else if (study.content.length > 100000) {
    errors.push('content cannot exceed 100KB');
  }
  
  // Source videos validation — must be valid YouTube IDs if present
  // Allows empty array for migrated studies whose source videos were deleted
  if (!Array.isArray(study.sourceVideoIds)) {
    errors.push('sourceVideoIds must be array');
  } else {
    const ytIdRegex = /^[\w-]{11}$/;
    study.sourceVideoIds.forEach((id, i) => {
      if (typeof id !== 'string' || !ytIdRegex.test(id)) {
        errors.push(`sourceVideoIds[${i}] must be 11-char YouTube ID, got: ${id}`);
      }
    });
  }

  // Category validation (optional)
  if (study.category !== null && study.category !== undefined) {
    if (typeof study.category !== 'string') {
      errors.push('category must be string or null');
    } else if (study.category.length > 50) {
      errors.push('category cannot exceed 50 characters');
    }
  }
  
  // Tags validation
  if (!Array.isArray(study.tags)) {
    errors.push('tags must be array');
  } else if (study.tags.length > 10) {
    errors.push('Too many tags (max 10)');
  } else {
    study.tags.forEach((tag, i) => {
      if (typeof tag !== 'string' || tag.length > 30) {
        errors.push(`tags[${i}] must be string ≤30 chars`);
      }
    });
  }
  
  // Version validation
  if (typeof study.version !== 'number' || study.version < 1) {
    errors.push('version must be positive number');
  }
  
  // Change history validation
  if (!Array.isArray(study.changeHistory)) {
    errors.push('changeHistory must be array');
  } else if (study.changeHistory.length === 0) {
    errors.push('changeHistory cannot be empty');
  } else if (study.version !== study.changeHistory.length) {
    errors.push('version number must match changeHistory length');
  } else {
    study.changeHistory.forEach((change, i) => {
      if (typeof change.timestamp !== 'number') {
        errors.push(`changeHistory[${i}].timestamp must be number`);
      }
      if (!['create', 'update', 'edit'].includes(change.operation)) {
        errors.push(`changeHistory[${i}].operation must be create/update/edit`);
      }
      if (typeof change.contentLength !== 'number') {
        errors.push(`changeHistory[${i}].contentLength must be number`);
      }
      if (!Array.isArray(change.videosAdded)) {
        errors.push(`changeHistory[${i}].videosAdded must be array`);
      }
    });
  }

  // Timestamp ordering: lastModified must be >= createdDate
  if (study.createdDate && study.lastModified) {
    if (study.lastModified < study.createdDate) {
      errors.push('lastModified must be >= createdDate');
    }
  }

  // Embedding validation (optional — placeholder for future)
  if (study.embedding !== null && study.embedding !== undefined) {
    if (!(study.embedding instanceof Float32Array)) {
      errors.push('embedding must be Float32Array or null');
    } else {
      const norm = Math.sqrt(
        study.embedding.reduce((sum, val) => sum + val * val, 0)
      );
      if (Math.abs(norm - 1.0) > 0.01) {
        errors.push(`embedding should be normalized (L2 norm = 1.0), got ${norm.toFixed(4)}`);
      }
    }
  }

  if (study.embeddingModel !== null && study.embeddingModel !== undefined) {
    if (typeof study.embeddingModel !== 'string') {
      errors.push('embeddingModel must be string or null');
    }
  }

  if (study.embeddingDim !== null && study.embeddingDim !== undefined) {
    if (typeof study.embeddingDim !== 'number' || study.embeddingDim < 1) {
      errors.push('embeddingDim must be positive number or null');
    }
  }

  // Metadata validation (optional)
  if (study.metadata !== null && study.metadata !== undefined) {
    if (typeof study.metadata !== 'object' || Array.isArray(study.metadata)) {
      errors.push('metadata must be object or null');
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

  /**
   * Helper to validate UUID v4 format
   * 
   * @param {string} uuid - UUID string to validate
   * @returns {boolean} True if valid UUID v4
   */
export function isValidUUID(uuid) {
  const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return regex.test(uuid);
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
      chatResponse: validateChatResponse,
      videoEntry: validateVideoEntry,
      study: validateStudy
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

  /**
   * Validate Tag object (optional embedding fields for dedup)
   *
   * @param {Object} tag - Tag object to validate
   * @returns {Object} { valid: boolean, errors: string[] }
   */
export function validateTag(tag) {
  const errors = [];

  if (!tag || typeof tag !== 'object') {
    errors.push('tag must be an object');
    return { valid: false, errors };
  }

  if (!tag.name || typeof tag.name !== 'string') {
    errors.push('name is required and must be string');
  }

  if (tag.embedding !== null && tag.embedding !== undefined) {
    if (!(tag.embedding instanceof Float32Array)) {
      errors.push('embedding must be Float32Array or null');
    }
  }

  if (tag.embeddingModel !== null && tag.embeddingModel !== undefined) {
    if (typeof tag.embeddingModel !== 'string') {
      errors.push('embeddingModel must be string or null');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate Category object (optional embedding fields for dedup)
 *
 * @param {Object} category - Category object to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 */
export function validateCategory(category) {
  const errors = [];

  if (!category || typeof category !== 'object') {
    errors.push('category must be an object');
    return { valid: false, errors };
  }

  if (!category.name || typeof category.name !== 'string') {
    errors.push('name is required and must be string');
  }

  if (category.embedding !== null && category.embedding !== undefined) {
    if (!(category.embedding instanceof Float32Array)) {
      errors.push('embedding must be Float32Array or null');
    }
  }

  if (category.embeddingModel !== null && category.embeddingModel !== undefined) {
    if (typeof category.embeddingModel !== 'string') {
      errors.push('embeddingModel must be string or null');
    }
  }

  return { valid: errors.length === 0, errors };
}
