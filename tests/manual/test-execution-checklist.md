# Test Execution Checklist - Live Testing Session
**Date**: October 26, 2025  
**Video**: Rick Astley - Never Gonna Give You Up (dQw4w9WgXcQ)  
**Tester**: AI Assistant + User  

---

## Current State

✅ Chrome running with remote debugging (port 9222)  
✅ Extension loaded and enabled  
✅ Test Video 1 loaded: https://www.youtube.com/watch?v=dQw4w9WgXcQ  
✅ Side panel opened manually  

---

## Test Scenario 1: First-Time Extraction (Cold Start)

### What to Check in Side Panel Now

Please verify the following and report back:

1. **Form Fields Populated?**
   - [ ] Title field shows: "Rick Astley - Never Gonna Give You Up..."
   - [ ] Channel field shows: "Rick Astley"
   - [ ] Thumbnail visible (Rick Astley image)
   - [ ] Description field has text (should be 200+ characters)
   - [ ] Duration shown (~213 seconds or 3:33)
   - [ ] Other fields populated

2. **Console Logs** (F12 in main YouTube page, not side panel)
   - [ ] Open DevTools Console
   - [ ] Look for logs starting with `[PerformanceLogger]`, `[YouTubeExtractor]`, `[Checkpoint]`
   - [ ] Copy and paste any extension-related logs here:
   ```
   [Paste console logs here]
   ```

3. **Timing Observations**
   - How fast did the form populate? (instant / < 1 second / 1-2 seconds)
   - Were there multiple updates (progressive loading) or all at once?

---

## Next Actions Based on Side Panel State

### If Side Panel Shows Data ✅
Proceed to **Scenario 2: Cache Hit Test**

### If Side Panel is Empty/Loading ❌
We need to troubleshoot:
1. Check if content script is injected
2. Verify background service worker is running
3. Check for JavaScript errors

---

## Scenario 2: Cache Hit Test

### Instructions

1. **Close Side Panel**
   - Click X or press Escape

2. **Wait 2 seconds**

3. **Reopen Side Panel**
   - Click extension icon again

4. **Observe**:
   - [ ] Form data appears instantly (< 100ms)?
   - [ ] All fields match previous extraction?
   - [ ] No progressive loading (all data at once)?

5. **Check Console**:
   - [ ] Look for `[ExtractionCache] Cache hit for dQw4w9WgXcQ`
   - [ ] Look for `[Checkpoint 1]` validation log

---

## Scenario 3: SPA Navigation Test

### Instructions

1. **Navigate to Different Video** (stay in same tab)
   - Scroll down and click on any related video (e.g., "Europe - The Final Countdown")
   - OR click this link in the same tab: PSY GANGNAM STYLE

2. **Observe Console**:
   - [ ] Look for `[NavigationHandler] Debouncing navigation...`
   - [ ] Look for `[ExtractionCache] Cache cleared due to video ID change`
   - [ ] Note old and new video IDs

3. **Open Side Panel**:
   - [ ] New video metadata shown (not Rick Astley)?
   - [ ] Correct title and channel for new video?

---

## Scenario 5: Save Test (Instant Save)

### Instructions

1. **Navigate back to Test Video 1**: https://www.youtube.com/watch?v=dQw4w9WgXcQ

2. **Open Side Panel** (if not already open)

3. **Wait for all fields to populate**

4. **Click Save Button**:
   - [ ] How fast did save complete? (< 100ms / < 500ms / > 500ms)
   - [ ] Success message appeared?
   - [ ] Form state changed (e.g., "Saved" indicator)?

5. **Check IndexedDB**:
   - DevTools → Application tab → IndexedDB → YouTubeCollections → videoEntries
   - [ ] Entry with id "dQw4w9WgXcQ" exists?
   - [ ] All 10 fields present?
   - [ ] Description is full text (not truncated)?

6. **Check Console**:
   - [ ] Look for `[SaveWorkflow]` logs
   - [ ] Look for `[SaveDataValidator]` logs

---

## What I Can Test Remotely

While you test the side panel UI, I can verify:

1. ✅ **Data Extraction Logic** - Already tested, all 10 fields extract correctly
2. ✅ **ytInitialPlayerResponse Availability** - Confirmed present
3. ✅ **Performance (theoretical)** - Object access < 1ms
4. ✅ **Description Source** - JSON, not DOM, 2376 characters

---

## Please Report Back

After testing each scenario, please share:

1. **What you see in the side panel** (form fields, data, timing)
2. **Console logs** (copy/paste extension logs)
3. **Any errors or unexpected behavior**

Then I'll update the `quickstart-validation.md` file with the actual test results!
