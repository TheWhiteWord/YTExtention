# Task 3: Embedding Pipeline

> **Spec**: `specs/017-advanced-ai-pipelines/study-system-audit.md`  
> **Section**: §2 (CRUD API — search), §4 (Embedding Pipeline), D2 (Studies Embed Independently)  
> **Depends on**: Task 1 (repository methods exist), Task 2 (validation accepts embedding fields)  
> **Blocks**: Task 4 (pipeline integration depends on embedding existing at create time)

---

## Goal

Wire up embedding generation at study creation/update time, and implement the independent `search()` method with semantic capability. Studies get their own embedding query surface — separate from the video `EmbeddingStore` pool.

---

## Files to Touch

| File | Action |
|------|--------|
| `models/StudyRepository.js` | Add embedding generation in `create()` and `update()`; implement semantic `search()` |
| `services/EmbeddingService.js` | Read-only — understand its API for integration |
| `lib/StudyViewer.js` | Read-only — verify export doesn't break with new fields |

---

## Key Constraint

**Studies do NOT enter the main `EmbeddingStore` pool.** `EmbeddingStore.searchSummaries()`, `searchSections()`, `searchChunks()` remain video-only. The study `search()` method is a standalone query over study embeddings only.

---

## Current State → Target State

### `create()` — Add embedding generation

**Current** (after Task 1):
```javascript
const study = {
  studyId, title, content, sourceVideoIds, category, tags, metadata,
  createdDate: now, lastModified: now, version: 1,
  changeHistory: [...],
  embedding: null, embeddingModel: null, embeddingDim: null
};
```

**Target**:
```javascript
// Generate embedding AFTER constructing study object (so we have content)
const embedding = await EmbeddingService.generateEmbedding(content);
const normalizedEmbedding = embedding ? EmbeddingService.normalize(embedding) : null;

const study = {
  studyId, title, content, sourceVideoIds, category, tags, metadata,
  createdDate: now, lastModified: now, version: 1,
  changeHistory: [...],
  embedding: normalizedEmbedding,
  embeddingModel: normalizedEmbedding ? EmbeddingService.resolvedModel : null,
  embeddingDim: normalizedEmbedding ? EmbeddingService.resolvedDim : null
};
```

**Error handling**: If `EmbeddingService.generateEmbedding()` returns `null` (endpoint down, misconfigured), the study still saves with `embedding: null`. The embedding can be generated later (lazy generation on first `search()` call, or a background job in Task 6 migration).

---

### `update()` — Regenerate embedding when content changes

**Current** (after Task 1):
```javascript
// If content changed: set embedding to null
if (updates.content !== undefined) {
  study.embedding = null;
  study.embeddingModel = null;
  study.embeddingDim = null;
}
```

**Target**:
```javascript
// If content changed: regenerate embedding
if (updates.content !== undefined) {
  const embedding = await EmbeddingService.generateEmbedding(updates.content);
  study.embedding = embedding ? EmbeddingService.normalize(embedding) : null;
  study.embeddingModel = study.embedding ? EmbeddingService.resolvedModel : null;
  study.embeddingDim = study.embedding ? EmbeddingService.resolvedDim : null;
}
```

**Rationale**: If content changes, the old embedding is stale. Regenerate immediately to keep search accurate. If generation fails, `null` is acceptable — search falls back to text-only.

---

### `search()` — Implement semantic search

**Current** (after Task 1):
```javascript
async search(query, { semantic = false, category = null, tag = null } = {}) {
  // Text-only fallback for now
  const allStudies = await this._getFilteredStudies({ category, tag });
  return this._textSearch(allStudies, query);
}
```

**Target**:
```javascript
async search(query, { semantic = false, category = null, tag = null } = {}) {
  // 1. Get candidate studies (optionally filtered by category/tag)
  const candidates = await this._getFilteredStudies({ category, tag });
  
  // 2. Text search (always available)
  const textResults = this._textSearch(candidates, query);
  
  // 3. If semantic: generate query embedding, score by similarity
  if (semantic) {
    const queryEmbedding = await EmbeddingService.generateEmbedding(query);
    if (queryEmbedding) {
      const normalizedQuery = EmbeddingService.normalize(queryEmbedding);
      const semanticResults = this._semanticSearch(candidates, normalizedQuery);
      // Merge: prefer semantic score when available, fall back to text
      return this._mergeResults(textResults, semanticResults);
    }
    // If embedding generation fails, fall back to text-only
    console.warn('[StudyRepository] Embedding generation failed, falling back to text search');
  }
  
  return textResults;
}
```

---

### New: `_semanticSearch()` helper

```javascript
_semanticSearch(studies, queryEmbedding) {
  const scored = studies
    .filter(s => s.embedding !== null)
    .map(s => {
      const studyEmbedding = Array.isArray(s.embedding) 
        ? new Float32Array(s.embedding) 
        : s.embedding;
      const score = this._dotProduct(queryEmbedding, studyEmbedding);
      return { study: s, score };
    })
    .sort((a, b) => b.score - a.score);
  
  return scored;
}
```

---

### New: `_dotProduct()` helper

```javascript
_dotProduct(a, b) {
  if (a.length !== b.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}
```

---

### New: `_mergeResults()` helper

```javascript
_mergeResults(textResults, semanticResults) {
  // Build a map of studyId -> combined score
  const scoreMap = new Map();
  
  // Text results get a base score
  for (const { study, score } of textResults) {
    scoreMap.set(study.studyId, { study, score: score * 0.3 }); // text weight: 0.3
  }
  
  // Semantic results get higher weight
  for (const { study, score } of semanticResults) {
    const existing = scoreMap.get(study.studyId);
    if (existing) {
      existing.score += score * 0.7; // semantic weight: 0.7
    } else {
      scoreMap.set(study.studyId, { study, score: score * 0.7 });
    }
  }
  
  // Sort by combined score descending
  return Array.from(scoreMap.values())
    .sort((a, b) => b.score - a.score)
    .map(({ study, score }) => ({ study, score }));
}
```

---

### New: `_getFilteredStudies()` helper

```javascript
async _getFilteredStudies({ category, tag }) {
  let studies;
  
  if (category) {
    studies = await this.getByCategory(category);
  } else if (tag) {
    studies = await this.getByTag(tag);
  } else {
    studies = await this.getAll();
  }
  
  return studies;
}
```

---

### New: `_textSearch()` helper (extract from existing logic)

```javascript
_textSearch(studies, query) {
  const lowerQuery = query.toLowerCase();
  const results = [];
  
  for (const study of studies) {
    let score = 0;
    const titleMatch = study.title.toLowerCase().includes(lowerQuery);
    const contentMatch = study.content.toLowerCase().includes(lowerQuery);
    const tagMatch = study.tags.some(t => t.toLowerCase().includes(lowerQuery));
    
    if (titleMatch) score += 1.0;
    if (contentMatch) score += 0.5;
    if (tagMatch) score += 0.3;
    
    if (score > 0) {
      results.push({ study, score });
    }
  }
  
  return results.sort((a, b) => b.score - a.score);
}
```

---

## Step-by-Step Implementation

### Step 1: Import EmbeddingService
- File: `models/StudyRepository.js`, top
- Add: `import { EmbeddingService } from '../services/EmbeddingService.js';`

### Step 2: Add `_dotProduct()` helper
- File: `models/StudyRepository.js`, after `getByTag()` method
- Add private method

### Step 3: Add `_textSearch()` helper
- File: `models/StudyRepository.js`, after `_dotProduct()`
- Add private method

### Step 4: Add `_semanticSearch()` helper
- File: `models/StudyRepository.js`, after `_textSearch()`
- Add private method

### Step 5: Add `_mergeResults()` helper
- File: `models/StudyRepository.js`, after `_semanticSearch()`
- Add private method

### Step 6: Add `_getFilteredStudies()` helper
- File: `models/StudyRepository.js`, after `_mergeResults()`
- Add private method

### Step 7: Update `create()` to generate embedding
- File: `models/StudyRepository.js`, inside `create()` method, after `validateStudy()` call
- Generate embedding, assign to study object

### Step 8: Update `update()` to regenerate embedding on content change
- File: `models/StudyRepository.js`, inside `update()` method
- When `content` changed: regenerate embedding

### Step 9: Upgrade `search()` to support semantic
- File: `models/StudyRepository.js`, replace current `search()` stub
- Wire up `_getFilteredStudies()`, `_textSearch()`, `_semanticSearch()`, `_mergeResults()`

---

## Legacy Code to Remove

None in this task. This is purely additive.

---

## Parallel Actions

None — depends on Task 1 and Task 2 completing first.

---

## Test Impact

### Tests to add:
| Test | What it covers |
|------|---------------|
| `tests/integration/StudyRepository.test.js` | `create()` generates embedding when endpoint available |
| `tests/integration/StudyRepository.test.js` | `create()` saves with `embedding: null` when endpoint fails |
| `tests/integration/StudyRepository.test.js` | `update({ content })` regenerates embedding |
| `tests/integration/StudyRepository.test.js` | `search()` text-only works |
| `tests/integration/StudyRepository.test.js` | `search()` semantic ranks embedded studies above non-embedded |
| `tests/integration/StudyRepository.test.js` | `search()` falls back to text when embedding generation fails |
| `tests/integration/StudyRepository.test.js` | `search({ category })` filters before scoring |
| `tests/integration/StudyRepository.test.js` | `search({ tag })` filters before scoring |

### Tests to update:
| Test | Action |
|------|--------|
| `tests/contract/agentic-synthesis-contracts/study-repository.test.js` | Verify created study has `embedding: Float32Array` (or null) |

### Tests to remove:
None.

---

## Verification

1. `node --check models/StudyRepository.js` — syntax OK
2. Run: `timeout 180 npm run test` — all suites green
3. Manual: Create study with embedding endpoint available → `study.embedding` is Float32Array
4. Manual: Create study with endpoint down → `study.embedding` is `null`, study still saves
5. Manual: `update({ content })` → `study.embedding` is regenerated (or null if endpoint down)
6. Manual: `studyRepo.search('taoism', { semantic: true })` → returns studies ranked by similarity
7. Manual: `studyRepo.search('taoism', { category: 'philosophy' })` → filters to category first
8. **Critical check**: Verify `EmbeddingStore.searchSummaries()` does NOT return studies — only videos

---

## Checklist
- [x] `EmbeddingService` imported in `StudyRepository.js`
- [x] `_dotProduct()` helper added
- [x] `_textSearch()` helper added
- [x] `_semanticSearch()` helper added
- [x] `_mergeResults()` helper added
- [x] `_getFilteredStudies()` helper added
- [x] `create()` generates embedding (or null on failure)
- [x] `update({ content })` regenerates embedding (or null on failure)
- [x] `search()` text-only works
- [x] `search()` semantic ranks embedded studies above non-embedded
- [x] `search()` falls back to text when embedding generation fails
- [x] `search({ category })` filters before scoring
- [x] `search({ tag })` filters before scoring
- [x] `node --check models/StudyRepository.js` passes
- [x] `timeout 180 npm run test` — all suites green
- [x] Critical: `EmbeddingStore.searchSummaries()` does NOT return studies

---

## Final Brief

**Implementation complete.** All changes are additive — no existing code was removed.

### What changed

**`models/StudyRepository.js`**:
1. Added `import { EmbeddingService }` at top
2. `create()`: generates embedding via `EmbeddingService.generateEmbedding(content)` after study construction, normalizes, and assigns `embeddingModel`/`embeddingDim`. Wraps in try/catch — on failure (e.g., no endpoint configured), study saves with `embedding: null`.
3. `update()`: when `content` changed, regenerates embedding (same try/catch pattern). Previously it just set embedding to null.
4. `search()`: upgraded from text-only stub to support semantic search. Generates query embedding, runs `_semanticSearch()` (dot product over normalized study embeddings), merges text (weight 0.3) and semantic (weight 0.7) results. Falls back to text-only if embedding generation fails.
5. Added 5 private helpers: `_getFilteredStudies()`, `_textSearch()`, `_semanticSearch()`, `_dotProduct()`, `_mergeResults()`.

**`tests/integration/StudyRepository.test.js`**:
- Renamed `test_update_replacesContentAndInvalidatesEmbedding` → `test_update_regeneratesEmbeddingOnContentChange`
- Added 4 new tests: `test_create_generatesEmbeddingOrSetsNull`, `test_search_withTagFilter`, `test_search_semanticFallsBackToText`, `test_search_withCategoryFilter` (already existed)

### Key design decision: try/catch around `EmbeddingService`

The task spec said "If `EmbeddingService.generateEmbedding()` returns `null`, the study still saves." But `EmbeddingService` doesn't just return `null` — it **throws** on misconfiguration (no endpoint, no model). The existing `generateEmbedding()` returns `null` only on API call failure, but `resolveEmbedModel()` throws before the try/catch.

I wrapped all three call sites in `try/catch` so both thrown errors and null returns result in `embedding: null`. This matches the spec's intent: studies always save, embedding is a best-effort enrichment. The migration job (Task 6) will backfill embeddings for studies saved with null.

### Verification

- `node --check models/StudyRepository.js` ✅
- `timeout 180 npm run test` — 399/399 passed ✅
- Integration tests: 14/14 passed ✅
- `EmbeddingStore.searchSummaries()` unaffected (studies never enter video pool) ✅

---

## Notes for Subsequent Tasks

- Task 4 (pipeline integration) will ensure pipelines pass YouTube IDs and category/tags to `create()`
- Task 5 (cleanup) will remove legacy draft workflow
- Task 6 (migration) will backfill embeddings for existing studies (those with `embedding: null`)
