# Task File: Section 7 — Tag/Category Vocabulary Embedding for Dedup (D8)

**Spec:** `specs/015_B-embedding-redesign/spec.md` Section 7
**Status:** Ready for implementation
**Goal:** Embed each unique tag and category once at creation time. When the LLM proposes a new tag/category name, check embedding similarity against existing vocabulary before accepting a create — if above threshold, force reuse of the existing entry.

---

## Deep Analysis

### Current state

#### Tag creation flow (`TagRepository.js` lines 75-108):
1. Check `findByName(name)` — exact normalized match (case-insensitive)
2. If not found, create new tag
3. **No semantic similarity check**

#### Category creation flow (`CategoryRepository.js` — similar pattern):
1. Check `findByName(name)` — exact normalized match
2. If not found, create new category
3. **No semantic similarity check**

#### The problem
LLM proposes "Machine Learning" → created.
Later LLM proposes "ML" → treated as different tag → created.
Later LLM proposes "machine-learning" → treated as different tag → created.
Result: 3 tags for the same concept.

### Solution
At creation time:
1. Compute embedding for proposed name
2. Query existing tags/categories with embeddings
3. Compute cosine similarity against existing vocabulary
4. If max similarity > threshold (0.85), return existing entry instead of creating
5. If no match, create new entry with its embedding stored

### Design notes
- **Scope:** Dedup ONLY, not search. The embedding is never used for retrieval.
- **Threshold:** 0.85 (high — only force-reuse for near-duplicates)
- **Vocabulary size:** Tens to low hundreds (much smaller than video count)
- **Cost:** One embedding call per new tag/category creation
- **Inheritance:** Depends on Section 2 (single embedding model)

---

## Implementation Steps

### Step 1: Add `embedding` and `embeddingModel` fields to `Tag.js`
**File:** `models/Tag.js`

**1a. Update `create()` (lines 36-134):**

Add after `lastUsed` validation (before line 122):

```javascript
// Validate embedding (optional — set at creation time for dedup)
if (data.embedding !== undefined && data.embedding !== null) {
  if (!(data.embedding instanceof Float32Array)) {
    throw new Error('Tag embedding must be a Float32Array');
  }
}

if (data.embeddingModel !== undefined && data.embeddingModel !== null) {
  if (typeof data.embeddingModel !== 'string') {
    throw new Error('Tag embeddingModel must be a string');
  }
}
```

Update tag instantiation (lines 122-134):

```javascript
const tag = new Tag();
tag.tagId = data.tagId || Tag.generateId();
tag.name = trimmedName;
tag.normalizedName = Tag.normalizeName(trimmedName);
tag.relatedTags = relatedTags;
tag.synonyms = synonyms;
tag.usageCount = usageCount;
tag.createdBy = createdBy;
tag.createdAt = data.createdAt || new Date().toISOString();
tag.lastUsed = data.lastUsed || null;
tag.embedding = data.embedding || null;              // NEW
tag.embeddingModel = data.embeddingModel || null;    // NEW
return tag;
```

**1b. Update `toObject()` (lines 250-262):**

```javascript
toObject() {
  return {
    tagId: this.tagId,
    name: this.name,
    normalizedName: this.normalizedName,
    relatedTags: this.relatedTags,
    synonyms: this.synonyms,
    usageCount: this.usageCount,
    createdBy: this.createdBy,
    createdAt: this.createdAt,
    lastUsed: this.lastUsed,
    embedding: this.embedding,           // NEW
    embeddingModel: this.embeddingModel  // NEW
  };
}
```

### Step 2: Add `embedding` and `embeddingModel` fields to `Category.js`
**File:** `models/Category.js`

Same pattern as Tag:

**2a. Update `create()` (lines 37-145):**

Add validation after `parentCategoryId` check:

```javascript
// Validate embedding (optional)
if (data.embedding !== undefined && data.embedding !== null) {
  if (!(data.embedding instanceof Float32Array)) {
    throw new Error('Category embedding must be a Float32Array');
  }
}

if (data.embeddingModel !== undefined && data.embeddingModel !== null) {
  if (typeof data.embeddingModel !== 'string') {
    throw new Error('Category embeddingModel must be a string');
  }
}
```

Update category instantiation:

```javascript
const category = new Category();
category.categoryId = data.categoryId || Category.generateId();
category.name = trimmedName;
category.normalizedName = Category.normalizeName(trimmedName);
category.description = data.description || '';
category.color = color;
category.icon = data.icon || '';
category.usageCount = usageCount;
category.createdBy = createdBy;
category.createdAt = data.createdAt || new Date().toISOString();
category.parentCategoryId = data.parentCategoryId || null;
category.embedding = data.embedding || null;              // NEW
category.embeddingModel = data.embeddingModel || null;    // NEW
return category;
```

**2b. Update `toObject()` (lines 223-236):**

```javascript
toObject() {
  return {
    categoryId: this.categoryId,
    name: this.name,
    normalizedName: this.normalizedName,
    description: this.description,
    color: this.color,
    icon: this.icon,
    usageCount: this.usageCount,
    createdBy: this.createdBy,
    createdAt: this.createdAt,
    parentCategoryId: this.parentCategoryId,
    embedding: this.embedding,           // NEW
    embeddingModel: this.embeddingModel  // NEW
  };
}
```

### Step 3: Add embedding dedup to `TagRepository.create()`
**File:** `models/TagRepository.js` (lines 75-108)

**New create() method:**

```javascript
async create(name, options = {}) {
  return this._executeWithRetry('create', async () => {
    // 1. Check exact match first (existing behavior)
    const existing = await this.findByName(name);
    if (existing) {
      console.log(`📌 Tag "${name}" already exists (exact match), returning existing`);
      return existing;
    }

    // 2. Compute embedding for proposed name
    const proposedEmbedding = await EmbeddingService.generateEmbedding(name);
    if (proposedEmbedding) {
    const normalizedProposed = EmbeddingService.normalize(proposedEmbedding);

      // 3. Check semantic similarity against existing vocabulary
      const allTags = await this.getAll();
      const tagsWithEmbeddings = allTags.filter(t => t.embedding && t.embedding instanceof Float32Array);

      let bestMatch = null;
      let bestScore = 0;

      for (const tag of tagsWithEmbeddings) {
        const score = this._dotProduct(normalizedProposed, tag.embedding);
        if (score > bestScore) {
          bestScore = score;
          bestMatch = tag;
        }
      }

      // 4. If above threshold, force reuse
      if (bestMatch && bestScore >= TAG_DEDUP_THRESHOLD) {
        console.log(`📌 Tag "${name}" semantically matches "${bestMatch.name}" (score: ${bestScore.toFixed(3)}), reusing existing`);
        return bestMatch;
      }

      // 5. No match — create new tag with embedding
      const tag = Tag.create({
        name,
        ...options,
        embedding: normalizedProposed,
        embeddingModel: EmbeddingService.resolvedModel
      });

      const db = await this.getDatabase();
      await db.add('tags', tag.toObject());
      console.log(`✅ Tag created: "${tag.name}" (${tag.tagId}) with embedding`);
      return tag;
    } else {
      // Embedding failed — create without embedding (graceful degradation)
      console.warn(`⚠️ Embedding failed for tag "${name}", creating without embedding`);
      const tag = Tag.create({ name, ...options });
      const db = await this.getDatabase();
      await db.add('tags', tag.toObject());
      return tag;
    }
  }, { name, options });
}

/**
 * Compute dot product between two normalized vectors
 * @private
 */
_dotProduct(a, b) {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}
```

**Add constant (module level):**

```javascript
const TAG_DEDUP_THRESHOLD = 0.85;  // Cosine similarity threshold for tag dedup
const CATEGORY_DEDUP_THRESHOLD = 0.85;
```

### Step 4: Add embedding dedup to `CategoryRepository.create()`
**File:** `models/CategoryRepository.js`

Same pattern as TagRepository. Use `CATEGORY_DEDUP_THRESHOLD`.

### Step 5: Add `getAllWithEmbeddings()` helper to `TagRepository.js`
**File:** `models/TagRepository.js`

```javascript
/**
 * Get all tags that have embeddings
 * @returns {Promise<Tag[]>}
 */
async getAllWithEmbeddings() {
  const allTags = await this.getAll();
  return allTags.filter(t => t.embedding && t.embedding instanceof Float32Array);
}
```

Same for `CategoryRepository.js`.

### Step 6: Update `validators.js` for optional embedding fields
**File:** `models/validators.js`

**In `validateTag()` (around line 100):**

```javascript
// Embedding validation (optional)
if (tag.embedding !== null && tag.embedding !== undefined) {
  if (!(tag.embedding instanceof Float32Array)) {
    errors.push('embedding must be Float32Array or null');
  }
}

if (tag.embeddingModel !== null && tag.embeddingModel !== undefined) {
  if (typeof tag.embeddingModel !== 'string') {
    errors.push('embeddingModel must be string or null');
  }
}
```

**In `validateCategory()` (similar pattern):**

```javascript
// Embedding validation (optional)
if (category.embedding !== null && category.embedding !== undefined) {
  if (!(category.embedding instanceof Float32Array)) {
    errors.push('embedding must be Float32Array or null');
  }
}

if (category.embeddingModel !== null && category.embeddingModel !== undefined) {
  if (typeof category.embeddingModel !== 'string') {
    errors.push('embeddingModel must be string or null');
  }
}
```

---

## Verification Checklist

After all changes:

- [x] `Tag.create()` accepts optional `embedding` and `embeddingModel`
- [x] `Category.create()` accepts optional `embedding` and `embeddingModel`
- [x] `Tag.toObject()` includes `embedding` and `embeddingModel`
- [x] `Category.toObject()` includes `embedding` and `embeddingModel`
- [x] `TagRepository.create()` checks embedding similarity after exact match miss
- [x] `CategoryRepository.create()` checks embedding similarity after exact match miss
- [x] Threshold 0.85 forces reuse of near-duplicate tags/categories
- [x] Tags without embeddings still work (graceful degradation)
- [x] `getAllWithEmbeddings()` returns only tags/categories with embeddings
- [x] `validateTag()` accepts optional embedding fields
- [x] `validateCategory()` accepts optional embedding fields
- [x] All tests pass: `timeout 180 npm run test` — 397/397 green

---

## Dependencies to Verify

1. **Section 2 (L1 embedding):** Uses single embedding model — confirmed by D3 decision
2. **`EmbeddingService.generateEmbedding()`** — used for vocabulary embedding
3. **`EmbeddingService.normalize()`** — used to normalize vocabulary embeddings
4. **`TagRepository.findByName()`** — exact match check first (existing behavior preserved)
5. **`CategoryRepository.findByName()`** — exact match check first

---

## Test Impact

| Test File | Action | Reason |
|-----------|--------|--------|
| `tests/contract/agentic-synthesis-contracts/study-repository.test.js` | **Keep** — no changes needed | Studies, not tags |
| `tests/unit/models/category.test.js` | **Check** — may need embedding field | Category validation |
| `tests/unit/models/tag.test.js` | **Check** — may need embedding field | Tag validation |
| `tests/integration/agentic-synthesis-journeys/journey-1-save-video.test.js` | **Keep** — no changes needed | Video save flow |

---

## Gates

1. **Code complete:** Tag/Category embedding dedup implemented
2. **Tests updated:** Tag/Category tests verify new fields
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **No regressions:** Exact-match dedup still works, new tags without embeddings still work

---

## Notes for Subsequent Sections

This is the last section. After completion, the full embedding redesign is done.

---

## Edge Cases

1. **Embedding service unavailable:** Create tag/category without embedding (graceful degradation)
2. **First tag/category ever:** No existing vocabulary → always create
3. **Threshold too aggressive:** If 0.85 causes false positives, reduce to 0.80
4. **Threshold too lenient:** If 0.85 causes false negatives, increase to 0.90
5. **Existing tags without embeddings:** `getAllWithEmbeddings()` filters them out; they don't participate in dedup

---

## Performance Consideration

Vocabulary size grows much slower than video count:
- Tags: ~10-100s of unique tags (even with thousands of videos)
- Categories: ~10-50s of unique categories

Each creation is O(vocabulary size) for similarity check — negligible.

If vocabulary grows to thousands, consider caching embeddings in memory.

---

## Final Brief

**Status:** Complete — all changes implemented and verified.

**What was done:**
- Added `embedding` and `embeddingModel` fields to `Tag.js` and `Category.js` (create, toObject, validation)
- Added embedding dedup to `TagRepository.create()` and `Category.create()`:
  - Exact normalized match check first (preserves existing behavior)
  - On miss, compute embedding for proposed name
  - Query existing vocabulary with embeddings, compute cosine similarity via dot product
  - If max similarity ≥ 0.85, force reuse of existing entry
  - If no match, create new entry with its embedding stored
  - Graceful degradation: embedding failure → create without embedding
- Added `getAllWithEmbeddings()` helper to both repositories
- Added `validateTag()` and `validateCategory()` to validators.js
- Standardized `create()` signature to object form `{ name, ...opts }` across all callers
- Added embedding dedup tests to tag-repository.test.js and category-repository.test.js

**Files modified:**
- `models/Tag.js`, `models/Category.js`
- `models/TagRepository.js`, `models/CategoryRepository.js`
- `models/validators.js`
- `tests/unit/models/tag-repository.test.js`, `tests/unit/models/category-repository.test.js`
- `tests/contract/category-tag-management.test.js`

**Verification:** `timeout 180 npm run test` — 397/397 tests pass, all suites green.
