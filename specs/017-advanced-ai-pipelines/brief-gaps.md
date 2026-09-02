# Brief: `/gaps` Command

> **Spec**: 017-advanced-ai-pipelines  
> **Command**: `/gaps [domain] [--depth=...]`  
> **Pipeline**: `services/pipelines/AnalysisPipeline.js` (mode `gaps`)  
> **Entry point**: `PipelineOrchestrator.executeAgent()` → `AnalysisPipeline.execute('gaps', { domain })`  
> **Last verified**: 2026-09-02

---

## What It Does

Identifies knowledge gaps in a domain relative to a typical curriculum. Produces a
gap analysis report with well-covered, partially-covered, and missing topics, plus
recommendations.

### User-Visible Behavior

1. User types `/gaps "machine learning"`.
2. Progress tree: Domain Discovery → Concept Extraction → Coverage Analysis.
3. Renders a Markdown gap analysis with percentages and recommendations.
4. "Save as Study" or "Clear".

---

## How It Works Right Now

### Stage Flow

```
Domain Discovery → Concept Extraction → Coverage Analysis
```

#### Domain Discovery
- Embed the domain string.
- `EmbeddingStore.searchSummaries(embedding, 50)` → filter by score > 0.6.
- Hydrate videos.

#### Concept Extraction
- For each domain video: LLM extracts 3-5 key technical concepts (JSON array).
- Flatten and deduplicate concepts.
- **Terminology Scan**: For each concept, count occurrences in all transcript chunks (regex word-boundary match).
  - `> 5` occurrences → "Deeply Covered"
  - `> 0` occurrences → "Mentioned"
  - `0` occurrences` → (unchanged, may be implicit)

#### Coverage Analysis
- Single LLM call: "Compare these covered concepts to a typical complete curriculum for this domain. Return JSON with wellCovered, partiallyCovered, missing, recommendations."

### Data Flow

```
Domain string
    │
    ▼
EmbeddingService.generateEmbedding(domain)
    │
    ▼
EmbeddingStore.searchSummaries(embedding, 50) → filter score > 0.6
    │
    ▼
For each video: LLM "Extract 3-5 key technical concepts" → JSON array
    │
    ▼
Flatten + deduplicate concepts
    │
    ▼
Terminology Scan: for each concept, count occurrences in all transcript chunks
    │
    ▼
LLM: "Compare to typical curriculum" → JSON { wellCovered, partiallyCovered, missing, recommendations }
    │
    ▼
Format as Markdown report
```

### Error Conditions

| Error | Cause |
|-------|-------|
| `NO_VIDEOS_FOUND` | No videos match domain above 0.6 threshold |

---

## Available Data (What the Pipeline Can Use)

### Already-Embedded
- L1 summary embeddings (used for domain search).

### Retrieved On-Demand
- Full transcript text (for terminology scan).
- Video summaries (for concept extraction).

### NOT Currently Used
- **L2 section embeddings**: Could identify which sections cover which concepts more precisely.
- **L3 chunk embeddings**: Could find specific explanations of concepts.
- **Existing tags/categories**: The gap analysis doesn't consider the user's existing tag taxonomy.
- **Chapter structure**: Could identify gaps at the chapter/section level.

---

## Current Inefficiencies (Optimization Targets)

1. **Terminology scan is naive regex**: Word-boundary regex misses morphological variants, synonyms, and related terms. Embedding-based concept matching would be more robust.

2. **Concept extraction is per-video, not cross-video**: Each video's concepts are extracted independently. Cross-video concept merging (dedup via embedding similarity) would identify shared concepts better.

3. **No concept hierarchy**: All concepts are flat. A topic ontology (prerequisite graph) would identify structural gaps, not just coverage gaps.

4. **Curriculum is LLM-imagined**: The "typical curriculum" comes from the LLM's training data, not from a structured source. Structured curriculum elicitation (two-step: generate curriculum, then compare) would be more grounded.

5. **No gap prioritization by user goals**: All gaps are treated equally. If the user is preparing for an interview vs. doing research, the priorities differ.

6. **No actionability**: Missing topics are listed but not linked to specific video recommendations or YouTube search.

---

## Accepted Optimizations

### A. Embedding-Based Concept Matching (Replaces Regex Scan)

**Current**: Regex word-boundary match on transcript text — misses synonyms, paraphrases, morphological variants.  
**Proposed**: Score concepts against L2 section embeddings (already stored, normalized, ready).

```javascript
// For each extracted concept
const conceptEmbedding = await EmbeddingService.generateEmbedding(concept);

// Score against all sections across domain videos
const sectionScores = domainVideos.flatMap(video =>
  video.sections.map(section => ({
    videoId: video.videoEntryId,
    sectionTitle: section.title,
    score: dotProduct(conceptEmbedding, section.embedding),
    repStart: section.repStart
  }))
).filter(s => s.score > 0.65);

// Coverage level from embedding scores
const maxScore = Math.max(...sectionScores.map(s => s.score));
const coverage = maxScore > 0.80 ? "deeply_covered"
               : maxScore > 0.65 ? "mentioned"
               : "absent";
```

**Impact**: Zero additional LLM calls. Handles synonyms, paraphrases, morphological variants naturally. Gives section-level coverage with timestamps for deep-links. Preserve occurrence count as secondary `mentionCount` metadata.

### B. Embedding-Based Concept Dedup/Clustering

**Current**: String-based dedup misses that "gradient descent", "SGD", and "stochastic optimization" are the same concept.  
**Proposed**: Cluster extracted concepts by embedding similarity (merge where similarity > 0.88). Canonical name = most frequent variant.

```javascript
const conceptEmbeddings = await Promise.all(concepts.map(c => embed(c)));
const clusters = clusterBySimilarity(concepts, conceptEmbeddings, 0.88);
const canonicalConcepts = clusters.map(cluster => 
  cluster.sort((a, b) => b.frequency - a.frequency)[0]
);
```

**Impact**: Reduces 50-100 noisy extracted strings to 15-25 canonical concepts. Pure JS dot products — no LLM calls.

### C. Structured Curriculum Elicitation (Two-Step)

**Current**: Single vague call ("compare to typical curriculum") — LLM adjusts curriculum toward what you cover.  
**Proposed**: Two separate calls — generate reference curriculum first, then compare coverage against it.

```javascript
// Step 1: Generate reference curriculum (cached by domain)
const curriculum = await llm(`
  List the key topics in a complete introductory-to-intermediate curriculum for "${domain}".
  Organize into: foundations, core topics, advanced topics.
  Be specific — name actual techniques, algorithms, concepts, not just categories.
  Return JSON: { foundations: [], core: [], advanced: [] }
`);

// Step 2: Compare covered concepts against generated curriculum
const gaps = await llm(`
  Reference curriculum for ${domain}: ${JSON.stringify(curriculum)}
  Covered concepts (with coverage level): ${JSON.stringify(coveredConcepts)}
  
  Identify: wellCovered, partiallyCovered, missing — mapped to curriculum sections.
  Return JSON: { wellCovered: [], partiallyCovered: [], missing: [], structuralGaps: [] }
`);
```

Cache the curriculum by domain in `studies` store or `preferences`. Allows user inspection/editing.

**Impact**: More honest reference curriculum. Cacheable and reusable.

### D. Concept Hierarchy (Two-Level + Prerequisites)

**Current**: Flat concept list.  
**Proposed**: One LLM call organizes concepts into foundations/intermediate/advanced + identifies prerequisite relationships.

```
LLM: "Given these concepts from a machine learning library: [list],
      organize them into: core foundations, intermediate topics, advanced topics.
      Also identify 3-5 prerequisite relationships (A must come before B).
      Return JSON: { foundations: [], intermediate: [], advanced: [], prerequisites: [{before, after}] }"
```

**Impact**: Gap prioritization by level (missing foundations > missing advanced). Detects orphaned advanced coverage (covers attention mechanisms but not RNNs/Sequence Modeling).

### E. Tag Taxonomy Cross-Reference

**Current**: Existing tag taxonomy is ignored.  
**Proposed**: Cross-reference extracted concepts against existing tags. Tag frequency as coverage proxy.

```javascript
const tagNames = await TagRepo.getAll().map(t => t.normalizedName);
const conceptsWithTagConfirmation = extractedConcepts.map(c => ({
  ...c,
  confirmedByTag: tagNames.some(t => t.includes(c.normalizedName) || c.normalizedName.includes(t))
}));
```

**Impact**: Concepts matching existing tags have stronger coverage confidence. High-usage tags not in LLM curriculum indicate user library goes beyond standard curriculum — worth surfacing positively.

### F. Near-Match Reclassification for "Missing" Concepts

**Current**: Domain search at 0.6 threshold may miss videos covering a concept tangentially.  
**Proposed**: For each "missing" concept, check all library videos (not just domain) by section embedding similarity. Reclassify as "covered_elsewhere" if near-matches found.

```javascript
const nearMatches = allLibraryVideos
  .flatMap(v => v.sections.map(s => ({ ...s, videoId: v.videoEntryId, title: v.title })))
  .map(s => ({ ...s, score: dotProduct(conceptEmbedding, s.embedding) }))
  .filter(s => s.score > 0.70)
  .sort((a, b) => b.score - a.score)
  .slice(0, 3);
```

**Impact**: Reduces false gaps. Surfaces coverage under different names.

### G. YouTube Search Links for Genuinely Missing Topics

**Current**: Missing topics are listed without actionability.  
**Proposed**: For genuinely missing topics (after reclassification), surface a YouTube search link.

```javascript
const searchUrl = `https://youtube.com/results?search_query=${encodeURIComponent(concept + " " + domain + " explained")}`;
```

**Impact**: Zero implementation cost once concept strings exist. Turns gap report into actionable next step.

### H. Incremental Cache with Tag Fingerprint

**Current**: Full re-run every time.  
**Proposed**: Cache with fingerprint = `${domain}::${depth}::${tagTaxonomyHash}::${domainVideoFingerprint}`.

**Impact**: Tag changes invalidate cache even if no new videos added. Domain video fingerprint only includes videos above domain threshold.

---

## Revised Call Counts

| Stage | Before | After | Change |
|-------|--------|-------|--------|
| Concept extraction | N videos (serial) | 1 batch call | Batch all videos |
| Concept embedding | 0 | M concept embeds | New — cheap, local |
| Terminology scan | 0 LLM calls (regex) | 0 LLM calls (embedding dot products) | Regex → embedding |
| Concept organization | 0 | 1 | New — hierarchy |
| Curriculum generation | 0 (inline) | 1 (separate, cached) | Split for quality |
| Coverage analysis | 1 | 1 | Unchanged |
| **Total** | **N+1** | **4 (first run) / 3 (cached curriculum)** | |

The big win here isn't call count reduction — it's that the calls that remain are doing fundamentally better work.

---

## Implementation Priority

1. **Embedding-based concept matching** (replaces regex scan) — 3 hours, biggest quality improvement, uses existing L2 embeddings.
2. **Embedding-based concept dedup/clustering** — 2 hours, dramatically cleans up the concept list.
3. **Split curriculum generation + cache it** — 2 hours, makes the reference curriculum honest and reusable.
4. **Tag taxonomy cross-reference** — 1 hour, uses existing data.
5. **Near-match reclassification for "missing" concepts** — 2 hours, reduces false gaps.
6. **Concept hierarchy (two-level + prerequisites)** — 2 hours, enables prioritized recommendations.
7. **YouTube search links for genuinely missing topics** — 30 minutes.
8. **Incremental cache with tag fingerprint** — 1 hour.

---

## Constraints

- **Domain threshold**: Hard-coded at 0.6 similarity. May be too strict for narrow domains.
- **Max 50 videos**: Hard-coded limit in `_findDomainVideos`.
- **Regex performance**: Word-boundary regex on full transcript text can be slow for large libraries.

---

## Rejected Optimizations

### External Curriculum Fetching at Runtime

**Reason**: Parsing textbook TOCs or course syllabi is brittle, format-dependent, and requires network access from a service worker context. The LLM already has strong priors about standard curricula for well-defined domains. The two-step elicitation approach (Optimization C) provides structured curriculum grounding without external dependencies.
