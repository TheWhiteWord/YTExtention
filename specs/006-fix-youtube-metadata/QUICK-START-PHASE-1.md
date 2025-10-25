# Quick Start Guide: Phase 1 Implementation

**Last Updated**: October 25, 2025  
**Prerequisites**: Phase 0 complete (100% validated on live YouTube)

---

## What Changed in 2025? 🚨

Before you start coding, understand the **CRITICAL YouTube architecture change**:

### OLD Method (Pre-2025) ❌
```javascript
// This NO LONGER WORKS
const data = window.ytInitialPlayerResponse;
```

### NEW Method (2025) ✅
```javascript
// Use this instead
const player = document.querySelector('#movie_player');
const data = player.getPlayerResponse(); // Returns OBJECT, not JSON string

// Type checking recommended
const parsed = typeof data === 'string' ? JSON.parse(data) : data;
```

**KEY DIFFERENCE**: The new method returns an **object**, not a JSON string. Don't use `JSON.parse()` on the result!

---

## Validated Extraction Pattern (2025)

Use this 4-level fallback hierarchy:

```javascript
/**
 * Extract YouTube metadata with 2025-compatible fallback chain
 * @returns {Object|null} Parsed player response data
 */
function extractPlayerResponse() {
  // METHOD 1: player.getPlayerResponse() (PRIMARY - 2025)
  try {
    const player = document.querySelector('#movie_player');
    if (player && typeof player.getPlayerResponse === 'function') {
      const response = player.getPlayerResponse();
      const data = typeof response === 'string' ? JSON.parse(response) : response;
      if (data?.videoDetails) return data;
    }
  } catch (e) {
    console.warn('Method 1 (player.getPlayerResponse) failed:', e.message);
  }

  // METHOD 2: window.ytplayer.config (FALLBACK 1)
  try {
    const ytplayer = window.ytplayer?.config?.args?.player_response;
    if (ytplayer) {
      const data = typeof ytplayer === 'string' ? JSON.parse(ytplayer) : ytplayer;
      if (data?.videoDetails) return data;
    }
  } catch (e) {
    console.warn('Method 2 (ytplayer.config) failed:', e.message);
  }

  // METHOD 3: window.ytInitialPlayerResponse (LEGACY - keep for older YouTube)
  try {
    if (window.ytInitialPlayerResponse?.videoDetails) {
      return window.ytInitialPlayerResponse;
    }
  } catch (e) {
    console.warn('Method 3 (ytInitialPlayerResponse) failed:', e.message);
  }

  // METHOD 4: Script tag parsing (FALLBACK 3)
  try {
    const scripts = document.querySelectorAll('script');
    for (const script of scripts) {
      const text = script.textContent;
      const match = text.match(/ytInitialPlayerResponse\s*=\s*({.+?});/);
      if (match) {
        const data = JSON.parse(match[1]);
        if (data?.videoDetails) return data;
      }
    }
  } catch (e) {
    console.warn('Method 4 (script parsing) failed:', e.message);
  }

  console.error('All extraction methods failed - no player data available');
  return null;
}
```

---

## Validated JSON Paths (11 Fields)

All paths tested on live YouTube production (2025-10-25):

### Priority 1 (Critical - Extract First)
```javascript
const p1 = {
  videoId: data.videoDetails?.videoId,           // "8Jw5Wa_8K0Y"
  title: data.videoDetails?.title,                // "35+ INSANE Ways To Use NotebookLM"
  channelTitle: data.videoDetails?.author,        // "Matt Wolfe"
  thumbnailUrl: data.videoDetails?.thumbnail?.thumbnails?.at(-1)?.url  // Highest res (last element)
};
```

**Performance**: < 1ms extraction time

### Priority 2 (Important - Extract Second)
```javascript
const p2 = {
  // ⚠️ USE THIS PATH - NOT shortDescription (truncated)
  description: data.microformat?.playerMicroformatRenderer?.description?.simpleText,  // Full description (1,191 chars)
  
  durationSeconds: parseInt(data.videoDetails?.lengthSeconds || '0', 10),  // 1650 (27:30)
  
  // ⚠️ NEW: Returns ISO 8601 timestamp, not YYYY-MM-DD
  publishedAt: data.microformat?.playerMicroformatRenderer?.publishDate,  // "2025-10-25T06:00:24-07:00"
  
  channelId: data.videoDetails?.channelId  // "UChpleBmo18P08aKCIgti38g"
};

// Extract date portion if needed
const dateOnly = p2.publishedAt?.split('T')[0];  // "2025-10-25"
```

**Performance**: < 50ms extraction time (including description)

### Priority 3 (Optional - Extract Last)
```javascript
const p3 = {
  tags: data.videoDetails?.keywords || [],                    // Array of 19 keywords
  category: data.microformat?.playerMicroformatRenderer?.category,  // "Science & Technology"
  viewCount: parseInt(data.videoDetails?.viewCount || '0', 10)     // 2628
};
```

**Performance**: < 10ms extraction time

---

## publishDate Format Change 🚨

**CRITICAL**: YouTube changed the publishDate format in 2025!

### What You'll Get
```javascript
// OLD (Pre-2025): "2025-10-25"
// NEW (2025):     "2025-10-25T06:00:24-07:00"
```

### Updated Validation
```javascript
// Accept both formats
const publishDateRegex = /^\d{4}-\d{2}-\d{2}(T|$)/;

// Extract date portion
function extractDate(publishedAt) {
  if (!publishedAt) return null;
  return publishedAt.split('T')[0];  // "2025-10-25"
}

// Example usage
const publishedAt = data.microformat?.playerMicroformatRenderer?.publishDate;
if (publishDateRegex.test(publishedAt)) {
  const date = extractDate(publishedAt);  // Store YYYY-MM-DD
  const full = publishedAt;               // Store full ISO 8601 if time needed
}
```

---

## Fallback Strategy (Meta Tags)

If player API fails, you can extract **4/11 fields** from meta tags:

```javascript
/**
 * Fallback extraction using meta tags
 * ⚠️ WARNING: Only use if player.getPlayerResponse() unavailable
 * ⚠️ LIMITATION: Provides 4/11 fields, description truncated to 160 chars
 */
function extractFromMetaTags() {
  return {
    // ✅ Reliable fallbacks
    videoId: new URLSearchParams(window.location.search).get('v'),  // Always works
    title: document.querySelector('meta[property="og:title"]')?.content,  // 100% match
    channelTitle: document.querySelector('ytd-channel-name a')?.textContent?.trim(),  // 100% match
    duration: document.querySelector('meta[itemprop="duration"]')?.content,  // ISO 8601 format
    
    // ❌ Unreliable/truncated fallbacks (DON'T USE unless absolutely necessary)
    description: document.querySelector('meta[property="og:description"]')?.content,  // ⚠️ TRUNCATED to 160 chars (86% data loss)
    thumbnailUrl: document.querySelector('meta[property="og:image"]')?.content,  // ⚠️ JPG format (not WebP)
    
    // ❌ Not available in fallbacks (SKIP these fields)
    channelId: null,    // Not in meta tags
    tags: [],           // Not in meta tags
    category: null,     // Not in meta tags
    viewCount: null     // Not in meta tags
  };
}
```

**Use Case**: Emergency fallback only. Mark data as "incomplete" when using meta tags.

---

## Performance Targets (All Validated ✅)

| Priority | Fields | Target | Actual | Status |
|----------|--------|--------|--------|--------|
| P1 | 4 fields | < 100ms | < 1ms | ✅ 100× faster |
| P2 | 4 fields | < 500ms | < 50ms | ✅ 10× faster |
| P3 | 3 fields | < 1000ms | < 10ms | ✅ 100× faster |
| **Total** | **11 fields** | **< 2000ms** | **< 60ms** | ✅ 33× faster |

**Takeaway**: Extraction is extremely fast. No need for complex optimization - just use the validated paths.

---

## Edge Cases to Handle

Based on live testing and research:

### 1. Live Streams
```javascript
// lengthSeconds = "0" during live broadcast
const duration = parseInt(data.videoDetails?.lengthSeconds || '0', 10);
if (duration === 0) {
  console.log('Live stream or premiere (no duration yet)');
}

// viewCount = current viewers during broadcast
const viewCount = parseInt(data.videoDetails?.viewCount || '0', 10);
```

### 2. YouTube Shorts
```javascript
// Duration < 60 seconds, may have minimal tags
const isShort = duration > 0 && duration < 60;
if (isShort) {
  console.log('YouTube Short detected');
}
```

### 3. Missing Optional Fields
```javascript
// Always provide defaults for optional fields
const tags = data.videoDetails?.keywords || [];
const category = data.microformat?.playerMicroformatRenderer?.category || 'Unknown';
const viewCount = parseInt(data.videoDetails?.viewCount || '0', 10);
```

### 4. Null/Undefined Checks
```javascript
// Use optional chaining and nullish coalescing
const description = data.microformat?.playerMicroformatRenderer?.description?.simpleText ?? '';
const channelId = data.videoDetails?.channelId ?? 'unknown';
```

---

## Console Test Scripts (Pre-Built)

Use these to validate extraction during development:

### Quick Test (Priority 1)
```bash
# Copy-paste into YouTube video page console
# File: tests/manual/console-priority1-test.js
```

### Full Test (All 11 Fields)
```bash
# Test Priority 1, 2, and 3 fields
# Files: console-priority1-test.js, console-priority2-test.js, console-priority3-test.js
```

### Fallback Test
```bash
# Validate meta tags when player API unavailable
# File: console-fallback-test.js
```

**All scripts updated and tested on live YouTube production (2025-10-25)**

---

## Common Pitfalls ⚠️

### 1. Using `window.ytInitialPlayerResponse` directly
```javascript
// ❌ DON'T DO THIS (doesn't exist in 2025)
const data = window.ytInitialPlayerResponse;

// ✅ DO THIS (use player.getPlayerResponse())
const player = document.querySelector('#movie_player');
const data = player.getPlayerResponse();
```

### 2. Using `shortDescription` instead of `description`
```javascript
// ❌ WRONG - This is truncated!
const description = data.videoDetails?.shortDescription;  // Truncated to ~150 chars

// ✅ CORRECT - Full description
const description = data.microformat?.playerMicroformatRenderer?.description?.simpleText;  // Full 1,191+ chars
```

### 3. Parsing already-parsed data
```javascript
// ❌ DON'T DO THIS (data is already an object)
const player = document.querySelector('#movie_player');
const data = player.getPlayerResponse();
const parsed = JSON.parse(data);  // ❌ Error: data is already object!

// ✅ DO THIS (check type first)
const data = player.getPlayerResponse();
const parsed = typeof data === 'string' ? JSON.parse(data) : data;
```

### 4. Old publishDate validation regex
```javascript
// ❌ OLD (rejects ISO 8601 format)
const isValid = /^\d{4}-\d{2}-\d{2}$/.test(publishDate);  // Fails for "2025-10-25T06:00:24-07:00"

// ✅ NEW (accepts both formats)
const isValid = /^\d{4}-\d{2}-\d{2}(T|$)/.test(publishDate);  // Works for both
```

---

## Phase 1 Task Checklist

Before you start coding, make sure you have:

- [ ] Read the 2025 architecture change notes above
- [ ] Understand the new extraction pattern (4-level fallback)
- [ ] Know which JSON paths to use (Priority 1, 2, 3)
- [ ] Understand publishDate format change (ISO 8601)
- [ ] Know fallback limitations (4/11 fields, 86% description loss)
- [ ] Have console test scripts ready for validation
- [ ] Reviewed edge cases (live streams, shorts, missing fields)

**Next Steps**: Start with contract tests (TDD) using validated JSON paths from above.

---

## Quick Reference Card

```javascript
// 2025 YouTube Metadata Extraction Cheat Sheet

// 1. Extract player data (PRIMARY METHOD)
const player = document.querySelector('#movie_player');
const data = player.getPlayerResponse();
const parsed = typeof data === 'string' ? JSON.parse(data) : data;

// 2. Priority 1 (< 1ms)
const videoId = parsed.videoDetails?.videoId;
const title = parsed.videoDetails?.title;
const channelTitle = parsed.videoDetails?.author;
const thumbnailUrl = parsed.videoDetails?.thumbnail?.thumbnails?.at(-1)?.url;

// 3. Priority 2 (< 50ms)
const description = parsed.microformat?.playerMicroformatRenderer?.description?.simpleText;  // FULL, not shortDescription
const durationSeconds = parseInt(parsed.videoDetails?.lengthSeconds || '0', 10);
const publishedAt = parsed.microformat?.playerMicroformatRenderer?.publishDate;  // ISO 8601
const channelId = parsed.videoDetails?.channelId;

// 4. Priority 3 (< 10ms)
const tags = parsed.videoDetails?.keywords || [];
const category = parsed.microformat?.playerMicroformatRenderer?.category;
const viewCount = parseInt(parsed.videoDetails?.viewCount || '0', 10);

// 5. Date extraction
const dateOnly = publishedAt?.split('T')[0];  // "2025-10-25"

// 6. Validation
const isValid = /^\d{4}-\d{2}-\d{2}(T|$)/.test(publishedAt);  // Accepts both formats
```

---

**Ready to code?** Start with Phase 1 Task 001: Create PerformanceLogger utility

**Need help?** Check `research.md` for detailed documentation or `phase-0-validation-summary.md` for live test results.
