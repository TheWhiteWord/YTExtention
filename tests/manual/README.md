# Manual Testing Guide

This directory contains manual test scripts and validation procedures for the YouTube Collections extension.

## Quick Start: Verify Database After Extension Reload

If you're seeing database errors in the console, follow these steps:

### Step 1: Reload the Extension

1. Open `chrome://extensions/` in your browser
2. Find "YouTube Collections" extension
3. Click the reload button (circular arrow icon)
4. Check the service worker console for initialization logs

**Expected logs:**
```
🔧 Database schema upgrade needed: 0 → 3
✅ VideoEntries store created
✅ Collections store created
✅ Categories store created
... (8 stores total)
✅ Database schema setup complete
✅ Database initialized successfully
🔄 Creating repository instances...
```

### Step 2: Verify Database Schema

1. Navigate to any YouTube video page (e.g., `youtube.com/watch?v=dQw4w9WgXcQ`)
2. Open Chrome DevTools (F12)
3. Go to Console tab
4. Copy and paste the contents of `verify-database.js` into the console
5. Press Enter to run the verification script

**Expected output:**
```
✅ Database schema is CORRECT!
   All object stores present
   Version matches expected
   Ready for use
```

### Step 3: Test Basic Functionality

1. With DevTools still open, click the extension icon to open the side panel
2. Check the background service worker console for any errors
3. Verify the side panel loads without errors

**Expected behavior:**
- Side panel opens successfully
- No red error messages in console
- Collections dropdown is visible
- Form fields are interactive

## Troubleshooting

### Error: "One of the specified object stores was not found"

**Cause:** Database exists but is missing required object stores (incomplete migration).

**Fix:**
```bash
# Option 1: Delete database via DevTools
1. Open DevTools on YouTube page
2. Application tab → IndexedDB → YouTubeCollections
3. Right-click → Delete database
4. Reload extension (chrome://extensions/)

# Option 2: Reset extension completely
1. Remove extension (chrome://extensions/)
2. Reload extension from project folder
3. Navigate to YouTube page
```

### Error: "Database not found"

**Cause:** Extension hasn't initialized the database yet.

**Fix:**
```bash
1. Navigate to any YouTube video page
2. Click extension icon to open side panel
   (This triggers database initialization)
3. Run verify-database.js script to confirm
```

### Error: "Version mismatch"

**Cause:** Database is at old version (v1 or v2).

**Fix:**
```bash
# The extension will auto-upgrade, but if it fails:
1. Delete database (see Option 1 above)
2. Reload extension
3. Database will be recreated at v3
```

## Test Files

### verify-database.js
Browser console script to verify IndexedDB schema is correctly initialized.

**Usage:**
```javascript
// Copy entire file contents into browser console
// Run on any YouTube page
// Check console output for verification results
```

### quickstart-validation.md
Complete manual test suite for YouTube metadata extraction feature (Phase 6).

**Covers:**
- Priority-queued extraction (P1 < 100ms, P2 < 500ms, P3 < 1000ms)
- Cache validation (Checkpoint 1 & 2)
- SPA navigation handling
- Debouncing (500ms)
- Instant saves (< 100ms)
- Fallback methods
- Edge cases (live streams, age-restricted, deleted videos)

**Time required:** ~45 minutes for full suite

## Common Issues

### Database shows in DevTools but still get errors

**Check:**
1. Are you on a YouTube page? (Database is origin-specific)
2. Is the database version correct? (Should be v3)
3. Are all 8 object stores present?

**Fix:**
Run `verify-database.js` to see which stores are missing, then reload extension.

### Collections not loading in side panel

**Check service worker console for:**
```
❌ Error getting collections: NotFoundError
```

**Fix:**
Database schema is incomplete. Follow Step 1 above to reload extension.

### Extension side panel won't open

**Check:**
1. Is extension enabled? (chrome://extensions/)
2. Are you on a YouTube page?
3. Check service worker console for errors

**Fix:**
```bash
# View service worker logs:
1. chrome://extensions/
2. Click "Service Worker" link under extension
3. Check console for initialization errors
```

## Development Workflow

When making database schema changes:

1. **Increment version in 3 places:**
   - `background.js` → `initializeDatabase()` → `const version = X`
   - `CollectionRepository.js` → `constructor()` → `this.version = X`
   - `VideoEntryRepository.js` → `constructor()` → `this.version = X`

2. **Update schema creation:**
   - Add new stores/indexes in `background.js` → `onupgradeneeded`
   - Update repository `_setupDatabase()` methods if they exist

3. **Test migration:**
   ```bash
   # Don't delete database - test upgrade path
   1. Reload extension (triggers upgrade)
   2. Run verify-database.js
   3. Check all stores exist
   ```

4. **Test fresh install:**
   ```bash
   # Delete database and test clean install
   1. Delete YouTubeCollections database
   2. Reload extension
   3. Run verify-database.js
   ```

## Performance Benchmarks

See `quickstart-validation.md` for automated benchmark scripts:

- Priority 1 extraction: p95 < 100ms
- Priority 2 extraction: p95 < 500ms (cumulative)
- Cache lookup: p95 < 10ms
- Save operation: p95 < 100ms

## CI/CD Integration (Future)

These manual tests are currently run manually. Future work:

- [ ] Convert to Puppeteer automated tests
- [ ] Add to GitHub Actions workflow
- [ ] Generate test reports
- [ ] Track performance regressions

## Questions?

Check project documentation:
- `PROJECT.md` - Architecture overview
- `specs/006-fix-youtube-metadata/` - Current feature spec
- `docs/` - Technical documentation
