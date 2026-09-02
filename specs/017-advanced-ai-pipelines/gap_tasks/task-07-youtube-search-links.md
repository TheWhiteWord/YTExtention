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

- [ ] `_generateSearchLinks` creates YouTube search URLs
- [ ] URLs properly encoded
- [ ] Markdown format includes links
- [ ] `_executeGaps` calls search link generation
- [ ] New test: search links generated
- [ ] `node --check services/pipelines/AnalysisPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 8 (Incremental Cache)**: The search links don't affect caching — they're deterministic from concept strings.

---

## Design Decisions

### Why "explained" in the search query?

The brief shows: `${concept + " " + domain + " explained"}`. Adding "explained" biases the search toward educational content rather than just any mention of the concept. This is more useful for filling knowledge gaps.

### Why zero implementation cost?

Once concept strings exist, generating a YouTube search URL is trivial — no embedding, no LLM call, just string concatenation. The brief explicitly notes this as "zero implementation cost once concept strings exist."
