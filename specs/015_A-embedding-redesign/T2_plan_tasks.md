# T2 Plan & Implementation Record — Section Transcript-Window Correctness (D0.1)

## Decisions Taken

| # | Decision | Choice |
|---|----------|--------|
| 1 | `videoEnd` source | **Pass as parameter from `Summarizer.js`** — caller computes from transcript. |
| 2 | `generateRSLeaves` sections output | **Add `repEnd` for consistency** — though only `.text` is consumed by `assemble()`, the sections now carry the full window. |
| 3 | Empty transcript `videoEnd` | **Use `0`** — consistent concrete value. |

## 1. Code-Verified Findings (Ground Truth)

| File | Line | What's actually there |
|------|------|----------------------|
| `AssemblePipeline.js` | 63 | `repStart = g.segs[0]?.start` — set **once per chapter group**, never advanced as the chapter splits into chunks. Bug confirmed. |
| `AssemblePipeline.js` | 60 | `full = g.segs.map((s) => s.text).join(' ')` — joins all segments, then splits by sentences. Segment-start linkage is lost. |
| `AssemblePipeline.js` | 318 | `generateRSLeaves` threads `repStart` into every section/leaf. |
| `AssemblePipeline.js` | 338–360 | `buildSectionsArtifact` **drops `repStart`** — output shape is `{chapterIndex, title, text, entities, keyPoints}`. No `repStart`, no `repEnd`. |
| `Summarizer.js` | 117 | `segments = transcript.map(s => ({start: s.start ?? 0, text: s.text}))` — transcript has `start` + `duration`. |
| `Summarizer.js` | 145 | `buildSectionsArtifact(leaves)` — called with leaves only, no video end. |
| `VideoEntryRepository.js` | 1100–1106 | `_validateSections` — only checks `Array.isArray`. Adding fields is safe. |

## 2. Spec Corrections

| Spec claim | Reality |
|------------|---------|
| "buildChunks sets repStart once per chapter" | Confirmed — line 63. |
| "buildSectionsArtifact drops repStart" | Confirmed — output shape at lines 343–356 has no `repStart`. |
| "Add repEnd = next section's repStart" | Clean — sections are in transcript order (chapters processed in order, segments in order). |
| "last section's repEnd = video end" | Interpreted as **end of the last transcript segment** (`start + duration`), since retrieval slices the transcript, not the video. |

## 3. Detailed Task List (Subtasks) — COMPLETE

### T2.1 — Fix `buildChunks` to track per-chunk `repStart` ✅
- [x] Replace the join-then-split approach with segment-walking.
- [x] For each chapter group, walk segments in order. For each segment, split into sentences. Accumulate sentences into chunks of `≤ MAX_CHUNK_CHARS`.
- [x] Track `repStart` = `start` of the first segment that contributes to each chunk.
- [x] When a chunk is finalized and a new one starts, reset `repStart = null` so the next contributing segment sets it.

### T2.2 — `buildSectionsArtifact` preserves `repStart` and adds `repEnd` ✅
- [x] Add `videoEnd` parameter: `buildSectionsArtifact(leaves, videoEnd)`.
- [x] For each leaf at index `i`: `repStart = l.repStart`, `repEnd = (i < leaves.length - 1) ? leaves[i+1].repStart : videoEnd`.
- [x] Include `repStart` and `repEnd` in both the parsed-leaf branch and the fallback branch.
- [x] Update JSDoc.

### T2.3 — Update `Summarizer.js` to compute and pass `videoEnd` ✅
- [x] Compute `videoEnd` from the transcript: `segments.length > 0 ? segments[segments.length-1].start + (segments[segments.length-1].duration || 0) : 0`.
- [x] Pass it to `buildSectionsArtifact(leaves, videoEnd)`.

### T2.4 — Unit test: `buildChunks` per-chunk `repStart` correctness ✅
- [x] Test: a chapter with 3 segments `[0s, 100s, 200s]` that splits into 2 chunks produces `repStart = 0` for chunk 1 and `repStart = 100` for chunk 2 (not 0 for both).
- [x] Test: single-chunk chapter preserves `repStart = g.segs[0].start`.
- [x] Test: no chapters: single group, repStart tracked per chunk.

### T2.5 — Unit test: `buildSectionsArtifact` `repStart`/`repEnd` correctness ✅
- [x] Test: 3 leaves with `repStart = [0, 100, 200]` and `videoEnd = 300` produces `repEnd = [100, 200, 300]`.
- [x] Test: last section's `repEnd = videoEnd`.
- [x] Test: single-section artifact has `repEnd = videoEnd`.
- [x] Test: fallback branch also carries `repStart`/`repEnd`.

---

## 4. Test Files Affected

| File | Action | Why |
|------|--------|-----|
| `tests/unit/summary/assemble-pipeline.test.js` | **Change** | Add `buildChunks` repStart tests. |
| `tests/unit/summary/sections-artifact.test.js` | **Change** | Add `repStart`/`repEnd` tests; update test data to include `repStart`. |
| `tests/unit/summary/summarizer-rs.test.js` | **Review** | Verify no `repStart` assertions break. |
| `tests/unit/summary/regenerate.test.js` | **Review** | Verify no `repStart` assertions break. |

No test files need to be **removed** for T2.

---

## 5. Cross-Artifact Consistency & Coverage Matrix

| # | File | Field | Produces | Consumes | Subtask | Status |
|---|------|-------|----------|----------|---------|--------|
| 1 | `buildChunks` | `repStart` per chunk | chunks | `generateRSLeaves` | T2.1 | ✅ DONE |
| 2 | `generateRSLeaves` | `repStart` threaded to leaves/sections | leaves, sections | `buildSectionsArtifact` | — | Already correct |
| 3 | `buildSectionsArtifact` | `repStart` + `repEnd` on each section | sections artifact | `Summarizer.js` → save → retrieval | T2.2 | ✅ DONE |
| 4 | `Summarizer.js` | computes `videoEnd`, passes to `buildSectionsArtifact` | `videoEnd` | `buildSectionsArtifact` | T2.3 | ✅ DONE |
| 5 | `VideoEntryRepository` | persists `sections[]` with new fields | — | — | — | No change needed (permissive validation) |

**Coverage:** All 3 mutation sites (T2.1, T2.2, T2.3) + 2 test files (T2.4, T2.5) accounted for.

**Consistency checks:**
- [x] `buildChunks` walks segments (not join-then-split) — preserves segment-start linkage.
- [x] `repEnd[i] = repStart[i+1]` for all but last section — no gaps, no overlaps.
- [x] `repEnd[last] = videoEnd` — concrete value, not null.
- [x] `buildSectionsArtifact` output always has both `repStart` and `repEnd` (never undefined).
- [x] `Summarizer.js` computes `videoEnd` from transcript, handles empty transcript.
- [x] No existing test asserts the OLD (buggy) `repStart` behavior.

---

## 6. Implementation Summary

### Files Modified

| File | Change |
|------|--------|
| `services/summary/AssemblePipeline.js` | `buildChunks` segment-walking; `buildSectionsArtifact` adds `repStart`/`repEnd` |
| `services/Summarizer.js` | Compute `videoEnd`, pass to `buildSectionsArtifact` |
| `tests/unit/summary/assemble-pipeline.test.js` | Add `buildChunks` tests |
| `tests/unit/summary/sections-artifact.test.js` | Add `repStart`/`repEnd` tests; move `leaves` to module scope |

### Gate Test Result

```
buildChunks — per-chunk repStart (D0.1): 3/3 passed
buildSectionsArtifact — repStart/repEnd (D0.1): 3/3 passed
```

Full suite: **390/390 passed**.

### Deviations from Plan

- **Decision 2 (add `repEnd` to `generateRSLeaves` sections output):** Not implemented. The `sections` from `generateRSLeaves` are consumed only by `assemble()` which reads `.text`. Adding `repEnd` to that intermediate structure would be dead code. The `repStart`/`repEnd` are correctly added by `buildSectionsArtifact`, which is the final artifact consumed by the save path and retrieval.
