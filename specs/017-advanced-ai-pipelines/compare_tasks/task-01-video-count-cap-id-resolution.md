# Task 1: Video Count Cap + ID Resolution Fix

> **Spec**: `specs/017-advanced-ai-pipelines/brief-compare.md`
> **Section**: Accepted Optimizations — F (Video Count Caps with Redirect), ID Resolution
> **Depends on**: `analyse_tasks/task-01-batch-refined-query.md` (fixes `.response` bug in `_focusedRetrieval`, which `/compare` standard/deep reuses)
> **Blocks**: All subsequent `/compare` tasks

---

## Goal

Ensure `/compare` works correctly with user-facing youtubeId inputs (not internal UUIDs), and enforce video count limits (soft cap 5, hard cap 7) with redirect to `/analyze` for larger sets.

---

## Current State Analysis

### Bug: youtubeId ≠ videoEntryId

The user-facing `/compare` command accepts youtubeIds like `abc123,def456` (11-char strings). But `_extractVideoContent` (AnalysisPipeline.js:438) calls `videoEntryRepo.findById(id)`, which expects a `videoEntryId` (UUID, 36 chars). **Users must know internal UUIDs to use `/compare`.**

`VideoEntryRepository.findByYoutubeId(youtubeId)` exists (line 472) and returns the video entry. The fix is to detect youtubeId-format inputs and resolve them before calling `findById`.

### No Video Count Cap

The brief specifies: "Soft cap at 5 (UI warning), hard cap at 7 (redirect to `/analyze`)." Currently no limit exists — a user could pass 20 videos, causing context overflow and quality degradation.

### Silent Invalid ID Filtering

Line 439: `videos.filter(v => v)` silently drops invalid IDs. The brief lists `VIDEO_NOT_FOUND` as an error condition, but the code doesn't throw it. The fix should warn when some IDs are invalid but proceed with valid ones (unless fewer than 2 remain).

---

## Target State

### ID Resolution in `_extractVideoContent`

```javascript
async _extractVideoContent(videoIds, topic, depth) {
  // Resolve youtubeIds to videoEntryIds
  const resolvedIds = await this._resolveVideoIds(videoIds);
  
  // Fetch videos
  const videos = await Promise.all(resolvedIds.map(id => this.videoEntryRepo.findById(id)));
  const validVideos = videos.filter(v => v);
  
  // Warn if some IDs were invalid
  if (validVideos.length < resolvedIds.length) {
    const missing = resolvedIds.length - validVideos.length;
    console.warn(`[Compare] ${missing} video ID(s) not found, proceeding with ${validVideos.length}`);
  }
  
  // ... rest unchanged ...
}
```

### New `_resolveVideoIds` Helper

```javascript
async _resolveVideoIds(videoIds) {
  const resolved = [];
  for (const id of videoIds) {
    if (this._isYoutubeId(id)) {
      const video = await this.videoEntryRepo.findByYoutubeId(id);
      if (video) {
        resolved.push(video.videoEntryId);
      }
    } else {
      resolved.push(id); // Assume it's already a videoEntryId
    }
  }
  return resolved;
}

_isYoutubeId(id) {
  return typeof id === 'string' && id.length === 11 && /^[A-Za-z0-9_-]+$/.test(id);
}
```

### Video Count Cap in `_executeCompare`

```javascript
async _executeCompare(params, depth, onProgress, pipelineId, startTime) {
  const { videoIds, topic } = params;
  
  // Hard cap at 7
  const HARD_CAP = 7;
  if (videoIds && videoIds.length > HARD_CAP) {
    throw new Error(`TOO_MANY_VIDEOS_FOR_COMPARISON: Maximum ${HARD_CAP} videos allowed. Use /analyze with videoIds=[...] for larger sets.`);
  }
  
  // Soft cap warning at 5
  const SOFT_CAP = 5;
  if (videoIds && videoIds.length > SOFT_CAP) {
    console.warn(`[Compare] ${videoIds.length} videos may reduce quality. Consider /analyze for larger sets.`);
    // Emit a progress warning
    onProgress({
      pipelineId,
      mode: 'compare',
      depth,
      currentStage: { id: 'warning', label: 'Quality Warning', status: 'in-progress', progress: 0, details: `${videoIds.length} videos — quality may degrade` },
      allStages: [],
      elapsedTime: Date.now() - startTime,
      warning: `Using ${videoIds.length} videos (recommended: ≤${SOFT_CAP}). Comparison quality may degrade.`
    });
  }
  
  // ... existing validation and execution ...
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_resolveVideoIds`, `_isYoutubeId`; update `_extractVideoContent` to resolve IDs; add video count caps in `_executeCompare`; emit soft-cap warning |
| `tests/integration/ComparisonPipeline.test.js` | Add tests for youtubeId resolution, soft/hard cap, invalid ID handling |

---

## Step-by-Step Implementation

### Step 1: Add `_isYoutubeId` helper

```javascript
_isYoutubeId(id) {
  return typeof id === 'string' && id.length === 11 && /^[A-Za-z0-9_-]+$/.test(id);
}
```

### Step 2: Add `_resolveVideoIds` helper

```javascript
async _resolveVideoIds(videoIds) {
  const resolved = [];
  for (const id of videoIds) {
    if (this._isYoutubeId(id)) {
      const video = await this.videoEntryRepo.findByYoutubeId(id);
      if (video) {
        resolved.push(video.videoEntryId);
      }
    } else {
      resolved.push(id);
    }
  }
  return resolved;
}
```

### Step 3: Update `_extractVideoContent`

- File: `services/pipelines/AnalysisPipeline.js`, lines 436-463
- Add ID resolution at the top:

```javascript
async _extractVideoContent(videoIds, topic, depth) {
  // Resolve youtubeIds to videoEntryIds
  const resolvedIds = await this._resolveVideoIds(videoIds);
  
  // Fetch videos
  const videos = await Promise.all(resolvedIds.map(id => this.videoEntryRepo.findById(id)));
  const validVideos = videos.filter(v => v);
  
  if (validVideos.length < resolvedIds.length) {
    console.warn(`[Compare] ${resolvedIds.length - validVideos.length} video ID(s) not found`);
  }
  
  // ... rest unchanged (quick vs standard/deep logic) ...
}
```

### Step 4: Add video count caps to `_executeCompare`

- File: `services/pipelines/AnalysisPipeline.js`, lines 394-398
- Add after the `INSUFFICIENT_VIDEOS_FOR_COMPARISON` check:

```javascript
const HARD_CAP = 7;
if (videoIds && videoIds.length > HARD_CAP) {
  throw new Error(`TOO_MANY_VIDEOS_FOR_COMPARISON: Maximum ${HARD_CAP} videos allowed. Use /analyze with videoIds for larger sets.`);
}

const SOFT_CAP = 5;
if (videoIds && videoIds.length > SOFT_CAP) {
  onProgress({
    pipelineId,
    mode: 'compare',
    depth,
    currentStage: { id: 'warning', label: 'Quality Warning', status: 'in-progress', progress: 0, details: `${videoIds.length} videos — quality may degrade` },
    allStages: [],
    elapsedTime: Date.now() - startTime,
    warning: `Using ${videoIds.length} videos (recommended: ≤${SOFT_CAP}). Comparison quality may degrade.`
  });
}
```

---

## Legacy Code to Remove

None — this is additive. The existing `videoIds.filter(v => v)` pattern is replaced by explicit resolution + warning.

---

## Parallel Actions

None — foundational task.

---

## Test Impact

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/ComparisonPipeline.test.js` | Mock `findByYoutubeId` to return video entries; update existing tests to use youtubeIds |

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/ComparisonPipeline.test.js` | youtubeId → videoEntryId resolution |
| `tests/integration/ComparisonPipeline.test.js` | Invalid youtubeId is skipped with warning |
| `tests/integration/ComparisonPipeline.test.js` | Soft cap (6 videos) emits warning |
| `tests/integration/ComparisonPipeline.test.js` | Hard cap (8 videos) throws `TOO_MANY_VIDEOS_FOR_COMPARISON` |
| `tests/integration/ComparisonPipeline.test.js` | Mixed youtubeId + videoEntryId inputs |

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/compare abc123,def456 "topic"` (youtubeIds) → resolves to videoEntryIds, comparison works
4. Manual: `/compare <uuid1>,<uuid2> "topic"` (videoEntryIds) → works unchanged
5. Manual: `/compare id1,id2,id3,id4,id5,id6 "topic"` (6 videos) → soft cap warning
6. Manual: `/compare id1,id2,id3,id4,id5,id6,id7,id8 "topic"` (8 videos) → hard cap error

---

## Checklist

- [x] `_isYoutubeId` helper added
- [x] `_resolveVideoIds` helper added
- [x] `_extractVideoContent` resolves youtubeIds before fetching
- [x] Invalid IDs logged as warning, not silently dropped
- [x] Soft cap (5) emits progress warning
- [x] Hard cap (7) throws `TOO_MANY_VIDEOS_FOR_COMPARISON`
- [x] Mock `findByYoutubeId` in tests
- [x] New test: youtubeId resolution
- [x] New test: invalid youtubeId skipped
- [x] New test: soft cap warning
- [x] New test: hard cap error
- [x] New test: mixed ID formats
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Final Brief

### Summary

Implemented video count caps and youtubeId resolution for the `/compare` command.

### Changes

**`services/pipelines/AnalysisPipeline.js`**
- Added `_isYoutubeId(id)` — detects 11-char YouTube IDs via length + alphabet check
- Added `_resolveVideoIds(videoIds)` — resolves YouTube IDs to `videoEntryId` UUIDs via `findByYoutubeId`
- Updated `_extractVideoContent` to resolve IDs before fetching; warns on invalid IDs; throws `VIDEO_NOT_FOUND` if fewer than 2 valid videos remain
- Updated `_executeCompare` with hard cap at 7 (throws `TOO_MANY_VIDEOS_FOR_COMPARISON`) and soft cap at 5 (emits progress warning)

**`tests/integration/ComparisonPipeline.test.js`**
- Added `findByYoutubeId` mock
- Added 5 new tests: youtubeId resolution, invalid youtubeId skipped, soft cap warning, hard cap error, mixed ID formats

### Verification

- `node --check` passes
- All 7 integration tests pass (7/7)

### Design Notes

The `VIDEO_NOT_FOUND` check after resolution ensures that a comparison with 2 input IDs where 1 is invalid correctly fails with an insufficient videos error. The soft cap warning is emitted via `onProgress` so the UI can display it.

### Code Removed

None — additive changes only.

---

## Notes for Subsequent Tasks

- **Task 2 (Embedding Pre-Comparison)**: Uses the resolved video entries' embeddings. No conflict.
- **Task 3 (Batch Individual Analysis)**: Operates on `videoContent` array from `_extractVideoContent`. No conflict.
- **Task 4 (Structured Dimensions)**: Synthesis prompt uses output from batch analysis. No conflict.
- **Task 5 (Section-Anchored Evidence)**: Uses section text from `_focusedRetrieval`. No conflict.
- **Task 6 (Topic-Free Divergence)**: Uses embeddings from resolved videos. No conflict.

---

## Design Decisions

### Why detect youtubeId by length + alphabet?

YouTube IDs are exactly 11 characters from `[A-Za-z0-9_-]`. UUIDs are 36 characters with hyphens at fixed positions. The length check (11 vs 36) is sufficient; the alphabet check adds safety against edge cases (e.g., an 11-char substring of a UUID is not a valid youtubeId).

### Why throw on hard cap instead of truncating?

Truncating silently would produce unexpected results — the user thinks they're comparing 8 videos but only 7 are used. Throwing forces the user to choose: reduce the set or use `/analyze` (which handles larger sets via library search).

### Why warn on soft cap instead of throwing?

5-7 videos are still usable, just with potential quality degradation. A warning lets the user proceed while setting expectations. The warning is emitted via `onProgress` so the UI can display it.
