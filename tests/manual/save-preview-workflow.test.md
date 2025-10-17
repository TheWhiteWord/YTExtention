# Manual Test Guide: Save Preview Workflow

**Feature**: Task 023 - Save Preview Workflow  
**Status**: Implementation Complete  
**Date**: 2025-10-17  
**Tester**: [Your Name]

## Overview

This test guide validates the save preview workflow implementation where users preview video metadata and AI-generated insights before finalizing the save. The preview modal allows inline editing, AI field regeneration with feedback, and final confirmation.

---

## Prerequisites

- [ ] Chrome Extension loaded and running
- [ ] Sidepanel.html accessible (open YouTube video, click extension icon)
- [ ] Valid YouTube video page open (e.g., https://youtube.com/watch?v=dQw4w9WgXcQ)
- [ ] Ollama running locally (for AI features, optional for basic preview)
- [ ] At least one collection created in the extension

---

## Test Scenarios

### 1. Basic Preview Workflow (No AI)

**Objective**: Verify preview opens and saves work without Ollama

**Steps**:
1. Open a YouTube video page
2. Open extension sidepanel (Save tab should be active)
3. Wait for video metadata to load (title, channel visible)
4. Fill in form fields:
   - Select a collection from dropdown
   - Add tags: "test, preview, manual"
   - Add notes: "Testing preview workflow"
5. Click "Save Video" button

**Expected Results**:
- [ ] Preview modal opens immediately (no long wait)
- [ ] Modal shows video metadata section (read-only):
  - Video thumbnail displayed
  - Video title displayed
  - Channel name displayed
  - Published date displayed
  - Video duration displayed
  - "Open on YouTube" link works
- [ ] Modal shows user inputs section:
  - Selected collection displayed
  - Tags field populated with entered tags
  - Notes field populated with entered notes
- [ ] Modal shows AI sections but with empty/placeholder content (Ollama offline)
- [ ] "Save" button is enabled
- [ ] Click "Save" button
- [ ] Success message shown in form status
- [ ] Library refreshes with new video
- [ ] Form clears after save

**Result**: PASS / FAIL  
**Notes**:

---

### 2. Preview with AI Insights (Ollama Online)

**Objective**: Verify AI insights generate and populate preview modal

**Prerequisites**:
- Ollama running locally (`ollama serve`)
- AI models available (summary:latest, qwen3:4B, etc.)

**Steps**:
1. Open a new YouTube video page
2. Open extension sidepanel (Save tab)
3. Wait for video metadata to load
4. Fill in minimal form fields:
   - Select a collection
5. Click "Save Video" button

**Expected Results**:
- [ ] Preview modal opens
- [ ] Loading overlay shown with message: "Generating AI insights..."
- [ ] After 2-10 seconds (depending on video length):
  - Loading overlay disappears
  - AI Summary field populated with generated summary
  - Category dropdown shows suggested category
  - Tags field shows AI-generated tags
  - Confidence badge shown (e.g., "85% confidence")
- [ ] "Save" button enabled
- [ ] Can click "Save" to finalize
- [ ] Video saved with AI insights

**Result**: PASS / FAIL  
**Notes**:

---

### 3. Preview Modal Cancel Behavior

**Objective**: Verify cancel preserves form state

**Steps**:
1. Open YouTube video page
2. Open sidepanel (Save tab)
3. Fill in form completely:
   - Collection: "Tutorials"
   - Tags: "javascript, react, hooks"
   - Notes: "Important for project"
   - AI Guidance: "Focus on beginner-friendly explanations"
4. Click "Save Video" button
5. Wait for preview modal to open
6. **DO NOT** click Save
7. Click "Cancel" button (or X button in header)

**Expected Results**:
- [ ] Modal closes
- [ ] Form fields still populated with original values:
  - Collection: "Tutorials"
  - Tags: "javascript, react, hooks"
  - Notes: "Important for project"
  - AI Guidance: "Focus on beginner-friendly explanations"
- [ ] No data loss
- [ ] Can click "Save Video" again to reopen preview

**Result**: PASS / FAIL  
**Notes**:

---

### 4. Inline Editing in Preview Modal

**Objective**: Verify fields can be edited in preview before save

**Prerequisites**:
- Ollama running for full feature test
- CategoryRepository and TagRepository available (or placeholders)

**Steps**:
1. Open YouTube video page
2. Open sidepanel and fill form
3. Click "Save Video" to open preview
4. Wait for AI insights to load
5. Edit AI Summary field:
   - Change text from "This video discusses..." to "Enhanced: This video teaches..."
6. Change category using dropdown
7. Add additional tags using tags dropdown
8. Modify personal notes field
9. Click "Save" button

**Expected Results**:
- [ ] All fields editable (summary textarea, category dropdown, tags dropdown, notes textarea)
- [ ] Changes tracked (unsaved changes indicator shown: "✏️ You have unsaved changes")
- [ ] Save button collects edited data
- [ ] Video saved with edited values (not original AI values)
- [ ] Modifications tracked in saved data (for future audit)

**Result**: PASS / FAIL  
**Notes**:

---

### 5. AI Field Regeneration with Feedback

**Objective**: Verify per-field regeneration with natural language feedback

**Prerequisites**:
- Ollama running
- Background handler for `regenerate-ai-field` implemented

**Steps**:
1. Open YouTube video page
2. Open sidepanel and click "Save Video"
3. Wait for preview to load with AI insights
4. Click "Regenerate" button next to AI Summary
5. Feedback section appears below summary
6. Enter feedback: "Make it shorter and focus on key concepts"
7. Click "Regenerate with Feedback" button
8. Wait for regeneration (loading indicator shown)
9. New summary appears in field

**Expected Results**:
- [ ] "Regenerate" button visible next to each AI field (summary, category, tags)
- [ ] Clicking "Regenerate" shows feedback textarea
- [ ] Feedback textarea accepts up to 2000 characters
- [ ] "Regenerate with Feedback" button triggers regeneration
- [ ] Loading indicator shown during regeneration (spinner + "Regenerating summary...")
- [ ] New value appears in field after regeneration completes
- [ ] Can regenerate multiple times with different feedback
- [ ] Regeneration history tracked

**Result**: PASS / FAIL  
**Notes**:

---

### 6. Validation Errors in Preview

**Objective**: Verify validation prevents preview with invalid data

**Steps**:
1. Open YouTube video page
2. Open sidepanel
3. **DO NOT** select a collection (leave dropdown empty)
4. Click "Save Video" button

**Expected Results**:
- [ ] Preview modal **does not** open
- [ ] Inline validation error shown below collection dropdown:
  - Red text with warning icon: "⚠️ Please select a collection"
  - Light red background with red left border
- [ ] Save button disabled with tooltip: "Cannot save: Please select a collection"
- [ ] Form status message shows: "Validation failed: Please select a collection"

**Result**: PASS / FAIL  
**Notes**:

---

### 7. Form State Persistence Through Preview

**Objective**: Verify form state preserved during preview navigation

**Steps**:
1. Open YouTube video page
2. Open sidepanel and fill form:
   - Collection: "Learn Later"
   - Tags: "ai, machine-learning, tutorial"
   - Notes: "Watch this for project research"
3. Click "Save Video" to open preview
4. Modal opens with data
5. Close browser tab or refresh page
6. Reopen sidepanel on same or different YouTube video

**Expected Results**:
- [ ] After reopening sidepanel:
  - Form fields restored from sessionStorage
  - Notification shown: "💾 Draft restored from [time] ago"
  - "Clear Draft" button visible in notification
- [ ] Can click "Clear Draft" to discard saved state
- [ ] Saved state expires after 24 hours (edge case, hard to test)

**Result**: PASS / FAIL  
**Notes**:

---

### 8. Loading States During Preview

**Objective**: Verify all loading indicators work correctly

**Steps**:
1. Open YouTube video with Ollama running
2. Open sidepanel and click "Save Video"
3. Observe loading states:
   - Initial: Modal opens, loading overlay shown
   - AI processing: Overlay message "Generating AI insights..."
   - Per-field: Click regenerate, field loading indicator shown
   - Final save: Click Save, button shows loading spinner
4. Wait for each state to complete

**Expected Results**:
- [ ] Modal loading overlay shown during AI generation
- [ ] Loading message clear and informative
- [ ] Per-field loading shows spinner + "Regenerating [field]..."
- [ ] Save button shows loading state (spinner + "Saving...")
- [ ] All loading states properly cleared on completion
- [ ] No hanging spinners or stuck loading states

**Result**: PASS / FAIL  
**Notes**:

---

### 9. Ollama Offline Warning in Preview

**Objective**: Verify graceful degradation when Ollama offline

**Prerequisites**:
- Ollama NOT running (stop with `ollama stop` or `killall ollama`)

**Steps**:
1. Open YouTube video page
2. Open sidepanel (AI status should show "AI Features: Ollama Not Connected")
3. Fill form with collection selected
4. Click "Save Video" button
5. Preview modal opens

**Expected Results**:
- [ ] Preview modal opens successfully (no crash)
- [ ] Warning banner shown: "⚠️ AI insights generation failed. You can still save without AI."
- [ ] AI Summary field empty or shows placeholder
- [ ] Category dropdown shows no suggestion
- [ ] Tags field empty
- [ ] Save button still enabled (non-blocking)
- [ ] Can save video without AI insights
- [ ] No JavaScript errors in console

**Result**: PASS / FAIL  
**Notes**:

---

### 10. Duplicate Video Warning

**Objective**: Verify duplicate detection in preview

**Prerequisites**:
- Video already saved in library

**Steps**:
1. Open YouTube video that's already in library
2. Open sidepanel (should detect existing entry)
3. Fill form (different collection or tags)
4. Click "Save Video" button

**Expected Results**:
- [ ] Preview modal opens
- [ ] Warning banner shown: "⚠️ This video is already saved."
- [ ] "View existing entry →" button shown
- [ ] Clicking button navigates to existing entry in library
- [ ] Can still save as duplicate if user wants (or implement prevention)

**Result**: PASS / FAIL  
**Notes**:

---

## Edge Cases & Error Scenarios

### 11. Rapid Save Clicks

**Steps**:
1. Open YouTube video
2. Fill form
3. Click "Save Video" button multiple times rapidly (5+ clicks)

**Expected**:
- [ ] Only one preview modal opens
- [ ] No duplicate saves
- [ ] Button disabled during processing

**Result**: PASS / FAIL

---

### 12. Preview Modal on Non-YouTube Page

**Steps**:
1. Navigate to non-YouTube page (e.g., google.com)
2. Open sidepanel
3. Observe Save tab

**Expected**:
- [ ] "Not on YouTube" message shown
- [ ] Save form hidden
- [ ] Save button not visible

**Result**: PASS / FAIL

---

### 13. Network Error During AI Generation

**Steps**:
1. Open YouTube video with Ollama running
2. Click "Save Video"
3. Immediately disconnect network or stop Ollama during AI generation

**Expected**:
- [ ] Error banner shown in modal
- [ ] Save button still enabled (non-blocking)
- [ ] Can save without AI insights

**Result**: PASS / FAIL

---

### 14. Very Long Video Title/Description

**Steps**:
1. Open YouTube video with extremely long title (100+ characters)
2. Open preview modal

**Expected**:
- [ ] Title wraps properly in modal
- [ ] No layout breaking
- [ ] Text overflow handled gracefully

**Result**: PASS / FAIL

---

### 15. Browser Refresh During Preview

**Steps**:
1. Open preview modal
2. Refresh browser tab
3. Reopen sidepanel

**Expected**:
- [ ] Form state restored from sessionStorage
- [ ] Can continue workflow without data loss

**Result**: PASS / FAIL

---

## Performance Validation

### 16. Preview Open Speed

**Objective**: Verify preview opens quickly

**Steps**:
1. Open YouTube video
2. Fill form
3. Click "Save Video"
4. Measure time from click to modal visible

**Expected**:
- [ ] Modal opens in < 200ms (instant feel)
- [ ] No noticeable lag

**Result**: PASS / FAIL  
**Time Measured**: _____ ms

---

### 17. AI Generation Speed

**Objective**: Verify AI processing completes reasonably

**Steps**:
1. Open preview with Ollama running
2. Measure time from modal open to AI insights complete

**Expected**:
- [ ] AI insights complete in < 10 seconds for typical video
- [ ] Loading overlay shown during entire process

**Result**: PASS / FAIL  
**Time Measured**: _____ seconds

---

## Accessibility & Keyboard Shortcuts

### 18. Keyboard Navigation

**Steps**:
1. Open preview modal
2. Press Tab key repeatedly
3. Observe focus movement
4. Press Escape key
5. Press Ctrl+Enter

**Expected**:
- [ ] Tab moves focus through all interactive elements
- [ ] Focus visible (outline or highlight)
- [ ] Focus trapped within modal (doesn't leak to background)
- [ ] Escape closes modal
- [ ] Ctrl+Enter triggers save

**Result**: PASS / FAIL

---

### 19. Screen Reader Compatibility

**Steps**:
1. Enable screen reader (NVDA on Windows, VoiceOver on Mac)
2. Open preview modal
3. Navigate with screen reader

**Expected**:
- [ ] Modal announced as "dialog"
- [ ] All sections have proper headings
- [ ] Form fields have labels
- [ ] Buttons have clear text

**Result**: PASS / FAIL

---

## Summary

**Total Tests**: 19  
**Passed**: ___  
**Failed**: ___  
**Blocked**: ___  
**Pass Rate**: ___%

### Critical Issues Found

1. [Issue description]
2. [Issue description]

### Non-Critical Issues Found

1. [Issue description]
2. [Issue description]

### Notes & Observations

[Additional notes, suggestions, or observations]

---

## Sign-Off

**Tester**: [Name]  
**Date**: [Date]  
**Status**: APPROVED / NEEDS FIXES

**Extension Readiness**: ✅ READY / ⚠️ NEEDS WORK / ❌ NOT READY
