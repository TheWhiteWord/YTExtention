# Data Model: YouTube Metadata Extraction

**Feature**: Fix YouTube Metadata Extraction Reliability  
**Date**: 2025-10-25

## Overview

This document defines the data structures for reliable YouTube metadata extraction with two-point video ID verification and priority-queue single-extraction architecture. All 10 fields are extracted during Save Form Display, with visible fields prioritized for responsive UI updates.

---

## Core Entities

### 1. VideoMetadata

**Purpose**: Represents complete metadata extracted from a YouTube video page

**Attributes**:
```javascript
{
  // Identity (Critical - must always be present)
  youtubeId: string,              // 11-char YouTube video ID (e.g., "dQw4w9WgXcQ")
  
  // Core Metadata (Critical - extraction fails if missing)
  title: string,                  // Video title (non-empty)
  channelTitle: string,           // Channel/author name (non-empty)
  channelId: string,              // YouTube channel ID (optional but recommended)
  thumbnailUrl: string,           // Thumbnail image URL (must contain youtubeId)
  
  // Content (Semi-critical - should extract if available)
  description: string,            // Full description text (may be empty string)
  publishedAt: string,            // ISO 8601 date (e.g., "2025-10-25T12:00:00Z")
  durationSeconds: number,        // Video length in seconds (0 for live streams)
  
  // Classification (Non-critical - AI can generate if missing)
  tags: string[],                 // Video tags/keywords (optional)
  category: string,               // Video category (optional)
  viewCount: number,              // View count at extraction time (optional)
  
  // Extraction Metadata (for debugging/validation)
  extractionMethod: string,       // "ytInitialPlayerResponse" | "microformat" | "metaTags" | "DOM"
  extractedAt: string,            // ISO 8601 timestamp of extraction
  canonicalUrl: string,           // Full YouTube URL (for reference)
  extractionPriority: number      // Highest priority field extracted (1=visible, 2=hidden, 3=background)
}
```

**Validation Rules**:
1. **Critical Fields**: `youtubeId`, `title`, `channelTitle`, `thumbnailUrl` MUST be non-empty
2. **Video ID Format**: Must match `/^[A-Za-z0-9_-]{11}$/`
3. **Thumbnail Validation**: URL MUST contain `youtubeId` (prevents wrong-video thumbnails)
4. **Description Source**: MUST come from JSON path `microformat.playerMicroformatRenderer.description.simpleText` (not DOM)
5. **Non-Critical Fields**: `tags`, `category`, `viewCount` may be null/undefined (AI can generate)

**Relationships**:
- VideoMetadata → ExtractionCache (many-to-one: cached metadata per video ID)
- VideoMetadata → ValidationCheckpoint (one-to-many: verified at multiple points)

**State Transitions**: None (immutable after extraction)

**Source Priority** (FR-014):
1. `ytInitialPlayerResponse` (window object or script tag)
2. `microformat` meta tags
3. HTML meta tags (`og:*`, `twitter:*`)
4. DOM selectors (fallback only)

---

### 2. ExtractionCache

**Purpose**: Temporary in-memory storage to prevent redundant extractions during single video view

**Attributes**:
```javascript
{
  cacheKey: string,               // Format: "{videoId}-transcript:{bool}-chapters:{bool}"
  videoId: string,                // YouTube video ID being cached
  metadata: VideoMetadata,        // Extracted metadata object (always complete)
  timestamp: number,              // Unix timestamp (ms) when cached
  extractionProgress: {
    visibleFieldsComplete: boolean,   // Priority 1 fields done (0-100ms)
    hiddenFieldsComplete: boolean,    // Priority 2 fields done (100-500ms)
    backgroundFieldsComplete: boolean // Priority 3 fields done (background)
  },
  extractionOptions: {
    includeTranscript: boolean,   // Was transcript included?
    includeChapters: boolean      // Were chapters included?
  }
}
```

**Validation Rules**:
1. **Stale Cache Detection**: Cache entry MUST verify `cached.youtubeId === currentVideoId` before use (FR-010 checkpoint 1)
2. **Age Limit**: Discard cache if `Date.now() - timestamp > 300000` (5 minutes)
3. **Options Match**: Cache hit requires exact match of extraction options (transcript, chapters flags)
4. **Progressive Availability**: UI can render with partial cache (Priority 1 complete) while Priority 2+3 load

**Lifecycle**:
1. **Create**: On first extraction for a video ID
2. **Read**: Before subsequent extractions (check video ID match + age)
3. **Update**: Never (cache entries are immutable)
4. **Delete**: When video ID changes OR when age > 5 minutes OR on manual clear

**Relationships**:
- ExtractionCache → VideoMetadata (one-to-one: stores one metadata instance)
- Owned by: YouTubeExtractor class (in-memory Map structure)

**Invalidation Triggers** (FR-006, FR-007, FR-009):
1. Video ID changes (detected via SPA navigation)
2. Cache age exceeds 5 minutes
3. Manual `clearCache()` call
4. Video ID mismatch detected during validation

---

### 3. ExtractionPriority

**Purpose**: Defines priority queue for progressive field extraction to optimize UI responsiveness

**Priority Levels**:

1. **Priority 1 - Visible Fields** (0-100ms target):
   - `youtubeId` - Video identity (critical)
   - `title` - Shown in form header
   - `channelTitle` - Shown in Save Form Display
   - `thumbnailUrl` - Shown in preview image
   - **UI Update**: Form header and thumbnail render immediately

2. **Priority 2 - Hidden Critical** (100-500ms target):
   - `description` - Full text (not initially visible)
   - `durationSeconds` - Video length metadata
   - `publishedAt` - Publication date
   - `channelId` - Channel reference
   - **UI Update**: Expandable description section becomes available

3. **Priority 3 - Background Non-Critical** (background, no blocking):
   - `tags` - Video keywords (AI can generate if missing)
   - `category` - Video category (AI can generate if missing)
   - `viewCount` - Statistics (optional)
   - **UI Update**: Stats section populates when complete

**Validation Rules**:
1. Priority 1 fields MUST complete before form becomes interactive
2. Priority 2 fields SHOULD complete before user likely scrolls to description
3. Priority 3 fields MAY complete in background (save doesn't wait)
4. Video ID verification occurs after Priority 1 extraction (Checkpoint 2)

**Relationships**:
- ExtractionPriority → VideoMetadata (defines field grouping)
- Used by: Extraction queue scheduler

**State Transitions**: Sequential priority completion (P1 → P2 → P3)

---

## Data Flow

### Single-Extraction with Priority Queue Flow

```
User navigates to YouTube video
  ↓
Content script detects URL change (SPA navigation)
  ↓
Debounce 500ms (wait for rapid navigation to settle)
  ↓
Check cache for "videoId-transcript:{bool}-chapters:{bool}"
  ↓
[CHECKPOINT 1: Post-Cache] Verify cached.youtubeId === currentVideoId
  ↓ (if cache hit + ID matches)
Return cached complete metadata, update UI immediately
  ↓ (if cache miss OR ID mismatch)
Start priority-queued extraction from ytInitialPlayerResponse:
  ↓
--- Priority 1: Visible Fields (0-100ms) ---
  Extract:
    - videoDetails.videoId
    - videoDetails.title
    - videoDetails.author
    - videoDetails.thumbnail.thumbnails[-1].url
  ↓
[CHECKPOINT 2: Mid-Extraction] Verify extracted.videoId === currentVideoId
  ↓ (if mismatch)
Abort extraction, return null
  ↓ (if match)
Update form UI immediately (title, channel, thumbnail visible)
  ↓
--- Priority 2: Hidden Critical (100-500ms) ---
  Extract:
    - microformat.playerMicroformatRenderer.description.simpleText
    - videoDetails.lengthSeconds
    - microformat.playerMicroformatRenderer.publishDate
    - videoDetails.channelId
  ↓
Update cache with Priority 1+2 complete
  ↓
--- Priority 3: Background Non-Critical (async) ---
  Extract:
    - videoDetails.keywords (tags)
    - microformat.playerMicroformatRenderer.category
    - videoDetails.viewCount
  ↓
Create complete VideoMetadata (all 10 fields)
  ↓
Cache with key "videoId-transcript:{bool}-chapters:{bool}"
  ↓
Form fully populated, save button ready
```

**Performance Targets**:
- Priority 1 complete: < 100ms (form becomes interactive)
- Priority 2 complete: < 500ms (description available)
- Priority 3 complete: < 1000ms (stats visible, non-blocking)
- Total perceived load time: ~100ms (user sees form immediately)

### Final Review Modal Confirmation Flow (Simplified)

```
User clicks "Save" button
  ↓
Validate extraction already complete (Priority 1+2 done)
  ↓ (if extraction still in progress)
Wait for Priority 2 completion (max 500ms)
  ↓ (if Priority 2 complete)
Validate critical fields exist:
  - title (non-empty)
  - videoId (valid format)
  - channelTitle (non-empty)
  - thumbnailUrl (contains videoId)
  ↓
Validate description source is JSON (method validation)
  ↓
Write to IndexedDB VideoEntryRepository (~50ms)
  ↓
Show success message
```

**Target**: < 100ms from save click to confirmation (extraction already done)

**Key Benefit**: User can navigate away immediately after save click - no Checkpoint 3 needed!

---

## Extraction Methods

### Method 1: ytInitialPlayerResponse (Primary)

**Input**: Current YouTube page DOM  
**Output**: VideoMetadata object

**Algorithm**:
```javascript
function extractFromInitialData(videoId) {
  // Try window object first (fastest)
  let data = window.ytInitialPlayerResponse;
  
  if (!data) {
    // Fallback: Parse from <script> tags
    const scripts = document.querySelectorAll('script');
    for (const script of scripts) {
      const match = script.textContent.match(/ytInitialPlayerResponse\s*=\s*({.+?});/);
      if (match) {
        data = JSON.parse(match[1]);
        break;
      }
    }
  }
  
  if (!data) return null;  // Method unavailable
  
  // [CHECKPOINT 2: Mid-Extraction]
  const currentVideoId = getVideoId();
  if (data.videoDetails.videoId !== currentVideoId) {
    console.warn('Video ID mismatch in ytInitialPlayerResponse');
    return null;  // Stale data
  }
  
  return {
    youtubeId: data.videoDetails.videoId,
    title: data.videoDetails.title,
    channelTitle: data.videoDetails.author,
    channelId: data.videoDetails.channelId,
    description: data.microformat?.playerMicroformatRenderer?.description?.simpleText || '',
    thumbnailUrl: data.videoDetails.thumbnail.thumbnails.slice(-1)[0].url,
    durationSeconds: parseInt(data.videoDetails.lengthSeconds) || 0,
    publishedAt: data.microformat?.playerMicroformatRenderer?.publishDate,
    tags: data.videoDetails.keywords || [],
    category: data.microformat?.playerMicroformatRenderer?.category,
    viewCount: parseInt(data.videoDetails.viewCount) || null,
    extractionMethod: 'ytInitialPlayerResponse',
    extractedAt: new Date().toISOString(),
    canonicalUrl: window.location.href
  };
}
```

**Error Handling**:
- If `window.ytInitialPlayerResponse` unavailable: Try script tag parsing
- If JSON parse fails: Log error, try next fallback method
- If video ID mismatch: Return null (triggers fallback or error)

---

### Method 2: Meta Tags (Fallback)

**Input**: HTML `<meta>` tags  
**Output**: Partial VideoMetadata object

**Algorithm**:
```javascript
function extractFromMetaTags(videoId) {
  const getMetaContent = (property) => {
    const meta = document.querySelector(`meta[property="${property}"]`) ||
                 document.querySelector(`meta[name="${property}"]`);
    return meta?.getAttribute('content');
  };
  
  return {
    youtubeId: videoId,  // From URL
    title: getMetaContent('og:title') || getMetaContent('twitter:title'),
    channelTitle: getMetaContent('og:site_name'),
    description: getMetaContent('og:description') || getMetaContent('twitter:description'),
    thumbnailUrl: getMetaContent('og:image') || getMetaContent('twitter:image'),
    publishedAt: getMetaContent('datePublished'),
    extractionMethod: 'metaTags',
    extractedAt: new Date().toISOString(),
    canonicalUrl: window.location.href
  };
}
```

**Limitations**:
- Meta tags often lack full description (truncated)
- No channel ID, tags, or category
- Thumbnail URL may not contain video ID (need validation)

---

### Method 3: DOM Selectors (Last Resort)

**Input**: YouTube page DOM elements  
**Output**: Minimal VideoMetadata object

**Warning**: DOM extraction is unreliable due to SPA navigation and UI changes. Use only as last resort.

**Algorithm**:
```javascript
function extractFromDOM(videoId) {
  const titleElement = document.querySelector('h1.ytd-watch-metadata yt-formatted-string');
  const channelElement = document.querySelector('ytd-channel-name a');
  const videoElement = document.querySelector('video');
  
  return {
    youtubeId: videoId,
    title: titleElement?.textContent?.trim() || 'Unknown Title',
    channelTitle: channelElement?.textContent?.trim() || 'Unknown Channel',
    thumbnailUrl: videoElement?.poster || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationSeconds: videoElement ? Math.floor(videoElement.duration) : 0,
    description: '',  // Don't extract from DOM - too polluted (FR-013)
    extractionMethod: 'DOM',
    extractedAt: new Date().toISOString(),
    canonicalUrl: window.location.href
  };
}
```

**Limitations**:
- Description extraction disabled (FR-013 - causes pollution)
- Subject to YouTube UI changes
- May capture stale data during SPA navigation
- Should trigger warning in logs (FR-016)

---

## Integration Points

### Content Script (content.js)

**Responsibilities**:
- Detect SPA navigation via MutationObserver
- Debounce video changes (500ms)
- Trigger minimal extraction for Save Form Display
- Clear cache on video ID change

**Key Methods**:
```javascript
class YouTubeWatcher {
  checkForVideo() {
    const videoId = getVideoIdFromURL();
    if (videoId !== this.videoId) {
      this.videoId = videoId;
      this.extractor.clearCache();  // Cache invalidation
      // Debounced extraction happens here
    }
  }
}
```

### Side Panel (sidepanel.js)

**Responsibilities**:
- Request single priority-queued extraction on form open
- Listen for progressive extraction updates (Priority 1 → 2 → 3)
- Validate metadata before save (cached data only)
- Show loading states for each priority tier

**Key Methods**:
```javascript
class SidePanelInterface {
  async loadCurrentVideo() {
    // Request complete extraction with priority queue
    const extractionStream = await chrome.tabs.sendMessage(tabId, {
      kind: 'extract-video-metadata',
      payload: { includeTranscript: true }
    });
    
    // [CHECKPOINT 1: Post-Cache implied in extraction]
    // [CHECKPOINT 2: Mid-Extraction after Priority 1]
    
    // Progressive UI updates as each priority completes
    extractionStream.onPriority1Complete = (visibleFields) => {
      this.updateFormHeader(visibleFields);  // Title, channel, thumbnail
      this.enableFormInteraction();  // User can start editing
    };
    
    extractionStream.onPriority2Complete = (allFields) => {
      this.updateFormDescription(allFields);  // Full description
      this.cacheMetadata(allFields);  // Save for instant save
    };
    
    extractionStream.onPriority3Complete = (allFields) => {
      this.updateFormStats(allFields);  // Tags, category, views
    };
  }
  
  async handleSaveClick() {
    // Validate cached metadata exists (extraction already done)
    if (!this.cachedMetadata) {
      this.showError('Extraction not complete. Please wait.');
      return;
    }
    
    // Validate critical fields (no video ID check needed - extraction was recent)
    if (!this.validateCriticalFields(this.cachedMetadata)) {
      this.showError('Missing required metadata.');
      return;
    }
    
    // Save immediately (~50ms)
    await this.videoEntryRepository.save(this.cachedMetadata);
    this.showSuccess('Video saved!');
  }
}
```

### YouTubeExtractor (content-scripts/YouTubeExtractor.js)

**Responsibilities**:
- Implement all three extraction methods
- Manage ExtractionCache
- Perform mid-extraction checkpoint validation
- Log extraction method used (FR-016)

**Cache Structure**:
```javascript
class YouTubeExtractor {
  constructor() {
    this.extractionCache = new Map();  // Key: cacheKey, Value: { videoId, metadata, timestamp, progress }
    this.currentVideoId = null;
  }
  
  async extractVideoMetadata(options = {}) {
    const cacheKey = this.buildCacheKey(videoId, options);
    
    // [CHECKPOINT 1: Post-Cache]
    if (this.extractionCache.has(cacheKey)) {
      const cached = this.extractionCache.get(cacheKey);
      if (cached.videoId === videoId && Date.now() - cached.timestamp < 300000) {
        return cached.metadata;  // Cache hit - all priorities complete
      } else {
        this.extractionCache.delete(cacheKey);  // Stale cache
      }
    }
    
    // Priority-queued extraction (single pass through ytInitialPlayerResponse)
    const extractionStream = this.createExtractionStream(videoId);
    
    // Priority 1: Extract visible fields (0-100ms)
    const visibleFields = await extractionStream.extractPriority1();
    this.notifyUI('priority1Complete', visibleFields);
    
    // Priority 2: Extract hidden critical (100-500ms)
    const hiddenFields = await extractionStream.extractPriority2();
    this.notifyUI('priority2Complete', { ...visibleFields, ...hiddenFields });
    
    // Priority 3: Extract background (async, non-blocking)
    extractionStream.extractPriority3().then(backgroundFields => {
      const completeMetadata = { ...visibleFields, ...hiddenFields, ...backgroundFields };
      this.cacheResult(cacheKey, videoId, completeMetadata);
      this.notifyUI('priority3Complete', completeMetadata);
    });
    
    // Return Priority 1+2 immediately (Priority 3 completes in background)
    return { ...visibleFields, ...hiddenFields };
  }
}
```

---

## Performance Considerations

**Extraction Time Targets**:
- Minimal extraction (3 fields): < 100-300ms (95th percentile)
- Full extraction (10 fields): < 1-2 seconds (acceptable for save commit)
- Cache lookup: < 10ms (in-memory Map)

**Optimization Strategies**:
1. Parse JSON once, extract all needed fields in single traversal
2. Use window.ytInitialPlayerResponse (fastest) before script tag parsing
3. Cache minimal extraction results, reuse for full extraction
4. Debounce SPA navigation (500ms) to avoid wasted work
5. Lazy evaluation: Only extract fields requested in `options`

**Memory Usage**:
- Cache size: ~5 KB per cached video (JSON size)
- Max cached videos: Unlimited (cleared on navigation)
- Typical usage: 1-3 cached entries (current video + recently viewed)

---

## Testing Strategy

**Contract Tests** (validate extraction methods):
1. Test ytInitialPlayerResponse extraction with real YouTube JSON samples
2. Test meta tag extraction with sample HTML
3. Test DOM extraction (verify description NOT extracted per FR-013)
4. Test video ID mismatch detection at each checkpoint

**Integration Tests** (validate full flow):
1. Test SPA navigation cache invalidation
2. Test rapid navigation with debouncing (Scenario 4)
3. Test save commit with video ID mismatch (Scenario 7)
4. Test minimal → full extraction upgrade path

**Performance Tests**:
1. Measure extraction time (target < 100-300ms)
2. Test cache hit performance (< 10ms)
3. Test debounce effectiveness (no duplicate extractions)

---

## Migration Notes

**Existing Code Changes Required**:

1. **content-scripts/YouTubeExtractor.js**:
   - Implement priority queue extraction (P1 → P2 → P3)
   - Add progressive field extraction with callbacks
   - Implement two-checkpoint validation (post-cache, mid-extraction)
   - Fix description source (use microformat, not DOM)
   - Add per-priority extraction time logging

2. **content.js**:
   - Add 500ms debounce to navigation detection
   - Clear cache on video ID change
   - Implement MutationObserver for SPA navigation
   - Forward extraction progress events to side panel

3. **sidepanel.js**:
   - Implement progressive UI updates (Priority 1 → 2 → 3)
   - Cache complete metadata after Priority 2 for instant save
   - Remove pre-save checkpoint (extraction already done)
   - Show priority-specific loading states (header → description → stats)

4. **models/VideoEntryRepository.js**:
   - No schema changes needed (VideoMetadata fields already exist)
   - Add validation for critical fields before save

---

## Summary

This data model provides:
- **Reliability**: Two-point video ID verification prevents wrong-video data (Checkpoints 1 & 2)
- **Performance**: Priority-queued extraction optimizes for responsiveness (< 100ms visible fields)
- **UX Excellence**: Instant saves (~50ms) - extraction already complete during preview
- **Simplicity**: Single extraction pass eliminates video-change-during-save edge cases
- **Maintainability**: Clear priority separation (visible → hidden → background)
- **Debuggability**: Per-priority extraction time logging
- **Correctness**: Method validation ensures proper JSON paths used (not DOM)

All entities align with functional requirements FR-001 through FR-024 (especially FR-024: extract during preview) and constitutional principles P1-P5.
