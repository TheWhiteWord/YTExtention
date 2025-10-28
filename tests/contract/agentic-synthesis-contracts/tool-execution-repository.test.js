/**
 * Contract Test: ToolExecutionRepository
 * 
 * Tests the contract for tool execution logging system.
 * This is an OPTIONAL feature for MVP (T032) that provides:
 * - Tool execution logging for debugging
 * - Performance monitoring
 * - Query transparency
 * 
 * These tests validate that ToolExecutionRepository provides:
 * - logExecution(queryId, toolName, inputParams, outputResult, success, duration)
 * - getExecutionsByQuery(queryId)
 * - getExecutionsByTool(toolName)
 * - getRecentExecutions(limit)
 * - getExecutionStats()
 * - clearAll()
 */

// Test database helper
async function clearDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('YouTubeCollections');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function initDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('YouTubeCollections', 8);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      
      if (!db.objectStoreNames.contains('toolExecutions')) {
        const toolStore = db.createObjectStore('toolExecutions', { keyPath: 'executionId' });
        toolStore.createIndex('queryId', 'queryId', { unique: false });
        toolStore.createIndex('toolName', 'toolName', { unique: false });
        toolStore.createIndex('timestamp', 'timestamp', { unique: false });
        toolStore.createIndex('success', 'success', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Test 1: Log successful tool execution
async function test_logExecution_success() {
  console.log('TEST: logExecution() logs successful tool execution with UUID');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const queryId = crypto.randomUUID();
    
    const executionId = await ToolExecutionRepository.logExecution(
      queryId,
      'semantic_search',
      { query: 'gerontocracy', topK: 10, level: 'section' },
      [
        { videoId: 'abc123', sectionNumber: 1, score: 0.87 },
        { videoId: 'def456', sectionNumber: 3, score: 0.82 }
      ],
      true,
      42
    );
    
    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(executionId)) {
      throw new Error(`Invalid execution UUID format: ${executionId}`);
    }
    
    // Verify execution was stored
    const db = await initDatabase();
    const tx = db.transaction(['toolExecutions'], 'readonly');
    const store = tx.objectStore('toolExecutions');
    const execution = await new Promise((resolve, reject) => {
      const req = store.get(executionId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    
    if (!execution) {
      throw new Error('Execution not found in database');
    }
    
    if (execution.queryId !== queryId) {
      throw new Error(`queryId mismatch: ${execution.queryId}`);
    }
    
    if (execution.toolName !== 'semantic_search') {
      throw new Error(`toolName mismatch: ${execution.toolName}`);
    }
    
    if (execution.success !== true) {
      throw new Error('success should be true');
    }
    
    if (execution.duration !== 42) {
      throw new Error(`duration mismatch: ${execution.duration}`);
    }
    
    if (execution.errorMessage !== null) {
      throw new Error('errorMessage should be null for successful execution');
    }
    
    console.log('✅ PASS: Successful execution logged correctly');
    return true;
    
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    return false;
  }
}

// Test 2: Log failed tool execution
async function test_logExecution_failure() {
  console.log('TEST: logExecution() logs failed tool execution with error message');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const queryId = crypto.randomUUID();
    
    const executionId = await ToolExecutionRepository.logExecution(
      queryId,
      'create_study',
      { title: 'Test Study', sourceVideoIds: [] },
      { error: 'Validation failed: Study must reference at least one video' },
      false,
      15
    );
    
    // Retrieve execution
    const db = await initDatabase();
    const tx = db.transaction(['toolExecutions'], 'readonly');
    const store = tx.objectStore('toolExecutions');
    const execution = await new Promise((resolve, reject) => {
      const req = store.get(executionId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    
    if (execution.success !== false) {
      throw new Error('success should be false');
    }
    
    if (!execution.errorMessage || typeof execution.errorMessage !== 'string') {
      throw new Error('errorMessage should be extracted for failed execution');
    }
    
    console.log('✅ PASS: Failed execution logged with error message');
    return true;
    
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    return false;
  }
}

// Test 3: Get executions by query ID
async function test_getExecutionsByQuery() {
  console.log('TEST: getExecutionsByQuery() retrieves all executions for a query');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const queryId = crypto.randomUUID();
    
    // Log multiple executions for same query
    await ToolExecutionRepository.logExecution(
      queryId, 'semantic_search', {}, { result: 'ok' }, true, 35
    );
    
    await wait(10);
    
    await ToolExecutionRepository.logExecution(
      queryId, 'get_detailed_chunks', {}, { result: 'ok' }, true, 50
    );
    
    await wait(10);
    
    await ToolExecutionRepository.logExecution(
      queryId, 'compare_perspectives', {}, { result: 'ok' }, true, 120
    );
    
    // Retrieve executions
    const executions = await ToolExecutionRepository.getExecutionsByQuery(queryId);
    
    if (!Array.isArray(executions)) {
      throw new Error('getExecutionsByQuery should return array');
    }
    
    if (executions.length !== 3) {
      throw new Error(`Expected 3 executions, got ${executions.length}`);
    }
    
    // Verify chronological order (timestamp ascending)
    if (executions[0].toolName !== 'semantic_search') {
      throw new Error('First execution should be semantic_search');
    }
    
    if (executions[1].toolName !== 'get_detailed_chunks') {
      throw new Error('Second execution should be get_detailed_chunks');
    }
    
    if (executions[2].toolName !== 'compare_perspectives') {
      throw new Error('Third execution should be compare_perspectives');
    }
    
    console.log('✅ PASS: Executions retrieved by query in chronological order');
    return true;
    
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    return false;
  }
}

// Test 4: Get executions by tool name
async function test_getExecutionsByTool() {
  console.log('TEST: getExecutionsByTool() retrieves all executions for a tool');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const queryId1 = crypto.randomUUID();
    const queryId2 = crypto.randomUUID();
    
    // Log executions across different queries
    await ToolExecutionRepository.logExecution(
      queryId1, 'semantic_search', {}, { result: 'ok' }, true, 40
    );
    
    await ToolExecutionRepository.logExecution(
      queryId2, 'semantic_search', {}, { result: 'ok' }, true, 38
    );
    
    await ToolExecutionRepository.logExecution(
      queryId1, 'create_study', {}, { result: 'ok' }, true, 100
    );
    
    // Retrieve semantic_search executions
    const executions = await ToolExecutionRepository.getExecutionsByTool('semantic_search');
    
    if (!Array.isArray(executions)) {
      throw new Error('getExecutionsByTool should return array');
    }
    
    if (executions.length !== 2) {
      throw new Error(`Expected 2 semantic_search executions, got ${executions.length}`);
    }
    
    // Verify all are semantic_search
    const allCorrect = executions.every(e => e.toolName === 'semantic_search');
    if (!allCorrect) {
      throw new Error('All executions should be semantic_search');
    }
    
    console.log('✅ PASS: Executions retrieved by tool name');
    return true;
    
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    return false;
  }
}

// Test 5: Get recent executions with limit
async function test_getRecentExecutions() {
  console.log('TEST: getRecentExecutions() retrieves last N executions');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const queryId = crypto.randomUUID();
    
    // Log 5 executions
    for (let i = 0; i < 5; i++) {
      await ToolExecutionRepository.logExecution(
        queryId, `tool_${i}`, {}, { result: 'ok' }, true, 10
      );
      await wait(5);
    }
    
    // Get last 3
    const recent = await ToolExecutionRepository.getRecentExecutions(3);
    
    if (!Array.isArray(recent)) {
      throw new Error('getRecentExecutions should return array');
    }
    
    if (recent.length !== 3) {
      throw new Error(`Expected 3 executions, got ${recent.length}`);
    }
    
    // Verify newest first (descending timestamp)
    if (recent[0].toolName !== 'tool_4') {
      throw new Error('First result should be most recent (tool_4)');
    }
    
    if (recent[2].toolName !== 'tool_2') {
      throw new Error('Last result should be tool_2');
    }
    
    console.log('✅ PASS: Recent executions retrieved with limit');
    return true;
    
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    return false;
  }
}

// Test 6: Get execution statistics
async function test_getExecutionStats() {
  console.log('TEST: getExecutionStats() calculates aggregated statistics');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const queryId = crypto.randomUUID();
    
    // Log mix of successful and failed executions
    await ToolExecutionRepository.logExecution(
      queryId, 'semantic_search', {}, { result: 'ok' }, true, 40
    );
    
    await ToolExecutionRepository.logExecution(
      queryId, 'semantic_search', {}, { result: 'ok' }, true, 50
    );
    
    await ToolExecutionRepository.logExecution(
      queryId, 'create_study', {}, { error: 'fail' }, false, 20
    );
    
    // Get stats
    const stats = await ToolExecutionRepository.getExecutionStats();
    
    if (typeof stats !== 'object') {
      throw new Error('getExecutionStats should return object');
    }
    
    if (stats.totalExecutions !== 3) {
      throw new Error(`Expected totalExecutions=3, got ${stats.totalExecutions}`);
    }
    
    const expectedSuccessRate = (2 / 3) * 100;
    if (Math.abs(stats.successRate - expectedSuccessRate) > 1) {
      throw new Error(`Expected successRate≈66.7%, got ${stats.successRate}%`);
    }
    
    const expectedAvgDuration = Math.round((40 + 50 + 20) / 3);
    if (stats.avgDuration !== expectedAvgDuration) {
      throw new Error(`Expected avgDuration=${expectedAvgDuration}ms, got ${stats.avgDuration}ms`);
    }
    
    if (!stats.byTool || typeof stats.byTool !== 'object') {
      throw new Error('stats.byTool should be object');
    }
    
    if (!stats.byTool.semantic_search) {
      throw new Error('stats.byTool should include semantic_search');
    }
    
    if (stats.byTool.semantic_search.count !== 2) {
      throw new Error('semantic_search should have count=2');
    }
    
    if (stats.byTool.semantic_search.avgDuration !== 45) {
      throw new Error('semantic_search avgDuration should be 45ms');
    }
    
    console.log('✅ PASS: Statistics calculated correctly');
    return true;
    
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    return false;
  }
}

// Test 7: Clear all executions
async function test_clearAll() {
  console.log('TEST: clearAll() deletes all execution logs');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const queryId = crypto.randomUUID();
    
    // Log some executions
    await ToolExecutionRepository.logExecution(
      queryId, 'tool1', {}, { result: 'ok' }, true, 10
    );
    
    await ToolExecutionRepository.logExecution(
      queryId, 'tool2', {}, { result: 'ok' }, true, 20
    );
    
    // Clear all
    const deletedCount = await ToolExecutionRepository.clearAll();
    
    if (deletedCount !== 2) {
      throw new Error(`Expected deletedCount=2, got ${deletedCount}`);
    }
    
    // Verify empty
    const remaining = await ToolExecutionRepository.getRecentExecutions(100);
    if (remaining.length !== 0) {
      throw new Error('Database should be empty after clearAll()');
    }
    
    console.log('✅ PASS: All executions cleared');
    return true;
    
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    return false;
  }
}

// Test 8: Validation - invalid queryId
async function test_validation_invalidQueryId() {
  console.log('TEST: logExecution() rejects invalid queryId');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    await ToolExecutionRepository.logExecution(
      'not-a-uuid',
      'tool',
      {},
      {},
      true,
      10
    );
    
    throw new Error('Should have thrown validation error');
    
  } catch (error) {
    if (!error.message.includes('queryId') && !error.message.includes('UUID')) {
      throw new Error(`Wrong error: ${error.message}`);
    }
    
    console.log('✅ PASS: Invalid queryId rejected');
    return true;
  }
}

// Test 9: Parameter sanitization for large outputs
async function test_sanitization_largeOutput() {
  console.log('TEST: logExecution() sanitizes large outputs (>100KB)');
  
  await clearDatabase();
  await initDatabase();
  
  try {
    const queryId = crypto.randomUUID();
    
    // Create large output (>100KB)
    const largeOutput = { data: 'x'.repeat(150000) };
    
    const executionId = await ToolExecutionRepository.logExecution(
      queryId,
      'tool',
      {},
      largeOutput,
      true,
      10
    );
    
    // Retrieve and verify truncation
    const db = await initDatabase();
    const tx = db.transaction(['toolExecutions'], 'readonly');
    const store = tx.objectStore('toolExecutions');
    const execution = await new Promise((resolve, reject) => {
      const req = store.get(executionId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    
    if (!execution.outputResult._truncated) {
      throw new Error('Large output should be truncated');
    }
    
    if (typeof execution.outputResult._preview !== 'string') {
      throw new Error('Truncated output should have preview');
    }
    
    console.log('✅ PASS: Large outputs sanitized correctly');
    return true;
    
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    return false;
  }
}

// Run all tests
async function runAllTests() {
  console.log('='.repeat(60));
  console.log('CONTRACT TEST: ToolExecutionRepository (T032 - Optional)');
  console.log('='.repeat(60));
  
  const results = [];
  
  results.push(await test_logExecution_success());
  results.push(await test_logExecution_failure());
  results.push(await test_getExecutionsByQuery());
  results.push(await test_getExecutionsByTool());
  results.push(await test_getRecentExecutions());
  results.push(await test_getExecutionStats());
  results.push(await test_clearAll());
  results.push(await test_validation_invalidQueryId());
  results.push(await test_sanitization_largeOutput());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log('='.repeat(60));
  console.log(`RESULTS: ${passed}/${total} tests passed`);
  console.log('='.repeat(60));
  
  if (passed === total) {
    console.log('✅ ALL TESTS PASSED - Contract satisfied');
  } else {
    console.log('❌ SOME TESTS FAILED - Contract not satisfied');
  }
  
  return { passed, total, allPassed: passed === total };
}

// Export for HTML runner
window.ToolExecutionRepositoryContractTests = {
  runAllTests,
  tests: {
    test_logExecution_success,
    test_logExecution_failure,
    test_getExecutionsByQuery,
    test_getExecutionsByTool,
    test_getRecentExecutions,
    test_getExecutionStats,
    test_clearAll,
    test_validation_invalidQueryId,
    test_sanitization_largeOutput
  }
};
