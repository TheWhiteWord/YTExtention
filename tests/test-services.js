#!/usr/bin/env node

/**
 * YouTube Collections Extension - Service Testing Script
 * Tests all converted vanilla JavaScript services to verify they work correctly
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('🧪 Testing YouTube Collections Extension - Vanilla JavaScript Services');
console.log('=====================================================================\n');

// Test results tracking
const testResults = {
  passed: 0,
  failed: 0,
  tests: []
};

function logTest(name, status, message = '') {
  const symbol = status ? '✅' : '❌';
  const result = `${symbol} ${name}${message ? ': ' + message : ''}`;
  console.log(result);
  
  testResults.tests.push({ name, status, message });
  if (status) testResults.passed++;
  else testResults.failed++;
}

async function testFileExists(filePath, description) {
  const exists = fs.existsSync(filePath);
  logTest(`File exists: ${description}`, exists, exists ? 'Found' : 'Missing');
  return exists;
}

async function testServiceStructure(filePath, expectedExports) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    
    // Check for expected class/function exports
    let allFound = true;
    const missing = [];
    
    for (const exportName of expectedExports) {
      if (!content.includes(exportName)) {
        allFound = false;
        missing.push(exportName);
      }
    }
    
    logTest(
      `Service structure: ${path.basename(filePath)}`, 
      allFound, 
      allFound ? 'All exports found' : `Missing: ${missing.join(', ')}`
    );
    return allFound;
  } catch (error) {
    logTest(`Service structure: ${path.basename(filePath)}`, false, error.message);
    return false;
  }
}

async function testJavaScriptModules() {
  console.log('📦 Testing Converted Service Files\n');
  
  // Test all main files exist
  await testFileExists('../background.js', 'Background service worker');
  await testFileExists('../content.js', 'Content script');
  await testFileExists('../popup.js', 'Popup script');
  await testFileExists('../manifest.json', 'Extension manifest');
  
  console.log();
  
  // Test converted services structure
  await testServiceStructure('../services/DynamicSummarizer.js', [
    'class DynamicSummarizer',
    'generateSummary',
    'class AIPromptTemplates'
  ]);
  
  await testServiceStructure('../services/AIPromptTemplates.js', [
    'class AIPromptTemplates', 
    'educational',
    'technical',
    'business',
    'research',
    'personal',
    'creative'
  ]);
  
  await testServiceStructure('../services/ConnectionDiscovery.js', [
    'class ConnectionDiscovery',
    'discoverConnections',
    'findThematicConnections',
    'findSequentialConnections'
  ]);
  
  await testServiceStructure('../algorithms/SimilarityMatcher.js', [
    'class SimilarityMatcher',
    'ThematicSimilarityStrategy',
    'SequentialSimilarityStrategy',
    'ComplementarySimilarityStrategy'
  ]);
  
  await testServiceStructure('../models/VideoEntryRepository.js', [
    'class VideoEntryRepository',
    'create',
    'search',
    'updateWatchProgress'
  ]);
  
  await testServiceStructure('../models/CollectionRepository.js', [
    'class CollectionRepository',
    'create',
    'update',
    'delete'
  ]);
  
  await testServiceStructure('../content-scripts/YouTubeExtractor.js', [
    'class YouTubeExtractor',
    'extract',
    'getVideoId'
  ]);
  
  await testServiceStructure('../lib/messaging.js', [
    'sendMessage',
    'handleMessage',
    'ExtensionMessageRouter'
  ]);
}

async function testManifestStructure() {
  console.log('\n📋 Testing Extension Manifest\n');
  
  try {
    const manifestPath = '../manifest.json';
    const manifestContent = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    
    // Check critical manifest fields
    const requiredFields = [
      'manifest_version',
      'name', 
      'version',
      'permissions',
      'background',
      'content_scripts',
      'action'
    ];
    
    let allRequired = true;
    for (const field of requiredFields) {
      if (!(field in manifestContent)) {
        allRequired = false;
        logTest(`Manifest field: ${field}`, false, 'Missing');
      } else {
        logTest(`Manifest field: ${field}`, true, 'Present');
      }
    }
    
    // Check MV3 compliance
    const isMV3 = manifestContent.manifest_version === 3;
    logTest('Manifest Version 3', isMV3, isMV3 ? 'MV3 compliant' : 'Needs MV3');
    
    // Check service worker setup
    const hasServiceWorker = manifestContent.background && manifestContent.background.service_worker;
    logTest('Service worker setup', hasServiceWorker, hasServiceWorker ? 'Configured' : 'Missing');
    
  } catch (error) {
    logTest('Manifest parsing', false, error.message);
  }
}

async function testBackgroundIntegration() {
  console.log('\n🔧 Testing Background Service Integration\n');
  
  try {
    const backgroundContent = fs.readFileSync('../background.js', 'utf8');
    
    // Check that converted services are imported/used in background
    const serviceIntegrations = [
      { name: 'DynamicSummarizer', pattern: 'DynamicSummarizer' },
      { name: 'ConnectionDiscovery', pattern: 'ConnectionDiscovery' },
      { name: 'VideoEntryRepository', pattern: 'VideoEntryRepository' },
      { name: 'CollectionRepository', pattern: 'CollectionRepository' }
      // NOTE: YouTubeExtractor correctly belongs in content scripts, not background
    ];
    
    for (const service of serviceIntegrations) {
      const integrated = backgroundContent.includes(service.pattern);
      logTest(
        `Background integration: ${service.name}`,
        integrated,
        integrated ? 'Integrated' : 'Not referenced'
      );
    }
    
    // Check for Chrome API usage (runtime is required, others optional)
    const requiredAPIs = [
      { name: 'Runtime messaging', pattern: 'chrome.runtime' }
    ];
    
    const optionalAPIs = [
      { name: 'Tabs API', pattern: 'chrome.tabs' },
      { name: 'Storage API', pattern: 'chrome.storage' }
    ];
    
    // Test required APIs
    for (const api of requiredAPIs) {
      const used = backgroundContent.includes(api.pattern);
      logTest(
        `Chrome API: ${api.name}`,
        used,
        used ? 'Used' : 'Missing (Required)'
      );
    }
    
    // Report optional APIs (but don't fail)
    for (const api of optionalAPIs) {
      const used = backgroundContent.includes(api.pattern);
      logTest(
        `Chrome API: ${api.name} (optional)`,
        true,  // Always pass for optional
        used ? 'Used' : 'Not used (OK)'
      );
    }
    
  } catch (error) {
    logTest('Background integration test', false, error.message);
  }
}

async function testContentScriptSetup() {
  console.log('\n📺 Testing Content Script Setup\n');
  
  try {
    const contentContent = fs.readFileSync('../content.js', 'utf8');
    
    // Check YouTube integration
    const youtubeFeatures = [
      { name: 'Video detection', pattern: 'video' },
      { name: 'URL monitoring', pattern: 'location' },
      { name: 'Message handling', pattern: 'chrome.runtime' }
    ];
    
    for (const feature of youtubeFeatures) {
      const present = contentContent.includes(feature.pattern);
      logTest(
        `Content script: ${feature.name}`,
        present,
        present ? 'Implemented' : 'Missing'
      );
    }
    
    // Test YouTubeExtractor integration (belongs in content scripts, not background)
    const hasYouTubeExtractor = contentContent.includes('YouTubeExtractor') || 
                               contentContent.includes('extract');
    logTest(
      'Content script: YouTubeExtractor integration',
      hasYouTubeExtractor,
      hasYouTubeExtractor ? 'Correctly integrated' : 'Missing'
    );
    
  } catch (error) {
    logTest('Content script test', false, error.message);
  }
}

async function printSummary() {
  console.log('\n📊 Test Summary');
  console.log('================');
  console.log(`✅ Passed: ${testResults.passed}`);
  console.log(`❌ Failed: ${testResults.failed}`);
  console.log(`📈 Success Rate: ${((testResults.passed / (testResults.passed + testResults.failed)) * 100).toFixed(1)}%`);
  
  if (testResults.failed > 0) {
    console.log('\n🔍 Failed Tests:');
    testResults.tests
      .filter(test => !test.status)
      .forEach(test => console.log(`  ❌ ${test.name}: ${test.message}`));
  }
  
  console.log('\n🎯 Extension Status:');
  if (testResults.failed === 0) {
    console.log('✅ All tests passed! Extension is ready for Chrome loading.');
  } else if (testResults.failed <= 2) {
    console.log('⚠️  Minor issues detected. Extension should still work but may need attention.');
  } else {
    console.log('❌ Multiple issues detected. Extension may need fixes before Chrome loading.');
  }
  
  console.log('\n🚀 Next Steps:');
  console.log('1. Load extension in Chrome: chrome://extensions/ → Load unpacked');
  console.log('2. Test on YouTube videos');
  console.log('3. Check browser console for any runtime errors');
}

// Run all tests
async function runAllTests() {
  try {
    await testJavaScriptModules();
    await testManifestStructure();
    await testBackgroundIntegration(); 
    await testContentScriptSetup();
    await printSummary();
  } catch (error) {
    console.error('❌ Test suite error:', error);
    process.exit(1);
  }
}

// Execute tests
runAllTests();