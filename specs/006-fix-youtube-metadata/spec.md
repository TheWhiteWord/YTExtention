# Feature Specification: Fix YouTube Metadata Extraction Reliability

**Feature Branch**: `006-fix-youtube-metadata`  
**Created**: 2025-10-25  
**Status**: Draft  
**Input**: "Fix YouTube metadata extraction reliability issues with research-backed solution"

## Execution Flow (main)
```
1. Research best practices for YouTube metadata extraction
   → Analyze: yt-dlp (most reliable open-source solution)
   → Analyze: Current extension implementation (DOM-based)
   → Identify: Root causes of unreliability
2. Evaluate extraction approaches
   → Option 1: YouTube Data API v3 (requires API key)
   → Option 2: DOM-based extraction (current, unreliable)
   → Option 3: ytInitialPlayerResponse extraction (yt-dlp approach)
   → Option 4: Hybrid approach (combine methods)
3. Design solution architecture
   → Primary: ytInitialPlayerResponse (most reliable)
   → Fallback: DOM extraction (when JSON unavailable)
   → Validation: Video ID verification at each step
4. Implement extraction system
   → Extract ytInitialPlayerResponse JSON
   → Parse video metadata from JSON structure
   → Validate data integrity
   → Implement cache invalidation
5. Implement SPA navigation handling
   → Detect URL changes in YouTube SPA
   → Clear stale cache on video transitions
   → Prevent race conditions
6. Testing & validation
   → Test across multiple video types
   → Verify accuracy vs current video
   → Test SPA navigation scenarios
7. Return: SUCCESS (reliable extraction system)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

---

## 📖 Glossary

**Key Terms** (to avoid ambiguity in requirements):

- **Save Form Display**: The initial form shown when user opens the side panel on a YouTube video page. Displays video title, channel, thumbnail, and editable fields. This is where metadata extraction happens progressively (Priority 1 → 2 → 3).

- **Final Review Modal**: The validation modal shown after user clicks "Save" button on the Save Form Display. Shows complete video entry with AI insights for final review before database commit. Uses cached extraction data (no re-extraction).

- **Priority 1 Extraction**: First extraction phase (0-100ms) providing visible fields (youtubeId, title, channelTitle, thumbnailUrl) to make Save Form Display interactive immediately.

- **Priority 2 Extraction**: Second extraction phase (100-500ms cumulative) providing hidden critical fields (description, durationSeconds, publishedAt, channelId) to prepare for save.

- **Priority 3 Extraction**: Third extraction phase (background, < 1000ms) providing non-critical fields (tags, category, viewCount) for stats display.

- **Save Button Click**: User action that opens the Final Review Modal (< 100ms using cached data).

- **Save Confirmation**: User action in Final Review Modal that triggers database write (< 100ms).

- **Database Write**: Actual persistence operation to IndexedDB (< 50ms).

---

## Clarifications

### Session 2025-10-25
- Q: Before implementing the extraction logic, should the team create formal documentation mapping all required metadata fields to their exact JSON paths in ytInitialPlayerResponse? → A: Yes - But only for the primary fields (title, channel, description, thumbnail). Other fields can be discovered during implementation. **All data fields used by the application must be covered in this documentation.**
- Q: When ytInitialPlayerResponse JSON is malformed or contains null/undefined values for required fields (title, description, etc.), what should the system do? → A: Hybrid approach - Use fallback for non-critical fields (tags, category), but fail for critical fields (title, videoId). **Note: Non-critical fields are often optional to the pipeline as AI generates them based on various data sources.**
- Q: When the system detects a video ID mismatch during extraction (e.g., user navigated from Video A to Video B mid-extraction), should the system automatically retry extraction for the new video or require user action? → A: **Single-extraction approach with priority queue**: Save Form Display extraction uses smart delay (500ms debounce) and auto-retries silently for responsive UI updates when video changes. Final Review Modal uses cached data (no re-extraction). This eliminates the need for Checkpoint 3 (pre-save validation) since all extraction completes during Save Form Display phase.
- Q: What is the maximum acceptable time for Save Form Display extraction (visible fields only) to complete before showing a loading indicator to the user? → A: **Between 100-300ms** - Aim for highly responsive extraction with loading indicator appearing if metadata extraction exceeds this threshold. **Note**: Safeguards should target metadata extraction specifically (JSON parsing, not video loading), as metadata extraction should be fast and we want to balance responsiveness with reliability.
- Q: Should the system validate that extracted metadata matches specific quality criteria before allowing save (e.g., title length > 0, thumbnail URL is valid format, description doesn't contain UI artifacts)? → A: **Minimal validation** - Only validate that critical fields exist (title, videoId, channelTitle, thumbnail). **Focus on method validation, not content validation**: Ensure extraction approach is correct (e.g., full description from proper JSON path, not truncated DOM text) rather than validating content quality (description may legitimately be empty or vary per video).

---

## User Scenarios & Testing *(mandatory)*

### Primary User Story
As a user saving YouTube videos to my knowledge collection, I need the extension to capture accurate video metadata (title, channel, description, thumbnail) so that I can reliably organize and find my saved videos later.

### Current Pain Points
1. **Wrong Description Saved**: When saving Video B after viewing Video A, sometimes Video A's description is saved with Video B
2. **Wrong Channel Name**: Channel information from previously viewed videos appears on current video
3. **Generic/Placeholder Data**: Sometimes thumbnails and descriptions are generic YouTube defaults instead of actual video data
4. **Stale Form Data**: Navigating to a new video doesn't refresh the save form with new video data
5. **Mixed Metadata**: Save form shows incorrect title, author, or thumbnails (or a mix of correct and incorrect data)

### Acceptance Scenarios

#### Scenario 1: Basic Video Metadata Extraction
**Given** user is on a YouTube video page  
**When** extension extracts video metadata  
**Then** the correct title, channel name, description, and thumbnail for THAT video are captured  
**And** no data from previously viewed videos is present

#### Scenario 2: Sequential Video Navigation
**Given** user has just saved Video A  
**When** user navigates to Video B (in same tab)  
**Then** extension clears cached data from Video A  
**And** extracts fresh metadata for Video B  
**And** save form displays only Video B's information  
**And** form updates responsively (debounced) without requiring user action

#### Scenario 3: Opening Video in New Tab
**Given** user is viewing Video A in Tab 1  
**When** user opens Video B in a new Tab 2  
**Then** extension extracts Video B's metadata independently  
**And** no data from Video A appears in Tab 2's save form
#### Scenario 4: Rapid Navigation Between Videos
**Given** user quickly navigates from Video A → Video B → Video C  
**When** user opens Save Form Display  
**Then** system debounces rapid changes (500ms) and extracts only Video C metadata  
**And** Save Form Display shows Video C information without flashing intermediate videos  
**And** Priority 1 fields appear within 100ms of debounce completion  
**When** user clicks "Save" button (after Priority 2 completes)  
**Then** Final Review Modal opens instantly with Video C's complete cached metadata  
**When** user confirms save in modal  
**Then** only Video C's metadata is saved to database  
**And** no data from Videos A or B is mixed in

#### Scenario 5: YouTube SPA Navigation Handling
**Given** user navigates via YouTube's internal links (recommended videos, channel page)  
**When** page URL changes from Video A to Video B  
**Then** extension detects the SPA navigation  
**And** cache is invalidated  
**And** new metadata for Video B is extracted

#### Scenario 6: Long Description Extraction
**Given** video has a description longer than 300 characters  
**When** extension extracts metadata  
**Then** the FULL description is captured (not truncated preview)  
**And** description matches what user sees after clicking "Show more"  
**And** description does NOT contain UI artifacts like "Show more" text or hashtag buttons

#### Scenario 7: Method Validation vs Content Validation
**Given** system extracts metadata from ytInitialPlayerResponse during Save Form Display  
- **What happens when** video has no description? → System captures empty string (not "undefined" or stale data) and allows save to proceed
- **What happens when** extracted description contains UI artifacts (e.g., "Show more" button text)? → System detects this indicates wrong extraction method (DOM instead of JSON) and uses correct source; however, if JSON legitimately contains such text, it is preserved
- **What happens when** critical fields (title, videoId, channelTitle, thumbnail) are missing? → Priority 1 extraction fails, triggers fallback to metaTags or DOM methods
**Then** system verifies critical fields exist (title, videoId, channelTitle, thumbnail) after Priority 1  
**And** system verifies description (if present) came from correct JSON path (not DOM) during Priority 2  
**But** system does NOT reject save if description is empty (may be legitimate)  
**And** system does NOT validate content quality (e.g., title length, description format)
- **What happens when** user navigates before Save Form Display extraction completes? → System debounces for 500ms, aborts stale extraction, and auto-retries for new video
- **What happens when** user navigates after clicking save button? → Final Review Modal uses cached data; user can navigate away immediately after clicking "Confirm Save" (database write happens in background)
### Edge Cases
- **What happens when** YouTube's page structure changes (e.g., redesign)? → System gracefully falls back to alternative extraction methods (ytInitialPlayerResponse → metaTags → DOM)
- **What happens when** video has no description? → System captures empty string (not "undefined" or stale data)
- **What happens when** user navigates before Save Form Display extraction completes? → System debounces (500ms), aborts stale extraction, and restarts with new video
- **What happens when** user navigates after clicking "Save" button? → Final Review Modal uses cached extraction data; user can navigate away immediately after "Confirm Save" (database write completes in background)
- **What happens when** user clicks "Save" button before Priority 2 completes? → System waits for Priority 2 completion (max 500ms), then opens Final Review Modal with Priority 1+2 data (Priority 3 may still be loading in background)
- **What happens when** transcript feature is used? → Transcript extraction remains reliable (currently working, extracted on-demand)
- **How does system handle** videos with age restrictions or region locks? → Extract whatever metadata is available, fail gracefully if restricted
- **What happens when** ytInitialPlayerResponse JSON is malformed or missing critical fields? → System fails Priority 1 extraction for critical fields (title, videoId, channelTitle), triggers fallback to metaTags or DOM
#### Core Extraction
- **FR-001**: System MUST extract video metadata directly from YouTube's internal data structures (ytInitialPlayerResponse)
- **FR-001a**: System MUST document exact JSON paths for ALL metadata fields used by the application (at minimum: title, channelTitle, channelId, description, thumbnailUrl, durationSeconds, publishedAt, tags, category, viewCount) before implementation begins
- **FR-002**: System MUST verify extracted metadata belongs to the currently displayed video by validating video IDs
- **FR-003**: System MUST extract the FULL video description, not the truncated preview shown in collapsed state
- **FR-004**: System MUST extract channel name, video title, thumbnail URL, duration, and publish date
- **FR-005**: System MUST validate that thumbnail URLs contain the correct video ID before using them

#### Core Extraction
- **FR-001**: System MUST extract video metadata directly from YouTube's internal data structures (ytInitialPlayerResponse)
- **FR-002**: System MUST verify extracted metadata belongs to the currently displayed video by validating video IDs
- **FR-003**: System MUST extract the FULL video description, not the truncated version shown in collapsed UI state
- **FR-004**: System MUST extract channel name, video title, thumbnail URL, duration, and publish date
- **FR-005**: System MUST validate that thumbnail URLs contain the correct video ID before using them

#### Cache Management
- **FR-006**: System MUST invalidate cached metadata when video ID changes
- **FR-007**: System MUST detect YouTube SPA (Single Page Application) navigation and trigger cache invalidation
- **FR-008**: System MUST NOT mix metadata from different videos in the same extraction
- **FR-009**: System MUST clear extraction cache when user navigates from Video A to Video B
- **FR-009a**: System MUST extract all 10 metadata fields during Save Form Display using priority queue (Priority 1: visible fields, Priority 2: hidden critical, Priority 3: background stats)
- **FR-009b**: System MUST cache complete extraction results to enable instant Final Review Modal display (< 100ms)
#### Data Integrity
- **FR-010**: System MUST perform video ID verification at two points: (1) after cache lookup (Checkpoint 1), (2) after Priority 1 extraction (Checkpoint 2)
- **FR-011**: System MUST abort extraction operation if video ID mismatch is detected at Checkpoint 2
- **FR-012**: System MUST log clear error message if metadata mismatch is detected (no user-facing error needed - extraction retries automatically)
- **FR-013**: System MUST NOT use DOM-based description extraction (causes pollution with UI elements)
- **FR-013a**: System MUST validate extraction method correctness (e.g., verify description comes from proper JSON path like `microformat.playerMicroformatRenderer.description.simpleText`, not from DOM), not content quality
- **FR-013b**: System MUST validate critical fields exist before save: title (non-empty), videoId (valid format), channelTitle (non-empty), thumbnailUrl (valid URL format)
- **FR-013c**: System MUST allow empty/missing non-critical fields (description, tags, category) as these may legitimately be absent or vary by video
- **FR-014**: System MUST prioritize metadata sources in order: ytInitialPlayerResponse > microformat > meta tags > DOM (fallback only)
- **FR-014**: System MUST prioritize metadata sources in order: ytInitialPlayerResponse > microformat > meta tags > DOM (fallback only)
#### Reliability & Fallbacks
- **FR-015**: System MUST implement fallback extraction methods when primary method (ytInitialPlayerResponse) is unavailable
- **FR-015a**: For critical fields (title, videoId, channelTitle), system MUST fail extraction if ytInitialPlayerResponse is malformed or contains null values and all fallback methods also fail
- **FR-015b**: For non-critical fields (tags, category, viewCount), system MAY use fallback methods or omit the field entirely (as AI can generate these based on other available data)
- **FR-016**: System MUST log extraction method used (for debugging) without exposing technical details to users
- **FR-017**: System MUST handle missing or incomplete metadata gracefully (use defaults, not stale data)
- **FR-018**: System MUST continue to extract transcript data reliably using existing UI-interaction method

#### User Experience
- **FR-019a**: Save Form Display extraction MUST use debounced retry (500ms delay) when video changes to handle rapid navigation gracefully
- **FR-019b**: Save Form Display extraction MUST use priority queue: Priority 1 (visible fields: title, channel, thumbnail), Priority 2 (hidden critical: description, duration, publishedAt), Priority 3 (background stats: tags, category, viewCount)
- **FR-019c**: Priority 1 extraction MUST complete within 100ms (95th percentile) to make Save Form Display interactive immediately
- **FR-019d**: Priority 2 extraction MUST complete within 500ms cumulative (95th percentile) to enable save button
- **FR-020**: Save Form Display MUST show loading state while Priority 1 fields extract (< 100ms)
- **FR-020a**: Loading indicators MUST be targeted to Save Form Display metadata extraction, not video playback/loading
- **FR-021**: System MUST display success message after database write completes (Final Review Modal confirmation)
- **FR-021a**: ~~If video ID mismatch detected during save commit, system MUST show error~~ REMOVED - No Checkpoint 3 with single-extraction architecture
- **FR-022**: Form validation errors MUST be cleared when video changes
- **FR-023**: Users MUST NOT see stale data from previously viewed videos
- **FR-024**: System MUST complete all extraction (Priority 1+2+3) during Save Form Display to enable instant Final Review Modal display (< 100ms from save button click)

### Key Entities
- **VideoMetadata**: Represents extracted information about a YouTube video
  - Attributes: youtubeId, title, channelTitle, channelId, description (full text), publishedAt, durationSeconds, thumbnailUrl, tags, category, viewCount, extractionMethod, extractedAt
  - Validation: Must match currently displayed video (verified by ID)
  - Source Priority: ytInitialPlayerResponse > microformat > meta tags > DOM
  - Documentation Requirement: All fields must have documented JSON extraction paths from ytInitialPlayerResponse structure before implementation
  - Source Priority: ytInitialPlayerResponse > microformat > meta tags > DOM

- **ExtractionCache**: Temporary storage for extracted metadata
  - Attributes: videoId, metadata object, timestamp, extractionOptions
  - Lifecycle: Cleared when video changes OR when age exceeds 5 minutes
  - Purpose: Prevent redundant extractions during single video view

- **ValidationCheckpoint**: Points where video ID is verified
  - Attributes: checkpoint name, expected video ID, actual video ID, timestamp
  - Checkpoints: (1) Post-cache lookup, (2) Mid-extraction, (3) Pre-save
  - Action on Mismatch: Abort operation, clear cache, show error

---

## Root Cause Analysis

### Primary Issue: Stale DOM Elements
YouTube is a Single Page Application (SPA) that doesn't fully reload pages when navigating between videos. When user goes from Video A → Video B:
1. Old DOM elements from Video A persist temporarily
2. Extraction selectors find old elements before YouTube updates them
3. Wrong metadata (Video A's data) gets saved with Video B

### Secondary Issue: Truncated Descriptions
- DOM-based extraction captures the collapsed description preview (limited chars)
- Description also contains UI elements ("Show more", timestamps, hashtags) that pollute the text
- Full description is available in ytInitialPlayerResponse JSON but current code doesn't use it correctly

### Tertiary Issue: Lack of Verification
- No video ID verification after extraction
- No check if cached data is for current video
- No validation before merging minimal + full metadata in save workflow

---

## Solution Approach (Research-Based)

### Best Practice: yt-dlp Method
Research shows yt-dlp (most reliable open-source YouTube extractor) uses this approach:
1. **Primary Source**: Extract `ytInitialPlayerResponse` JSON embedded in page HTML
2. **Data Location**: `window.ytInitialPlayerResponse` or `<script>` tags containing the JSON
3. **Full Metadata**: JSON contains complete video details including full description in `microformat.playerMicroformatRenderer.description.simpleText`
4. **Reliability**: JSON is YouTube's internal data, always accurate and complete

### Why This Works
- **No DOM Parsing**: JSON structure is stable, not affected by UI changes
- **Full Data**: Contains ALL metadata YouTube has (description, tags, stats)
- **SPA-Resistant**: JSON updates when video changes (before DOM updates)
- **Proven**: Used by millions via yt-dlp, actively maintained

### Fallback Strategy
When ytInitialPlayerResponse unavailable:
1. Try microformat meta tags (og:title, og:description, etc.)
2. Try DOM selectors (as last resort)
3. Validate extracted data against current video ID
4. Show clear error if no reliable data found

---

## Review & Acceptance Checklist
*GATE: Automated checks run during main() execution*

### Content Quality
- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

### Requirement Completeness
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous  
- [x] Success criteria are measurable (FR-001 through FR-023)
- [x] Scope is clearly bounded (YouTube metadata extraction only)
- [x] Dependencies and assumptions identified (YouTube's internal JSON structure, SPA navigation)

---

## Execution Status
*Updated by main() during processing*

- [x] User description parsed
- [x] Key concepts extracted (reliability, accuracy, stale data, SPA navigation)
- [x] Ambiguities marked (none remaining)
- [x] User scenarios defined (6 scenarios + 5 edge cases)
- [x] Requirements generated (23 functional requirements)
- [x] Entities identified (VideoMetadata, ExtractionCache, ValidationCheckpoint)
- [x] Review checklist passed

## Success Metrics

After implementation, the system will be considered successful when:
1. **Zero Metadata Mismatches**: 0% occurrence of wrong description/channel/thumbnail saved
2. **100% Cache Invalidation**: Cache clears on every video navigation (SPA or full page)
3. **Full Description Capture**: 100% of videos have complete descriptions (not truncated)
4. **Video ID Verification**: All three checkpoints pass validation before any save
5. **Responsive Save Form Display**: 95% of visible field extractions complete within 100-300ms (p95 latency)
6. **User Confidence**: Users trust extension to save correct data every timeot truncated)
4. **Video ID Verification**: All three checkpoints pass validation before any save
5. **User Confidence**: Users trust extension to save correct data every time

---

## Non-Goals (Out of Scope)

- Improving UI design or layout
- Adding new fields beyond current metadata
- Downloading video files
- Extracting comments or live chat
- Multi-language translation
- Integration with external services (beyond existing Ollama)
- Performance optimization (unless it affects reliability)
- Backward compatibility with old database schemas
