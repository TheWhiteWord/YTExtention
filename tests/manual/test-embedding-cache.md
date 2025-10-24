# Manual Test: Embedding Cache Performance

This document describes how to manually test the embedding cache implementation in the Service Worker.

## ⚠️ IMPORTANT: Service Worker Console Required

**Do NOT run these tests in the regular page console (F12)!**

The embedding cache lives in the **Service Worker** (background.js), not in the page context. You must use the **Service Worker Inspector Console**.

**How to Access Service Worker Console:**
1. Go to `chrome://extensions/`
2. Enable "Developer mode" (top-right toggle)
3. Find "YouTube Collections" extension
4. Click the blue **"Service Worker"** link
5. A new DevTools window opens - this is the Service Worker console

**Visual Guide:**
```
chrome://extensions/ page:
┌─────────────────────────────────────────┐
│ YouTube Collections              [⚙️]  │
│ ID: abc123...                           │
│ Inspect views: Service Worker (⬅️ CLICK THIS!)  │
└─────────────────────────────────────────┘
```

## Prerequisites

1. Extension installed and loaded in Chrome
2. Ollama running with `embeddinggemma:latest` model
3. At least a few videos saved with embeddings

## Test Procedure

### Test 1: Cache Population and Speed Improvement

**IMPORTANT**: You must run these tests in the **Service Worker console**, NOT the regular page console (F12).

#### How to Open Service Worker Console:

**Method 1 (Recommended):**
1. Open a new tab and navigate to: `chrome://extensions/`
2. Enable "Developer mode" (toggle in top-right corner)
3. Find "YouTube Collections" extension in the list
4. Look for the blue **"Service Worker"** link (or "background page")
5. Click it to open the Service Worker inspector console

**Method 2:**
1. Press F12 to open DevTools
2. Go to **"Application"** tab
3. In left sidebar, expand **"Service Workers"**
4. Find your extension's Service Worker
5. Click **"inspect"** button

**Verify You're in the Right Console:**
The Service Worker console should:
- Show messages from `background.js` (like "🎯 YouTube Collections loaded")
- Have a title bar showing "Service Worker - chrome-extension://..."
- Be a separate window from the main page console

**Quick Verification Test:**
```javascript
// Run this first to confirm you're in the Service Worker context
// (Functions are already loaded in background.js - no import needed!)
console.log('✅ Service Worker console confirmed!', getEmbeddingCacheStats());
```

If you see `getEmbeddingCacheStats is not defined`, you're in the wrong console. Make sure you opened the **Service Worker** inspector, not just F12 on the extension page.

**Note**: Chrome doesn't allow `import()` in the Service Worker console, but all functions from `background.js` are already available globally, so you can call them directly!

#### Run the Performance Test:

Once you've confirmed you're in the Service Worker console, run the following code:

```javascript
// Note: All these classes/functions are already loaded in background.js
// No need to import in Service Worker console!

// Clear cache to start fresh
clearEmbeddingCache();

// Generate a test query embedding
const queryEmbedding = await EmbeddingService.generateEmbedding('Python programming tutorial');

console.log('=== Test 1: First Search (Uncached) ===');
const start1 = performance.now();
const results1 = await EmbeddingStore.findSimilar(queryEmbedding, 5);
const duration1 = performance.now() - start1;
console.log(`First search: ${duration1.toFixed(1)}ms`);
console.log(`Results: ${results1.length} videos found`);

// Check cache stats
const stats1 = getEmbeddingCacheStats();
console.log(`Cache stats: ${stats1.size} entries, ${stats1.memoryEstimateMB.toFixed(2)}MB`);

console.log('\n=== Test 2: Second Search (Cached) ===');
const start2 = performance.now();
const results2 = await EmbeddingStore.findSimilar(queryEmbedding, 5);
const duration2 = performance.now() - start2;
console.log(`Second search: ${duration2.toFixed(1)}ms`);
console.log(`Results: ${results2.length} videos found`);

// Calculate speed improvement
const speedup = ((duration1 - duration2) / duration1 * 100).toFixed(0);
console.log(`\n✅ Speed improvement: ${speedup}% faster (${duration1.toFixed(1)}ms → ${duration2.toFixed(1)}ms)`);
```

**Expected Results**:
- First search: ~50-100ms (depending on number of videos)
- Second search: ~10-30ms (significantly faster)
- Speed improvement: >50% faster
- Cache size: Should show number of videos with embeddings

### Test 2: Cache Invalidation on Service Worker Restart

1. Run a search to populate the cache (see Test 1)
2. Check cache stats - should show cached entries
3. Restart the Service Worker:
   - Go to `chrome://extensions/`
   - Click "Reload" on the extension
4. Check cache stats again - should be empty (size: 0)

```javascript
// Before restart (functions are globally available in Service Worker)
console.log('Before restart:', getEmbeddingCacheStats());

// [RELOAD EXTENSION - Go to chrome://extensions/ and click Reload]

// After restart (re-open Service Worker console)
console.log('After restart:', getEmbeddingCacheStats());
```

**Expected Results**:
- Before restart: Cache size > 0
- After restart: Cache size = 0 (session-only cache cleared)

### Test 3: Memory Usage Validation

Test that cache memory usage is within acceptable limits (~3MB for 1000 videos).

```javascript
// Functions are globally available in Service Worker - no import needed

// Run a search to populate cache
const queryEmbedding = await EmbeddingService.generateEmbedding('test query');
await EmbeddingStore.findSimilar(queryEmbedding, 5);

// Check memory usage
const stats = getEmbeddingCacheStats();
console.log(`Cache size: ${stats.size} videos`);
console.log(`Memory estimate: ${stats.memoryEstimateMB.toFixed(2)}MB`);
console.log(`Per video: ${(stats.memoryEstimateMB / stats.size).toFixed(4)}MB`);
```

**Expected Results**:
- Per video: ~0.003MB (3KB) - 768 dimensions × 4 bytes per Float32
- 100 videos: ~0.3MB
- 1000 videos: ~3MB
- Memory usage should be acceptable and match estimates

### Test 4: Cache Graceful Degradation (Test Environment)

When running in Node.js test environment (not Service Worker), cache should gracefully degrade.

```bash
# Run existing EmbeddingStore contract tests
node --test tests/contract/EmbeddingStore.test.js
```

**Expected Results**:
- Tests should pass without cache
- Console should show: "ℹ️  Embedding cache not available (running outside Service Worker context)"
- Search still works correctly, just without cache optimization

## Success Criteria

✅ **Cache Population**: First search populates cache
✅ **Performance Improvement**: Second search is >50% faster
✅ **Session-Only**: Cache cleared on Service Worker restart
✅ **Memory Efficient**: ~3KB per video (768 × 4 bytes)
✅ **Graceful Degradation**: Works without cache in test environment
✅ **No Breaking Changes**: Existing tests still pass

## Troubleshooting

### "Cannot find module" or "import is not defined"
**Problem**: You're running the code in the wrong console (page console instead of Service Worker console)

**Solution**: 
1. Close the F12 DevTools
2. Go to `chrome://extensions/`
3. Click the **"Service Worker"** link (not "Inspect views sidepanel.html")
4. A new DevTools window will open - use that console

### Cache not populated
- Check that videos have embeddings (run backfill script if needed)
- Verify you're running code in Service Worker console, not page console

### Cache not improving performance
- Ensure you're running the same query twice
- Check that Service Worker hasn't restarted between searches
- Verify cache size > 0 with `getEmbeddingCacheStats()`

### "Module not found" errors
- Ensure you're using dynamic `import()` syntax
- Check that file paths are correct relative to background.js
- Verify extension is loaded and files exist

## Notes

- Cache is **session-only** - cleared on Service Worker restart
- Cache is **Service Worker scoped** - not available in content scripts or sidepanel
- Cache is **automatic** - no manual intervention needed during normal use
- Performance improvement varies with number of videos (more videos = bigger improvement)
