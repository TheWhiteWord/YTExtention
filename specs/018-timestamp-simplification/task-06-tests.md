# Task 6 — Tests: update test fixtures and assertions

**Goal**: Update all tests that use `repStart`/`repEnd` to use `segStart`/`segEnd` instead. Ensure no test breaks.

## Files

### 6a. `tests/unit/summary/assemble-pipeline.test.js` (lines 45-82)

**Current** — tests `buildChunks` and `buildSectionsArtifact` with `repStart`:

```js
describe('buildChunks — per-chunk repStart (D0.1)', () => {
  it('tracks repStart per chunk, not per chapter', () => {
    // Old bug: both chunks got repStart = 0 (chapter start).
    // New: chunk 2 gets repStart = 100 (start of the segment that began it).
    ...
    assert.strictEqual(chunks[0].repStart, 0, 'chunk 1 starts at 0');
    assert.strictEqual(chunks[1].repStart, 100, 'chunk 2 starts at 100 (not 0)');
  });
```

**Change** — update to test `segStart`/`segEnd`:

```js
describe('buildChunks — per-chunk segStart/segEnd (D0.1)', () => {
  it('tracks segStart per chunk, not per chapter', () => {
    // Old bug: both chunks got repStart = 0 (chapter start).
    // New: chunk 2 gets segStart = index of the segment that began it.
    ...
    assert.strictEqual(chunks[0].segStart, 0, 'chunk 1 starts at segment 0');
    assert.strictEqual(chunks[0].segEnd, 1, 'chunk 1 ends after segment 0');
    assert.strictEqual(chunks[1].segStart, 1, 'chunk 2 starts at segment 1 (not 0)');
    assert.strictEqual(chunks[1].segEnd, 2, 'chunk 2 ends after segment 1');
  });
```

### 6b. `tests/unit/summary/sections-artifact.test.js` (lines 56-78)

**Current** — tests `buildSectionsArtifact` with `repStart`/`repEnd`:

```js
describe('buildSectionsArtifact — repStart/repEnd (D0.1)', () => {
  it('repEnd[i] = repStart[i+1]; last repEnd = videoEnd', () => {
    ...
    assert.strictEqual(s[0].repStart, 0);
    assert.strictEqual(s[0].repEnd, 100); // = repStart of next section
    assert.strictEqual(s[1].repStart, 100);
    assert.strictEqual(s[1].repEnd, 300); // = videoEnd
  });
```

**Change** — update to test `segStart`/`segEnd`:

```js
describe('buildSectionsArtifact — segStart/segEnd (D0.1)', () => {
  it('passes through segStart/segEnd from leaves', () => {
    const leaves = [
      { segStart: 0, segEnd: 5, parsed: null, raw: 'RAW 1' },
      { segStart: 5, segEnd: 10, parsed: null, raw: 'RAW 2' },
      { segStart: 10, segEnd: 15, parsed: null, raw: 'RAW 3' }
    ];
    const s = buildSectionsArtifact(leaves);
    assert.strictEqual(s[0].segStart, 0);
    assert.strictEqual(s[0].segEnd, 5);
    assert.strictEqual(s[1].segStart, 5);
    assert.strictEqual(s[1].segEnd, 10);
    assert.strictEqual(s[2].segStart, 10);
    assert.strictEqual(s[2].segEnd, 15);
  });
```

### 6c. `tests/integration/ComparisonPipeline.test.js` (lines 493-708)

**Current** — test helper creates sections with `repStart`:

```js
{ text: `First section of ${id}...`, title: `Intro to ${id}`, repStart: 0 },
{ text: `Second section of ${id}...`, title: `Deep Dive ${id}`, repStart: 125 },
```

**Change** — add `segStart`/`segEnd`:

```js
{ text: `First section of ${id}...`, title: `Intro to ${id}`, segStart: 0, segEnd: 10 },
{ text: `Second section of ${id}...`, title: `Deep Dive ${id}`, segStart: 10, segEnd: 20 },
```

And update assertions to check derived timestamps.

### 6d. `tests/integration/GapAnalysis.test.js` (lines 52-331)

**Current** — sections with `repStart`/`repEnd`:

```js
{ repStart: 0, repEnd: 120 },
{ repStart: 120, repEnd: 300 },
```

**Change** — add `segStart`/`segEnd`:

```js
{ segStart: 0, segEnd: 10 },
{ segStart: 10, segEnd: 20 },
```

### 6e. `tests/unit/services/embedding-store-pooled.test.js` (lines 95-125)

**Current** — sections with `repStart`/`repEnd`:

```js
{ chapterIndex: 0, title: 'High', text: 'high score section', repStart: 0, repEnd: 50, ... }
```

**Change** — add `segStart`/`segEnd`:

```js
{ chapterIndex: 0, title: 'High', text: 'high score section', segStart: 0, segEnd: 5, ... }
```

And add a `transcript` array to the video fixture so `_getSectionTimestamps` can derive timestamps.

### 6f. `tests/unit/services/reindex-sweep.test.js` (lines 104-213)

**Current** — sections with `repStart`/`repEnd`:

```js
{ chapterIndex: 0, title: 'A', text: 'hello world', repStart: 0, repEnd: 100, embedding: null }
```

**Change** — add `segStart`/`segEnd`:

```js
{ chapterIndex: 0, title: 'A', text: 'hello world', segStart: 0, segEnd: 10, embedding: null }
```

## Verification

```bash
npm run test:unit
# Expected: 280/280 tests pass

npm run test:integration
# Expected: all integration tests pass
```

## Completion Summary

**Status**: ✅ Complete

**Changes made:**

1. **`tests/unit/summary/assemble-pipeline.test.js`** — Updated in Task 1 (6a).

2. **`tests/unit/summary/sections-artifact.test.js`** — Updated in Task 1 (6b).

3. **`tests/integration/ComparisonPipeline.test.js`**:
   - `makeVideoWithSections`: Added `transcript` array, changed `repStart` → `segStart`/`segEnd` (segment indices).
   - `makeVideoWithEmbeddedSections`: Added `transcript` array, changed `repStart: i * 120` → `segStart: i, segEnd: i + 1`.

4. **`tests/integration/GapAnalysis.test.js`**:
   - Updated all section fixtures to use `segStart`/`segEnd` instead of `repStart`/`repEnd`.
   - Added `transcript` arrays to video fixtures so `_getSectionTimestamps` can derive timestamps.

5. **`tests/unit/services/embedding-store-pooled.test.js`** — Updated in Task 4 (6e).

6. **`tests/unit/services/reindex-sweep.test.js`** — Updated section fixtures to use `segStart`/`segEnd`.

**Verification**: 17/17 prove tests, 280/280 unit tests, 73/73 integration tests pass.
