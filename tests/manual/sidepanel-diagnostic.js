/**
 * Sidepanel Diagnostic Script
 * 
 * Paste this into the sidepanel's DevTools console to check current state
 * 
 * Usage:
 * 1. Right-click sidepanel → Inspect
 * 2. Open Console tab
 * 3. Paste this entire script
 * 4. Press Enter
 * 5. Share the output
 */

console.log('🔍 SIDEPANEL DIAGNOSTIC SCRIPT\n' + '='.repeat(50));

// 1. Check DOM elements
const elements = {
  chatTab: document.querySelector('#chat-tab'),
  libraryTab: document.querySelector('#library-tab'),
  settingsTab: document.querySelector('#settings-tab'),
  chatInput: document.querySelector('#chat-input'),
  sendButton: document.querySelector('#sendChatBtn'),
  messagesContainer: document.querySelector('#chat-messages'),
  saveForm: document.querySelector('#save-form'),
  videoPreview: document.querySelector('#video-preview')
};

console.log('\n📋 DOM Elements Check:');
for (const [name, element] of Object.entries(elements)) {
  const exists = element !== null;
  const visible = exists && element.offsetParent !== null;
  console.log(`  ${exists ? '✅' : '❌'} ${name}: ${exists ? (visible ? 'VISIBLE' : 'hidden') : 'NOT FOUND'}`);
}

// 2. Check IndexedDB
console.log('\n💾 IndexedDB Check:');
const dbRequest = indexedDB.open('YouTubeCollections', 5);

dbRequest.onsuccess = (event) => {
  const db = event.target.result;
  console.log(`  ✅ Database: ${db.name} v${db.version}`);
  console.log(`  📦 Object Stores (${db.objectStoreNames.length}):`);
  
  for (const storeName of db.objectStoreNames) {
    console.log(`    - ${storeName}`);
  }
  
  // Check video entries count
  const tx = db.transaction(['videoEntries'], 'readonly');
  const store = tx.objectStore('videoEntries');
  const countRequest = store.count();
  
  countRequest.onsuccess = () => {
    console.log(`\n  📹 Video Entries: ${countRequest.result} videos`);
  };
  
  db.close();
};

dbRequest.onerror = () => {
  console.log(`  ❌ Database Error: ${dbRequest.error}`);
};

// 3. Check Ollama connection
console.log('\n🤖 Ollama Connection Check:');
fetch('http://127.0.0.1:11434/api/tags')
  .then(res => res.json())
  .then(data => {
    console.log(`  ✅ Ollama Connected`);
    console.log(`  📦 Available Models (${data.models?.length || 0}):`);
    data.models?.forEach(model => {
      console.log(`    - ${model.name} (${(model.size / 1e9).toFixed(2)} GB)`);
    });
  })
  .catch(error => {
    console.log(`  ❌ Ollama Offline: ${error.message}`);
  });

// 4. Check current state
console.log('\n🎯 Current UI State:');
console.log(`  Active Tab: ${document.querySelector('[role="tab"][aria-selected="true"]')?.textContent || 'UNKNOWN'}`);
console.log(`  URL: ${window.location.href}`);

// 5. Check for errors
console.log('\n⚠️ Recent Console Errors:');
console.log('  (Check above for any red error messages)');

console.log('\n' + '='.repeat(50));
console.log('✅ Diagnostic complete! Share the output above.');
