# Task File: Section 6 — Studies Embedding Placeholder (D7)

**Spec:** `specs/015_B-embedding-redesign/spec.md` Section 6
**Status:** Ready for implementation
**Goal:** Add optional `embedding` field to studies schema. No generation pipeline yet — placeholder for future semantic search across studies.

---

## Deep Analysis

### Current state

#### Study pipeline exists
- `models/StudyRepository.js` — full CRUD (create, append, get, delete, update, export)
- `models/validators.js` — `validateStudy()` validates study shape
- `sidepanel/StudiesTab.js` — UI for listing/opening/deleting studies
- `lib/StudyViewer.js` — study viewer page
- `study-viewer.html` — dedicated viewer tab

#### Study object shape (from `StudyRepository.create()`):
```javascript
{
  studyId, title, content, sourceVideoIds, tags,
  createdDate, lastModified, version, changeHistory
}
```

#### What's missing
- No `embedding` field
- No `embeddingModel` field
- No `embeddingDim` field
- Studies are searched via text only (title + content in `ContextSelector.js`)

### What needs to change

This is a **minimal placeholder change** — add the field to the schema so future migration isn't needed. No embedding generation, no search integration.

---

## Implementation Steps

### Step 1: Add `embedding` field to `StudyRepository.create()`
**File:** `models/StudyRepository.js` (lines 116-133)

**Add to study object:**

```javascript
const study = {
  studyId,
  title,
  content,
  sourceVideoIds: [...new Set(sourceVideoIds)],
  tags: tags || [],
  createdDate: now,
  lastModified: now,
  version: 1,
  embedding: null,           // NEW: placeholder for future embedding
  embeddingModel: null,      // NEW: model that produced embedding
  embeddingDim: null,        // NEW: dimension of embedding
  changeHistory: [...]
};
```

### Step 2: Add `embedding` field to `StudyRepository.append()`
**File:** `models/StudyRepository.js` (lines 170-216)

**No changes needed** — `append()` only modifies `content`, `sourceVideoIds`, `lastModified`, `version`, `changeHistory`. The `embedding` field stays `null` until a future generation pipeline is added.

**Optional:** Invalidate embedding on append (set to `null` if content changes significantly). But since we're not generating embeddings yet, this is unnecessary.

### Step 3: Add `embedding` field to `StudyRepository.update()`
**File:** `models/StudyRepository.js` (lines 322-353)

**No changes needed** — `update()` only modifies `tags`. Embedding stays `null`.

### Step 4: Update `validateStudy()` in `validators.js`
**File:** `models/validators.js` (lines 566-616)

**Add optional validation (after line 616):**

```javascript
// Embedding validation (optional — placeholder for future)
if (study.embedding !== null && study.embedding !== undefined) {
  if (!(study.embedding instanceof Float32Array)) {
    errors.push('embedding must be Float32Array or null');
  } else {
    // Validate normalization
    const norm = Math.sqrt(
      study.embedding.reduce((sum, val) => sum + val * val, 0)
    );
    if (Math.abs(norm - 1.0) > 0.01) {
      errors.push(`embedding should be normalized (L2 norm = 1.0), got ${norm.toFixed(4)}`);
    }
  }
}

if (study.embeddingModel !== null && study.embeddingModel !== undefined) {
  if (typeof study.embeddingModel !== 'string') {
    errors.push('embeddingModel must be string or null');
  }
}

if (study.embeddingDim !== null && study.embeddingDim !== undefined) {
  if (typeof study.embeddingDim !== 'number' || study.embeddingDim < 1) {
    errors.push('embeddingDim must be positive number or null');
  }
}
```

### Step 5: Update `StudyRepository.export()` (optional)
**File:** `models/StudyRepository.js` (lines 366-406)

**No changes needed** — `export()` formats study as markdown. The `embedding` field is internal and shouldn't appear in the export.

---

## Verification Checklist

After all changes:

- [x] `StudyRepository.create()` includes `embedding: null` in study object
- [x] `validateStudy()` accepts studies with `embedding: null`
- [x] `validateStudy()` accepts studies with valid `embedding: Float32Array`
- [x] `validateStudy()` rejects studies with invalid `embedding` (non-Float32Array)
- [x] `validateStudy()` rejects studies with non-normalized embedding
- [x] Existing studies (without embedding field) still validate (field is optional)
- [x] All tests pass: `timeout 180 npm run test` — 397/397 green

---

## Dependencies to Verify

1. **`StudyRepository.create()`** — confirm `embedding: null` is in the study object
2. **`StudyRepository.append()`** — confirm it doesn't need to touch embedding
3. **`StudyRepository.update()`** — confirm it doesn't need to touch embedding
4. **`StudyRepository.export()`** — confirm embedding doesn't appear in markdown
5. **`StudiesTab.js`** — confirm UI doesn't need changes (embedding is internal)
6. **`ContextSelector.js`** — confirm study search still works (text-based, no embedding)

---

## Test Impact

| Test File | Action | Reason |
|-----------|--------|--------|
| `tests/contract/agentic-synthesis-contracts/study-repository.test.js` | **Update** — verify `embedding: null` in created study | New field |
| `tests/integration/StudyCreationVerification.test.js` | **Keep** — no changes needed | Tests study creation, not embedding |
| `tests/integration/SaveStudy.test.js` | **Keep** — no changes needed | Tests save flow, not embedding |

---

## Gates

1. **Code complete:** `embedding` field added to study schema
2. **Tests updated:** Study repository test verifies new field
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **No regressions:** Existing study CRUD still works

---

## Notes for Subsequent Sections

- **Section 7 (Tag/Category dedup):** Separate concern; no conflict.
- **Future work:** When study embedding generation is added, the field is already in place. Generation would happen at `create()` and `append()` time, reading from `EmbeddingService.generateEmbedding(study.content)`.

---

## Schema Migration Note

Existing studies in IndexedDB won't have the `embedding` field. This is fine because:
- `validateStudy()` treats the field as optional
- `embedding === null` is the default for new studies
- Future code can check `if (study.embedding)` to determine if embedding exists
- No migration needed — IndexedDB is schemaless, missing fields are `undefined`

---

## Final Brief

**Section 6: Studies Embedding Placeholder** — complete.

**What was changed:**
- `StudyRepository.create()`: Added `embedding: null`, `embeddingModel: null`, `embeddingDim: null` to study object.
- `validators.js` `validateStudy()`: Added optional embedding validation — accepts null/undefined, validates Float32Array + normalization when present, validates embeddingModel (string) and embeddingDim (positive number).

**Verification:** Full test suite `timeout 180 npm run test` — 397/397 passing, all suites 100%. No regressions.

**Ready for Section 7** (tag/category dedup).
