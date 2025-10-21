# Quickstart: Verify Entry Saving Fix

**Feature**: 004-fix-entry-saving  
**Objective**: Validate that saved video entries match v3 schema exactly after save workflow completion  
**Prerequisites**: Chrome browser, Ollama running locally, extension loaded in developer mode

## Test Scenario 1: Save Video with AI Insights (Happy Path)

### Setup
1. Start Ollama: `ollama serve`
2. Verify model available: `ollama pull qwen3:4b`
3. Load extension in Chrome: `chrome://extensions/` → Load unpacked
4. Navigate to any YouTube video: https://www.youtube.com/watch?v=dQw4w9WgXcQ

### Execution Steps

**Step 1: Open Extension**
```
Action: Click extension icon in toolbar
Expected: Side panel opens with "Save" tab active
Expected: Video metadata pre-populated (title, channel visible)
Expected: AI status indicator shows green "● Connected"
```

**Step 2: Fill Save Form**
```
Action: Select collection "Watch Later"
Action: Enter tags "test, schema-validation, v3"
Action: Enter notes "Testing v3 schema alignment"
Action: Leave "Find Connections" unchecked (faster test)
Expected: Form validation passes (no error messages)
Expected: Save button enabled
```

**Step 3: Submit to Preview**
```
Action: Click "Save Video" button
Expected: Preview modal opens
Expected: Loading overlay shows "Generating AI insights..."
Expected: Progress indicator animates
```

**Step 4: Verify Preview Data**
```
After 5-10 seconds:
Expected: Loading overlay disappears
Expected: Video metadata card shows:
  - Thumbnail image
  - Video title
  - Channel name
  - Publish date
  - Duration
Expected: AI insights section shows:
  - Summary (multi-sentence text)
  - Suggested category (e.g., "Music", "Tutorial")
  - Generated tags (5-10 tags)
  - Confidence score (0.7-0.9 typical)
Expected: User inputs section shows:
  - Collections: ["Watch Later"]
  - Tags: ["test", "schema-validation", "v3"]
  - Notes: "Testing v3 schema alignment"
```

**Step 5: Accept Save**
```
Action: Click "Save" button (or Ctrl+Enter)
Expected: Modal closes
Expected: Success message appears
Expected: Form resets
```

### Validation (Chrome DevTools)

**Open IndexedDB Inspector**:
```
1. Open DevTools (F12)
2. Navigate to Application tab
3. Expand IndexedDB → YouTubeCollections (version 3)
4. Click videoEntries store
5. Find most recent entry (sort by createdAt)
```

**Verify Field Names** (FR-006):
```javascript
// ✅ Correct v3 field names
entry.videoEntryId           // UUID v4 format
entry.youtubeId              // NOT 'id'
entry.canonicalUrl           // Full YouTube URL
entry.channelTitle           // NOT just 'channel'
entry.publishedAt            // ISO 8601
entry.durationSeconds        // Number, NOT 'duration' string
entry.thumbnailUrl           // NOT 'thumbnail'
entry.collections            // Array, NOT single string

// ✅ Field aliases present
entry.url === entry.canonicalUrl
entry.channel === entry.channelTitle
entry.publishDate === entry.publishedAt
entry.duration === entry.durationSeconds
entry.thumbnail === entry.thumbnailUrl
```

**Verify AI Insights Structure** (FR-008):
```javascript
// ✅ AI insights properly structured
entry.aiInsights.summary                    // String
entry.aiInsights.suggestedCategory          // UUID starting with 'cat_' (NOT category name)
entry.aiInsights.generatedTags              // Array of UUIDs starting with 'tag_' (NOT tag names)
entry.aiInsights.directionalSummaries       // Object with 6 null properties
entry.aiInsights.confidence                 // Number 0.0-1.0
entry.aiInsights.processingStatus           // 'complete'
entry.aiInsights.lastProcessed              // ISO 8601 timestamp
entry.aiInsights.errorMessage               // null
```

**Verify Category/Tag Conversion** (FR-002, FR-003):
```javascript
// Open categories store
const categoryId = entry.aiInsights.suggestedCategory;
// Find category with this ID
const category = categoriesStore.find(cat => cat.categoryId === categoryId);
category.name                // Should match what AI suggested (e.g., "Music")
category.usageCount         // Should be incremented by 1

// Open tags store
const tagIds = [...entry.tags, ...entry.aiInsights.generatedTags];
for (const tagId of tagIds) {
  const tag = tagsStore.find(t => t.tagId === tagId);
  tag.name                   // Original tag name (e.g., "test", "music")
  tag.usageCount            // Should be incremented
}
```

**Verify Required Fields Populated** (FR-007):
```javascript
// ✅ All v3 required fields present (no undefined)
entry.watchStatus                          // 'unwatched'
entry.watchPercent                         // 0
entry.lastWatchedAt                        // null
entry.connections.relatedVideos            // []
entry.connections.similarityScores         // {}
entry.connections.learningPath             // {prerequisites: [], nextSteps: []}
entry.uiMetadata.lastViewed                // null
entry.uiMetadata.viewCount                 // 0
entry.uiMetadata.bookmarked                // false
entry.uiMetadata.editHistory               // []
entry.syncState                            // 'dirty'
entry.createdAt                            // ISO 8601, recent
entry.updatedAt                            // ISO 8601, === createdAt
```

### Success Criteria

- [x] Entry exists in videoEntries store
- [x] All field names match v3 schema (youtubeId, channelTitle, durationSeconds, etc.)
- [x] Field aliases populated correctly (url, channel, duration, etc.)
- [x] Category stored as ID (cat_xxx) not name string
- [x] Tags stored as IDs (tag_xxx) not name strings
- [x] AI insights structure complete (all 10 subfields present)
- [x] DirectionalSummaries object has all 6 direction properties (even if null)
- [x] Category and tag usage counts incremented
- [x] All required v3 fields present (no undefined values)
- [x] Collections is array with at least one element

### Expected Console Output (Simplified Logging)

```
📊 Save Video Workflow
  ✅ Transforming preview data to v3 schema
  🔍 Validated repository input (all fields present)
  ✅ Creating video entry via repository
  📊 Category "Music" → ID: cat_abc123 (usage: 1 → 2)
  📊 Tag "test" → ID: tag_def456 (usage: 0 → 1)
  📊 Tag "schema-validation" → ID: tag_ghi789 (usage: 0 → 1)
  ✅ Entry saved successfully
     videoEntryId: video_jkl012
     title: "Rick Astley - Never Gonna Give You Up"
```

**No Verbose Logs** (noise reduction):
```
❌ "Repository initialized" (suppressed)
❌ "Database connection opened" (suppressed)
❌ "Transaction started" (DEBUG level)
❌ Full entry object dump (DEBUG level)
```

---

## Test Scenario 2: Save Video Without AI (Offline Mode)

### Setup
1. Stop Ollama: Kill ollama process
2. Verify offline: `curl http://127.0.0.1:11434/api/tags` (should fail)
3. Navigate to different YouTube video

### Execution Steps

Same as Scenario 1, Steps 1-2, then:

**Step 3: Submit to Preview (No AI)**
```
Action: Click "Save Video" button
Expected: Preview modal opens immediately (no loading)
Expected: AI insights section shows:
  - Summary: (empty/placeholder)
  - Category: (not suggested)
  - Generated Tags: (none)
Expected: User inputs section still shows collections/tags/notes
```

**Step 4: Accept Save**
```
Action: Click "Save" button
Expected: Save completes without AI processing
```

### Validation

**Verify AI Insights Offline Structure**:
```javascript
entry.aiInsights.summary                 // null
entry.aiInsights.suggestedCategory       // null
entry.aiInsights.generatedTags           // []
entry.aiInsights.processingStatus        // 'offline'
entry.aiInsights.lastProcessed           // null
entry.aiInsights.errorMessage            // null

// ✅ Structure still valid (all fields present)
entry.aiInsights.directionalSummaries    // {technical: null, ...}
entry.aiInsights.confidence              // 0
```

### Success Criteria

- [x] Entry saved without AI insights
- [x] aiInsights object present with offline structure
- [x] User inputs (collections, tags, notes) saved correctly
- [x] All required v3 fields present
- [x] processingStatus = 'offline'

---

## Test Scenario 3: Duplicate Detection

### Setup
1. Use same video from Scenario 1
2. Extension should detect duplicate

### Execution Steps

**Step 1: Attempt to Save Same Video**
```
Action: Navigate to previously saved video
Action: Open extension
Expected: Form shows warning "⚠️ This video is already saved"
Expected: Save button still enabled (allows overwrite)
```

**Step 2: Submit Anyway**
```
Action: Click "Save Video"
Expected: Preview modal opens
Expected: Warning banner shows "⚠️ This video already exists in your library"
```

**Step 3: Try to Save**
```
Action: Click "Save" button
Expected: Error message "Video with YouTube ID xxx already exists"
Expected: Original entry unchanged in database
```

### Success Criteria

- [x] Duplicate detection via youtubeId unique index
- [x] Clear error message shown
- [x] Original entry not corrupted
- [x] Usage counts not double-incremented

---

## Test Scenario 4: Category/Tag Deduplication

### Setup
1. Navigate to new video
2. Will test that existing categories/tags are reused

### Execution Steps

**Step 1: Save Video with Existing Category**
```
Action: Fill form, AI suggests "Music" (already exists from Scenario 1)
Action: Save
```

### Validation

**Verify Category Reused**:
```javascript
// Should reuse existing category, not create duplicate
const musicCategories = categoriesStore.filter(cat => 
  cat.normalizedName === 'music'
);
musicCategories.length              // Should be 1 (not 2)
musicCategories[0].usageCount      // Should be incremented (now 3 if ran twice)
```

**Verify Tag Reused**:
```javascript
// User enters tag "test" again
const testTags = tagsStore.filter(tag => 
  tag.normalizedName === 'test'
);
testTags.length                    // Should be 1
testTags[0].usageCount             // Incremented from previous save
```

### Success Criteria

- [x] No duplicate categories created (case-insensitive check)
- [x] No duplicate tags created (case-insensitive check)
- [x] Usage counts accurately reflect number of videos using category/tag

---

## Cleanup

After testing:
```
1. Open IndexedDB in DevTools
2. Right-click YouTubeCollections database → Delete database
3. Reload extension to reset to clean state
4. Or keep test data for further validation
```

## Troubleshooting

**Issue**: Entry has `id` field instead of `youtubeId`
- **Cause**: Old background.js code path still active
- **Fix**: Ensure background.js uses VideoEntryRepository.create()

**Issue**: Category/tags stored as names not IDs
- **Cause**: Transformation layer not converting properly
- **Fix**: Verify PreviewDataTransformer passes names to repository

**Issue**: Missing v3 fields (connections, uiMetadata)
- **Cause**: Repository not initializing full structure
- **Fix**: Check VideoEntryRepository.create() populates all fields

**Issue**: Console flooded with logs
- **Cause**: SaveWorkflowLogger not filtering properly
- **Fix**: Set log level to INFO: `localStorage.setItem('yt-shelf-log-level', 'INFO')`

---

**Test Complete**: All scenarios pass → v3 schema alignment verified ✅
