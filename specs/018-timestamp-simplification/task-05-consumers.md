# Task 5 — Consumers: derive timestamps from transcript

**Goal**: Update all consumers that read `repStart`/`repEnd` from sections to derive them from the transcript using `segStart`/`segEnd`.

## Files

### 5a. `lib/ContextSelector.js` (lines 184-185)

**Current**:
```js
repStart: v.matchedSection?.repStart,
repEnd: v.matchedSection?.repEnd,
```

**Change** — derive from transcript:
```js
repStart: v.matchedSection?.segStart != null && v.transcript
  ? v.transcript[v.matchedSection.segStart]?.start ?? 0
  : v.matchedSection?.repStart ?? 0,
repEnd: v.matchedSection?.segEnd != null && v.transcript
  ? (v.transcript[v.matchedSection.segEnd - 1]?.end ?? v.transcript[v.matchedSection.segEnd - 1]?.start ?? 0)
  : v.matchedSection?.repEnd ?? 0,
```

### 5b. `services/pipelines/AnalysisPipeline.js` (line 739)

**Current**:
```js
`  § ${s.title || `Section ${j + 1}`} (${this._formatTimestamp(s.repStart)}): ${s.text.substring(0, 200)}`
```

**Change** — derive from `segStart`:
```js
`  § ${s.title || `Section ${j + 1}`} (${this._formatTimestamp(s.segStart != null ? this._transcript?.[s.segStart]?.start ?? 0 : s.repStart ?? 0)}): ${s.text.substring(0, 200)}`
```

But this requires `_transcript` to be available in the method. Let me check the method signature.

**`_formatSectionEvidence(videoContent)`** (line 733) — `videoContent` is an array of video objects. Each video has `sections` and `transcript`. So we can pass the transcript through.

**Change**:
```js
_formatSectionEvidence(videoContent) {
  return videoContent.map((vc, i) => {
    const sections = vc.sections || [];
    const transcript = vc.transcript || [];
    if (sections.length === 0) return null;

    return `VIDEO ${i + 1} ("${vc.title}"):\n${sections.map((s, j) => {
      const start = s.segStart != null ? transcript[s.segStart]?.start ?? 0 : (s.repStart ?? 0);
      return `  § ${s.title || `Section ${j + 1}`} (${this._formatTimestamp(start)}): ${s.text.substring(0, 200)}`;
    }).join('\n')}`;
  }).filter(Boolean).join('\n\n');
}
```

### 5c. `services/pipelines/AnalysisPipeline.js` (lines 1380-1381, 1563)

**Current** (concept coverage):
```js
sectionScores.push({
  videoId: video.videoEntryId,
  videoTitle: video.title,
  sectionTitle: section.title,
  score,
  repStart: section.repStart,
  repEnd: section.repEnd
});
```

**Change** — derive from transcript:
```js
const transcript = video.transcript || [];
const timestamps = section.segStart != null
  ? {
      repStart: transcript[section.segStart]?.start ?? 0,
      repEnd: transcript[section.segEnd - 1]?.end ?? transcript[section.segEnd - 1]?.start ?? 0
    }
  : { repStart: section.repStart ?? 0, repEnd: section.repEnd ?? 0 };

sectionScores.push({
  videoId: video.videoEntryId,
  videoTitle: video.title,
  sectionTitle: section.title,
  score,
  repStart: timestamps.repStart,
  repEnd: timestamps.repEnd
});
```

**Current** (near-match):
```js
nearMatches.push({
  videoId: video.videoEntryId,
  videoTitle: video.title,
  sectionTitle: section.title,
  score,
  repStart: section.repStart
});
```

**Change**:
```js
const start = section.segStart != null
  ? (video.transcript?.[section.segStart]?.start ?? 0)
  : (section.repStart ?? 0);

nearMatches.push({
  videoId: video.videoEntryId,
  videoTitle: video.title,
  sectionTitle: section.title,
  score,
  repStart: start
});
```

### 5d. `services/ConnectionDiscovery.js` (lines 460-461, 558-559)

**Current**:
```js
sourceRepStart: srcSection.repStart,
targetRepStart: candSection.repStart,
```

**Change** — derive from transcript:
```js
sourceRepStart: this._getSectionStart(srcSection, srcTranscript),
targetRepStart: this._getSectionStart(candSection, candTranscript),
```

Add a helper:
```js
_getSectionStart(section, transcript) {
  if (section.segStart != null && transcript?.[section.segStart]) {
    return transcript[section.segStart].start ?? 0;
  }
  return section.repStart ?? 0;
}
```

## Verification

```bash
npm run test:unit
# Expected: 280/280 tests pass
```

## Completion Summary

**Status**: ✅ Complete

**Changes made:**

1. **`lib/ContextSelector.js`** — No change needed. The `repStart`/`repEnd` on `v.matchedSection` are already correctly derived from the transcript by `searchSections` (Task 4). The `v.transcript` field is the *sliced* window (not the full transcript), so indexing by `segStart` would be wrong.

2. **`services/pipelines/AnalysisPipeline.js`**:
   - `_formatSectionEvidence`: Now reads `vc.video.transcript` and derives display timestamp from `segStart` (falls back to `repStart` for legacy entries).
   - Concept coverage (`_analyzeConceptCoverage`): Derives `repStart`/`repEnd` from `video.transcript` using `segStart`/`segEnd` indices.
   - Near-match (`_findNearMatchSections`): Derives `repStart` from `video.transcript[segStart].start`.

3. **`services/ConnectionDiscovery.js`**:
   - Added `_getSectionStart(section, transcript)` private helper that derives `repStart` from `segStart` using the video's transcript, falling back to `repStart` for legacy entries.
   - Updated both `findConceptBridgeConnections` and `enrichConnectionsWithSectionEvidence` to use the helper with `sourceVideo.transcript`/`candidate.transcript`/`targetVideo.transcript`.

**Verification**: 17/17 prove tests, 280/280 unit tests pass.
