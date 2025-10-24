# Quickstart Guide: Video Entry Management System

**Feature**: 003-update-the-video  
**Purpose**: Validate the enhanced video entry save/preview/edit workflows work correctly across all three tiers

## Prerequisites

- Chrome browser with extension loaded unpacked from `/media/theww/AI/Code/AI/YTExtention`
- Local Ollama running on `http://127.0.0.1:11434` (for Tier 2/3 tests)
- At least one Ollama model installed (recommended: `qwen3:4B`)
- Test YouTube video URL ready (e.g., a short tutorial video)

## Quick Test Scenarios

### Scenario 1: Prerequisites Check

**Goal**: Verify Ollama is installed and configured before using the extension

1. **Check Ollama Installation**:
   ```bash
   # Check if Ollama is running
   curl http://127.0.0.1:11434/api/tags
   
   # If not installed, follow setup guide
   # https://ollama.ai/download
   ```

2. **Verify Required Models**:
   ```bash
   # Check installed models
   ollama list
   
   # Pull recommended models if missing
   ollama pull qwen3:4B        # For summaries and categories
   ollama pull qwen3:2B        # For tag generation
   ollama pull nomic-embed-text # For connections (optional)
   ```

3. **Open Extension**:
   - Navigate to any YouTube video
   - Click extension icon → Side panel opens
   - Verify status indicator shows "🤖 AI Ready" (green)

4. **If Ollama Not Detected**:
   - Extension shows: "⚠️ Ollama Required"
   - Prominent message: "This extension requires Ollama for AI-powered video analysis"
   - [Install Ollama] button (opens download page)
   - [Setup Guide] button (opens configuration help)
   - Cannot proceed with saving until Ollama is running

5. **Settings Configuration** (optional):
   - Go to Settings tab
   - "AI Models" section shows detected models
   - Can configure model preferences:
     - Summary model: `qwen3:4B` (default) or `summary:latest`
     - Category model: `qwen3:4B`
     - Tag model: `qwen3:2B`
   - [Auto-download missing models] toggle

**Expected Result**: Extension verifies Ollama prerequisite before allowing video saves. Clear guidance for setup if missing.

---

### Scenario 2: Standard Save with AI

**Goal**: Save a video with automatic AI summary, category, and tags (standard workflow)

1. **Prerequisites**: Ollama running with `qwen3:4B` and `qwen3:2B` models

2. **Navigate**:
   - Open YouTube video: `https://www.youtube.com/watch?v=example-tutorial`
   - Side panel: Verify "🤖 AI Ready" status indicator

3. **Fill Form**:
   - Video metadata auto-populated (title, channel, etc.)
   - Select collection: "Tutorials"
   - Add optional user tags: `javascript, beginner`
   - Add notes: `Great introduction to React hooks`
   - Add AI guidance (optional): `This is a beginner-friendly coding tutorial`
   - Leave "Find Connections" unchecked (for faster test)
   
   **Note**: No toggles for Summary/Category/Tags - these run automatically!

4. **Save**:
   - Click "Save Video"
   - See processing indicators:
     - "Extracting metadata..." (1s)
     - "Generating AI summary..." (3-5s)
     - "Suggesting category..." (1-2s)
     - "Generating tags..." (1-3s)

5. **Preview**:
   - Modal shows AI-generated content:
     - ✅ Summary: 2-3 sentences about video content
     - ✅ Suggested Category: "Programming" or similar
     - ✅ Generated Tags: Array of relevant tags (e.g., `javascript, beginner, tutorial`)
     - ✅ Confidence: ~0.7-0.9
   - Original user input preserved:
     - Collections: Tutorials
     - User guidance visible but not editable in preview

6. **Edit in Preview** (optional):
   - Click "Edit Categories" → Multi-select dropdown opens
   - Remove "Programming", add "Web Development"
   - Click "Add Tag" → Type "front-end" → Create new tag
   - Modify notes: Add personal comment

7. **Confirm**:
   - Click "Confirm and Save"
   - Video saved with both AI and user inputs

8. **Verify**:
   - Library → Find video
   - Detail view shows:
     - AI summary present
     - Category: "Web Development" (your edit)
     - Tags: Mix of AI-generated + user tags + new "front-end" tag
     - Notes: Your modified text

**Expected Result**: Video saved with AI insights, user can override AI suggestions in preview before finalizing.

---

### Scenario 3: Preview with AI Feedback

**Goal**: Regenerate AI summary based on natural language feedback

1. **Prerequisites**: Same as Scenario 2

2. **Save Video** (follow steps 1-5 from Scenario 2)

3. **In Preview Modal**:
   - Read AI summary: "This video covers React hooks basics..."
   - Add feedback in "AI Feedback" textarea:
     ```
     The summary missed the focus on useState and useEffect hooks specifically.
     Please emphasize the practical examples shown.
     ```

4. **Regenerate**:
   - Click "Regenerate with Feedback"
   - Processing indicator: "Re-analyzing with your feedback..."
   - New summary appears after ~5-8s:
     - ✅ Updated to mention useState and useEffect specifically
     - ✅ Includes mention of practical examples
     - ✅ Confidence may be higher due to additional context

5. **Verify Changes**:
   - Compare old vs new summary side-by-side (shown in preview)
   - Tags may also update based on refined understanding

6. **Confirm**:
   - Click "Confirm and Save"
   - Final video entry uses regenerated AI insights

**Expected Result**: AI adapts summary based on user feedback, providing more accurate insights.

---

### Scenario 4: Save with Connection Discovery (Optional Feature)

**Goal**: Save video and discover connections to existing library entries

1. **Prerequisites**:
   - Ollama running with embedding model:
     ```bash
     ollama pull nomic-embed-text
     ```
   - Existing library with 5+ videos on related topics

2. **Navigate**: Same as Scenario 2

3. **Fill Form (Advanced)**:
   - Enable "Find Connections" checkbox
   - Add guidance describing topic relationships:
     ```
     This video builds on the concepts from my previous React videos
     ```
   - Select collection

4. **Save**:
   - Click "Save Video"
   - Extended processing time (10-25s):
     - "Generating summary..." (3s)
     - "Suggesting category..." (1s)
     - "Generating tags..." (1s)
     - "Analyzing connections..." (5-15s)
       - Progress sub-steps:
         - "Generating embeddings..."
         - "Computing similarity..."
         - "Ranking relationships..."

5. **Preview**:
   - AI Insights section includes "Connections Found: 3"
   - Connections section shows:
     ```
     🔗 Related Videos:
     - "React Hooks Introduction" (similarity: 0.87, topical)
     - "JavaScript ES6 Features" (similarity: 0.65, prerequisite)
     - "Building React Components" (similarity: 0.78, sequential)
     ```
   - Each connection clickable to view that video

6. **Confirm**:
   - Click "Confirm and Save"
   - Video saved with connection data

7. **Verify Bidirectional Connections**:
   - Go to one of the connected videos' detail view
   - See "Related Videos" section now includes your new video
   - Connections are bidirectional

**Expected Result**: Video saved with intelligent connections to existing content, creating knowledge graph.

---

### Scenario 5: Edit Existing Entry

**Goal**: Edit an already-saved video from library detail view

1. **Navigate**:
   - Library tab → Click any saved video
   - Detail view opens

2. **Click Edit**:
   - "✏️ Edit" button in detail view
   - Edit modal opens pre-filled with current values:
     - Categories: Current category selected in dropdown
     - Tags: Current tags shown as dismissible chips
     - Notes: Current notes text

3. **Modify**:
   - Categories: Change from "Programming" to "Web Development"
   - Tags: Remove "beginner", add "advanced" and "typescript"
   - Notes: Append new paragraph about rewatching

4. **Preview**:
   - Click "Preview Changes"
   - Shows diff:
     - ❌ Removed: Category "Programming", tag "beginner"
     - ✅ Added: Category "Web Development", tags "advanced" + "typescript"
     - ✏️ Modified: Notes (shows before/after)

5. **Regenerate AI** (optional):
   - Toggle "Regenerate AI insights with new context"
   - AI re-analyzes with updated tags/category
   - New summary reflects "advanced" level

6. **Save**:
   - Click "Save Changes"
   - Entry updated in IndexedDB
   - Edit history recorded in `uiMetadata.editHistory`

7. **Verify**:
   - Detail view refreshes with new values
   - Library grid shows updated category badge
   - Search by new tags finds this video

**Expected Result**: Entry successfully edited, all changes persisted, AI insights regenerated if requested.

---

### Scenario 6: Duplicate Detection

**Goal**: Attempt to save the same video twice

1. **Navigate**: YouTube video already in library

2. **Attempt Save**:
   - Click "Save Video"
   - System checks `youtubeId` against database

3. **Error Shown**:
   - Preview modal shows validation error:
     ```
     ⚠️ Duplicate Video
     This video is already in your library.
     
     [View Existing Entry] [Cancel]
     ```

4. **View Existing**:
   - Click "View Existing Entry"
   - Redirects to detail view of existing video
   - No new entry created

**Expected Result**: Duplicate prevented, user directed to existing entry.

---

### Scenario 7: Ollama Service Recovery

**Goal**: Handle Ollama service interruption gracefully

1. **Simulate Service Stop**:
   ```bash
   # Stop Ollama mid-session
   pkill ollama
   ```

2. **Attempt Save**:
   - Try to save a video
   - Extension detects Ollama unavailable
   - Shows error: "⚠️ Ollama Connection Lost"
   - Message: "Unable to reach Ollama service. Please ensure Ollama is running."
   - [Retry Connection] button
   - [Troubleshooting Guide] link

3. **Restart Service**:
   ```bash
   # Restart Ollama
   ollama serve &
   ```

4. **Retry**:
   - Click "Retry Connection"
   - Status indicator changes to "🤖 AI Ready"
   - Can now proceed with saving

5. **Auto-Recovery** (alternative):
   - Extension polls for Ollama every 10 seconds when disconnected
   - Automatically reconnects when service available
   - Shows notification: "✅ Ollama reconnected"

**Expected Result**: Clear error messaging when Ollama unavailable, easy recovery when service restored, no data loss.

---

## Validation Checklist

After running all scenarios, verify:

### Data Integrity
- [ ] No duplicate entries in IndexedDB (check `byYoutubeId` index)
- [ ] All immutable fields unchanged after edits (title, author, URL, etc.)
- [ ] Edit history tracked in `uiMetadata.editHistory`
- [ ] Category/tag `usageCount` accurate (matches actual usage)

### AI Processing
- [ ] AI insights stored separately from video metadata
- [ ] `processingStatus` accurately reflects state
- [ ] Regeneration preserves original metadata
- [ ] Multiple models can be configured (check `aiInsights.ollamaModel`)

### UI/UX
- [ ] Multi-select dropdowns allow create-new inline
- [ ] Preview shows all fields before save
- [ ] Error messages clear and actionable
- [ ] Loading indicators show progress for long operations
- [ ] Keyboard navigation works (Tab, Enter, Esc)

### Performance
- [ ] Library loads <500ms with 100 videos
- [ ] Preview appears <200ms after clicking save
- [ ] AI processing completes within expected timeframes (see research.md)
- [ ] No UI freezing during AI processing (async operations)

### Edge Cases
- [ ] Very long descriptions truncated gracefully
- [ ] Special characters in tags handled (emoji, unicode)
- [ ] Empty notes field saves successfully
- [ ] Category with 0 usage can be deleted
- [ ] Ollama timeout triggers error, not infinite loading

## Troubleshooting

### AI Features Not Available
```bash
# Check Ollama running
curl http://127.0.0.1:11434/api/tags

# Check models installed
ollama list

# Restart Ollama
pkill ollama && ollama serve &
```

### Extension Not Loading
```bash
# Check for JavaScript errors
# Chrome DevTools → Console

# Reload extension
# chrome://extensions → Click reload

# Check manifest
cat manifest.json | jq .
```

### IndexedDB Issues
```javascript
// Clear database in browser console
indexedDB.deleteDatabase('YouTubeCollections');
// Then reload extension
```

### Performance Issues
```javascript
// Check video count
const repo = new VideoEntryRepository();
const stats = await repo.getEnhancedStats();
console.log(stats);

// If >500 videos, consider pagination
```

## Success Criteria

All scenarios pass if:

1. ✅ Videos save successfully in all three tiers
2. ✅ Preview shows accurate data before finalizing
3. ✅ AI insights generated and editable
4. ✅ Duplicates prevented
5. ✅ Edits persist correctly
6. ✅ Offline mode functional
7. ✅ No data loss or corruption
8. ✅ UI responsive and intuitive

## Next Steps

After validation:
- Run automated test suite: `npm test`
- Test with real YouTube content (various video types)
- Load test with large library (500+ videos)
- Accessibility audit (screen reader, keyboard-only)
- Performance profiling (Chrome DevTools → Performance tab)

---

**Estimated Time**: 30-45 minutes for all scenarios  
**Complexity**: Medium (requires Ollama setup)  
**Critical Path**: Scenarios 1-3 (basic functionality)  
**Optional**: Scenarios 4-7 (advanced features)
