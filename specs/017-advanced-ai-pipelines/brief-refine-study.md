# Brief: `/refine-study` Pipeline

> **Spec**: 017-advanced-ai-pipelines  
> **Command**: `/refine-study [study-id] video1 [video2]`  
> **Pipeline**: `services/pipelines/RefineStudyPipeline.js` (new)  
> **Entry point**: `PipelineOrchestrator.executeRefine(studyId, videoIds, onProgress)`  
> **Last verified**: 2026-09-02

---

## What It Does

Integrates knowledge from up to 2 new videos into an existing study. The pipeline runs
fully, produces scoped proposals for integration, the user selects which to apply in the UI,
and a second pass executes only the approved proposals. The study is updated in-place
(preserving `studyId`, incrementing `version`, appending to `changeHistory`).

### User-Visible Behavior (Two-Phase)

1. **Phase 1 — Analysis**: User selects a study + 1-2 new videos. Pipeline computes semantic
   alignment and generates named proposals. Each proposal has a type, target section, rationale,
   and content preview.
2. **UI — Selection**: User sees proposal cards, selects/deselects, confirms.
3. **Phase 2 — Execution**: Approved proposals are executed independently. Each gets one LLM
   call. A lightweight coherence check validates output. The study is updated via
   `StudyRepository.update()`.

---

## How Studies Work (Prerequisite Knowledge)

### Study Schema

```javascript
{
  studyId: UUID,
  title: string,
  content: string,           // Markdown, 1-100KB
  sourceVideoIds: string[],  // Internal videoEntryIds referenced
  category: string,
  tags: string[],
  metadata: object,          // { pipelineType, depth, executionTime, ... }
  version: number,           // Incremented on each update
  changeHistory: Array<{ timestamp, operation, contentLength, videosAdded }>,
  embedding: Float32Array,   // Normalized, from content
  embeddingModel: string,
  embeddingDim: number
}
```

### Study Lifecycle

1. **Created** by agent pipelines (`/analyze`, `/compare`, `/gaps`, `/connections`) or chat
2. **Updated** via `StudyRepository.update()` — replaces fields, regenerates embedding,
   appends to `changeHistory`, increments `version`
3. **Searched** via text (title/content/tags) or semantic (embedding similarity)

---

## Pipeline Design

### Two-Phase Architecture

```
Phase 1 — Analysis (always runs):
  Load Study + New Videos
      │
      ▼
  Semantic Alignment (0 LLM calls)
  (embedding similarity: study vs video L1/L2)
      │
      ▼
  Proposal Generation (1-2 LLM calls)
  → Structured proposal objects
      │
      ▼
  [UI: user selects/deselects proposals]

Phase 2 — Execution (runs on approved proposals only):
  For each approved proposal:
      │
      ▼
  Integration call (1 LLM call per proposal)
      │
      ▼
  Coherence check (heuristic, 0 LLM calls)
      │
      ▼
  StudyRepository.update() → new version
```

### Proposal Types

| Type | What It Is | Example |
|------|------------|---------|
| `extend` | New video adds depth to an existing section | "Extend §Backpropagation with gradient flow intuition from Video B" |
| `fill` | Study mentions a concept that the new video explains in depth — develop it using that explanation as source | "Develop 'smoothness conditions' mentioned in §Optimization using Video B's detailed treatment" |
| `add` | New video covers something not in the study at all | "Add new section on 'attention mechanisms' from Video C" |
| `update` | New video contradicts or supersedes existing content — preserve original as strikethrough with supersession marker | "Update §Convergence with counterexamples from Video B (original claim struck through)" |

> **Note**: `reframe` (significantly different perspective) deferred to v2 — hardest to execute
> on 4B model, least clearly useful for v1.

---

## Phase 1: Analysis

### Step 1: Semantic Alignment (Zero LLM Calls)

Compute the relationship between new videos and the existing study using embeddings:

```javascript
// Study-level overlap
const studyVideoSim = dotProduct(study.embedding, newVideo.embedding);

// Parse study Markdown into sections by ## headers
const studySections = parseMarkdownSections(study.content);
const studySectionEmbeddings = await Promise.all(
  studySections.map(s => EmbeddingService.generateEmbedding(s.text))
);

// Cross-score: each new video section vs each study section
const alignmentMatrix = newVideo.sections.map(vs =>
  studySections.map((ss, si) => ({
    videoSection: vs,
    studySection: ss,
    studySectionIndex: si,
    score: dotProduct(vs.embedding, studySectionEmbeddings[si])
  }))
).flat().sort((a, b) => b.score - a.score);

// Classification:
//   >0.78 → extend/update candidate
//   0.60-0.78 → fill candidate
//   <0.60 but study-video sim >0.65 → add candidate
```

### Step 2: Proposal Generation (1-2 LLM Calls)

One call per new video (max 2 calls). The alignment matrix tells the LLM *where* things
belong; the LLM decides *what* to do.

```javascript
const proposalPrompt = `
You are analyzing how to integrate a new video into an existing study.

EXISTING STUDY:
Title: "${study.title}"
Content:
${study.content}

NEW VIDEO: "${newVideo.title}"
Summary: ${newVideo.aiInsights.summary}

Pre-computed alignment (video sections → study sections, by similarity):
${alignmentMatrix.slice(0, 10).map(a => `
  Video §"${a.videoSection.title}" (score: ${a.score.toFixed(2)})
  → Study §"${a.studySection.title}"
`).join("")}

Generate integration proposals. For each proposal:
- type: "extend" | "fill" | "add" | "update"
- studySectionTitle: which study section it affects (null for "add")
- videoSectionTitle: which video section is the source
- videoTimestamp: repStart of the video section
- rationale: one sentence explaining the value (shown to user)
- contentPreview: 2-3 sentences of the actual integration content

Return JSON: { "proposals": [...] }

Guidelines:
- Generate 2-5 proposals maximum. Quality over quantity.
- "update" means factual supersession — new information that makes existing content incorrect.
- contentPreview should be actual draft content, not a description of it.
`;
```

**Context pressure mitigation**: If study is large, summarize each study section to 100
chars for the proposal call. Use full text only in the execution call for approved proposals.

---

## Phase 2: Execution

### Per-Proposal Integration Call

```javascript
async function executeProposal(proposal, study, newVideo) {
  const targetSection = getStudySection(study.content, proposal.studySectionTitle);
  const sourceSection = newVideo.sections.find(s => s.title === proposal.videoSectionTitle);
  const sourceChunks = await TranscriptChunkRepo.getChunksInRange(
    newVideo.videoEntryId,
    sourceSection.repStart,
    sourceSection.repEnd
  );

  const executionPrompt = `
You are integrating new material into a study section.

TASK: ${proposal.type === "extend" ? "Extend the existing section with new material" 
      : proposal.type === "fill"   ? "Develop a mentioned concept in more depth"
      : proposal.type === "add"    ? "Write a new section for this concept"
      :                              "Update the section. IMPORTANT: preserve the original claim using Markdown strikethrough (~~old claim~~), then add the correction below it. Do not silently delete existing content."}

EXISTING SECTION:
${targetSection ?? "(new section — does not exist yet)"}

SOURCE MATERIAL (from "${newVideo.title}", §"${sourceSection.title}"):
${sourceChunks.map(c => c.transcriptText).join(" ")}

PROPOSED INTEGRATION (your earlier draft):
${proposal.contentPreview}

Write the ${proposal.type === "add" ? "complete new section" : "updated section"}.
Preserve the existing study's voice and Markdown formatting.
Cite the source video inline as: ([${newVideo.title}](${newVideo.canonicalUrl}?t=${sourceSection.repStart}))
Output ONLY the Markdown section content, nothing else.
`;

  return await llm(executionPrompt);
}
```

### Conflict Handling

**Factual contradiction (`update` type)**: Preserve original as strikethrough with supersession marker:

```markdown
~~Gradient descent always converges to a global minimum in convex settings.~~ 
*Updated: [Video B](url?t=312) demonstrates counterexamples in non-smooth convex functions — 
convergence to a global minimum requires additional smoothness conditions.*
```

**Perspective tension**: Additive "Perspectives" subsection rather than modifying existing content.

**Never silently overwrite.** Always preserve — either via strikethrough (factual update) or
additive subsection (perspective).

### Coherence Check (Zero LLM Calls)

```javascript
function checkCoherence(original, updated) {
  const lengthRatio = updated.length / original.length;
  const originalWordSet = new Set(original.toLowerCase().match(/\\b\\w{5,}\\b/g));
  const updatedWordSet = new Set(updated.toLowerCase().match(/\\b\\w{5,}\\b/g));
  const retention = [...originalWordSet].filter(w => updatedWordSet.has(w)).length 
                    / originalWordSet.size;
  
  return {
    suspicious: lengthRatio < 0.5   // Lost more than half the content
             || lengthRatio > 5.0   // Ballooned to 5× size
             || retention < 0.4,    // Lost most of the original vocabulary
    lengthRatio,
    retention
  };
}
```

**Coherence check for `add` proposals**: The current check compares `original` vs `updated` — but for `add` proposals, there's no original section to compare against. `lengthRatio` and `retention` are both meaningless when `original` is null. For `add` proposals, use a different check:

```javascript
function checkAddCoherence(newSectionContent, sourceChunks) {
  // Check 1: Not empty or trivially short
  if (newSectionContent.trim().split(" ").length < 30) return { suspicious: true, reason: "too_short" };
  
  // Check 2: Has a heading
  if (!newSectionContent.trim().startsWith("#")) return { suspicious: true, reason: "missing_heading" };
  
  // Check 3: Vocabulary overlap with source material (sanity check against hallucination)
  const sourceWords = new Set(sourceChunks.map(c => c.transcriptText).join(" ")
    .toLowerCase().match(/\\b\\w{5,}\\b/g));
  const sectionWords = new Set(newSectionContent.toLowerCase().match(/\\b\\w{5,}\\b/g));
  const overlap = [...sectionWords].filter(w => sourceWords.has(w)).length / sectionWords.size;
  
  if (overlap < 0.15) return { suspicious: true, reason: "low_source_overlap" }; // Likely hallucination
  return { suspicious: false };
}
```

The vocabulary overlap check is a lightweight hallucination detector — if the generated section shares almost no vocabulary with the source transcript chunks, the LLM probably drifted from the source material.

### Proposal-to-Section Write-Back

Phase 2 executes proposals and gets back Markdown strings, but the brief doesn't specify how those strings get assembled back into `study.content`. This is the trickiest implementation detail.

**The safest approach**: treat `study.content` as immutable during Phase 2. Build a list of patch operations, then apply them all at once at the end:

```javascript
const patches = []; // Accumulate during execution

// For extend/fill/update: replace existing section
patches.push({ type: "replace", sectionTitle: proposal.studySectionTitle, content: result });

// For add: append new section
patches.push({ type: "append", content: `## ${newSectionTitle}\n\n${result}` });

// Apply all patches at the end, in order
const updatedContent = applyPatches(study.content, patches);
```

`applyPatches` works on the `startLine` positions from the parser. Process patches in reverse line order (bottom-up) so earlier line numbers remain valid as you make replacements. This is standard text-editor patch logic.

If suspicious: pause execution, show user a diff view, let them accept/skip/abort.

### Rollback

`StudyRepository.update()` already appends to `changeHistory`. Before Phase 2 write,
snapshot current content. "Undo last refinement" reads the previous `changeHistory` entry.

---

## Size Management

| Limit | Action |
|-------|--------|
| 50KB | UI warning before Phase 2: *"This study is large. Refinement will add ~2KB."* |
| 100KB | Hard reject — suggest creating a linked new study instead |
| Future | `/compact-study` command for condensing large studies (out of scope) |

**Context window management**: If target section exceeds 4K tokens, truncate to first/last
500 tokens with `[... section continues ...]` marker. The LLM has `contentPreview` + source
material as guide.

---

## LLM Call Budget

| Phase | Calls | Notes |
|-------|-------|-------|
| Phase 1: Proposal generation | 1–2 | One per new video |
| Phase 2: Execution | 1 per approved proposal | User controls via selection |
| **Minimum (1 video, 1 approved)** | **2** | |
| **Maximum (2 videos, 5 approved)** | **7** | All proposals approved |
| **Typical (2 videos, 2-3 approved)** | **4–5** | |

Budget scales with user intent, not pipeline complexity.

---

## Available Data (What the Pipeline Can Use)

### From the Existing Study
- `content` (full Markdown)
- `sourceVideoIds` (videos already referenced)
- `metadata` (pipeline type, depth, parameters)
- `embedding` (for semantic similarity)
- `category`, `tags`

### From Each New Video (Full VideoEntry)
- L1 summary embedding (`video.embedding`)
- L2 section embeddings (`video.sections[].embedding`)
- L3 chunk embeddings (`transcriptChunks` store)
- `aiInsights.summary`, `suggestedCategory`, `suggestedTagIds`
- `transcript`, `chapters`, `youtubeChapters`

---

## Constraints

- **1-2 new videos only**: Hard limit. More than 2 requires a different pipeline.
- **New videos must exist**: Already saved, already embedded in the library.
- **Study must exist**: Already created, has `content` and `embedding`.
- **No interactive chat**: Pipeline runs fully, produces proposals, user selects in UI, then
  execution runs. No mid-pipeline interaction.
- **4B model**: Context pressure is real. Use section summarization for proposal generation,
  full text only for execution of approved proposals.

---

## Non-Goals (for now)

- UI for selecting studies and videos (separate task)
- Refining with more than 2 new videos at once
- Merging two studies together
- Refining a study with an entirely new topic (new videos should be topically related)
- `reframe` proposal type (deferred to v2)
- `/compact-study` command (deferred)

---

## Implementation Priority

1. **Phase 1 core** (alignment matrix + proposal generation) — 4 hours
2. **Phase 2 core** (execution + coherence check) — 4 hours
3. **StudyRepository.update() integration** — 1 hour
4. **Conflict handling** (strikethrough + perspective subsections) — 2 hours
5. **Size management** (soft/hard limits) — 1 hour
6. **Rollback via changeHistory** — 1 hour
7. **UI proposal cards + selection** — separate task

---

## Resolved Open Questions

### 1. Markdown Section Parsing

Studies are user-editable, so structure may be inconsistent. The parser must handle:
- Inconsistent heading levels (`#`, `##`, `###`) — split on `##` only (canonical study section level)
- Sections without headings — treat everything before the first ## as a preamble section
- Headings mid-paragraph
- No heading structure at all — fallback to treating whole content as one section

```javascript
function parseMarkdownSections(content) {
  const lines = content.split("\n");
  const sections = [];
  let current = { title: "__preamble__", text: "", startLine: 0 };

  lines.forEach((line, i) => {
    if (line.startsWith("## ")) {
      if (current.text.trim()) sections.push(current);
      current = { title: line.replace("## ", "").trim(), text: "", startLine: i };
    } else {
      current.text += line + "\n";
    }
  });
  if (current.text.trim()) sections.push(current);

  // Fallback: if no ## headers found, treat whole content as one section
  if (sections.length === 0 || (sections.length === 1 && sections[0].title === "__preamble__")) {
    return [{ title: "__full__", text: content, startLine: 0 }];
  }
  return sections;
}
```

**Storing `startLine`** is required for surgical replacement in Phase 2 — reconstruct the document by replacing the lines between `startLine` and the next section's `startLine`.

**Fallback behavior**: When no section structure exists (`__full__` fallback), all proposals default to `add` type. The proposal generation prompt should be told: *"This study has no section structure — propose additions as new ## sections."*

### 2. Proposal ID Stability

**Don't persist proposal IDs.** Proposals are ephemeral — they're computed fresh each run and are only valid for the current library state. If the user runs Phase 1, closes the extension, adds a new video, and reopens, the proposals may no longer be valid (the alignment matrix has changed). Generating a fresh UUID per proposal per run is correct.

The undo mechanism is in `changeHistory`, not in proposal IDs — those serve different purposes.

### 3. Section Embedding Cache Strategy

**Cache in `metadata`, but lazily.** The first time `/refine-study` runs on a study, compute and store section embeddings in `study.metadata.sectionEmbeddings` alongside a `sectionEmbeddingsHash` (hash of `study.content`). On subsequent runs, check if the hash matches — if yes, use cached embeddings; if no (study was edited), regenerate. This is the same `contentHash` staleness pattern already used for video sections and chunks.

```javascript
const contentHash = hashFn(study.content);
const useCache = study.metadata.sectionEmbeddingsHash === contentHash
              && study.metadata.sectionEmbeddings?.length > 0;

const sectionEmbeddings = useCache
  ? study.metadata.sectionEmbeddings.map(e => new Float32Array(e))
  : await computeAndCacheSectionEmbeddings(study, contentHash);
```

Store as plain arrays in `metadata` (IndexedDB can't store `Float32Array` directly in a plain object field without serialization). Deserialize on load. This adds one `StudyRepository.update()` call the first time but saves `N_sections` embedding calls on every subsequent run.

### 4. Batch Execution vs. Independent Calls

**Keep them independent.** The reason is more specific than just "safer for coherence": proposals can have **ordering dependencies**. If proposal P1 adds a new `## Attention Mechanisms` section and proposal P2 extends that same section, P2's execution depends on P1's output existing. Batching them loses this sequencing.

**Execution order**: `add` → `extend`/`fill` → `update`
- `add` proposals first (they create sections that `extend`/`fill` proposals may target)
- `extend` and `fill` next (they modify existing or newly-added sections)
- `update` last (modifies existing content, should see the extended version)

Within each group, independent execution is safe and could be parallelized, but serial is fine for 1-2 videos with 2-5 proposals.
