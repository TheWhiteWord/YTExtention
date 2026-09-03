# Spec 018 — Timestamp Simplification

## Problem

The current `repStart`/`repEnd` system:

1. **Computed in `buildChunks`**: `repStart = seg.start` of the first segment that contributed to a chunk. Correct in isolation.
2. **Derived in `buildSectionsArtifact`**: `repEnd[i] = repStart[i+1]`, `repEnd[last] = videoEnd`. Adds a derivation layer.
3. **`videoEnd` is computed wrong** (`Summarizer.js:118`): `segments[last].start + (segments[last].duration || 0)` — but the `.map()` on line 117 strips `end` and `duration` off the segments, so `duration` is always `undefined`. `videoEnd` = last segment's **start**, not its end.
4. **Not persisted**: `PreviewDataTransformer._transformAIInsights` and the live `generateAIInsights` path both map sections to a shape that omits `repStart`/`repEnd`. The computed values are lost before `create()`.
5. **Consumers then read missing fields**: all the consumers listed above get `undefined`.

The transcript already carries `{ start, end, text }` per segment. Every section is built from a contiguous range of segments. The timestamps are already there — we just don't preserve the link.

## Design

**Sections store the segment index range they were built from.** Timestamps are read from the transcript at read time.

### Chunking invariant: segment boundaries only

The current `buildChunks` splits segments into sentences, then reassembles them into chunks — losing the segment-start linkage and requiring `repStart` tracking. The new approach: **chunks are built by appending whole segments until the next segment would exceed `MAX_CHUNK_CHARS`, then flushing.** This guarantees:

- Every chunk contains complete segments (no mid-segment splits)
- Section boundaries == segment boundaries
- `segStart`/`segEnd` are trivially correct (first/last segment index)
- No sentence splitting needed

### Section shape (persisted)

```js
{
  chapterIndex: 0,
  chapterTitle: "Introduction",
  title: "The Core Idea",
  text: "TOPIC: The Core Idea\nKEY POINTS:\n- ...",
  entities: ["GPT-4", "transformers"],
  keyPoints: ["point 1", "point 2"],
  // NEW: segment index range (inclusive start, exclusive end, like Array.slice)
  segStart: 5,   // first transcript segment index that contributed
  segEnd: 12,    // one past the last contributing segment
  // embedding, contentHash, etc. unchanged
}
```

### Deriving timestamps at read time

```js
// Display timestamp
function sectionDisplayStart(section, transcript) {
  return transcript[section.segStart]?.start ?? 0;
}

// Verbatim span (for deep-link / jump-to-player)
function sectionVerbatim(section, transcript) {
  return transcript.slice(section.segStart, section.segEnd);
}

// End timestamp (for display ranges like "0:00–2:05")
function sectionDisplayEnd(section, transcript) {
  const endSeg = transcript[section.segEnd - 1];
  return endSeg?.end ?? (endSeg?.start ?? 0);
}
```

### What changes

| File | Change |
|------|--------|
| `AssemblePipeline.js` `buildChunks` | Track `segStart`/`segEnd` indices per chunk instead of `repStart` |
| `AssemblePipeline.js` `buildSectionsArtifact` | Read `segStart`/`segEnd` from leaves, pass through to sections |
| `Summarizer.js` | Remove `videoEnd` computation (no longer needed) |
| `EmbeddingStore.js` `_sliceTranscript` | Accept section + transcript, slice by `segStart`/`segEnd` |
| `EmbeddingStore.js` `searchSections`/`searchSectionsPooled` | Derive display timestamps from transcript for search results |
| `AnalysisPipeline.js` `_formatSectionEvidence` | Derive display timestamp from transcript |
| `AnalysisPipeline.js` concept coverage | Derive `repStart`/`repEnd` from transcript for scores |
| `ConnectionDiscovery.js` | Derive `repStart` from transcript |
| `ContextSelector.js` | Derive `repStart`/`repEnd` from transcript |
| `PreviewDataTransformer.js` | Copy `segStart`/`segEnd` to persisted shape |
| `background.js` generateAIInsights | Copy `segStart`/`segEnd` to persisted shape |

### Migration

Existing entries without `segStart`/`segEnd` can be backfilled: re-run `buildSectionsArtifact` with the stored transcript, or compute indices by matching section text against transcript segments. For now, new entries get the fields; consumers handle missing fields gracefully (fall back to `repStart`/`repEnd` or display `unknown`).

## Why this is simpler

1. **No `videoEnd` computation** — no bug surface.
2. **No `repEnd` derivation step** — `repEnd` was always just `repStart` of the next section, which is `transcript[nextSegStart].start`, which is trivially derivable.
3. **No parallel timestamp store** — transcript is the single source of truth.
4. **Sections are self-describing** — given a section and its transcript, you can always derive timestamps, verbatim text, and display labels.
5. **Consumers get simpler** — they read indices once, derive what they need.

## Isolated proof — VALIDATED

See `prove-isolated.mjs`. **17/17 tests pass** on real YouTube data:

| Fixture | Segments | Chapters | Result |
|---------|----------|----------|--------|
| `rock-vs-water-transcript.json` | 227 | 0 (no chapters) | ✅ 9/9 tests pass |
| `ai-news-transcript-chapters.json` | 338 | 9 (real YouTube chapters) | ✅ 8/8 tests pass |

**What was proven on real data:**

1. **`videoEnd` bug confirmed**: Current system reports last repEnd = 611s (rock) and 787.56s (ai-news). Actual transcript end = 614.48s and 790.64s. Off by 3-4 seconds because `Summarizer.js:117` strips `end`/`duration` before computing `videoEnd`.

2. **Chapter-aware path works**: 9 real YouTube chapters → 9 chunks, all segments stay within chapter boundaries. No synthetic test data.

3. **Segment-boundary invariant**: No chunk splits a segment. Every chunk text == concatenation of its segments.

4. **Full coverage**: All 227 + 338 segments accounted for, no gaps, no overlaps.

5. **Display format preserved**: `§ Intro (0:00)` instead of `§ Section 1 (0:00)` — chapter titles flow through naturally.

## Implementation tasks

| Task | File(s) | Goal |
|------|---------|------|
| 1 | `AssemblePipeline.js` | Core chunking: segment-boundary invariant |
| 2 | `Summarizer.js` | Remove `videoEnd` computation |
| 3 | `PreviewDataTransformer.js`, `background.js` | Persistence: carry `segStart`/`segEnd` |
| 4 | `EmbeddingStore.js` | Read timestamps from transcript via `segStart`/`segEnd` |
| 5 | `ContextSelector.js`, `AnalysisPipeline.js`, `ConnectionDiscovery.js` | Consumers: derive timestamps from transcript |
| 6 | Test files | Update fixtures and assertions |

## Verification

After each task:

```bash
node specs/018-timestamp-simplification/prove-isolated.mjs
# Expected: 17/17 tests pass

npm run test:unit
# Expected: 280/280 tests pass
```
