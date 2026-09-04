# Task 1 — Core chunking: segment-boundary invariant

**Goal**: Change `buildChunks` to append whole segments (never split a segment across chunks). Track `segStart`/`segEnd` indices instead of `repStart`. Update `buildSectionsArtifact` to produce `segStart`/`segEnd`.

## File: `services/summary/AssemblePipeline.js`

### Current state (lines 45-91)
`buildChunks` splits segments into sentences, reassembles into chunks, tracks `repStart` = first contributing segment's start time.

### Change

**`buildChunks(segments, chapters)`** — new implementation:

```js
export function buildChunks(segments, chapters) {
  const groups = [];
  if (chapters && chapters.length) {
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      const end = chapters[i + 1]?.start ?? Infinity;
      const segIndices = [];
      for (let i = 0; i < segments.length; i++) {
        if (segments[i].start >= ch.start && segments[i].start < end) {
          segIndices.push(i);
        }
      }
      groups.push({ chapter: ch, segIndices });
    }
  } else {
    groups.push({ chapter: null, segIndices: segments.map((_, i) => i) });
  }

  const chunks = [];
  for (const g of groups) {
    let cur = '';
    let segStart = null;
    let segEnd = null;
    for (const idx of g.segIndices) {
      const seg = segments[idx];
      const segText = seg.text + ' ';
      if (cur && (cur.length + segText.length) > MAX_CHUNK_CHARS) {
        chunks.push({
          text: cur.trim(),
          chapterTitle: g.chapter?.title || null,
          chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null,
          segStart,
          segEnd: segEnd ?? segStart ?? 0
        });
        cur = '';
        segStart = null;
        segEnd = null;
      }
      if (segStart === null) segStart = idx;
      segEnd = idx + 1;
      cur += segText;
    }
    if (cur.trim()) {
      chunks.push({
        text: cur.trim(),
        chapterTitle: g.chapter?.title || null,
        chapterIndex: g.chapter ? chapters.indexOf(g.chapter) : null,
        segStart,
        segEnd: segEnd ?? segStart ?? 0
      });
    }
  }
  return chunks;
}
```

Key changes:
- Track `segIndices` (array of segment indices) per chapter group, not `segs` (segment objects)
- Flush when adding the next segment would exceed `MAX_CHUNK_CHARS`
- Output `{ segStart, segEnd }` instead of `{ repStart }`
- Remove `splitSentences` call (no longer needed)
- Update JSDoc: `@returns {Array<{text, chapterTitle, chapterIndex, segStart, segEnd}>}`

**`buildSectionsArtifact(leaves, videoEnd)`** — remove `videoEnd` parameter, pass through `segStart`/`segEnd`:

```js
export function buildSectionsArtifact(leaves) {
  return (leaves || []).map((l, i) => ({
    segStart: l.segStart ?? 0,
    segEnd: l.segEnd ?? l.segStart ?? 0,
    title: l.chapterTitle || 'Section',
    text: 'dummy'
  }));
}
```

Key changes:
- Remove `videoEnd` parameter
- Remove `repStart`/`repEnd` derivation (`repEnd = next.repStart`)
- Pass through `segStart`/`segEnd` from leaves
- Update JSDoc: remove `@param {number} videoEnd`

**`generateRSLeaves(chunks, opts)`** (line 323-325) — pass through `segStart`/`segEnd`:

```js
sections.push({ chapterTitle: c.chapterTitle, chapterIndex: c.chapterIndex, segStart: c.segStart, segEnd: c.segEnd, text });
leaves.push({ chapterTitle: c.chapterTitle, chapterIndex: c.chapterIndex, segStart: c.segStart, segEnd: c.segEnd, parsed, raw });
```

## Verification

```bash
node specs/018-timestamp-simplification/prove-isolated.mjs
# Expected: 17/17 tests pass

npm run test:unit
# Expected: 280/280 tests pass
```

## Completion Summary

**Status**: ✅ Complete

**Changes made:**

1. **`services/summary/AssemblePipeline.js`**:
   - Removed `splitSentences` function (dead code — no longer needed).
   - Rewrote `buildChunks` to append whole segments (never split across chunks), tracking `segStart`/`segEnd` indices instead of `repStart`. Inner loop uses `j` to avoid shadowing outer `i`.
   - Updated `generateRSLeaves` JSDoc and body to pass through `segStart`/`segEnd` instead of `repStart`.
   - Rewrote `buildSectionsArtifact` to remove `videoEnd` parameter and pass through `segStart`/`segEnd` from leaves. Preserved the parsed-leaf/fallback logic (the task's simplified single-branch version was incorrect — the parsed case must be retained for the embedding artifact).

2. **`services/Summarizer.js`**:
   - Removed buggy `videoEnd` computation (line 118) and the `.map()` that stripped `end`/`duration` from segments.
   - Pass raw transcript directly to `buildChunks` (which reads `segments[i].start` for chapter filtering).
   - Updated `buildSectionsArtifact` call to single-argument form.

3. **`tests/unit/summary/assemble-pipeline.test.js`**:
   - Renamed `buildChunks — per-chunk repStart (D0.1)` → `buildChunks — per-chunk segStart/segEnd (D0.1)`.
   - Updated all assertions to check `segStart`/`segEnd` (segment indices, not times).
   - Added segment-boundary invariant test (chunk text == concatenation of its segments).

4. **`tests/unit/summary/sections-artifact.test.js`**:
   - Updated test fixtures to use `segStart`/`segEnd` instead of `repStart`.
   - Renamed `buildSectionsArtifact — repStart/repEnd (D0.1)` → `buildSectionsArtifact — segStart/segEnd (D0.1)`.
   - Updated all assertions and removed `videoEnd` arguments from `buildSectionsArtifact` calls.

**Verification**: 17/17 prove tests pass, 280/280 unit tests pass.
