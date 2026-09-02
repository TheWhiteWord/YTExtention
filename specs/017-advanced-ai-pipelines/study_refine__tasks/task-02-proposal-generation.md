# Task 2: Proposal Generation

> **Spec**: `specs/017-advanced-ai-pipelines/brief-refine-study.md`
> **Section**: Phase 1 — Step 2 (Proposal Generation)
> **Depends on**: Task 1 (pipeline skeleton + alignment matrix)
> **Blocks**: Tasks 3-4

---

## Goal

Generate integration proposals using the alignment matrix from Task 1. One LLM call per new video (max 2 calls). The alignment matrix tells the LLM *where* things belong; the LLM decides *what* to do. Proposals are structured objects with type, target section, rationale, and content preview.

---

## Current State Analysis

### Placeholder in Task 1

Task 1 created the pipeline skeleton with `const proposals = []; // placeholder for Task 2`. The alignment matrix is computed and ready to feed into the LLM.

### The Brief's Proposal Types

| Type | What It Is | Example |
|------|------------|---------|
| `extend` | New video adds depth to an existing section | "Extend §Backpropagation with gradient flow intuition from Video B" |
| `fill` | New video covers a topic the study mentions but doesn't develop | "Develop 'smoothness conditions' mentioned in §Optimization" |
| `add` | New video covers something not in the study at all | "Add new section on 'attention mechanisms' from Video C" |
| `update` | New video contradicts or supersedes existing content | "Update §Convergence with counterexamples from Video B" |

### Context Pressure Mitigation

The brief notes: "If study is large, summarize each study section to 100 chars for the proposal call. Use full text only in the execution call for approved proposals."

---

## Target State

### New `_generateProposals` Method

```javascript
async _generateProposals(study, videos, alignment, onProgress, pipelineId, startTime) {
  const proposals = [];

  for (const video of videos) {
    // Get top alignments for this video
    const videoAlignments = alignment.alignmentMatrix
      .filter(a => a.videoId === video.videoEntryId)
      .slice(0, 10);

    // Get study-video similarity
    const studyVideoSim = alignment.studyVideoSimilarities.find(s => s.videoId === video.videoEntryId);

    // Summarize study sections if study is large (>8KB)
    const studyContentForPrompt = study.content.length > 8000
      ? alignment.studySections.map(s => `## ${s.title}\n${s.text.substring(0, 100)}...`).join('\n\n')
      : study.content;

    const proposalPrompt = `
You are analyzing how to integrate a new video into an existing study.

EXISTING STUDY:
Title: "${study.title}"
Content:
${studyContentForPrompt}

NEW VIDEO: "${video.title}"
Summary: ${video.aiInsights?.summary || 'No summary available'}

Pre-computed alignment (video sections → study sections, by similarity):
${videoAlignments.map(a => `
  Video §"${a.videoSectionTitle}" (score: ${a.score.toFixed(2)})
  → Study §"${a.studySectionTitle}"
`).join('')}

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

    const { model, thinkingMode } = await resolveTaskCall('refine');
    const response = await this.aiClient.generate(model, proposalPrompt, { format: 'json', thinkingMode });

    try {
      const parsed = this._parseJSON(response.content);
      if (parsed.proposals && Array.isArray(parsed.proposals)) {
        // Enrich proposals with metadata
        for (const proposal of parsed.proposals) {
          proposal.videoId = video.videoEntryId;
          proposal.videoTitle = video.title;
          proposal.proposalId = crypto.randomUUID();
          proposal.approved = false; // UI will set this
          proposal.status = 'pending';

          // Find the matching alignment for timestamp
          const matchingAlignment = videoAlignments.find(a =>
            a.videoSectionTitle === proposal.videoSectionTitle
          );
          if (matchingAlignment) {
            proposal.videoTimestamp = matchingAlignment.videoSectionRepStart;
          }
        }
        proposals.push(...parsed.proposals);
      }
    } catch (e) {
      console.warn(`Failed to parse proposals for video ${video.title}`, e);
    }
  }

  // Emit progress
  onProgress({
    pipelineId,
    mode: 'refine-study',
    currentStage: { id: 'proposals', label: 'Proposal Generation', status: 'completed', progress: 100, details: `Generated ${proposals.length} proposals` },
    allStages: [],
    elapsedTime: Date.now() - startTime
  });

  return proposals;
}
```

### Updated `execute` Method

Replace the placeholder `const proposals = [];` with:

```javascript
const proposals = await this._generateProposals(study, validVideos, alignment, onProgress, pipelineId, startTime);
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/RefineStudyPipeline.js` | Add `_generateProposals`; update `execute` to call it |
| `tests/integration/RefineStudyPipeline.test.js` | Add proposal generation tests |

---

## Step-by-Step Implementation

### Step 1: Add `_generateProposals` method

- File: `services/pipelines/RefineStudyPipeline.js`
- Add after `_computeSemanticAlignment` (before `execute` ends)

### Step 2: Update `execute` method

Replace:
```javascript
const proposals = []; // placeholder for Task 2
```

With:
```javascript
const proposals = await this._generateProposals(study, validVideos, alignment, onProgress, pipelineId, startTime);
```

---

## Legacy Code to Remove

None — fills in the placeholder from Task 1.

---

## Parallel Actions

None — depends on Task 1.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/RefineStudyPipeline.test.js` | Proposal generation returns 2-5 proposals per video |
| `tests/integration/RefineStudyPipeline.test.js` | Proposals have correct structure (type, rationale, contentPreview) |
| `tests/integration/RefineStudyPipeline.test.js` | Large study (>8KB) triggers section summarization |
| `tests/integration/RefineStudyPipeline.test.js` | JSON parse failure doesn't crash pipeline |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/RefineStudyPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: `/refine-study <study-id> <video-id>` → proposals generated with alignment data
4. Manual: Proposals include videoTimestamp from alignment matrix

---

## Checklist

- [ ] `_generateProposals` generates proposals per video
- [ ] Alignment matrix feeds into proposal prompt (top 10 per video)
- [ ] Large study (>8KB) triggers section summarization (100 chars)
- [ ] Proposals enriched with videoId, proposalId, status
- [ ] Proposal types: extend, fill, add, update
- [ ] Max 5 proposals per video
- [ ] JSON parse failure handled gracefully
- [ ] `execute` calls `_generateProposals`
- [ ] New test: proposal structure
- [ ] New test: large study summarization
- [ ] New test: parse failure handling
- [ ] `node --check services/pipelines/RefineStudyPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 3 (Execution)**: Uses the generated proposals to execute approved integrations.
- **Task 4 (Study Update)**: Uses `StudyRepository.update()` to persist the integrated content.

---

## Design Decisions

### Why summarize large studies for proposal generation?

Per the brief: "If study is large, summarize each study section to 100 chars for the proposal call. Use full text only in the execution call for approved proposals." This mitigates context pressure on the 4B model. The execution call (Task 3) gets full text for approved proposals only.

### Why max 5 proposals per video?

Per the brief: "Generate 2-5 proposals maximum. Quality over quantity." This prevents overwhelming the user with too many choices and keeps the LLM focused on the best integrations.

### Why enrich proposals with `proposalId` and `status`?

The UI needs stable IDs for selection/deselection. `proposalId` (UUID) allows the UI to track proposals across re-renders. `status: 'pending'` indicates the proposal is awaiting user approval.
