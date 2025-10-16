# Chrome DevTools MCP Guide for YouTube Extension Testing

## Quick Reference for Testing YouTube Video Collections Extension

### 1. Initial Setup

```bash
# Start Chrome with remote debugging
google-chrome --remote-debugging-port=9222 --user-data-dir=/tmp/chrome-debug --no-first-run &

# Verify connection
mcp_chromedevtool_list_pages
```

### 2. Extension Testing Workflow

#### A. Navigate to YouTube Video Page
```javascript
mcp_chromedevtool_navigate_page("https://www.youtube.com/watch?v=[VIDEO_ID]")
mcp_chromedevtool_take_screenshot() // Verify page loaded
```

#### B. Access Extension Popup (Method 1 - Direct URL)
```javascript
// Get extension ID from chrome://extensions or manifest
mcp_chromedevtool_navigate_page("chrome-extension://[EXTENSION_ID]/popup.html")
```

#### C. Test Content Script Injection (Method 2)
```javascript
// Check if content script loaded
mcp_chromedevtool_evaluate_script(() => {
  return {
    hasExtensionElements: document.querySelectorAll('[data-yt-extension]').length,
    extensionScripts: Array.from(document.scripts).filter(s => s.src.includes('chrome-extension')),
    contentScriptLoaded: typeof window.ytExtensionContentScript !== 'undefined'
  };
})
```

### 3. Extension Popup Analysis

#### A. Take Snapshot for Element IDs
```javascript
mcp_chromedevtool_take_snapshot()
// Find elements like: uid=X_Y for form fields, buttons, etc.
```

#### B. Fill Form Fields
```javascript
// Fill tags field
mcp_chromedevtool_fill("TAGS_FIELD_UID", "ai, tutorial, machine learning")

// Fill notes field  
mcp_chromedevtool_fill("NOTES_FIELD_UID", "Great explanation of concepts")

// Select collection
mcp_chromedevtool_fill("COLLECTION_SELECT_UID", "🎓 Tutorials")
```

#### C. Test AI Features (Tier 2+)
```javascript
// Enable AI checkboxes
mcp_chromedevtool_click("AI_SUMMARY_CHECKBOX_UID")
mcp_chromedevtool_click("AI_TAGS_CHECKBOX_UID")
mcp_chromedevtool_click("AI_CONNECTIONS_CHECKBOX_UID")
```

#### D. Submit Form
```javascript
mcp_chromedevtool_click("SAVE_BUTTON_UID")
```

### 4. Performance Testing

#### A. Popup Performance
```javascript
mcp_chromedevtool_performance_start_trace(true, true) // autoStop, reload
// Analyze LCP, CLS, loading times
```

#### B. Content Script Performance
```javascript
// Test on heavy YouTube pages
mcp_chromedevtool_navigate_page("https://www.youtube.com/watch?v=[LONG_VIDEO]")
mcp_chromedevtool_performance_start_trace(false, true) // Monitor ongoing performance
// Wait for content script injection and processing
mcp_chromedevtool_performance_stop_trace()
```

### 5. Console Debugging

#### A. Check Extension Errors
```javascript
mcp_chromedevtool_list_console_messages()
// Look for extension-related errors, warnings
```

#### B. Service Worker Debugging
```javascript
// Navigate to extension background page
mcp_chromedevtool_navigate_page("chrome://extensions/")
// Click service worker link to debug background script
```

### 6. Extension State Testing

#### A. Check Extension Storage
```javascript
mcp_chromedevtool_evaluate_script(() => {
  return chrome.storage.local.get().then(data => data);
})
```

#### B. Test Message Passing
```javascript
mcp_chromedevtool_evaluate_script(() => {
  return chrome.runtime.sendMessage({
    action: 'test-connection',
    source: 'devtools-test'
  });
})
```

### 7. Multi-Tab Testing

#### A. Open Multiple YouTube Tabs
```javascript
mcp_chromedevtool_new_page("https://www.youtube.com/watch?v=VIDEO1")
mcp_chromedevtool_new_page("https://www.youtube.com/watch?v=VIDEO2") 
mcp_chromedevtool_list_pages() // See all tabs
mcp_chromedevtool_select_page(1) // Switch between tabs
```

#### B. Test Extension Across Tabs
```javascript
// Test that popup works on different YouTube pages
// Test that content scripts don't interfere with each other
```

### 8. AI Integration Testing (Tier 2/3)

#### A. Check Ollama Connection
```javascript
mcp_chromedevtool_evaluate_script(() => {
  return fetch('http://127.0.0.1:11434/api/version')
    .then(r => r.json())
    .catch(e => ({error: e.message}));
})
```

#### B. Simulate AI Processing States
```javascript
// Test different AI processing states in popup
// Monitor for processing indicators, error states, success states
```

### 9. Responsive Testing

#### A. Test Different Popup Sizes
```javascript
mcp_chromedevtool_resize_page(300, 500) // Smaller popup
mcp_chromedevtool_resize_page(400, 600) // Larger popup
```

### 10. Network Testing

#### A. Monitor Extension Requests
```javascript
mcp_chromedevtool_list_network_requests()
// Check for:
// - Ollama API calls (127.0.0.1:11434)
// - YouTube API calls
// - Extension resource loads
```

### Common Extension Testing Patterns

#### Quick Extension Health Check
```javascript
// 1. Navigate to YouTube
mcp_chromedevtool_navigate_page("https://www.youtube.com/watch?v=dQw4w9WgXcQ")

// 2. Check content script loaded
mcp_chromedevtool_evaluate_script(() => window.ytExtensionLoaded)

// 3. Test popup
mcp_chromedevtool_navigate_page("chrome-extension://emmabkiiofngoidmjopofnillelhfcmm/popup.html")

// 4. Take screenshot
mcp_chromedevtool_take_screenshot()

// 5. Check console for errors
mcp_chromedevtool_list_console_messages()
```

#### Form Testing Sequence
```javascript
// 1. Fill all form fields with test data
// 2. Enable AI features if available
// 3. Click save button
// 4. Verify success/error states
// 5. Check that data was stored properly
```

### Debugging Tips

1. **Always check console first**: `mcp_chromedevtool_list_console_messages()`
2. **Use snapshots for element IDs**: Don't guess UIDs, always take snapshot
3. **Test real YouTube videos**: Use actual video URLs, not test pages
4. **Check extension permissions**: Verify extension has access to YouTube
5. **Monitor network requests**: Watch for failed API calls
6. **Test tier progression**: Verify behavior changes between tiers
7. **Test offline scenarios**: What happens when Ollama is down?

### Extension-Specific Gotchas

1. **Extension popups close quickly**: Work fast or use background page debugging
2. **Content scripts may not load**: Check matches in manifest.json
3. **CORS issues with Ollama**: Verify localhost permissions
4. **Storage quota limits**: Test with large datasets
5. **YouTube page updates**: Dynamic content may break selectors