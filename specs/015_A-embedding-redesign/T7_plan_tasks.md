# T7 Plan — Delete Regression Test

## 1. Code-Verified Findings (Ground Truth)

### 1.1 The delete cascade

| Step | File:Line | What actually happens |
|------|-----------|----------------------|
| Delete entry | `VideoEntryRepository.js:446-478` | `delete(videoEntryId)` — finds video, decrements tag/category usage, **calls `transcriptChunkRepo.deleteChunks(video.videoEntryId)`** (line 470), deletes the entry |
| Delete chunks | `TranscriptChunkRepository.js:218-247` | `deleteChunks(videoId)` — reads all chunks for video, deletes one-by-one in a transaction |
| Chunk lookup | `TranscriptChunkRepository.js:227` | `getChunksByVideoId(videoId)` — used to count chunks before delete |

### 1.2 Spec claim vs. reality

| Spec | Reality | Verdict |
|------|---------|---------|
| "Assert chunk cascade" | The cascade exists at `VideoEntryRepository.js:469-471` — `deleteChunks` is called before `db.delete('videoEntries', ...)` | ✅ Code is correct — test is the gap |
| "No code change expected" | Confirmed — T7 is test-only | ✅ Accurate |

---

## 2. Detailed Task List (Subtasks)

### T7.1 — Write regression test
- [x] Add `testDeleteCascadesChunks()` to `tests/unit/models/data-models.test.js`
- [x] Create a video with transcript chunks via `transcriptChunkRepo.saveChunks()`
- [x] Verify chunks exist (`getChunkCount > 0`)
- [x] Delete the video via `videoRepo.delete()`
- [x] Assert chunks are gone (`getChunkCount === 0`)

### T7.2 — Run full suite
- [x] `cd /media/theww/AI/Projects/Plugins/Chrome/YTExtention && timeout 180 npm run test` → all pass.

### T7.3 — Update artifacts
- [x] Mark T7 complete in `IMPLEMENTATION_SUMMARY`.

---

## 3. Test Files Affected

| File | Action | Why |
|------|--------|-----|
| `tests/unit/models/data-models.test.js` | **Change** | Add `testDeleteCascadesChunks()` method |

---

## 4. Implementation Record

### 4.1 What was done

1. **Added `testDeleteCascadesChunks()` to `data-models.test.js`**:
   - Creates a video entry
   - Saves transcript chunks for the video
   - Verifies chunks exist (`getChunkCount > 0`)
   - Deletes the video via `videoRepo.delete()`
   - Asserts chunks are gone (`getChunkCount === 0`)

2. **Ran full suite** — **390/390 passed** (no regressions).

### 4.2 Deviations from plan

None.

### 4.3 Test results

| Run | Result |
|-----|--------|
| Full suite | **390/390 passed** |

### 4.4 Subtask status

- [x] T7.1 — Regression test written
- [x] T7.2 — Full suite: 390/390 passed
- [x] T7.3 — Artifacts updated
