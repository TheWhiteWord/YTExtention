#!/usr/bin/env node

/**
 * YouTube Knowledge Shelf - Development Validation
 * Simple validation for current development needs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('🎯 YouTube Knowledge Shelf - Development Validation');
console.log('==================================================\n');

let totalTests = 0;
let passedTests = 0;

function test(name, condition, details = '') {
  totalTests++;
  const symbol = condition ? '✅' : '❌';
  const message = details ? ` (${details})` : '';
  console.log(`${symbol} ${name}${message}`);
  if (condition) passedTests++;
}

function testFileExists(filePath, name) {
  const exists = fs.existsSync(path.resolve(__dirname, filePath));
  test(`${name}`, exists, exists ? 'Found' : 'Missing');
  return exists;
}

async function testSyntax(filePath, name) {
  try {
    const { execSync } = await import('child_process');
    execSync(`node -c ${path.resolve(__dirname, filePath)}`, { stdio: 'ignore' });
    test(`${name}`, true);
    return true;
  } catch (error) {
    test(`${name}`, false, 'Syntax error');
    return false;
  }
}

// Core Extension Files
console.log('📁 Core Extension Files');
console.log('─'.repeat(25));
testFileExists('../manifest.json', 'Extension manifest');
testFileExists('../background.js', 'Background script');
testFileExists('../popup.js', 'Popup script');
testFileExists('../popup.html', 'Popup UI');
testFileExists('../content.js', 'Content script');

// Enhanced Data Layer (v2 Schema)
console.log('\n💾 Enhanced Data Layer');
console.log('─'.repeat(25));
testFileExists('../models/VideoEntryRepository.js', 'VideoEntry Repository');
testFileExists('../models/CollectionRepository.js', 'Collection Repository');
testFileExists('../models/UserQueryRepository.js', 'UserQuery Repository');
testFileExists('../models/KnowledgeConnectionRepository.js', 'KnowledgeConnection Repository');

// AI Services Layer
console.log('\n🧠 AI Services Layer');
console.log('─'.repeat(25));
testFileExists('../services/DynamicSummarizer.js', 'Dynamic Summarizer');
testFileExists('../services/ConnectionDiscovery.js', 'Connection Discovery');
testFileExists('../services/AIPromptTemplates.js', 'AI Prompt Templates');

// UI Enhancement Layer
console.log('\n🎨 UI Enhancement Layer');
console.log('─'.repeat(25));
testFileExists('../styles/design-system.css', 'Design System CSS');

// Extension Manifest Check
console.log('\n📋 Extension Configuration');
console.log('─'.repeat(25));
try {
  const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../manifest.json'), 'utf8'));
  test('Manifest V3 compliant', manifest.manifest_version === 3);
  test('Background service worker', manifest.background?.service_worker === 'background.js');
  test('Content scripts configured', Array.isArray(manifest.content_scripts));
} catch (error) {
  test('Manifest parsing failed', false, error.message);
}

// JavaScript Syntax Check
console.log('\n⚙️ Syntax Validation');
console.log('─'.repeat(25));

const coreFiles = [
  '../background.js',
  '../popup.js', 
  '../content.js',
  '../models/VideoEntryRepository.js',
  '../models/CollectionRepository.js',
  '../services/DynamicSummarizer.js'
];

for (const file of coreFiles) {
  await testSyntax(file, `${path.basename(file)} syntax`);
}

// Summary
console.log('\n' + '='.repeat(50));
console.log('📊 VALIDATION SUMMARY');
console.log('='.repeat(50));

const successRate = ((passedTests / totalTests) * 100).toFixed(1);
console.log(`✅ Passed: ${passedTests}`);
console.log(`❌ Failed: ${totalTests - passedTests}`);
console.log(`📈 Success Rate: ${successRate}%`);

if (passedTests === totalTests) {
  console.log('\n🎉 ALL TESTS PASSED!');
  console.log('✅ Extension ready for development');
} else if (successRate >= 90) {
  console.log('\n🌟 EXCELLENT! Minor issues only');
  console.log('✅ Extension ready for development');
} else {
  console.log('\n⚠️  NEEDS ATTENTION!');
  console.log('🔧 Fix issues before proceeding');
}

console.log('\n🚀 Next Steps:');
console.log('1. Load extension: chrome://extensions/ → Load unpacked');
console.log('2. Test on YouTube pages');
console.log('3. Verify data persistence');
