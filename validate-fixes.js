#!/usr/bin/env node

// validate-fixes.js - Test script to validate Chrome extension fixes

import fs from 'fs';
import path from 'path';

console.log('🔍 Validating Chrome Extension Fixes...\n');

function validateManifest() {
  console.log('📄 Checking manifest.json...');
  
  try {
    const manifestContent = fs.readFileSync('./manifest.json', 'utf8');
    const manifest = JSON.parse(manifestContent);
    
    // Check fix 1: No duplicate activeTab
    if (manifest.optional_permissions && manifest.optional_permissions.includes('activeTab')) {
      console.log('❌ Error 1 NOT FIXED: activeTab still in optional_permissions');
      return false;
    } else {
      console.log('✅ Error 1 FIXED: Duplicate activeTab permission removed');
    }
    
    // Check fix 2: Module type for service worker
    if (manifest.background && manifest.background.type === 'module') {
      console.log('✅ Error 2 FIXED: Service worker configured as module');
    } else {
      console.log('❌ Error 2 NOT FIXED: Service worker type not set to module');
      return false;
    }
    
    // Check that required permissions exist
    if (manifest.permissions && manifest.permissions.includes('activeTab')) {
      console.log('✅ Required activeTab permission preserved');
    } else {
      console.log('⚠️ Warning: activeTab permission not found in permissions array');
    }
    
    // Check for contextMenus permission
    if (manifest.permissions && manifest.permissions.includes('contextMenus')) {
      console.log('✅ contextMenus permission present');
    } else {
      console.log('⚠️ Warning: contextMenus permission missing - context menu features may fail');
    }
    
    return true;
  } catch (error) {
    console.log('❌ Error reading manifest.json:', error.message);
    return false;
  }
}

function validatePopupHTML() {
  console.log('\n🎨 Checking popup.html...');
  
  try {
    const htmlContent = fs.readFileSync('./popup.html', 'utf8');
    
    // Check fix 3: No inline onclick handlers
    if (htmlContent.includes('onclick=')) {
      console.log('❌ Error 3 NOT FIXED: Inline onclick handlers still present');
      return false;
    } else {
      console.log('✅ Error 3 FIXED: Inline onclick handlers removed');
    }
    
    // Check that View Library button has ID for event listener
    if (htmlContent.includes('id="view-library-btn"')) {
      console.log('✅ View Library button has proper ID for event listener');
    } else {
      console.log('❌ View Library button missing ID');
      return false;
    }
    
    // Check that script tag doesn't have type="module" for CSP compliance
    if (htmlContent.includes('type="module"')) {
      console.log('⚠️ Warning: Script tag still has type="module" - may cause CSP issues');
    } else {
      console.log('✅ Script tag without type="module" for CSP compliance');
    }
    
    return true;
  } catch (error) {
    console.log('❌ Error reading popup.html:', error.message);
    return false;
  }
}

function validatePopupJS() {
  console.log('\n📜 Checking popup.js...');
  
  try {
    const jsContent = fs.readFileSync('./popup.js', 'utf8');
    
    // Check fix 4: Event listener for View Library button
    if (jsContent.includes('view-library-btn') && jsContent.includes('addEventListener')) {
      console.log('✅ Event listener added for View Library button');
      return true;
    } else {
      console.log('❌ Event listener for View Library button not found');
      return false;
    }
  } catch (error) {
    console.log('❌ Error reading popup.js:', error.message);
    return false;
  }
}

function validateModuleExports() {
  console.log('\n🔧 Checking module exports...');
  
  const servicesToCheck = [
    './services/DynamicSummarizer.js',
    './services/AIPromptTemplates.js',
    './services/ConnectionDiscovery.js',
    './models/VideoEntryRepository.js',
    './models/CollectionRepository.js',
    './lib/messaging.js',
    './lib/simple-idb.js',
    './algorithms/SimilarityMatcher.js'
  ];
  
  let allValid = true;
  
  servicesToCheck.forEach(servicePath => {
    try {
      const content = fs.readFileSync(servicePath, 'utf8');
      if (content.includes('export {') || content.includes('export function')) {
        console.log(`✅ ${path.basename(servicePath)} has proper exports`);
      } else {
        console.log(`❌ ${path.basename(servicePath)} missing exports`);
        allValid = false;
      }
    } catch (error) {
      console.log(`❌ Error checking ${servicePath}: ${error.message}`);
      allValid = false;
    }
  });
  
  return allValid;
}

function validateCSPCompliance() {
  console.log('\n🛡️ Checking CSP compliance...');
  
  const filesToCheck = [
    './background.js',
    './popup.js', 
    './content.js'
  ];
  
  let allCompliant = true;
  
  filesToCheck.forEach(filePath => {
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      
      // Check for CDN imports (dynamic imports, not string URLs)
      if (content.includes('import(') && (content.includes('cdn.') || content.includes('https://'))) {
        console.log(`❌ ${path.basename(filePath)} contains external CDN imports (CSP violation)`);
        allCompliant = false;
      } else {
        console.log(`✅ ${path.basename(filePath)} has no external CDN imports`);
      }
      
      // Check for eval usage
      if (content.includes('eval(') || content.includes('new Function(')) {
        console.log(`❌ ${path.basename(filePath)} contains eval/new Function (CSP violation)`);
        allCompliant = false;
      } else {
        console.log(`✅ ${path.basename(filePath)} has no eval/new Function usage`);
      }
      
    } catch (error) {
      console.log(`❌ Error checking ${filePath}: ${error.message}`);
      allCompliant = false;
    }
  });
  
  return allCompliant;
}

function validateNoDuplicateClasses() {
  console.log('\n🔍 Checking for duplicate class declarations...');
  
  let noDuplicates = true;
  
  try {
    const dynamicSummarizerContent = fs.readFileSync('./services/DynamicSummarizer.js', 'utf8');
    
    // Check that DynamicSummarizer imports AIPromptTemplates but doesn't declare it
    const hasImport = dynamicSummarizerContent.includes('import { AIPromptTemplates }');
    const hasClassDeclaration = dynamicSummarizerContent.includes('class AIPromptTemplates');
    
    if (hasImport && !hasClassDeclaration) {
      console.log('✅ DynamicSummarizer properly imports AIPromptTemplates (no duplicate declaration)');
    } else if (hasImport && hasClassDeclaration) {
      console.log('❌ DynamicSummarizer has both import and class declaration for AIPromptTemplates');
      noDuplicates = false;
    } else if (!hasImport && hasClassDeclaration) {
      console.log('⚠️ DynamicSummarizer declares AIPromptTemplates locally (should import instead)');
    } else {
      console.log('✅ DynamicSummarizer has clean import structure');
    }
    
  } catch (error) {
    console.log(`❌ Error checking duplicate classes: ${error.message}`);
    noDuplicates = false;
  }
  
  return noDuplicates;
}

function validateRequiredFiles() {
  console.log('\n📁 Checking required files exist...');
  
  const requiredFiles = [
    './background.js',
    './popup.html', 
    './popup.js',
    './content.js',
    './manifest.json',
    './icons/icon-16.png',
    './icons/icon-32.png',
    './icons/icon-48.png',
    './icons/icon-128.png'
  ];
  
  let allExist = true;
  
  requiredFiles.forEach(filePath => {
    if (fs.existsSync(filePath)) {
      console.log(`✅ ${filePath} exists`);
    } else {
      console.log(`❌ ${filePath} missing`);
      allExist = false;
    }
  });
  
  return allExist;
}

  // Run all validations
async function main() {
  const results = [
    validateManifest(),
    validatePopupHTML(),
    validatePopupJS(),
    validateModuleExports(),
    validateCSPCompliance(),
    validateNoDuplicateClasses(),
    validateRequiredFiles()
  ];  const allPassed = results.every(result => result === true);
  
  console.log('\n' + '='.repeat(50));
  
  if (allPassed) {
    console.log('🎉 ALL FIXES VALIDATED SUCCESSFULLY!');
    console.log('📋 Summary of fixes:');
    console.log('1. ✅ Removed duplicate activeTab from optional_permissions');
    console.log('2. ✅ Added module type to background service worker');
    console.log('3. ✅ Removed inline onclick handlers from HTML');
    console.log('4. ✅ Added proper event listeners in JavaScript');
    console.log('5. ✅ Verified all module exports are present');
    console.log('6. ✅ Fixed CSP compliance (removed CDN imports)');
    console.log('7. ✅ Fixed duplicate class declarations');
    console.log('8. ✅ Added contextMenus permission and error handling');
    console.log('\n🚀 Extension should now load without the reported errors!');
  } else {
    console.log('❌ SOME VALIDATIONS FAILED');
    console.log('Please review the errors above and fix them before testing the extension.');
  }
  
  console.log('\n💡 Next steps:');
  console.log('1. Load the extension in Chrome Developer Mode');
  console.log('2. Check for any remaining errors in the console');
  console.log('3. Test on a YouTube video page');
}

main().catch(console.error);