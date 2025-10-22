# T046: Database Dual Access Pattern Bug

**Date:** October 22, 2025  
**Feature:** 004-fix-entry-saving  
**Priority:** CRITICAL (data integrity issue)

---

## Problem Summary

**Symptoms:**
1. Old collections appearing that were supposedly deleted/migrated
2. Generic YouTube thumbnails returning (default `https://img.youtube.com/vi/{id}/hqdefault.jpg`)
3. Missing video descriptions that should have been extracted
4. Inconsistent data between library view and database

**User Report:** "I can access very old collections that were created long ago and not the ones that we fixed before"

---

## Root Cause Analysis

### Architectural Flaw: Dual Database Access Pattern

Background.js implements **TWO DIFFERENT database access patterns**:

#### Pattern 1: Repository-Based (NEW - v3 Schema)
```javascript
// Uses converted TypeScript repositories
this.videoRepo = new VideoEntryRepository();
this.collectionRepo = new CollectionRepository();
const videos = await this.videoRepo.getAll();
```

#### Pattern 2: Direct Database Access (OLD - Legacy)
```javascript
// Direct IndexedDB access with helper methods
this.db = await this.openIndexedDB('YouTubeCollections', 3);
const videos = await this.getAllFromStore('videoEntries');
```

**The Problem:** Both patterns access the SAME database, but:
- Use different code paths
- May have different caching behaviors
- Create race conditions
- Can read stale data

### Specific Issues Found

#### Issue 1: getCollections() Fallback (lines 1560-1625)

```javascript
async getCollections() {
  // Check if repository is available
  if (!this.collectionRepo) {
    console.log('📁 Getting collections (fallback - repo not available)...');
    
    // FALLBACK TO DIRECT DB ACCESS ❌
    collections = await this.getAllFromStore('collections');
    
    // Add default collections if none exist
    if (collections.length === 0) {
      const defaults = [
        { id: 'watch-later', name: '📺 Watch Later', ... }  // ❌ OLD SCHEMA!
      ];
      await this.createCollection(collection);
    }
    
    return collections;
  }
  
  // USE REPOSITORY ✅
  let collections = await this.collectionRepo.getAll();
  return collections;
}
```

**Problem:**
- When `collectionRepo` fails to initialize (timing issue, error during init), falls back to direct access
- Fallback creates collections with OLD schema (`{ id, name }` instead of `{ collectionId, name }`)
- Returns mix of old and new collections

#### Issue 2: getVideos() Direct Access (lines 980-1050)

```javascript
async getVideos(collectionId) {
  // NEVER USES VideoEntryRepository! ❌
  let allVideos = await this.getAllFromStore('videoEntries');
  
  // Filter by collection
  let videos = collectionId ? 
    allVideos.filter(video => {
      // Handles both old and new schema
      return video.collection === collectionId ||  // OLD schema
             (video.collections && video.collections.includes(collectionId)); // NEW schema
    }) : 
    allVideos;
  
  return videos;
}
```

**Problem:**
- ALWAYS uses direct database access
- Never enriches data with joined category/tag details
- Returns raw database entries without computed fields
- Misses VideoEntryRepository's `findWithDetails()` logic

#### Issue 3: Thumbnail/Description Loss

When video is saved via repository but loaded via direct access:

**Save Path (Repository - CORRECT):**
```javascript
VideoEntryRepository.create() → extracts thumbnail/description → saves to DB
```

**Load Path (Direct Access - WRONG):**
```javascript
getAllFromStore('videoEntries') → returns raw DB entry → missing computed fields
```

The repository might enrich data during retrieval (e.g., generate thumbnail URL if missing), but direct access skips this.

### Race Condition

```
Timeline of a typical request:

T+0ms:   Extension loads, background.js init() called
T+50ms:  initDatabase() starts
T+100ms: initializeRepositories() starts in parallel
T+150ms: Sidepanel opens, requests collections
T+200ms: this.db is ready, but this.collectionRepo still initializing
T+250ms: getCollections() checks this.collectionRepo → NULL
T+300ms: Falls back to direct DB access
T+350ms: Returns OLD collections from database
T+500ms: this.collectionRepo finally ready (too late)
```

---

## Solution Design

### Principle: Single Source of Truth

**All database access MUST go through repositories.** No fallbacks to direct access.

### Implementation Plan

1. **Remove Direct Database Access from background.js**
   - Delete `initDatabase()`, `openIndexedDB()`, `this.db`
   - Delete `getAllFromStore()`, `getFromStore()`, `putInStore()`
   - Make repositories the ONLY database interface

2. **Ensure Repository Initialization is Synchronous**
   - Move repository creation to constructor
   - Make repositories fail-fast if database unavailable
   - Use `await this.repositoryInitPromise` before any DB access

3. **Add Repository Null Checks**
   - If repository is null, throw error (don't fallback)
   - Let caller handle error (retry, show error message)

4. **Update All Database Methods**
   - `getCollections()` → `this.collectionRepo.getAll()` ONLY
   - `getVideos()` → `this.videoRepo.findWithDetails()` or `getAll()`
   - `saveVideo()` → Already using repository ✅
   - `deleteVideo()` → Already using repository ✅

---

## Files To Modify

### background.js

**Remove:**
- Lines 124-323: `initDatabase()`, `openIndexedDB()`, `deleteDatabase()`
- Lines 878-956: `putInStore()`, `getFromStore()`, `getAllFromStore()`

**Modify:**
- Lines 1560-1625: `getCollections()` - remove fallback
- Lines 980-1050: `getVideos()` - use VideoEntryRepository
- Line 55: Remove `await this.initDatabase()`
- Lines 127-131: Remove `this.db` references

**Add:**
- Null checks for repositories with helpful error messages
- Repository availability status logging

### VideoEntryRepository.js

**Verify:**
- `getAll()` returns enriched data (thumbnails, descriptions)
- `findWithDetails()` includes category/tag names
- Database initialization is idempotent

---

## Migration Strategy

### Step 1: Add Repository Requirement Checks

Add to beginning of each method:
```javascript
async getCollections() {
  if (!this.collectionRepo) {
    throw new Error('CollectionRepository not initialized. Extension may need restart.');
  }
  return await this.collectionRepo.getAll();
}
```

### Step 2: Update getVideos()

```javascript
async getVideos(collectionId) {
  if (!this.videoRepo) {
    throw new Error('VideoEntryRepository not initialized');
  }
  
  let videos = await this.videoRepo.getAll();
  
  if (collectionId) {
    videos = videos.filter(v => 
      v.collections && v.collections.includes(collectionId)
    );
  }
  
  return videos;
}
```

### Step 3: Remove Direct DB Code

```javascript
// DELETE THESE METHODS:
// - initDatabase()
// - openIndexedDB()
// - deleteDatabase()
// - ensureDatabaseReady()
// - putInStore()
// - getFromStore()
// - getAllFromStore()

// DELETE THIS PROPERTY:
// - this.db
```

### Step 4: Update Initialization

```javascript
async init() {
  console.log('YouTube Collections extension loaded');
  
  // Set up message listeners FIRST
  chrome.runtime.onMessage.addListener(...);
  
  // Initialize repositories (MUST complete before handling messages)
  await this.initializeRepositories(); // AWAIT this!
  
  // Rest of initialization
  this.setupSidePanel();
  this.setupContextMenus();
  this.setupKeepAlive();
  await this.bootstrapAIStatus();
}
```

---

## Testing Plan

### Test 1: Collections Consistency
1. Reload extension
2. Open sidepanel
3. Check collections in dropdown
4. Verify NO old collections appear
5. Verify all v3 collections present

### Test 2: Video Data Integrity
1. Save a video with description
2. Reload extension
3. Open library view
4. Verify thumbnail is custom (not generic)
5. Verify description shows in detail view

### Test 3: Delete Functionality
1. Delete a video from library
2. Check IndexedDB directly
3. Verify entry completely removed
4. Reload extension
5. Verify video still deleted

### Test 4: Race Condition
1. Clear extension data
2. Reload extension
3. IMMEDIATELY open sidepanel (within 100ms)
4. Request collections
5. Should wait for repo init, not fall back

---

## Rollout Plan

### Phase 1: Add Safety Checks (Non-Breaking)
- Add repository null checks with errors
- Add logging for fallback usage
- Deploy and monitor logs

### Phase 2: Switch getVideos() to Repository
- Update getVideos() to use VideoEntryRepository
- Keep fallback temporarily
- Test thoroughly

### Phase 3: Remove Direct DB Code
- Delete initDatabase() and helper methods
- Remove this.db
- Make repositories required

### Phase 4: Cleanup
- Remove fallback error handling
- Simplify initialization logic
- Update documentation

---

## Expected Outcomes

**Before Fix:**
- ❌ Old collections reappear randomly
- ❌ Generic thumbnails on some videos
- ❌ Missing descriptions
- ❌ Inconsistent data between views

**After Fix:**
- ✅ Single source of truth (repositories only)
- ✅ Consistent data across all views
- ✅ No old schema leaking through
- ✅ Proper thumbnail/description extraction
- ✅ Predictable behavior

---

## Risk Assessment

**Risk Level:** MEDIUM
- Changes core database access patterns
- Could break extension if repositories fail
- Requires careful initialization order

**Mitigation:**
- Implement in phases
- Add comprehensive error handling
- Test each phase thoroughly
- Keep rollback plan ready

---

## References

- T006: Background.js refactoring (introduced repository usage)
- T044: Library view fixes (exposed this issue)
- V3 Schema: `specs/004-fix-entry-saving/contracts/repository-input.schema.json`
- VideoEntryRepository: `models/VideoEntryRepository.js`
- CollectionRepository: `models/CollectionRepository.js`
