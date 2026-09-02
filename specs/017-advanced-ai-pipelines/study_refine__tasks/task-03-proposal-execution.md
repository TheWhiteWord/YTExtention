# Task 3: Proposal Execution + Coherence Check

> **Spec**: `specs/017-advanced-ai-pipelines/brief-refine-study.md`
> **Section**: Phase 2 — Per-Proposal Integration Call + Coherence Check
> **Depends on**: Task 2 (proposal generation)
> **Blocks**: Task 4

---

## Goal

Execute approved proposals by generating the full integration content via LLM, then validate with a lightweight coherence check. Each approved proposal gets one independent LLM call. The coherence check catches suspicious outputs (content loss, ballooning) without LLM calls.

---

## Current State Analysis

### Placeholder in Task 1/2

The pipeline currently generates proposals but doesn't execute them. Phase 2 (execution) is triggered by user approval in the UI.

### The Brief's Execution Flow

```
For each approved proposal:
  Integration call (1 LLM call per proposal)
  → Coherence check (heuristic, 0 LLM calls)
  → StudyRepository.update() → new version
```

### Conflict Handling

- **Factual contradiction (`update` type)**: Preserve original as strikethrough with supersession marker
- **Perspective tension**: Additive "Perspectives" subsection rather than modifying existing content
- **Never silently overwrite**

---

## Target State

### New `_executeProposals` Method

```javascript
async _executeProposals(proposals, study, videos, onProgress, pipelineId, startTime) {
  const results = [];
  
  for (const proposal of proposals) {
    if (!proposal.approved) {
      results.push({ proposalId: proposal.proposalId, status: 'skipped', reason: 'not approved' });
      continue;
    }
    
    try {
      // Find the video and source section
      const video = videos.find(v => v.videoEntryId === proposal.videoId);
      if (!video) {
        results.push({ proposalId: proposal.proposalId, status: 'failed', reason: 'video not found' });
        continue;
      }
      
      const sourceSection = video.sections?.find(s => s.title === proposal.videoSectionTitle);
      if (!sourceSection) {
        results.push({ proposalId: proposal.proposalId, status: 'failed', reason: 'source section not found' });
        continue;
      }
      
      // Get source chunks for the section
      const sourceChunks = await this.transcriptChunkRepo.getChunksInRange(
        video.videoEntryId,
        sourceSection.repStart,
        sourceSection.repEnd || sourceSection.repStart + 60
      );
      
      // Find target study section
      const studySections = this._parseMarkdownSections(study.content);
      const targetSection = studySections.find(s => s.title === proposal.studySectionTitle);
      
      // Build execution prompt
      const executionPrompt = this._buildExecutionPrompt(proposal, study, targetSection, sourceSection, sourceChunks, video);
      
      const { model, thinkingMode } = await resolveTaskCall('refine');
      const response = await this.aiClient.generate(model, executionPrompt, { thinkingMode });
      const integratedContent = response.content;
      
      // Coherence check
      const originalText = targetSection?.text || '';
      const coherence = this._checkCoherence(originalText, integratedContent);
      
      if (coherence.suspicious) {
        results.push({
          proposalId: proposal.proposalId,
          status: 'suspicious',
          coherence,
          content: integratedContent,
          message: `Output suspicious: length ratio ${coherence.lengthRatio.toFixed(2)}, retention ${coherence.retention.toFixed(2)}. Please review.`
        });
      } else {
        results.push({
          proposalId: proposal.proposalId,
          status: 'success',
          content: integratedContent,
          coherence
        });
      }
    } catch (error) {
      console.error(`[RefineStudyPipeline] Execution failed for proposal ${proposal.proposalId}:`, error);
      results.push({ proposalId: proposal.proposalId, status: 'failed', reason: error.message });
    }
  }
  
  return results;
}
```

### New `_buildExecutionPrompt` Method

```javascript
_buildExecutionPrompt(proposal, study, targetSection, sourceSection, sourceChunks, video) {
  const taskDescription = {
    extend: 'Extend the existing section with new material',
    fill: 'Develop a mentioned concept in more depth',
    add: 'Write a new section for this concept',
    update: 'Update the section with corrected/newer information'
  }[proposal.type] || 'Integrate the new material';
  
  const sourceText = sourceChunks.map(c => c.transcriptText).join(' ');
  const timestamp = sourceSection.repStart || proposal.videoTimestamp || 0;
  const citation = `([${video.title}](${video.canonicalUrl}?t=${timestamp}))`;
  
  return `
You are integrating new material into a study section.

TASK: ${taskDescription}

EXISTING SECTION:
${targetSection ? `## ${targetSection.title}\n${targetSection.text}` : '(new section — does not exist yet)'}

SOURCE MATERIAL (from "${video.title}", §"${sourceSection.title}"):
${sourceText}

PROPOSED INTEGRATION (your earlier draft):
${proposal.contentPreview}

Write the ${proposal.type === 'add' ? 'complete new section' : 'updated section'}.
Preserve the existing study's voice and Markdown formatting.
Cite the source video inline as: ${citation}
Output ONLY the Markdown section content, nothing else.
`;
}
```

### New `_checkCoherence` Method

```javascript
_checkCoherence(original, updated) {
  if (!original || !updated) {
    return { suspicious: false, lengthRatio: 1, retention: 1 };
  }
  
  const lengthRatio = updated.length / original.length;
  const originalWordSet = new Set(original.toLowerCase().match(/\b\w{5,}\b/g) || []);
  const updatedWordSet = new Set(updated.toLowerCase().match(/\b\w{5,}\b/g) || []);
  
  const retention = originalWordSet.size > 0
    ? [...originalWordSet].filter(w => updatedWordSet.has(w)).length / originalWordSet.size
    : 1;
  
  return {
    suspicious: lengthRatio < 0.5 || lengthRatio > 5.0 || retention < 0.4,
    lengthRatio,
    retention
  };
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/RefineStudyPipeline.js` | Add `_executeProposals`, `_buildExecutionPrompt`, `_checkCoherence` |
| `tests/integration/RefineStudyPipeline.test.js` | Add execution tests |

---

## Step-by-Step Implementation

### Step 1: Add `_buildExecutionPrompt`

```javascript
_buildExecutionPrompt(proposal, study, targetSection, sourceSection, sourceChunks, video) {
  const taskDescription = {
    extend: 'Extend the existing section with new material',
    fill: 'Develop a mentioned concept in more depth',
    add: 'Write a new section for this concept',
    update: 'Update the section with corrected/newer information'
  }[proposal.type] || 'Integrate the new material';

  const sourceText = sourceChunks.map(c => c.transcriptText).join(' ');
  const timestamp = sourceSection.repStart || proposal.videoTimestamp || 0;
  const citation = `([${video.title}](${video.canonicalUrl}?t=${timestamp}))`;

  return `
You are integrating new material into a study section.

TASK: ${taskDescription}

EXISTING SECTION:
${targetSection ? `## ${targetSection.title}\n${targetSection.text}` : '(new section — does not exist yet)'}

SOURCE MATERIAL (from "${video.title}", §"${sourceSection.title}"):
${sourceText}

PROPOSED INTEGRATION (your earlier draft):
${proposal.contentPreview}

Write the ${proposal.type === 'add' ? 'complete new section' : 'updated section'}.
Preserve the existing study's voice and Markdown formatting.
Cite the source video inline as: ${citation}
Output ONLY the Markdown section content, nothing else.
`;
}
```

### Step 2: Add `_checkCoherence`

```javascript
_checkCoherence(original, updated) {
  if (!original || !updated) {
    return { suspicious: false, lengthRatio: 1, retention: 1 };
  }

  const lengthRatio = updated.length / original.length;
  const originalWordSet = new Set(original.toLowerCase().match(/\b\w{5,}\b/g) || []);
  const updatedWordSet = new Set(updated.toLowerCase().match(/\b\w{5,}\b/g) || []);

  const retention = originalWordSet.size > 0
    ? [...originalWordSet].filter(w => updatedWordSet.has(w)).length / originalWordSet.size
    : 1;

  return {
    suspicious: lengthRatio < 0.5 || lengthRatio > 5.0 || retention < 0.4,
    lengthRatio,
    retention
  };
}
```

### Step 3: Add `_executeProposals`

```javascript
async _executeProposals(proposals, study, videos, onProgress, pipelineId, startTime) {
  const results = [];
  
  // Sort proposals in dependency order: add → extend/fill → update
  const order = { add: 0, extend: 1, fill: 1, update: 2 };
  const sortedProposals = [...proposals].sort((a, b) => order[a.type] - order[b.type]);
  
  for (const proposal of sortedProposals) {
    if (!proposal.approved) {
      results.push({ proposalId: proposal.proposalId, status: 'skipped', reason: 'not approved' });
      continue;
    }
    
    try {
      const video = videos.find(v => v.videoEntryId === proposal.videoId);
      if (!video) {
        results.push({ proposalId: proposal.proposalId, status: 'failed', reason: 'video not found' });
        continue;
      }
      
      const sourceSection = video.sections?.find(s => s.title === proposal.videoSectionTitle);
      if (!sourceSection) {
        results.push({ proposalId: proposal.proposalId, status: 'failed', reason: 'source section not found' });
        continue;
      }
      
      const sourceChunks = await this.transcriptChunkRepo.getChunksInRange(
        video.videoEntryId,
        sourceSection.repStart,
        sourceSection.repEnd || sourceSection.repStart + 60
      );
      
      const studySections = this._parseMarkdownSections(study.content);
      const targetSection = studySections.find(s => s.title === proposal.studySectionTitle);
      
      const executionPrompt = this._buildExecutionPrompt(proposal, study, targetSection, sourceSection, sourceChunks, video);
      
      const { model, thinkingMode } = await resolveTaskCall('refine');
      const response = this.aiClient.generate(model, executionPrompt, { thinkingMode });
      const integratedContent = response.content;
      
      // Coherence check (different for add vs other types)
      let coherence;
      if (proposal.type === 'add') {
        coherence = this._checkAddCoherence(integratedContent, sourceChunks);
      } else {
        const originalText = targetSection?.text || '';
        coherence = this._checkCoherence(originalText, integratedContent);
      }
      
      if (coherence.suspicious) {
        results.push({
          proposalId: proposal.proposalId,
          status: 'suspicious',
          coherence,
          content: integratedContent,
          message: `Output suspicious: ${coherence.reason || 'check failed'}. Please review.`
        });
      } else {
        results.push({
          proposalId: proposal.proposalId,
          status: 'success',
          content: integratedContent,
          coherence
        });
      }
    } catch (error) {
      console.error(`[RefineStudyPipeline] Execution failed for proposal ${proposal.proposalId}:`, error);
      results.push({ proposalId: proposal.proposalId, status: 'failed', reason: error.message });
    }
  }
  
  return results;
}
```

### Step 4: Add `_checkCoherence` and `_checkAddCoherence`

```javascript
_checkCoherence(original, updated) {
  if (!original || !updated) {
    return { suspicious: false, lengthRatio: 1, retention: 1 };
  }
  
  const lengthRatio = updated.length / original.length;
  const originalWordSet = new Set(original.toLowerCase().match(/\b\w{5,}\b/g) || []);
  const updatedWordSet = new Set(updated.toLowerCase().match(/\b\w{5,}\b/g) || []);
  
  const retention = originalWordSet.size > 0
    ? [...originalWordSet].filter(w => updatedWordSet.has(w)).length / originalWordSet.size
    : 1;
  
  return {
    suspicious: lengthRatio < 0.5 || lengthRatio > 5.0 || retention < 0.4,
    lengthRatio,
    retention
  };
}

_checkAddCoherence(newSectionContent, sourceChunks) {
  if (newSectionContent.trim().split(" ").length < 30) return { suspicious: true, reason: "too_short" };
  if (!newSectionContent.trim().startsWith("#")) return { suspicious: true, reason: "missing_heading" };
  
  const sourceWords = new Set(sourceChunks.map(c => c.transcriptText).join(" ")
    .toLowerCase().match(/\b\w{5,}\b/g));
  const sectionWords = new Set(newSectionContent.toLowerCase().match(/\b\w{5,}\b/g));
  const overlap = sectionWords.size > 0
    ? [...sectionWords].filter(w => sourceWords.has(w)).length / sectionWords.size
    : 0;
  
  if (overlap < 0.15) return { suspicious: true, reason: "low_source_overlap" };
  return { suspicious: false };
}
```

---

## Legacy Code to Remove

None — new functionality.

---

## Parallel Actions

None — depends on Task 2.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/RefineStudyPipeline.test.js` | Execution generates integrated content |
| `tests/integration/RefineStudyPipeline.test.js` | Coherence check catches content loss |
| `tests/integration/RefineStudyPipeline.test.js` | Coherence check catches ballooning |
| `tests/integration/RefineStudyPipeline.test.js` | Skipped proposals (not approved) |
| `tests/integration/RefineStudyPipeline.test.js` | Missing video/section handling |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/RefineStudyPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: Approved proposals generate integrated content
4. Manual: Suspicious outputs flagged for review

---

## Checklist

- [ ] `_buildExecutionPrompt` creates type-specific prompt
- [ ] `_executeProposals` processes approved proposals independently
- [ ] Source chunks retrieved via `getChunksInRange`
- [ ] `_checkCoherence` catches content loss/ballooning
- [ ] Suspicious outputs flagged with status 'suspicious'
- [ ] Missing video/section handled gracefully
- [ ] New test: execution generates content
- [ ] New test: coherence check
- [ ] New test: skipped proposals
- [ ] `node --check services/pipelines/RefineStudyPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes for Subsequent Tasks

- **Task 4 (Study Update)**: Uses the execution results to update the study via `StudyRepository.update()`.

---

## Design Decisions

### Why independent LLM calls per proposal?

The brief's Open Question #4 asks: "Can approved proposals be batched into a single LLM call, or must they be independent?" Independent is safer for coherence — each proposal gets full context without competing with others. Batching risks the LLM conflating proposals.

### Why coherence check instead of trusting the LLM?

The brief specifies a heuristic coherence check (length ratio, vocabulary retention). This catches LLM failures (content loss, ballooning) without additional LLM calls. Suspicious outputs are flagged for user review rather than silently applied.
