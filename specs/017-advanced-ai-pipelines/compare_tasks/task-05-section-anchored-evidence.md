# Task 5: Section-Anchored Evidence

> **Spec**: `specs/017-advanced-ai-pipelines/brief-compare.md`
> **Section**: Accepted Optimizations — D (Section-Anchored Evidence Instead of Quote Extraction)
> **Depends on**: Task 4 (structured dimensions — synthesis prompt already structured)
> **Blocks**: None

---

## Goal

Replace LLM-generated quotes (high hallucination risk with 4B models) with ground-truth section text as evidence anchors. The LLM identifies which sections are parallel and writes connecting prose; the section text itself is pulled verbatim from the video's stored sections.

---

## Current State Analysis

### No Evidence Anchors

The current synthesis prompt (`_comparePerspectives`) asks the LLM to "Compare these perspectives" without any evidence anchors. The output is purely LLM-generated prose — no citations, no verbatim quotes, high hallucination risk.

### Section Text Available

`_focusedRetrieval` returns `sections` for each video (AnalysisPipeline.js:574-587). Each section has:
- `text`: The verbatim transcript text (ground truth)
- `title`: Section title
- `chapterIndex`: Position in the video
- `repStart` / `repEnd`: Timestamp window (seconds)

This data is already computed in `_extractVideoContent` — no additional embedding or retrieval needed.

### The Brief's Pattern

```markdown
## Points of Tension

**Gradient flow through activations**
- *Video A* (§ "Backprop Derivation", 4:32): [section text excerpt]
- *Video B* (§ "Intuition First", 12:15): [section text excerpt]
```

The LLM only identifies *which* sections are parallel. The section text is inserted verbatim from stored data.

---

## Target State

### Section Text in Synthesis Prompt

The synthesis prompt already includes the structured dimensions (Task 4). Now it also includes the section text for each video, so the LLM can reference specific sections:

```javascript
async _comparePerspectives(analyses, topic, synthesisFocus = null, sectionEvidence = null) {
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

### Section Evidence Formatter

```javascript
_formatSectionEvidence(videoContent) {
  return videoContent.map((vc, i) => {
    const sections = vc.sections || [];
    if (sections.length === 0) return null;
    
    return `VIDEO ${i + 1} ("${vc.video.title}"):\n${sections.map((s, j) => 
      `  § ${s.title || `Section ${j + 1}`} (${this._formatTimestamp(s.repStart)}): ${s.text.substring(0, 200)}`
    ).join('\n')}`;
  }).filter(Boolean).join('\n\n');
}

_formatTimestamp(seconds) {
  if (!seconds) return 'unknown';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_formatSectionEvidence`, `_formatTimestamp`; update `_comparePerspectives` to accept `sectionEvidence`; update `_executeCompare` to pass section evidence |
| `tests/integration/ComparisonPipeline.test.js` | Add section evidence tests |

---

## Step-by-Step Implementation

### Step 1: Add `_formatTimestamp` helper

```javascript
_formatTimestamp(seconds) {
  if (!seconds && seconds !== 0) return 'unknown';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
```

### Step 2: Add `_formatSectionEvidence` helper

```javascript
_formatSectionEvidence(videoContent) {
  return videoContent.map((vc, i) => {
    const sections = vc.sections || [];
    if (sections.length === 0) return null;
    
    return `VIDEO ${i + 1} ("${vc.video.title}"):\n${sections.map((s, j) => 
      `  § ${s.title || `Section ${j + 1}`} (${this._formatTimestamp(s.repStart)}): ${s.text.substring(0, 200)}`
    ).join('\n')}`;
  }).filter(Boolean).join('\n\n');
}
```

### Step 3: Update `_comparePerspectives` to accept sectionEvidence

```javascript
async _comparePerspectives(analyses, topic, synthesisFocus = null, sectionEvidence = null) {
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

### Step 4: Update `_executeCompare` to pass section evidence

```javascript
// After individual analysis, before synthesis:
const sectionEvidence = this._formatSectionEvidence(videoContent);

// Stage 3: Comparative Synthesis
const content = await this._comparePerspectives(analyses, topic, synthesisFocus, sectionEvidence);
```

---

## Legacy Code to Remove

None — this is additive. The old synthesis prompt (without section evidence) is replaced but the change is backward compatible (`sectionEvidence = null` produces the same output as before).

---

## Parallel Actions

None — depends on Task 4 completing first.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/ComparisonPipeline.test.js` | Section evidence included in synthesis prompt |
| `tests/integration/ComparisonPipeline.test.js` | Section evidence formatted correctly (VIDEO N, § Title, timestamp) |
| `tests/integration/ComparisonPipeline.test.js` | Videos without sections produce no evidence |
| `tests/integration/ComparisonPipeline.test.js` | `_formatTimestamp` formats correctly |

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/ComparisonPipeline.test.js` | Existing synthesis test should verify section evidence is passed |

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/compare id1,id2 "topic"` → synthesis prompt includes section evidence
4. Console: Check that section text appears in the prompt (log the prompt for debugging)

---

## Checklist

- [ ] `_formatTimestamp` formats seconds to MM:SS
- [ ] `_formatSectionEvidence` formats sections with video index, title, timestamp
- [ ] Videos without sections produce no evidence (graceful)
- [ ] `_comparePerspectives` accepts `sectionEvidence` parameter
- [ ] `_executeCompare` passes section evidence to synthesis
- [ ] Backward compatible: `sectionEvidence = null` produces same output
- [ ] New test: section evidence included in prompt
- [ ] New test: section evidence formatted correctly
- [ ] New test: videos without sections → no evidence
- [ ] New test: timestamp formatting
- [ ] `node --check services/pipelines/AnalysisPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 6 (Topic-Free Divergence)**: Section evidence is especially valuable for topic-free comparison — the LLM uses section titles to infer comparison axes.

---

## Design Decisions

### Why truncate section text to 200 chars?

Full section text can be 500-3000 chars. With 3 sections per video and 5 videos, that's up to 15,000 chars just for evidence — too much for the LLM context window. 200 chars per section is enough for the LLM to identify the section's topic while leaving room for the actual comparison.

### Why use `repStart` for timestamps?

`repStart` is the section's start time in seconds. It's the most useful citation — the user can jump to the exact moment in the video. `repEnd` is less critical for citations (the user knows where the section ends by reading).

### Why include section evidence only for standard/deep?

Quick depth uses summaries (no sections). `_extractVideoContent` returns sections only for standard/deep. The `_formatSectionEvidence` helper handles this gracefully — videos without sections produce no evidence.
