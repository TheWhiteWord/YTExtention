# Task 4: Study Update + Conflict Handling + Size Management + Rollback

> **Spec**: `specs/017-advanced-ai-pipelines/brief-refine-study.md`
> **Section**: Phase 2 — StudyRepository.update() Integration, Conflict Handling, Size Management, Rollback
> **Depends on**: Task 3 (proposal execution)
> **Blocks**: None — final task

---

## Goal

Integrate execution results into the existing study via `StudyRepository.update()`. Handle conflicts (factual supersession via strikethrough, perspective tension via additive subsections). Enforce size limits (soft warning at 50KB, hard reject at 100KB). Support rollback via `changeHistory`.

---

## Current State Analysis

### `StudyRepository.update()` Exists

`StudyRepository.update(studyId, updates)` already:
- Replaces fields (`content`, `sourceVideoIds`, `category`, `tags`, `metadata`)
- Regenerates embedding if content changed
- Appends to `changeHistory`
- Increments `version`

### What's Missing

- **Conflict handling**: Strikethrough for factual updates, additive subsections for perspective tension
- **Size management**: Soft warning at 50KB, hard reject at 100KB
- **Rollback**: Read previous `changeHistory` entry to undo

---

## Target State

### New `_integrateResults` Method

```javascript
async _integrateResults(studyId, executionResults, proposals, study) {
  // Check size limits
  const HARD_LIMIT = 100000; // 100KB
  const SOFT_LIMIT = 50000;  // 50KB
  
  if (study.content.length > HARD_LIMIT) {
    throw new Error(`Study exceeds hard limit (${study.content.length} > ${HARD_LIMIT} bytes). Create a linked new study instead.`);
  }
  
  const willAddBytes = executionResults
    .filter(r => r.status === 'success')
    .reduce((sum, r) => sum + (r.content?.length || 0), 0);
  
  if (study.content.length + willAddBytes > SOFT_LIMIT) {
    console.warn(`[RefineStudyPipeline] Study will exceed soft limit. Adding ~${willAddBytes} bytes.`);
  }
  
  // Build updated content
  let updatedContent = study.content;
  const newVideoIds = new Set(study.sourceVideoIds || []);
  
  for (const result of executionResults) {
    if (result.status !== 'success') continue;
    
    const proposal = proposals.find(p => p.proposalId === result.proposalId);
    if (!proposal) continue;
    
    // Add video to source list
    newVideoIds.add(proposal.videoId);
    
    // Apply integration based on type
    if (proposal.type === 'add') {
      // Append new section
      updatedContent += '\n\n' + result.content;
    } else {
      // Replace existing section
      updatedContent = this._replaceSection(updatedContent, proposal.studySectionTitle, result.content, proposal);
    }
  }
  
  // Update study
  const updatedStudy = await this.studyRepo.update(studyId, {
    content: updatedContent,
    sourceVideoIds: [...newVideoIds],
    metadata: {
      ...study.metadata,
      lastRefinedAt: Date.now(),
      lastRefinedWith: proposals.filter(p => p.approved).map(p => p.videoId)
    }
  });
  
  return updatedStudy;
}
```

### New `_replaceSection` Method (Conflict Handling)

```javascript
_replaceSection(content, sectionTitle, newContent, proposal) {
  const studySections = this._parseMarkdownSections(content);
  const targetIndex = studySections.findIndex(s => s.title === sectionTitle);
  
  if (targetIndex === -1) {
    // Section not found — append
    return content + '\n\n' + newContent;
  }
  
  const targetSection = studySections[targetIndex];
  
  if (proposal.type === 'update') {
    // Factual supersession: strikethrough original + new content
    const strikethrough = `~~${targetSection.text}~~`;
    const supersession = `*Updated: ${newContent}*`;
    studySections[targetIndex].text = `${strikethrough}\n\n${supersession}`;
  } else if (proposal.type === 'extend' || proposal.type === 'fill') {
    // Extend/fill: append new content to existing section
    studySections[targetIndex].text = `${targetSection.text}\n\n${newContent}`;
  } else {
    // Default: replace section text
    studySections[targetIndex].text = newContent;
  }
  
  // Reassemble content
  return studySections.map(s => `${'#'.repeat(s.level)} ${s.title}\n${s.text}`).join('\n\n');
}
```

### New `_rollback` Method

```javascript
async _rollback(studyId) {
  const study = await this.studyRepo.get(studyId);
  if (!study) throw new Error(`Study not found: ${studyId}`);
  
  // Get previous version from changeHistory
  if (study.changeHistory.length < 2) {
    throw new Error('No previous version to rollback to');
  }
  
  const previousEntry = study.changeHistory[study.changeHistory.length - 2];
  // Note: changeHistory stores contentLength, not full content.
  // For full rollback, we'd need to store content snapshots.
  // For v1, we can only rollback metadata (sourceVideoIds, tags).
  
  // Remove last changeHistory entry
  study.changeHistory.pop();
  study.version--;
  
  // Update with previous state
  return this.studyRepo.update(studyId, {
    sourceVideoIds: study.sourceVideoIds // would need to restore from history
  });
}
```

---

## Files to Touch

| File | Action |
|------|--------|
| `services/pipelines/RefineStudyPipeline.js` | Add `_integrateResults`, `_replaceSection`, `_rollback` |
| `tests/integration/RefineStudyPipeline.test.js` | Add integration tests |

---

## Step-by-Step Implementation

### Step 1: Add `_applyPatches` (Patch-Based Write-Back)

The brief now specifies a patch-based approach: treat `study.content` as immutable during Phase 2, accumulate patches, then apply them all at once. This is safer than in-place replacement.

```javascript
/**
 * Apply patches to study content.
 * Processes patches in reverse line order (bottom-up) so earlier line numbers remain valid.
 * @param {string} content - Original study content
 * @param<Array<{ type: string, sectionTitle?: string, content: string, startLine?: number }>>} patches
 * @returns {string} Updated content
 */
_applyPatches(content, patches) {
  const lines = content.split("\n");
  
  // Process in reverse line order to preserve line numbers
  const sortedPatches = [...patches].sort((a, b) => {
    const aLine = a.startLine ?? 0;
    const bLine = b.startLine ?? 0;
    return bLine - aLine;
  });
  
  for (const patch of sortedPatches) {
    if (patch.type === 'append') {
      lines.push(patch.content);
    } else if (patch.type === 'replace' && patch.sectionTitle) {
      // Find section by title
      const sectionStart = lines.findIndex((line) => 
        line.startsWith("## ") && line.replace("## ", "").trim() === patch.sectionTitle
      );
      if (sectionStart !== -1) {
        // Find end of section (next ## header or end of content)
        let sectionEnd = lines.length;
        for (let i = sectionStart + 1; i < lines.length; i++) {
          if (lines[i].startsWith("## ")) {
            sectionEnd = i;
            break;
          }
        }
        // Replace section lines
        lines.splice(sectionStart, sectionEnd - sectionStart, patch.content);
      }
    }
  }
  
  return lines.join("\n");
}
```

### Step 2: Add `_integrateResults` (Using Patch Accumulation)

```javascript
async _integrateResults(studyId, executionResults, proposals, study) {
  const HARD_LIMIT = 100000;
  const SOFT_LIMIT = 50000;

  if (study.content.length > HARD_LIMIT) {
    throw new Error(`Study exceeds hard limit (${study.content.length} > ${HARD_LIMIT} bytes). Create a linked new study instead.`);
  }

  const willAddBytes = executionResults
    .filter(r => r.status === 'success')
    .reduce((sum, r) => sum + (r.content?.length || 0), 0);

  if (study.content.length + willAddBytes > SOFT_LIMIT) {
    console.warn(`[RefineStudyPipeline] Study will exceed soft limit. Adding ~${willAddBytes} bytes.`);
  }

  // Accumulate patches instead of mutating content in-place
  const patches = [];
  const newVideoIds = new Set(study.sourceVideoIds || []);

  for (const result of executionResults) {
    if (result.status !== 'success') continue;

    const proposal = proposals.find(p => p.proposalId === result.proposalId);
    if (!proposal) continue;

    newVideoIds.add(proposal.videoId);

    if (proposal.type === 'add') {
      patches.push({ type: 'append', content: result.content });
    } else {
      patches.push({ type: 'replace', sectionTitle: proposal.studySectionTitle, content: result.content });
    }
  }

  // Apply all patches at once
  const updatedContent = this._applyPatches(study.content, patches);

  return this.studyRepo.update(studyId, {
    content: updatedContent,
    sourceVideoIds: [...newVideoIds],
    metadata: {
      ...study.metadata,
      lastRefinedAt: Date.now(),
      lastRefinedWith: proposals.filter(p => p.approved).map(p => p.videoId)
    }
  });
}
```

### Step 3: Add `_rollback`

```javascript
async _rollback(studyId) {
  const study = await this.studyRepo.get(studyId);
  if (!study) throw new Error(`Study not found: ${studyId}`);

  if (study.changeHistory.length < 2) {
    throw new Error('No previous version to rollback to');
  }

  // For v1, rollback removes the last changeHistory entry and decrements version.
  // Full content rollback requires storing content snapshots (future enhancement).
  study.changeHistory.pop();
  study.version--;

  return this.studyRepo.update(studyId, {
    metadata: study.metadata
  });
}
```

---

## Legacy Code to Remove

None — new functionality.

---

## Parallel Actions

None — depends on Task 3.

---

## Test Impact

### Tests to add:

| Test | What it covers |
|------|---------------|
| `tests/integration/RefineStudyPipeline.test.js` | Integration updates study content |
| `tests/integration/RefineStudyPipeline.test.js` | Strikethrough for `update` type |
| `tests/integration/RefineStudyPipeline.test.js` | Append for `extend`/`fill` types |
| `tests/integration/RefineStudyPipeline.test.js` | Hard limit rejection at 100KB |
| `tests/integration/RefineStudyPipeline.test.js` | Rollback decrements version |

### Tests to update:

None.

### Tests to remove:

None.

---

## Verification

1. `node --check services/pipelines/RefineStudyPipeline.js` — syntax OK
2. `timeout 180 npm run test` — all suites green
3. Manual: Approved proposals update study content
4. Manual: `update` type produces strikethrough
5. Manual: Large study (>100KB) rejected

---

## Checklist

- [ ] `_replaceSection` handles extend/fill/add/update types
- [ ] Strikethrough for factual supersession (`update` type)
- [ ] Append for extend/fill types
- [ ] `_integrateResults` updates study via `StudyRepository.update()`
- [ ] Hard limit (100KB) rejects refinement
- [ ] Soft limit (50KB) warns
- [ ] `_rollback` decrements version
- [ ] New test: content integration
- [ ] New test: strikethrough
- [ ] New test: size limits
- [ ] New test: rollback
- [ ] `node --check services/pipelines/RefineStudyPipeline.js` passes
- [ ] `timeout 180 npm run test` — all suites green

---

## Notes

This is the final task. After completion, the full `/refine-study` pipeline is operational:

| Phase | What It Does |
|-------|--------------|
| Phase 1: Analysis | Load study + videos, compute alignment, generate proposals |
| Phase 2: Execution | Execute approved proposals, coherence check, update study |

### LLM Call Budget

| Phase | Calls | Notes |
|-------|-------|-------|
| Phase 1: Proposal generation | 1-2 | One per new video |
| Phase 2: Execution | 1 per approved proposal | User controls via selection |
| **Minimum (1 video, 1 approved)** | **2** | |
| **Maximum (2 videos, 5 approved)** | **7** | All proposals approved |
| **Typical (2 videos, 2-3 approved)** | **4-5** | |

---

## Notes for Subsequent Tasks

This is the final task in the `/refine-study` task set. After completion, all aspects of `brief-refine-study.md` are implemented:

| Feature | Status |
|---------|--------|
| Phase 1: Semantic Alignment | ✅ Task 1 |
| Phase 1: Proposal Generation | ✅ Task 2 |
| Phase 2: Execution + Coherence Check | ✅ Task 3 |
| Phase 2: Study Update | ✅ Task 4 |
| Conflict Handling (strikethrough) | ✅ Task 4 |
| Size Management (soft/hard limits) | ✅ Task 4 |
| Rollback via changeHistory | ✅ Task 4 |

The `/refine-study` pipeline is now fully operational. For further improvements, see the open questions in the brief (Markdown section parsing robustness, proposal ID stability, caching section embeddings, batch execution).

---

## Design Decisions

### Why strikethrough for `update` type?

Per the brief: "Factual contradiction (`update` type): Preserve original as strikethrough with supersession marker." This makes updates transparent — the user can see what was changed and why. Never silently overwrite.

### Why additive subsections for perspective tension?

The brief says: "Perspective tension: Additive 'Perspectives' subsection rather than modifying existing content." When videos disagree (different perspectives rather than factual contradictions), adding a perspectives subsection preserves both viewpoints.

### Why rollback is limited in v1?

The brief says: "Snapshot current content. 'Undo last refinement' reads the previous `changeHistory` entry." But `changeHistory` currently stores `contentLength`, not full content snapshots. For v1, rollback decrements version and removes the last history entry. Full content rollback requires storing content snapshots, which is a future enhancement.
