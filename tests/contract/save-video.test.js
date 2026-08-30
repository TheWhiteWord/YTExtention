/**
 * Save Video Workflow Contract Tests
 * Validates save-video.schema.json operations and message formats
 * 
 * Tests:
 * - SaveVideoRequest schema validation
 * - PreviewVideoRequest schema validation
 * - RegenerateAIRequest schema validation
 * - Response format validation
 * - Error cases and edge cases
 */

import saveVideoSchema from '../../specs/003-update-the-video/contracts/save-video.schema.json' with { type: 'json' };
import previewDataSchema from '../../specs/004-fix-entry-saving/contracts/preview-data.schema.json' with { type: 'json' };

class SaveVideoContractTestSuite {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
    this.startTime = Date.now();
  }

  async runTest(testName, testFunction) {
    try {
      console.log(`🔬 Testing: ${testName}`);
      await testFunction();
      this.logResult(testName, true);
    } catch (error) {
      this.logResult(testName, false, error.message);
    }
  }

  logResult(testName, passed, message = '') {
    const result = { testName, passed, message, timestamp: Date.now() };
    this.results.push(result);
    
    if (passed) {
      this.passed++;
      console.log(`   ✅ ${testName}`);
    } else {
      this.failed++;
      console.log(`   ❌ ${testName}: ${message}`);
    }
  }

  // Schema validation helper with detailed error messages
  validateSchema(data, schemaPath, schemaName) {
    const schema = this.getSchemaByPath(schemaPath);
    
    if (!schema) {
      throw new Error(`${schemaName}: Schema not found at path '${schemaPath}'`);
    }

    if (!data || typeof data !== 'object') {
      throw new Error(`${schemaName}: Data must be an object`);
    }

    const required = schema.required || [];
    
    // Check required fields
    for (const field of required) {
      if (!(field in data)) {
        throw new Error(`${schemaName}: Missing required field '${field}'`);
      }
    }

    // Validate field types and constraints
    for (const [field, value] of Object.entries(data)) {
      const fieldSchema = schema.properties?.[field];
      if (fieldSchema) {
        this.validateFieldType(value, fieldSchema, `${schemaName}.${field}`);
      }
    }
  }

  getSchemaByPath(path) {
    const parts = path.split('.');
    let current = saveVideoSchema;
    
    // Check if path starts with 'previewData' - use preview schema instead
    if (parts[0] === 'previewData') {
      current = previewDataSchema;
      parts.shift(); // Remove 'previewData' prefix
      if (parts.length === 0) return current; // Return root schema
    }
    
    for (const part of parts) {
      current = current[part];
      if (!current) return null;
    }
    
    return current;
  }

  validateFieldType(value, fieldSchema, fieldPath) {
    // Handle $ref
    if (fieldSchema.$ref) {
      const refPath = fieldSchema.$ref.replace('#/', '').replace(/\//g, '.');
      const refSchema = this.getSchemaByPath(refPath);
      if (refSchema) {
        this.validateSchema(value, refPath, fieldPath);
        return;
      }
    }

    // Type validation (handle both single type and array of types)
    if (fieldSchema.type) {
      const expectedTypes = Array.isArray(fieldSchema.type) ? fieldSchema.type : [fieldSchema.type];

      // A null value is only valid if the schema allows it — either via `nullable: true`
      // or by listing "null" in `type` (JSON Schema's own idiom, e.g. ["object", "null"]).
      if (value === null) {
        if (fieldSchema.nullable || expectedTypes.includes('null')) return;
        throw new Error(`${fieldPath}: Expected ${expectedTypes.join(' or ')}, got null`);
      }
      const actualType = Array.isArray(value) ? 'array' : typeof value;

      // Check if actual type matches any of the expected types
      if (!expectedTypes.includes(actualType)) {
        throw new Error(`${fieldPath}: Expected ${expectedTypes.join(' or ')}, got ${actualType}`);
      }
    }

    // Enum validation
    if (fieldSchema.enum && !fieldSchema.enum.includes(value)) {
      throw new Error(`${fieldPath}: Value '${value}' not in allowed enum: [${fieldSchema.enum.join(', ')}]`);
    }

    // String validations
    if (typeof value === 'string') {
      if (fieldSchema.minLength && value.length < fieldSchema.minLength) {
        throw new Error(`${fieldPath}: String length ${value.length} below minimum ${fieldSchema.minLength}`);
      }
      if (fieldSchema.maxLength && value.length > fieldSchema.maxLength) {
        throw new Error(`${fieldPath}: String length ${value.length} exceeds maximum ${fieldSchema.maxLength}`);
      }
      if (fieldSchema.pattern) {
        const regex = new RegExp(fieldSchema.pattern);
        if (!regex.test(value)) {
          throw new Error(`${fieldPath}: String does not match pattern ${fieldSchema.pattern}`);
        }
      }
      if (fieldSchema.format === 'uri') {
        try {
          new URL(value);
        } catch {
          throw new Error(`${fieldPath}: Invalid URI format`);
        }
      }
      if (fieldSchema.format === 'date-time') {
        const date = new Date(value);
        if (isNaN(date.getTime())) {
          throw new Error(`${fieldPath}: Invalid ISO 8601 date-time format`);
        }
      }
    }

    // Number validations
    if (typeof value === 'number') {
      if (fieldSchema.minimum !== undefined && value < fieldSchema.minimum) {
        throw new Error(`${fieldPath}: Value ${value} below minimum ${fieldSchema.minimum}`);
      }
      if (fieldSchema.maximum !== undefined && value > fieldSchema.maximum) {
        throw new Error(`${fieldPath}: Value ${value} exceeds maximum ${fieldSchema.maximum}`);
      }
    }

    // Array validations
    if (Array.isArray(value)) {
      if (fieldSchema.minItems && value.length < fieldSchema.minItems) {
        throw new Error(`${fieldPath}: Array length ${value.length} below minimum ${fieldSchema.minItems}`);
      }
      if (fieldSchema.maxItems && value.length > fieldSchema.maxItems) {
        throw new Error(`${fieldPath}: Array length ${value.length} exceeds maximum ${fieldSchema.maxItems}`);
      }
      if (fieldSchema.items) {
        value.forEach((item, index) => {
          this.validateFieldType(item, fieldSchema.items, `${fieldPath}[${index}]`);
        });
      }
    }

    // Object validations (nested)
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      if (fieldSchema.properties) {
        for (const [key, val] of Object.entries(value)) {
          const propSchema = fieldSchema.properties[key];
          if (propSchema) {
            this.validateFieldType(val, propSchema, `${fieldPath}.${key}`);
          }
        }
      }
      if (fieldSchema.required) {
        for (const requiredField of fieldSchema.required) {
          if (!(requiredField in value)) {
            throw new Error(`${fieldPath}: Missing required nested field '${requiredField}'`);
          }
        }
      }
    }
  }

  // ===== VideoMetadata Tests =====

  async testValidVideoMetadata() {
    const validMetadata = {
      youtubeId: 'dQw4w9WgXcQ',
      title: 'JavaScript Async/Await Tutorial',
      channelTitle: 'Code Academy',
      publishedAt: '2024-01-15T10:30:00Z',
      duration: 720,
      description: 'Learn async/await in JavaScript',
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    };

    this.validateSchema(validMetadata, 'definitions.VideoMetadata', 'VideoMetadata');
    console.log('     ✓ All required fields present and valid');
  }

  async testInvalidYouTubeId() {
    const invalidMetadata = {
      youtubeId: 'invalid-id', // Not 11 characters
      title: 'Test Video',
      channelTitle: 'Test Channel',
      publishedAt: '2024-01-15T10:30:00Z',
      duration: 720,
      thumbnailUrl: 'https://i.ytimg.com/vi/test/maxresdefault.jpg',
      canonicalUrl: 'https://www.youtube.com/watch?v=test'
    };

    try {
      this.validateSchema(invalidMetadata, 'definitions.VideoMetadata', 'VideoMetadata');
      throw new Error('Should have rejected invalid YouTube ID');
    } catch (error) {
      if (!error.message.includes('pattern')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected invalid YouTube ID pattern');
  }

  async testMissingRequiredMetadata() {
    const incompleteMetadata = {
      youtubeId: 'dQw4w9WgXcQ',
      title: 'Test Video'
      // Missing: channelTitle, publishedAt, duration, thumbnailUrl, canonicalUrl
    };

    try {
      this.validateSchema(incompleteMetadata, 'definitions.VideoMetadata', 'VideoMetadata');
      throw new Error('Should have rejected missing required fields');
    } catch (error) {
      if (!error.message.includes('Missing required field')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected missing required fields');
  }

  async testInvalidCanonicalUrl() {
    const invalidMetadata = {
      youtubeId: 'dQw4w9WgXcQ',
      title: 'Test Video',
      channelTitle: 'Test Channel',
      publishedAt: '2024-01-15T10:30:00Z',
      duration: 720,
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      canonicalUrl: 'https://vimeo.com/12345' // Not a YouTube URL
    };

    try {
      this.validateSchema(invalidMetadata, 'definitions.VideoMetadata', 'VideoMetadata');
      throw new Error('Should have rejected non-YouTube URL');
    } catch (error) {
      if (!error.message.includes('pattern')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected non-YouTube canonical URL');
  }

  // ===== SaveVideoRequest Tests =====

  async testValidSaveVideoRequest() {
    const validRequest = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'JavaScript Promises Tutorial',
        channelTitle: 'Dev Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 840,
        description: 'Learn JavaScript promises',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['javascript-tutorials', 'web-development'],
      tags: ['javascript', 'promises', 'async'],
      notes: 'Great explanation of promise chains',
      aiOptions: {
        generateSummary: true,
        generateCategory: true,
        generateTags: true,
        discoverConnections: false,
        guidance: 'Focus on technical aspects',
        preferredDirection: 'technical'
      }
    };

    this.validateSchema(validRequest, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
    console.log('     ✓ Valid complete save request accepted');
  }

  async testMinimalSaveVideoRequest() {
    const minimalRequest = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Minimal Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['default']
    };

    this.validateSchema(minimalRequest, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
    console.log('     ✓ Minimal save request (required fields only) accepted');
  }

  async testSaveVideoRequestTooManyCollections() {
    const invalidRequest = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10', 'c11'] // 11 collections (max 10)
    };

    try {
      this.validateSchema(invalidRequest, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
      throw new Error('Should have rejected too many collections');
    } catch (error) {
      if (!error.message.includes('exceeds maximum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected request with >10 collections');
  }

  async testSaveVideoRequestEmptyCollections() {
    const invalidRequest = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: [] // Empty array (minItems: 1)
    };

    try {
      this.validateSchema(invalidRequest, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
      throw new Error('Should have rejected empty collections array');
    } catch (error) {
      if (!error.message.includes('below minimum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected request with empty collections array');
  }

  async testSaveVideoRequestTooManyTags() {
    const tags = Array.from({ length: 21 }, (_, i) => `tag${i}`); // 21 tags (max 20)
    const invalidRequest = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['default'],
      tags
    };

    try {
      this.validateSchema(invalidRequest, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
      throw new Error('Should have rejected too many tags');
    } catch (error) {
      if (!error.message.includes('exceeds maximum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected request with >20 tags');
  }

  async testSaveVideoRequestInvalidPreferredDirection() {
    const invalidRequest = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['default'],
      aiOptions: {
        preferredDirection: 'invalid-direction' // Not in enum
      }
    };

    try {
      this.validateSchema(invalidRequest, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
      throw new Error('Should have rejected invalid preferredDirection');
    } catch (error) {
      if (!error.message.includes('not in allowed enum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected invalid preferredDirection value');
  }

  // ===== SaveVideoResponse Tests =====

  async testValidSaveVideoResponse() {
    const validResponse = {
      success: true,
      videoEntryId: 'video_12345',
      aiInsights: {
        summary: 'This video covers JavaScript async/await patterns...',
        suggestedCategory: 'Programming',
        generatedTags: ['javascript', 'async', 'await', 'promises'],
        confidence: 0.87,
        processingStatus: 'complete'
      },
      warnings: []
    };

    this.validateSchema(validResponse, 'definitions.SaveVideoResponse', 'SaveVideoResponse');
    console.log('     ✓ Valid success response accepted');
  }

  async testSaveVideoResponseWithWarnings() {
    const responseWithWarnings = {
      success: true,
      videoEntryId: 'video_12346',
      aiInsights: {
        summary: null,
        suggestedCategory: null,
        generatedTags: [],
        confidence: 0,
        processingStatus: 'offline'
      },
      warnings: ['AI offline, saved without insights']
    };

    this.validateSchema(responseWithWarnings, 'definitions.SaveVideoResponse', 'SaveVideoResponse');
    console.log('     ✓ Response with warnings accepted (nullable AI fields)');
  }

  async testSaveVideoResponseError() {
    const errorResponse = {
      success: false,
      videoEntryId: 'video_12347',
      error: 'Failed to save video: Database connection timeout'
    };

    this.validateSchema(errorResponse, 'definitions.SaveVideoResponse', 'SaveVideoResponse');
    console.log('     ✓ Error response accepted');
  }

  async testSaveVideoResponseInvalidProcessingStatus() {
    const invalidResponse = {
      success: true,
      videoEntryId: 'video_12348',
      aiInsights: {
        summary: 'Test summary',
        suggestedCategory: 'Test',
        generatedTags: ['test'],
        confidence: 0.5,
        processingStatus: 'invalid-status' // Not in enum
      }
    };

    try {
      this.validateSchema(invalidResponse, 'definitions.SaveVideoResponse', 'SaveVideoResponse');
      throw new Error('Should have rejected invalid processingStatus');
    } catch (error) {
      if (!error.message.includes('not in allowed enum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected invalid processingStatus value');
  }

  async testSaveVideoResponseInvalidConfidence() {
    const invalidResponse = {
      success: true,
      videoEntryId: 'video_12349',
      aiInsights: {
        summary: 'Test',
        suggestedCategory: 'Test',
        generatedTags: ['test'],
        confidence: 1.5, // Exceeds maximum of 1
        processingStatus: 'complete'
      }
    };

    try {
      this.validateSchema(invalidResponse, 'definitions.SaveVideoResponse', 'SaveVideoResponse');
      throw new Error('Should have rejected confidence > 1');
    } catch (error) {
      if (!error.message.includes('exceeds maximum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected confidence value > 1');
  }

  // ===== PreviewVideoRequest Tests =====

  async testValidPreviewVideoRequest() {
    const validRequest = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Preview Test Video',
        channelTitle: 'Test Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 300,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['preview-collection'],
      tags: ['preview', 'test'],
      notes: 'Testing preview functionality',
      guidance: 'Focus on educational content'
    };

    this.validateSchema(validRequest, 'definitions.PreviewVideoRequest', 'PreviewVideoRequest');
    console.log('     ✓ Valid preview request accepted');
  }

  async testMinimalPreviewVideoRequest() {
    const minimalRequest = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Minimal Preview',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      }
    };

    this.validateSchema(minimalRequest, 'definitions.PreviewVideoRequest', 'PreviewVideoRequest');
    console.log('     ✓ Minimal preview request (metadata only) accepted');
  }

  // ===== PreviewVideoResponse Tests =====

  async testValidPreviewVideoResponse() {
    const validResponse = {
      success: true,
      preview: {
        metadata: {
          youtubeId: 'dQw4w9WgXcQ',
          title: 'Test Video',
          channelTitle: 'Channel',
          publishedAt: '2024-01-15T10:30:00Z',
          duration: 300,
          thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
          canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
        },
        aiInsights: {
          summary: 'AI-generated summary...',
          suggestedCategory: 'Programming',
          generatedTags: ['javascript', 'tutorial'],
          confidence: 0.85
        },
        userInputs: {
          collections: ['javascript'],
          tags: ['custom-tag'],
          notes: 'My notes'
        },
        validation: {
          isValid: true,
          errors: [],
          isDuplicate: false,
          existingEntryId: null
        }
      }
    };

    this.validateSchema(validResponse, 'definitions.PreviewVideoResponse', 'PreviewVideoResponse');
    console.log('     ✓ Valid preview response accepted');
  }

  async testPreviewVideoResponseWithDuplicate() {
    const duplicateResponse = {
      success: true,
      preview: {
        metadata: {
          youtubeId: 'dQw4w9WgXcQ',
          title: 'Duplicate Video',
          channelTitle: 'Channel',
          publishedAt: '2024-01-15T10:30:00Z',
          duration: 300,
          thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
          canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
        },
        aiInsights: {
          summary: null,
          suggestedCategory: null,
          generatedTags: [],
          confidence: 0
        },
        userInputs: {
          collections: ['test'],
          tags: [],
          notes: ''
        },
        validation: {
          isValid: false,
          errors: [
            { field: 'youtubeId', message: 'Video already exists in library' }
          ],
          isDuplicate: true,
          existingEntryId: 'video_12345'
        }
      }
    };

    this.validateSchema(duplicateResponse, 'definitions.PreviewVideoResponse', 'PreviewVideoResponse');
    console.log('     ✓ Preview response with duplicate detection accepted');
  }

  async testPreviewVideoResponseError() {
    const errorResponse = {
      success: false,
      error: 'Failed to generate preview: Ollama connection timeout'
    };

    this.validateSchema(errorResponse, 'definitions.PreviewVideoResponse', 'PreviewVideoResponse');
    console.log('     ✓ Preview error response accepted');
  }

  // ===== RegenerateAIRequest Tests =====

  async testValidRegenerateAIRequest() {
    const validRequest = {
      videoEntryId: 'video_12345',
      feedback: 'Make the summary more technical and focus on implementation details',
      options: {
        regenerateSummary: true,
        regenerateCategory: false,
        regenerateTags: false
      }
    };

    this.validateSchema(validRequest, 'definitions.RegenerateAIRequest', 'RegenerateAIRequest');
    console.log('     ✓ Valid regenerate request accepted');
  }

  async testMinimalRegenerateAIRequest() {
    const minimalRequest = {
      videoEntryId: 'video_12346'
    };

    this.validateSchema(minimalRequest, 'definitions.RegenerateAIRequest', 'RegenerateAIRequest');
    console.log('     ✓ Minimal regenerate request (ID only) accepted');
  }

  async testRegenerateAIRequestFeedbackTooLong() {
    const feedback = 'x'.repeat(2001); // Exceeds maxLength of 2000
    const invalidRequest = {
      videoEntryId: 'video_12347',
      feedback
    };

    try {
      this.validateSchema(invalidRequest, 'definitions.RegenerateAIRequest', 'RegenerateAIRequest');
      throw new Error('Should have rejected feedback exceeding 2000 characters');
    } catch (error) {
      if (!error.message.includes('exceeds maximum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected feedback exceeding 2000 characters');
  }

  // ===== RegenerateAIResponse Tests =====

  async testValidRegenerateAIResponse() {
    const validResponse = {
      success: true,
      aiInsights: {
        summary: 'Updated technical summary focusing on implementation...',
        suggestedCategory: 'Programming',
        generatedTags: ['javascript', 'async', 'implementation'],
        confidence: 0.91
      }
    };

    this.validateSchema(validResponse, 'definitions.RegenerateAIResponse', 'RegenerateAIResponse');
    console.log('     ✓ Valid regenerate response accepted');
  }

  async testRegenerateAIResponseError() {
    const errorResponse = {
      success: false,
      error: 'Regeneration failed: Ollama service unavailable'
    };

    this.validateSchema(errorResponse, 'definitions.RegenerateAIResponse', 'RegenerateAIResponse');
    console.log('     ✓ Regenerate error response accepted');
  }

  // ===== Edge Cases =====

  async testMaxLengthConstraints() {
    const request = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'x'.repeat(200), // Max 200 characters
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['default'],
      tags: Array.from({ length: 20 }, (_, i) => 'x'.repeat(50)), // 20 tags at max 50 chars each
      notes: 'x'.repeat(10000), // Max 10000 characters
      aiOptions: {
        guidance: 'x'.repeat(1000) // Max 1000 characters
      }
    };

    this.validateSchema(request, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
    console.log('     ✓ Request at maximum length constraints accepted');
  }

  async testExceedMaxLengthConstraints() {
    const request = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'x'.repeat(201), // Exceeds max 200 characters
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['default']
    };

    try {
      this.validateSchema(request, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
      throw new Error('Should have rejected title exceeding 200 characters');
    } catch (error) {
      if (!error.message.includes('exceeds maximum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected request exceeding maximum length constraints');
  }

  async testZeroDurationVideo() {
    const request = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Zero Duration Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 0, // Minimum 0 allowed
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['default']
    };

    this.validateSchema(request, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
    console.log('     ✓ Zero duration video accepted (edge case)');
  }

  async testNegativeDurationVideo() {
    const request = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Negative Duration Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: -1, // Below minimum of 0
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      collections: ['default']
    };

    try {
      this.validateSchema(request, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
      throw new Error('Should have rejected negative duration');
    } catch (error) {
      if (!error.message.includes('below minimum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected negative duration value');
  }

  async testYouTubeShortsUrl() {
    const request = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'YouTube Shorts Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 30,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' // Standard format for shorts
      },
      collections: ['default']
    };

    this.validateSchema(request, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
    console.log('     ✓ YouTube Shorts canonical URL accepted');
  }

  async testYouTubeShareUrl() {
    const request = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Shared Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://youtu.be/dQw4w9WgXcQ' // Share link format
      },
      collections: ['default']
    };

    this.validateSchema(request, 'definitions.SaveVideoRequest', 'SaveVideoRequest');
    console.log('     ✓ YouTube share link (youtu.be) accepted');
  }

  // ===== PreviewData Schema Tests (Feature 004) =====

  async testValidPreviewData() {
    const validPreviewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'JavaScript Tutorial',
        channelTitle: 'Code Academy',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 720, // NOTE: This is 'duration', not 'durationSeconds' yet
        description: 'Learn JavaScript basics',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        viewCount: 10000
      },
      aiInsights: {
        summary: 'This video covers JavaScript fundamentals...',
        suggestedCategory: 'Programming',
        generatedTags: ['javascript', 'tutorial', 'web-dev'],
        confidence: 0.87,
        processingStatus: 'complete',
        generatedAt: '2024-01-15T11:00:00Z'
      },
      userInputs: {
        collections: ['javascript-tutorials'],
        tags: ['beginner', 'javascript'],
        notes: 'Great introduction to JS',
        naturalLanguageInput: 'Focus on basics',
        findConnections: true
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    this.validateSchema(validPreviewData, 'previewData', 'PreviewData');
    console.log('     ✓ Valid preview data with all fields accepted');
  }

  async testMinimalPreviewData() {
    const minimalPreviewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Test Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 300,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      userInputs: {
        collections: ['default'],
        tags: [],
        notes: ''
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    this.validateSchema(minimalPreviewData, 'previewData', 'PreviewData');
    console.log('     ✓ Minimal preview data (required fields only) accepted');
  }

  async testPreviewDataOfflineMode() {
    const offlinePreviewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Offline Save Test',
        channelTitle: 'Test Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 180,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      aiInsights: null, // Ollama offline
      userInputs: {
        collections: ['uncategorized'],
        tags: [],
        notes: ''
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    this.validateSchema(offlinePreviewData, 'previewData', 'PreviewData');
    console.log('     ✓ Preview data with null aiInsights (offline mode) accepted');
  }

  async testPreviewDataWithDuplicate() {
    const duplicatePreviewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Duplicate Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 240,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      userInputs: {
        collections: ['default'],
        tags: [],
        notes: ''
      },
      validation: {
        isValid: false,
        errors: [
          { field: 'youtubeId', message: 'Video already exists in library' }
        ],
        isDuplicate: true
      }
    };

    this.validateSchema(duplicatePreviewData, 'previewData', 'PreviewData');
    console.log('     ✓ Preview data with duplicate detection accepted');
  }

  async testPreviewDataMissingRequired() {
    const invalidPreviewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video'
        // Missing: channelTitle, publishedAt, duration, thumbnailUrl, canonicalUrl
      },
      userInputs: {
        collections: ['default'],
        tags: [],
        notes: ''
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    try {
      this.validateSchema(invalidPreviewData, 'previewData', 'PreviewData');
      throw new Error('Should have rejected missing required metadata fields');
    } catch (error) {
      if (!error.message.includes('Missing required field') && !error.message.includes('Missing required nested field')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected preview data with missing required metadata');
  }

  async testPreviewDataEmptyCollections() {
    const invalidPreviewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      userInputs: {
        collections: [], // Empty array (minItems: 1)
        tags: [],
        notes: ''
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    try {
      this.validateSchema(invalidPreviewData, 'previewData', 'PreviewData');
      throw new Error('Should have rejected empty collections array');
    } catch (error) {
      if (!error.message.includes('below minimum')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected preview data with empty collections array');
  }

  async testPreviewDataInvalidYouTubeId() {
    const invalidPreviewData = {
      metadata: {
        youtubeId: 'invalid', // Not 11 characters
        title: 'Test Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/invalid/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=invalid'
      },
      userInputs: {
        collections: ['default'],
        tags: [],
        notes: ''
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    try {
      this.validateSchema(invalidPreviewData, 'previewData', 'PreviewData');
      throw new Error('Should have rejected invalid YouTube ID');
    } catch (error) {
      if (!error.message.includes('pattern')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected preview data with invalid YouTube ID pattern');
  }

  async testPreviewDataCategoryAsName() {
    const previewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 300,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      aiInsights: {
        summary: 'Test summary',
        suggestedCategory: 'Programming', // Category NAME, not ID
        generatedTags: ['tag1', 'tag2'], // Tag NAMES, not IDs
        confidence: 0.8,
        processingStatus: 'complete',
        generatedAt: '2024-01-15T11:00:00Z'
      },
      userInputs: {
        collections: ['default'],
        tags: ['user-tag'], // Tag NAMES
        notes: 'Test notes'
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      }
    };

    this.validateSchema(previewData, 'previewData', 'PreviewData');
    console.log('     ✓ Preview data uses category/tag NAMES (not IDs) as expected');
  }

  async testPreviewDataWithVideoEntryId() {
    const editingPreviewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Editing Existing Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 360,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      userInputs: {
        collections: ['default'],
        tags: [],
        notes: 'Updated notes'
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      },
      videoEntryId: '550e8400-e29b-41d4-a716-446655440000' // UUID format
    };

    this.validateSchema(editingPreviewData, 'previewData', 'PreviewData');
    console.log('     ✓ Preview data with videoEntryId (edit mode) accepted');
  }

  async testPreviewDataInvalidVideoEntryId() {
    const invalidPreviewData = {
      metadata: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Channel',
        publishedAt: '2024-01-15T10:30:00Z',
        duration: 120,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
        canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
      },
      userInputs: {
        collections: ['default'],
        tags: [],
        notes: ''
      },
      validation: {
        isValid: true,
        errors: [],
        isDuplicate: false
      },
      videoEntryId: 'not-a-uuid' // Invalid UUID format
    };

    try {
      this.validateSchema(invalidPreviewData, 'previewData', 'PreviewData');
      throw new Error('Should have rejected invalid UUID format');
    } catch (error) {
      if (!error.message.includes('pattern')) {
        throw error;
      }
    }
    console.log('     ✓ Rejected preview data with invalid UUID format');
  }

  // ===== Test Runner =====

  async runAllTests() {
    console.log('\n📋 Save Video Contract Test Suite');
    console.log('='.repeat(50));

    // VideoMetadata Tests
    await this.runTest('Valid VideoMetadata', () => this.testValidVideoMetadata());
    await this.runTest('Invalid YouTube ID', () => this.testInvalidYouTubeId());
    await this.runTest('Missing Required Metadata', () => this.testMissingRequiredMetadata());
    await this.runTest('Invalid Canonical URL', () => this.testInvalidCanonicalUrl());

    // SaveVideoRequest Tests
    await this.runTest('Valid SaveVideoRequest', () => this.testValidSaveVideoRequest());
    await this.runTest('Minimal SaveVideoRequest', () => this.testMinimalSaveVideoRequest());
    await this.runTest('Too Many Collections', () => this.testSaveVideoRequestTooManyCollections());
    await this.runTest('Empty Collections Array', () => this.testSaveVideoRequestEmptyCollections());
    await this.runTest('Too Many Tags', () => this.testSaveVideoRequestTooManyTags());
    await this.runTest('Invalid Preferred Direction', () => this.testSaveVideoRequestInvalidPreferredDirection());

    // SaveVideoResponse Tests
    await this.runTest('Valid SaveVideoResponse', () => this.testValidSaveVideoResponse());
    await this.runTest('Response With Warnings', () => this.testSaveVideoResponseWithWarnings());
    await this.runTest('Save Error Response', () => this.testSaveVideoResponseError());
    await this.runTest('Invalid Processing Status', () => this.testSaveVideoResponseInvalidProcessingStatus());
    await this.runTest('Invalid Confidence Value', () => this.testSaveVideoResponseInvalidConfidence());

    // PreviewVideoRequest Tests
    await this.runTest('Valid PreviewVideoRequest', () => this.testValidPreviewVideoRequest());
    await this.runTest('Minimal PreviewVideoRequest', () => this.testMinimalPreviewVideoRequest());

    // PreviewVideoResponse Tests
    await this.runTest('Valid PreviewVideoResponse', () => this.testValidPreviewVideoResponse());
    await this.runTest('Preview With Duplicate', () => this.testPreviewVideoResponseWithDuplicate());
    await this.runTest('Preview Error Response', () => this.testPreviewVideoResponseError());

    // RegenerateAIRequest Tests
    await this.runTest('Valid RegenerateAIRequest', () => this.testValidRegenerateAIRequest());
    await this.runTest('Minimal RegenerateAIRequest', () => this.testMinimalRegenerateAIRequest());
    await this.runTest('Feedback Too Long', () => this.testRegenerateAIRequestFeedbackTooLong());

    // RegenerateAIResponse Tests
    await this.runTest('Valid RegenerateAIResponse', () => this.testValidRegenerateAIResponse());
    await this.runTest('Regenerate Error Response', () => this.testRegenerateAIResponseError());

    // Edge Cases
    await this.runTest('Max Length Constraints', () => this.testMaxLengthConstraints());
    await this.runTest('Exceed Max Length', () => this.testExceedMaxLengthConstraints());
    await this.runTest('Zero Duration Video', () => this.testZeroDurationVideo());
    await this.runTest('Negative Duration', () => this.testNegativeDurationVideo());
    await this.runTest('YouTube Shorts URL', () => this.testYouTubeShortsUrl());
    await this.runTest('YouTube Share URL', () => this.testYouTubeShareUrl());

    // PreviewData Schema Tests (Feature 004)
    await this.runTest('Valid PreviewData', () => this.testValidPreviewData());
    await this.runTest('Minimal PreviewData', () => this.testMinimalPreviewData());
    await this.runTest('PreviewData Offline Mode', () => this.testPreviewDataOfflineMode());
    await this.runTest('PreviewData With Duplicate', () => this.testPreviewDataWithDuplicate());
    await this.runTest('PreviewData Missing Required', () => this.testPreviewDataMissingRequired());
    await this.runTest('PreviewData Empty Collections', () => this.testPreviewDataEmptyCollections());
    await this.runTest('PreviewData Invalid YouTube ID', () => this.testPreviewDataInvalidYouTubeId());
    await this.runTest('PreviewData Category As Name', () => this.testPreviewDataCategoryAsName());
    await this.runTest('PreviewData With VideoEntryId', () => this.testPreviewDataWithVideoEntryId());
    await this.runTest('PreviewData Invalid VideoEntryId', () => this.testPreviewDataInvalidVideoEntryId());

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'SaveVideo',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export { SaveVideoContractTestSuite };
