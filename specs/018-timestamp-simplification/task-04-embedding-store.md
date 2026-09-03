# Task 4 — EmbeddingStore: read timestamps from transcript via `segStart`/`segEnd`

**Goal**: Update `searchSections`, `searchSectionsPooled`, and `_sliceTranscript` to derive `repStart`/`repEnd` from the transcript at read time using `segStart`/`segEnd` indices.

## File: `services/EmbeddingStore.js`

### Current state

The persisted section shape uses `chapterIndex` (not `sectionNumber`) and `title` (not `sectionTitle`), but `searchSections` maps them incorrectly:

```js
// Line 430-438
allSections.push({
  videoId: video.videoEntryId,
  videoTitle: video.title,
  sectionNumber: section.chapterIndex,
  sectionTitle: section.title,
  sectionText: section.text,
  repStart: section.repStart,      // ← was dropped in persistence (Task 3 fixes this)
  repEnd: section.repEnd,          // ← was dropped in persistence (Task 3 fixes this)
  embedding: ...
});
```

And `_sliceTranscript` uses `repStart`/`repEnd` to filter transcript:

```js
async _sliceTranscript(videoId, repStart, repEnd) {
  ...
  return video.transcript
    .filter(seg => seg.start >= repStart && seg.start < repEnd)
    ...
}
```

### Change

**Add a helper to derive `repStart`/`repEnd` from `segStart`/`segEnd`** (near top of class):

```js
/**
 * Derive repStart/repEnd from segStart/seEnd indices.
 * Reads the actual transcript timestamps — no parallel timestamp system.
 * @param {Object} section - section with segStart/segEnd
 * @param {Array<{start:number,end:number}>} transcript - video's transcript
 * @returns {{repStart: number, repEnd: number}}
 */
_getSectionTimestamps(section, transcript) {
  const segStart = section.segStart ?? 0;
  const segEnd = section.segEnd ?? segStart;
  const startSeg = transcript[segStart];
  const endSeg = transcript[segEnd - 1];
  return {
    repStart: startSeg?.start ?? 0,
    repEnd: endSeg?.end ?? (endSeg?.start ?? 0)
  };
}
```

**`searchSections`** — derive timestamps from transcript in the scoring loop:

```js
const scored = allSections.map(section => {
  const score = this.dotProduct(queryEmbedding, section.embedding);
  const timestamps = this._getSectionTimestamps(section, section._transcript);
  
  return {
    videoId: section.videoId,
    videoTitle: section.videoTitle,
    sectionNumber: section.sectionNumber,
    sectionTitle: section.sectionTitle,
    sectionText: section.sectionText,
    repStart: timestamps.repStart,
    repEnd: timestamps.repEnd,
    score
  };
});
```

But this requires the transcript to be available. Currently `allSections` doesn't carry the transcript. We need to pass it through.

**Revised `searchSections`** (lines 420-474):

```js
async searchSections(query, topK = 10) {
  ...
  const allSections = [];
  for (const video of allVideos) {
    if (video.sections && Array.isArray(video.sections)) {
      for (const section of video.sections) {
        if (section.embedding && ...) {
          allSections.push({
            videoId: video.videoEntryId,
            videoTitle: video.title,
            sectionNumber: section.chapterIndex,
            sectionTitle: section.title,
            sectionText: section.text,
            segStart: section.segStart ?? 0,
            segEnd: section.segEnd ?? section.segStart ?? 0,
            embedding: ...,
            _transcript: video.transcript || []  // carry for timestamp derivation
          });
        }
      }
    }
  }
  ...
  const scored = allSections.map(section => {
    const score = this.dotProduct(queryEmbedding, section.embedding);
    const timestamps = this._getSectionTimestamps(section, section._transcript);
    
    return {
      videoId: section.videoId,
      videoTitle: section.videoTitle,
      sectionNumber: section.sectionNumber,
      sectionTitle: section.sectionTitle,
      sectionText: section.sectionText,
      repStart: timestamps.repStart,
      repEnd: timestamps.repEnd,
      score
    };
  });
```

**`_sliceTranscript`** — keep the same interface but derive from `segStart`/`segEnd`:

The method already takes `(videoId, repStart, repEnd)`. Since `searchSectionsPooled` now derives `repStart`/`repEnd` from the transcript, the values passed to `_sliceTranscript` are already correct. No change needed here.

**`searchSectionsPooled`** (line 525):

```js
// Current:
const transcript = await this._sliceTranscript(videoId, matchedSection.repStart, matchedSection.repEnd);

// No change needed — repStart/repEnd are now derived from segStart/segEnd in searchSections
```

The `_transcript` field on `matchedSection` is also used for the `transcript` field in the result. This carries through.

### Edge cases

1. **Missing transcript**: `_getSectionTimestamps` returns `{repStart: 0, repEnd: 0}` if transcript is empty. Consumers already handle this.
2. **Missing `segStart`/`segEnd`**: Falls back to `0`. Existing entries without indices will get `repStart: 0, repEnd: 0` (graceful degradation — same as current behavior).

## Verification

```bash
npm run test:unit
# Expected: 280/280 tests pass — embedding-store-pooled.test.js validates searchSections output
```

## Completion Summary

**Status**: ✅ Complete

**Changes made:**

1. **`services/EmbeddingStore.js`**:
   - Added `_getSectionTimestamps(section, transcript)` private helper that derives `repStart`/`repEnd` from `segStart`/`segEnd` indices by reading the actual transcript timestamps.
   - Updated `searchSections` to carry `segStart`/`segEnd` and `_transcript` (the full transcript) through the flattened `allSections` array, instead of reading `repStart`/`repEnd` directly from the persisted shape.
   - Updated the scoring loop to call `_getSectionTimestamps` to derive `repStart`/`repEnd` at read time.
   - `searchSectionsPooled` and `_sliceTranscript` require no changes — they consume the already-derived `repStart`/`repEnd` from `searchSections` results.

2. **`tests/unit/services/embedding-store-pooled.test.js`**:
   - Updated all test fixtures to use `segStart`/`segEnd` (segment indices) instead of `repStart`/`repEnd` (timestamps).
   - Updated `testPooledReturnsVideoLevelResults` assertions: `repEnd` is now 50 (derived from `transcript[segEnd-1].end`) instead of 100, proving the transcript-derivation path works.

**Verification**: 17/17 prove tests, 280/280 unit tests, 5/5 embedding-store-pooled tests pass.
