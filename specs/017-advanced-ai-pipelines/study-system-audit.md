# Study System — Deep State Audit

> **Spec**: 017-advanced-ai-pipelines  
> **Scope**: `models/StudyRepository.js`, `models/validators.js` (`validateStudy`), `sidepanel/StudiesTab.js`, `lib/StudyViewer.js`, all creation paths in `services/PipelineOrchestrator.js`  
> **Status**: Decisions locked — ready for implementation spec  
> **Last verified**: 2026-09-02

---

## 0. Design Decisions (Locked)

These decisions supersede the previous audit's recommendations. They come from owner review.

### D1 — Studies Are NOT Part of Main Retrieval

Studies contain **assimilation, synthesis, user-specific opinions, and conclusions** that may not be present in source videos. Mixing them into the primary embedding pool would pollute retrieval: asking about "Taoism in the original content" would return study-specific interpretations alongside source material.

**Rule**: `EmbeddingStore.searchSummaries()`, `searchSections()`, `searchChunks()` stay video-only. Studies get their **own independent query surface** — a separate method for querying studies specifically, when the user explicitly wants synthesized knowledge.

### D2 — Studies Embed Independently

Each study has its own `embedding` field (placeholder exists). Generation happens at `create()` and `append()` time via `EmbeddingService.generateEmbedding(study.content)` — same pattern as L1 video summaries. But results go into a **separate query path**, not the shared `EmbeddingStore` search pool.

### D3 — Category for Studies (Like Summaries)

Studies should have a `category` field (not just tags). Category comes from the pipeline's classification step, same as summaries. Enables filtering/organization by domain.

### D4 — No Draft Tag, No Draft Workflow

The "draft" concept is dead weight. Studies are created immediately and permanently. Remove:
- The `'draft'` tag logic
- `_executeSaveStudyConfirmation` (only existed to remove draft tag)
- `draft.status` in return payloads
- `/confirm-save-study` and `/discard-study` commands (legacy)

Studies can be deleted by the user at any time — no two-phase lifecycle needed.

### D5 — Model Tracking (Not Priority)

Store which model/provider generated a study. But the field name `ollamaModel` is misleading in a multi-provider world. Rename to something neutral or make it generic. Low priority — can add later without breaking anything (the `embeddingModel`/`embeddingDim` placeholders already exist).

### D6 — Metadata Field (Optional, Deferred)

A `metadata` object could store: `pipelineType`, `depth`, `executionTime`, `parameters`, `model`, `promptVersion`. Enables filtering studies by type later. Useful but not blocking — can be added incrementally.

### D7 — No Cascade Delete on Video Deletion

Studies are **independent artifacts**. They should NOT be deleted when a source video is deleted. Instead of linking to `videoEntryId` references, studies store the actual YouTube video IDs (`youtubeId` strings, not internal UUIDs). A study can reference videos whose library entries were deleted — the YouTube link still works, the study remains valid.

User decides when to delete a study.

### D8 — Tag/Category Generation in Pipeline Only

Tag and category generation happens **in the pipeline** (at synthesis time), not in the repository. The pipeline is responsible for producing high-quality tags/categories using LLM calls. The repository simply persists what it's given.

Consider reusing the prompt patterns already validated for summary generation (assemble pipeline leaf extraction, directional summaries) — same rigor, same schema-forced JSON, same reliability.

### D9 — Validation Must Be Fixed

Current validation is incomplete. Must ensure:
- `sourceVideoIds` contains valid YouTube IDs (11-char strings, not UUIDs — see D7)
- Required fields are actually required
- No stale/dangling references
- Content size guards work

### D10 — Methods: Simplify

- `append()` is redundant if `update()` supports content modification. Remove `append()` — route through `update()`.
- `update()` should support: `content`, `sourceVideoIds`, `category`, `tags`, `metadata`.
- Remove legacy confirm/discard commands and their handlers.

---

## 1. Study Object Schema (Target)

```javascript
{
  studyId:          UUID v4,              // primary key
  title:            string (1-200),
  content:          string (markdown, ≤100KB),
  sourceVideoIds:   string[],             // YouTube IDs (11-char), NOT videoEntryIds
  category:         string | null,        // domain classification (from pipeline)
  tags:             string[] (≤10, each ≤30 chars),
  createdDate:      epoch ms,
  lastModified:     epoch ms,
  version:          int (≥1),
  changeHistory:    ChangeLog[],          // length must equal version
  embedding:        Float32Array | null,  // generated at create/append time
  embeddingModel:   string | null,        // model that produced embedding
  embeddingDim:     number | null,        // dimension of embedding
  metadata:         Object | null         // pipeline context (deferred)
}
```

### ChangeLog entry:
```javascript
{
  timestamp:      epoch ms,
  operation:      'create' | 'update',
  contentLength:  number,
  videosAdded:    string[]     // YouTube IDs added in this change
}
```

### Key differences from current:
- `sourceVideoIds` stores YouTube IDs, not `videoEntryId` UUIDs → study independence
- `category` field added
- `metadata` field added (optional)
- `append()` removed → `update()` handles all modifications
- `operation: 'append'` removed from change history

---

## 2. CRUD API — Target State

| Method | Signature | Validates | Notes |
|--------|-----------|-----------|-------|
| `create()` | `{ title, content, sourceVideoIds, category, tags, metadata? } → studyId` | `_validateCreateParams` + `validateStudy` | Generates UUID, generates embedding |
| `get()` | `(studyId) → Study\|null` | `isValidUUID` | Direct IndexedDB lookup |
| `getAll()` | `() → Study[]` | none | Sorted by `lastModified` DESC |
| `getByCategory()` | `(category) → Study[]` | none | Filter by category |
| `getByTag()` | `(tag) → Study[]` | none | Filter by tag |
| `search()` | `(query, options?) → Study[]` | none | Text + semantic search over studies only |
| `update()` | `(studyId, { content?, sourceVideoIds?, category?, tags?, metadata? }) → Study` | `isValidUUID` + `validateStudy` | Generic update, regenerates embedding if content changed |
| `delete()` | `(studyId) → void` | `isValidUUID` | User-initiated only, no cascade |

### Removed methods:
- `append()` → merged into `update()`
- `export()` → move to UI layer (StudyViewer.js), not repository
- `update()` tag-only variant → generic update covers it

### Removed commands:
- `/confirm-save-note` → studies save immediately
- `/confirm-save-study` → studies save immediately
- `/discard-study` → user deletes via UI

---

## 3. Creation Paths — Simplified

### Single Path: Immediate Save

```
User action triggers study creation
  → Pipeline generates: { title, content, category, tags, sourceVideoIds (YouTube IDs) }
  → studyRepo.create({ title, content, sourceVideoIds, category, tags })
    → EmbeddingService.generateEmbedding(content)
    → save study with embedding + model tracking fields
  → return studyId
  → UI shows result + "Open Study" link
```

**No draft. No confirmation. No two-phase lifecycle.**

### Sources: YouTube IDs, Not Entry IDs

When a pipeline creates a study, it passes YouTube IDs (`video.youtubeId`, 11-char strings), not internal `videoEntryId` UUIDs. This means:
- Study survives video deletion from library
- `study-viewer.html` links work even if video entry gone
- No referential integrity concerns
- `export()` can build YouTube links without DB lookup

---

## 4. Embedding Pipeline

### Generation (at create/update time):

```javascript
// In create():
const embedding = await EmbeddingService.generateEmbedding(content);
study.embedding = EmbeddingService.normalize(embedding);
study.embeddingModel = EmbeddingService.resolvedModel;
study.embeddingDim = EmbeddingService.resolvedDim;

// In update() when content changes:
if (updates.content) {
  const embedding = await EmbeddingService.generateEmbedding(updates.content);
  study.embedding = EmbeddingService.normalize(embedding);
  study.embeddingModel = EmbeddingService.resolvedModel;
  study.embeddingDim = EmbeddingService.resolvedDim;
}
```

### Query (independent path):

```javascript
// StudyRepository.search() — studies only, never mixed with videos
async search(query, { semantic = true, category = null, tag = null } = {}) {
  // 1. Optional category/tag filter
  // 2. If semantic: generate query embedding, score studies by similarity
  // 3. If text: match title + content keyword
  // 4. Return ranked studies
}
```

**This method is called only when the user explicitly asks for studies.** The main `EmbeddingStore.searchSummaries/searchSections/searchChunks` remain video-only.

---

## 5. Validation Rules (Target)

| Field | Rule |
|-------|------|
| `studyId` | UUID v4, required |
| `title` | string, 1-200 chars, required |
| `content` | string, 1-100000 chars, required |
| `sourceVideoIds` | array of 11-char YouTube IDs, min 1, required |
| `category` | string ≤50 chars, optional (null allowed) |
| `tags` | array, ≤10, each string ≤30 chars, required (can be empty) |
| `version` | int ≥1, must match `changeHistory.length` |
| `changeHistory` | array, non-empty, each entry: `{ timestamp, operation, contentLength, videosAdded }` |
| `embedding` | Float32Array (normalized) or null |
| `embeddingModel` | string or null |
| `embeddingDim` | positive number or null |
| `metadata` | object or null |

### Changes from current:
- `sourceVideoIds` must be YouTube IDs (11-char), not UUIDs
- `category` field validated
- `content` has minimum length (no empty studies)
- `lastModified ≥ createdDate` enforced

---

## 6. Tag/Category Generation (Pipeline Responsibility)

The pipeline produces tags and category. The repository only persists.

### Reuse Summary Pipeline Patterns

The assemble pipeline (`services/summary/AssemblePipeline.js`) already does schema-forced JSON extraction of `{ topic, key_points, entities }` with reliable parsing. The same pattern applies:

```
Pipeline synthesis stage → LLM call → JSON { category, tags[] }
  → studyRepo.create({ ..., category, tags })
```

**This is a pipeline concern, not a repository concern.** The repository trusts the pipeline to produce valid tags/categories. Validation ensures shape, not quality.

---

## 7. Code to Remove

### Dead code (legacy draft workflow):
- `PipelineOrchestrator._executeSaveStudyConfirmation()` — only removed draft tag
- `PipelineOrchestrator._executeDiscardStudy()` — legacy discard
- `PipelineOrchestrator._saveConversationAsStudy()` — legacy "save" (replaced by draft)
- `PipelineOrchestrator._executeSaveNoteConfirmation()` — note save (separate concern)
- `PipelineOrchestrator._executeDiscardStudy()` — discard
- All `/confirm-save-*` and `/discard-*` command parsing in `_parseCommand()`

### Redundant methods:
- `StudyRepository.append()` → merge into `update()`
- `StudyRepository.update()` tag-only → generic `update()`

### Misleading names:
- `ollamaModel` field → rename to `model` or `providerModel` (deferred, not priority)

---

## 8. Migration Notes

### Existing studies in IndexedDB:
- Old `sourceVideoIds` contain `videoEntryId` UUIDs → need migration to YouTube IDs
- Migration: for each study, look up `videoEntryId` → get `youtubeId` → replace
- If video entry missing, mark as orphan (log warning, keep study)
- Add `category: null` to old studies
- Add `metadata: null` to old studies
- Generate embeddings for old studies (background job)

### Schema version bump:
- Current: v9
- Target: v10 (add `category`, `metadata`, change `sourceVideoIds` semantics)

---

## 9. Test Impact

### Tests to remove:
- `tests/integration/StudyCreationVerification.test.js` — uses mock, doesn't test real repo
- `tests/integration/SaveStudy.test.js` — tests legacy save path
- Any test referencing draft workflow

### Tests to add:
- Real `StudyRepository.create()` → IndexedDB round-trip
- `update()` with content change → embedding regeneration
- `update()` with source change → no embedding change
- `search()` text + semantic
- `getByCategory()` / `getByTag()`
- Validation: YouTube ID format, content size, required fields
- Migration: old schema → new schema

---

## 10. Implementation Order

1. **Schema + Repository**: Update `StudyRepository.create()`, replace `append()` with generic `update()`, add `search()`, `getByCategory()`, `getByTag()`
2. **Validation**: Fix `validateStudy()` for new fields, YouTube ID format, content size
3. **Embedding**: Add generation at create/update time, independent `search()` method
4. **Pipeline Integration**: Pass YouTube IDs instead of entry IDs, add category to creation payload
5. **Cleanup**: Remove draft workflow, legacy commands, dead code
6. **Migration**: v9 → v10 schema migration
7. **Tests**: Replace mock tests with real repo tests

---

## See Also

- `models/StudyRepository.js` — current CRUD (to be refactored)
- `models/validators.js` — `validateStudy()` (lines 575-681, to be updated)
- `sidepanel/StudiesTab.js` — study list UI
- `lib/StudyViewer.js` — study viewer page
- `services/PipelineOrchestrator.js` — creation paths (to be simplified)
- `services/EmbeddingService.js` — embedding generation (reuse pattern)
- `services/summary/AssemblePipeline.js` — tag/category extraction pattern (reuse)
- `specs/015_B-embedding-redesign/tasks/section-6-studies-placeholder.md` — embedding placeholder (superseded by D2)
