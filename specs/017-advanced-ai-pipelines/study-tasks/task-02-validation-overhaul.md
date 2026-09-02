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

- [ ] `sourceVideoIds` validated as YouTube IDs (11-char format)
- [ ] `content` minimum length enforced (no empty studies)
- [ ] `category` field validated (string ≤50 chars or null)
- [ ] `metadata` field validated (object or null)
- [ ] `lastModified ≥ createdDate` enforced
- [ ] `StudyRepository._validateCreateParams()` accepts `category`, `metadata`
- [ ] `node --check models/validators.js` passes
- [ ] `timeout 180 npm run test` — all suites green
- [ ] Manual: invalid YouTube ID rejected by validation
- [ ] Manual: valid YouTube ID accepted
- [ ] Manual: empty content rejected
- [ ] Manual: oversized content rejected
- [ ] Manual: invalid category type rejected
- [ ] Manual: invalid metadata type rejected
- [ ] Manual: lastModified < createdDate rejected

---

## Notes for Subsequent Tasks

- Task 5 (migration) depends on these validation rules to verify migrated data
- Task 4 (caller updates) must pass YouTube IDs, not `videoEntryId` UUIDs — this validation will catch any stragglers
