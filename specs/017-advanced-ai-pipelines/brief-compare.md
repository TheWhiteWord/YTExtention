# Brief: `/compare` Command

> **Spec**: 017-advanced-ai-pipelines  
> **Command**: `/compare video1,video2 [topic] [--depth=quick|standard|deep]`  
> **Pipeline**: `services/pipelines/AnalysisPipeline.js` (mode `compare`)  
> **Entry point**: `PipelineOrchestrator.executeAgent()` → `AnalysisPipeline.execute('compare', ...)`  
> **Last verified**: 2026-09-02

---

## What It Does

Compares 2+ specific videos on a given topic, producing a comparative Markdown report
with an overview, similarities, differences, and synthesis.

### User-Visible Behavior

1. User types `/compare abc123,def456 "neural networks"`.
2. Progress tree shows: Content Extraction → Individual Analysis → Comparative Synthesis.
3. Renders a Markdown comparison report.
4. "Save as Study" or "Clear".

---

## How It Works Right Now

### Stage Flow

```
Content Extraction → Individual Analysis (per video) → Comparative Synthesis
```

#### Content Extraction
- Fetches each video by ID via `VideoEntryRepo.findById()`.
- **Quick depth**: Uses only `video.aiInsights.summary`.
- **Standard/Deep depth**: Reuses `_focusedRetrieval()` to get sections + chunks per video.

#### Individual Analysis
- One LLM call per video: "Analyze how this video approaches the topic."
- Returns `{ videoTitle, analysis }` for each.

#### Comparative Synthesis
- Single LLM call: "Compare these perspectives. Create a markdown report with Overview, Similarities, Differences, Synthesis."

### Data Flow

```
Video IDs + Topic
    │
    ▼
VideoEntryRepo.findById(id) for each
    │
    ▼
If standard/deep: _focusedRetrieval() per video
    ├─ LLM: refined query
    ├─ Embed query
    ├─ Search sections (top 3)
    └─ Search chunks (top 3)
    │
    ▼
LLM per video: "Analyze how this video approaches the topic"
    │
    ▼
LLM: "Compare these perspectives"
    │
    ▼
Return { title, content, sources, metadata }
```

### Error Conditions

| Error | Cause |
|-------|-------|
| `INSUFFICIENT_VIDEOS_FOR_COMPARISON` | < 2 video IDs provided |
| `VIDEO_NOT_FOUND` | One or more IDs not in library |

---

## Available Data (What the Pipeline Can Use)

### Already-Embedded
- L1 summary embeddings, L2 section embeddings, L3 chunk embeddings.

### Retrieved On-Demand
- Full video metadata, transcript text, chapters, AI-generated metadata.

### NOT Currently Used
- **Cross-video embedding similarity**: The pipeline doesn't compute embedding similarity between the source videos themselves (only uses embeddings for section/chunk retrieval within each video).

---

## Current Inefficiencies (Optimization Targets)

1. **Serial individual analysis**: Each video gets its own LLM call. For 5 videos, that's 5 serial calls. Could batch all videos into a single comparison prompt.
2. **No structured comparison dimensions**: The LLM generates free-form comparison. No consistent dimensions (e.g., depth, approach, prerequisites, target audience) are enforced.
3. **Redundant focused retrieval**: Same as `/analyze` — per-video refinement calls could be batched.
4. **No embedding-based pre-comparison**: Before LLM analysis, we could compute embedding similarity between videos to identify which differ most, then focus LLM attention there.
5. **Single-pass synthesis**: All perspectives are synthesized in one call. For many videos, this loses nuance.

---

## Accepted Optimizations

### A. Batch Individual Analysis

**Current**: One LLM call per video, serially.  
**Proposed**: Single batched prompt with all videos, preserving independent analysis per video.

```
For each video below, write a self-contained analysis of how it approaches "${topic}".
Analyze each video INDEPENDENTLY — do not compare them to each other yet.

VIDEO 1: "${title1}"
Summary: ...
Key sections:
  - [section text]
  - [section text]

VIDEO 2: "${title2}"
...

Respond ONLY with JSON:
{
  "analyses": [
    { "videoId": "...", "analysis": "..." },
    { "videoId": "...", "analysis": "..." }
  ]
}
```

The "do not compare yet" instruction is load-bearing — without it, small models collapse individual analysis and synthesis into one pass.

**Impact**: N serial calls → 1. For 2 videos (common case), halves individual analysis cost. Apply Qwen-4B cautions: cap batch at 5, grammar enforcement, validate count with per-item fallback.

### B. Structured Comparison Dimensions

**Current**: Free-form comparison produces inconsistent, hard-to-scan output.  
**Proposed**: Enforce dimensions in the synthesis prompt. Zero additional LLM calls.

| Dimension | Why It's Useful |
|-----------|----------------|
| **Depth** | Surface intro vs. technical deep-dive — tells you which to watch first |
| **Approach** | Theoretical / practical / example-driven / historical |
| **Assumed background** | What does the viewer need to know going in |
| **Target audience** | Researchers, practitioners, students, general |
| **Unique contribution** | What each video covers that the others don't |
| **Consensus points** | Where all videos agree |
| **Points of tension** | Where they contradict or emphasize differently |

The synthesis prompt becomes structured output:

```
Compare these video analyses on "${topic}" across these specific dimensions:
${selectedDimensions.join(", ")}

For each dimension, cite which video(s) you're drawing from.

Respond with a Markdown report using these exact section headers:
## Overview
## ${dim1}
## ${dim2}
...
## Synthesis
```

**Impact**: Consistent, skimmable output. Section headers are predictable enough to parse programmatically. Optional `--dimensions=technical` flag for power users.

### C. Embedding Similarity Pre-Comparison

**Current**: No pre-comparison between videos.  
**Proposed**: Compute pairwise L1 embedding similarities before LLM analysis. Zero LLM cost.

```javascript
const similarities = [];
for (let i = 0; i < videos.length; i++) {
  for (let j = i + 1; j < videos.length; j++) {
    const sim = dotProduct(videos[i].embedding, videos[j].embedding);
    similarities.push({ pair: [i, j], similarity: sim });
  }
}
similarities.sort((a, b) => a.similarity - b.similarity); // most different first
```

Two uses:
1. **Focus synthesis prompt on divergent pairs**: *"Video A and Video C are most different (similarity: 0.52). Pay particular attention to their differences."*
2. **Near-duplicate detection**: If two videos score above 0.92, warn the user before running: *"Videos X and Y appear very similar (92% match). The comparison may not be informative."*

**Impact**: Better synthesis focus, avoids wasted analysis on near-duplicates.

### D. Section-Anchored Evidence (Instead of Quote Extraction)

**Current**: No evidence anchors in the comparison.  
**Proposed**: Use section text as ground-truth evidence instead of asking the LLM to extract quotes (high hallucination risk with 4B).

```markdown
## Points of Tension

**Gradient flow through activations**
- *Video A* (§ "Backprop Derivation", 4:32): [section text excerpt]  
- *Video B* (§ "Intuition First", 12:15): [section text excerpt]
```

Section text is transcript ground truth — no hallucination. The LLM only identifies *which* sections are parallel and writes connecting prose. For deep depth, L3 chunks (50–1000 chars) can be retrieved by embedding similarity and included verbatim.

**Impact**: Citation-quality evidence without relying on the model to accurately quote.

### E. Consensus and Tension as Dimensions

**Current**: No explicit consensus/controversy detection.  
**Proposed**: Add two dimensions to the synthesis prompt:
- **Consensus points**: Topics where all videos agree, with similar framing.
- **Points of tension**: Topics where videos contradict, emphasize differently, or use incompatible frameworks.

Use embedding similarity as a prior: high overall similarity → expect more consensus than tension. Tune the synthesis prompt accordingly.

**Impact**: Natural, zero-call addition that surfaces the most useful comparison insights.

### F. Video Count Caps with Redirect

**Current**: No explicit limit.  
**Proposed**: Soft cap at 5 videos (UI warning), hard cap at 7. Beyond that, redirect to `/analyze` with those video IDs as a pre-filter.

**Impact**: Prevents synthesis quality degradation and context overflow on small models.

### G. Topic-Free Comparison via Divergence Inference

**Current**: Topic is optional but the pipeline has no strategy for when it's absent.  
**Proposed**: Use embedding divergence to infer the interesting comparison axes. Surface to the LLM: *"No explicit topic was given. Based on the content, the most significant differences between these videos appear to be: [top divergent section titles]. Focus the comparison on these."*

**Impact**: Closes a UX gap. The dimensions where videos differ most become the implicit topic.

---

## Revised Call Counts

| Depth | Before | After | Changes |
|-------|--------|-------|---------|
| Quick (2 videos) | 3 | 2 | Batch individual analysis (2→1) |
| Standard (2 videos) | 5 | 3 | Batch refined queries (2→1), batch analysis (2→1) |
| Standard (5 videos) | 11 | 4 | Batch refined queries (5→1), batch analysis (5→1) |
| Deep (5 videos) | ~16 | 5 | Same batching + parallel section retrieval |

Embedding similarity pre-computation adds zero LLM calls (few dot products in JS).

---

## Suggested Implementation Priority

1. **Embedding similarity pre-computation** — 1 hour, zero LLM calls, enables near-duplicate detection and synthesis focus.
2. **Structured dimensions in synthesis prompt** — 1 hour, zero extra calls, biggest quality improvement.
3. **Batch individual analysis** — 2 hours including fallback handling, halves the most serial part.
4. **Section-anchored evidence** — 2 hours, adds citation quality.
5. **Soft/hard video count cap with redirect** — 30 minutes.
6. **Topic-free comparison via divergence inference** — 2 hours, closes UX gap.

---

## Constraints

- **Video count**: Soft cap at 5 (UI warning), hard cap at 7 (redirect to `/analyze`).
- **All videos must exist**: Unlike `/analyze`, `/compare` requires explicit IDs — no fallback to library search.
- **LLM context window**: Synthesis prompt grows linearly with video count. Structured dimensions help but don't eliminate the pressure.

---

## Rejected Optimizations

### Parallel Quote Extraction via LLM

**Reason**: Asking a 4B model to identify the same sub-topic across videos and surface supporting text is a cross-document alignment task that small models handle poorly — high risk of hallucinated quotes or misaligned sub-topics. Replaced by **Optimization D** (section-anchored evidence) which uses ground-truth section text with zero hallucination risk.
