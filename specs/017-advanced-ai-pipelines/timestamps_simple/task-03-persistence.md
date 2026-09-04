# Task 3 — Persistence: carry `segStart`/`segEnd` through to storage

**Goal**: Ensure `segStart`/`segEnd` are persisted alongside sections so consumers can derive timestamps at read time.

## Files

### 3a. `lib/PreviewDataTransformer.js` (lines 108-120)

**Current** — maps sections to a shape that drops `segStart`/`segEnd`:

```js
const sections = Array.isArray(aiInsights.sections)
  ? aiInsights.sections.map((s) => ({
      chapterTitle: s.chapterTitle ?? s.title ?? null,
      chapterIndex: s.chapterIndex ?? null,
      title: s.title ?? s.chapterTitle ?? null,
      text: s.text ?? '',
      entities: s.entities ?? [],
      keyPoints: s.keyPoints ?? []
    }))
  : null;
```

**Change** — add `segStart`/`segEnd` to the mapping:

```js
const sections = Array.isArray(aiInsights.sections)
  ? aiInsights.sections.map((s) => ({
      chapterTitle: s.chapterTitle ?? s.title ?? null,
      chapterIndex: s.chapterIndex ?? null,
      title: s.title ?? s.chapterTitle ?? null,
      text: s.text ?? '',
      entities: s.entities ?? [],
      keyPoints: s.keyPoints ?? [],
      segStart: s.segStart ?? null,
      segEnd: s.segEnd ?? null
    }))
  : null;
```

### 3b. `background.js` (lines 1819-1828)

**Current** — maps sections without `segStart`/`segEnd`:

```js
sections: Array.isArray(summaryResult.sections)
  ? summaryResult.sections.map((s) => ({
      chapterTitle: s.chapterTitle ?? s.title ?? null,
      chapterIndex: s.chapterIndex ?? null,
      title: s.title ?? s.chapterTitle ?? null,
      text: s.text ?? '',
      entities: s.entities ?? [],
      keyPoints: s.keyPoints ?? []
    }))
  : []
```

**Change** — add `segStart`/`segEnd`:

```js
sections: Array.isArray(summaryResult.sections)
  ? summaryResult.sections.map((s) => ({
      chapterTitle: s.chapterTitle ?? s.title ?? null,
      chapterIndex: s.chapterIndex ?? null,
      title: s.title ?? s.chapterTitle ?? null,
      text: s.text ?? '',
      entities: s.entities ?? [],
      keyPoints: s.keyPoints ?? [],
      segStart: s.segStart ?? null,
      segEnd: s.segEnd ?? null
    }))
  : []
```

### 3c. `background.js` (line 1476)

**Current**:
```js
const sections = transformed.aiInsights.sections || [];
```

**No change needed** — `segStart`/`segEnd` will be present on the sections from `PreviewDataTransformer`. The embedding attachment code (lines 1495-1501) spreads `...section` which will carry them through.

## Verification

```bash
npm run test:unit
# Expected: 280/280 tests pass
```

## Completion Summary

**Status**: ✅ Complete

**Changes made:**

1. **`lib/PreviewDataTransformer.js`** — Added `segStart: s.segStart ?? null` and `segEnd: s.segEnd ?? null` to the sections mapping in `_transformAIInsights`.

2. **`background.js` (line ~1819)** — Added `segStart`/`segEnd` to the sections mapping in `generateAIInsights`.

3. **`background.js` (line ~1495)** — No change needed; the `...section` spread in the embedding attachment code already carries `segStart`/`segEnd` through to the persisted shape.

**Verification**: 280/280 tests pass.
