# T019: Context-Aware Popup - Smart Intent Detection

## Summary

Redesigned popup to be context-aware and minimal, focused on quick video capture. Navigation moved to dropdown menu. Popup now intelligently detects user intent based on current page.

## Problem

Popup had become cluttered with navigation buttons and search functionality, losing focus on its primary purpose: quick video capture.

## Solution: Smart Context Detection

### Intent Detection Logic

**On YouTube Video Page:**
- Show quick save form
- User can quickly capture current video
- Access library via dropdown menu (⋮)

**Not on YouTube Video:**
- Auto-open sidepanel
- Show brief "Opening Library..." message
- Close popup automatically

### Rationale

User intent is clear from context:
- **On YouTube video** = wants to save that video
- **Not on YouTube** = wants to access library/features

## Changes Made

### popup.html

**Added Dropdown Menu in Header:**
```html
<div class="yt-shelf-dropdown">
  <button id="menu-btn">⋮</button>
  <div class="yt-shelf-dropdown-menu">
    <a id="nav-library">📚 Library</a>
    <a id="nav-collections">📁 Collections</a>
    <a id="nav-chat">💬 Chat</a>
    <a id="nav-settings">⚙️ Settings</a>
  </div>
</div>
```

**Removed:**
- Library view with 4 navigation buttons
- Quick search interface
- Search filters and results

**Added:**
- Simple "Opening Library..." view for non-YouTube pages
- CSS for dropdown menu

### popup.js

**New Methods:**

1. `checkIfYouTubeVideo()` - Detects if current page is YouTube video
   ```javascript
   // Checks URL for youtube.com/watch?v= or youtu.be/
   ```

2. `autoOpenSidepanel()` - Auto-opens sidepanel for non-YouTube pages
   ```javascript
   // Shows message, opens sidepanel, closes popup
   ```

**Updated Logic:**

`init()` method now:
1. Checks if on YouTube video page
2. If NOT → Auto-open sidepanel and exit
3. If YES → Show save form as before

**Removed:**
- `createNavigationHeader()` - No longer needed
- `setupNavigationEvents()` - Replaced by dropdown handlers
- `setupSearchInterface()` - Search moved to sidepanel
- All search-related methods (marked as _REMOVED)

## User Experience Flow

### Scenario 1: On YouTube Video

```
User clicks extension icon
   ↓
Popup shows save form
   ↓
User saves video quickly
   OR
User clicks ⋮ menu → Library/Collections/Chat/Settings
```

### Scenario 2: Not on YouTube

```
User clicks extension icon
   ↓
Popup shows "Opening Library..."
   ↓
Sidepanel opens automatically
   ↓
Popup closes
```

### Scenario 3: On YouTube, Want Library

```
User clicks extension icon
   ↓
Popup shows save form
   ↓
User clicks ⋮ menu button
   ↓
Dropdown shows navigation options
   ↓
User clicks Library/Collections/Chat/Settings
   ↓
Sidepanel opens to selected tab
```

## Benefits

### 1. Minimal & Focused
- Popup only shows what's needed
- No clutter, no confusion
- Fast video capture

### 2. Smart Intent Detection
- No manual navigation needed
- Extension "knows" what user wants
- Seamless experience

### 3. Always Accessible
- Library features via dropdown menu
- Works on any page
- Quick access without switching contexts

### 4. Clean Architecture
- Popup = Quick capture only
- Sidepanel = Full features
- Clear separation of concerns

## Technical Implementation

### URL Detection

```javascript
async checkIfYouTubeVideo() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url || '';
  return url.includes('youtube.com/watch?v=') || url.includes('youtu.be/');
}
```

### Dropdown Menu CSS

- Position: absolute, right-aligned
- Z-index: 1000 for proper layering
- Click outside to close
- Smooth transitions

### Message Protocol

Dropdown menu items send same message as before:
```javascript
chrome.runtime.sendMessage({
  kind: 'open-sidepanel-tab',
  payload: { tab: 'library' }
});
```

## Testing Checklist

- [x] On YouTube video → Shows save form
- [x] Not on YouTube → Auto-opens sidepanel
- [x] Dropdown menu toggles correctly
- [x] Dropdown items navigate to correct tabs
- [x] Clicking outside closes dropdown
- [x] No console errors
- [x] Popup closes after sidepanel opens
- [x] Save form still works on YouTube pages

## Files Modified

1. `popup.html` - Added dropdown, removed library view and search
2. `popup.js` - Added context detection, removed search functionality
3. (CSS inline in popup.html for dropdown styling)

## Comparison

### Before
- Popup showed navigation buttons OR save form
- Required manual selection
- Search functionality in popup
- Cluttered interface

### After
- Popup auto-detects intent
- Shows only what's needed
- Search in sidepanel (proper home)
- Clean, minimal interface

## Future Enhancements

Possible improvements:
- Remember last-used collection
- Quick tags autocomplete
- Keyboard shortcuts (Ctrl+S to save)
- Visual preview of video thumbnail

---

**Date**: 2025-10-13  
**Status**: ✅ Complete  
**Impact**: Major UX improvement - intelligent context detection, focused popup design
