# Contract Tests - Phase 3.2

## Purpose

These tests validate the **contracts** defined for Phase 8 (Agentic Knowledge Synthesis). They are written using **Test-Driven Development (TDD)** principles:

1. ✅ Tests are written FIRST (before implementation)
2. ⚠️ Tests MUST FAIL initially (proving they actually test the feature)
3. ✅ Implementation is written to make tests pass
4. ✅ Refactor with confidence (tests prove nothing broke)

## Current Status

**All tests are EXPECTED TO FAIL** because the services are not yet implemented.

| Test | Status | Service | Methods Tested |
|------|--------|---------|----------------|
| T004 | ❌ FAIL | EmbeddingService | `generateMultiLevelEmbeddings()`, `normalize()` |
| T005 | ❌ FAIL | EmbeddingStore | `searchSummaries()`, `searchSections()`, `searchChunks()` |
| T006 | ❌ FAIL | RAGService | `executeQuery()`, `classifyQuery()` |
| T007 | ❌ FAIL | StudyRepository | `create()`, `append()`, `export()`, `getAll()` |

## How to Run

### Method 1: Browser Test Runner (Recommended)

1. Open `tests/contract/run-contract-tests.html` in Chrome
2. Click "Run All Tests" button
3. View results in the console output panel

**Benefits:**
- Visual UI with pass/fail indicators
- Runs tests one-by-one or all together
- Console interception shows all output
- No terminal needed

### Method 2: Individual Test Files

Open any test file directly in Chrome:

```bash
# Example
open tests/contract/embedding-service.test.js
```

The test will auto-run and output to browser console.

### Method 3: Node.js (Future)

After implementing services, tests can also run in Node.js:

```bash
node tests/contract/embedding-service.test.js
```

## Test Details

### T004: EmbeddingService Contract

**File:** `embedding-service.test.js`

**Contract:** `specs/008-agentic-knowledge-synthesis/contracts/embedding-service.contract.md`

**Tests:**
1. ✅ `generateMultiLevelEmbeddings()` returns all three levels (summary, sections, chunks)
2. ✅ All vectors are normalized (magnitude = 1.0)
3. ✅ `normalize()` handles unit vectors correctly
4. ✅ `normalize()` handles zero vectors without NaN
5. ✅ `normalize()` validates dimension count

**Expected Failures:**
- `EmbeddingService.generateMultiLevelEmbeddings is not a function`
- `EmbeddingService.normalize is not a function`

### T005: EmbeddingStore Contract

**File:** `embedding-store.test.js`

**Contract:** `specs/008-agentic-knowledge-synthesis/contracts/embedding-store.contract.md`

**Tests:**
1. ✅ `searchSummaries()` returns videos sorted by similarity
2. ✅ `searchSections()` returns section indices and context
3. ✅ `searchChunks()` returns timestamps and speaker info
4. ✅ `dotProduct()` computes cosine similarity accurately
5. ✅ Empty database returns empty results
6. ✅ Invalid level throws error

**Expected Failures:**
- `EmbeddingStore.searchSummaries is not a function`
- `EmbeddingStore.searchSections is not a function`
- `EmbeddingStore.searchChunks is not a function`

### T006: RAGService Contract

**File:** `rag-service.test.js`

**Contract:** `specs/008-agentic-knowledge-synthesis/contracts/rag-service.contract.md`

**Tests:**
1. ✅ `executeQuery()` adapts depth based on query type
2. ✅ Simple queries use depth=1 (summaries only)
3. ✅ Factual queries use depth=2 (summaries + sections)
4. ✅ Synthesis queries use depth=3 (all levels)
5. ✅ `classifyQuery()` correctly identifies query types
6. ✅ Response time under 2000ms for depth=1
7. ✅ Empty database returns helpful message

**Expected Failures:**
- `RAGService.executeQuery is not a function`
- `RAGService.classifyQuery is not a function`

### T007: StudyRepository Contract

**File:** `study-repository.test.js`

**Contract:** `specs/008-agentic-knowledge-synthesis/contracts/study-repository.contract.md`

**Tests:**
1. ✅ `create()` generates valid UUID
2. ✅ `create()` initializes version to 1
3. ✅ `append()` increments version
4. ✅ `append()` updates timestamp
5. ✅ `append()` records changes in history
6. ✅ `export()` generates valid markdown
7. ✅ `getAll()` returns all studies sorted by updatedAt
8. ✅ `getAll()` on empty database returns empty array

**Expected Failures:**
- `StudyRepository.create is not a function`
- `StudyRepository.append is not a function`
- `StudyRepository.export is not a function`
- `StudyRepository.getAll is not a function`

## Next Steps

1. ✅ **Phase 3.2 Complete** - All tests written and verified to fail
2. 🔨 **Phase 3.3** - Implement services to make tests pass
3. ✅ **Phase 3.4** - All tests should pass, proving implementation correct

## TDD Workflow

```
┌─────────────────────┐
│  1. Write Test      │  ← We are here
│     (FAIL expected) │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  2. Run Test        │  ← Next step
│     (Verify FAIL)   │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  3. Implement       │
│     (Minimal code)  │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  4. Run Test        │
│     (Should PASS)   │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  5. Refactor        │
│     (Keep PASS)     │
└─────────────────────┘
```

## Philosophy

> "Test-first development is a powerful technique that helps you write better code faster. The tests serve as executable documentation and prevent regressions." - Kent Beck

These tests are not just validation - they are the **specification** of how the services should behave.
