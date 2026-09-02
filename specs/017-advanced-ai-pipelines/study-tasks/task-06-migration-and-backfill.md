# Task 6: Schema Migration & Embedding Backfill

> **Spec**: `specs/017-advanced-ai-pipelines/study-system-audit.md`  
> **Section**: §8 (Migration Notes)  
> **Depends on**: Task 5 (clean codebase)  
> **Blocks**: None — final task

---

## Goal

Migrate existing studies in IndexedDB from v9 schema to v10, and backfill embeddings for studies that have `embedding: null`.

---

## Files to Touch

| File | Action |
|------|--------|
| `models/StudyRepository.js` | Add migration logic in `_setupStores()` |
| `services/EmbeddingService.js` | Read-only — use for backfill |

---

## Migration Steps

### Step 1: v9 → v10 Schema Migration

In `_setupStores()`, add migration block:

```javascript
if (oldVersion < 10) {
  console.log('🔄 Migrating studies to v10: adding category, metadata, converting sourceVideoIds...');
  
  const transaction = db.transaction(['studies'], 'readwrite');
  const store = transaction.objectStore('studies');
  const allStudies = await store.getAll();
  
  for (const study of allStudies) {
    // Convert sourceVideoIds from videoEntryId UUIDs to YouTube IDs
    if (study.sourceVideoIds && study.sourceVideoIds.length > 0) {
      const youtubeIds = [];
      for (const id of study.sourceVideoIds) {
        // If it's a UUID (legacy), look up the video
        if (typeof id === 'string' && id.length === 36 && id.includes('-')) {
          try {
            const videoEntryRepo = new VideoEntryRepository();
            const video = await videoEntryRepo.findById(id);
            if (video && video.youtubeId) {
              youtubeIds.push(video.youtubeId);
            }
            // If video not found, skip (orphaned reference)
          } catch (e) {
            console.warn(`Failed to migrate source ${id} for study ${study.studyId}:`, e);
          }
        } else {
          // Already a YouTube ID
          youtubeIds.push(id);
        }
      }
      study.sourceVideoIds = youtubeIds;
    }
    
    // Add new fields with defaults
    if (study.category === undefined) study.category = null;
    if (study.metadata === undefined) study.metadata = null;
    
    // Save migrated study
    await store.put(study);
  }
  
  console.log(`✅ Migrated ${allStudies.length} studies to v10`);
}
```

**Note**: `VideoEntryRepository` import needs to be dynamic to avoid circular dependency:
```javascript
const { VideoEntryRepository } = await import('./VideoEntryRepository.js');
```

---

### Step 2: Embedding Backfill

After schema migration, backfill embeddings for studies with `embedding: null`:

```javascript
async backfillEmbeddings() {
  const allStudies = await this.getAll();
  const needEmbedding = allStudies.filter(s => !s.embedding);
  
  console.log(`[StudyRepository] Backfilling embeddings for ${needEmbedding.length} studies...`);
  
  for (const study of needEmbedding) {
    try {
      const embedding = await EmbeddingService.generateEmbedding(study.content);
      if (embedding) {
        study.embedding = EmbeddingService.normalize(embedding);
        study.embeddingModel = EmbeddingService.resolvedModel;
        study.embeddingDim = EmbeddingService.resolvedDim;
        
        const db = await this.getDatabase();
        await db.put('studies', study);
        console.log(`  ✅ Backfilled embedding for: ${study.title}`);
      }
    } catch (e) {
      console.warn(`  ❌ Failed to backfill ${study.studyId}:`, e.message);
    }
  }
}
```

**When to call**: Either on first search with `semantic: true`, or via a UI trigger (Studies Tab "Generate Embeddings" button).

---

### Step 3: Update `_setupStores()` Version

```javascript
// In constructor:
super('YouTubeCollections', 10);  // was 9
```

---

## Step-by-Step Implementation

### Step 1: Update DB version to 10
- File: `models/StudyRepository.js`, line 59
- Change `super('YouTubeCollections', 9)` → `super('YouTubeCollections', 10)`

### Step 2: Add v9 → v10 migration block
- File: `models/StudyRepository.js`, in `_setupStores()`, after store creation
- Add migration logic for `sourceVideoIds` conversion
- Add `category: null`, `metadata: null` defaults

### Step 3: Add `backfillEmbeddings()` method
- File: `models/StudyRepository.js`, after `search()` method
- Implement backfill logic

### Step 4: Add trigger for backfill
- Option A: Call on Studies Tab load if any study has `embedding: null`
- Option B: Call on first `search(query, { semantic: true })` call
- **Recommendation**: Option B — lazy, doesn't block UI

---

## Legacy Code to Remove

None in this task. This is the final cleanup task.

---

## Parallel Actions

None — depends on Task 5 completing first.

---

## Test Impact

### Tests to add:
| Test | What it covers |
|------|---------------|
| `tests/integration/StudyMigration.test.js` | v9 → v10 migration: UUID → YouTube ID conversion |
| `tests/integration/StudyMigration.test.js` | Orphaned references handled gracefully |
| `tests/integration/StudyMigration.test.js` | New fields added with defaults |
| `tests/integration/StudyMigration.test.js` | `backfillEmbeddings()` generates embeddings |

### Tests to update:
| Test | Action |
|------|--------|
| All study tests | Verify they work with v10 schema |

### Tests to remove:
None.

---

## Verification

1. `node --check models/StudyRepository.js` — syntax OK
2. Run: `timeout 180 npm run test` — all suites green
3. Manual: Open extension with existing studies → migration runs → `sourceVideoIds` are YouTube IDs
4. Manual: Studies with `embedding: null` → call `backfillEmbeddings()` → embeddings populated
5. Manual: `studyRepo.search('query', { semantic: true })` → returns ranked results

---

## Checklist

- [ ] DB version bumped to 10
- [ ] v9 → v10 migration block added to `_setupStores()`
- [ ] `sourceVideoIds` converted from UUIDs to YouTube IDs
- [ ] Orphaned references handled gracefully (logged, skipped)
- [ ] `category: null`, `metadata: null` added to old studies
- [ ] `backfillEmbeddings()` method added
- [ ] Backfill triggered on first semantic search (lazy)
- [ ] `node --check models/StudyRepository.js` passes
- [ ] `timeout 180 npm run test` — all suites green
- [ ] Manual: existing studies migrated → `sourceVideoIds` are YouTube IDs
- [ ] Manual: `backfillEmbeddings()` populates embeddings for old studies

---

## Notes

- This is the final task. After completion, the study system is fully migrated and operational.
- Existing studies remain valid even if their source videos were deleted (YouTube IDs are preserved).
- Embeddings are generated lazily — no upfront cost for large libraries.

---

## Final Checklist

After all tasks complete:

- [ ] `create()` accepts `category`, `metadata`, YouTube IDs
- [ ] `update()` handles `content`, `sourceVideoIds`, `category`, `tags`, `metadata`
- [ ] `append()` removed
- [ ] `search()` supports text + semantic
- [ ] `getByCategory()`, `getByTag()` work
- [ ] Validation enforces YouTube ID format, content size, new fields
- [ ] Embeddings generated at create/update time
- [ ] Draft workflow fully removed
- [ ] Legacy confirm/discard commands removed
- [ ] Pipeline passes YouTube IDs, not UUIDs
- [ ] Existing studies migrated (v9 → v10)
- [ ] Embeddings backfilled for old studies
- [ ] All tests pass
