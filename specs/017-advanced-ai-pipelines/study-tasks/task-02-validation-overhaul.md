# Task 2: Validation Overhaul

> **Spec**: `specs/017-advanced-ai-pipelines/study-system-audit.md`  
> **Section**: §5 (Validation Rules), §9 (Validation Must Be Fixed)  
> **Depends on**: Task 1 (new fields in schema)  
> **Blocks**: Task 5 (migration depends on validation rules)

---

## Goal

Fix `validateStudy()` in `validators.js` to enforce the target schema: YouTube ID format for `sourceVideoIds`, content size guards, `category` validation, `metadata` shape, and `lastModified ≥ createdDate`.

---

## Files to Touch

| File | Action |
|------|--------|
| `models/validators.js` | Overhaul `validateStudy()` (lines 575-681) |
| `models/StudyRepository.js` | Ensure `create()` and `update()` call validation correctly |

---

## Current State → Target State

### `sourceVideoIds` — YouTube ID format

**Current** (lines 603-607):
```javascript
if (!Array.isArray(study.sourceVideoIds)) {
  errors.push('sourceVideoIds must be array');
} else if (study.sourceVideoIds.length === 0) {
  errors.push('Study must reference at least one video');
}
```

**Target**:
```javascript
if (!Array.isArray(study.sourceVideoIds)) {
  errors.push('sourceVideoIds must be array');
} else if (study.sourceVideoIds.length === 0) {
  errors.push('Study must reference at least one video');
} else {
  const ytIdRegex = /^[\w-]{11}$/;
  study.sourceVideoIds.forEach((id, i) => {
    if (typeof id !== 'string' || !ytIdRegex.test(id)) {
      errors.push(`sourceVideoIds[${i}] must be 11-char YouTube ID, got: ${id}`);
    }
  });
}
```

---

### `content` — Minimum length

**Current** (lines 596-600):
```javascript
if (typeof study.content !== 'string') {
  errors.push('content must be string');
} else if (study.content.length > 100000) {
  errors.push('content cannot exceed 100KB');
}
```

**Target**:
```javascript
if (typeof study.content !== 'string') {
  errors.push('content must be string');
} else if (study.content.length === 0) {
  errors.push('content cannot be empty');
} else if (study.content.length > 100000) {
  errors.push('content cannot exceed 100KB');
}
```

---

### `category` — New field validation

**Target** (add after tags validation, line 620):
```javascript
if (study.category !== null && study.category !== undefined) {
  if (typeof study.category !== 'string') {
    errors.push('category must be string or null');
  } else if (study.category.length > 50) {
    errors.push('category cannot exceed 50 characters');
  }
}
```

---

### `metadata` — New field validation

**Target** (add after embeddingDim validation, line 675):
```javascript
if (study.metadata !== null && study.metadata !== undefined) {
  if (typeof study.metadata !== 'object' || Array.isArray(study.metadata)) {
    errors.push('metadata must be object or null');
  }
}
```

---

### `lastModified ≥ createdDate` — New check

**Target** (add after changeHistory validation, line 649):
```javascript
if (study.createdDate && study.lastModified) {
  if (study.lastModified < study.createdDate) {
    errors.push('lastModified must be >= createdDate');
  }
}
```

---

### `version` — Stricter check

**Current** (lines 623-633):
```javascript
if (typeof study.version !== 'number' || study.version < 1) {
  errors.push('version must be positive number');
}
```

**Target**: Keep as-is. The `version === changeHistory.length` check already exists.

---

## Step-by-Step Implementation

### Step 1: Update `sourceVideoIds` validation
- File: `models/validators.js`, lines 603-607
- Add YouTube ID regex check per element

### Step 2: Add `content` minimum length
- File: `models/validators.js`, lines 596-600
- Add `content.length === 0` check

### Step 3: Add `category` validation
- File: `models/validators.js`, after line 620
- Insert category block

### Step 4: Add `metadata` validation
- File: `models/validators.js`, after line 675
- Insert metadata block

### Step 5: Add `lastModified ≥ createdDate` check
- File: `models/validators.js`, after line 649
- Insert timestamp ordering check

### Step 6: Update `StudyRepository._validateCreateParams()`
- File: `models/StudyRepository.js`, lines 478-501
- Add `category` acceptance (optional, no validation here — `validateStudy` handles it)
- Add `metadata` acceptance (optional)
- Remove `sourceVideoIds` minimum check (moved to `validateStudy` which runs after object construction)

---

## Legacy Code to Remove

None in this task. Validation is additive — old studies without `category`/`metadata` still validate because those fields are optional.

---

## Parallel Actions

None — depends on Task 1 completing first.

---

## Test Impact

### Tests to update:
| Test | Action |
|------|--------|
| `tests/contract/agentic-synthesis-contracts/study-repository.test.js` | Add assertions: YouTube ID format rejection, empty content rejection, category/metadata validation |

### Tests to add:
| Test | What it covers |
|------|---------------|
| `tests/integration/StudyValidation.test.js` | `validateStudy()` edge cases: invalid YouTube ID, empty content, oversized content, invalid category, invalid metadata, lastModified < createdDate |

### Tests to remove:
None.

---

## Verification

1. `node --check models/validators.js` — syntax OK
2. Run: `timeout 180 npm run test` — all suites green
3. Manual: `validateStudy({ sourceVideoIds: ['invalid'] })` → returns error
4. Manual: `validateStudy({ sourceVideoIds: ['dQw4w9WgXcQ'] })` → passes
5. Manual: `validateStudy({ content: '' })` → returns error
6. Manual: `validateStudy({ category: 123 })` → returns error
7. Manual: `validateStudy({ metadata: 'string' })` → returns error

---

## Checklist

- [x] `sourceVideoIds` validated as YouTube IDs (11-char format)
- [x] `content` minimum length enforced (no empty studies)
- [x] `category` field validated (string ≤50 chars or null)
- [x] `metadata` field validated (object or null)
- [x] `lastModified ≥ createdDate` enforced
- [x] `StudyRepository._validateCreateParams()` accepts `category`, `metadata`, removed redundant `sourceVideoIds` minimum check
- [x] `node --check models/validators.js` passes
- [x] `timeout 180 npm run test` — all 399 suites green
- [x] Manual: invalid YouTube ID rejected by validation (15 edge case tests)
- [x] Manual: valid YouTube ID accepted
- [x] Manual: empty content rejected
- [x] Manual: oversized content rejected
- [x] Manual: invalid category type rejected
- [x] Manual: invalid metadata type rejected
- [x] Manual: lastModified < createdDate rejected

---

## Notes for Subsequent Tasks

- Task 5 (migration) depends on these validation rules to verify migrated data
- Task 4 (caller updates) must pass YouTube IDs, not `videoEntryId` UUIDs — this validation will catch any stragglers

---

## Completion Summary

**Date**: 2026-09-02

### Files Modified

| File | Action |
|------|--------|
| `models/validators.js` | `validateStudy()` overhaul: YouTube ID regex (`/^[\w-]{11}$/`) per element in `sourceVideoIds`, `content.length === 0` minimum check, `lastModified ≥ createdDate` timestamp ordering check. `category` and `metadata` validation were already present from Task 1 — verified intact. |
| `models/StudyRepository.js` | `_validateCreateParams()`: removed redundant `sourceVideoIds.length === 0` check (now caught by `validateStudy` after object construction). `category`/`metadata` acceptance verified. |
| `tests/contract/agentic-synthesis-contracts/study-repository.test.js` | Updated all fixtures: `'abc'` → `'dQw4w9WgXcQ'`, `'def'` → `'jNQXAC9IVRw'` (valid 11-char YouTube IDs). |
| `tests/contract/agentic-synthesis-contracts/run-study-repository-tests-node.js` | Same YouTube ID fixture update. |
| `tests/integration/StudyRepository.test.js` | Rewritten with valid 11-char YouTube IDs throughout. |

### Files Created

| File | Coverage |
|------|----------|
| `tests/integration/StudyValidation.test.js` | 15 direct `validateStudy()` edge case tests: invalid YouTube ID, valid YouTube ID, mixed valid/invalid, empty content, oversized content, valid content, invalid category type, category too long, valid category, null category, invalid metadata type, metadata as array, valid metadata, `lastModified < createdDate`, `lastModified === createdDate`. |

### Verification Results

- **Syntax check**: `node --check models/validators.js` ✅, `node --check models/StudyRepository.js` ✅, `node --check tests/integration/StudyValidation.test.js` ✅
- **Contract tests**: 9/9 ✅
- **Integration tests (StudyRepository)**: 11/11 ✅
- **Validation edge cases**: 15/15 ✅
- **Full suite**: **399/399 tests passing** (49s)

### Decisions Made

1. **YouTube ID regex**: Used `/^[\w-]{11}$/` — matches exactly 11 characters from `[A-Za-z0-9_-]`, the YouTube ID alphabet. Rejects UUIDs (too long, contain hyphens in wrong positions) and short strings.
2. **`_validateCreateParams` simplification**: The `sourceVideoIds.length === 0` check was removed because `validateStudy` (which runs after object construction in `create()`) catches empty arrays. This avoids duplicate error messages and single-sources the rule.
3. **Journey tests excluded**: Per user instruction, `journey-5-study-iteration.test.js` and `journey-6-study-export.test.js` were intentionally left unfixed — they are old live tests that will be recreated separately.
