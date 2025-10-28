/**
 * Integration Test: ToolCallingAgent with Real Ollama + Mock DB
 * 
 * Tests the complete native tool calling implementation:
 * - Real Ollama API with native tool calling support
 * - Mock database populated with sample videos
 * - End-to-end tool execution (semantic_search, get_detailed_chunks, compare_perspectives)
 * - Validates native API integration eliminates JSON parsing
 * 
 * Prerequisites:
 * - Ollama running locally (http://127.0.0.1:11434)
 * - qwen2.5:7b model pulled (or qwen2.5:14b for better results)
 * 
 * Run: node tests/integration/tool-calling-agent-real-ollama.test.js
 */

import mockIDB from '../mocks/idb-mock.js';
import { ToolCallingAgent } from '../../services/ToolCallingAgent.js';
import { OllamaAPIClient } from '../../services/OllamaAPIClient.js';
import { EmbeddingService } from '../../services/EmbeddingService.js';
import { EmbeddingStore } from '../../services/EmbeddingStore.js';
import { VideoEntryRepository } from '../../models/VideoEntryRepository.js';
import { TranscriptChunkRepository } from '../../models/TranscriptChunkRepository.js';

// Setup mock IDB for Node.js environment
if (typeof globalThis.mockIDB === 'undefined') {
  globalThis.mockIDB = mockIDB;
  globalThis.indexedDB = {
    open: (name, version) => mockIDB.openDB(name, version, {})
  };
}

// Sample video data with embeddings
const SAMPLE_VIDEOS = [
  {
    videoEntryId: 'vid-1',
    youtubeId: 'dQw4w9WgXcQ',
    title: 'Understanding Neural Networks',
    channelTitle: 'AI Explained',
    description: 'Deep dive into how neural networks learn through backpropagation',
    summary: 'This video explains neural networks, covering basic concepts like neurons, layers, and activation functions. It demonstrates how backpropagation works through gradient descent, showing mathematical foundations and practical examples. The video also discusses common architectures like CNNs and RNNs.',
    sections: [
      {
        sectionId: 'sec-1-1',
        title: 'Introduction to Neural Networks',
        content: 'Neural networks are inspired by biological neurons. Each artificial neuron receives inputs, applies weights, and produces an output through an activation function.',
        embedding: new Float32Array(768).fill(0.1) // Simplified for demo
      },
      {
        sectionId: 'sec-1-2',
        title: 'Backpropagation Explained',
        content: 'Backpropagation is the algorithm that trains neural networks. It calculates gradients by propagating errors backward through the network, then updates weights using gradient descent.',
        embedding: new Float32Array(768).fill(0.15)
      }
    ],
    embedding: new Float32Array(768).fill(0.12),
    createdAt: new Date('2025-10-01'),
    tags: ['machine-learning', 'neural-networks']
  },
  {
    videoEntryId: 'vid-2',
    youtubeId: 'abc123xyz',
    title: 'Transformer Architecture Deep Dive',
    channelTitle: 'ML Theory',
    description: 'Complete explanation of the Transformer architecture and attention mechanism',
    summary: 'This video breaks down the Transformer architecture introduced in "Attention is All You Need". It covers self-attention mechanisms, multi-head attention, positional encoding, and how transformers revolutionized NLP. Examples include BERT and GPT models.',
    sections: [
      {
        sectionId: 'sec-2-1',
        title: 'Self-Attention Mechanism',
        content: 'Self-attention allows the model to weigh the importance of different words in a sequence. Each word attends to all other words, creating rich contextual representations.',
        embedding: new Float32Array(768).fill(0.2)
      },
      {
        sectionId: 'sec-2-2',
        title: 'Multi-Head Attention',
        content: 'Multi-head attention runs multiple attention mechanisms in parallel. This allows the model to focus on different aspects of the input simultaneously, improving representation quality.',
        embedding: new Float32Array(768).fill(0.25)
      }
    ],
    embedding: new Float32Array(768).fill(0.22),
    createdAt: new Date('2025-10-05'),
    tags: ['transformers', 'attention', 'nlp']
  },
  {
    videoEntryId: 'vid-3',
    youtubeId: 'def456uvw',
    title: 'Convolutional Neural Networks for Computer Vision',
    channelTitle: 'Deep Learning Basics',
    description: 'How CNNs process images through convolution and pooling layers',
    summary: 'This video explains Convolutional Neural Networks (CNNs) and their application to computer vision. Topics include convolutional layers, pooling, feature maps, and architectures like ResNet and VGG. Practical examples show image classification and object detection.',
    sections: [
      {
        sectionId: 'sec-3-1',
        title: 'Convolutional Layers',
        content: 'Convolutional layers apply filters to detect features like edges, textures, and patterns. Filters slide across the input image, creating feature maps that capture spatial hierarchies.',
        embedding: new Float32Array(768).fill(0.18)
      },
      {
        sectionId: 'sec-3-2',
        title: 'Pooling and Feature Extraction',
        content: 'Pooling layers reduce spatial dimensions while retaining important features. Max pooling and average pooling help create translation-invariant representations.',
        embedding: new Float32Array(768).fill(0.16)
      }
    ],
    embedding: new Float32Array(768).fill(0.17),
    createdAt: new Date('2025-10-10'),
    tags: ['computer-vision', 'cnn', 'neural-networks']
  }
];

// Sample transcript chunks
const SAMPLE_CHUNKS = [
  {
    chunkId: 'chunk-1-1',
    videoId: 'vid-1',
    text: 'A neural network consists of interconnected layers: input layer, hidden layers, and output layer. Each neuron in a layer connects to neurons in the next layer through weighted connections.',
    startTime: 120,
    endTime: 145,
    embedding: new Float32Array(768).fill(0.11)
  },
  {
    chunkId: 'chunk-1-2',
    videoId: 'vid-1',
    text: 'Backpropagation works by computing the gradient of the loss function with respect to each weight. It uses the chain rule to efficiently calculate these gradients layer by layer.',
    startTime: 320,
    endTime: 345,
    embedding: new Float32Array(768).fill(0.14)
  },
  {
    chunkId: 'chunk-2-1',
    videoId: 'vid-2',
    text: 'The attention mechanism calculates three vectors for each input: Query, Key, and Value. Attention scores are computed by taking the dot product of Query and Key vectors.',
    startTime: 180,
    endTime: 210,
    embedding: new Float32Array(768).fill(0.21)
  },
  {
    chunkId: 'chunk-2-2',
    videoId: 'vid-2',
    text: 'Multi-head attention splits the embedding space into multiple heads. Each head learns different relationships, and outputs are concatenated before final projection.',
    startTime: 420,
    endTime: 450,
    embedding: new Float32Array(768).fill(0.24)
  }
];

// Populate mock database
async function populateDatabase() {
  console.log('📦 Populating mock database...\n');
  
  // Initialize database with proper schema
  const db = await mockIDB.openDB('YouTubeCollections', 8, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('videoEntries')) {
        db.createObjectStore('videoEntries', { keyPath: 'videoEntryId' });
      }
      if (!db.objectStoreNames.contains('transcriptChunks')) {
        db.createObjectStore('transcriptChunks', { keyPath: 'chunkId' });
      }
    }
  });
  
  // Add videos directly to mock store
  for (const video of SAMPLE_VIDEOS) {
    await db.add('videoEntries', video);
    console.log(`  ✅ Added video: ${video.title}`);
  }
  
  // Add transcript chunks directly to mock store
  for (const chunk of SAMPLE_CHUNKS) {
    await db.add('transcriptChunks', chunk);
  }
  console.log(`  ✅ Added ${SAMPLE_CHUNKS.length} transcript chunks`);
  console.log('');
}

// Check Ollama availability
async function checkOllama() {
  console.log('🔍 Checking Ollama availability...\n');
  try {
    const response = await fetch('http://127.0.0.1:11434/api/tags');
    if (!response.ok) {
      throw new Error(`Ollama returned ${response.status}`);
    }
    const data = await response.json();
    const models = data.models || [];
    
    console.log(`  ✅ Ollama is running`);
    console.log(`  📚 Available models: ${models.length}`);
    
    // Check for recommended models
    const qwen25_7b = models.find(m => m.name.includes('qwen2.5:7b'));
    const qwen25_14b = models.find(m => m.name.includes('qwen2.5:14b'));
    const qwen25_latest = models.find(m => m.name.includes('qwen2.5'));
    
    if (qwen25_14b) {
      console.log(`  ⭐ Using qwen2.5:14b (best tool calling performance)`);
      return 'qwen2.5:14b';
    } else if (qwen25_7b) {
      console.log(`  ⭐ Using qwen2.5:7b (good tool calling support)`);
      return 'qwen2.5:7b';
    } else if (qwen25_latest) {
      console.log(`  ⭐ Using qwen2.5 (latest version)`);
      return 'qwen2.5';
    } else {
      console.log(`  ⚠️  No Qwen2.5 model found. Available models:`);
      models.forEach(m => console.log(`      - ${m.name}`));
      console.log(`\n  💡 Recommend: ollama pull qwen2.5:7b`);
      return null;
    }
  } catch (error) {
    console.log(`  ❌ Ollama not available: ${error.message}`);
    console.log(`  💡 Start Ollama: ollama serve`);
    return null;
  }
}

// Test 1: Semantic search tool
async function test_semanticSearch() {
  console.log('TEST 1: Semantic Search Tool');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  const agent = new ToolCallingAgent();
  
  // Override executeTool to log execution
  const originalExecuteTool = agent.executeTool.bind(agent);
  agent.executeTool = async function(toolName, params) {
    console.log(`  🔧 Executing tool: ${toolName}`);
    console.log(`  📋 Parameters: ${JSON.stringify(params, null, 2)}`);
    const result = await originalExecuteTool(toolName, params);
    console.log(`  ✅ Tool result: ${JSON.stringify(result, null, 2).substring(0, 200)}...`);
    return result;
  };
  
  try {
    const query = "How do neural networks learn?";
    console.log(`Query: "${query}"\n`);
    
    const startTime = Date.now();
    const result = await agent.executeQuery(query, 2); // Use tier 2 (7B model)
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log(`\n✅ TEST PASSED`);
    console.log(`Response: ${result.substring(0, 300)}...`);
    console.log(`Duration: ${duration}s\n`);
    
    return { passed: true, duration };
  } catch (error) {
    console.log(`\n❌ TEST FAILED: ${error.message}`);
    console.log(`Stack: ${error.stack}\n`);
    return { passed: false, error: error.message };
  }
}

// Test 2: Multi-step tool execution (semantic_search → get_detailed_chunks)
async function test_multiStepExecution() {
  console.log('TEST 2: Multi-Step Tool Execution');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  const agent = new ToolCallingAgent();
  
  // Track tool calls
  const toolCalls = [];
  const originalExecuteTool = agent.executeTool.bind(agent);
  agent.executeTool = async function(toolName, params) {
    toolCalls.push({ toolName, params });
    console.log(`  🔧 Tool #${toolCalls.length}: ${toolName}`);
    const result = await originalExecuteTool(toolName, params);
    return result;
  };
  
  try {
    const query = "Find videos about attention mechanism and get specific examples";
    console.log(`Query: "${query}"\n`);
    
    const startTime = Date.now();
    const result = await agent.executeQuery(query, 2);
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log(`\n  📊 Total tool calls: ${toolCalls.length}`);
    toolCalls.forEach((call, i) => {
      console.log(`     ${i + 1}. ${call.toolName}`);
    });
    
    const hasMultipleTools = toolCalls.length > 1;
    
    if (hasMultipleTools) {
      console.log(`\n✅ TEST PASSED - Multi-step execution working`);
    } else {
      console.log(`\n⚠️  TEST PARTIAL - Only 1 tool called (expected 2+)`);
    }
    
    console.log(`Response: ${result.substring(0, 300)}...`);
    console.log(`Duration: ${duration}s\n`);
    
    return { passed: hasMultipleTools, duration, toolCalls: toolCalls.length };
  } catch (error) {
    console.log(`\n❌ TEST FAILED: ${error.message}\n`);
    return { passed: false, error: error.message };
  }
}

// Test 3: Native API tool_calls response format
async function test_nativeToolCallsFormat() {
  console.log('TEST 3: Native API Tool Calls Format');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  try {
    const client = new OllamaAPIClient();
    
    // Simple tool definition
    const tools = [
      {
        type: "function",
        function: {
          name: "test_tool",
          description: "A test tool that returns a greeting",
          parameters: {
            type: "object",
            properties: {
              name: { type: "string", description: "Name to greet" }
            },
            required: ["name"]
          }
        }
      }
    ];
    
    const messages = [
      { role: "user", content: "Use the test_tool to greet Alice" }
    ];
    
    console.log(`  📤 Sending request with native tools parameter...`);
    
    const response = await client.chat('qwen2.5:7b', messages, { tools });
    
    console.log(`\n  📥 Response structure:`);
    console.log(`     - message.role: ${response.message?.role}`);
    console.log(`     - message.tool_calls: ${response.message?.tool_calls ? 'present' : 'missing'}`);
    
    if (response.message?.tool_calls && response.message.tool_calls.length > 0) {
      const toolCall = response.message.tool_calls[0];
      console.log(`\n  🔧 Tool Call Details:`);
      console.log(`     - function.name: ${toolCall.function?.name}`);
      console.log(`     - function.arguments: ${JSON.stringify(toolCall.function?.arguments)}`);
      
      const isValidFormat = (
        toolCall.function &&
        toolCall.function.name === 'test_tool' &&
        toolCall.function.arguments &&
        typeof toolCall.function.arguments === 'object'
      );
      
      if (isValidFormat) {
        console.log(`\n✅ TEST PASSED - Native tool_calls format correct`);
        return { passed: true };
      } else {
        console.log(`\n❌ TEST FAILED - Invalid tool_calls structure`);
        return { passed: false, error: 'Invalid structure' };
      }
    } else {
      console.log(`\n❌ TEST FAILED - No tool_calls in response`);
      console.log(`Full response: ${JSON.stringify(response, null, 2)}`);
      return { passed: false, error: 'No tool_calls' };
    }
  } catch (error) {
    console.log(`\n❌ TEST FAILED: ${error.message}`);
    console.log(`Stack: ${error.stack}\n`);
    return { passed: false, error: error.message };
  }
}

// Test 4: Compare with old manual parsing approach (validation)
async function test_noManualParsing() {
  console.log('TEST 4: Verify No Manual JSON Parsing');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  const agent = new ToolCallingAgent();
  
  // Check that deprecated methods don't exist
  const hasParseToolCall = typeof agent.parseToolCall === 'function';
  const hasBuildToolPrompt = typeof agent.buildToolPrompt === 'function';
  
  console.log(`  🔍 Checking for deprecated methods:`);
  console.log(`     - parseToolCall(): ${hasParseToolCall ? '❌ FOUND' : '✅ REMOVED'}`);
  console.log(`     - buildToolPrompt(): ${hasBuildToolPrompt ? '❌ FOUND' : '✅ REMOVED'}`);
  
  // Check tools are in OpenAI format
  const toolsAreArray = Array.isArray(agent.tools);
  const firstTool = agent.tools[0];
  const hasCorrectFormat = (
    firstTool &&
    firstTool.type === 'function' &&
    firstTool.function &&
    firstTool.function.name &&
    firstTool.function.parameters
  );
  
  console.log(`\n  📋 Tool definition format:`);
  console.log(`     - tools is Array: ${toolsAreArray ? '✅' : '❌'}`);
  console.log(`     - OpenAI format: ${hasCorrectFormat ? '✅' : '❌'}`);
  
  const allChecksPassed = (
    !hasParseToolCall &&
    !hasBuildToolPrompt &&
    toolsAreArray &&
    hasCorrectFormat
  );
  
  if (allChecksPassed) {
    console.log(`\n✅ TEST PASSED - Native API implementation confirmed`);
    console.log(`   (No manual JSON parsing, OpenAI-compatible format)`);
  } else {
    console.log(`\n❌ TEST FAILED - Deprecated code still present`);
  }
  
  console.log('');
  return { passed: allChecksPassed };
}

// Main test runner
async function runTests() {
  console.log('╔═══════════════════════════════════════════════════════════════╗');
  console.log('║  ToolCallingAgent Integration Tests (Real Ollama + Mock DB)  ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');
  
  // Check prerequisites
  const model = await checkOllama();
  if (!model) {
    console.log('\n❌ Tests aborted - Ollama not available\n');
    process.exit(1);
  }
  
  console.log('');
  
  // Populate database
  await populateDatabase();
  
  // Run tests
  const results = [];
  
  results.push(await test_noManualParsing());
  results.push(await test_nativeToolCallsFormat());
  results.push(await test_semanticSearch());
  results.push(await test_multiStepExecution());
  
  // Summary
  console.log('╔═══════════════════════════════════════════════════════════════╗');
  console.log('║  TEST SUMMARY                                                 ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');
  
  const passed = results.filter(r => r.passed).length;
  const total = results.length;
  
  console.log(`  Tests passed: ${passed}/${total}`);
  
  results.forEach((result, i) => {
    const testNum = i + 1;
    const status = result.passed ? '✅ PASS' : '❌ FAIL';
    const details = result.error ? ` (${result.error})` : 
                     result.duration ? ` (${result.duration}s)` : '';
    console.log(`  Test ${testNum}: ${status}${details}`);
  });
  
  if (passed === total) {
    console.log(`\n🎉 All tests passed! Native tool calling integration working.`);
    console.log(`   - Ollama native API confirmed`);
    console.log(`   - OpenAI-compatible format validated`);
    console.log(`   - Manual parsing code eliminated`);
    console.log(`   - Real model integration successful\n`);
    process.exit(0);
  } else {
    console.log(`\n⚠️  Some tests failed. See details above.\n`);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runTests().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}
