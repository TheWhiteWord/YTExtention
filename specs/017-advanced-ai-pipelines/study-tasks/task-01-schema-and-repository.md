# Task 1: Schema & Repository Refactor

> **Spec**: `specs/017-advanced-ai-pipelines/study-system-audit.md`
> **Section**: §1 (Schema), §2 (CRUD API)
> **Depends on**: None — foundational
> **Blocks**: Tasks 2, 3, 4, 5

**Status**: ✅ COMPLETED

---

## What Changed

### `models/StudyRepository.js`
- `create()` now accepts `category` and `metadata` params
- Study object includes `category`, `metadata` fields
- `append()` method **removed** entirely
- `update()` rewritten as generic method handling `content`, `sourceVideoIds`, `category`, `tags`, `metadata`
- New methods: `getByCategory()`, `getByTag()`, `search()`
- `_validateCreateParams()` accepts (but doesn't require) `category`, `metadata`
- `export()` preserved with updated `_formatForExport()` (now synchronous, YouTube-ID-based source links)

### `models/validators.js`
- `validateStudy()` accepts `category` (string ≤50 chars, optional) and `metadata` (object, optional)
- `changeHistory.operation` no longer accepts `'append'` (now `'create' | 'update' | 'edit'`)

### Tests
- `tests/contract/agentic-synthesis-contracts/study-repository.test.js` — rewritten: `append()` → `update()`, new tests for `getByCategory`, `getByTag`, `search`, update preservation
- `tests/contract/agentic-synthesis-contracts/run-study-repository-tests-node.js` — `append()` tests replaced with `update()` equivalents
- `tests/integration/StudyRepository.test.js` — **new file**: 11 real IndexedDB round-trip tests

### `services/archive/ToolCallingAgent.js`
- `_toolAppendToStudy()` now routes through `this.studyRepo.update()`

---

## Checklist

- [x] `create()` accepts `category` and `metadata` params
- [x] `create()` study object includes `category`, `metadata` fields
- [x] `append()` method removed from StudyRepository
- [x] `update()` method handles `content`, `sourceVideoIds`, `category`, `tags`, `metadata`
- [x] `getByCategory()` filters studies by category
- [x] `getByTag()` filters studies by tag
- [x] `search()` text-only works (semantic defers to Task 3)
- [x] `_validateCreateParams()` accepts `category`, `metadata`
- [x] `validateStudy()` accepts `category`, `metadata` without error
- [x] `node --check models/StudyRepository.js` passes
- [x] `node --check models/validators.js` passes
- [x] `timeout 180 npm run test` — **all 399 tests green**
- [x] Manual: create study with `category`/`metadata` persists to IndexedDB
- [x] Manual: `update(studyId, { tags: ['new'] })` increments version
- [x] Manual: `update(studyId, { content: '...' })` sets embedding to null

---

## Notes for Subsequent Tasks

- Task 2 will overhaul `validateStudy()` — this task just ensures new fields don't break
- Task 3 will wire up `EmbeddingService.generateEmbedding()` inside `create()`/`update()`
- Task 4 will update all callers (PipelineOrchestrator, AgentTab, ChatTab) to use new signature
- Task 5 will handle schema migration (v9 → v10)

---

## Completion Summary

**Date**: 2026-09-02
**Files modified**: 5 (`StudyRepository.js`, `validators.js`, `study-repository.test.js`, `run-study-repository-tests-node.js`, `ToolCallingAgent.js`)
**Files created**: 1 (`tests/integration/StudyRepository.test.js`)
**Tests passing**: 399/399 (full suite)
**Test results**:
- Contract tests (Node): 9/9
- Integration tests: 11/11
- StudyCreationVerification: 3/3

**Decisions made during implementation**:
1. `export()` was kept (task didn't call for removal; `StudyViewer.js` depends on it). `_formatForExport()` simplified — source links now use YouTube IDs directly (per D7).
2. `journey-5-study-iteration.test.js` — kept as-is per user instruction (old integration test, not updated).
3. `update()` only overwrites fields explicitly in `updates` object — partial updates are safe.
4. `search()` `semantic=true` falls back to text with console.warn (Task 3 will wire embeddings).
