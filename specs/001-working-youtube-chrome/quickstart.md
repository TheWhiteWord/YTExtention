# Quickstart Guide: Working YouTube Video Collections Extension

**Feature Branch**: `001-working-youtube-chrome`  
**Date**: 2025-10-08  
**Author**: GitHub Copilot (Phase 1 deliverable)

---

## Overview

This guide walks through the core user workflows to validate the extension's functionality. Each scenario maps to functional requirements from the spec and confirms integration between components.

---

## Acceptance Scenarios

### Scenario 1: First-Time Video Capture

**Goal**: Save a YouTube video into a collection with AI-generated insights.

**Prerequisites**:


- Extension installed and loaded in Chrome
- Ollama running locally on default port 11434
- User has not dismissed onboarding hints

**Steps**:


1. Navigate to any YouTube video page (e.g., `https://www.youtube.com/watch?v=dQw4w9WgXcQ`)
2. Click the extension icon in the Chrome toolbar
3. Popup opens showing video metadata (title, channel, duration)
4. Select or create a collection (default: "Watch Later")
5. Add optional tags and notes
6. Click "Save Video"
7. Popup shows "Saving..." status with progress indicator
8. Background worker captures video metadata and queues AI insights generation
9. Popup updates to "Generating insights..." with streaming progress
10. Once complete, popup shows summary, takeaways, and related topics

**Expected Results**:


- Video entry created in IndexedDB with captured metadata
- Insight bundle generated and linked to video entry
- Collection updated with new video reference
- No duplicate entries if the same URL is captured again
- Watch status initialized as "unwatched" (0%)

**Validation Points**:


- FR-001: Video saved to selected collection ✓
- FR-002: Core metadata captured (title, channel, description, date) ✓
- FR-003: AI insights generated (summary, takeaways, topics, Q&A) ✓
- FR-011: User feedback during save and AI generation ✓
- FR-014: Baseline enrichment using local Ollama ✓

---

### Scenario 2: Duplicate Detection & Update

**Goal**: Verify deduplication when saving the same video twice.

**Prerequisites**:


- Video from Scenario 1 already saved

**Steps**:


1. Navigate to the same YouTube URL from Scenario 1
2. Click extension icon
3. Popup detects existing entry and shows "Already saved" badge
4. Display current collections, tags, and notes
5. Allow user to add to additional collections or update notes
6. Click "Update Entry"
7. Confirm changes saved without creating duplicate

**Expected Results**:

- No new video entry created
- Existing entry updated with new collections/notes
- Updated timestamp reflects the change
- Original insights preserved

**Validation Points**:

- FR-013: Duplicate detection prevents multiple entries ✓
- FR-004: User can edit tags and categories ✓

---

### Scenario 3: Watch Progress Tracking

**Goal**: Track video consumption and update watch status.

**Prerequisites**:

- Video saved from Scenario 1
- Content script injected on YouTube pages

**Steps**:

1. Navigate to the saved video URL
2. Start playback and watch for ~30% of duration
3. Pause or navigate away
4. Return to extension popup on same video
5. Verify watch status shows "in-progress" with percentage

**Alternative Flow**:
6. Continue watching until 95% completion
7. Check popup shows "watched" status

**Expected Results**:

- Watch percentage updates every 10 seconds during playback
- Status transitions: unwatched → in-progress → watched
- Progress persists across browser sessions
- Manual override available if auto-detection fails

**Validation Points**:

- FR-005: Watch status tracked with defined thresholds ✓
- Content script integration with video player ✓

---

### Scenario 4: Search & Filter Workflow

**Goal**: Find saved videos using search and collection filters.

**Prerequisites**:

- Multiple videos saved across different collections
- Various tags and watch statuses

**Steps**:

1. Open extension popup from any page (not YouTube)
2. Switch to "Library" or "Browse" view
3. See all saved videos with thumbnails and metadata
4. Type search query in search box (e.g., video title keywords)
5. Results filter in real-time as you type
6. Apply collection filter (dropdown or sidebar)
7. Apply watch status filter (unwatched/in-progress/watched)
8. Click on video entry to expand full details and insights

**Expected Results**:

- Search matches title, channel, tags, and AI-generated content
- Filters combine (AND logic) to narrow results
- Search latency under 150ms for 500 entries
- Pagination or virtual scrolling for large libraries

**Validation Points**:

- FR-006: Live search and filtering across saved entries ✓
- FR-007: Collection-based organization ✓
- Performance goals met ✓

---

### Scenario 5: AI Insight Refresh

**Goal**: Regenerate insights for an existing video with quota enforcement.

**Prerequisites**:

- Video saved with initial insights
- Ollama service running

**Steps**:

1. Open saved video details in popup
2. Click "Refresh Insights" button
3. Confirm refresh dialog (shows cost estimate and remaining quota)
4. Monitor streaming progress as new insights generate
5. Compare new vs. previous insights
6. Attempt 2 more refreshes (should succeed)
7. Attempt 4th refresh within same hour (should be blocked)

**Expected Results**:

- New insights replace previous ones with provenance tracking
- Quota counter decrements with each refresh
- 4th attempt shows "quota exceeded" with next eligible time
- Refresh metadata logged for audit (Constitution P5)

**Validation Points**:

- FR-012: Refresh management with user limits ✓
- FR-011: Clear feedback on quota status ✓
- Refresh policy enforcement (3 per hour) ✓

---

### Scenario 6: Cloud Sync Export

**Goal**: Export library to cloud storage with user consent.

**Prerequisites**:

- Multiple videos and collections saved
- Google Drive account available for testing

**Steps**:

1. Open extension options/settings page
2. Navigate to "Sync & Backup" section
3. Click "Connect Google Drive"
4. Complete OAuth flow in popup window
5. Configure sync schedule (manual/daily/weekly)
6. Click "Export Now" to trigger immediate sync
7. Monitor sync progress and completion notification
8. Verify backup file created in Google Drive app folder

**Expected Results**:

- OAuth scopes limited to app-created files only
- JSON export follows schema from sync-export.ts contract
- Sync status updates in real-time
- Export marks all records as "clean" sync state
- Desktop notification on completion (if enabled)

**Validation Points**:

- FR-008: Offline-first with cloud sync option ✓
- FR-009: Google Drive integration with OAuth ✓
- Export schema validation ✓

---

### Scenario 7: Performance & Reliability

**Goal**: Validate extension performance under normal usage.

**Prerequisites**:

- 100+ videos saved across 10+ collections
- Mix of watch statuses and insight generations

**Steps**:

1. Measure popup open time (should be <500ms)
2. Perform search with 3+ character query
3. Filter by collection with 20+ videos
4. Scroll through large result sets
5. Save new video while background AI processing active
6. Test with slow network conditions
7. Verify offline functionality (disconnect internet)

**Expected Results**:

- Popup responsiveness maintained
- Search results under 150ms latency
- No UI blocking during background operations
- Graceful degradation when offline
- Memory usage stays under 150MB in popup

**Validation Points**:

- Performance goals met across scenarios ✓
- Offline-first behavior confirmed ✓
- Resource constraints respected ✓

---

## Error Scenarios

### Network Failures
- **Ollama offline**: Show clear error with suggestion to start service
- **Cloud sync failure**: Retry logic with user notification
- **YouTube API changes**: Graceful fallback to manual metadata entry

### Data Integrity
- **Corrupt IndexedDB**: Migration and recovery prompts
- **Schema evolution**: Version compatibility checks on import
- **Quota exceeded**: Clear messaging with next available time

### User Experience
- **Empty states**: Helpful onboarding for new users
- **Loading states**: Progress indicators for all async operations  
- **Error recovery**: Clear actions for users to resolve issues

---

## Validation Checklist

**Core Functionality**:
- [ ] Video capture with metadata extraction
- [ ] AI insight generation with streaming progress
- [ ] Duplicate detection and entry updates
- [ ] Watch progress tracking and status updates
- [ ] Real-time search and filtering
- [ ] Collection management and organization
- [ ] AI refresh with quota enforcement
- [ ] Cloud sync export with OAuth

**Non-Functional Requirements**:
- [ ] Performance under load (500+ entries)
- [ ] Offline functionality confirmed
- [ ] Resource usage within limits
- [ ] Error handling and user feedback
- [ ] Cross-browser compatibility (Chrome focus)

**Constitution Compliance**:
- [ ] P1: Clean, maintainable TypeScript codebase
- [ ] P2: Consistent UI/UX across all surfaces
- [ ] P3: Local AI processing only, no cloud LLM calls
- [ ] P4: Simple workflows with progressive complexity
- [ ] P5: Full provenance and audit trails maintained

---

## Success Criteria

1. **User can complete all 7 acceptance scenarios** without blocking errors
2. **Performance meets stated goals** in 95% of test runs  
3. **Error scenarios handled gracefully** with clear user guidance
4. **Constitution principles evidenced** in implementation choices
5. **Contract validation passes** for all message schemas

When these criteria are met, the extension is ready for personal use and further iteration based on real-world feedback.