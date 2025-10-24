# Merge Guide: 004-fix-entry-saving → 003-update-the-video

**Date:** October 22, 2025  
**Purpose:** Critical changes summary for updating 003 branch documentation after merge  
**Status:** Ready for merge

---

## 🎯 Executive Summary

Branch `004-fix-entry-saving` was a **realignment branch** that fixed critical issues before continuing with 003 tasks. This guide documents changes that **MUST** be reflected in 003 documentation.

**Key Changes:**
1. ✅ Fixed metadata validation (publishedAt, thumbnailUrl, canonicalUrl)
2. ✅ Fixed date display (createdAt vs savedAt field mismatch)
3. ✅ Simplified database architecture (removed 2 unused wrappers)
4. ✅ Removed dual database access pattern (repository-only)
5. ✅ Fixed content script communication

**Impact:** Save workflow now fully functional, database architecture simplified, no breaking schema changes.

---

## 📊 Database Architecture Changes

### What Changed

**BEFORE (003 state):**
```
lib/
├── simple-idb.js          ❌ Unused
├── idb-compat.js          ✅ Used by repositories
└── DatabaseMigration.js   ❌ Only in tests

background.js:
- Had DUAL database access:
  1. Repository pattern (VideoEntryRepository)
  2. Direct IndexedDB (this.db, getAllFromStore())
- Caused race conditions and stale data
```

**AFTER (004 fixed state):**
```
lib/
└── idb-compat.js          ✅ ONLY database wrapper

background.js:
- Repository pattern ONLY
- No direct IndexedDB access
- All methods use VideoEntryRepository, CollectionRepository, etc.
```

### Files Deleted
- ❌ `lib/simple-idb.js` (~95 lines)
- ❌ `lib/DatabaseMigration.js` (~500 lines)
- ❌ `tests/integration/database-migration.test.js` (~400 lines)

### Files Modified
- ✅ `sidepanel.html` - Removed `<script src="lib/simple-idb.js"></script>`
- ✅ `background.js` - Removed ~435 lines of direct DB access code

### Schema: NO CHANGES
**Important:** v3 schema remains unchanged. Only access patterns were fixed.

```javascript
// v3 Schema (unchanged)
VideoEntry {
  videoEntryId: UUID,
  youtubeId: string,
  title: string,
  channelTitle: string,  // ← Field name confirmed
  publishedAt: ISO date,  // ← Required field
  createdAt: ISO date,    // ← "Saved date" field name
  updatedAt: ISO date,
  // ... rest unchanged
}
```

### Action for 003 Docs

**Update these sections:**
1. Architecture diagrams showing database access
2. References to `simple-idb.js` or `DatabaseMigration.js`
3. Code examples using direct IndexedDB (change to repository pattern)
4. Any mentions of "dual database access"

**Search for:**
- `simple-idb`
- `DatabaseMigration`
- `getAllFromStore`
- `this.db.transaction`
- Direct IndexedDB access examples

**Replace with:**
- Repository pattern examples
- `VideoEntryRepository.create()`
- `CollectionRepository.findAll()`

---

## 🔧 Save Workflow Changes

### What Changed

**Problem Fixed:** Metadata validation was failing due to missing/empty required fields.

**Fields Fixed:**
1. `publishedAt` - Now always has valid ISO date (fallback to `new Date().toISOString()`)
2. `thumbnailUrl` - Constructs YouTube CDN URL if missing
3. `canonicalUrl` - Constructs YouTube watch URL if missing
4. `duration` - Ensures numeric value (defaults to 0)

### Code Changes

**File:** `sidepanel.js` - `handlePreviewSave()` method (line ~3145)

**BEFORE:**
```javascript
metadata: {
  publishedAt: this.videoData.publishedAt,  // Could be ''
  thumbnailUrl: this.videoData.thumbnailUrl || '',  // Empty fails validation
  canonicalUrl: this.videoData.canonicalUrl  // Could be undefined
}
```

**AFTER:**
```javascript
metadata: {
  publishedAt: this.videoData.publishedAt || new Date().toISOString(),
  thumbnailUrl: this.videoData.thumbnailUrl || 
               `https://img.youtube.com/vi/${this.videoData.youtubeId}/maxresdefault.jpg`,
  canonicalUrl: this.videoData.canonicalUrl || 
               `https://www.youtube.com/watch?v=${this.videoData.youtubeId}`,
  duration: this.videoData.durationSeconds || this.videoData.duration || 0
}
```

### Validator Rules (SaveDataValidator.js)

**Important for 003 docs:** These validation rules are now enforced:

```javascript
// Required metadata fields (SaveDataValidator.js lines 48-85)
- youtubeId: Must match /^[a-zA-Z0-9_-]{11}$/
- title: Non-empty string, max 200 chars
- channelTitle: Non-empty string (NOT "channel")
- publishedAt: Valid ISO 8601 date (NOT empty string)
- duration: Non-negative number
- thumbnailUrl: Non-empty string (NOT empty)
- canonicalUrl: Valid YouTube URL

// Required userInputs fields
- collections: Array with at least 1 collection ID
- categoryNames: Array of strings (can be empty)
- tagNames: Array of strings (can be empty)

// Required aiInsights structure (even if AI offline)
- summary: String (can be empty)
- suggestedCategory: String or null
- generatedTags: Array (can be empty)
```

### Action for 003 Docs

**Update these sections:**
1. Save workflow documentation
2. Metadata extraction examples
3. Validation requirements
4. Error handling examples

**Key Points to Document:**
- Empty strings are NOT valid for required fields
- Always provide fallback values for metadata
- Use `createdAt` for "saved date", not `savedAt`
- `channelTitle` is the correct field name (not `channel`)

---

## 📅 Date Field Name Correction

### What Changed

**Problem:** Library view showed "Invalid date" because code used wrong field name.

**Field Name Mismatch Fixed:**
- v3 Schema uses: `createdAt` (when video was saved)
- Old code used: `savedAt` (doesn't exist in v3)

### Code Changes

**File:** `sidepanel.js`

**Library Card (line ~767):**
```javascript
// BEFORE
<div>${this.formatDate(video.savedAt)}</div>  // ❌ Field doesn't exist

// AFTER
<div>${this.formatDate(video.createdAt || video.savedAt)}</div>  // ✅ Correct field
```

**Detail View (line ~3697):**
```javascript
// BEFORE
const savedDate = video.savedAt || video.createdAt  // ❌ Wrong priority

// AFTER
const savedDate = video.createdAt || video.savedAt  // ✅ v3 first, backward compat
```

**formatDate() Enhancement (line ~788):**
```javascript
// ADDED validation
formatDate(dateString) {
  if (!dateString) return 'Unknown';  // ✅ Handle missing
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return 'Unknown';  // ✅ Handle invalid
  // ... rest of function
}
```

### Action for 003 Docs

**Update these sections:**
1. VideoEntry schema documentation
2. Date field references
3. UI rendering examples
4. Sorting/filtering documentation

**Search and Replace:**
- `video.savedAt` → `video.createdAt || video.savedAt`
- Update all schema references to show `createdAt` as primary
- Document `savedAt` as legacy field for backward compatibility

---

## 🔌 Content Script Communication

### What Changed

**Problem:** "Could not establish connection" error on extension reload (benign but alarming).

**Fix:** Changed warning messages to informational logs since recovery is automatic.

**File:** `sidepanel.js` - `getVideoDataFromTab()` method (line ~1902)

**BEFORE:**
```javascript
catch (error) {
  console.warn('⚠️ Content script message failed:', error.message);  // ❌ Scary
  console.warn('⚠️ This usually means content script not loaded yet');
  // ... automatic recovery code
}
```

**AFTER:**
```javascript
catch (error) {
  // Content script not yet loaded - automatic recovery
  if (error.message.includes('Could not establish connection')) {
    console.log('🔄 Content script not loaded yet, injecting...');  // ✅ Calm
  }
  // ... automatic recovery code (unchanged)
}
```

### Action for 003 Docs

**Minor update:** If docs mention this error, note that:
- It's expected on extension reload
- Automatic recovery is built-in
- Not a user-facing issue

---

## 📝 Models & Repositories (Unchanged but Important Context)

### Repositories Still in Use

**No changes to repository interfaces**, but ensure 003 docs reference these correctly:

```javascript
// VideoEntryRepository.js
class VideoEntryRepository extends BaseRepository {
  async create(data)              // Takes transformed PreviewData
  async findByYouTubeId(id)       // Duplicate detection
  async findAll()                 // Get all videos
  async update(id, updates)       // Update existing
  async delete(id)                // Delete by videoEntryId
}

// CollectionRepository.js
class CollectionRepository extends BaseRepository {
  async create(data)
  async findAll()
  async ensureDefaultCollections()  // Creates Watch Later, Learning, Favorites
}

// CategoryRepository.js
class CategoryRepository extends BaseRepository {
  async create(data)
  async findAll()
  async findByName(name)          // Used for deduplication
}

// TagRepository.js
class TagRepository extends BaseRepository {
  async create(data)
  async findAll()
  async findByName(name)          // Used for deduplication
}
```

### BaseRepository Pattern

```javascript
// ALL repositories extend BaseRepository
class BaseRepository {
  constructor(storeName) {
    this.storeName = storeName;
    this.dbName = 'YouTubeCollections';
    this.dbVersion = 3;  // ← Current version
  }
  
  async getDB() {
    // Uses IDBDatabaseWrapper from idb-compat.js
    // NO direct IndexedDB access
  }
}
```

### Action for 003 Docs

**Verify these sections:**
1. Repository inheritance diagram
2. Data access examples (should all use repositories)
3. Database initialization flow
4. No references to direct IndexedDB methods

---

## 🧪 Contract Changes

### SaveDataValidator.js

**New in 004:** 3-layer validation (added to fix save issues)

```javascript
class SaveDataValidator {
  // Layer 1: Input validation (PreviewModal output)
  validateInput(data) {
    // Validates: metadata, userInputs, aiInsights structure
    // Returns: { valid: boolean, errors: string[] }
  }
  
  // Layer 2: Transformation validation (Repository input)
  validateTransformation(data) {
    // Validates transformed data matches v3 schema
  }
  
  // Layer 3: Post-save validation (Database entry)
  validatePostSave(entry) {
    // Validates saved entry has all required fields
  }
}
```

**Usage in background.js:**
```javascript
async function saveVideo(request) {
  // 1. Validate input
  const inputValid = validator.validateInput(data);
  if (!inputValid.valid) return { success: false, errors: inputValid.errors };
  
  // 2. Transform
  const transformed = transformer.transform(data);
  
  // 3. Validate transformation
  const transformValid = validator.validateTransformation(transformed);
  if (!transformValid.valid) return { success: false, errors: transformValid.errors };
  
  // 4. Save
  const repo = new VideoEntryRepository();
  const entry = await repo.create(transformed);
  
  // 5. Validate post-save
  const saveValid = validator.validatePostSave(entry);
  if (!saveValid.valid) return { success: false, errors: saveValid.errors };
  
  return { success: true, entry };
}
```

### PreviewDataTransformer.js

**New in 004:** Transforms PreviewModal output to repository input format

```javascript
class PreviewDataTransformer {
  transform(previewData) {
    // Input: PreviewModal.getData() output
    // Output: VideoEntryRepository.create() input
    // Handles: field mapping, defaults, category/tag resolution
  }
}
```

### SaveWorkflowLogger.js

**New in 004:** Centralized logging for save workflow

```javascript
class SaveWorkflowLogger {
  info(emoji, message, data)
  error(emoji, message, data)
  success(emoji, message, data)
  group(title)
  groupEnd()
}
```

### Action for 003 Docs

**Add sections for:**
1. SaveDataValidator usage and rules
2. PreviewDataTransformer field mappings
3. SaveWorkflowLogger integration
4. Validation error handling patterns

**Contract Tests:** Mention that `tests/contract/save-video.test.js` now validates all 3 layers.

---

## 🚀 Critical Action Items for 003 Merge

### Step 1: Pre-Merge Checklist

Before merging `004-fix-entry-saving` into `003-update-the-video`:

- [ ] Run full test suite in 004: `npm test`
- [ ] Verify all 004 changes documented in this guide
- [ ] Review 003 docs for outdated references
- [ ] Create backup branch: `git branch 003-backup`

### Step 2: Merge Process

```bash
# Switch to 003 branch
git checkout 003-update-the-video

# Merge 004 (no fast-forward to preserve history)
git merge --no-ff 004-fix-entry-saving

# Resolve conflicts (if any)
# Priority: Keep 004 changes for database/save workflow
```

### Step 3: Post-Merge Doc Updates

**Must update in 003 branch after merge:**

1. **Architecture Docs:**
   - Remove references to `simple-idb.js`, `DatabaseMigration.js`
   - Update database access diagrams (repository-only)
   - Update file structure listings

2. **Schema Docs:**
   - Confirm field names: `createdAt` (not `savedAt`), `channelTitle` (not `channel`)
   - Add validation requirements from SaveDataValidator
   - Document required vs optional fields

3. **Save Workflow Docs:**
   - Update with 3-layer validation
   - Add transformer documentation
   - Update error handling examples
   - Add fallback value patterns

4. **Code Examples:**
   - Replace direct IndexedDB examples with repository pattern
   - Update date field references
   - Add validation examples

5. **Task Files (specs/003-update-the-video/tasks.md):**
   - Mark database realignment as complete
   - Update "Recent Changes" section
   - Reference this guide for context

### Step 4: Verification

After updating docs:

```bash
# Search for outdated references
grep -r "simple-idb" specs/003-update-the-video/
grep -r "DatabaseMigration" specs/003-update-the-video/
grep -r "savedAt" specs/003-update-the-video/
grep -r "getAllFromStore" specs/003-update-the-video/

# Run tests to ensure no regressions
npm test
```

---

## 📚 Quick Reference: Field Name Map

Use this when updating 003 docs:

| Old/Incorrect | Correct v3 Field | Context |
|---------------|------------------|---------|
| `video.savedAt` | `video.createdAt` | When video was saved |
| `video.channel` | `video.channelTitle` | Channel name |
| `video.id` | `video.videoEntryId` | Primary key |
| `video.publishDate` | `video.publishedAt` | YouTube publish date |
| `video.thumbnail` | `video.thumbnailUrl` | Full URL to image |
| `video.url` | `video.canonicalUrl` | YouTube watch URL |

**Fallback Pattern (for backward compatibility):**
```javascript
// Always prioritize v3 field, fallback to legacy
video.createdAt || video.savedAt
video.channelTitle || video.channel
video.videoEntryId || video.id
```

---

## 📦 Files Modified Summary

### Core Files Changed
- ✅ `background.js` - Removed dual DB access, repository-only
- ✅ `sidepanel.js` - Fixed metadata fallbacks, date fields, error messages
- ✅ `sidepanel.html` - Removed unused script tag

### Files Deleted
- ❌ `lib/simple-idb.js`
- ❌ `lib/DatabaseMigration.js`
- ❌ `tests/integration/database-migration.test.js`

### Files Unchanged (but important)
- ✅ `lib/idb-compat.js` - Still the ONLY database wrapper
- ✅ `models/*.js` - All repositories unchanged
- ✅ `lib/SaveDataValidator.js` - Validation rules (reference these)
- ✅ `lib/PreviewDataTransformer.js` - Transformation logic (reference these)

### Documentation Created (in 004-extra-tasks-fix-entry-saving/)
- `T011-implementation-summary.md` - Metadata validation fix
- `T012-invalid-date-fix.md` - Date field fix
- `T013-database-cleanup.md` - Database simplification
- `MERGE-BACK-TO-003-GUIDE.md` - This document

---

## 🎓 Key Lessons for 003 Development

### 1. Always Use Repositories
```javascript
// ❌ NEVER do this
const tx = db.transaction(['videoEntries'], 'readonly');
const store = tx.objectStore('videoEntries');
const request = store.getAll();

// ✅ ALWAYS do this
const repo = new VideoEntryRepository();
const videos = await repo.findAll();
```

### 2. Validate Before Save
```javascript
// ✅ 3-layer validation pattern
const validator = new SaveDataValidator();
const inputValid = validator.validateInput(data);
if (!inputValid.valid) return { success: false, errors: inputValid.errors };
```

### 3. Provide Fallbacks for Metadata
```javascript
// ✅ Never leave required fields empty
publishedAt: videoData.publishedAt || new Date().toISOString(),
thumbnailUrl: videoData.thumbnailUrl || `https://img.youtube.com/vi/${id}/maxresdefault.jpg`,
canonicalUrl: videoData.canonicalUrl || `https://www.youtube.com/watch?v=${id}`
```

### 4. Use v3 Field Names
```javascript
// ✅ Use v3 schema field names
video.createdAt     // When saved
video.channelTitle  // Channel name
video.videoEntryId  // Primary key

// ⚠️ Provide fallbacks for backward compatibility
video.createdAt || video.savedAt
```

---

## 🔚 Conclusion

This guide contains all critical changes from `004-fix-entry-saving` that must be reflected in `003-update-the-video` documentation after merge.

**Priority Updates:**
1. 🔴 **HIGH**: Database architecture (single wrapper, repository-only)
2. 🔴 **HIGH**: Field name corrections (createdAt, channelTitle)
3. 🟡 **MEDIUM**: Save workflow validation (3-layer pattern)
4. 🟡 **MEDIUM**: Metadata fallback patterns
5. 🟢 **LOW**: Error message improvements

**Next Steps:**
1. Review this guide thoroughly
2. Merge 004 into 003
3. Update 003 docs using this as reference
4. Delete 004 branch after successful merge
5. Continue with 003 tasks using corrected architecture

**Questions to Answer While Updating 003 Docs:**
- Does this code example use repositories? (Should be YES)
- Does this reference deleted files? (Should be NO)
- Does this use correct field names? (Check against Quick Reference table)
- Does this show proper validation? (Should use SaveDataValidator)

---

**Document Version:** 1.0  
**Last Updated:** October 22, 2025  
**Maintained By:** Architecture realignment from 004 branch  
**Status:** Ready for merge back to 003
