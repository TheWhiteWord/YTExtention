# Form State Preservation - Manual Test Guide

**Feature**: Task 020 - Form State Preservation  
**Test Type**: Manual Testing  
**Date**: 2025-10-17

---

## Overview

Form state preservation prevents data loss by automatically saving form inputs to sessionStorage and restoring them on page load. This is essential for preventing frustration when users accidentally navigate away or refresh the page while filling out the save form.

---

## Test Environment Setup

### Prerequisites

- Chrome browser with YTExtention loaded
- YouTube video page open
- Extension sidepanel opened

### Test Data

Use the following test data for consistency:

- **Collection**: Tutorials
- **Tags**: `javascript, tutorial, testing, automation`
- **Notes**: `This is a test note about form state preservation. It contains multiple lines and should be restored after page refresh.`
- **AI Guidance**: `Focus on technical implementation details for developers`
- **Find Connections**: Checked

---

## Test Cases

### Test 1: Basic Form State Preservation ✅

**Objective**: Verify form state saves on input and persists across page refresh

**Steps**:

1. Open extension sidepanel on any YouTube video
2. Fill in the save form with test data:
   - Collection: Tutorials
   - Tags: `javascript, tutorial, testing`
   - Notes: `Test notes for preservation`
   - AI Guidance: `Focus on implementation`
   - Find Connections: ✅ Checked
3. Wait 1 second (debounce delay: 500ms)
4. Open browser DevTools → Application → Session Storage
5. Verify key `yt-shelf-save-form-state` exists
6. Inspect value - should contain JSON with all form fields
7. Refresh the page (F5 or Ctrl+R)
8. **Expected Result**:
   - Form is restored with all previous values
   - Blue notification appears: "💾 Draft restored from a few minutes ago"
   - "Clear Draft" button appears in notification
   - All fields match original values

**Pass Criteria**:

- ✅ Form state saved to sessionStorage
- ✅ All fields restored after refresh
- ✅ Visual notification shown
- ✅ Clear Draft button functional

---

### Test 2: State Expiration (24 Hour Timeout) ⏰

**Objective**: Verify old form states expire and are cleared

**Steps**:

1. Fill in save form with test data
2. Wait 1 second for state to save
3. Open DevTools → Application → Session Storage
4. Edit `yt-shelf-save-form-state` JSON:
   - Change `timestamp` to 25 hours ago: `Date.now() - (25 * 60 * 60 * 1000)`
5. Refresh the page
6. **Expected Result**:
   - Form is **not** restored (all fields empty)
   - No restoration notification shown
   - State is cleared from sessionStorage
   - Console shows: "⏰ Form state expired, clearing"

**Pass Criteria**:

- ✅ Form remains empty after refresh
- ✅ No notification shown
- ✅ State cleared from storage
- ✅ Console log confirms expiration

---

### Test 3: Clear Draft Button ❌

**Objective**: Verify Clear Draft button clears form and removes saved state

**Steps**:

1. Fill in save form with test data
2. Wait 1 second for state to save
3. Refresh the page
4. Wait for restoration notification to appear
5. Click "Clear Draft" button in notification
6. **Expected Result**:
   - All form fields cleared immediately
   - Notification disappears
   - SessionStorage key removed
   - Form returns to default state

**Pass Criteria**:

- ✅ Clear Draft button clears all fields
- ✅ Notification hidden after click
- ✅ State removed from sessionStorage
- ✅ No errors in console

---

### Test 4: Successful Save Clears State 💾

**Objective**: Verify form state is cleared after successful video save

**Steps**:

1. Open sidepanel on YouTube video
2. Fill in save form with test data
3. Wait 1 second for state to save
4. Verify state exists in sessionStorage
5. Click "Save Video" button
6. Wait for success message
7. **Expected Result**:
   - Video saved successfully
   - Success message shown
   - Form cleared after 2 seconds
   - SessionStorage key removed
   - Console shows: "🗑️ Form state cleared"

**Pass Criteria**:

- ✅ Video saves successfully
- ✅ Form cleared after save
- ✅ State removed from sessionStorage
- ✅ No draft restored on next page load

---

### Test 5: Clear Form Button Clears State 🗑️

**Objective**: Verify "Clear Form" button also clears saved state

**Steps**:

1. Fill in save form with test data
2. Wait 1 second for state to save
3. Verify state exists in sessionStorage
4. Click "Clear Form" button
5. **Expected Result**:
   - All form fields cleared
   - SessionStorage key removed
   - Console shows: "🗑️ Form state cleared"

**Pass Criteria**:

- ✅ Clear Form button clears all fields
- ✅ State removed from sessionStorage
- ✅ No draft restored on refresh

---

### Test 6: Empty Form Not Saved 🚫

**Objective**: Verify empty forms don't create unnecessary sessionStorage entries

**Steps**:

1. Open sidepanel on YouTube video
2. **Do not** fill in any form fields (leave all empty)
3. Click in Collection dropdown but select nothing
4. Click in Tags input but type nothing
5. Wait 2 seconds
6. Check sessionStorage
7. **Expected Result**:
   - No `yt-shelf-save-form-state` key in sessionStorage
   - Console does **not** show "💾 Form state preserved"

**Pass Criteria**:

- ✅ Empty form does not create state entry
- ✅ No unnecessary storage usage

---

### Test 7: Partial Form Saved ✂️

**Objective**: Verify partial form data is preserved

**Steps**:

1. Fill in only **one** field (e.g., Tags: `javascript`)
2. Leave all other fields empty
3. Wait 1 second
4. Check sessionStorage - should exist
5. Refresh page
6. **Expected Result**:
   - Only the filled field is restored
   - Other fields remain empty
   - Notification shown

**Pass Criteria**:

- ✅ Partial data preserved
- ✅ Only filled fields restored
- ✅ No errors with empty fields

---

### Test 8: Video Data Preservation 📹

**Objective**: Verify video metadata is preserved with form state

**Steps**:

1. Open sidepanel on YouTube video (ensure video data loaded)
2. Verify video title and channel shown in form
3. Fill in additional fields (tags, notes)
4. Wait 1 second
5. Refresh page
6. **Expected Result**:
   - Video title and channel restored
   - User-entered fields restored
   - Form is fully functional

**Pass Criteria**:

- ✅ Video metadata preserved
- ✅ All fields restored correctly
- ✅ Form submission works after restoration

---

### Test 9: Browser Navigation 🔄

**Objective**: Verify state persists through navigation (back/forward)

**Steps**:

1. Open YouTube video A
2. Fill in save form
3. Wait 1 second
4. Navigate to YouTube video B (same tab)
5. Fill in save form with **different** data
6. Wait 1 second
7. Click browser Back button (return to video A)
8. Open sidepanel
9. **Expected Result**:
   - Form shows data from **video B** (most recent state)
   - Notification shown
   - Previous video A state was overwritten

**Pass Criteria**:

- ✅ Most recent state preserved
- ✅ Navigation doesn't break state
- ✅ Only one state entry in sessionStorage

---

### Test 10: Multiple Tab Isolation 🪟

**Objective**: Verify form state is tab-specific (sessionStorage behavior)

**Steps**:

1. Open YouTube video in **Tab 1**
2. Open sidepanel, fill in form
3. Wait 1 second
4. Open YouTube video in **Tab 2** (new tab)
5. Open sidepanel, verify form is empty
6. Fill in **different** data in Tab 2
7. Wait 1 second
8. Return to **Tab 1**
9. Refresh sidepanel
10. **Expected Result**:
    - Tab 1 shows Tab 1 data (restored)
    - Tab 2 shows Tab 2 data (restored independently)
    - Each tab has its own sessionStorage

**Pass Criteria**:

- ✅ Each tab maintains independent state
- ✅ No state leakage between tabs
- ✅ SessionStorage isolation working

---

### Test 11: Debounce Behavior ⏱️

**Objective**: Verify debounce prevents excessive saves

**Steps**:

1. Open browser DevTools → Console
2. Fill in Tags field: Type `j` (wait), `a` (wait), `v` (wait), `a` (wait)
3. Type quickly: `script` (all letters without pause)
4. Count "💾 Form state preserved" console logs
5. **Expected Result**:
   - **One** save per typing pause (debounced to 500ms)
   - Rapid typing (no pause) = one save at end
   - Console shows ~2-3 saves total (not 10+ saves)

**Pass Criteria**:

- ✅ Debounce working (500ms delay)
- ✅ No excessive saves during rapid typing
- ✅ Performance efficient

---

### Test 12: Memory Leak Check 🔍

**Objective**: Verify no memory leaks from event listeners

**Steps**:

1. Open sidepanel
2. Fill in form
3. Navigate to different tab (library, search)
4. Return to save tab
5. Repeat 10 times
6. Check DevTools → Memory → Take Heap Snapshot
7. Search for "yt-shelf-save-form-state"
8. **Expected Result**:
   - Only **one** sessionStorage entry
   - No orphaned event listeners
   - Memory usage stable

**Pass Criteria**:

- ✅ No memory leaks detected
- ✅ Event listeners properly cleaned up
- ✅ SessionStorage not growing indefinitely

---

## Performance Testing

### Debounce Timing Test

**Goal**: Verify 500ms debounce is user-friendly

**Method**:

1. Type in Tags field
2. Pause 500ms
3. Check console for "💾 Form state preserved"
4. Continue typing
5. Measure delay from last keystroke to save

**Expected**: ~500ms delay (not noticeable to user)

### SessionStorage Size Test

**Goal**: Verify form state size is reasonable

**Method**:

1. Fill all fields with maximum data:
   - Tags: 200 characters
   - Notes: 2000 characters
   - AI Guidance: 500 characters
2. Save to sessionStorage
3. Check size in DevTools

**Expected**: <5KB (sessionStorage limit is 5-10MB)

---

## Error Scenarios

### Test E1: SessionStorage Full

**Scenario**: SessionStorage quota exceeded

**Steps**:

1. Fill sessionStorage with dummy data (approach 5MB limit)
2. Fill in save form
3. Try to save state

**Expected**:

- Error caught and logged
- Form still functional
- User not impacted

### Test E2: Corrupted State Data

**Scenario**: Invalid JSON in sessionStorage

**Steps**:

1. Manually edit sessionStorage value to invalid JSON: `{invalid`
2. Refresh page

**Expected**:

- Error caught and logged
- Corrupted state cleared
- Form starts empty
- No crash

### Test E3: Missing SessionStorage API

**Scenario**: SessionStorage disabled (incognito + disabled)

**Steps**:

1. Try to use extension in private mode with storage disabled
2. Fill in form

**Expected**:

- Feature degrades gracefully
- Form still functional
- No persistent state (acceptable limitation)

---

## Regression Testing

After making any changes to form state preservation, re-run:

1. **Test 1**: Basic preservation (core functionality)
2. **Test 4**: Successful save clears state (critical path)
3. **Test 11**: Debounce behavior (performance)

---

## Browser Compatibility

Test in the following browsers:

- ✅ Chrome 90+ (primary target)
- ✅ Edge 90+ (Chromium-based, should work)
- ⚠️ Firefox (not supported - different extension API)
- ⚠️ Safari (not supported - different extension API)

---

## Known Limitations

1. **SessionStorage Scope**: State is per-tab, not global
2. **Expiration**: 24-hour limit (arbitrary, configurable)
3. **No Encryption**: Form data stored in plaintext (acceptable for local storage)
4. **Private Mode**: May not work if sessionStorage disabled
5. **Multi-Device**: No sync across devices (sessionStorage is local)

---

## Success Criteria Summary

✅ **All 12 test cases pass**  
✅ **No console errors**  
✅ **No memory leaks**  
✅ **Performance acceptable (<500ms debounce)**  
✅ **Error handling graceful**

---

## Reporting Issues

If any test fails:

1. **Note the test number** (e.g., "Test 3 failed")
2. **Describe the failure** (expected vs actual)
3. **Include console logs**
4. **Include browser version**
5. **Include steps to reproduce**

Example:

```
Test 4 FAILED: Successful Save Clears State
- Expected: State cleared after save
- Actual: State still in sessionStorage
- Console: No "🗑️ Form state cleared" log
- Browser: Chrome 120.0.6099.130
- Repro: Save video → check sessionStorage → key still exists
```

---

## Automated Testing (Future)

Consider adding automated tests for:

- Unit tests for `saveFormState()`, `restoreFormState()`, `clearFormState()`
- Integration tests with mock sessionStorage
- E2E tests with Puppeteer simulating user interactions

---

**Test Completed By**: _________________  
**Date**: _________________  
**Overall Result**: ✅ PASS / ❌ FAIL  
**Notes**: _______________________________________
