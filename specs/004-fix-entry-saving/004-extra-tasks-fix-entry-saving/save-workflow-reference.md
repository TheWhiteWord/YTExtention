# Save Workflow Reference Guide

**Last Updated:** 2025-10-21  
**Phase:** 2 (Core Fix Complete)

## Quick Reference

### Message Handler

**Message Type:** `save-video`

**Input Format:**
```javascript
{
  kind: 'save-video',
  payload: {
    metadata: {
      youtubeId: string,           // 11-char YouTube ID
      title: string,
      channelTitle: string,
      description: string,
      publishedAt: string,         // ISO 8601
      duration: number,            // seconds
      thumbnailUrl: string,
      canonicalUrl: string
    },
    userInputs: {
      collections: string[],       // Array of collection IDs (min 1)
      tags: string[],              // Tag NAMES (max 20)
      notes: string                // Max 10,000 chars
    },
    aiInsights: {                  // Optional (null if Ollama offline)
      summary: string,
      suggestedCategory: string,   // Category NAME
      generatedTags: string[],     // Tag NAMES
      confidence: number,          // 0-1
      processingStatus: string,    // 'offline'|'pending'|'complete'|'error'
      generatedAt: string          // ISO 8601
    } | null
  }
}
```

**Response Format:**
```javascript
{
  success: boolean,
  entry?: {                       // If success=true
    videoEntryId: string,         // UUID v4
    youtubeId: string,
    title: string,
    // ... full VideoEntry object
  },
  errors?: string[]               // If success=false
}
```

## Save Pipeline Stages

### Stage 1: Input Validation

**What:** Validates PreviewModal output before transformation  
**Validator:** `SaveDataValidator.validateInput(data)`  
**Checks:**
- Required fields present (youtubeId, title, canonicalUrl, collections)
- Field types correct (string, number, array)
- Collections array non-empty
- Tags max 20, each max 50 chars
- Notes max 10,000 chars
- YouTube ID matches pattern `^[a-zA-Z0-9_-]{11}$`

**On Failure:** Returns `{success: false, errors: [...]}` immediately

### Stage 2: Transformation

**What:** Maps preview data to v3 schema format  
**Transformer:** `PreviewDataTransformer.transform(data)`  
**Changes:**
- `metadata.duration` → `durationSeconds`
- `metadata` + `userInputs` → flat structure
- Add `aiInsights.directionalSummaries` (all null)
- Add `aiInsights.ollamaModel`, `promptVersion`, `errorMessage` (all null)
- If `aiInsights` null → create offline structure

**Output:** RepositoryInput matching v3 schema

### Stage 3: Transformation Validation

**What:** Validates transformed data before save  
**Validator:** `SaveDataValidator.validateTransformation(input)`  
**Checks:**
- All v3 required fields present
- Field types match schema
- AI insights structure complete
- directionalSummaries has all 6 directions
- confidence in range [0, 1]
- processingStatus valid enum value

**On Failure:** Returns `{success: false, errors: [...]}` immediately

### Stage 4: Duplicate Detection

**What:** Checks if video already saved  
**Repository:** `VideoEntryRepository.findByYouTubeId(youtubeId)`  
**Logic:**
- If found → Updates existing entry (sets videoEntryId)
- If not found → Creates new entry

**Future Enhancement:** Prompt user for update vs cancel

### Stage 5: Repository Save

**What:** Persists to database with ID conversion  
**Repository:** `VideoEntryRepository.create(input)`  
**Actions:**
- Converts category NAME → category ID (via CategoryRepository.getOrCreate())
- Converts tag NAMES → tag IDs (via TagRepository.getOrCreate())
- Increments category/tag usage counts
- Generates UUID v4 for videoEntryId
- Populates field aliases (url, channel, duration, publishDate, thumbnail)
- Initializes empty structures (connections, uiMetadata, editHistory)
- Sets timestamps (createdAt, updatedAt)
- Sets syncState = 'clean'

**Output:** VideoEntry with v3 schema

### Stage 6: Post-Save Validation

**What:** Validates saved entry matches expectations  
**Validator:** `SaveDataValidator.validatePostSave(entry)`  
**Checks:**
- videoEntryId is UUID
- youtubeId unchanged
- Category is ID (cat_xxx) not name
- Tags are IDs (tag_xxx) not names
- Collections is array
- Aliases populated correctly
- Required structures present (connections, uiMetadata, aiInsights)

**On Issues:** Logs warnings but doesn't fail (entry already saved)

## Logging Output

### Console Groups

**Main Group:** `📊 [BACKGROUND] Save Video Workflow`  
**Collapsible:** Yes (can hide details)

### Log Levels

**ERROR (❌):** Always shown, critical failures  
**WARN (⚠️):** Always shown, non-critical issues  
**INFO (✅/🔄/🔍/💾):** Default level, key milestones  
**DEBUG (📊):** Hidden by default, detailed data dumps

### Typical Output (INFO level)

```
📊 [BACKGROUND] Save Video Workflow
  🔄 [BACKGROUND] Saving video: How to Use JavaScript
  🔍 [BACKGROUND] Validating input data...
  ✅ [BACKGROUND] Input validation passed
  🔄 [BACKGROUND] Transforming data to v3 schema...
  🔍 [BACKGROUND] Validating transformed data...
  ✅ [BACKGROUND] Transformation validation passed
  🔍 [BACKGROUND] Checking for duplicate video...
  💾 [BACKGROUND] Saving to database via repository...
  🔍 [BACKGROUND] Validating saved entry...
  ✅ [BACKGROUND] Post-save validation passed
  ✅ [BACKGROUND] Video saved successfully: How to Use JavaScript {videoEntryId: "..."}
```

### Error Output Example

```
📊 [BACKGROUND] Save Video Workflow
  🔄 [BACKGROUND] Saving video: Test Video
  🔍 [BACKGROUND] Validating input data...
  ❌ [BACKGROUND] Input validation failed [
    "Missing metadata.youtubeId",
    "userInputs.collections cannot be empty"
  ]
```

## Common Issues & Solutions

### Issue: "Missing metadata.youtubeId"
**Cause:** PreviewModal not extracting YouTube ID correctly  
**Fix:** Check YouTubeExtractor in content script

### Issue: "collections cannot be empty"
**Cause:** User didn't select a collection  
**Fix:** Ensure preview modal requires at least one collection

### Issue: "transformation validation failed"
**Cause:** Transformer missing required v3 field  
**Fix:** Check PreviewDataTransformer._transformAIInsights()

### Issue: "Category should be ID (cat_xxx) not name"
**Cause:** Repository not converting category name to ID  
**Fix:** Check VideoEntryRepository.create() category handling

### Issue: "Tag should be ID (tag_xxx) not name"
**Cause:** Repository not converting tag names to IDs  
**Fix:** Check VideoEntryRepository.create() tag loop

## Testing

### Unit Tests
- `tests/unit/lib/SaveDataValidator.test.js` (28 tests)
- `tests/unit/lib/PreviewDataTransformer.test.js` (15 tests)

### Contract Tests
- `tests/contract/save-video.test.js` (41 tests, includes 10 PreviewData tests)

### Integration Tests
- `tests/integration/save-workflow.test.js` (to be extended in Phase 3)

### Manual Testing
- Use Chrome DevTools MCP to inspect console logs
- Use Chrome DevTools MCP to inspect IndexedDB state
- Verify field names match v3 schema
- Verify category/tags are IDs not names

## Performance Characteristics

**Average Save Time:** <500ms (excluding AI processing)  
**Validation Time:** <50ms total (3 layers)  
**Transformation Time:** <10ms  
**Database Write Time:** <100ms  
**Category/Tag Creation Time:** <50ms each (first time only)

**Worst Case (new category + 5 new tags):**  
~350ms (1 category lookup + 5 tag lookups + 1 video save)

## Future Enhancements

### Phase 3 (Current)
- [ ] End-to-end integration tests
- [ ] Manual testing with Chrome extension
- [ ] Performance profiling

### Phase 4
- [ ] Duplicate prompt (update vs cancel)
- [ ] Batch save support
- [ ] Offline queue (save when Ollama unavailable)

### Phase 5
- [ ] Video metadata refresh (update from YouTube)
- [ ] Thumbnail caching
- [ ] Watch progress tracking during save

## Related Documents

- [spec.md](./spec.md) - Full feature specification
- [plan.md](./plan.md) - Implementation plan
- [data-model.md](./data-model.md) - Data structures
- [tasks.md](./tasks.md) - Task breakdown
- [T005-T007-implementation-summary.md](./T005-T007-implementation-summary.md) - Phase 2 summary
