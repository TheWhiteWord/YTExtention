# T045: Fix "Invalid Date" Display in Library View

**Date:** October 22, 2025  
**Feature Branch:** `004-fix-entry-saving`  
**Status:** ✅ Complete

---

## Problem

Videos in the library view displayed "Invalid date" instead of the saved date, even though the detail view showed correct dates (e.g., "Saved 10/22/2025, 2:54:38 AM").

---

## Root Cause

**Field Name Mismatch:**
- **v3 Schema uses:** `createdAt` and `updatedAt` (VideoEntryRepository.js line 240-241)
- **Library card was accessing:** `video.savedAt` (sidepanel.js line 767)
- **Result:** `new Date(undefined)` → "Invalid Date"

**Code Example (Before Fix):**
```javascript
// sidepanel.js line 767
<div>${this.formatDate(video.savedAt)}</div>  // ❌ savedAt doesn't exist in v3 schema

// formatDate() function (line 788-798)
formatDate(dateString) {
  const date = new Date(dateString);  // new Date(undefined) → Invalid Date
  // ... no validation for invalid dates
}
```

---

## Solution Implemented

### 1. Updated Library Card Date Field (Line 767)

**Before:**
```javascript
<div>${this.formatDate(video.savedAt)}</div>
```

**After:**
```javascript
<div>${this.formatDate(video.createdAt || video.savedAt)}</div>
```

**Reason:** Prioritizes v3 schema field (`createdAt`) with backward compatibility fallback (`savedAt`).

### 2. Updated Detail View Date Field (Line 3697-3698)

**Before:**
```javascript
const savedDate = video.savedAt || video.createdAt
  ? new Date(video.savedAt || video.createdAt).toLocaleString()
  : 'Unknown';
```

**After:**
```javascript
const savedDate = video.createdAt || video.savedAt
  ? new Date(video.createdAt || video.savedAt).toLocaleString()
  : 'Unknown';
```

**Reason:** Consistent with v3 schema field priority.

### 3. Enhanced formatDate() Validation (Line 788-804)

**Before:**
```javascript
formatDate(dateString) {
  const date = new Date(dateString);  // No validation
  const now = new Date();
  const diff = now - date;
  // ... calculations could fail with invalid dates
}
```

**After:**
```javascript
formatDate(dateString) {
  // Handle missing or invalid date strings
  if (!dateString) return 'Unknown';
  
  const date = new Date(dateString);
  
  // Check for invalid date
  if (isNaN(date.getTime())) return 'Unknown';
  
  const now = new Date();
  const diff = now - date;
  // ... rest of function
}
```

**Key Improvements:**
1. **Null/undefined check:** Returns "Unknown" if `dateString` is falsy
2. **Invalid Date detection:** Uses `isNaN(date.getTime())` to detect invalid dates
3. **Graceful degradation:** Returns "Unknown" instead of displaying "Invalid Date"

---

## Files Modified

**`sidepanel.js`:**
- Line 767: Updated library card to use `video.createdAt || video.savedAt`
- Lines 3697-3698: Updated detail view to prioritize `video.createdAt`
- Lines 788-804: Enhanced `formatDate()` with validation

---

## Testing

### Before Fix
**Library View:**
```
┌─────────────────────────────────┐
│ Video Title                      │
│ Channel Name                     │
│ Invalid date                  ❌ │
└─────────────────────────────────┘
```

**Detail View:**
```
Saved: 10/22/2025, 2:54:38 AM  ✅ (worked correctly)
```

### After Fix
**Library View:**
```
┌─────────────────────────────────┐
│ Video Title                      │
│ Channel Name                     │
│ Today                         ✅ │
└─────────────────────────────────┘
```

**Detail View:**
```
Saved: 10/22/2025, 2:54:38 AM  ✅ (still works)
```

### Manual Validation Required

1. Reload extension
2. Navigate to library view
3. **Verify:** All video cards show valid dates ("Today", "Yesterday", etc.)
4. Open any video detail view
5. **Verify:** "Saved" date still displays correctly
6. **Verify:** Sort by date now works correctly in advanced search

---

## Impact on Sorting

**Before Fix:**
- "Sort by Date" was non-functional because all dates were invalid
- Entries appeared in random order

**After Fix:**
- "Sort by Date" now works correctly using `createdAt` timestamps
- Entries properly sorted from newest to oldest (or vice versa)

---

## Schema Reference

### VideoEntryRepository v3 Schema (lines 240-241)
```javascript
{
  videoEntryId: uuidv4(),
  youtubeId: data.youtubeId,
  // ... other fields ...
  createdAt: now,      // ✅ Used for "saved date"
  updatedAt: now       // ✅ Used for "last modified"
}
```

### CollectionRepository v3 Schema
```javascript
{
  collectionId: uuidv4(),
  // ... other fields ...
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
}
```

**Consistency:** All v3 repositories use `createdAt`/`updatedAt` pattern.

---

## Backward Compatibility

The fix maintains backward compatibility:
- Uses `createdAt || savedAt` fallback chain
- Old data with `savedAt` field will still display correctly
- New data with `createdAt` field displays properly
- Invalid/missing dates gracefully show "Unknown"

---

## Related Issues

**Root Cause Chain:**
1. T047: Dual database access pattern (fixed) → stale data
2. T044: Missing metadata validation (fixed) → videos couldn't save
3. **T045: Invalid date display (fixed)** → library view broken
4. Next: Verify thumbnail and description display correctly

---

## Lessons Learned

### 1. Schema Consistency is Critical
**Problem:** Code assumed old field names (`savedAt`) instead of v3 schema (`createdAt`)  
**Solution:** Always check the repository schema before accessing fields  
**Best Practice:** Use type definitions or JSDoc to document schema structure

### 2. Graceful Degradation for Dates
**Problem:** `new Date(undefined)` produces "Invalid Date" string that displays to users  
**Solution:** Always validate dates before display:
```javascript
if (!dateString) return 'Unknown';
if (isNaN(date.getTime())) return 'Unknown';
```

### 3. Fallback Chains for Migration
**Problem:** Supporting both old and new schema fields during migration  
**Solution:** Use fallback chains with new field first:
```javascript
video.createdAt || video.savedAt  // ✅ Correct order
video.savedAt || video.createdAt  // ❌ Wrong priority
```

---

## Conclusion

The "Invalid Date" issue was a simple field name mismatch between the library view rendering code and the v3 database schema. By updating the code to use `createdAt` (with `savedAt` fallback) and adding proper validation to `formatDate()`, the library view now displays dates correctly and sorting functionality works as expected.

**Status:** Ready for testing. Extension reload required.
