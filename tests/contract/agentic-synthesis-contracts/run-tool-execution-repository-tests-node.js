#!/usr/bin/env node

/**
 * Node.js Test Runner for ToolExecutionRepository Contract Tests
 * 
 * Runs the contract tests for T032 (tool execution logging).
 * Uses fake-indexeddb for Node.js environment.
 */

// Setup fake-indexeddb for Node.js
import 'fake-indexeddb/auto';

// Polyfill crypto.randomUUID for Node.js < 19
if (!globalThis.crypto) {
  globalThis.crypto = {};
}
if (!globalThis.crypto.randomUUID) {
  globalThis.crypto.randomUUID = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };
}

// Import ToolExecutionRepository
import ToolExecutionRepository from '../../../models/ToolExecutionRepository.js';

// Helper functions
function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Test 1: Log successful tool execution
async function test_logExecution_success() {
  console.log('\nTEST 1: logExecution() logs successful tool execution with UUID');
  
  try {
    await ToolExecutionRepository.clearAll();
    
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
    
    // Verify by retrieving recent executions
    const recent = await ToolExecutionRepository.getRecentExecutions(10);
    
    if (recent.length !== 1) {
      throw new Error(`Expected 1 execution, got ${recent.length}`);
    }
    
    const execution = recent[0];
    
    if (execution.executionId !== executionId) {
      throw new Error(`executionId mismatch: ${execution.executionId}`);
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
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 2: Log failed tool execution
async function test_logExecution_failure() {
  console.log('\nTEST 2: logExecution() logs failed tool execution with error message');
  
  try {
    await ToolExecutionRepository.clearAll();
    
    const queryId = crypto.randomUUID();
    
    const executionId = await ToolExecutionRepository.logExecution(
      queryId,
      'create_study',
      { title: 'Test Study', sourceVideoIds: [] },
      { error: 'Validation failed: Study must reference at least one video' },
      false,
      15
    );
    
    // Retrieve execution using getRecentExecutions
    const recent = await ToolExecutionRepository.getRecentExecutions(10);
    const execution = recent[0];
    
    if (!execution) {
      throw new Error('Execution not found');
    }
    
    if (execution.success !== false) {
      throw new Error('success should be false');
    }
    
    if (!execution.errorMessage || typeof execution.errorMessage !== 'string') {
      throw new Error('errorMessage should be extracted for failed execution');
    }
    
    console.log('✅ PASS: Failed execution logged with error message');
    return true;
    
  } catch (error) {
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 3: Get executions by query ID
async function test_getExecutionsByQuery() {
  console.log('\nTEST 3: getExecutionsByQuery() retrieves all executions for a query');
  
  try {
    await ToolExecutionRepository.clearAll();
    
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
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 4: Get executions by tool name
async function test_getExecutionsByTool() {
  console.log('\nTEST 4: getExecutionsByTool() retrieves all executions for a tool');
  
  try {
    await ToolExecutionRepository.clearAll();
    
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
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
    return false;
  }
}

// Test 5: Get execution statistics
async function test_getExecutionStats() {
  console.log('\nTEST 5: getExecutionStats() calculates aggregated statistics');
  
  try {
    await ToolExecutionRepository.clearAll();
    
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
    console.log('❌ FAIL:', error.message);
    console.error(error.stack);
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
  results.push(await test_getExecutionStats());
  
  const passed = results.filter(r => r).length;
  const total = results.length;
  
  console.log('\n' + '='.repeat(60));
  console.log(`RESULTS: ${passed}/${total} tests passed`);
  console.log('='.repeat(60));
  
  if (passed === total) {
    console.log('\n✅ ALL TESTS PASSED - Contract satisfied\n');
    process.exit(0);
  } else {
    console.log('\n❌ SOME TESTS FAILED - Contract not satisfied\n');
    process.exit(1);
  }
}

// Run tests
runAllTests().catch(error => {
  console.error('\n❌ Test runner error:', error);
  console.error(error.stack);
  process.exit(1);
});
