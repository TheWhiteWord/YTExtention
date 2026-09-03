# Task 5: Update `/refine-study` to Consume Gap Proposals

> **Spec**: 017-advanced-ai-pipelines  
> **Depends on**: Task 4 (gaps pipeline rewritten)  
> **Purpose**: Update `/refine-study` to accept gap proposals as one of its input sources

---

## Goal

Update the `/refine-study` pipeline (`specs/017-advanced-ai-pipelines/brief-refine-study.md`) so it can consume proposals from `/gaps` in addition to user-selected videos.

## Current `/refine-study` Input

- User-selected study (by ID)
- User-selected videos (1-2)

## Proposed `/refine-study` Input

- User-selected study (by ID)
- User-selected videos (1-2) OR gap proposals from `/gaps`
- Or both

## Key Changes

### 1. Input Flexibility

```
/refine-study study-id [video1] [video2]           ← current
/refine-study study-id --gaps-from=/gaps-output    ← new (consumes gap proposals)
/refine-study study-id video1 --gaps-from=/gaps-output  ← new (both)
```

### 2. Proposal Unification

`/refine-study` already has a proposal model. Gap proposals must map to the same format:

| Gap Proposal Field | Refine-Study Proposal Field |
|-------------------|----------------------------|
| `gapId` | `proposalId` |
| `concept` | (part of rationale) |
| `studySectionTitle` | `studySectionTitle` |
| `sourceVideoId` | (used to fetch video) |
| `sourceSectionTitle` | `videoSectionTitle` |
| `sourceTimestamp` | `videoTimestamp` |
| `rationale` | `rationale` |
| `contentPreview` | `contentPreview` |
| `type` | `type` |

The `type` field may differ:
- Gap proposals are always some form of `fill` or `add`
- Refine-study also supports `extend` and `update`

Decision: Either restrict gap proposal types to a subset, or expand refine-study's type model.

### 3. Adjusted Workflow

```
User runs /gaps on a study
    │
    ▼
UI shows gap proposals
    │
    ▼
User selects proposals + optionally adds more videos
    │
    ▼
/refine-study executes with combined input
```

### 4. Adjustments Needed

1. **Brief update**: Remove any proposal types that gaps doesn't provide (or add gap-specific types)
2. **Brief update**: Add input mode that accepts gap proposal IDs instead of video IDs
3. **Brief update**: Clarify that proposals from gaps have pre-computed alignment (skip Phase 1 for those)
4. **Brief update**: If both gap proposals and user videos are provided, gap proposals use their pre-computed alignment while user videos go through Phase 1 alignment

## Output

- Updated `brief-refine-study.md` with gap proposal consumption
- Clear mapping between gap proposal format and refine-study proposal format
- Workflow that supports both input modes

---

## Notes

- This task is a **brief update**, not a rewrite — the core proposal model stays
- The key insight: `/gaps` does Phase 1 (alignment + proposal generation) for a specific use case, and `/refine-study` skips Phase 1 for those proposals (goes straight to execution)
- This avoids duplicate work and makes the two pipelines composable
