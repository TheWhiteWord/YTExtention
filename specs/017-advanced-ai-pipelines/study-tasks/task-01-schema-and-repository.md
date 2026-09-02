# Task 1: Schema & Repository Refactor

> **Spec**: `specs/017-advanced-ai-pipelines/study-system-audit.md`  
> **Section**: §1 (Schema), §2 (CRUD API)  
> **Depends on**: None — foundational  
> **Blocks**: Tasks 2, 3, 4, 5

---

## Goal

Transform `StudyRepository` from a draft-workflow-coupled, append-only store into a clean, generic-update study store with independent query surface. New fields (`category`, `metadata`), generic `replace-append` via `update()`, remove `append()`, add `search()`/`getByCategory()`/`getByTag()`.

---

## Files to Touch

| File | Action |
|------|--------|
| `models/StudyRepository.js` | Refactor: update `create()`, replace `append()` with generic `update()`, add `search()`, `getByCategory()`, `getByTag()` |
| `models/validators.js` | Update `validateStudy()` for new fields (deferred to Task 2 — do not block on full validation here, but ensure new fields don't break existing validation) |

---

## Current State → Target State

### `create()` — Add new fields

**Current** (lines 116-136):
```javascript
const study = {
  studyId, title, content,
  sourceVideoIds: [...new Set(sourceVideoIds)],
  tags: tags || [],
  createdDate: now, lastModified: now,
  version: 1,
  changeHistory: [{ timestamp: now, operation: 'create', contentLength: content.length, videosAdded: sourceVideoIds }],
  embedding: null, embeddingModel: null, embeddingDim: null
};
```

**Target**:
```javascript
const study = {
  studyId, title, content,
  sourceVideoIds: [...new Set(sourceVideoIds)],
  category: category || null,          // NEW
  tags: tags || [],
  createdDate: now, lastModified: now,
  version: 1,
  changeHistory: [{ timestamp: now, operation: 'create', contentLength: content.length, videosAdded: sourceVideoIds }],
  embedding: null, embeddingModel: null, embeddingDim: null,
  metadata: metadata || null           // NEW
};
```

**Parameter change**: `create({ title, content, sourceVideoIds, category, tags, metadata })`

---

### `append()` → `update()` — Replace with generic update

**Current**: `append(studyId, additionalContent, newVideoIds=[])` — concatenates content, deduplicates sourceVideoIds.

**Target**: Remove `append()`. Callers use `update()` instead.

**New `update()` signature**:
```javascript
async update(studyId, { content, sourceVideoIds, category, tags, metadata })
```

**`update()` logic**:
1. Validate `studyId` (UUID v4)
2. Load existing study from IndexedDB
3. Apply provided fields (only overwrite if defined, preserve others)
4. If `content` changed: regenerate embedding (defer to Task 3 — for now, set `embedding: null` as placeholder)
5. Update `lastModified`, increment `version`, append `changeHistory`
6. Re-validate with `validateStudy()`
7. Persist with `db.put()`

---

### New: `getByCategory(category)`

```javascript
async getByCategory(category) {
  // Load all studies, filter by category (case-insensitive exact match)
  // Return sorted by lastModified DESC
}
```

---

### New: `getByTag(tag)`

```javascript
async getByTag(tag) {
  // Load all studies, filter where tags includes tag (case-insensitive)
  // Return sorted by lastModified DESC
}
```

---

### New: `search(query, options)`

```javascript
async search(query, { semantic = false, category = null, tag = null } = {}) {
  // 1. Get candidate studies (optionally filtered by category/tag)
  // 2. If semantic=false: text match on title + content (case-insensitive substring)
  // 3. If semantic=true: defer to Task 3 (embedding-based scoring)
  // 4. Return ranked studies with { study, score }
}
```

For now (pre-Task 3), `semantic=true` falls back to text search with a console.warn. Task 3 wires up embedding.

---

## Step-by-Step Implementation

### Step 1: Update `create()` signature and study object
- File: `models/StudyRepository.js`, lines 104-136
- Add `category` and `metadata` params
- Add fields to study object
- Update `_validateCreateParams()` to accept (but not require) `category`, `metadata`

### Step 2: Replace `append()` with `update()`
- File: `models/StudyRepository.js`, lines 173-220
- Remove `append()` method entirely
- Rewrite `update()` to accept a generic updates object:
  ```javascript
  async update(studyId, updates) {
    // Validate studyId
    // Load study
    // Apply each field from updates (content, sourceVideoIds, category, tags, metadata)
    // If content changed: invalidate embedding (set null) — Task 3 regenerates
    // Update lastModified, version++, changeHistory
    // Validate, persist
  }
  ```

### Step 3: Add `getByCategory()` and `getByTag()`
- File: `models/StudyRepository.js`
- After `getAll()`, add two filter methods
- Both return studies sorted by lastModified DESC

### Step 4: Add `search()`
- File: `models/StudyRepository.js`
- After `getByTag()`, add search method
- Text-only for now (Task 3 adds semantic)

### Step 5: Update `validateStudy()` minimally
- File: `models/validators.js`, lines 575-681
- Accept `category` (string ≤50 chars, optional)
- Accept `metadata` (object, optional)
- Do not yet enforce YouTube ID format on `sourceVideoIds` (Task 2 handles full validation overhaul)
- If `category` is provided but invalid shape, push error

---

## Legacy Code to Remove

None in this task. Legacy draft-workflow commands stay until Task 4 (they still call `create()`/`append()` which now redirect to `update()`).

---

## Parallel Actions

None — this is foundational. All other tasks depend on this.

---

## Test Impact

### Tests to update now:
| Test | Action |
|------|--------|
| `tests/contract/agentic-synthesis-contracts/study-repository.test.js` | Update: verify `create()` now accepts `category`, `metadata`; verify `update()` replaces `append()` |
| `tests/integration/StudyCreationVerification.test.js` | Update: study object now includes `category`, `metadata` fields |
| `tests/integration/SaveStudy.test.js` | Update: remove draft-specific assertions |

### Tests to add:
| Test | What it covers |
|------|---------------|
| `tests/integration/StudyRepository.test.js` | Real IndexedDB round-trip: `create()` → `get()` → `update()` → `delete()` |
| `tests/integration/StudyRepository.test.js` | `getByCategory()` / `getByTag()` filtering |
| `tests/integration/StudyRepository.test.js` | `search()` text-only |

### Tests to remove:
None yet (legacy tests still pass because `create()` still works, just with more params).

---

## Verification

1. `node --check models/StudyRepository.js` — syntax OK
2. `node --check models/validators.js` — syntax OK
3. Run: `timeout 180 npm run test` — all suites green
4. Manual: `StudyRepository.create({...})` with `category` and `metadata` persists to IndexedDB (verify in DevTools)
5. `StudyRepository.update(studyId, { tags: ['new'] })` — updates tags, increments version
6. `StudyRepository.update(studyId, { content: '...' })` — updates content, embedding set to null (Task 3 regenerates)

---

## Checklist

- [ ] `create()` accepts `category` and `metadata` params
- [ ] `create()` study object includes `category`, `metadata` fields
- [ ] `append()` method removed from StudyRepository
- [ ] `update()` method handles `content`, `sourceVideoIds`, `category`, `tags`, `metadata`
- [ ] `getByCategory()` filters studies by category
- [ ] `getByTag()` filters studies by tag
- [ ] `search()` text-only works (semantic defers to Task 3)
- [ ] `_validateCreateParams()` accepts `category`, `metadata`
- [ ] `validateStudy()` accepts `category`, `metadata` without error
- [ ] `node --check models/StudyRepository.js` passes
- [ ] `node --check models/validators.js` passes
- [ ] `timeout 180 npm run test` — all suites green
- [ ] Manual: create study with `category`/`metadata` persists to IndexedDB
- [ ] Manual: `update(studyId, { tags: ['new'] })` increments version
- [ ] Manual: `update(studyId, { content: '...' })` sets embedding to null

---

## Notes for Subsequent Tasks

- Task 2 will overhaul `validateStudy()` — this task just ensures new fields don't break
- Task 3 will wire up `EmbeddingService.generateEmbedding()` inside `create()`/`update()`
- Task 4 will update all callers (PipelineOrchestrator, AgentTab, ChatTab) to use new signature
- Task 5 will handle schema migration (v9 → v10)
