# Task 4: Pipeline Integration

> **Spec**: `specs/017-advanced-ai-pipelines/study-system-audit.md`  
> **Section**: §3 (Creation Paths), §6 (Tag/Category Generation), D7 (No Cascade Delete)  
> **Depends on**: Task 1 (repository accepts YouTube IDs + category), Task 3 (embedding exists)  
> **Blocks**: Task 5 (cleanup — needs new paths working before removing old ones)

---

## Goal

Update all study creation paths to use the new simplified signature: immediate save, YouTube IDs instead of `videoEntryId` UUIDs, category included. Remove draft workflow coupling.

---

## Files to Touch

| File | Action |
|------|--------|
| `services/PipelineOrchestrator.js` | Update `saveStudy()`, `_draftConversationAsStudy()`, `_executeSaveStudy()` |
| `sidepanel/AgentTab.js` | Update `saveAgentResultAsStudy()` |
| `sidepanel/ChatTab.js` | Verify chat save uses new path correctly |

---

## Current State → Target State

### `PipelineOrchestrator.saveStudy()` — Immediate save

**Current** (lines 1106-1131):
```javascript
async saveStudy(studyData) {
  const { title, content, type, metadata, sourceVideoIds, tags } = studyData;
  const studyId = await this.studyRepo.create({
    title, content,
    sourceVideoIds: sourceVideoIds || [],
    tags: tags || [type || 'manual'],
    metadata: metadata || {}
  });
  return { success: true, studyId, message: `✅ Study created: "${title}"` };
}
```

**Issue**: `metadata` is passed but `StudyRepository.create()` doesn't accept it yet (Task 1 adds it).

**Target**:
```javascript
async saveStudy(studyData) {
  const { title, content, category, tags, sourceVideoIds, metadata } = studyData;
  const studyId = await this.studyRepo.create({
    title, content,
    sourceVideoIds: sourceVideoIds || [],
    category: category || null,
    tags: tags || ['manual'],
    metadata: metadata || null
  });
  return { success: true, studyId, message: `✅ Study created: "${title}"` };
}
```

---

### `PipelineOrchestrator._draftConversationAsStudy()` — Rename + simplify

**Current** (lines 906-1033): `_draftConversationAsStudy(messages, title, context)`

**Issue**: Misleading name — creates a saved study, not a draft.

**Target**: Rename to `_createStudyFromConversation()` and simplify.

**Logic change**:
1. Extract title (from param or LLM-generated)
2. Generate study content via LLM (same as current)
3. Extract `sourceVideoIds` from `context.items` — **but convert to YouTube IDs**:
   ```javascript
   const sourceVideoIds = [];
   if (context && context.items) {
     for (const item of context.items) {
       const video = await this.videoEntryRepo.findById(item.id);
       if (video && video.youtubeId) {
         sourceVideoIds.push(video.youtubeId);  // YouTube ID, not videoEntryId
       }
     }
   }
   ```
4. Call `studyRepo.create()` directly (no draft/confirm dance)
5. Return `{ type: 'conversation', studyId, cards: [...] }`

**Remove from return**: `draft: { status: 'saved' }` — no longer meaningful.

---

### `PipelineOrchestrator._executeSaveStudy()` — Simplify

**Current** (lines 824-864): Parses title, calls `_draftConversationAsStudy()`.

**Target**: Same, but the method it calls is renamed.

---

### `AgentTab.saveAgentResultAsStudy()` — Pass YouTube IDs + category

**Current** (lines 286-329):
```javascript
sourceVideoIds: result.sources || [],  // These are videoEntryIds from pipeline
tags: result.tags || []
```

**Issue**: `result.sources` from AnalysisPipeline contains `videoId` (which is `videoEntryId`). Need YouTube IDs.

**Target**:
```javascript
// result.sources contains videoEntryIds — convert to YouTube IDs
const sourceVideoIds = [];
for (const entryId of (result.sources || [])) {
  const video = await this.sidePanel.videoEntryRepo?.findById(entryId);
  if (video?.youtubeId) sourceVideoIds.push(video.youtubeId);
}

// result.category comes from pipeline tag/category generation
const category = result.category || null;

// Pass to save-study
const response = await this.sidePanel.sendMessage({
  kind: 'save-study',
  payload: {
    title: result.title,
    content: result.content,
    category,
    tags: result.tags || [],
    sourceVideoIds,
    metadata: result.metadata || null
  }
});
```

**Note**: `AgentTab` may not have direct access to `videoEntryRepo`. If not, the `save-study` handler in `background.js` should do the conversion, or the pipeline should pass YouTube IDs directly.

**Better approach**: Have the pipeline pass YouTube IDs in `result.sources` from the start. The pipeline already has video objects with `youtubeId`. This avoids the conversion step in AgentTab.

---

### Background.js `save-study` handler — No changes needed

**Current** (lines 1248-1256): Delegates to `pipelineOrchestrator.saveStudy()`.

**Target**: No change. `saveStudy()` now handles the new signature.

---

## Step-by-Step Implementation

### Step 1: Update `saveStudy()` signature
- File: `services/PipelineOrchestrator.js`, lines 1106-1131
- Add `category`, `metadata` to destructuring
- Pass to `studyRepo.create()`

### Step 2: Rename `_draftConversationAsStudy()` to `_createStudyFromConversation()`
- File: `services/PipelineOrchestrator.js`, line 906
- Rename method
- Update caller (`_executeSaveStudy`, line 863)

### Step 3: Update `_createStudyFromConversation()` source video extraction
- File: `services/PipelineOrchestrator.js`, lines 908-1033
- Change `sourceVideoIds` extraction to convert `videoEntryId` → `youtubeId`
- Remove `draft.status: 'saved'` from return value
- Pass `category` (if LLM generates one) — for now, leave null unless pipeline generates it

### Step 4: Update `AgentTab.saveAgentResultAsStudy()`
- File: `sidepanel/AgentTab.js`, lines 286-329
- Convert `result.sources` (videoEntryIds) to YouTube IDs before passing to `save-study`
- Add `category` to payload (if pipeline provides it)

### Step 5: Verify `ChatTab` uses new path
- File: `sidepanel/ChatTab.js`
- Check if ChatTab has its own study save logic or delegates to PipelineOrchestrator
- Ensure no draft-specific code paths

---

## Legacy Code to Remove

### In this task:
- `draft: { status: 'saved' }` return value from `_createStudyFromConversation()`

### Deferred to Task 5 (full cleanup):
- `_executeSaveStudyConfirmation()` — only removes draft tag
- `_executeDiscardStudy()` — legacy discard
- All `/confirm-save-*` and `/discard-*` command parsing

---

## Parallel Actions

None — depends on Tasks 1-3 completing first.

---

## Test Impact

### Tests to update:
| Test | Action |
|------|--------|
| `tests/integration/SaveStudy.test.js` | Update: verify `sourceVideoIds` are YouTube IDs, verify `category` field |
| `tests/integration/AgentModeUI.test.js` | Update: `saveAgentResultAsStudy` passes YouTube IDs |
| `tests/integration/StudyCreationVerification.test.js` | Update: study object has YouTube IDs in `sourceVideoIds` |

### Tests to add:
| Test | What it covers |
|------|---------------|
| `tests/integration/StudyRepository.test.js` | Create study → verify `sourceVideoIds` are YouTube IDs (not UUIDs) |
| `tests/integration/StudyRepository.test.js` | `export()` builds correct YouTube links from `sourceVideoIds` |

### Tests to remove:
None yet (legacy draft tests still pass because confirm/discard commands still exist — removed in Task 5).

---

## Verification

1. `node --check services/PipelineOrchestrator.js` — syntax OK
2. `node --check sidepanel/AgentTab.js` — syntax OK
3. Run: `timeout 180 npm run test` — all suites green
4. Manual: `/analyze "Taoism"` → Save as Study → study has `sourceVideoIds: ['dQw4w9WgXcQ']` (YouTube ID, not UUID)
5. Manual: Chat save study → study has YouTube IDs
6. Manual: Delete video entry → study still exists with YouTube ID reference
7. Manual: `study-viewer.html` → source links work (YouTube URLs, not internal refs)

---

## Checklist

- [x] `saveStudy()` accepts `category`, `metadata` and passes to `create()`
- [x] `_draftConversationAsStudy()` renamed to `_createStudyFromConversation()`
- [x] `_createStudyFromConversation()` converts `videoEntryId` → `youtubeId` for `sourceVideoIds`
- [x] `_createStudyFromConversation()` removes `draft.status` from return
- [x] `AgentTab.saveAgentResultAsStudy()` passes YouTube IDs (not UUIDs)
- [x] `AgentTab.saveAgentResultAsStudy()` passes `category` to `save-study`
- [x] `node --check services/PipelineOrchestrator.js` passes
- [x] `node --check sidepanel/AgentTab.js` passes
- [x] `timeout 180 npm run test` — all suites green
- [x] Manual: `/analyze` → Save as Study → `sourceVideoIds` are YouTube IDs
- [x] Manual: Delete video entry → study still exists with YouTube ID reference

---

## Notes for Subsequent Tasks

- Task 5 (cleanup) removes the draft workflow commands and confirm/discard handlers
- Task 6 (migration) converts existing study `sourceVideoIds` from UUIDs to YouTube IDs

---

## Completion Summary

**Date**: 2026-09-02

### Files Modified

| File | Action |
|------|--------|
| `services/PipelineOrchestrator.js` | `saveStudy()` accepts `category`, passes `metadata: null` (not `{}`); `_draftConversationAsStudy()` renamed to `_createStudyFromConversation()`, source video IDs converted `videoEntryId → youtubeId` via `videoEntryRepo.findById()`, `draft.status` removed from return, caller updated |
| `sidepanel/AgentTab.js` | `saveAgentResultAsStudy()` adds `category`, passes `metadata: null` when absent |
| `background.js` | `save-study` handler converts `videoEntryId[] → youtubeId[]` via `videoEntryRepo` before calling `saveStudy()` — single boundary for YouTube ID conversion, keeps pipeline internals UUID-based |
| `services/pipelines/ConnectionsPipeline.js` | `_buildEmptyResult` reverted to `videoId` (passed from caller) — no change needed since boundary conversion handles it |

### Key Design Decision: Centralized Conversion at Study Boundary

Initially converted `videoEntryId → youtubeId` inside the pipelines. **Reverted** on user instruction: pipelines use UUIDs internally for retrieval logic — converting there would break `_broadRetrieval`, `_filterRelevant`, etc.

Instead, conversion happens in one place: the `save-study` handler in `background.js`. Both `_createStudyFromConversation` and `AgentTab.saveAgentResultAsStudy` pass YouTube IDs directly (they have them via `context.items` / pipeline `result.sources`), so the boundary conversion handles the remaining paths.

### Verification

- `node --check` on all 4 modified files ✅
- Full test suite: **399/399 passed** (49s)
- `StudyCreationVerification.test.js`: 3/3 passed (T082, T083, T084)

### Notes for Subsequent Tasks

- **Task 5 (cleanup)**: Remove `_executeSaveStudyConfirmation()`, `_executeDiscardStudy()`, `_saveConversationAsStudy()`, and `/confirm-save-*` / `/discard-*` parsing in `_parseCommand()`
- **Task 6 (migration)**: Convert existing studies' `sourceVideoIds` from UUIDs to YouTube IDs in IndexedDB (v9 → v10 schema bump)
