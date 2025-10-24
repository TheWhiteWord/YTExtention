# Manual Test Guide: Save Form Validation

**Task**: Task 022 - Add Save Form Validation Rules  
**Feature**: Enhanced Save Workflow  
**Date**: 2025-10-17  
**Browser**: Chrome (any Chromium-based browser)

## Prerequisites

- Extension loaded in Chrome
- Test YouTube videos available
- Ollama installed (for some tests) or not installed (for offline tests)

## Test Scenarios

### 1. Required Field Validation

#### Test 1.1: Empty Collection Field

**Setup**: Navigate to any YouTube video  
**Steps**:

1. Open side panel (Save tab should be active)
2. Wait for video metadata to load
3. Leave "Collection" dropdown at default "-- Select a collection --"
4. Try to click "Save Video" button

**Expected**:

- Save button should be **disabled**
- Red error message should appear below collection dropdown: "⚠️ Please select a collection"
- Button tooltip should show: "Cannot save: Please select a collection"

**Actual**: ___________

#### Test 1.2: Valid Collection Selection

**Setup**: Continue from Test 1.1  
**Steps**:

1. Select any collection from dropdown (e.g., "Watch Later")
2. Observe button state

**Expected**:

- Save button should become **enabled** (if Ollama online) or show warning (if offline)
- Red error message should disappear
- Button tooltip should update

**Actual**: ___________

#### Test 1.3: Missing Video Title

**Setup**: Open side panel on non-YouTube page  
**Steps**:

1. Switch to Save tab
2. Observe the "No YouTube Video Detected" message

**Expected**:

- Form should be hidden
- Friendly message with quick actions should be shown
- No validation errors visible

**Actual**: ___________

---

### 2. URL Format Validation

#### Test 2.1: Standard YouTube URL

**Setup**: Navigate to `https://www.youtube.com/watch?v=dQw4w9WgXcQ`  
**Steps**:

1. Open side panel
2. Wait for video to load
3. Select a collection
4. Click "Save Video"

**Expected**:

- No URL validation errors
- Video should save successfully
- ✅ Success message should appear

**Actual**: ___________

#### Test 2.2: Short YouTube URL

**Setup**: Navigate to `https://youtu.be/dQw4w9WgXcQ`  
**Steps**:

1. Open side panel
2. Wait for video to load
3. Select a collection
4. Click "Save Video"

**Expected**:

- No URL validation errors
- Video should save successfully
- Short URL format accepted

**Actual**: ___________

#### Test 2.3: YouTube Shorts URL

**Setup**: Navigate to any YouTube Shorts URL (e.g., `https://www.youtube.com/shorts/ABC123`)  
**Steps**:

1. Open side panel
2. Wait for video to load
3. Select a collection
4. Observe validation

**Expected**:

- No URL validation errors
- Shorts URL format accepted
- Form should be valid

**Actual**: ___________

#### Test 2.4: Invalid URL (if applicable)

**Setup**: Manually modify videoData in browser console (if testing corrupted state)  
**Steps**:

1. Open browser DevTools console
2. Execute: `window.sidepanel.videoData = { url: 'https://example.com/video' }`
3. Execute: `window.sidepanel.validateSaveForm()`

**Expected**:

- Validation error: "Invalid YouTube URL"
- Save button disabled

**Actual**: ___________ (Advanced test, skip if not comfortable with console)

---

### 3. Ollama Prerequisite Validation

#### Test 3.1: Ollama Online

**Setup**: Ensure Ollama is running (`ollama serve`)  
**Steps**:

1. Open side panel on YouTube video
2. Wait for AI status indicator to show "AI Features: Active" (green dot)
3. Select a collection
4. Observe form state

**Expected**:

- No Ollama validation errors
- Save button enabled
- AI Status Notice shows: "AI Analysis Enabled" with normal blue background
- Button tooltip: "Save video to your library"

**Actual**: ___________

#### Test 3.2: Ollama Offline

**Setup**: Stop Ollama service (`killall ollama` or stop service)  
**Steps**:

1. Wait for AI status to update to "AI Features: Ollama Not Connected" (red dot)
2. Refresh side panel or navigate to new YouTube video
3. Select a collection
4. Observe form state

**Expected**:

- Ollama warning shown in AI Status Notice: "AI features are currently unavailable..."
- Status notice has **yellow/warning border** and background
- Save button **still enabled** (non-blocking warning)
- Button tooltip: "Save without AI (Ollama offline)"
- Status notice includes "Install Ollama" link

**Actual**: ___________

#### Test 3.3: Save Video with Ollama Offline

**Setup**: Continue from Test 3.2 (Ollama offline)  
**Steps**:

1. Fill in tags (optional): "test, manual-validation"
2. Add notes (optional): "Testing offline save"
3. Click "Save Video"

**Expected**:

- Video saves successfully despite Ollama being offline
- Success message: "✅ Video saved to Knowledge Shelf!" (without "AI insights")
- No AI processing starts (graceful degradation)
- Video appears in library

**Actual**: ___________

---

### 4. Real-Time Validation Updates

#### Test 4.1: Collection Selection Triggers Validation

**Setup**: YouTube video loaded, collection not selected  
**Steps**:

1. Observe save button is disabled with error message
2. Select a collection
3. Observe immediate UI update

**Expected**:

- Error message disappears instantly
- Save button enables (or shows Ollama warning if offline)
- No page reload required

**Actual**: ___________

#### Test 4.2: Form Field Changes Update Validation

**Setup**: Valid form state  
**Steps**:

1. Fill in tags field: "test, validation"
2. Fill in notes field: "Testing validation"
3. Observe validation status (should remain valid)

**Expected**:

- No validation errors
- Form remains valid
- Save button stays enabled

**Actual**: ___________

---

### 5. Validation Error Messages

#### Test 5.1: Inline Error Styling

**Setup**: Trigger validation error (no collection selected)  
**Steps**:

1. Observe the error message element

**Expected**:

- Error message has:
  - Red text color
  - Light red background
  - Red left border (3px)
  - Warning icon: ⚠️
  - Rounded corners
  - Positioned directly below the field

**Actual**: ___________

#### Test 5.2: Multiple Validation Errors

**Setup**: Open side panel on non-YouTube page, manually navigate to Save tab  
**Steps**:

1. Try to trigger multiple validation errors

**Expected**:

- Each error shown inline at the relevant field
- All errors visible simultaneously
- Clear visual hierarchy

**Actual**: ___________

---

### 6. Button State Management

#### Test 6.1: Disabled Button Appearance

**Setup**: Validation error present (no collection selected)  
**Steps**:

1. Observe save button visual state

**Expected**:

- Button appears visually disabled (grayed out, cursor not-allowed)
- Button cannot be clicked
- Tooltip shows reason: "Cannot save: Please select a collection"

**Actual**: ___________

#### Test 6.2: Enabled Button Appearance

**Setup**: All validations pass (Ollama online)  
**Steps**:

1. Observe save button visual state

**Expected**:

- Button appears enabled (primary color, clickable)
- Cursor changes to pointer on hover
- Tooltip: "Save video to your library"

**Actual**: ___________

#### Test 6.3: Warning State Button

**Setup**: All validations pass except Ollama offline  
**Steps**:

1. Observe save button state

**Expected**:

- Button **enabled** (can save without AI)
- Tooltip: "Save without AI (Ollama offline)"
- AI status notice shows warning

**Actual**: ___________

---

### 7. Edge Cases & Error Handling

#### Test 7.1: Rapid Form Changes

**Setup**: YouTube video loaded  
**Steps**:

1. Rapidly select different collections from dropdown
2. Rapidly type in tags field
3. Observe validation stability

**Expected**:

- Validation updates smoothly
- No UI flickering or errors
- Debounced updates (not instant)

**Actual**: ___________

#### Test 7.2: Network Error During Video Load

**Setup**: Simulate slow/failed network  
**Steps**:

1. Navigate to YouTube video with throttled network
2. Open side panel before metadata loads
3. Observe validation state

**Expected**:

- Loading state shown
- No premature validation errors
- Form validates after data loads

**Actual**: ___________

#### Test 7.3: Browser Refresh Preserves Validation State

**Setup**: Form filled with valid data  
**Steps**:

1. Fill form completely
2. Refresh side panel (F5)
3. Observe validation state

**Expected**:

- Form state restored from session storage
- Validation runs automatically
- Form immediately shows as valid/invalid

**Actual**: ___________

---

### 8. Integration with Other Features

#### Test 8.1: Validation + Form State Preservation

**Setup**: Fill form with invalid state (no collection)  
**Steps**:

1. Add tags: "test"
2. Refresh side panel
3. Observe restored state

**Expected**:

- Tags restored
- Collection still empty
- Validation error shown immediately
- Save button disabled

**Actual**: ___________

#### Test 8.2: Validation + AI Status Updates

**Setup**: Ollama online, valid form  
**Steps**:

1. Stop Ollama service while side panel open
2. Wait for status update (5-10 seconds)
3. Observe validation re-runs

**Expected**:

- AI status indicator changes to red
- Ollama warning appears in status notice
- Save button remains enabled (warning state)
- Button tooltip updates

**Actual**: ___________

---

## Performance Checklist

- [ ] Validation runs in < 100ms (no noticeable lag)
- [ ] Real-time updates smooth (no UI blocking)
- [ ] No memory leaks (DevTools Memory profiler)
- [ ] Error messages accessible (screen reader compatible)

## Browser Compatibility

Test on:

- [ ] Chrome (latest)
- [ ] Edge (Chromium)
- [ ] Brave

## Known Issues

Document any issues found:

1. **Issue**: ___________  
   **Severity**: ___________  
   **Reproducible**: ___________

2. **Issue**: ___________  
   **Severity**: ___________  
   **Reproducible**: ___________

---

## Summary

**Total Tests**: 23  
**Passed**: ___________  
**Failed**: ___________  
**Skipped**: ___________

**Validation Feature Status**: ☐ Ready for Production | ☐ Needs Work | ☐ Blocked

**Notes**:
___________________________________________________________________________
___________________________________________________________________________

**Tester**: ___________  
**Date**: ___________  
**Time Spent**: ___________ minutes
