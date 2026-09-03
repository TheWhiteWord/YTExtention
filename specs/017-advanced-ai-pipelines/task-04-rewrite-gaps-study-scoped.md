# Task 4: Rewrite `/gaps` as Study-Scoped Gap Finder

> **Spec**: 017-advanced-ai-pipelines  
> **Depends on**: Task 3 (connections pipeline removed)  
> **Purpose**: Rescope `/gaps` from library-wide standalone to study-scoped gap finder that outputs proposals consumable by `/refine-study`

---

## Goal

Rewrite the `/gaps` pipeline so it:
1. Takes an existing study as input (not just a domain)
2. Finds gaps **relative to that study's content** (not library-wide)
3. Outputs proposals in a format consumable by `/refine-study`

This makes `/gaps` the "discovery half" of `/refine-study` — it finds what's missing and proposes sources.

## Current vs. Proposed

| Aspect | Current `/gaps` | Proposed `/gaps` |
|--------|-----------------|------------------|
| Input | Domain string | Existing study ID |
| Scope | Library-wide | Study-scoped |
| Output | Markdown report | Proposal objects (consumable by `/refine-study`) |
| Standalone? | Yes | Optional (can feed `/refine-study`) |

## New Pipeline Design

```
Input: studyId (+ optional domain override)

Phase 1 — Analysis:
  Load study content + source videos
      │
      ▼
  Extract study's key concepts (from content)
      │
      ▼
  Find library videos that cover concepts NOT in study
      │
      ▼
  Generate gap proposals (type, concept, source video, rationale)
      │
      ▼
  [UI: user selects/deselects proposals]

Output: Selected proposals → feed to /refine-study
```

## Key Changes from Current Brief

1. **Input**: Study ID instead of domain string
2. **Concept extraction**: From study content (not from library videos)
3. **Gap detection**: Compare study concepts against library videos (not against LLM-imagined curriculum)
4. **Output format**: Proposal objects (not Markdown report)
5. **Integration**: Proposals feed `/refine-study` pipeline

## Output Format (Consumable by `/refine-study`)

```javascript
{
  gaps: [
    {
      gapId: "g1",
      concept: "attention mechanisms",
      studySectionTitle: "Sequence Modeling",  // where it belongs
      sourceVideoId: "videoEntryId",
      sourceSectionTitle: "Attention Is All You Need",
      sourceTimestamp: 142,
      rationale: "Study mentions sequence modeling but doesn't cover attention",
      contentPreview: "..."  // draft integration content
    }
  ]
}
```

This matches `/refine-study`'s proposal format — gaps become proposals for integration.

## What to Keep from Current Brief

- Embedding-based concept matching (Optimization A)
- Embedding-based concept dedup/clustering (Optimization B)
- Tag taxonomy cross-reference (Optimization E)
- Near-match reclassification (Optimization F)
- YouTube search links for genuinely missing topics (Optimization G)

## What to Change

- Remove: Concept hierarchy (Optimization D) — too complex for v1, can be added later
- Remove: Structured curriculum elicitation (Optimization C) — replaced by study content as reference
- Add: Study content parsing (extract concepts from Markdown)
- Add: Study-to-library comparison (find what's missing)

## Output

- Updated `brief-gaps.md` reflecting the new scope
- Proposal output format matching `/refine-study`
- Clear integration path: `/gaps` → `/refine-study`

---

## Notes

- The current `/gaps` brief (`specs/017-advanced-ai-pipelines/brief-gaps.md`) becomes obsolete
- This task is a **rewrite**, not an incremental update
- The new `/gaps` is smaller and more focused than the current one
- It can still work standalone (show gap report) but its primary purpose is feeding `/refine-study`
