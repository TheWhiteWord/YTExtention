# Task 7: YouTube Search Links for Genuinely Missing Topics

> **Spec**: `specs/017-advanced-ai-pipelines/brief-gaps.md`
> **Section**: Accepted Optimizations — G (YouTube Search Links for Genuinely Missing Topics)
> **Depends on**: Task 6 (near-match reclassification)
> **Blocks**: Task 8

---

## Goal

For genuinely missing topics (after near-match reclassification), surface a YouTube search link. Turns the gap report into an actionable next step — the user can click to find videos on missing topics.

---

## Current State Analysis

### Missing Topics Listed Without Actionability

The coverage analysis produces a list of missing topics, but there's no way for the user to act on them. The report says "missing: backpropagation" but doesn't help the user find content on it.

### Zero Implementation Cost

Once concept strings exist, generating a YouTube search URL is trivial — no embedding, no LLM call, just string concatenation.

---

## Target State

### New `_generateSearchLinks` Method

```javascript
_generateSearchLinks(concepts) {
  return concepts.map(concept => {
    const conceptName = typeof concept === 'string' ? concept : concept.concept || concept.name;
    const searchQuery = `${conceptName} explained`;
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
    
    return {
      ...(typeof concept === 'string' ? { concept } : concept),
      searchUrl,
      searchQuery
    };
  });
}
```

### Updated Markdown Format

```javascript
## Missing Topics (${coverage.missing.percentage}%)
${coverage.missing.concepts.map(c => {
  const name = typeof c === 'string' ? c : c.concept || c.name;
  const priority = c.priority ? ` (Priority: ${c.priority})` : '';
  const link = c.searchUrl ? ` [🔗](${c.searchUrl})` : '';
  return `- ${name}${priority}${link}`;
}).join('\n')}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_generateSearchLinks`; update markdown format to include links |
| `tests/integration/GapAnalysis.test.js` | Add search link tests |

---

## Step-by-Step Implementation

### Step 1: Add `_generateSearchLinks`

```javascript
_generateSearchLinks(concepts) {
  return concepts.map(concept => {
    const conceptName = typeof concept === 'string' ? concept : concept.concept || concept.name;
    const searchQuery = `${conceptName} explained`;
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;

    return {
      ...(typeof concept === 'string' ? { concept } : concept),
      searchUrl,
      searchQuery
    };
  });
}
```

### Step 2: Update `_executeGaps`

```javascript
// After reclassification:
const genuinelyMissing = reclassifiedMissing.filter(c => 
  (typeof c === 'string') || c.coverage === 'absent' || c.coverage === 'missing'
);
const missingWithLinks = this._generateSearchLinks(genuinelyMissing);
```

### Step 3: Update Markdown Format

```javascript
## Missing Topics (${coverage.missing.percentage}%)
${missingWithLinks.map(c => {
  const name = typeof c === 'string' ? c : c.concept || c.name;
  const priority = c.priority ? ` (Priority: ${c.priority})` : '';
  const link = c.searchUrl ? ` [🔗](${c.searchUrl})` : '';
  return `- ${name}${priority}${link}`;
}).join('\n')}
```

---

## Legacy Code to Remove

None — additive.

---

## Parallel Actions

None — depends on Task 6.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/GapAnalysis.test.js` | Search links generated for missing concepts |
| `tests/integration/GapAnalysis.test.js` | Search URLs properly encoded |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/gaps "machine learning"` → missing topics have YouTube search links

---

## Checklist

- [x] `_generateSearchLinks` creates YouTube search URLs
- [x] URLs properly encoded
- [x] Markdown format includes links
- [x] `_executeGaps` calls search link generation
- [x] New test: search links generated
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 8 (Incremental Cache)**: The search links don't affect caching — they're deterministic from concept strings.

---

## Design Decisions

### Why "explained" in the search query?

The brief shows: `${concept + " " + domain + " explained"}`. Adding "explained" biases the search toward educational content rather than just any mention of the concept. This is more useful for filling knowledge gaps.

### Why zero implementation cost?

Once concept strings exist, generating a YouTube search URL is trivial — no embedding, no LLM call, just string concatenation. The brief explicitly notes this as "zero implementation cost once concept strings exist."

---

## Final Brief

**Task 7 completed.** Two changes, zero new LLM calls, 5 new tests.

**Code changes:**

| File | Change |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Added `_generateSearchLinks(concepts, domain)` — maps concepts to `{ ...concept, searchUrl, searchQuery }` with properly encoded YouTube search URLs (`https://www.youtube.com/results?search_query=${encodeURIComponent(concept + " " + domain + " explained")}`) |
| `services/pipelines/AnalysisPipeline.js` | Updated `_executeGaps`: after reclassification, filters genuinely missing (`coverage !== 'covered_elsewhere'`), runs them through `_generateSearchLinks`, and renders the markdown with `[🔗](url)` links |
| `services/pipelines/AnalysisPipeline.js` | Updated Missing Topics markdown section to render priority + search link per concept |
| `tests/integration/GapAnalysis.test.js` | Added 5 tests: search links generated, URL encoding, string concepts, property preservation, pipeline output includes links |
| `tests/integration/GapAnalysis.test.js` | Fixed pre-existing `indexedDB is not defined` failures by adding `mockTagRepo` to base pipeline (5 previously-broken tests now pass) |

**Verification:**
- `node --check services/pipelines/AnalysisPipeline.js` → OK
- `node tests/integration/GapAnalysis.test.js` → 35/35 passed
- `timeout 180 npm run test` → 412/412 passed

**Implementation note:** The task's suggested filter (`c.coverage === 'absent' || c.coverage === 'missing'`) was wrong — after `_reclassifyMissingConcepts`, genuinely missing concepts have **no `coverage` field**, while reclassified ones get `coverage: 'covered_elsewhere'`. The correct filter is `c.coverage !== 'covered_elsewhere'`. Also used the brief's search query format (`${concept} ${domain} explained`) per the task's own Design Decisions section.
