# Extraction Method Contract

**Feature**: Fix YouTube Metadata Extraction Reliability  
**Component**: YouTubeExtractor  
**Contract Version**: 1.0.0

---

## Purpose

Defines the input/output contracts for priority-queued metadata extraction to ensure:
1. Consistent return structure across all extraction methods
2. Video ID verification at checkpoint 2 (mid-extraction) after Priority 1
3. Progressive field availability (visible → hidden → background)
4. Testable extraction method interfaces with performance targets per priority

---

## Extraction Method Interface

### Contract

```javascript
/**
 * Extracts video metadata from YouTube page using specified method
 * 
 * @param {string} videoId - Expected YouTube video ID (11 chars)
 * @param {ExtractionOptions} options - Extraction configuration
 * @returns {Promise<VideoMetadata | null>} Extracted metadata or null if method fails
 * @throws Never throws - returns null on error
 */
async function extractVideoMetadata(videoId, options = {}) { }
```

### ExtractionOptions Schema

```javascript
{
  includeTranscript: boolean,   // If true, extract transcript data (future)
  includeChapters: boolean,     // If true, extract chapter timestamps (future)
  method: string | null,        // Force specific method: "ytInitialPlayerResponse" | "metaTags" | "DOM" | null (auto-fallback)
  onPriority1Complete: function,  // Callback when visible fields ready
  onPriority2Complete: function,  // Callback when hidden critical fields ready
  onPriority3Complete: function   // Callback when background fields ready
}
```

**Default Values**:
- `includeTranscript`: false
- `includeChapters`: false
- `method`: null (try all methods in priority order)
- Callbacks: null (synchronous extraction if not provided)

---

## VideoMetadata Output Schema

### Complete Extraction (all priorities)

```javascript
{
  // Priority 1: Visible Fields (0-100ms target)
  youtubeId: string,              // MUST match input videoId (checkpoint 2)
  title: string,                  // Non-empty string
  channelTitle: string,           // Non-empty string
  thumbnailUrl: string,           // Must contain youtubeId
  
  // Priority 2: Hidden Critical (100-500ms target)
  description: string,            // Full description text (may be empty string, never truncated)
  publishedAt: string,            // ISO 8601 date (e.g., "2025-10-25T12:00:00Z")
  durationSeconds: number,        // Video length in seconds (0 for live streams)
  channelId: string,              // YouTube channel ID (optional but recommended)
  
  // Priority 3: Background Non-Critical (async, may be null)
  tags: string[] | null,          // Video tags/keywords (null if unavailable)
  category: string | null,        // Video category (null if unavailable)
  viewCount: number | null,       // View count at extraction time (null if unavailable)
  
  // Metadata
  extractionMethod: string,       // "ytInitialPlayerResponse" | "metaTags" | "DOM"
  extractedAt: string,            // ISO 8601 timestamp
  canonicalUrl: string,           // Full YouTube URL
  extractionPriority: number      // Highest priority completed (1, 2, or 3)
}
```

### Priority 1 Validation (Form Becomes Interactive)

- `youtubeId` MUST match input parameter (checkpoint 2)
- `title` MUST be non-empty string (not null/undefined/"")
- `channelTitle` MUST be non-empty string
- `thumbnailUrl` MUST be valid URL and contain `youtubeId` substring
- **UI Impact**: Form header renders, user can start editing

### Priority 2 Validation (Form Fully Functional)

- All Priority 1 validations apply
- `description` MUST come from JSON path `microformat.playerMicroformatRenderer.description.simpleText` (not DOM)
- `description` CAN be empty string ("") but never null/undefined
- `publishedAt` MUST be ISO 8601 if present
- `durationSeconds` MUST be >= 0
- **UI Impact**: Description section available, save button ready

### Priority 3 Validation (Nice-to-Have)

- All Priority 1+2 validations apply
- `tags`, `category`, `viewCount` MAY be null (non-critical)
- **UI Impact**: Stats section populates (non-blocking for save)

---

## Extraction Method Contracts

### Method 1: ytInitialPlayerResponse (Primary)

#### Input
- `videoId`: string (11 chars)
- `options`: ExtractionOptions

#### Processing Steps
1. Attempt to read `window.ytInitialPlayerResponse` (fastest)
2. If unavailable, parse from `<script>` tags matching `/ytInitialPlayerResponse\s*=\s*({.+?});/`
3. If unavailable, return `null` (method not applicable)
4. **[Priority 1: 0-100ms]** Extract visible fields (youtubeId, title, channelTitle, thumbnailUrl)
5. **[CHECKPOINT 2]** Verify `data.videoDetails.videoId === videoId` parameter
6. If mismatch: Return `null` (stale data detected)
7. Invoke `onPriority1Complete` callback if provided
8. **[Priority 2: 100-500ms]** Extract hidden critical fields (description, duration, publishedAt, channelId)
9. Invoke `onPriority2Complete` callback if provided
10. **[Priority 3: Background]** Extract non-critical fields asynchronously (tags, category, viewCount)
11. Invoke `onPriority3Complete` callback when complete
12. Return complete `VideoMetadata` object (Priority 3 may still be pending)

#### JSON Path Mapping

| Field | JSON Path | Fallback |
|-------|-----------|----------|
| youtubeId | `videoDetails.videoId` | (required) |
| title | `videoDetails.title` | (required) |
| channelTitle | `videoDetails.author` | (required) |
| channelId | `videoDetails.channelId` | null |
| thumbnailUrl | `videoDetails.thumbnail.thumbnails[-1].url` | (required) |
| description | `microformat.playerMicroformatRenderer.description.simpleText` | "" (empty string) |
| durationSeconds | `videoDetails.lengthSeconds` (int) | 0 |
| publishedAt | `microformat.playerMicroformatRenderer.publishDate` | null |
| tags | `videoDetails.keywords` | null |
| category | `microformat.playerMicroformatRenderer.category` | null |
| viewCount | `videoDetails.viewCount` (int) | null |

**Critical Paths** (must exist or extraction fails):
- `videoDetails.videoId`
- `videoDetails.title`
- `videoDetails.author`
- `videoDetails.thumbnail.thumbnails`

**Non-Critical Paths** (may be missing):
- `microformat.playerMicroformatRenderer.description.simpleText` → ""
- `microformat.playerMicroformatRenderer.publishDate` → null
- `videoDetails.keywords` → null
- `microformat.playerMicroformatRenderer.category` → null
- `videoDetails.viewCount` → null

#### Output
- `VideoMetadata` object with `extractionMethod: "ytInitialPlayerResponse"`
- OR `null` if method unavailable or video ID mismatch

#### Error Handling
- JSON parse error → return `null` (try next method)
- Missing critical path → return `null` (incomplete data)
- Video ID mismatch → return `null` (stale data)
- Invalid thumbnail URL → return `null` (corrupt data)

---

### Method 2: Meta Tags (Fallback)

#### Input
- `videoId`: string (11 chars)
- `options`: ExtractionOptions

#### Processing Steps
1. Query `<meta property="og:*">` and `<meta name="twitter:*">` tags
2. Extract available fields (many will be null)
3. Construct partial `VideoMetadata` object
4. **NO CHECKPOINT 2** (meta tags don't contain video ID to verify against)
5. Return partial metadata with `extractionMethod: "metaTags"`

#### Meta Tag Mapping

| Field | Meta Property | Fallback |
|-------|---------------|----------|
| youtubeId | (from URL param) | (required) |
| title | `og:title` or `twitter:title` | "Unknown Title" |
| channelTitle | `og:site_name` | "Unknown Channel" |
| channelId | (unavailable) | null |
| thumbnailUrl | `og:image` or `twitter:image` | `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` |
| description | `og:description` or `twitter:description` | "" |
| durationSeconds | (unavailable) | 0 |
| publishedAt | `datePublished` | null |
| tags | (unavailable) | null |
| category | (unavailable) | null |
| viewCount | (unavailable) | null |

**Limitations**:
- No channel ID available
- Description often truncated by YouTube
- No tags, category, or view count
- Cannot verify thumbnail URL contains video ID (validation deferred to caller)

#### Output
- Partial `VideoMetadata` object with `extractionMethod: "metaTags"`
- Many fields will be null (non-critical fields)

#### Error Handling
- Missing meta tags → Use fallback values (never return null)

---

### Method 3: DOM Selectors (Last Resort)

#### Input
- `videoId`: string (11 chars)
- `options`: ExtractionOptions

#### Processing Steps
1. Query DOM for visible elements (title, channel name, video element)
2. Extract minimal fields only (no description per FR-013)
3. **Warning**: Log "DOM extraction used - unreliable method" (FR-016)
4. Return minimal metadata with `extractionMethod: "DOM"`

#### DOM Selector Mapping

| Field | DOM Selector | Fallback |
|-------|--------------|----------|
| youtubeId | (from URL param) | (required) |
| title | `h1.ytd-watch-metadata yt-formatted-string` | "Unknown Title" |
| channelTitle | `ytd-channel-name a` | "Unknown Channel" |
| channelId | (unavailable) | null |
| thumbnailUrl | `video` element `.poster` | `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` |
| description | ❌ NOT EXTRACTED (FR-013) | "" |
| durationSeconds | `video` element `.duration` | 0 |
| publishedAt | (unavailable) | null |
| tags | (unavailable) | null |
| category | (unavailable) | null |
| viewCount | (unavailable) | null |

**Critical Rule**: Description MUST NOT be extracted from DOM (FR-013 - causes pollution from comments/UI text)

#### Output
- Minimal `VideoMetadata` object with `extractionMethod: "DOM"`
- Most fields will be null or default values

#### Error Handling
- Missing DOM elements → Use fallback values (never return null)
- Log warning that DOM extraction is unreliable

---

## Fallback Priority Chain

### Default Behavior (options.method = null)

```javascript
async function extractVideoMetadata(videoId, options = {}) {
  // Try methods in priority order (all extract complete 10 fields)
  let metadata = await extractFromYtInitialPlayerResponse(videoId, options);
  if (metadata) return metadata;  // All priorities complete
  
  metadata = await extractFromMetaTags(videoId, options);
  if (metadata) return metadata;  // Partial fields (missing Priority 3)
  
  metadata = await extractFromDOM(videoId, options);
  if (metadata) return metadata;  // Minimal fields only
  
  return null;  // All methods failed
}
```

### Forced Method (options.method = "ytInitialPlayerResponse")

```javascript
async function extractVideoMetadata(videoId, options = { method: "ytInitialPlayerResponse" }) {
  // Only try specified method, no fallbacks
  return await extractFromYtInitialPlayerResponse(videoId, options);
}
```

### Contract Guarantees

1. If ytInitialPlayerResponse succeeds, returns complete 10-field `VideoMetadata` (all priorities)
2. If metaTags succeeds, returns partial `VideoMetadata` (Priority 1+2 only, Priority 3 fields null)
3. If DOM succeeds, returns minimal `VideoMetadata` (Priority 1 only)
4. If ALL methods fail, returns `null`
5. Priority 1 fields (visible) always present if any method succeeds
6. Save can proceed after Priority 2 completes (Priority 3 optional)

---

## Cache Contract

### Cache Key Format

```
"{videoId}-transcript:{bool}-chapters:{bool}"
```

**Examples**:
- `"dQw4w9WgXcQ-transcript:false-chapters:false"` (standard extraction)
- `"dQw4w9WgXcQ-transcript:true-chapters:true"` (with transcript + chapters)

### Cache Entry Schema

```javascript
{
  cacheKey: string,               // Composite key
  videoId: string,                // YouTube video ID
  metadata: VideoMetadata,        // Complete extraction result (all 10 fields)
  timestamp: number,              // Unix timestamp (ms) when cached
  extractionProgress: {
    visibleFieldsComplete: boolean,   // Priority 1 done
    hiddenFieldsComplete: boolean,    // Priority 2 done
    backgroundFieldsComplete: boolean // Priority 3 done
  },
  extractionOptions: {
    includeTranscript: boolean,
    includeChapters: boolean
  }
}
```

### Cache Validation (Checkpoint 1)

**Before using cached data**:
```javascript
function getCachedMetadata(cacheKey, currentVideoId) {
  const cached = this.extractionCache.get(cacheKey);
  
  if (!cached) return null;  // Cache miss
  
  // [CHECKPOINT 1: Post-Cache]
  if (cached.videoId !== currentVideoId) {
    // Video ID mismatch - stale cache
    this.extractionCache.delete(cacheKey);
    return null;
  }
  
  // Check age (5 minutes max)
  if (Date.now() - cached.timestamp > 300000) {
    this.extractionCache.delete(cacheKey);
    return null;  // Stale by age
  }
  
  return cached.metadata;  // Valid cache hit
}
```

### Cache Invalidation Triggers

1. Video ID changes (navigation to different video)
2. Cache age exceeds 5 minutes (300,000 ms)
3. Video ID mismatch detected during validation
4. Manual `clearCache()` call

---

## Checkpoint Validation Contract

### Checkpoint 1: Post-Cache

**When**: After retrieving cached data, before using it  
**Verify**: `cached.videoId === currentVideoId`  
**On Pass**: Return cached metadata  
**On Fail**: Delete cache entry, proceed with fresh extraction  
**Error Handling**: Silent (no user-facing error)

```javascript
// [CHECKPOINT 1: Post-Cache]
const cached = this.extractionCache.get(cacheKey);
if (cached && cached.videoId !== currentVideoId) {
  this.extractionCache.delete(cacheKey);
  // Continue to extraction (no error shown)
}
```

---

### Checkpoint 2: Mid-Extraction

**When**: After extracting from ytInitialPlayerResponse, before processing fields  
**Verify**: `extracted.videoDetails.videoId === currentVideoId`  
**On Pass**: Continue extraction  
**On Fail**: Return null, log warning  
**Error Handling**: Silent (triggers fallback to next method)

```javascript
// [CHECKPOINT 2: Mid-Extraction]
const data = window.ytInitialPlayerResponse;
if (data.videoDetails.videoId !== currentVideoId) {
  console.warn('Video ID mismatch in ytInitialPlayerResponse - SPA navigation detected');
  return null;  // This method fails, try next
}
```

---

## Performance Contract

### Extraction Time Targets

| Operation | Target | Measurement |
|-----------|--------|-------------|
| Priority 1 extraction (visible fields) | < 100ms | 95th percentile |
| Priority 2 extraction (hidden critical) | < 500ms cumulative | 95th percentile |
| Priority 3 extraction (background) | < 1000ms cumulative | 95th percentile |
| Fallback to metaTags (Priority 1+2) | < 300ms | 95th percentile |
| Fallback to DOM (Priority 1 only) | < 400ms | 95th percentile |
| Cache lookup | < 10ms | 95th percentile |
| Save operation (data already extracted) | < 100ms | 95th percentile |

### Logging Contract

**Performance Metrics** (FR-015):
```javascript
console.log('Priority 1 extraction completed', {
  videoId,
  method: metadata.extractionMethod,
  priority: 1,
  duration: Date.now() - startTime,  // Milliseconds
  fieldsExtracted: ['youtubeId', 'title', 'channelTitle', 'thumbnailUrl']
});

console.log('Priority 2 extraction completed', {
  videoId,
  priority: 2,
  cumulativeDuration: Date.now() - startTime,
  fieldsExtracted: ['description', 'durationSeconds', 'publishedAt', 'channelId']
});

console.log('Priority 3 extraction completed', {
  videoId,
  priority: 3,
  totalDuration: Date.now() - startTime,
  fieldsExtracted: ['tags', 'category', 'viewCount'],
  cached: true
});
```

**Method Usage** (FR-016):
```javascript
if (metadata.extractionMethod === 'DOM') {
  console.warn('DOM extraction used - unreliable method. ytInitialPlayerResponse unavailable.');
}
```

---

## Error States

### Extraction Failed (all methods failed)

**Return**: `null`  
**User Impact**: Form preview shows "Loading..." indefinitely  
**Recovery**: Auto-retry after 2 seconds (FR-022 - preview phase)

```javascript
if (!metadata) {
  // All extraction methods failed
  setTimeout(() => this.retryExtraction(), 2000);
}
```

---

### Video ID Mismatch (checkpoint 2)

**Return**: `null` (this method fails, try next)  
**User Impact**: Transparent (fallback to next method)  
**Recovery**: Automatic (next method in priority chain)

```javascript
// Checkpoint 2 fails in ytInitialPlayerResponse
metadata = await extractFromYtInitialPlayerResponse(videoId, options);  // Returns null
metadata = await extractFromMetaTags(videoId, options);  // Auto-fallback
```

---

### Stale Cache (checkpoint 1)

**Return**: Cache deleted, fresh extraction triggered  
**User Impact**: Transparent (slightly slower but correct)  
**Recovery**: Automatic (fresh extraction proceeds)

```javascript
// Checkpoint 1 fails
if (cached.videoId !== currentVideoId) {
  this.extractionCache.delete(cacheKey);
  // Continue to extraction
}
```

---

## Test Scenarios

### Contract Test 1: ytInitialPlayerResponse Success (Complete Extraction)
**Given**: `window.ytInitialPlayerResponse` exists with all critical fields  
**When**: `extractVideoMetadata(videoId, { onPriority1Complete, onPriority2Complete })`  
**Then**: Returns complete `VideoMetadata` with all 10 fields  
**Verify**: 
- Priority 1 callback invoked at ~50-100ms with 4 visible fields
- Priority 2 callback invoked at ~300-500ms with 8 total fields
- `extractionMethod: "ytInitialPlayerResponse"`
- `extractionPriority: 3` (all priorities complete)

### Contract Test 2: Video ID Mismatch (Checkpoint 2)
**Given**: `window.ytInitialPlayerResponse.videoDetails.videoId !== videoId`  
**When**: `extractVideoMetadata(videoId)`  
**Then**: Returns `null` (this method fails)  
**Verify**: Fallback to metaTags or DOM triggered, no callbacks invoked

### Contract Test 3: Progressive Extraction Callbacks
**Given**: `window.ytInitialPlayerResponse` exists  
**When**: `extractVideoMetadata(videoId, { onPriority1Complete, onPriority2Complete, onPriority3Complete })`  
**Then**: Callbacks invoked in order: P1 → P2 → P3  
**Verify**: 
- P1 callback receives 4 fields (youtubeId, title, channelTitle, thumbnailUrl)
- P2 callback receives 8 fields (P1 + description, duration, publishedAt, channelId)
- P3 callback receives 10 fields (P2 + tags, category, viewCount)
- Time between P1 and P2 callbacks < 500ms

### Contract Test 4: Cache Hit (Checkpoint 1 Pass)
**Given**: Valid cache entry with matching video ID and all priorities complete  
**When**: `extractVideoMetadata(videoId)` (second call)  
**Then**: Returns complete cached metadata without re-extraction  
**Verify**: Extraction time < 10ms (cache lookup), no callbacks invoked

### Contract Test 5: Stale Cache (Checkpoint 1 Fail)
**Given**: Cache entry exists with different video ID  
**When**: `extractVideoMetadata(newVideoId)`  
**Then**: Cache deleted, fresh extraction proceeds  
**Verify**: Returned metadata has `youtubeId === newVideoId`, callbacks invoked for new extraction

### Contract Test 6: Description Source Validation
**Given**: `window.ytInitialPlayerResponse` exists  
**When**: `extractVideoMetadata(videoId)` completes Priority 2  
**Then**: Description comes from `microformat.playerMicroformatRenderer.description.simpleText`  
**Verify**: NOT from DOM selectors (method validation), P2 callback receives full description

### Contract Test 7: DOM Extraction Fallback (Priority 1 Only)
**Given**: `window.ytInitialPlayerResponse` unavailable, meta tags unavailable  
**When**: `extractVideoMetadata(videoId)`  
**Then**: Returns `VideoMetadata` with `extractionMethod: "DOM"`  
**Verify**: 
- Priority 1 fields present (title, videoId, channelTitle, thumbnailUrl)
- Priority 2+3 fields are null or empty
- Description is empty string ("")
- Warning logged
- `extractionPriority: 1`

### Contract Test 8: Performance Target (Priority 1)
**Given**: `window.ytInitialPlayerResponse` exists  
**When**: `extractVideoMetadata(videoId, { onPriority1Complete })` (100 iterations)  
**Then**: 95th percentile P1 callback time < 100ms  
**Verify**: Log extraction duration for each iteration

### Contract Test 9: Save During Extraction (Priority 2 Incomplete)
**Given**: Extraction started, Priority 1 complete, Priority 2 still in progress  
**When**: User clicks save button  
**Then**: Save waits for Priority 2 to complete (max 500ms)  
**Verify**: Save succeeds with Priority 1+2 fields, Priority 3 may still be pending

---

## Summary

This contract ensures:
1. ✅ Consistent VideoMetadata structure across all methods (always 10 fields)
2. ✅ Two-point video ID verification (checkpoints 1 & 2 - no Checkpoint 3 needed)
3. ✅ Clear fallback behavior (ytInitialPlayerResponse → metaTags → DOM)
4. ✅ Priority-based extraction (visible < 100ms, hidden < 500ms, background < 1000ms)
5. ✅ Progressive UI updates via callbacks (P1 → P2 → P3)
6. ✅ Method validation (description from JSON, not DOM)
7. ✅ Cache safety (checkpoint 1 prevents stale data use)
8. ✅ Instant saves (< 100ms - extraction already done)
9. ✅ Testable interfaces (9 contract test scenarios defined)

All contract guarantees align with functional requirements FR-001 through FR-024, especially FR-024 (extract during preview for instant saves).
