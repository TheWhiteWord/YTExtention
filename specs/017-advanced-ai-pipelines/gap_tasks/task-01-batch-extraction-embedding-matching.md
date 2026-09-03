# Task 1: Batch Concept Extraction + Embedding-Based Concept Matching

> **Spec**: `specs/017-advanced-ai-pipelines/brief-gaps.md`
> **Section**: Accepted Optimizations — A (Embedding-Based Concept Matching)
> **Depends on**: None — foundational gaps pipeline change
> **Blocks**: Tasks 2-7 (all subsequent gap optimizations)

---

## Goal

Replace the per-video serial concept extraction loop with a single batched LLM call, and replace the naive regex terminology scan with embedding-based concept matching against existing L2 section embeddings. This is the biggest quality improvement in the gaps pipeline — it handles synonyms, paraphrases, and morphological variants that regex misses entirely.

---

## Current State Analysis

### Serial Concept Extraction (N LLM calls)

`_executeGaps` (AnalysisPipeline.js:677-680) runs a serial loop:
```javascript
const allConcepts = [];
for (const v of domainVideos) {
  const concepts = await this._extractConcepts(v);
  allConcepts.push(concepts);
}
```

For 50 domain videos, that's 50 serial LLM calls at ~3s each = 150s. Each call is independent — the LLM never sees all videos at once.

### Naive Regex Terminology Scan

`_scanTerminology` (AnalysisPipeline.js:785-817) uses word-boundary regex on full transcript text:
```javascript
const regex = new RegExp(`\\b${lowerConcept.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}\\b`, 'gi');
const matches = fullTranscriptText.match(regex);
```

Problems:
- Misses synonyms ("SGD" vs "stochastic gradient descent")
- Misses morphological variants ("backpropagate" vs "backpropagation")
- Misses paraphrases ("gradient flows backward" vs "backpropagation")
- Slow on large libraries (regex on full transcript text)
- No section-level granularity — can't tell WHERE a concept is covered

### String-Based Dedup

`const uniqueConcepts = [...new Set(allConcepts.flat())]` (line 681) — pure string dedup. "gradient descent", "SGD", "stochastic optimization" stay as separate concepts.

### What Exists for Embedding-Based Matching

- L2 section embeddings are already stored at `video.sections[].embedding` (normalized Float32Array)
- `EmbeddingService.generateEmbedding()` can embed concept strings
- `EmbeddingStore.dotProduct()` computes similarity
- Sections have `repStart`/`repEnd` for timestamp deep-links

---

## Target State

### Batched Concept Extraction

Replace the serial loop with a single batched prompt:

```javascript
async _extractConceptsBatch(videos, domain) {
  const batchPrompt = `
Domain: "${domain}"

For each video below, extract 3-5 key technical concepts covered in that video.
Analyze each video INDEPENDENTLY.

${videos.map((v, i) => `VIDEO ${i + 1}: "${v.title}"
Summary: ${v.aiInsights?.summary?.substring(0, 500) || v.title}`).join('\n\n')}

Respond ONLY with JSON:
{
  "concepts": [
    { "videoIndex": 0, "concepts": ["concept1", "concept2"] },
    { "videoIndex": 1, "concepts": ["concept3", "concept4"] }
  ]
}
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, batchPrompt, { format: 'json', thinkingMode });

  try {
    const parsed = this._parseJSON(response.content);
    const results = parsed.concepts || [];
    
    // Validate count; fall back to individual calls for missing indices
    if (results.length !== videos.length) {
      console.warn(`Batch returned concepts for ${results.length} of ${videos.length} videos — filling gaps individually`);
      for (let i = 0; i < videos.length; i++) {
        if (!results.find(r => r.videoIndex === i)) {
          const fallback = await this._extractConcepts(videos[i]);
          results.push({ videoIndex: i, concepts: fallback });
        }
      }
    }
    
    // Flatten to per-video concept arrays
    return results.map(r => r.concepts || []);
  } catch (e) {
    console.warn('Batch concept extraction failed, falling back to serial calls', e);
    const allConcepts = [];
    for (const v of videos) {
      allConcepts.push(await this._extractConcepts(v));
    }
    return allConcepts;
  }
}
```

### Embedding-Based Concept Matching (Replaces Regex Scan)

```javascript
async _matchConceptsEmbeddings(concepts, domainVideos) {
  const conceptCoverage = [];
  
  for (const concept of concepts) {
    const conceptEmbedding = await this.embeddingService.generateEmbedding(concept);
    if (!conceptEmbedding) {
      conceptCoverage.push({ concept, coverage: 'absent', maxScore: 0, sections: [] });
      continue;
    }
    
    const normalizedConcept = this.embeddingService.normalize(conceptEmbedding);
    
    // Score against all sections across domain videos
    const sectionScores = [];
    for (const video of domainVideos) {
      for (const section of (video.sections || [])) {
        if (section.embedding) {
          const sectionEmbedding = Array.isArray(section.embedding) 
            ? new Float32Array(section.embedding) 
            : section.embedding;
          const score = this.embeddingStore.dotProduct(normalizedConcept, sectionEmbedding);
          if (score > 0.65) {
            sectionScores.push({
              videoId: video.videoEntryId,
              videoTitle: video.title,
              sectionTitle: section.title,
              score,
              repStart: section.repStart,
              repEnd: section.repEnd
            });
          }
        }
      }
    }
    
    sectionScores.sort((a, b) => b.score - a.score);
    const maxScore = sectionScores.length > 0 ? sectionScores[0].score : 0;
    
    const coverage = maxScore > 0.80 ? 'deeply_covered'
                   : maxScore > 0.65 ? 'mentioned'
                   : 'absent';
    
    conceptCoverage.push({
      concept,
      coverage,
      maxScore,
      sections: sectionScores.slice(0, 3)  // top 3 matching sections
    });
  }
  
  return conceptCoverage;
}
```

### Updated `_executeGaps` Flow

```javascript
// Stage 2: Extract Concepts (batched)
this._updateStage(stages, 'concepts', 'in-progress', 0, 'Extracting concepts...', onProgress, pipelineId, 'gaps', depth, startTime);

// Batch extract concepts from all videos
const allConcepts = await this._extractConceptsBatch(domainVideos, domain);

// Flatten and deduplicate (string-based for now; Task 2 adds embedding dedup)
const uniqueConcepts = [...new Set(allConcepts.flat())];

// Embedding-based concept matching (replaces regex scan)
const verifiedConcepts = await this._matchConceptsEmbeddings(uniqueConcepts, domainVideos);

this._updateStage(stages, 'concepts', 'completed', 100, `Extracted ${uniqueConcepts.length} concepts`, onProgress, pipelineId, 'gaps', depth, startTime);
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/AnalysisPipeline.js` | Add `_extractConceptsBatch`, `_matchConceptsEmbeddings`; update `_executeGaps` to use batch extraction + embedding matching; remove `_scanTerminology` |
| `tests/integration/GapAnalysis.test.js` | Update mock for batch concept extraction; add embedding matching tests |

---

## Step-by-Step Implementation

### Step 1: Add `_extractConceptsBatch` method

- File: `services/pipelines/AnalysisPipeline.js`
- Add after `_extractConcepts` (after line 750):

```javascript
async _extractConceptsBatch(videos, domain) {
  const batchPrompt = `
Domain: "${domain}"

For each video below, extract 3-5 key technical concepts covered in that video.
Analyze each video INDEPENDENTLY.

${videos.map((v, i) => `VIDEO ${i + 1}: "${v.title}"
Summary: ${v.aiInsights?.summary?.substring(0, 500) || v.title}`).join('\n\n')}

Respond ONLY with JSON:
{
  "concepts": [
    { "videoIndex": 0, "concepts": ["concept1", "concept2"] },
    { "videoIndex": 1, "concepts": ["concept3", "concept4"] }
  ]
}
`;

  const { model, thinkingMode } = await resolveTaskCall('analysis');
  const response = await this.aiClient.generate(model, batchPrompt, { format: 'json', thinkingMode });

  try {
    const parsed = this._parseJSON(response.content);
    const results = parsed.concepts || [];

    if (results.length !== videos.length) {
      console.warn(`Batch returned concepts for ${results.length} of ${videos.length} videos — filling gaps individually`);
      for (let i = 0; i < videos.length; i++) {
        if (!results.find(r => r.videoIndex === i)) {
          const fallback = await this._extractConcepts(videos[i]);
          results.push({ videoIndex: i, concepts: fallback });
        }
      }
    }

    return results.map(r => r.concepts || []);
  } catch (e) {
    console.warn('Batch concept extraction failed, falling back to serial calls', e);
    const allConcepts = [];
    for (const v of videos) {
      allConcepts.push(await this._extractConcepts(v));
    }
    return allConcepts;
  }
}
```

### Step 2: Add `_matchConceptsEmbeddings` method

```javascript
async _matchConceptsEmbeddings(concepts, domainVideos) {
  const conceptCoverage = [];

  for (const concept of concepts) {
    const conceptEmbedding = await this.embeddingService.generateEmbedding(concept);
    if (!conceptEmbedding) {
      conceptCoverage.push({ concept, coverage: 'absent', maxScore: 0, sections: [] });
      continue;
    }

    const normalizedConcept = this.embeddingService.normalize(conceptEmbedding);

    const sectionScores = [];
    for (const video of domainVideos) {
      for (const section of (video.sections || [])) {
        if (section.embedding) {
          const sectionEmbedding = Array.isArray(section.embedding)
            ? new Float32Array(section.embedding)
            : section.embedding;
          const score = this.embeddingStore.dotProduct(normalizedConcept, sectionEmbedding);
          if (score > 0.65) {
            sectionScores.push({
              videoId: video.videoEntryId,
              videoTitle: video.title,
              sectionTitle: section.title,
              score,
              repStart: section.repStart,
              repEnd: section.repEnd
            });
          }
        }
      }
    }

    sectionScores.sort((a, b) => b.score - a.score);
    const maxScore = sectionScores.length > 0 ? sectionScores[0].score : 0;

    const coverage = maxScore > 0.80 ? 'deeply_covered'
                   : maxScore > 0.65 ? 'mentioned'
                   : 'absent';

    conceptCoverage.push({
      concept,
      coverage,
      maxScore,
      sections: sectionScores.slice(0, 3)
    });
  }

  return conceptCoverage;
}
```

### Step 3: Update `_executeGaps`

- File: `services/pipelines/AnalysisPipeline.js`, lines 674-687
- Replace:

```javascript
// OLD:
const allConcepts = [];
for (const v of domainVideos) {
  const concepts = await this._extractConcepts(v);
  allConcepts.push(concepts);
}
const uniqueConcepts = [...new Set(allConcepts.flat())];

// Terminology Scan (Level 3)
const verifiedConcepts = await this._scanTerminology(domainVideos, uniqueConcepts);

// NEW:
const allConcepts = await this._extractConceptsBatch(domainVideos, domain);
const uniqueConcepts = [...new Set(allConcepts.flat())];

// Embedding-based concept matching (replaces regex scan)
const verifiedConcepts = await this._matchConceptsEmbeddings(uniqueConcepts, domainVideos);
```

### Step 4: Update `llmCalls` metadata

- File: `services/pipelines/AnalysisPipeline.js`, line 716
- Change: `llmCalls: domainVideos.length + 1` → `llmCalls: 1 + 1` (batch extraction + coverage analysis)

### Step 5: Remove `_scanTerminology`

- File: `services/pipelines/AnalysisPipeline.js`, lines 785-817
- Delete the entire method (replaced by `_matchConceptsEmbeddings`)

---

## Legacy Code to Remove

| Code | Location | Reason |
|------|----------|--------|
| `_scanTerminology()` | AnalysisPipeline.js:785-817 | Replaced by `_matchConceptsEmbeddings()` |
| Serial concept extraction loop | `_executeGaps` lines 677-680 | Replaced by `_extractConceptsBatch()` |

---

## Parallel Actions

None — this is the first task and modifies the core gaps pipeline flow.

---

## Test Impact

### Tests to update:

| File | Change |
|------|--------|
| `tests/integration/GapAnalysis.test.js` | Mock must handle batch concept extraction prompt; update to provide section embeddings |

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/GapAnalysis.test.js` | Batch extraction returns concepts for all videos |
| `tests/integration/GapAnalysis.test.js` | Batch count mismatch triggers fallback |
| `tests/integration/GapAnalysis.test.js` | Embedding matching identifies deeply covered concepts |
| `tests/integration/GapAnalysis.test.js` | Embedding matching identifies absent concepts |
| `tests/integration/GapAnalysis.test.js` | Section-level coverage with timestamps |
| `tests/integration/GapAnalysis.test.js` | Gaps pipeline uses 2 LLM calls (not N+1) |

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/AnalysisPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/gaps "machine learning"` → concepts extracted in 1 LLM call (not N)
4. Manual: Concepts like "SGD" match sections mentioning "stochastic gradient descent"
5. Console: `result.result.metadata.llmCalls` = 2 (batch extraction + coverage)

---

## Checklist

- [x] `_extractConceptsBatch` added with batched prompt
- [x] Batch prompt includes "Analyze each video INDEPENDENTLY" instruction
- [x] Count mismatch triggers per-video fallback
- [x] JSON parse failure falls back to serial calls
- [x] `_matchConceptsEmbeddings` scores concepts against L2 section embeddings
- [x] Coverage levels: deeply_covered (>0.80), mentioned (>0.65), absent
- [x] Section-level coverage includes video title, section title, timestamps
- [x] `_executeGaps` uses batch extraction + embedding matching
- [x] `_scanTerminology` removed
- [x] `llmCalls` metadata updated (1 + 1)
- [x] New test: batch returns concepts for all videos
- [x] New test: count mismatch triggers fallback
- [x] New test: embedding matching identifies coverage levels
- [x] New test: section-level coverage with timestamps
- [x] New test: gaps pipeline uses 2 LLM calls
- [x] `node --check services/pipelines/AnalysisPipeline.js` passes
- [x] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 2 (Concept Dedup/Clustering)**: The `uniqueConcepts` array still uses string-based dedup. Task 2 will replace this with embedding-based clustering.
- **Task 3 (Structured Curriculum)**: The coverage analysis prompt (`_analyzeCoverage`) will be split into two steps. The `verifiedConcepts` array (with embedding coverage data) provides richer input.
- **Task 4 (Concept Hierarchy)**: The `verifiedConcepts` array provides the input for hierarchy organization.
- **Task 5 (Tag Cross-Reference)**: Uses the `verifiedConcepts` array.
- **Task 6 (Near-Match Reclassification)**: Uses the `verifiedConcepts` array.
- **Task 7 (YouTube Search Links)**: Uses the `verifiedConcepts` array.
- **Task 8 (Incremental Cache)**: Caches the entire gaps result.

---

## Design Decisions

### Why batch concept extraction AND embedding matching in one task?

The brief's revised call counts show "Concept extraction: N videos (serial) → 1 batch call" and "Terminology scan: 0 LLM calls (regex) → 0 LLM calls (embedding dot products)". Both changes are needed to achieve the target call count of 2 total (extraction + coverage). Doing them together ensures the pipeline works end-to-end after this task.

### Why keep `_extractConcepts` as fallback?

Per the brief (Resolved Follow-Up #3): 4B models are unreliable for multi-item structured JSON as N grows. If the batch returns concepts for 40 of 50 videos, we generate the remaining 10 individually rather than failing entirely.

### Why threshold 0.65 for section matching?

The brief's Optimization A uses 0.65 as the threshold for section matching. This is consistent with the standard depth threshold in the `/analyze` pipeline. The coverage levels (>0.80 deeply covered, >0.65 mentioned) provide a natural gradient.

### Why include top 3 matching sections?

The brief's Optimization A shows section-level coverage with timestamps. Including the top 3 matching sections gives the user concrete evidence of where a concept is covered, with deep-link timestamps for jump-to-player.

---

## Implementation Summary

**Status**: COMPLETED

### What Was Done

1. **Replaced serial concept extraction with batched LLM call** (`_extractConceptsBatch`):
   - Single prompt with all videos analyzed independently
   - Fallback to individual `_extractConcepts` calls for missing indices on count mismatch
   - Full serial fallback on JSON parse failure

2. **Replaced regex terminology scan with embedding-based matching** (`_matchConceptsEmbeddings`):
   - Each concept embedded via `EmbeddingService.generateEmbedding()`
   - Scored against all L2 section embeddings via `EmbeddingStore.dotProduct()`
   - Coverage levels: `deeply_covered` (>0.80), `mentioned` (>0.65), `absent`
   - Top 3 matching sections preserved with video title, section title, and timestamps

3. **Updated `_executeGaps`**:
   - Uses `_extractConceptsBatch` + `_matchConceptsEmbeddings`
   - Removed `_scanTerminology` call
   - Updated `llmCalls` metadata to `2` (batch extraction + coverage analysis)

4. **Fixed `_analyzeCoverage` for object input**:
   - Changed `concepts.join(', ')` to `concepts.map(c => typeof c === 'string' ? c : c.concept).join(', ')`
   - Prevents `[object Object]` output when receiving the new `{concept, coverage, maxScore, sections}` objects

5. **Removed `_scanTerminology` method entirely**

6. **Updated tests** (7 tests, all passing):
   - Basic gap analysis flow
   - Batch extraction returns concepts for all videos
   - Batch count mismatch triggers fallback
   - Embedding matching identifies coverage levels
   - Section-level coverage includes timestamps
   - Gaps pipeline uses 2 LLM calls (not N+1)
   - Embedding matching identifies absent concepts

### Verification

- `node --check services/pipelines/AnalysisPipeline.js` — passes
- `timeout 180 npm run test` — 412/412 tests pass (100%)
- Direct test run: 7/7 GapAnalysis tests pass

### Key Deviations from Task File

- **Fixed `_analyzeCoverage`**: The original task did not account for `verifiedConcepts` becoming an array of objects. The fix ensures backward compatibility with both string arrays and the new object format.
- **Test mock additions**: Added `normalize` to `mockEmbeddingService` and `dotProduct` to `mockEmbeddingStore` to support the new embedding matching tests.
