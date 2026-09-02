# Task 3: Structured Curriculum Elicitation (Two-Step)

> **Spec**: `specs/017-advanced-ai-pipelines/brief-gaps.md`
> **Section**: Accepted Optimizations — C (Structured Curriculum Elicitation)
> **Depends on**: Task 2 (concept dedup/clustering)
> **Blocks**: Tasks 4-8

---

## Goal

Split the single vague coverage analysis call into two steps: (1) generate a reference curriculum first, (2) compare covered concepts against it. Cache the curriculum by domain so it can be reused across runs.

---

## Current State Analysis

### Single Vague Call

`_analyzeCoverage` (AnalysisPipeline.js:752-783) makes a single call: "Compare these covered concepts to a typical complete curriculum." The LLM adjusts the curriculum toward what you cover — if you cover "SGD", the LLM may conclude that "optimization" is well-covered even if you only know one optimizer.

### The Brief's Two-Step Approach

1. Generate reference curriculum (cached by domain)
2. Compare covered concepts against generated curriculum

---

## Target State

### New `_generateCurriculum` Method

```javascript
async _generateCurriculum(domain) {
  const prompt = `
List the key topics in a complete introductory-to-intermediate curriculum for "${domain}".
Organize into: foundations, core topics, advanced topics.
Be specific — name actual techniques, algorithms, concepts, not just categories.
Return JSON: { foundations: [], core: [], advanced: [] }
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });

  try {
    const curriculum = this._parseJSON(response.content);
    return curriculum;
  } catch (e) {
    console.warn('Curriculum generation failed, using fallback', e);
    return { foundations: [], core: [], advanced: [] };
  }
}
```

### Updated `_analyzeCoverage`

```javascript
async _analyzeCoverage(concepts, domain, curriculum) {
  const prompt = `
Domain: "${domain}"

Reference curriculum for ${domain}:
${JSON.stringify(curriculum)}

Covered concepts (with coverage level): ${JSON.stringify(concepts)}

Identify: wellCovered, partiallyCovered, missing — mapped to curriculum sections.

Return JSON:
{
  "wellCovered": { "concepts": ["c1", "c2"], "percentage": 50 },
  "partiallyCovered": { "concepts": [{"name": "c3", "suggestion": "needs more depth"}], "percentage": 30 },
  "missing": { "concepts": [{"name": "c4", "priority": "high"}], "percentage": 20 },
  "recommendations": "text"
}
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });

  try {
    return this._parseJSON(response.content);
  } catch (e) {
    console.error('Coverage analysis failed', e);
    return {
      wellCovered: { concepts: concepts.map(c => c.concept || c), percentage: 100 },
      partiallyCovered: { concepts: [], percentage: 0 },
      missing: { concepts: [], percentage: 0 },
      recommendations: "Analysis failed."
    };
  }
}
```

### Updated `_executeGaps`

```javascript
// Stage 3: Coverage Analysis
this._updateStage(stages, 'coverage', 'in-progress', 0, 'Analyzing coverage...', onProgress, pipelineId, 'gaps', depth, startTime);

// Generate curriculum (Step 1)
const curriculum = await this._generateCurriculum(domain);

// Compare covered concepts against curriculum (Step 2)
const coverage = await this._analyzeCoverage(verifiedConcepts, domain, curriculum);
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_generateCurriculum`; update `_analyzeCoverage` to accept curriculum; update `_executeGaps` to generate curriculum first |
| `tests/integration/GapAnalysis.test.js` | Add curriculum generation tests |

---

## Step-by-Step Implementation

### Step 1: Add `_generateCurriculum`

```javascript
async _generateCurriculum(domain) {
  const prompt = `
List the key topics in a complete introductory-to-intermediate curriculum for "${domain}".
Organize into: foundations, core topics, advanced topics.
Be specific — name actual techniques, algorithms, concepts, not just categories.
Return JSON: { foundations: [], core: [], advanced: [] }
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { format: 'json', thinkingMode });

  try {
    return this._parseJSON(response.content);
  } catch (e) {
    console.warn('Curriculum generation failed, using fallback', e);
    return { foundations: [], core: [], advanced: [] };
  }
}
```

### Step 2: Update `_analyzeCoverage`

- File: `services/pipelines/AnalysisPipeline.js`, lines 752-783
- Add `curriculum` parameter and update prompt

### Step 3: Update `_executeGaps`

- File: `services/pipelines/AnalysisPipeline.js`, after concept extraction
- Add curriculum generation before coverage analysis

---

## Legacy Code to Remove

The old `_analyzeCoverage` prompt (single vague call) is replaced.

---

## Parallel Actions

None — depends on Task 2.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/GapAnalysis.test.js` | Curriculum generation returns structured curriculum |
| `tests/integration/GapAnalysis.test.js` | Coverage analysis uses curriculum for comparison |
| `tests/integration/GapAnalysis.test.js` | Curriculum generation failure uses fallback |

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/GapAnalysis.test.js` | Mock must handle curriculum generation prompt |

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/gaps "machine learning"` → curriculum generated, then coverage compared

---

## Checklist

- [ ] `_generateCurriculum` generates structured curriculum
- [ ] Curriculum organized into foundations/core/advanced
- [ ] `_analyzeCoverage` accepts curriculum parameter
- [ ] Coverage prompt includes curriculum reference
- [ ] `_executeGaps` generates curriculum before coverage analysis
- [ ] New test: curriculum generation
- [ ] New test: coverage uses curriculum
- [ ] `node --check services/pipelines/AnalysisPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 4 (Concept Hierarchy)**: The curriculum provides the structure for hierarchy organization.
- **Task 5 (Tag Cross-Reference)**: No direct conflict.
- **Task 6 (Near-Match Reclassification)**: No direct conflict.
- **Task 7 (YouTube Search Links)**: No direct conflict.
- **Task 8 (Incremental Cache)**: The curriculum should be cached alongside the result.

---

## Design Decisions

### Why shortest name as canonical?

Shorter names tend to be more general ("SGD" vs "stochastic gradient descent"). The canonical name appears in the final report, so generality is preferred.

### Why threshold 0.88?

Per the brief: "Cluster extracted concepts by embedding similarity (merge where similarity > 0.88)." This is high enough to avoid merging distinct concepts while low enough to catch synonyms.
