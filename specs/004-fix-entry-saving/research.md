# Research: Fix Entry Saving Issues - Database Schema v3 Alignment

**Feature**: 004-fix-entry-saving  
**Date**: 2025-10-21  
**Status**: Complete

## Research Questions

### Q1: What is the exact v3 schema structure expected by VideoEntryRepository.create()?

**Decision**: VideoEntryRepository.create() expects this exact input structure:

```javascript
{
  // Core identifiers (REQUIRED)
  youtubeId: string,              // NOT 'id'
  canonicalUrl: string,           // NOT just 'url'
  
  // Metadata (REQUIRED with aliases)
  title: string,
  channelTitle: string,           // 'channel' is alias
  description: string,
  publishedAt: string,            // 'publishDate' is alias
  durationSeconds: number,        // 'duration' is alias
  thumbnailUrl: string,           // 'thumbnail' is alias
  
  // User inputs (REQUIRED)
  collections: string[],          // Array of collection IDs, NOT single string
  tags: string[],                 // Tag NAMES (converted to IDs internally)
  notes: string,
  
  // AI insights (OPTIONAL - structure required if provided)
  aiInsights: {
    summary: string | null,
    suggestedCategory: string | null,  // Category NAME (converted to ID internally)
    generatedTags: string[],           // Tag NAMES (converted to IDs internally)
    directionalSummaries: {
      technical: null,
      educational: null,
      business: null,
      research: null,
      personal: null,
      creative: null
    },
    confidence: number,
    processingStatus: string,
    lastProcessed: string | null,
    ollamaModel: string | null,
    promptVersion: string | null,
    errorMessage: string | null
  }
}
```

**Rationale**: Examined `models/VideoEntryRepository.js` lines 40-120. The create() method:
1. Checks for existing entry via `findByYoutubeId(input.youtubeId)`
2. Processes tags: `for (const tagName of input.tags)` → calls `tagRepo.getOrCreate(tagName)` → stores IDs in `tags[]`
3. Handles category: If `input.aiInsights?.suggestedCategory` is a NAME, it should be converted to ID (but current code expects ID already)
4. Generates UUID v4 for `videoEntryId`
5. Populates field aliases (url, channel, publishDate, duration, thumbnail)
6. Initializes watch status, connections, uiMetadata

**Key Finding**: Repository expects tag/category NAMES as input and converts them internally. Current background.js is NOT using the repository at all!

### Q2: What does background.js saveVideo() currently do wrong?

**Decision**: background.js saveVideo() (lines 744-850) bypasses VideoEntryRepository entirely and creates malformed entries:

**Current Issues**:
1. Uses `data.video.id` instead of `youtubeId`
2. Uses single `collection` string instead of `collections[]` array
3. Stores category as ID (should pass NAME to repo)
4. Stores tags as IDs (should pass NAMES to repo)
5. Manually calls `putInStore('videos')` instead of using repository
6. Uses wrong field names: `data.video.channel` (should be `channelTitle`)
7. Missing required fields: connections, uiMetadata, directionalSummaries
8. Doesn't increment category/tag usage counts
9. Generates custom ID format instead of UUID v4

**Rationale**: Code inspection of background.js lines 744-850 reveals direct IndexedDB usage:
```javascript
const videoEntry = {
  id: `video_${Date.now()}_${Math.random()}`,  // ❌ Wrong field name
  youtubeId: data.video.id,                    // ✅ Correct
  category: categoryId,                         // ❌ Wrong - should use repo
  tags: tagIds,                                 // ❌ Wrong - should use repo
  collection: data.collection,                  // ❌ Should be array
  // ... missing many v3 fields
};
await this.putInStore('videos', videoEntry);
```

**Alternatives Considered**:
- ❌ Fix the direct IndexedDB approach → Would duplicate repository logic
- ✅ Replace with VideoEntryRepository.create() → Reuses existing logic

### Q3: How does the PreviewModal provide data to background.js?

**Decision**: PreviewModal sends data via chrome.runtime.sendMessage with kind='save-video', structured as:

```javascript
{
  kind: 'save-video',
  payload: {
    video: {
      id: youtubeId,              // ❌ Should be 'youtubeId'
      url: canonicalUrl,
      title: string,
      channel: string,            // ❌ Should be 'channelTitle'
      description: string,
      publishedAt: string,
      duration: number,           // ❌ Should be 'durationSeconds'
      thumbnail: string           // ❌ Should be 'thumbnailUrl'
    },
    collection: string,           // ❌ Should be 'collections' array
    tags: string[],               // Tag NAMES (correct)
    notes: string,
    category: string,             // Category NAME (correct)
    aiInsights: {
      summary: string,
      suggestedCategory: string,  // Category NAME (correct)
      generatedTags: string[]     // Tag NAMES (correct)
    }
  }
}
```

**Rationale**: Traced code flow:
1. sidepanel.js `handlePreviewSave()` → calls `previewModal.getData()`
2. PreviewModal.getData() returns current form state
3. sidepanel sends to background via message
4. background.js receives in onMessage handler, case 'save-video'

**Key Finding**: PreviewModal provides category/tags as NAMES (correct for repository), but background.js treats them as IDs (incorrect).

### Q4: How should console logging be simplified to reduce noise?

**Decision**: Implement tiered logging with visual hierarchy using emoji prefixes and console groups:

**Log Levels**:
- 🔴 ERROR: Always shown, critical failures (schema validation errors, save failures)
- ⚠️ WARN: Always shown, non-critical issues (missing optional fields, degraded state)
- ✅ INFO: Shown by default, key success milestones (save complete, validation passed)
- 🔍 DEBUG: Hidden by default, detailed data dumps (full entry objects, transformation steps)

**Log Categories** (use emoji for scanning):
- 📊 Data: Input/output data at key boundaries
- 🔄 Processing: State transitions (pending → processing → complete)
- ✅ Success: Successful operations (category created, tags resolved, entry saved)
- ❌ Error: Failed operations with context
- 🔍 Validation: Schema checks, field presence, type verification

**Implementation**:
```javascript
// lib/SaveWorkflowLogger.js
class SaveWorkflowLogger {
  constructor(level = 'INFO') {
    this.level = level;
    this.levels = { ERROR: 0, WARN: 1, INFO: 2, DEBUG: 3 };
  }
  
  error(emoji, message, data) { /* always logs */ }
  warn(emoji, message, data) { /* always logs */ }
  info(emoji, message, data) { /* logs if level >= INFO */ }
  debug(emoji, message, data) { /* logs if level >= DEBUG */ }
  
  group(title, level = 'INFO') { /* collapsible group */ }
  groupEnd() { /* close group */ }
}

// Usage in background.js
const logger = new SaveWorkflowLogger(
  localStorage.getItem('yt-shelf-log-level') || 'INFO'
);

logger.group('📊 Save Video Workflow');
logger.info('✅', 'Transforming preview data to v3 schema');
logger.debug('📊', 'Input data', previewData);
logger.debug('📊', 'Transformed data', repoInput);
logger.info('✅', 'Entry saved successfully', { videoEntryId });
logger.groupEnd();
```

**Rationale**: Current logging is verbose because:
1. Every repository operation logs "Repository initialized" (noise)
2. Full data objects logged at DEBUG level mixed with INFO
3. No visual hierarchy - hard to scan for errors
4. Repetitive messages on every function call

**Benefits of New Approach**:
- Scan by emoji: Quickly find errors (❌), successes (✅), data (📊)
- Collapsible groups: Hide detailed steps, see high-level flow
- Level control: Production = INFO, development = DEBUG
- Focused output: Only log save path, suppress unrelated operations

### Q5: What validation is needed to ensure v3 schema compliance?

**Decision**: Implement 3-layer validation:

**Layer 1: Input Validation** (before transformation)
- Verify preview modal data has required fields (youtubeId, title, collections)
- Check category/tag names are non-empty strings
- Validate collections is array with at least 1 item
- Ensure metadata fields present (channelTitle, publishedAt, duration)

**Layer 2: Transformation Validation** (after field mapping)
- Assert all v3 required fields present in repo input
- Verify field types match schema (strings, numbers, arrays)
- Check nested objects properly structured (aiInsights, connections, uiMetadata)
- Validate aliases populated correctly

**Layer 3: Post-Save Validation** (after repository create)
- Retrieve saved entry via findById()
- Assert category ID matches getOrCreate() result
- Assert tag IDs present in tags[] and generatedTags[]
- Verify usage counts incremented
- Check all field names match v3 schema exactly

**Implementation**:
```javascript
// lib/SaveDataValidator.js
class SaveDataValidator {
  validatePreviewData(data) {
    const errors = [];
    if (!data.metadata?.youtubeId) errors.push('Missing youtubeId');
    if (!data.userInputs?.collections?.length) errors.push('Missing collections');
    // ... more checks
    return { isValid: errors.length === 0, errors };
  }
  
  validateRepositoryInput(input) {
    const schema = { /* v3 schema definition */ };
    // Deep validation against schema
    return { isValid, errors, warnings };
  }
  
  async validateSavedEntry(videoEntryId, originalData, repository) {
    const saved = await repository.findById(videoEntryId);
    const issues = [];
    if (saved.aiInsights.suggestedCategory && typeof saved.aiInsights.suggestedCategory !== 'string') {
      issues.push('Category should be ID string');
    }
    // ... more checks
    return { isValid: issues.length === 0, issues };
  }
}
```

**Rationale**: Multi-layer validation catches errors at each stage:
1. Input validation: Fast fail before expensive operations
2. Transformation validation: Ensures mapper logic correct
3. Post-save validation: Confirms database state matches expectations

**Alternatives Considered**:
- ❌ JSON Schema validation library (adds dependency)
- ✅ Custom validator (zero dependencies, specific to our use case)

## Summary of Decisions

**Architecture**:
- Replace direct IndexedDB usage with VideoEntryRepository.create()
- Add data transformation layer to map preview modal output → repository input
- Implement SaveWorkflowLogger for simplified, scannable console output
- Add 3-layer validation to ensure v3 schema compliance

**Data Flow**:
```
PreviewModal.getData()
  ↓ (field names: id, channel, duration, collection)
PreviewDataTransformer.transform()
  ↓ (field names: youtubeId, channelTitle, durationSeconds, collections[])
SaveDataValidator.validateRepositoryInput()
  ↓ (ensure all v3 required fields present)
VideoEntryRepository.create()
  ↓ (converts category/tag names → IDs, increments counts)
IndexedDB.put('videoEntries')
  ↓ (v3 schema structure)
SaveDataValidator.validateSavedEntry()
  ✅ (confirm database state correct)
```

**No Additional Research Needed**: All information available in existing code and documentation. Ready for Phase 1 (Design & Contracts).
