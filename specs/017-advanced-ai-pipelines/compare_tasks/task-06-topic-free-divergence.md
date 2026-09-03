# Task 6: Topic-Free Comparison via Divergence Inference

> **Spec**: `specs/017-advanced-ai-pipelines/brief-compare.md`
> **Section**: Accepted Optimizations — G (Topic-Free Comparison via Divergence Inference)
> **Depends on**: Task 2 (embedding pre-comparison — pairwise similarities), Task 5 (section-anchored evidence)
> **Blocks**: None — final task

---

## Goal

When no topic is given, use embedding divergence to infer the most interesting comparison axes and focus the synthesis on those. Closes a UX gap: `/compare id1,id2` without a topic becomes useful instead of awkward.

---

## Current State Analysis

### Topic Is Optional But Unsupported

The command parser (PipelineOrchestrator.js:1056) allows `/compare` without a topic — it only throws if both `topic` and `videoIds` are missing. But the pipeline has no strategy for topic-free comparison. The LLM prompt just says "Compare these perspectives" without guidance on what to compare.

### Embedding Divergence Available

Task 2 computes pairwise L1 embedding similarities. The most different pair (lowest similarity) is already identified. But we can go further: identify the specific *sections* where videos diverge most, and surface those as implicit comparison axes.

### The Brief's Instruction

> "No explicit topic was given. Based on the content, the most significant differences between these videos appear to be: [top divergent section titles]. Focus the comparison on these."

---

## Target State

### Divergence Inference

```javascript
async _inferComparisonAxes(videos, similarities) {
  // Find the most different pair
  const mostDifferent = similarities[0]; // lowest similarity
  if (!mostDifferent) return null;
  
  const videoA = videos[mostDifferent.i];
  const videoB = videos[mostDifferent.j];
  
  // Find sections with lowest similarity between the pair
  const sectionSimilarities = [];
  for (const sectionA of (videoA.sections || [])) {
    for (const sectionB of (videoB.sections || [])) {
      if (sectionA.embedding && sectionB.embedding) {
        const a = Array.isArray(sectionA.embedding) ? new Float32Array(sectionA.embedding) : sectionA.embedding;
        const b = Array.isArray(sectionB.embedding) ? new Float32Array(sectionB.embedding) : sectionB.embedding;
        const sim = this.embeddingStore.dotProduct(a, b);
        sectionSimilarities.push({ sectionA, sectionB, similarity: sim });
      }
    }
  }
  
  sectionSimilarities.sort((a, b) => a.similarity - b.similarity);
  
  // Take top 3 most divergent section pairs
  const topDivergent = sectionSimilarities.slice(0, 3);
  
  return {
    videoA: videoA.video.title,
    videoB: videoB.video.title,
    overallSimilarity: mostDifferent.similarity,
    axes: topDivergent.map(d => ({
      titleA: d.sectionA.title || 'Section',
      titleB: d.sectionB.title || 'Section',
      similarity: d.similarity
    }))
  };
}
```

### Topic-Free Synthesis Prompt

When `topic` is null/undefined, inject the inferred axes:

```javascript
let synthesisTopic = topic;
let topicFreeNote = null;

if (!topic || topic.trim() === '') {
  const axes = await this._inferComparisonAxes(videoContent, similarities);
  if (axes) {
    topicFreeNote = `No explicit topic was given. Based on the content, the most significant differences between "${axes.videoA}" and "${axes.videoB}" appear to be: ${axes.axes.map(a => `"${a.titleA}" vs "${a.titleB}"`).join(', ')}. Focus the comparison on these.`;
    synthesisTopic = 'their differences and similarities'; // fallback for prompt grammar
  }
}

// Pass topicFreeNote to _comparePerspectives
const content = await this._comparePerspectives(analyses, synthesisTopic, synthesisFocus, sectionEvidence, topicFreeNote);
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_inferComparisonAxes`; update `_executeCompare` to handle topic-free case; update `_comparePerspectives` to accept `topicFreeNote` |
| `tests/integration/ComparisonPipeline.test.js` | Add topic-free comparison tests |

---

## Step-by-Step Implementation

### Step 1: Add `_inferComparisonAxes`

```javascript
async _inferComparisonAxes(videos, similarities) {
  const mostDifferent = similarities[0];
  if (!mostDifferent) return null;
  
  const videoA = videos[mostDifferent.i];
  const videoB = videos[mostDifferent.j];
  
  const sectionSimilarities = [];
  for (const sectionA of (videoA.sections || [])) {
    for (const sectionB of (videoB.sections || [])) {
      if (sectionA.embedding && sectionB.embedding) {
        const a = Array.isArray(sectionA.embedding) ? new Float32Array(sectionA.embedding) : sectionA.embedding;
        const b = Array.isArray(sectionB.embedding) ? new Float32Array(sectionB.embedding) : sectionB.embedding;
        const sim = this.embeddingStore.dotProduct(a, b);
        sectionSimilarities.push({ sectionA, sectionB, similarity: sim });
      }
    }
  }
  
  sectionSimilarities.sort((a, b) => a.similarity - b.similarity);
  const topDivergent = sectionSimilarities.slice(0, 3);
  
  return {
    videoA: videoA.video.title,
    videoB: videoB.video.title,
    overallSimilarity: mostDifferent.similarity,
    axes: topDivergent.map(d => ({
      titleA: d.sectionA.title || 'Section',
      titleB: d.sectionB.title || 'Section',
      similarity: d.similarity
    }))
  };
}
```

### Step 2: Update `_comparePerspectives` to accept `topicFreeNote`

```javascript
async _comparePerspectives(analyses, topic, synthesisFocus = null, sectionEvidence = null, topicFreeNote = null) {
  const dimensions = ['Depth', 'Approach', 'Assumed background', 'Target audience', 'Unique contribution', 'Consensus points', 'Points of tension'];

  const prompt = `
Topic: "${topic}"

Video Analyses:
${analyses.map(a => `### ${a.videoId || a.videoTitle}\n${a.analysis}`).join('\n\n')}

${sectionEvidence ? `Available Section Evidence:\n${sectionEvidence}` : ''}

Compare these video analyses on "${topic}" across these specific dimensions:
${dimensions.join(', ')}

For each dimension, cite which video(s) you're drawing from.
${synthesisFocus ? `\n${synthesisFocus}\n` : ''}
${topicFreeNote ? `\n${topicFreeNote}\n` : ''}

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

### Step 3: Update `_executeCompare` to handle topic-free case

```javascript
// After similarity computation and section evidence formatting:

let synthesisTopic = topic;
let topicFreeNote = null;

if (!topic || topic.trim() === '') {
  const axes = await this._inferComparisonAxes(videoContent, similarities);
  if (axes) {
    topicFreeNote = `No explicit topic was given. Based on the content, the most significant differences between "${axes.videoA}" and "${axes.videoB}" appear to be: ${axes.axes.map(a => `"${a.titleA}" vs "${a.titleB}"`).join(', ')}. Focus the comparison on these.`;
    synthesisTopic = 'their differences and similarities';
  }
}

// Stage 3: Comparative Synthesis
const content = await this._comparePerspectives(analyses, synthesisTopic, synthesisFocus, sectionEvidence, topicFreeNote);
```

---

## Legacy Code to Remove

None — this is additive. Topic-free comparison is a new capability.

---

## Parallel Actions

None — depends on all previous tasks completing first.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/ComparisonPipeline.test.js` | Topic-free comparison infers axes from embedding divergence |
| `tests/integration/ComparisonPipeline.test.js` | Topic-free note injected into synthesis prompt |
| `tests/integration/ComparisonPipeline.test.js` | With explicit topic, no inference happens |
| `tests/integration/ComparisonPipeline.test.js` | Videos without sections produce no inferred axes |

### Tests to update:

None — existing tests use explicit topics.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/compare id1,id2` (no topic) → synthesis focuses on inferred axes
4. Manual: `/compare id1,id2 "topic"` (with topic) → no inference, works as before
5. Console: Inferred axes logged for debugging

---

## Checklist

- [x] `_inferComparisonAxes` identifies most divergent section pairs
- [x] Topic-free note formatted per brief's template
- [x] Topic-free note injected into synthesis prompt
- [x] Explicit topic skips inference (backward compatible)
- [x] Videos without sections produce no axes (graceful)
- [x] `_comparePerspectives` accepts `topicFreeNote` parameter
- [x] New test: topic-free infers axes
- [x] New test: topic-free note injected
- [x] New test: explicit topic skips inference
- [x] New test: no sections → no axes
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green (412/412 pass)

---

## Final Brief — Task 6 Complete

### What was implemented

**Topic-Free Comparison via Divergence Inference** — When `/compare id1,id2` is invoked without a topic, the pipeline now infers comparison axes from embedding divergence instead of producing an unfocused synthesis.

### Changes made

| File | Change |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Added `_inferComparisonAxes()` method |
| `services/pipelines/AnalysisPipeline.js` | Updated `_executeCompare()` to handle topic-free case |
| `services/pipelines/AnalysisPipeline.js` | Updated `_comparePerspectives()` to accept `topicFreeNote` parameter |
| `tests/integration/ComparisonPipeline.test.js` | Added 5 new tests (27–31) for topic-free divergence inference |

### Implementation details

- `_inferComparisonAxes(videos, similarities)` finds the most different video pair (lowest overall similarity), then identifies the top 3 most divergent section pairs between them by dot product of their L2 embeddings.
- When no topic is given, a note is injected into the synthesis prompt: *"No explicit topic was given. Based on the content, the most significant differences between \"X\" and \"Y\" appear to be: \"Section A\" vs \"Section B\", ... Focus the comparison on these."*
- A fallback topic `"their differences and similarities"` is used so the prompt grammar remains valid.
- Videos without sections (or without section embeddings) produce no inferred axes — the pipeline gracefully degrades to a generic comparison.

### Deviations from the task file

1. **Added null-guard in `_inferComparisonAxes`**: When no divergent section pairs exist (no sections, or sections without embeddings), the method returns `null` instead of an object with an empty `axes` array. This prevents an awkward note like "appear to be: . Focus on these."
2. **Result title fallback**: When topic is empty, the result title uses `synthesisTopic` (`'their differences and similarities'`) rather than producing `"Comparison: "` with an empty string.

### Verification

```
node --check services/pipelines/AnalysisPipeline.js → ✓ Syntax OK
timeout 180 npm run test → 412/412 pass (100%)
```

New tests added:
- Test 27: Topic-free comparison infers axes from embedding divergence
- Test 28: Topic-free note includes divergent section titles
- Test 29: Explicit topic skips inference
- Test 30: Videos without sections produce no inferred axes
- Test 31: Topic-free uses fallback topic for prompt grammar

---

## Notes

This is the final task. After completion, the full `/compare` optimization pipeline is operational:

| Optimization | LLM Calls Saved | Quality Impact |
|--------------|-----------------|----------------|
| F (Video Count Cap) | Prevents overflow | Prevents quality degradation |
| C (Embedding Pre-Comparison) | 0 (focus guidance) | Better synthesis focus |
| A (Batch Individual Analysis) | N→1 | Faster, same quality |
| B (Structured Dimensions) | 0 (prompt engineering) | Consistent, skimmable output |
| D (Section-Anchored Evidence) | 0 (ground truth) | Citation-quality evidence |
| G (Topic-Free Divergence) | 0 (inference) | Closes UX gap |

The `/compare` pipeline is now fully optimized. For further improvements, see the `/analyze` optimizations in `analyse_tasks/`.
