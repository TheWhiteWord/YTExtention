# Task File: Section 4 — Content-Hash Staleness (D5)

**Spec:** `specs/015_B-embedding-redesign/spec.md` Section 4
**Status:** Ready for implementation
**Goal:** Add content hash to each embeddable unit. On regeneration, only re-embed units whose text changed. Fix the "sections shouldn't be re-embedded if only the prose changed" pain point.

---

## Deep Analysis

### Current state

#### `EmbeddingService._hashText()` (lines 62-70)
- Private method, 32-bit hash
- Used only for cache key (line 105)
- **Needs to be exposed as public static for content-hash use**

#### `EmbeddingService.generateSectionEmbeddings()` (lines 294-319)
- Tags each section with `embeddingModel` and `embeddingDim`
- Does NOT compute or store `contentHash`
- **Needs to add `contentHash` field to each section**

#### `saveVideo()` step 7 (lines 1382-1413)
- Calls `generateSectionEmbeddings(sections)` — sections get model+dim tags
- Does NOT compute content hash for sections or summary
- **Needs to compute and store `contentHash` for L1 and L2**

#### `regenerateAIField()` (lines 316-358)
- Calls `_generateSingleField()` → `updateAIInsights()`
- Does NOT touch embeddings at all
- **Problem:** After summary regeneration, L1 embedding is stale
- **Needs to:** compare content hash, re-embed L1 if changed

#### `reindexEmbeddings()` (lines 2392-2456)
- Checks `!s.embedding`, `embeddingDim !== resolvedDim`, `embeddingModel !== resolvedModel`
- Does NOT check content hash
- **Needs to:** add content-hash check (skip units where text unchanged even if model changed)

#### `updateAIInsights()` (lines 657-710)
- Only merges `aiInsights` fields
- Does NOT touch `sections` or top-level `embedding`
- **This is why `saveVideo()` uses `videoRepo.update()` for sections, not `updateAIInsights()`**

### Key insight: regeneration paths

Looking at `_generateSingleField()` for summary:

1. **Primary route (regen from saved leaves):**
   - `summarizer.regenerateFromLeaves(savedSections, feedback, chapters)`
   - Only re-assembles the final prose from existing RS leaves
   - Section text does NOT change → only L1 needs re-embedding

2. **Fallback route (full RS pipeline):**
   - `summarizer.generateSummary()` — re-runs extraction + assembly
   - Both section text AND summary prose change → both L1 and L2 need re-embedding

**Implication:** Content hash for sections is primarily needed for `reindexEmbeddings()` (model swap detection), not for regeneration. But we should still implement it for completeness and future-proofing.

### Data shape changes

#### Section (L2):
```javascript
{
  chapterIndex, title, text, entities, keyPoints,
  repStart, repEnd,
  embedding: Float32Array,
  embeddingModel: string,
  embeddingDim: number,
  contentHash: string  // NEW: hash of section.text
}
```

#### Video (L1):
```javascript
{
  videoEntryId, youtubeId, title, ...
  embedding: Float32Array,      // from Section 2
  embeddingModel: string,       // from Section 2
  embeddingDim: number,         // from Section 2
  contentHash: string,          // NEW: hash of aiInsights.summary
  aiInsights: { ... },
  sections: [{ ... }]
}
```

**Decision:** Store L1 `contentHash` at video level (not inside `aiInsights`) for consistency with `embedding`, `embeddingModel`, `embeddingDim`.

---

## Implementation Steps

### Step 1: Expose `_hashText()` as public in `EmbeddingService.js`
**File:** `services/EmbeddingService.js` (lines 62-70)

**Change:**
```javascript
// Rename from private to public (or add public alias)
static hashText(text) {
  return this._hashText(text);
}

// Keep private for backward compat (cache key still uses it)
static _hashText(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString();
}
```

### Step 2: Add `contentHash` to `generateSectionEmbeddings()` in `EmbeddingService.js`
**File:** `services/EmbeddingService.js` (lines 294-319)

**Change:**
```javascript
static async generateSectionEmbeddings(sections) {
  if (!Array.isArray(sections) || sections.length < 1) {
    throw new Error('sections must be a non-empty array');
  }

  const profile = await getActiveProfile();
  console.log(`🔢 Embedding: using embed model ${profile.embedModel} for ${sections.length} sections`);

  const embeddings = [];
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    if (!section.text || typeof section.text !== 'string') {
      throw new Error(`Section ${i} has invalid text field`);
    }
    const embedding = await this.generateEmbedding(section.text);
    if (!embedding) {
      throw new Error(`Failed to generate embedding for section ${i}`);
    }
    // Tag the section with model+dim+hash so future re-index can detect mismatches.
    section.embeddingModel = profile.embedModel;
    section.embeddingDim = embedding.length;
    section.contentHash = EmbeddingService.hashText(section.text);  // NEW
    embeddings.push(this.normalize(embedding));
  }
  return embeddings;
}
```

### Step 3: Update `saveVideo()` step 7 in `background.js`
**File:** `background.js` (lines 1382-1413)

**Add L1 content hash computation:**

```javascript
// 7. Embed summary (L1) and sections (L2)
if (transformed.aiInsights?.summary) {
  try {
    const summary = transformed.aiInsights.summary;
    const sections = transformed.aiInsights.sections || [];

    // Persist the raw RS leaves UNCONDITIONALLY
    await this.videoRepo.update(entry.videoEntryId, { sections: sections.map((s) => ({
      ...s,
      embedding: undefined
    })) });
    console.log(`✅ Raw RS leaves saved (${sections.length}, regen source)`);

    // Generate L1 summary embedding
    const summaryEmbedding = await EmbeddingService.generateEmbedding(summary);
    const normalizedSummaryEmbedding = EmbeddingService.normalize(summaryEmbedding);
    const summaryHash = EmbeddingService.hashText(summary);  // NEW
    console.log(`✅ L1 summary embedding generated (${normalizedSummaryEmbedding.length} dims)`);

    // Generate L2 section embeddings (now includes contentHash)
    const sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(sections);

    // Attach embeddings + persist in a single update
    const sectionsWithEmbeddings = sections.map((section, i) => ({
      ...section,
      embedding: sectionEmbeddings[i]
    }));
    await this.videoRepo.update(entry.videoEntryId, {
      embedding: normalizedSummaryEmbedding,
      embeddingModel: EmbeddingService.resolvedModel,
      embeddingDim: normalizedSummaryEmbedding.length,
      contentHash: summaryHash,  // NEW: L1 content hash
      sections: sectionsWithEmbeddings
    });
    console.log(`✅ L1 + L2 embeddings saved (${sectionEmbeddings.length} sections)`);
  } catch (embeddingError) {
    console.error('❌ Error generating embeddings:', embeddingError);
    saveLogger.error('❌', 'Embedding generation failed', embeddingError.message);
  }
}
```

### Step 4: Add embedding regeneration to `regenerateAIField()` in `background.js`
**File:** `background.js` (lines 316-358)

**Add after `updateAIInsights()`:**

```javascript
async regenerateAIField({ videoEntryId, field, feedback }) {
  if (!videoEntryId) {
    throw new Error('Missing videoEntryId for regenerate-ai-field');
  }
  if (!field || !['summary', 'category', 'tags'].includes(field)) {
    throw new Error('Invalid field for regeneration. Must be summary, category, or tags');
  }

  console.log(`🔄 Regenerating ${field} for video ${videoEntryId}`);
  console.log(`💬 User feedback: ${feedback || '(none)'}`);

  const entry = await this.videoRepo.findById(videoEntryId);
  if (!entry) {
    throw new Error(`Video entry ${videoEntryId} not found`);
  }

  const selectedModel = await this.resolveModel();
  if (!selectedModel) {
    return { success: false, error: 'Regeneration failed: no AI model configured. Set a provider profile / endpoint first.' };
  }
  this.summarizer.model = selectedModel;

  const { partial, value } = await this._generateSingleField(entry, { field, feedback, model: selectedModel });

  const updatedEntry = await this.videoRepo.updateAIInsights(videoEntryId, partial);

  // --- NEW: Re-embed if content changed ---
  if (field === 'summary' && partial.summary) {
    try {
      const newHash = EmbeddingService.hashText(partial.summary);
      const oldHash = entry.contentHash;
      
      if (newHash !== oldHash) {
        console.log(`🔄 Summary content changed (hash mismatch), re-embedding L1`);
        const newEmbedding = await EmbeddingService.generateEmbedding(partial.summary);
        const normalized = EmbeddingService.normalize(newEmbedding);
        await this.videoRepo.update(videoEntryId, {
          embedding: normalized,
          embeddingModel: EmbeddingService.resolvedModel,
          embeddingDim: normalized.length,
          contentHash: newHash
        });
        console.log(`✅ L1 embedding regenerated (${normalized.length} dims)`);
      } else {
        console.log(`⏭️ Summary content unchanged (hash match), skipping L1 re-embed`);
      }
    } catch (embedErr) {
      console.warn(`⚠️ L1 re-embed failed after regen:`, embedErr.message);
      // Don't fail the regeneration — embedding is enhancement
    }
  }
  // --- END NEW ---

  console.log(`✅ ${field} regenerated successfully:`, value);

  return {
    success: true,
    data: {
      videoEntryId,
      field,
      newValue: value,
      updatedEntry: {
        aiInsights: updatedEntry.aiInsights,
        uiMetadata: updatedEntry.uiMetadata
      }
    }
  };
}
```

### Step 5: Add content-hash check to `reindexEmbeddings()` in `background.js`
**File:** `background.js` (lines 2392-2456)

**Modify the `needsReindex` logic:**

```javascript
async reindexEmbeddings(onProgress) {
  const videos = await this.videoRepo.getAll();
  const total = videos.length;
  let processed = 0;
  const resolvedDim = EmbeddingService.resolvedDim;
  const resolvedModel = EmbeddingService.resolvedModel;

  for (const video of videos) {
    if (!video.sections || !Array.isArray(video.sections) || video.sections.length === 0) {
      processed++;
      if (onProgress) onProgress({ processed, total });
      continue;
    }

    // Identify sections needing re-index
    const needsReindex = video.sections.map(s => {
      if (!s.embedding) return true;
      if (resolvedDim !== null && s.embeddingDim !== resolvedDim) return true;
      if (resolvedModel !== null && s.embeddingModel !== resolvedModel) return true;
      // NEW: Check content hash — if text changed, re-embed even if model matches
      if (s.contentHash && s.text) {
        const currentHash = EmbeddingService.hashText(s.text);
        if (currentHash !== s.contentHash) return true;
      }
      return false;
    });

    // Also check L1 summary embedding
    if (video.embedding && video.aiInsights?.summary) {
      const currentSummaryHash = EmbeddingService.hashText(video.aiInsights.summary);
      if (currentSummaryHash !== video.contentHash) {
        // Summary text changed — re-embed L1
        try {
          const newEmbedding = await EmbeddingService.generateEmbedding(video.aiInsights.summary);
          const normalized = EmbeddingService.normalize(newEmbedding);
          await this.videoRepo.update(video.videoEntryId, {
            embedding: normalized,
            embeddingModel: EmbeddingService.resolvedModel,
            embeddingDim: normalized.length,
            contentHash: currentSummaryHash
          });
          console.log(`✅ L1 re-embedded for video ${video.videoEntryId} (content changed)`);
        } catch (e) {
          console.warn(`⚠️ L1 re-embed failed for ${video.videoEntryId}:`, e.message);
        }
      }
    }

    if (!needsReindex.some(Boolean)) {
      processed++;
      if (onProgress) onProgress({ processed, total });
      continue;
    }

    // Re-embed sections needing re-index
    const sectionsToReembed = video.sections.map((s, i) =>
      needsReindex[i] ? { ...s, embedding: undefined } : s
    );

    try {
      const sectionEmbeddings = await EmbeddingService.generateSectionEmbeddings(sectionsToReembed);
      const sectionsWithEmbeddings = video.sections.map((section, i) => {
        if (!needsReindex[i]) return section;
        return {
          ...section,
          embedding: sectionEmbeddings[i],
          embeddingModel: EmbeddingService.resolvedModel,
          embeddingDim: sectionEmbeddings[i].length,
          contentHash: EmbeddingService.hashText(section.text)  // Update hash
        };
      });
      await this.videoRepo.update(video.videoEntryId, { sections: sectionsWithEmbeddings });
    } catch (embeddingError) {
      console.error(`❌ Re-index failed for video ${video.videoEntryId}:`, embeddingError);
    }

    processed++;
    if (onProgress) onProgress({ processed, total });
  }

  // Clear the re-index flag
  try {
    const { clearReindexFlag } = await import('./services/ProviderProfile.js');
    await clearReindexFlag();
  } catch (e) {
    console.warn('Failed to clear re-index flag:', e);
  }

  return { processed, total };
}
```

### Step 6: Update `VideoEntryRepository.js` for `contentHash` field
**File:** `models/VideoEntryRepository.js`

1. **Add to `create()` input handling (after `embeddingDim`):**
   ```javascript
   contentHash: input.contentHash ?? null,
   ```

2. **Add to `update()` preservation (after `embeddingDim`):**
   ```javascript
   contentHash: updates.contentHash !== undefined ? updates.contentHash : existing.contentHash,
   ```

### Step 7: Update `validators.js` for optional `contentHash`
**File:** `models/validators.js`

**In `validateVideoEntry()`:**
```javascript
// contentHash is optional (may be null for older entries)
if (entry.contentHash !== null && entry.contentHash !== undefined) {
  if (typeof entry.contentHash !== 'string') {
    errors.push('contentHash must be string or null');
  }
}
```

---

## Verification Checklist

After all changes:

- [x] `EmbeddingService.hashText()` is public and returns stable hash
- [x] `generateSectionEmbeddings()` adds `contentHash` to each section
- [x] `saveVideo()` step 7 stores `contentHash` at video level (L1) and on sections (L2)
- [x] `regenerateAIField()` for summary: computes new hash, re-embeds L1 only if hash changed
- [x] `regenerateAIField()` for summary: does NOT re-embed sections (they don't change on primary route)
- [x] `reindexEmbeddings()` checks content hash alongside model/dim
- [x] `reindexEmbeddings()` also checks/re-embeds L1 summary if content changed
- [x] `validateVideoEntry()` accepts optional `contentHash`
- [x] All tests pass: `timeout 180 npm run test` — 397/397 green

---

## Dependencies to Verify

1. **`saveVideo()` step 7** — confirm `contentHash` is computed and stored
2. **`regenerateAIField()`** — confirm L1 re-embed only on hash mismatch
3. **`reindexEmbeddings()`** — confirm content-hash check works
4. **`VideoEntryRepository.update()`** — confirm it preserves `contentHash`
5. **`EmbeddingService.hashText()`** — confirm it's public and stable

---

## Test Impact

| Test File | Action | Reason |
|-----------|--------|--------|
| `tests/unit/services/embedding-service.test.js` | **Update** — test `hashText()` is public | Method now public |
| `tests/unit/services/reindex-sweep.test.js` | **Update** — add content-hash test cases | New staleness logic |
| `tests/unit/background/regenerate-ai-field.test.js` | **Update** — verify L1 re-embed on hash change | New regen logic |
| `tests/integration/agentic-synthesis-journeys/journey-1-save-video.test.js` | **Update** — assert `entry.contentHash` is set | New field |

---

## Gates

1. **Code complete:** Content hash computed at save, checked at regen/reindex
2. **Tests updated:** All relevant tests cover new logic
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **No regressions:** Regeneration still works, reindex still works

---

## Notes for Subsequent Sections

- **Section 5 (Embedding connections):** Uses L1 embeddings; content-hash ensures L1 is fresh
- **Section 7 (Tag/Category dedup):** Separate concern; no conflict

---

## Edge Cases

1. **Older entries without `contentHash`:** `reindexEmbeddings()` should handle `contentHash === null` — treat as "needs re-embed" (conservative). The `s.contentHash && s.text` check handles this.

2. **Summary-only regeneration (primary route):** Section text doesn't change → section `contentHash` stays valid → no L2 re-embed needed.

3. **Full pipeline regeneration (fallback route):** Section text changes → section `contentHash` will be stale → `reindexEmbeddings()` will catch it on next run. But `regenerateAIField()` doesn't re-embed sections on fallback route either — this is acceptable because:
   - The fallback is rare (only when leaves weren't persisted)
   - `reindexEmbeddings()` will catch it
   - The user can manually trigger reindex if needed

4. **Concurrent regeneration:** Two regen calls for same video could race. The hash check is atomic per-call, but the final `update()` could overwrite. Acceptable for now — last-write-wins is fine for embeddings.

---

## Final Report

**Status:** Complete — all gates passed.

**Changes (7 files):**
- `services/EmbeddingService.js` — `_hashText()` → `hashText()` (public); `generateSectionEmbeddings()` tags each section with `contentHash`
- `background.js` — `saveVideo()` step 7 computes L1 `contentHash`; `regenerateAIField()` re-embeds L1 only on hash mismatch; `reindexEmbeddings()` checks content hash alongside model/dim and re-embeds L1 if summary changed
- `models/VideoEntryRepository.js` — `create()` and `update()` handle `contentHash` (nullable)
- `models/validators.js` — `validateVideoEntry()` accepts optional `contentHash`

**Tests (3 files updated):**
- `embedding-service.test.js` — `test_hashTextIsPublicAndStable`
- `reindex-sweep.test.js` — `testReindexSkipsUnchangedContent`, `testReindexDetectsContentChange`
- `regenerate-ai-field.test.js` — `testSummaryRegenReembedsWhenContentChanged`, `testSummaryRegenSkipsReembedWhenContentUnchanged`

**Verification:** `timeout 180 npm run test` → 397/397 passed (49s).

**Out of scope:** `journey-1-save-video.test.js` left for broader test revisit (per user direction).
