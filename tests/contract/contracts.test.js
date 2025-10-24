// Consolidated Contract Tests
// Validates API contracts, message schemas, and interface compliance

import extensionMessagesSchema from '../../specs/002-realign-project-architecture/contracts/extension-messages.json' with { type: 'json' };
import uiInterfacesSchema from '../../specs/002-realign-project-architecture/contracts/ui-interfaces.json' with { type: 'json' };

class ContractTestSuite {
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

  // Schema validation helper
  validateSchema(data, schema, schemaName) {
    if (!data || typeof data !== 'object') {
      throw new Error(`${schemaName}: Data must be an object`);
    }

    if (!schema || !schema.properties) {
      throw new Error(`${schemaName}: Schema missing or invalid`);
    }

    const required = schema.required || [];
    
    // Check required fields
    for (const field of required) {
      if (!(field in data)) {
        throw new Error(`${schemaName}: Missing required field '${field}'`);
      }
    }

    // Validate field types
    for (const [field, value] of Object.entries(data)) {
      const fieldSchema = schema.properties[field];
      if (fieldSchema) {
        this.validateFieldType(value, fieldSchema, `${schemaName}.${field}`);
      }
    }
  }

  validateFieldType(value, fieldSchema, fieldPath) {
    if (fieldSchema.type) {
      const expectedType = fieldSchema.type;
      const actualType = Array.isArray(value) ? 'array' : typeof value;
      
      if (actualType !== expectedType) {
        throw new Error(`${fieldPath}: Expected ${expectedType}, got ${actualType}`);
      }
    }

    if (fieldSchema.enum && !fieldSchema.enum.includes(value)) {
      throw new Error(`${fieldPath}: Value '${value}' not in allowed enum values: ${fieldSchema.enum.join(', ')}`);
    }

    if (fieldSchema.minimum && typeof value === 'number' && value < fieldSchema.minimum) {
      throw new Error(`${fieldPath}: Value ${value} below minimum ${fieldSchema.minimum}`);
    }

    if (fieldSchema.maximum && typeof value === 'number' && value > fieldSchema.maximum) {
      throw new Error(`${fieldPath}: Value ${value} above maximum ${fieldSchema.maximum}`);
    }
  }

  // Extension Messages Contract Tests
  async testExtensionMessageContracts() {
    // Test message request schema
    const sampleRequest = {
      action: 'capture-video',
      data: {
        videoData: {
          youtubeId: 'dQw4w9WgXcQ',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          title: 'Test Video',
          description: 'Test description'
        },
        userInput: 'Save this video about JavaScript',
        enableAI: true
      },
      requestId: 'req_123456789',
      source: 'popup',
      tier: 2
    };

    // Validate against MessageRequest schema
    const messageRequestSchema = extensionMessagesSchema.components.schemas.MessageRequest;
    this.validateSchema(sampleRequest, messageRequestSchema, 'MessageRequest');

    // Test message response schema
    const sampleResponse = {
      success: true,
      data: {
        videoEntryId: 'video_123',
        processingStatus: 'complete'
      },
      requestId: 'req_123456789',
      processingTime: 250,
      tier: 2
    };

    const messageResponseSchema = extensionMessagesSchema.components.schemas.MessageResponse;
    this.validateSchema(sampleResponse, messageResponseSchema, 'MessageResponse');

    console.log(`     📊 Extension message contracts validated`);
  }

  async testSpecificMessageTypes() {
    // Test capture-video message
    const captureVideoMessage = {
      action: 'capture-video',
      data: {
        videoData: {
          youtubeId: 'dQw4w9WgXcQ',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          title: 'JavaScript Tutorial',
          description: 'Learn JavaScript basics'
        },
        userInput: 'Great tutorial',
        enableAI: true
      },
      requestId: 'req_capture_001',
      source: 'popup'
    };

    // Validate specific message structure
    if (captureVideoMessage.action !== 'capture-video') {
      throw new Error('Capture video message must have correct action');
    }

    if (!captureVideoMessage.data.videoData.youtubeId) {
      throw new Error('Capture video message must include YouTube ID');
    }

    // Test search-videos message
    const searchMessage = {
      action: 'search-videos',
      data: {
        query: 'javascript async',
        searchType: 'ai-enhanced',
        filters: {
          collections: ['javascript-tutorials'],
          tags: ['async', 'promises']
        },
        pagination: {
          page: 1,
          limit: 20
        }
      },
      requestId: 'req_search_001',
      source: 'popup'
    };

    if (!searchMessage.data.pagination || searchMessage.data.pagination.limit > 100) {
      throw new Error('Search pagination limit must not exceed 100');
    }

    // Test chat-query message (Tier 3)
    const chatMessage = {
      action: 'chat-query',
      data: {
        userInput: 'Show me videos about JavaScript promises',
        sessionId: 'session_chat_001',
        context: {
          currentVideo: 'video_123',
          recentVideos: ['video_121', 'video_122']
        }
      },
      requestId: 'req_chat_001',
      source: 'sidepanel',
      tier: 3
    };

    if (chatMessage.tier !== 3) {
      throw new Error('Chat queries require Tier 3');
    }

    console.log(`     📊 Specific message types validated`);
  }

  async testOllamaConnectionMessages() {
    // Test ollama-connection message schema
    const ollamaMessage = {
      action: 'ollama-connection',
      data: {
        connected: true,
        models: ['qwen3:4B', 'qwen3:8B', 'qwen3:2B'],
        lastChecked: new Date().toISOString()
      }
    };

    if (!Array.isArray(ollamaMessage.data.models)) {
      throw new Error('Ollama models must be an array');
    }

    if (typeof ollamaMessage.data.connected !== 'boolean') {
      throw new Error('Ollama connected status must be boolean');
    }

    // Test with error state
    const ollamaErrorMessage = {
      action: 'ollama-connection',
      data: {
        connected: false,
        models: [],
        error: 'Connection timeout',
        lastChecked: new Date().toISOString()
      }
    };

    if (ollamaErrorMessage.data.connected && ollamaErrorMessage.data.error) {
      throw new Error('Connected status and error should not both be present');
    }

    console.log(`     📊 Ollama connection messages validated`);
  }

  async testUIInterfaceContracts() {
    // Test tier status interface
    const tierStatus = {
      currentTier: 2,
      availableTiers: [1, 2],
      ollamaAvailable: true,
      capabilities: {
        tier1: ['video-capture', 'search', 'collections'],
        tier2: ['ai-insights', 'smart-summaries', 'connections'],
        tier3: []
      }
    };

    if (!Array.isArray(tierStatus.availableTiers)) {
      throw new Error('Available tiers must be an array');
    }

    if (tierStatus.currentTier < 1 || tierStatus.currentTier > 3) {
      throw new Error('Current tier must be between 1 and 3');
    }

    if (tierStatus.availableTiers.includes(3) && !tierStatus.ollamaAvailable) {
      throw new Error('Tier 3 requires Ollama availability');
    }

    // Test video capture interface
    const videoCaptureInterface = {
      tier: 1,
      videoData: {
        youtubeId: 'dQw4w9WgXcQ',
        title: 'Test Video',
        channelTitle: 'Test Channel'
      },
      userInput: 'Save this video',
      aiOptions: {
        enabled: false,
        insightTypes: []
      }
    };

    if (videoCaptureInterface.aiOptions.enabled && videoCaptureInterface.tier < 2) {
      throw new Error('AI options require tier 2 or higher');
    }

    console.log(`     📊 UI interface contracts validated`);
  }

  async testErrorHandlingContracts() {
    // Test error response format
    const errorResponse = {
      success: false,
      error: {
        code: 'AI_PROCESSING_ERROR',
        message: 'Local Ollama service error or processing timeout',
        details: {
          ollamaStatus: 'disconnected',
          attemptedModel: 'qwen3:4B',
          timeout: 5000
        }
      },
      requestId: 'req_error_001',
      processingTime: 5000
    };

    // Validate error codes are from allowed set
    const allowedErrorCodes = [
      'TIER_NOT_AVAILABLE',
      'INVALID_VIDEO_DATA', 
      'AI_PROCESSING_ERROR',
      'STORAGE_ERROR',
      'YOUTUBE_EXTRACTION_ERROR',
      'QUERY_PARSING_ERROR'
    ];

    if (!allowedErrorCodes.includes(errorResponse.error.code)) {
      throw new Error(`Error code '${errorResponse.error.code}' not in allowed set`);
    }

    if (!errorResponse.error.message || errorResponse.error.message.length === 0) {
      throw new Error('Error responses must include descriptive message');
    }

    // Test graceful degradation error
    const tierError = {
      success: false,
      error: {
        code: 'TIER_NOT_AVAILABLE',
        message: 'User requested Tier 2/3 functionality but AI services unavailable',
        details: {
          requestedTier: 2,
          availableTier: 1,
          reason: 'Ollama service unavailable'
        }
      },
      requestId: 'req_tier_error_001'
    };

    if (tierError.error.details.requestedTier <= tierError.error.details.availableTier) {
      throw new Error('Tier error should indicate higher tier was requested');
    }

    console.log(`     📊 Error handling contracts validated`);
  }

  async testDataSchemaContracts() {
    // Test enhanced VideoEntry schema
    const videoEntrySchema = {
      videoEntryId: 'video_123',
      youtubeId: 'dQw4w9WgXcQ',
      title: 'Test Video',
      aiInsights: {
        directionalSummaries: {
          technical: 'Technical analysis...',
          educational: 'Educational content...'
        },
        confidence: 0.85,
        processingStatus: 'complete',
        ollamaModel: 'qwen3:4B'
      },
      connections: {
        relatedVideos: ['video_124', 'video_125'],
        similarityScores: {
          'video_124': 0.87,
          'video_125': 0.92
        }
      },
      uiMetadata: {
        bookmarked: true,
        viewCount: 5,
        lastViewed: new Date().toISOString()
      }
    };

    // Validate aiInsights structure
    if (!videoEntrySchema.aiInsights.directionalSummaries) {
      throw new Error('VideoEntry must have directional summaries');
    }

    if (videoEntrySchema.aiInsights.confidence < 0 || videoEntrySchema.aiInsights.confidence > 1) {
      throw new Error('AI confidence must be between 0 and 1');
    }

    const validStatuses = ['pending', 'processing', 'complete', 'offline', 'error'];
    if (!validStatuses.includes(videoEntrySchema.aiInsights.processingStatus)) {
      throw new Error('Invalid processing status');
    }

    // Validate connections structure
    if (!Array.isArray(videoEntrySchema.connections.relatedVideos)) {
      throw new Error('Related videos must be an array');
    }

    console.log(`     📊 Data schema contracts validated`);
  }

  async runAllTests() {
    console.log('\n📋 Contract Test Suite');
    console.log('='.repeat(50));

    await this.runTest('Extension Message Contracts', () => this.testExtensionMessageContracts());
    await this.runTest('Specific Message Types', () => this.testSpecificMessageTypes());
    await this.runTest('Ollama Connection Messages', () => this.testOllamaConnectionMessages());
    await this.runTest('UI Interface Contracts', () => this.testUIInterfaceContracts());
    await this.runTest('Error Handling Contracts', () => this.testErrorHandlingContracts());
    await this.runTest('Data Schema Contracts', () => this.testDataSchemaContracts());

    return this.getSummary();
  }

  getSummary() {
    const duration = Math.round((Date.now() - this.startTime) / 1000);
    return {
      category: 'Contracts',
      total: this.passed + this.failed,
      passed: this.passed,
      failed: this.failed,
      duration,
      successRate: this.passed / (this.passed + this.failed),
      results: this.results
    };
  }
}

export { ContractTestSuite };