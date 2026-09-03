# Task 4: Structured Comparison Dimensions

> **Spec**: `specs/017-advanced-ai-pipelines/brief-compare.md`
> **Section**: Accepted Optimizations — B (Structured Comparison Dimensions)
> **Depends on**: Task 3 (batch individual analysis — synthesis prompt uses batch output)
> **Blocks**: Task 5 (section-anchored evidence — builds on structured output)

---

## Goal

Replace the free-form synthesis prompt with one that enforces specific comparison dimensions. Produce consistent, skimmable output with predictable section headers. Zero additional LLM calls.

---

## Current State Analysis

### Free-Form Synthesis

`_comparePerspectives` (AnalysisPipeline.js:483-501) generates a free-form comparison:
```
Create a markdown report with:
1. Overview
2. Similarities
3. Differences
4. Synthesis
```

The LLM generates whatever it wants under these headers. Output is inconsistent — sometimes detailed, sometimes superficial, never predictable enough to parse programmatically.

### The Brief's Dimensions

The brief specifies 7 dimensions:

| Dimension | Why It's Useful |
|-----------|----------------|
| **Depth** | Surface intro vs. technical deep-dive |
| **Approach** | Theoretical / practical / example-driven / historical |
| **Assumed background** | What does the viewer need to know going in |
| **Target audience** | Researchers, practitioners, students, general |
| **Unique contribution** | What each video covers that the others don't |
| **Consensus points** | Where all videos agree |
| **Points of tension** | Where they contradict or emphasize differently |

---

## Target State

### New Synthesis Prompt

```javascript
async _comparePerspectives(analyses, topic, synthesisFocus = null) {
  const dimensions = ['Depth', 'Approach', 'Assumed background', 'Target audience', 'Unique contribution', 'Consensus points', 'Points of tension'];
  
  const prompt = `
Topic: "${topic}"

Video Analyses:
${analyses.map(a => `### ${a.videoId || a.videoTitle}\n${a.analysis}`).join('\n\n')}

Compare these video analyses on "${topic}" across these specific dimensions:
${dimensions.join(', ')}

For each dimension, cite which video(s) you're drawing from.
${synthesisFocus ? `\n${synthesisFocus}\n` : ''}

Respond with a Markdown report using these exact section headers:
## Overview
## Depth
## Approach
## Assumed background
## Target audience
## Unique contribution
## Consensus points
## Points of tension
## Synthesis
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { thinkingMode });
  return response.content;
}
```

### Updated `_executeCompare`

Pass the synthesis focus from Task 2 (embedding pre-comparison):

```javascript
// After similarity computation:
const mostDifferent = similarities[0];
const synthesisFocus = mostDifferent
  ? `Video ${mostDifferent.i + 1} and Video ${mostDifferent.j + 1} are most different (similarity: ${mostDifferent.similarity.toFixed(2)}). Pay particular attention to their differences.`
  : null;

// ... individual analysis ...

// Stage 3: Comparative Synthesis
const content = await this._comparePerspectives(analyses, topic, synthesisFocus);
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Update `_comparePerspectives` to use structured dimensions; update `_executeCompare` to pass `synthesisFocus` |
| `tests/integration/ComparisonPipeline.test.js` | Update synthesis mock to return structured output |

---

## Step-by-Step Implementation

### Step 1: Update `_comparePerspectives`

- File: `services/pipelines/AnalysisPipeline.js`, lines 483-501
- Replace the prompt:

```javascript
async _comparePerspectives(analyses, topic, synthesisFocus = null) {
  const dimensions = ['Depth', 'Approach', 'Assumed background', 'Target audience', 'Unique contribution', 'Consensus points', 'Points of tension'];

  const prompt = `
Topic: "${topic}"

Video Analyses:
${analyses.map(a => `### ${a.videoId || a.videoTitle}\n${a.analysis}`).join('\n\n')}

Compare these video analyses on "${topic}" across these specific dimensions:
${dimensions.join(', ')}

For each dimension, cite which video(s) you're drawing from.
${synthesisFocus ? `\n${synthesisFocus}\n` : ''}

Respond with a Markdown report using these exact section headers:
## Overview
## Depth
## Approach
## Assumed background
## Target audience
## Unique contribution
## Consensus points
## Points of tension
## Synthesis
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, prompt, { thinkingMode });
  return response.content;
}
```

### Step 2: Update `_executeCompare` to pass `synthesisFocus`

- File: `services/pipelines/AnalysisPipeline.js`, line 422
- Change:

```javascript
// OLD:
const content = await this._comparePerspectives(analyses, topic);

// NEW:
const content = await this._comparePerspectives(analyses, topic, synthesisFocus);
```

---

## Legacy Code to Remove

The old free-form synthesis prompt is replaced entirely. No separate cleanup needed.

---

## Parallel Actions

None — depends on Task 3 completing first.

---

## Test Impact

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/ComparisonPipeline.test.js` | Mock must return structured output with the new section headers (## Depth, ## Approach, etc.) |

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/ComparisonPipeline.test.js` | Synthesis output contains all 9 section headers |
| `tests/integration/ComparisonPipeline.test.js` | Synthesis focus note is included in prompt when provided |
| `tests/integration/ComparisonPipeline.test.js` | Backward compatible: works without synthesis focus |

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/compare id1,id2 "topic"` → output has structured section headers
4. Manual: Section headers are predictable enough to parse programmatically

---

## Checklist

- [x] `_comparePerspectives` uses 7 structured dimensions
- [x] Synthesis prompt enforces exact section headers
- [x] `synthesisFocus` parameter injected when provided
- [x] Backward compatible (no focus = works without)
- [x] `_executeCompare` passes `synthesisFocus` to synthesis
- [x] New test: output contains all 9 section headers
- [x] New test: synthesis focus included in prompt
- [x] New test: backward compatible without focus
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Final Brief

**Task 4 complete.** Replaced the free-form synthesis prompt in `_comparePerspectives` with a structured 7-dimension prompt that enforces exact section headers.

**What changed:**
- `services/pipelines/AnalysisPipeline.js:710-741` — `_comparePerspectives` now builds a prompt with `['Depth', 'Approach', 'Assumed background', 'Target audience', 'Unique contribution', 'Consensus points', 'Points of tension']` and enforces 9 exact `## Section` headers (Overview + 7 dimensions + Synthesis).
- `_executeCompare` already passed `synthesisFocus` (line 564) — Task 2 wiring was already in place; no change needed there.
- `tests/integration/ComparisonPipeline.test.js` — Updated mock to return structured output with new headers; updated 4 tests asserting on old `Similarities`/`Differences` headers; added 3 new tests (Test 17–19).

**Verified:**
- `node --check` passes.
- All 412 tests green (incl. 3 new Task 4 tests).
- Backward compatibility preserved: `synthesisFocus = null` path still works.

---

## Notes for Subsequent Tasks

- **Task 5 (Section-Anchored Evidence)**: The structured dimensions provide a natural place to insert section-anchored evidence. Each dimension can cite specific sections.
- **Task 6 (Topic-Free Divergence)**: The structured dimensions are used as the comparison axes when no topic is given.

---

## Design Decisions

### Why 7 dimensions instead of fewer?

The brief specifies these 7 as the optimal set. Each captures a different facet of the comparison. Fewer would lose nuance; more would overwhelm the LLM and dilute the analysis.

### Why "exact section headers"?

The brief says: "Section headers are predictable enough to parse programmatically." This enables the UI to render a table of contents, or for the synthesis to be split into sections for progressive rendering.

### Why include consensus AND tension?

These two dimensions are explicitly called out in Optimization E (Consensus and Tension as Dimensions). Including them in the structured output ensures the comparison surfaces both agreement and disagreement — the most useful insights for the user.
