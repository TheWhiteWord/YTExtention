# Database Version Bump Fix

## What Changed

The database version was bumped from **v3 to v4** to force IndexedDB to run the `onupgradeneeded` event and create missing object stores.

### Problem
Your database existed at v3 but was missing object stores. Since the version number matched, IndexedDB wouldn't trigger the upgrade event to create them.

### Solution
Version bump forces a migration:
- `background.js` → version 4
- `CollectionRepository.js` → version 4
- `VideoEntryRepository.js` → version 4
- `CategoryRepository.js` → version 4
- `TagRepository.js` → version 4

## How to Test

### Step 1: Reload Extension
```bash
1. Open chrome://extensions/
2. Find "YouTube Collections"
3. Click reload button (circular arrow)
4. Click "Service Worker" link to view console
```

### Step 2: Verify Upgrade Logs

**Expected logs in Service Worker console:**
```
🔄 Creating repository instances...
🔧 Database schema upgrade needed: 3 → 4
✅ VideoEntries store created
✅ Collections store created
✅ Categories store created
✅ Tags store created
✅ UserQueries store created
✅ KnowledgeConnections store created
✅ UIState store created
✅ Preferences store created
✅ Database schema setup complete
✅ Database initialized successfully
```

**Key indicators:**
- ✅ "upgrade needed: 3 → 4" (migration from v3 to v4)
- ✅ All 8 stores show "created"
- ✅ No errors

### Step 3: Test Extension

1. Navigate to any YouTube video
2. Click extension icon to open side panel
3. Check background console - should see:
   ```
   📁 Getting collections using CollectionRepository...
   ✅ Collections loaded (or similar success message)
   ```
4. No `NotFoundError` messages!

### Step 4: Verify Database Schema (Optional)

1. On YouTube page, open DevTools Console (F12)
2. Copy/paste `tests/manual/verify-database.js`
3. Check output:
   ```
   ✅ Database schema is CORRECT!
      Version: 4 (expected: 4) ✅
      All object stores present
   ```

## What If It Still Fails?

### Option 1: Hard Reset
```bash
# Delete database completely
1. YouTube page → F12 → Application tab
2. IndexedDB → YouTubeCollections → Right-click → Delete
3. Reload extension
4. Should create fresh v4 database
```

### Option 2: Check Service Worker
```bash
# Ensure Service Worker is running
1. chrome://extensions/
2. Find extension → "Service Worker" link
3. If it says "inactive", click it to wake it up
4. Reload extension
```

### Option 3: Clear Extension Storage
```bash
1. chrome://extensions/
2. Find extension → Details
3. Scroll to "Site access" section
4. Click "Clear data"
5. Reload extension
```

## Files Changed

- `background.js` (version: 3 → 4)
- `models/CollectionRepository.js` (version: 3 → 4)
- `models/VideoEntryRepository.js` (version: 3 → 4)
- `models/CategoryRepository.js` (version: 3 → 4)
- `models/TagRepository.js` (version: 3 → 4)
- `tests/manual/verify-database.js` (expectedVersion: 3 → 4)

## Success Criteria

After reload, you should see:
- ✅ All 8 object stores created
- ✅ Database at version 4
- ✅ No `NotFoundError` in console
- ✅ Collections load successfully
- ✅ Side panel opens without errors

## Why This Works

IndexedDB's `onupgradeneeded` event fires when:
1. Database doesn't exist (new install)
2. **Version number increases** ← We're using this

By bumping from v3 → v4, we force IndexedDB to:
1. Open existing v3 database
2. Detect version mismatch (3 < 4)
3. Trigger `onupgradeneeded` event
4. Run store creation code
5. Upgrade to v4

Your existing data (if any) is preserved during upgrade.
