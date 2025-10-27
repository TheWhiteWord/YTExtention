# Quickstart Test: End-to-End YouTube Metadata Extraction

**Feature**: Fix YouTube Metadata Extraction Reliability  
**Test Type**: End-to-end validation scenario  
**Date**: 2025-10-25

---

## Purpose

This quickstart test validates the complete extraction flow from YouTube page load through save commit, ensuring two video ID checkpoints work correctly, priority-queued extraction meets performance targets, and saves are instant (< 100ms).

**Success Criteria**:
- ✅ All 7 test scenarios pass
- ✅ Zero metadata mismatches (correct video data saved)
- ✅ 95% of Priority 1 extractions complete < 100ms
- ✅ 95% of Priority 2 extractions complete < 500ms
- ✅ Save operations complete < 100ms (data already extracted)
- ✅ Two checkpoints detect and prevent wrong-video data

---

## Prerequisites

### Environment Setup
1. Chrome browser with extension loaded (developer mode)
2. Extension files deployed to Chrome extension directory
3. IndexedDB database cleared (fresh state)
4. YouTube.com accessible

### Extension State
- Extension installed and enabled
- Side panel accessible via icon click
- Content script injected on YouTube pages
- Background service worker running

### Test Data
- Test Video 1: `https://www.youtube.com/watch?v=dQw4w9WgXcQ` (Rick Astley - Never Gonna Give You Up)
- Test Video 2: `https://www.youtube.com/watch?v=9bZkp7q19f0` (PSY - GANGNAM STYLE)
- Test Video 3: `https://www.youtube.com/watch?v=kJQP7kiw5Fk` (Luis Fonsi - Despacito)

---

## Scenario 1: First-Time Extraction (Cold Start with Priority Queue)

**Objective**: Validate priority-queued extraction on first page load without cache

### Steps

1. **Navigate to Test Video 1**
   ```
   Action: Open https://www.youtube.com/watch?v=dQw4w9WgXcQ
   Wait: For page load complete (video player visible)
   ```

2. **Open Side Panel**
   ```
   Action: Click extension icon
   Expected: Side panel opens with save form
   ```

3. **Verify Save Form Display (Priority 1 Extraction)**
   ```
   Expected (0-100ms):
   - Title: "Rick Astley - Never Gonna Give You Up (Official Video)"
   - Channel: "Rick Astley"
   - Thumbnail: Shows Rick Astley image (contains dQw4w9WgXcQ in URL)
   - Form becomes interactive (user can edit fields)
   
   Performance:
   - Form header visible within 100ms of side panel open
   - No blocking loading spinner (progressive enhancement)
   ```

4. **Verify Full Form (Priority 2 Extraction)**
   ```
   Expected (100-500ms cumulative):
   - Description: Full text visible (200+ characters, not truncated)
   - Duration: ~213 seconds (3:33)
   - Published: 2009 date visible
   - Save button becomes enabled
   ```

5. **Verify Stats Section (Priority 3 Extraction)**
   ```
   Expected (500-1000ms cumulative, background):
   - Tags: Visible (if available from video)
   - Category: "Music"
   - View count: Millions of views
   ```

6. **Check Browser Console**
   ```
   Expected Logs:
   "Priority 1 extraction completed" {
     videoId: "dQw4w9WgXcQ",
     method: "ytInitialPlayerResponse",
     priority: 1,
     duration: <100ms,
     fieldsExtracted: ['youtubeId', 'title', 'channelTitle', 'thumbnailUrl']
   }
   
   "Priority 2 extraction completed" {
     videoId: "dQw4w9WgXcQ",
     priority: 2,
     cumulativeDuration: <500ms,
     fieldsExtracted: ['description', 'durationSeconds', 'publishedAt', 'channelId']
   }
   
   "Priority 3 extraction completed" {
     videoId: "dQw4w9WgXcQ",
     priority: 3,
     totalDuration: <1000ms,
     fieldsExtracted: ['tags', 'category', 'viewCount']
   }
   ```

7. **Verify Checkpoint Logs**
   ```
   Expected:
   - No checkpoint 1 log (cache was empty)
   - Checkpoint 2 log (after Priority 1): "Video ID verified: dQw4w9WgXcQ matches dQw4w9WgXcQ"
   ```

### Expected Outcome
- ✅ Form header populated within 100ms (Priority 1)
- ✅ Form fully functional within 500ms (Priority 2)
- ✅ Stats visible within 1000ms (Priority 3)
- ✅ Extraction method: ytInitialPlayerResponse
- ✅ Checkpoint 2 passed
- ✅ No errors in console

---

## Scenario 2: Cache Hit (Instant Load)

**Objective**: Validate cache reuse on subsequent side panel opens for same video

### Steps

1. **Close and Reopen Side Panel**
   ```
   Action: Close side panel, reopen it
   Context: Same video (dQw4w9WgXcQ) still playing
   ```

2. **Verify Instant Form Update**
   ```
   Expected:
   - Complete form data (all 10 fields) appears instantly
   - Update time < 10ms (cache lookup)
   - No progressive loading (all priorities cached)
   ```

3. **Check Browser Console**
   ```
   Expected Log:
   "Cache hit for dQw4w9WgXcQ" {
     cached: true,
     duration: <10ms,
     allPrioritiesComplete: true
   }
   ```

4. **Verify Checkpoint 1**
   ```
   Expected Log:
   "[CHECKPOINT 1: Post-Cache] Video ID verified: cached dQw4w9WgXcQ === current dQw4w9WgXcQ"
   ```

5. **Verify Save Button**
   ```
   Expected:
   - Save button enabled immediately (no waiting)
   - Clicking save completes in < 100ms
   ```

### Expected Outcome
- ✅ Form update < 10ms (near-instant)
- ✅ Checkpoint 1 passed (cache validated)
- ✅ No re-extraction (cached: true)
- ✅ Identical complete metadata to first extraction
- ✅ Save button ready immediately

---

## Scenario 3: SPA Navigation (Cache Invalidation)

**Objective**: Validate cache clearing when video changes via SPA navigation

### Steps

1. **Navigate to Test Video 2 (SPA Navigation)**
   ```
   Action: Click related video or search for "PSY - GANGNAM STYLE"
   Context: YouTube SPA navigation (no full page reload)
   Wait: For URL change to /watch?v=9bZkp7q19f0
   ```

2. **Verify Debounce Delay**
   ```
   Expected:
   - Wait 500ms before extraction triggered (debounce)
   - "Debouncing navigation..." log visible
   ```

3. **Verify Cache Invalidation**
   ```
   Expected Log:
   "Cache cleared due to video ID change: dQw4w9WgXcQ → 9bZkp7q19f0"
   ```

4. **Open Side Panel**
   ```
   Action: Open side panel
   Expected: New video metadata displayed
   ```

5. **Verify New Video Data**
   ```
   Expected:
   - Title: "PSY - GANGNAM STYLE(강남스타일) M/V"
   - Channel: "officialpsy"
   - Thumbnail: Shows PSY image (contains 9bZkp7q19f0 in URL)
   - videoId: "9bZkp7q19f0" (NOT dQw4w9WgXcQ)
   ```

6. **Check Extraction Performance**
   ```
   Expected:
   - Extraction duration < 300ms (fresh extraction)
   - cached: false (new video)
   - method: "ytInitialPlayerResponse"
   ```

### Expected Outcome
- ✅ Cache cleared on navigation
- ✅ Correct new video metadata
- ✅ No stale data from previous video
- ✅ Checkpoint 2 validates new video ID

---

## Scenario 4: Rapid SPA Navigation (Debouncing)

**Objective**: Validate debounce prevents wasted extractions during rapid navigation

### Steps

1. **Rapid Navigation Sequence**
   ```
   Action: Click through 5 related videos quickly (< 500ms each)
   Context: Simulate user browsing rapidly
   Final Video: Test Video 3 (kJQP7kiw5Fk)
   Wait: 500ms after final navigation
   ```

2. **Verify Debounce Behavior**
   ```
   Expected Logs:
   "Debouncing navigation..." (5 times)
   "Extraction cancelled due to navigation" (4 times)
   "Extraction started for kJQP7kiw5Fk" (1 time - final video only)
   ```

3. **Open Side Panel**
   ```
   Action: Open side panel
   Expected: Only final video (Despacito) metadata shown
   ```

4. **Verify No Intermediate Extractions**
   ```
   Expected:
   - Only 1 extraction completed (final video)
   - No metadata from intermediate videos
   - Performance: Same as cold start (< 300ms)
   ```

### Expected Outcome
- ✅ Only final video extracted (4 extractions cancelled)
- ✅ Debounce saves unnecessary work
- ✅ Correct final video metadata
- ✅ No performance degradation from rapid navigation

---

## Scenario 5: Instant Save (Extraction Already Complete)

**Objective**: Validate instant save when all extraction completes during preview

### Steps

1. **Navigate to Test Video 1**
   ```
   Action: Navigate to https://www.youtube.com/watch?v=dQw4w9WgXcQ
   Wait: For page load
   Open: Side panel
   Wait: For Priority 2 extraction complete (~500ms)
   ```

2. **Fill Form Fields**
   ```
   Action: Add category "Music", tags "80s, pop, rickroll"
   Context: User customizes metadata (extraction already done in background)
   ```

3. **Click Save Button**
   ```
   Action: Click "Save" button
   Expected: Instant save (~50ms) - no additional extraction
   ```

4. **Verify No Additional Extraction**
   ```
   Expected Log:
   "Save operation started" {
     videoId: "dQw4w9WgXcQ",
     extractionAlreadyComplete: true,
     usingCachedData: true
   }
   ```

5. **Verify Validation Only**
   ```
   Expected:
   - Critical field validation: title (non-empty), videoId (valid format), channelTitle (non-empty), thumbnailUrl (contains videoId)
   - Description source validation: came from microformat JSON (not DOM)
   - NO video ID checkpoint 3 (extraction was recent, data cached)
   ```

6. **Verify All 10 Fields Saved**
   ```
   Action: Open DevTools → Application → IndexedDB → YouTubeCollections → videoEntries
   Expected: Entry with id "dQw4w9WgXcQ" exists
   
   Expected Metadata:
   {
     youtubeId: "dQw4w9WgXcQ",
     title: "Rick Astley - Never Gonna Give You Up (Official Video)",
     channelTitle: "Rick Astley",
     channelId: "UCuAXFkgsw1L7xaCfnd5JJOw",
     thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
     description: <Full description text from microformat, 200+ chars>,
     durationSeconds: 213,
     publishedAt: "2009-10-25T06:57:33Z",
     tags: ["80s", "pop", "rickroll"],  // User-added
     category: "Music",  // User-added
     viewCount: <current view count, millions>
   }
   ```

7. **Verify Instant Success Message**
   ```
   Expected:
   - "Video saved successfully!" appears within 100ms of save click
   - No loading spinner visible
   - User can navigate away immediately
   ```

8. **Test Navigation After Save**
   ```
   Action: Immediately after clicking save, navigate to different video
   Expected: Save completes successfully (data was cached, write is fast)
   Verify: dQw4w9WgXcQ entry exists in IndexedDB with correct data
   ```

### Expected Outcome
- ✅ Save completes < 100ms (no extraction, just validation + DB write)
- ✅ All 10 fields correctly saved
- ✅ Description is full text (not truncated)
- ✅ No checkpoint 3 needed (extraction was done during preview)
- ✅ Data persisted to IndexedDB
- ✅ Success message shown instantly
- ✅ User can navigate away immediately after save click

---

## Scenario 6: Save During Extraction (Priority 2 In Progress)

**Objective**: Validate save waits for Priority 2 completion if user clicks save early

### Steps

1. **Navigate to Test Video 1**
   ```
   Action: Open https://www.youtube.com/watch?v=dQw4w9WgXcQ
   Open: Side panel immediately
   Context: Priority 1 completes (~100ms), but Priority 2 still loading
   ```

2. **Click Save Button Early**
   ```
   Action: Click "Save" button at ~200ms (after P1, during P2)
   Context: Form is interactive but Priority 2 extraction still in progress
   ```

3. **Verify Save Waits for Priority 2**
   ```
   Expected:
   - Save button shows brief loading state (~300ms remaining)
   - "Waiting for extraction to complete..." message
   - No error shown (this is normal behavior)
   ```

4. **Verify Save Proceeds After Priority 2**
   ```
   Expected Log:
   "Priority 2 extraction completed" {
     videoId: "dQw4w9WgXcQ",
     priority: 2,
     cumulativeDuration: ~500ms
   }
   
   "Save operation proceeding" {
     videoId: "dQw4w9WgXcQ",
     waitedForPriority2: true,
     waitDuration: ~300ms
   }
   ```

5. **Verify Successful Save**
   ```
   Expected:
   - Save completes within 100ms after Priority 2 done
   - All Priority 1+2 fields saved (8 fields minimum)
   - Priority 3 fields (tags, category, viewCount) may be null (acceptable)
   - Success message shown
   ```

6. **Verify IndexedDB Entry**
   ```
   Action: Check IndexedDB
   Expected: Entry exists with:
   - All Priority 1 fields (youtubeId, title, channelTitle, thumbnailUrl)
   - All Priority 2 fields (description, durationSeconds, publishedAt, channelId)
   - Priority 3 fields may be null or present (non-blocking)
   ```

### Expected Outcome
- ✅ Save waits for Priority 2 (max 500ms)
- ✅ No error shown to user (normal behavior)
- ✅ All critical fields (Priority 1+2) saved correctly
- ✅ Priority 3 fields optional (may be null)
- ✅ Total save time < 600ms from click (300ms wait + 100ms save)

---

## Scenario 7: ytInitialPlayerResponse Unavailable (Fallback)

**Objective**: Validate fallback to meta tags when primary method fails

### Steps

1. **Simulate ytInitialPlayerResponse Unavailable**
   ```
   Action: Open DevTools Console
   Execute: delete window.ytInitialPlayerResponse;
   Context: Simulate page where JSON object not available
   ```

2. **Navigate to Test Video 1**
   ```
   Action: Navigate to https://www.youtube.com/watch?v=dQw4w9WgXcQ
   Open: Side panel
   ```

3. **Verify Fallback to Meta Tags**
   ```
   Expected Log:
   "ytInitialPlayerResponse unavailable, trying metaTags"
   "Extraction completed" {
     videoId: "dQw4w9WgXcQ",
     method: "metaTags",
     mode: "minimal",
     duration: <200ms,
     cached: false
   }
   ```

4. **Verify Partial Metadata**
   ```
   Expected Save Form Display:
   - Title: "Rick Astley - Never Gonna Give You Up (Official Video)"
   - Channel: "Rick Astley" or "YouTube" (less reliable)
   - Thumbnail: Valid URL (may not contain video ID)
   - Description: Truncated or empty
   - Tags: null (unavailable)
   - Category: null (unavailable)
   ```

5. **Verify Warning Log**
   ```
   Expected Log:
   "Meta tag extraction used - some fields may be unavailable"
   ```

### Expected Outcome
- ✅ Fallback to metaTags method works
- ✅ Critical fields (title, thumbnail) extracted
- ✅ Non-critical fields (tags, category) gracefully absent
- ✅ Warning logged for debugging
- ✅ Form still functional (can save with partial data)

---

## Performance Validation

### Metrics to Collect

| Metric | Target | How to Measure |
|--------|--------|----------------|
| Priority 1 extraction time (ytInitialPlayerResponse) | < 100ms (p95) | Console logs, 100 samples |
| Priority 2 cumulative time (ytInitialPlayerResponse) | < 500ms (p95) | Console logs, 100 samples |
| Priority 3 total time (ytInitialPlayerResponse) | < 1000ms (p95) | Console logs, 100 samples |
| Priority 1 extraction time (metaTags) | < 200ms (p95) | Console logs, 100 samples |
| Priority 1 extraction time (DOM) | < 300ms (p95) | Console logs, 100 samples |
| Save operation time (cached data) | < 100ms (p95) | Console logs, 100 samples |
| Cache lookup time | < 10ms (p95) | Console logs, 100 samples |
| Form interactivity latency | < 100ms (p95) | User-perceived time, stopwatch |

### Performance Test Procedure

1. **Automated Priority 1 Benchmark**
   ```javascript
   // Run in DevTools Console
   async function benchmarkPriority1() {
     const times = [];
     for (let i = 0; i < 100; i++) {
       const start = performance.now();
       await extractor.extractVideoMetadata(videoId, {
         onPriority1Complete: () => {
           const duration = performance.now() - start;
           times.push(duration);
         }
       });
     }
     times.sort((a, b) => a - b);
     const p95 = times[Math.floor(times.length * 0.95)];
     console.log('P95 Priority 1 time:', p95, 'ms');
     return p95;
   }
   
   benchmarkPriority1();
   ```

2. **Verify p95 < 100ms** (ytInitialPlayerResponse method, Priority 1)

3. **Repeat for Priority 2 and Priority 3 cumulative times**

4. **Test Save Performance** (100 iterations):
   ```javascript
   async function benchmarkSave() {
     const times = [];
     for (let i = 0; i < 100; i++) {
       // Ensure extraction complete first
       await extractor.extractVideoMetadata(videoId);
       
       const start = performance.now();
       await savePanelHandler.handleSaveClick();
       const duration = performance.now() - start;
       times.push(duration);
     }
     times.sort((a, b) => a - b);
     const p95 = times[Math.floor(times.length * 0.95)];
     console.log('P95 Save time:', p95, 'ms');
     return p95;
   }
   
   benchmarkSave();
   ```

5. **Verify p95 save < 100ms** (data already cached)

---

## Edge Cases to Validate

### Live Streams
- Navigate to live stream video
- Verify `durationSeconds: 0` (not null or NaN)
- Verify extraction still completes

### Age-Restricted Videos
- Navigate to age-restricted video
- Verify extraction handles missing data gracefully
- Verify no exceptions thrown

### Private/Deleted Videos
- Navigate to deleted video URL
- Verify extraction returns null or minimal data
- Verify error message shown (not crash)

### Very Long Descriptions
- Navigate to video with 5000+ char description
- Verify full description extracted (not truncated)
- Verify extraction time still < 1000ms

---

## Validation Checklist

### Functional Requirements Coverage

- [ ] FR-001: ytInitialPlayerResponse used as primary source
- [ ] FR-002: All 10 fields correctly extracted
- [ ] FR-003: Description source is microformat.playerMicroformatRenderer.description.simpleText
- [ ] FR-004: Thumbnail URL validated to contain video ID
- [ ] FR-005: Two-point video ID verification implemented (checkpoints 1 & 2)
- [ ] FR-006: Cache invalidated on video ID change
- [ ] FR-007: SPA navigation detected via MutationObserver
- [ ] FR-008: Debounce (500ms) prevents duplicate extractions
- [ ] FR-009: Priority-queue extraction (P1: visible, P2: hidden, P3: background)
- [ ] FR-010: Progressive UI updates as each priority completes
- [ ] FR-011: Checkpoint 1 validates cache
- [ ] FR-012: Checkpoint 2 validates extraction after Priority 1
- [ ] FR-013: Description NOT extracted from DOM
- [ ] FR-014: Extraction method logged per priority
- [ ] FR-015: Extraction time logged per priority
- [ ] FR-016: Performance target < 100ms for Priority 1 (p95)
- [ ] FR-017: Performance target < 500ms for Priority 2 cumulative (p95)
- [ ] FR-018: Preview phase completes all extraction (Priority 1+2+3)
- [ ] FR-019: Save phase is instant (< 100ms - data cached)
- [ ] FR-020: Save waits for Priority 2 if clicked early (max 500ms)
- [ ] FR-021: User can navigate away immediately after save click
- [ ] FR-022: No Checkpoint 3 needed (extraction done during preview)

### Success Metrics

- [ ] Zero metadata mismatches (100% correct video data saved)
- [ ] 95% of Priority 1 extractions complete < 100ms
- [ ] 95% of Priority 2 extractions complete < 500ms (cumulative)
- [ ] 95% of save operations complete < 100ms (cached data)
- [ ] Two checkpoints functional (post-cache, mid-extraction)
- [ ] No extraction errors in console (clean logs)
- [ ] All 7 quickstart scenarios pass

---

## Troubleshooting

### Scenario 1 Fails (No Form Update)
- Check: Is content script injected? (DevTools → Sources → Content Scripts)
- Check: Is ytInitialPlayerResponse available? (Console: `window.ytInitialPlayerResponse`)
- Check: Are there console errors? (Red error messages)
- Fix: Reload extension, reload YouTube page

### Scenario 2 Fails (Cache Not Used)
- Check: Is cache key correct? (Log cache key in console)
- Check: Did video ID change? (Verify URL videoId matches cached videoId)
- Fix: Ensure checkpoint 1 validation logic correct

### Scenario 6 Fails (Save Doesn't Wait for Priority 2)
- Check: Is Priority 2 completion callback triggered? (Log P2 complete event)
- Check: Does save handler check extraction progress? (Add breakpoint in save logic)
- Fix: Ensure save waits for `hiddenFieldsComplete: true` before proceeding

### Performance Fails (Priority 1 > 100ms)
- Check: Is ytInitialPlayerResponse method used? (Log extraction method)
- Check: Are there network delays? (DevTools → Network tab)
- Check: Is JSON parsing slow? (Profile with Performance tab)
- Fix: Optimize JSON field extraction, parse once and extract all fields

---

## Summary

This quickstart test validates:
1. ✅ Priority 1 extraction (visible fields) < 100ms
2. ✅ Priority 2 extraction (hidden critical) < 500ms cumulative
3. ✅ Priority 3 extraction (background) < 1000ms cumulative
4. ✅ Cache reuse (< 10ms)
5. ✅ SPA navigation detection and cache invalidation
6. ✅ Debouncing (500ms) for rapid navigation
7. ✅ Two-point video ID verification (checkpoints 1 & 2)
8. ✅ Fallback methods (ytInitialPlayerResponse → metaTags → DOM)
9. ✅ Instant saves (< 100ms - extraction already done)
10. ✅ User can navigate away immediately after save

**Total Test Time**: ~15-20 minutes for all 7 scenarios  
**Pass Criteria**: All scenarios green, zero metadata mismatches, performance targets met, instant saves
