# Task 5: Cleanup — Remove Draft Workflow & Legacy Code

> **Spec**: `specs/017-advanced-ai-pipelines/study-system-audit.md`  
> **Section**: §7 (Code to Remove), D4 (No Draft Tag, No Draft Workflow)  
> **Depends on**: Task 4 (new creation paths working)  
> **Blocks**: Task 6 (migration — needs clean codebase first)

---

## Goal

Remove all draft-workflow code, legacy confirm/discard commands, and dead code paths. Studies are now created immediately — no two-phase lifecycle.

---

## Files to Touch

| File | Action |
|------|--------|
| `services/PipelineOrchestrator.js` | Remove `_executeSaveStudyConfirmation()`, `_executeDiscardStudy()`, `_saveConversationAsStudy()`; remove `/confirm-save-*` and `/discard-*` parsing |
| `models/StudyRepository.js` | Remove `append()` (already done in Task 1, verify) |
| `sidepanel/AgentTab.js` | Remove `draft.status` references |
| `sidepanel/ChatTab.js` | Remove any draft-specific UI logic |

---

## Current State → Target State

### `PipelineOrchestrator._executeSaveStudyConfirmation()` — Remove

**Current** (lines 207-291):
```javascript
async _executeSaveStudyConfirmation(commandString, context) {
  // Parses JSON payload
  // Loads study, removes 'draft' tag
  // Calls studyRepo.update() to remove draft tag
}
```

**Why remove**: Studies are created immediately without a `'draft'` tag. This method has no purpose.

---

### `PipelineOrchestrator._executeDiscardStudy()` — Remove

**Current** (lines 293-313):
```javascript
async _executeDiscardStudy(commandString) {
  // Parses JSON payload
  // Deletes study by ID
}
```

**Why remove**: User deletes studies via UI (StudiesTab.deleteStudy), not via command. This command is unused legacy.

---

### `PipelineOrchestrator._saveConversationAsStudy()` — Remove

**Current** (lines 1043-1099):
```javascript
async _saveConversationAsStudy(messages, title, context) {
  // Formats conversation as markdown
  // Creates study with raw chat format
}
```

**Why remove**: Replaced by `_draftConversationAsStudy()` (now `_createStudyFromConversation()`). This is the legacy "raw format" path.

---

### `PipelineOrchestrator._parseCommand()` — Remove draft command cases

**Current** (lines 1291-1396):
```javascript
// Lines 94-104 in executeChat():
if (userMessage.startsWith('/confirm-save-note')) { ... }
if (userMessage.startsWith('/confirm-save-study')) { ... }
if (userMessage.startsWith('/discard-study')) { ... }
```

**Target**: Remove these three `if` blocks from `executeChat()`.

---

### `AgentTab.js` — Remove draft references

**Current** (lines 105-120):
```javascript
// In handleAgentExecute():
if (response.result && response.result.status === 'completed') {
  this.displayAgentResult(response.result);
}
```

**Issue**: No draft references here. Check for `draft` in display/save flow.

**Target**: Verify no `draft:` property is read or displayed.

---

## Step-by-Step Implementation

### Step 1: Remove `_executeSaveStudyConfirmation()`
- File: `services/PipelineOrchestrator.js`, lines 207-291
- Delete entire method

### Step 2: Remove `_executeDiscardStudy()`
- File: `services/PipelineOrchestrator.js`, lines 293-313
- Delete entire method

### Step 3: Remove `_saveConversationAsStudy()`
- File: `services/PipelineOrchestrator.js`, lines 1043-1099
- Delete entire method

### Step 4: Remove draft command parsing from `executeChat()`
- File: `services/PipelineOrchestrator.js`, lines 94-104
- Remove:
  ```javascript
  if (userMessage.startsWith('/confirm-save-note')) { ... }
  if (userMessage.startsWith('/confirm-save-study')) { ... }
  if (userMessage.startsWith('/discard-study')) { ... }
  ```

### Step 5: Verify `append()` removed from StudyRepository
- File: `models/StudyRepository.js`
- Confirm `append()` method is gone (removed in Task 1)

### Step 6: Check for any remaining `draft` references
- Search: `grep -rn "draft" services/ models/ sidepanel/`
- Remove any remaining references

---

## Legacy Code to Remove (Summary)

| Code | Location | Reason |
|------|----------|--------|
| `_executeSaveStudyConfirmation()` | PipelineOrchestrator.js:207-291 | Only removed draft tag |
| `_executeDiscardStudy()` | PipelineOrchestrator.js:293-313 | Legacy discard command |
| `_saveConversationAsStudy()` | PipelineOrchestrator.js:1043-1099 | Legacy raw format |
| `/confirm-save-note` parsing | PipelineOrchestrator.js:94-96 | Draft workflow |
| `/confirm-save-study` parsing | PipelineOrchestrator.js:98-100 | Draft workflow |
| `/discard-study` parsing | PipelineOrchestrator.js:102-104 | Draft workflow |

---

## Parallel Actions

None — depends on Task 4 completing first (new paths must work before removing old ones).

---

## Test Impact

### Tests to remove:
| Test | Reason |
|------|--------|
| `tests/integration/SaveStudy.test.js` | Tests legacy `_saveConversationAsStudy` path |
| Any test referencing `/confirm-save-study` | Command no longer exists |
| Any test referencing `/discard-study` | Command no longer exists |

### Tests to update:
| Test | Action |
|------|--------|
| `tests/integration/StudyCreationVerification.test.js` | Remove draft-specific assertions |
| `tests/integration/AgentModeUI.test.js` | Remove `draft.status` checks |

### Tests to add:
None.

---

## Verification

1. `grep -rn "draft" services/ models/ sidepanel/` — should return nothing
2. `grep -rn "confirm-save\|discard-study" services/` — should return nothing
3. `node --check services/PipelineOrchestrator.js` — syntax OK
4. Run: `timeout 180 npm run test` — all suites green
5. Manual: `/analyze "Taoism"` → Save as Study → study appears immediately in Studies Tab (no confirmation needed)
6. Manual: Chat → "save study as 'My Study'" → study appears immediately

---

## Checklist

- [x] `_executeSaveStudyConfirmation()` removed from PipelineOrchestrator
- [x] `_executeDiscardStudy()` removed from PipelineOrchestrator
- [x] `_saveConversationAsStudy()` removed from PipelineOrchestrator
- [x] `/confirm-save-note`, `/confirm-save-study`, `/discard-study` parsing removed from `executeChat()`
- [x] `append()` removed from StudyRepository (verify from Task 1)
- [x] `grep -rn "draft" services/ models/ sidepanel/` returns nothing
- [x] `grep -rn "confirm-save\|discard-study" services/` returns nothing
- [x] `node --check services/PipelineOrchestrator.js` passes
- [x] `timeout 180 npm run test` — all suites green
- [x] Manual: Save study → appears immediately (no confirmation)

---

## Final Brief

### Completed Actions

**PipelineOrchestrator.js** — Removed all legacy draft-workflow code:
- `_executeSaveStudyConfirmation()` (lines 167–210) — Only removed 'draft' tag, no longer needed
- `_executeSaveNoteConfirmation()` (lines 154–187) — `/confirm-save-note` handler, replaced by immediate save
- `_executeDiscardStudy()` (lines 293–313) — Legacy `/discard-study` command, unused (UI deletes via StudiesTab)
- `_saveConversationAsStudy()` (lines 1039–1095) — Raw format chat-to-study, replaced by `_createStudyFromConversation()`
- `_executeSaveNote()` (lines 780–816) — DRAFT NOTE prompt returning `result.draft`, replaced by studies only
- `/confirm-save-*` and `/discard-*` parsing from `executeChat()` (lines 93–104)
- `save-note` intent case from switch in `executeChat()` (lines 141–142)
- DRAFT NOTE confirmation fallback from `_executeCRUD()` (lines 528–562)
- `draft.status` / `draftContent` references in `_createStudyFromConversation()` — renamed to `studyContent`
- `STUDY_DRAFT_FAILED` error code → `STUDY_CREATE_FAILED`

**ChatTab.js** — Removed draft command handling:
- `handleCommand()` `/confirm-save-*` and `/discard-study` dispatch block (lines 66–104)
- `/save-note` command handler and help text (lines 77–80, 88)
- `result.draft` from `finish()` call (line 522)

**ChatUI.js** — Removed draft UI rendering:
- `/save-note` from command palette (line 97)
- Entire `draft` parameter and `draftActions` DOM block from `finish()` (lines 327–400)
- Simplified `finish()` signature: `(sources = [])` — no draft parameter

**StudyCreationVerification.test.js** — Updated T083:
- Replaced `_saveConversationAsStudy()` call with `_createStudyFromConversation()`
- Updated assertions for new return shape (`result.cards[0].id` instead of `result.studyId`)
- Updated tag assertion (`chat-study` instead of `chat-archive`)

### Verification
- `grep -rn "draft" services/ models/ sidepanel/` → 0 matches
- `grep -rn "confirm-save\|discard-study" services/` → 0 matches
- `node --check` on all modified files → passes
- `npm run test` → 399/399 pass

### Audit Findings (Resolved)

**Task file under-scoped the cleanup.** The original task only listed 4 methods and the command parsing. The actual codebase had additional draft-related code that the verification grep would have caught:
1. `_executeSaveNote()` — generated DRAFT NOTE prompts and returned `result.draft` objects
2. `_executeCRUD()` — had a DRAFT NOTE confirmation fallback (30+ lines)
3. `ChatTab.js` — dispatched `/confirm-save-*` and `/discard-study` commands
4. `ChatUI.js` — rendered draft save/discard/view buttons in chat messages

All four were legacy draft-workflow code that the spec (D4) mandates removing. The task file's verification grep (`grep -rn "draft" services/ models/ sidepanel/`) would have failed without these additional changes.

### Notes for Subsequent Tasks

- Task 6 (migration) will handle existing studies in IndexedDB — converting `sourceVideoIds` from UUIDs to YouTube IDs, adding `category: null`, `metadata: null`
- After this task, the codebase is clean of draft workflow — migration can focus on data only
