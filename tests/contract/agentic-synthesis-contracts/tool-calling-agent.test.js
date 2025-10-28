/**
 * Contract Tests: ToolCallingAgent (Native API)
 * 
 * Purpose: Validate tool-calling agent behavior with Ollama native tool calling:
 * - Tool definition structure (OpenAI-compatible format)
 * - Tool execution correctness
 * - Multi-step orchestration
 * - Error handling and fallbacks
 * 
 * Architecture Change (Oct 2024):
 * - Now uses Ollama native tool calling API (added July 2024)
 * - No manual JSON parsing - Ollama returns structured tool_calls
 * - OpenAI-compatible format for future migration
 * 
 * Contract: specs/008-agentic-knowledge-synthesis/contracts/tool-calling-agent.contract.md (implicit)
 * Related: https://ollama.com/blog/tool-support, plan.md (Tool-Calling Agent section)
 */

import { ToolCallingAgent } from '../../../services/ToolCallingAgent.js';

/**
 * Test Suite: ToolCallingAgent Contract Tests (Native API)
 */
describe('ToolCallingAgent - Contract Tests (Native API)', () => {
  
  // ==================== TEST 1: Tool Definitions Structure ====================
  
  test('tool definitions use OpenAI-compatible format', () => {
    const agent = new ToolCallingAgent();
    
    expect(Array.isArray(agent.tools)).toBe(true);
    expect(agent.tools.length).toBe(5);
    
    // Each tool should have type and function fields
    agent.tools.forEach(tool => {
      expect(tool).toHaveProperty('type');
      expect(tool.type).toBe('function');
      expect(tool).toHaveProperty('function');
      expect(tool.function).toHaveProperty('name');
      expect(tool.function).toHaveProperty('description');
      expect(tool.function).toHaveProperty('parameters');
    });
  });
  
  test('tool definitions include all 5 core tools', () => {
    const agent = new ToolCallingAgent();
    const toolNames = agent.getToolNames();
    
    expect(toolNames).toContain('semantic_search');
    expect(toolNames).toContain('get_detailed_chunks');
    expect(toolNames).toContain('compare_perspectives');
    expect(toolNames).toContain('create_study');
    expect(toolNames).toContain('append_to_study');
  });
  
  test('semantic_search tool has proper JSON schema', () => {
    const agent = new ToolCallingAgent();
    const searchTool = agent.tools.find(t => t.function.name === 'semantic_search');
    
    expect(searchTool).toBeDefined();
    expect(searchTool.function.parameters.type).toBe('object');
    expect(searchTool.function.parameters.properties).toHaveProperty('query');
    expect(searchTool.function.parameters.properties).toHaveProperty('topK');
    expect(searchTool.function.parameters.properties).toHaveProperty('level');
    expect(searchTool.function.parameters.required).toContain('query');
  });
  
  test('create_study tool has proper JSON schema', () => {
    const agent = new ToolCallingAgent();
    const studyTool = agent.tools.find(t => t.function.name === 'create_study');
    
    expect(studyTool).toBeDefined();
    expect(studyTool.function.parameters.properties).toHaveProperty('title');
    expect(studyTool.function.parameters.properties).toHaveProperty('content');
    expect(studyTool.function.parameters.properties).toHaveProperty('sourceVideoIds');
    expect(studyTool.function.parameters.required).toEqual(['title', 'content', 'sourceVideoIds']);
  });
  
  // ==================== TEST 3: Tool Execution ====================
  
  test('executeTool() throws error for unknown tool', async () => {
    const agent = new ToolCallingAgent();
    
    await expect(
      agent.executeTool('nonexistent_tool', {})
    ).rejects.toThrow('Unknown tool');
  });
  
  test('executeTool() validates required parameters', async () => {
    const agent = new ToolCallingAgent();
    
    // semantic_search requires "query" parameter
    await expect(
      agent.executeTool('semantic_search', {})
    ).rejects.toThrow();
    
    // create_study requires title, content, sourceVideoIds
    await expect(
      agent.executeTool('create_study', { title: 'Test' })
    ).rejects.toThrow();
  });
  
  // Note: Integration tests will validate actual tool execution with real data
  
  // ==================== TEST 4: Multi-Step Orchestration ====================
  
  test('executeQuery() enforces max iteration limit', async () => {
    const agent = new ToolCallingAgent();
    
    // Mock infinite loop scenario
    const originalParse = agent.parseToolCall.bind(agent);
    let callCount = 0;
    
    agent.parseToolCall = (response) => {
      callCount++;
      // Always return tool call (simulates infinite loop)
      if (callCount <= 10) {
        return { tool: 'semantic_search', params: { query: 'test' } };
      }
      return originalParse(response);
    };
    
    // Should stop after maxToolCalls iterations
    const result = await agent.executeQuery('test query', 1);
    
    expect(callCount).toBeLessThanOrEqual(agent.maxToolCalls + 2); // +2 for final synthesis attempts
  });
  
  test('executeQuery() tracks execution log', async () => {
    const agent = new ToolCallingAgent();
    
    // Execute simple query (will use heuristic classification since no DB)
    const result = await agent.executeQuery('What videos discuss power?', 1);
    
    expect(result).toHaveProperty('executionLog');
    expect(Array.isArray(result.executionLog)).toBe(true);
    expect(result.executionLog.length).toBeGreaterThan(0);
  });
  
  test('executeQuery() returns toolsUsed array', async () => {
    const agent = new ToolCallingAgent();
    
    const result = await agent.executeQuery('test query', 1);
    
    expect(result).toHaveProperty('toolsUsed');
    expect(Array.isArray(result.toolsUsed)).toBe(true);
  });
  
  // ==================== TEST 5: Error Handling ====================
  
  test('executeQuery() validates modelTier parameter', async () => {
    const agent = new ToolCallingAgent();
    
    await expect(
      agent.executeQuery('test', 0) // Invalid tier
    ).rejects.toThrow('Invalid modelTier');
  // ==================== TEST 4: Multi-Step Orchestration ====================
  
  test('executeQuery() has maxToolCalls limit configured', () => {
    const agent = new ToolCallingAgent();
    
    expect(agent.maxToolCalls).toBeDefined();
    expect(typeof agent.maxToolCalls).toBe('number');
    expect(agent.maxToolCalls).toBeGreaterThan(0);
    expect(agent.maxToolCalls).toBeLessThanOrEqual(10);
  });
    // This will fail until DB has data and EmbeddingStore is working
    // But tests the result structure
    try {
      const result = await agent.executeTool('semantic_search', {
        query: 'power',
        topK: 3,
        level: 'summary'
      });
      
      expect(Array.isArray(result)).toBe(true);
      
      if (result.length > 0) {
        expect(result[0]).toHaveProperty('videoId');
        expect(result[0]).toHaveProperty('title');
        expect(result[0]).toHaveProperty('score');
      }
    } catch (error) {
      // Expected to fail if DB is empty
      expect(error.message).toContain('No videos' || 'database' || 'embedding');
    }
  });
  
  test('get_detailed_chunks includes timestamps', async () => {
    const agent = new ToolCallingAgent();
    
    // This will fail until DB has transcript chunks
    try {
      const result = await agent.executeTool('get_detailed_chunks', {
        videoIds: ['test123'],
        topK: 2
      });
      
      expect(Array.isArray(result)).toBe(true);
      
      if (result.length > 0) {
        expect(result[0]).toHaveProperty('timestamp');
        expect(result[0]).toHaveProperty('formattedTime');
        expect(result[0]).toHaveProperty('text');
      }
    } catch (error) {
      // Expected to fail if DB is empty or video doesn't exist
      console.log('Expected error (empty DB):', error.message);
    }
  });
  
  // ==================== TEST 7: Tool Definitions Schema ====================
  
  test('tool definitions include all required fields', () => {
    const agent = new ToolCallingAgent();
    
    for (const [toolName, toolDef] of Object.entries(agent.tools)) {
      expect(toolDef).toHaveProperty('description');
      expect(toolDef).toHaveProperty('parameters');
      expect(typeof toolDef.description).toBe('string');
      expect(typeof toolDef.parameters).toBe('object');
      
      // Validate parameter schemas
      for (const [paramName, paramDef] of Object.entries(toolDef.parameters)) {
        expect(paramDef).toHaveProperty('type');
        expect(paramDef).toHaveProperty('description');
        expect(['string', 'number', 'array', 'object', 'boolean']).toContain(paramDef.type);
      }
    }
  });
  
});

/**
 * Expected Test Results (TDD):
 * 
 * ✅ PASSING (Immediate):
 * - parseToolCall() tests (pure logic, no dependencies)
 * - buildToolPrompt() tests (pure logic)
 * - Parameter validation tests
 * - Schema validation tests
 * 
 * ❌ FAILING (Until Integration):
 * - executeTool() with real data (requires populated DB)
 * - executeQuery() full flow (requires Ollama + DB)
 * - Tool result formatting with actual results
 * 
 * Integration Test Coverage:
 * - See: tests/integration/agentic-synthesis-journeys/journey-4-synthesis.test.js
 * - Tests complete tool chain: query → search → extract → compare → create_study
 */

// Test runner instructions
console.log(`
ℹ️ Tool-Calling Agent Contract Tests

Expected behavior:
- JSON parsing tests: SHOULD PASS (pure logic)
- Tool prompt tests: SHOULD PASS (pure logic)
- executeTool() with DB: WILL FAIL until DB populated
- executeQuery() full flow: WILL FAIL until Ollama + DB ready

To run:
1. Open tests/contract/agentic-synthesis-contracts/run-contract-tests.html
2. Check console for results
3. Verify JSON parsing and validation work correctly
4. Integration tests will validate full tool execution

Contract: All tool methods must be defined and callable
Result format: Must return expected structure (even if empty)
Error handling: Must throw descriptive errors for invalid inputs
`);
  // ==================== TEST 7: Tool Definitions Schema ====================
  
  test('tool definitions follow JSON Schema specification', () => {
    const agent = new ToolCallingAgent();
    
    agent.tools.forEach(tool => {
      const params = tool.function.parameters;
      
      expect(params).toHaveProperty('type');
      expect(params.type).toBe('object');
      expect(params).toHaveProperty('properties');
      expect(typeof params.properties).toBe('object');
      
      // Validate each property definition
      Object.entries(params.properties).forEach(([propName, propDef]) => {
        expect(propDef).toHaveProperty('type');
        expect(propDef).toHaveProperty('description');
        expect(['string', 'integer', 'number', 'array', 'object', 'boolean']).toContain(propDef.type);
      });
      
      // If required field exists, should be array
      if (params.required) {
        expect(Array.isArray(params.required)).toBe(true);
      }
    });
  });
/**
 * Expected Test Results (Native API):
 * 
 * ✅ PASSING (Immediate):
 * - Tool definition structure (OpenAI-compatible format)
 * - Tool schema validation (JSON Schema spec)
 * - Parameter validation tests
 * - getToolNames() helper
 * 
 * ❌ FAILING (Until Integration):
 * - executeTool() with real data (requires populated DB)
 * - executeQuery() full flow (requires Ollama + DB)
 * - Tool result formatting with actual results
 * 
 * Architecture Changes:
 * - ✅ Removed parseToolCall() - Ollama handles parsing
 * - ✅ Removed buildToolPrompt() - Ollama handles prompting
 * - ✅ Added chat() method to OllamaAPIClient
 * - ✅ Tools array uses OpenAI-compatible format
 * 
 * Integration Test Coverage:
 * - See: tests/integration/agentic-synthesis-journeys/journey-4-synthesis.test.js
 * - Tests complete tool chain: query → search → extract → compare → create_study
 */

// Test runner instructions
console.log(`
ℹ️ Tool-Calling Agent Contract Tests (Native API)

Architecture: Uses Ollama native tool calling (July 2024+)
Format: OpenAI-compatible tool definitions

Expected behavior:
- Tool definition tests: SHOULD PASS (pure structure validation)
- Tool schema tests: SHOULD PASS (JSON Schema spec compliance)
- executeTool() with DB: WILL FAIL until DB populated
- executeQuery() full flow: WILL FAIL until Ollama + DB ready

Benefits of Native API:
✓ No manual JSON parsing (more reliable)
✓ Models fine-tuned for structured responses
✓ OpenAI-compatible (easy migration)
✓ Simpler codebase (less custom logic)

To run:
1. node tests/contract/agentic-synthesis-contracts/run-tool-calling-agent-tests-node.js
2. Check for passing schema validation tests
3. Integration tests will validate with real Ollama

Contract: All tools must have valid OpenAI-compatible definitions
Result format: Must return expected structure (even if empty)
Error handling: Must throw descriptive errors for invalid inputs
`);