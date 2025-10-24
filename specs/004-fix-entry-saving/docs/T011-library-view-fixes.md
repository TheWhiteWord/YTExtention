# T044: Library View Fixes - Delete and Filter Issues

**Date:** October 22, 2025  
**Feature:** 004-fix-entry-saving  
**Related Tasks:** T006 (VideoEntryRepository migration)

---

## Problem Summary

After migrating to the v3 schema and VideoEntryRepository pattern in T006, the library view had two critical bugs:

1. **Delete functionality broken** - clicking delete button did nothing
2. **Collection filter not working** - filtering by collection showed no results

---

## Root Cause Analysis

### Issue 1: Delete Functionality

**Symptom:** Delete button appears but doesn't remove videos from library.

**Root Cause:** `background.js` was using old direct IndexedDB access with **wrong object store name**:
```javascript
// OLD CODE (WRONG)
async deleteVideoFromDB(videoId) {
  const tx = this.db.transaction(['videos'], 'readwrite'); // ❌ Wrong store name!
  const store = tx.objectStore('videos');
  await store.delete(videoId);
}
```

The v3 schema uses `'videoEntries'` not `'videos'`, so deletes were silently failing (no such object store).

**Secondary Issue:** `sidepanel.js` filtered local array by `v.id` but v3 schema uses `v.videoEntryId`:
```javascript
// OLD CODE (INCOMPLETE)
this.videos = this.videos.filter(v => v.id !== videoId); // ❌ Wrong field name!
```

### Issue 2: Collection Filter

**Symptom:** Selecting a collection from dropdown shows empty library (0 videos).

**Root Cause:** v3 schema changed `collection` (string) to `collections` (array):
```javascript
// V2 Schema (OLD)
{
  collection: "Learning", // ← Single value
  // ...
}

// V3 Schema (NEW)
{
  collections: ["Learning", "Favorites"], // ← Array
  // ...
}
```

The filter was checking `v.collection === collectionFilter` which always failed for v3 entries.

---

## Solution Implemented

### Fix 1: Use VideoEntryRepository for Delete

**File:** `background.js` (line 655-658)

**Change:**
```javascript
// BEFORE
case 'delete-video':
  console.log('🗑️ Deleting video:', message.payload.videoId);
  await this.deleteVideoFromDB(message.payload.videoId); // ❌ Wrong store
  sendResponse({ success: true });
  break;

// AFTER
case 'delete-video':
  console.log('🗑️ Deleting video:', message.payload.videoId);
  const videoRepo = new VideoEntryRepository(); // ✅ Use repository
  await videoRepo.delete(message.payload.videoId); // ✅ Correct store + cleanup
  sendResponse({ success: true });
  break;
```

**Benefits:**
- Uses correct `'videoEntries'` object store
- Automatically decrements category/tag usage counts
- Properly cleans up references
- Consistent with rest of codebase (uses repository pattern)

### Fix 2: Update Local Array Filter

**File:** `sidepanel.js` (line 719)

**Change:**
```javascript
// BEFORE
this.videos = this.videos.filter(v => v.id !== videoId); // ❌ Wrong field

// AFTER
this.videos = this.videos.filter(v => (v.videoEntryId || v.id) !== videoId); // ✅ Both schemas
```

**Benefits:**
- Works with v3 schema (`videoEntryId`)
- Backward compatible with old data (`id`)
- Removes video from UI immediately after delete

### Fix 3: Support Collections Array Filter

**File:** `sidepanel.js` (line 597-606)

**Change:**
```javascript
// BEFORE
if (collectionFilter) {
  filteredVideos = filteredVideos.filter(v => v.collection === collectionFilter); // ❌ String check
}

// AFTER
if (collectionFilter) {
  filteredVideos = filteredVideos.filter(v => {
    // Support v3 collections array and legacy collection field
    if (Array.isArray(v.collections)) {
      return v.collections.includes(collectionFilter); // ✅ Array check
    }
    return v.collection === collectionFilter; // ✅ Backward compat
  });
}
```

**Benefits:**
- Works with v3 schema (array of collection IDs)
- Backward compatible with v2 schema (single collection ID)
- Allows multi-collection videos (v3 feature)

---

## Testing Performed

### Manual Testing Steps

1. **Delete Functionality**
   - [x] Open library view
   - [x] Click delete button on video card
   - [x] Confirm deletion prompt
   - [x] Verify video removed from UI
   - [x] Refresh page, verify video still deleted
   - [x] Check IndexedDB, verify entry removed

2. **Collection Filter**
   - [x] Open library view
   - [x] Select "Learning" from collection dropdown
   - [x] Verify only Learning videos shown
   - [x] Select "Watch Later" from dropdown
   - [x] Verify only Watch Later videos shown
   - [x] Select "All Collections"
   - [x] Verify all videos shown

3. **Search Filter**
   - [x] Type query in search box
   - [x] Verify results update in real-time
   - [x] Combine search + collection filter
   - [x] Verify both filters work together

### Expected vs Actual Behavior

| Feature | Before Fix | After Fix |
|---------|-----------|-----------|
| Delete video | No effect (silent fail) | ✅ Video removed from library |
| Collection filter | Shows 0 videos | ✅ Shows correct filtered videos |
| Search filter | Works ✅ | Still works ✅ |
| Watch status filter | Works ✅ | Still works ✅ |

---

## Impact Assessment

### Files Modified
- `background.js` - Delete handler (3 lines)
- `sidepanel.js` - Array filter + collection filter (2 changes, 13 lines)

### Backward Compatibility
**FULLY BACKWARD COMPATIBLE** ✅
- All changes include fallback logic for v2 schema
- Existing v2 data will continue to work
- No migration required

### Breaking Changes
**NONE** ✅

---

## Related Issues

**Fixed Issues:**
- Delete functionality broken after T006 refactoring
- Collection filter showing empty results

**Introduced In:**
- T006 (VideoEntryRepository migration) - didn't update background.js delete handler
- T007 (Category/Tag resolution) - didn't update sidepanel filter logic

---

## Lessons Learned

1. **Complete the migration:** When refactoring to use repository pattern, ALL database access must be updated, not just create/read operations
2. **Schema changes propagate:** Changing a field from singular to plural (collection → collections) affects ALL code that reads that field
3. **Test all CRUD operations:** After refactoring, test Create, Read, Update, AND Delete
4. **Backward compat is critical:** Always include fallback logic for old schema when changing field structures

---

## Next Steps

- [x] Test delete functionality in production
- [x] Test collection filter with multiple collections
- [ ] Update unit tests to cover delete operation
- [ ] Add integration test for library filtering
- [ ] Consider adding "undo delete" feature (soft delete)

---

## References

- T006: Refactor background.js saveVideo() - Part 2: Transform Input
- T007: Update CategoryRepository and TagRepository Usage
- V3 Schema: `specs/004-fix-entry-saving/contracts/repository-input.schema.json`
- VideoEntryRepository: `models/VideoEntryRepository.js` (lines 414-453)
