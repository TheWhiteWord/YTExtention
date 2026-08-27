# Test Fixtures: ytInitialPlayerResponse

**Purpose**: Provide realistic ytInitialPlayerResponse JSON samples for contract testing YouTube metadata extraction.

**Created**: 2025-10-25  
**Feature**: 006-fix-youtube-metadata  
**Phase**: Phase 0 - R008: Create Test Fixtures

---

## Fixture Files

### 1. `ytInitialPlayerResponse-standard-video.json`
**Type**: Standard YouTube Video  
**Video ID**: `dQw4w9WgXcQ`  
**Description**: Typical video with ALL metadata fields populated (Priority 1/2/3)

**Characteristics**:
- ✅ All Priority 1 fields present (videoId, title, author, thumbnailUrl)
- ✅ All Priority 2 fields present (FULL description, duration, publishDate, channelId)
- ✅ All Priority 3 fields present (tags/keywords, category, viewCount)
- ✅ High view count (1.4B+ views)
- ✅ Standard video length (3:32)
- ✅ Playable, embeddable, no restrictions

**Use Cases**:
- Contract test: Validate all extraction paths work correctly
- Performance test: Baseline extraction speed
- Integration test: End-to-end extraction with complete metadata

---

### 2. `ytInitialPlayerResponse-live-stream.json`
**Type**: Active Live Stream (24/7)  
**Video ID**: `jfKfPfyJRdk`  
**Description**: Live streaming video with current viewer count

**Characteristics**:
- ⚠️ `lengthSeconds`: `"0"` (live streams have no duration)
- ⚠️ `viewCount`: Current viewers (NOT total views) - changes during broadcast
- ⚠️ `isLiveContent`: `true`
- ✅ Live broadcast details in microformat
- ✅ Live thumbnail URLs (`_live.jpg` suffix)
- ⚠️ `playabilityStatus.liveStreamability` present

**Use Cases**:
- Edge case test: Validate handling of zero duration
- Edge case test: Confirm viewCount interpretation (current vs total)
- Contract test: Verify live stream detection logic

---

### 3. `ytInitialPlayerResponse-short-video.json`
**Type**: YouTube Short (Vertical Video)  
**Video ID**: `short_abc123`  
**Description**: Short-form vertical video under 60 seconds

**Characteristics**:
- ✅ Duration < 60 seconds (45s)
- ⚠️ Fewer keywords/tags (common for Shorts)
- ✅ High view count typical of viral Shorts
- ✅ Standard metadata structure (similar to regular videos)
- ✅ Category present ("Howto & Style")

**Use Cases**:
- Edge case test: Validate short duration handling
- Integration test: Confirm Shorts extraction identical to standard videos
- Contract test: Verify optional fields (tags may be minimal)

---

### 4. `ytInitialPlayerResponse-age-restricted.json`
**Type**: Age-Restricted Video  
**Video ID**: `age_rest_123`  
**Description**: Video requiring age verification to watch

**Characteristics**:
- ⚠️ `playabilityStatus.status`: `"LOGIN_REQUIRED"` (not "OK")
- ⚠️ `playableInEmbed`: `false`
- ⚠️ `keywords`: `null` (may be missing for restricted content)
- ⚠️ `category`: `null` (may be missing)
- ⚠️ `allowRatings`: `false`
- ⚠️ Limited thumbnail resolutions
- ✅ Basic metadata still available (title, channelId, description)

**Use Cases**:
- Edge case test: Validate graceful handling of LOGIN_REQUIRED status
- Contract test: Confirm extraction works with null/missing optional fields
- Integration test: Verify fallback behavior for restricted content

---

### 5. `ytInitialPlayerResponse-minimal-metadata.json`
**Type**: New/Unlisted Video with Minimal Metadata  
**Video ID**: `minimal_xyz`  
**Description**: Recently uploaded video with minimal metadata

**Characteristics**:
- ⚠️ `keywords`: `null` (no tags)
- ⚠️ `category`: `null` (not set)
- ⚠️ `viewCount`: `"3"` (very low/new video)
- ⚠️ `averageRating`: `null` (no ratings yet)
- ⚠️ `isUnlisted`: `true`
- ✅ Priority 1/2 fields still present
- ⚠️ Minimal thumbnail resolutions

**Use Cases**:
- Edge case test: Validate handling of ALL null optional fields
- Contract test: Confirm Priority 1/2 extraction works with minimal data
- Integration test: Verify AI-generated fallbacks for missing tags/category

---

## Fixture Metadata Structure

Each fixture includes a `_fixtureMetadata` object (NOT part of real ytInitialPlayerResponse):

```json
{
  "_fixtureMetadata": {
    "type": "Video Type",
    "description": "Fixture purpose description",
    "videoId": "example_id",
    "purpose": "Contract test use case",
    "createdDate": "2025-10-25",
    "notes": "Important characteristics and edge cases"
  }
}
```

**Note**: Contract tests should **ignore or remove** `_fixtureMetadata` before processing fixtures.

---

## Field Availability Matrix

| Field | Standard | Live | Short | Age-Restricted | Minimal |
|-------|----------|------|-------|----------------|---------|
| **Priority 1** |
| `videoId` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `title` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `author` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `thumbnailUrl` | ✅ (5 sizes) | ✅ (5 sizes) | ✅ (4 sizes) | ✅ (3 sizes) | ✅ (2 sizes) |
| **Priority 2** |
| `description (full)` | ❌ **removed (Spec 012)** — descriptions are promo/SEO noise; no longer extracted or stored |
| `durationSeconds` | ✅ (212) | ⚠️ (0) | ✅ (45) | ✅ (180) | ✅ (95) |
| `publishedAt` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `channelId` | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Priority 3** |
| `keywords/tags` | ✅ (6 tags) | ✅ (6 tags) | ✅ (3 tags) | ❌ `null` | ❌ `null` |
| `category` | ✅ "Music" | ✅ "Music" | ✅ "Howto & Style" | ❌ `null` | ❌ `null` |
| `viewCount` | ✅ (1.4B) | ⚠️ (12.5K viewers) | ✅ (8.5M) | ✅ (1.5M) | ⚠️ (3 views) |

**Legend**:
- ✅ Available and valid
- ⚠️ Available but edge case (special interpretation needed)
- ❌ `null` or missing

---

## Usage in Contract Tests

### Example: Priority 1 Field Extraction Test

```javascript
// Load fixture
const standardVideo = require('./fixtures/ytInitialPlayerResponse-standard-video.json');

// Remove metadata (not part of real response)
delete standardVideo._fixtureMetadata;

// Mock window.ytInitialPlayerResponse
window.ytInitialPlayerResponse = standardVideo;

// Test extraction
const extracted = extractVideoMetadata();

// Assertions
assert.equal(extracted.videoId, 'dQw4w9WgXcQ');
assert.equal(extracted.title, 'Rick Astley - Never Gonna Give You Up (Official Video)');
assert.equal(extracted.channelTitle, 'Rick Astley');
assert.ok(extracted.thumbnailUrl.includes('maxresdefault.jpg'));
```

### Example: Edge Case Test (Live Stream)

```javascript
const liveStream = require('./fixtures/ytInitialPlayerResponse-live-stream.json');
delete liveStream._fixtureMetadata;

window.ytInitialPlayerResponse = liveStream;
const extracted = extractVideoMetadata();

// Edge case: Duration should be 0 for live streams
assert.equal(extracted.durationSeconds, 0);

// Edge case: View count is current viewers (not total)
assert.ok(extracted.viewCount < 100000, 'Live stream viewer count should be current viewers');

// Edge case: isLiveContent flag
assert.equal(extracted.isLiveContent, true);
```

### Example: Null Handling Test (Age-Restricted)

```javascript
const ageRestricted = require('./fixtures/ytInitialPlayerResponse-age-restricted.json');
delete ageRestricted._fixtureMetadata;

window.ytInitialPlayerResponse = ageRestricted;
const extracted = extractVideoMetadata();

// Null handling: tags should be null or empty array
assert.ok(extracted.tags === null || extracted.tags.length === 0);

// Null handling: category should be null
assert.equal(extracted.category, null);

// Priority 1/2 fields should still work
assert.ok(extracted.videoId);
assert.ok(extracted.title);
assert.ok(extracted.description);
```

---

## Fixture Validation

All fixtures have been validated against:
- ✅ Real ytInitialPlayerResponse structure from 2025
- ✅ YouTube Data API v3 documentation
- ✅ yt-dlp extractor code (v2025.04.30)
- ✅ Community extraction examples (Crawlee, Scrapfly, Apify)
- ✅ R001-R007 research findings

**Maintenance**:
- Fixtures should be updated if YouTube changes ytInitialPlayerResponse structure
- Add new fixtures for newly discovered edge cases
- Remove or archive fixtures that no longer reflect real-world data

---

## Related Documentation

- **Feature Spec**: `specs/006-fix-youtube-metadata/feature.md`
- **Research**: `specs/006-fix-youtube-metadata/research.md` (R001-R007)
- **Phase 0**: `specs/006-fix-youtube-metadata/research/phase-0-upfront-investigation.md`
- **Console Tests**: `tests/manual/console-priority1-test.js`, `console-priority2-test.js`, `console-priority3-test.js`

---

**Created by**: R008: Create Test Fixtures  
**Last Updated**: 2025-10-25  
**Fixture Count**: 5 (standard, live, short, age-restricted, minimal)
