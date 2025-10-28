# How to Test StudyViewer Component

## Problem
Opening `study-viewer-test.html` directly in browser causes CORS errors because ES6 modules don't work with `file://` protocol.

## Solution
Load the test file through the Chrome Extension:

### Method 1: Via Chrome Extension (Recommended)

1. **Load the extension** (if not already loaded):
   ```
   chrome://extensions/
   → Enable "Developer mode"
   → "Load unpacked"
   → Select: /media/theww/AI/Code/AI/YTExtention
   ```

2. **Get your extension ID**:
   - Look at the extension card in chrome://extensions/
   - Example ID: `abcdefghijklmnopqrstuvwxyz123456`

3. **Open the test file via extension URL**:
   ```
   chrome-extension://YOUR_EXTENSION_ID/tests/manual/study-viewer-test.html
   ```
   
   Replace `YOUR_EXTENSION_ID` with your actual extension ID.

4. **Test the component**:
   - Click "Test Case 1" - Creates basic study with metadata
   - Click "Test Case 2" - Tests rich markdown rendering
   - Click "Test Case 3" - Tests multi-version study
   - Click "Export" button in rendered study to test download

### Method 2: Simple HTTP Server (Alternative)

If you prefer not to use the extension context:

```bash
cd /media/theww/AI/Code/AI/YTExtention
python3 -m http.server 8000
```

Then open: `http://localhost:8000/tests/manual/study-viewer-test.html`

**Note**: You'll need to update the script paths in the HTML to use relative paths without `../../` since the server serves from root.

## Expected Results

### Test Case 1: Basic Study
✅ Study title appears: "Power Dynamics Synthesis"
✅ Metadata shows: Created date, version 1, 3 sources
✅ Source links display with YouTube icons
✅ Tags display: "philosophy", "power", "society"
✅ Markdown content renders with headings and blockquotes
✅ Export button appears in header

### Test Case 2: Rich Markdown
✅ All markdown elements render:
  - Headers (H1, H2, H3)
  - Bold, italic, inline code
  - Unordered and ordered lists
  - Code blocks with syntax highlighting
  - Blockquotes
  - Tables
  - Links

### Test Case 3: Multi-Version Study
✅ Study shows version 3
✅ Version history displays 3 entries:
  - v1: Created
  - v2: Appended content
  - v3: Appended content
✅ Content includes all 3 sections
✅ Source count increases (1 → 2 → 4 videos)

## Troubleshooting

### "StudyRepository is not defined"
**Cause**: Scripts loaded in wrong order
**Fix**: Check that `StudyRepository.js` loads before `StudyViewer.js`

### "marked is not defined"
**Cause**: marked.js not loaded
**Fix**: Verify `lib/marked.min.js` exists (35KB file)

### "Database error"
**Cause**: IndexedDB not accessible
**Fix**: Ensure you're using chrome-extension:// or http:// protocol (not file://)

### Export doesn't work
**Cause**: Browser blocking downloads
**Fix**: Check Chrome settings → Downloads → Allow downloads from extension

## Files Modified

The test file has been updated to work without ES6 modules:
- Removed `type="module"` from script tags
- Changed to regular `<script>` tags with global variables
- Load order: marked.js → idb-compat.js → validators.js → BaseRepository.js → StudyRepository.js → StudyViewer.js

StudyViewer.js has been updated to support both module and non-module usage:
- Wrapped in IIFE (Immediately Invoked Function Expression)
- Exposes `window.StudyViewer` for global access
- Still works as ES6 module when imported

## Next Steps

After testing manually:
1. Create automated integration tests
2. Test in study-viewer.html (new tab context)
3. Integrate with sidepanel.js for Studies tab
