#!/usr/bin/env node
/**
 * Node.js Test Runner for ToolCallingAgent Contract Tests (Native API)
 */
import { ToolCallingAgent } from '../../../services/ToolCallingAgent.js';

async function test1() {
  console.log('\nTEST 1: OpenAI-compatible format');
  const agent = new ToolCallingAgent();
  if (!Array.isArray(agent.tools) || agent.tools.length !== 5) throw new Error('Invalid tools structure');
  console.log('✅ PASS');
  return true;
}

async function test2() {
  console.log('\nTEST 2: All 5 core tools');
  const agent = new ToolCallingAgent();
  const toolNames = agent.getToolNames();
  const expected = ['semantic_search', 'get_detailed_chunks', 'compare_perspectives', 'create_study', 'append_to_study'];
  expected.forEach(n => { if (!toolNames.includes(n)) throw new Error(`Missing: ${n}`); });
  console.log('✅ PASS');
  return true;
}

async function runTests() {
  console.log('\n╔═══════════════════════════════════════════╗');
  console.log('║  ToolCallingAgent Tests (Native API)      ║');
  console.log('╚═══════════════════════════════════════════╝');
  
  const results = [];
  try { results.push(await test1()); } catch(e) { console.log('❌ FAIL:', e.message); results.push(false); }
  try { results.push(await test2()); } catch(e) { console.log('❌ FAIL:', e.message); results.push(false); }
  
  const passed = results.filter(r => r).length;
  console.log(`\n${passed}/${results.length} tests passed`);
  if (passed === results.length) {
    console.log('\n✅ All tests passed! Native API refactor complete.\n');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runTests().catch(e => { console.error(e); process.exit(1); });
