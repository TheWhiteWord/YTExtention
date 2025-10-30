# Data Model: Mode-Based Pipeline Architecture

**Feature**: Mode-Based Pipeline Architecture  
**Date**: 2025-10-30  
**Version**: 1.0

---

## Overview

This data model describes the **in-memory** and **persisted** entities for the Mode-Based Pipeline Architecture. Note that **no IndexedDB schema changes** are required - existing v8 schema already supports all persistence needs. This document focuses on how new service layer entities map to existing stores.

---

## Entity Catalog

### 1. Mode (In-Memory Only)

Represents the current interaction paradigm selected by the user.

**Attributes**:
- `name`: String - "chat" | "agent"
- `ui`: Object - References to DOM elements specific to mode
- `lastUsed`: Timestamp - For persistence to localStorage

**Relationships**:
- User has one active Mode at a time
- Mode contains many available operations/commands

**State Transitions**:
```
CHAT ←→ AGENT (via toggle button)
  ↓       ↓
Save    Save to localStorage
```

**Validation Rules**:
- name must be "chat" or "agent"
- lastUsed timestamp must be valid Date
- ui references must exist in DOM

**Notes**:
- Not persisted to IndexedDB
- Saved to localStorage as `{ activeMode: "chat"|"agent", timestamp: ... }`
- Default: "chat" for new users

---

### 2. Pipeline (Transient Entity)

Represents an executing or completed structured analysis workflow.

**Attributes**:
- `id`: String (UUID) - Unique identifier for execution instance
- `type`: String - "analysis" | "comparison" | "connections" | "timeline" | "gaps"
- `depth`: String - "quick" | "standard" | "deep" (for analysis/comparison/gaps)
- `status`: String - "pending" | "running" | "completed" | "failed"
- `stages`: Array<PipelineStage> - Ordered list of pipeline stages
- `startTime`: Timestamp
- `endTime`: Timestamp | null
- `parameters`: Object - Input parameters (topic, videoIds, etc.)
- `result`: Object | null - Final output (study document)
- `error`: Object | null - Error details if failed

**Relationships**:
- Pipeline has many PipelineStages (composition)
- Pipeline produces one Study (if saved)
- Pipeline operates on multiple Videos (via parameters.videoIds)

**State Transitions**:
```
PENDING → RUNNING → COMPLETED
            ↓
          FAILED
```

**Validation Rules**:
- type must be one of 5 valid pipeline types
- depth only applicable for analysis/comparison/gaps types
- stages must be non-empty array
- status transitions must follow diagram
- endTime must be >= startTime

**Notes**:
- Not persisted to IndexedDB (transient execution state)
- Can be logged to toolExecutions store for analytics
- Result (if saved) becomes Study entity

---

### 3. PipelineStage (In-Memory Only)

Represents an individual step within a Pipeline execution.

**Attributes**:
- `id`: String - Unique identifier within pipeline
- `name`: String - Display name (e.g., "Broad Retrieval", "Synthesis")
- `status`: String - "pending" | "in-progress" | "completed" | "failed"
- `progress`: Number - 0-100 percentage (optional, for long stages)
- `details`: String - Human-readable status (e.g., "Found 10 videos (0.76 avg)")
- `startTime`: Timestamp | null
- `endTime`: Timestamp | null
- `error`: String | null

**Relationships**:
- PipelineStage belongs to one Pipeline
- PipelineStages execute sequentially or in parallel (depends on stage)

**State Transitions**:
```
PENDING → IN_PROGRESS → COMPLETED
              ↓
            FAILED
```

**Validation Rules**:
- status transitions must follow diagram
- progress must be 0-100 or null
- endTime must be >= startTime
- error only present if status === "failed"

**Notes**:
- Only exists during pipeline execution
- Drives progress tree UI updates
- Not persisted

---

### 4. Context (In-Memory Only)

Represents attached information for Chat Mode conversations.

**Attributes**:
- `items`: Array<ContextItem> - Attached videos or studies
- `timestamp`: Timestamp - When context was last modified

**ContextItem Attributes**:
- `type`: String - "video" | "study"
- `id`: String - videoId or studyId
- `title`: String - For display in context bar
- `summary`: String - Cached summary for LLM context
- `attachedAt`: Timestamp

**Relationships**:
- Context contains multiple Videos and/or Studies
- Context attached to Conversation (via message history)

**Validation Rules**:
- items must be non-empty array or []
- Each item must have valid type ("video" | "study")
- Each item.id must reference existing entity in IndexedDB

**Notes**:
- Ephemeral (cleared when user clicks "Clear Context")
- Can be saved as part of Study if conversation saved
- Maximum practical size: ~10 items (token limits)

---

### 5. Study (Persisted to IndexedDB `studies` store)

Represents a saved analysis or conversation document.

**Existing Schema** (no changes):
```javascript
{
  id: String (UUID),
  title: String,
  content: String (markdown),
  sources: Array<String> (videoIds),
  metadata: Object (flexible),
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```

**New Usage Patterns**:

**For Pipeline-Generated Studies**:
- `metadata.pipelineType`: "analysis" | "comparison" | "connections" | "timeline" | "gaps"
- `metadata.pipelineDepth`: "quick" | "standard" | "deep" (if applicable)
- `metadata.executionTime`: Number (milliseconds)
- `metadata.parameters`: Object (topic, videoIds, etc.)
- `metadata.chunks`: Number (chunk count)
- `metadata.themes`: Array<String> (for deep analysis)

**For Chat-Generated Studies**:
- `metadata.conversationType`: "chat"
- `metadata.messageCount`: Number
- `metadata.contextItems`: Array<{type, id, title}> (attached context)

**Relationships**:
- Study references multiple Videos via sources array
- Study searchable via ContextSelector
- Study can be attached to Chat Context

**Validation Rules** (existing):
- title required, non-empty
- content required, markdown format
- sources must be array of valid videoIds
- timestamps must be valid

**Notes**:
- Already supports flexible metadata - no schema change needed
- Both pipeline and chat studies use same store
- Searchable via EmbeddingStore (if embeddings generated)

---

### 6. Connection (Partially Persisted)

Represents a relationship between two videos discovered by ConnectionsPipeline.

**Existing Store**: `knowledgeConnections` (may already exist, check schema)

**Attributes** (if creating new or extending):
- `sourceVideoId`: String
- `targetVideoId`: String
- `type`: String - "prerequisite" | "follow-up" | "similar" | "same-author" | "complementary"
- `confidence`: Number (0-1)
- `reason`: String - Human-readable explanation
- `discoveredAt`: Timestamp
- `algorithm`: String - Which ConnectionDiscovery strategy found it

**Relationships**:
- Connection links two Videos
- Connection created by ConnectionsPipeline

**Validation Rules**:
- sourceVideoId !== targetVideoId (no self-connections)
- Both video IDs must exist in videoEntries store
- type must be one of 5 valid types
- confidence must be 0-1

**Notes**:
- ConnectionsPipeline always regenerates on-demand (not heavily cached)
- Could persist to avoid recomputation, but architecture doc emphasizes "0 LLM calls, pure computation"
- If persisted, needs invalidation strategy (when videos updated)

---

### 7. LearningPath (As Study with Special Format)

Represents an ordered sequence of videos for topic mastery (Timeline Pipeline output).

**Storage**: Uses `studies` store with specific metadata

**Format**:
- `metadata.pipelineType`: "timeline"
- `metadata.topic`: String
- `metadata.orderedVideos`: Array<{videoId, stage, reason}>
  - stage: "foundational" | "core" | "advanced"
  - reason: String (why this ordering)
- `metadata.dependencies`: Object (prerequisite graph as adjacency list)

**Content Structure** (markdown):
```markdown
# Learning Path: [Topic]

## How to Use This Path
[Instructions]

## Stage 1: Foundational (Start Here)
1. [Video Title] [Watch] [Summary]
   Why first: [Reason]

## Stage 2: Core Concepts
...

## Missing Links (Optional)
[Recommendations]
```

**Notes**:
- Reuses Study entity structure
- Specialized rendering in study viewer for learning paths
- Could add UI affordances (checkboxes for completion tracking) in future

---

### 8. KnowledgeGap (As Study with Special Format)

Represents analysis of missing knowledge in library (Gap Analysis Pipeline output).

**Storage**: Uses `studies` store with specific metadata

**Format**:
- `metadata.pipelineType`: "gaps"
- `metadata.domain`: String
- `metadata.wellCovered`: Array<String> (concept names)
- `metadata.partiallyCovered`: Array<{concept, suggestion}>
- `metadata.missing`: Array<{concept, priority}>

**Content Structure** (markdown):
```markdown
# Knowledge Gap Analysis: [Domain]

## Well Covered (60%)
✅ [Concept] (N videos)

## Partially Covered (30%)
⚠️ [Concept] (only N videos)
   Suggestion: [Recommendation]

## Missing Topics (10%)
❌ [Concept]
   Priority: High/Medium/Low

## Recommendations
1. [Action item]
```

**Notes**:
- Also reuses Study structure
- Percentage calculations stored in metadata for filtering/sorting
- Could drive "recommended videos" feature in future

---

## Entity Relationship Diagram

```
User (implicit, not modeled)
  ├─ selects → Mode (in-memory)
  │            ├─ "chat" → ChatPipeline
  │            │           ├─ uses → Context (in-memory)
  │            │           │         └─ references → Video | Study (IndexedDB)
  │            │           └─ saves → Study (IndexedDB)
  │            │
  │            └─ "agent" → Pipeline (transient)
  │                        ├─ contains → PipelineStage[] (in-memory)
  │                        ├─ operates on → Video[] (IndexedDB)
  │                        └─ produces → Study (IndexedDB)
  │                                     ├─ LearningPath (specialized)
  │                                     └─ KnowledgeGap (specialized)
  │
  └─ library → Video[] (IndexedDB)
               └─ relationships → Connection[] (computed/optional cache)
```

---

## Persistence Strategy

### IndexedDB Stores Used (All Existing - v8 Schema)

1. **`videoEntries`**: Source videos (unchanged)
2. **`transcriptChunks`**: Chunked transcripts with embeddings (unchanged)
3. **`studies`**: All study types (existing, new usage patterns)
4. **`knowledgeConnections`**: Optional cache for connections (may already exist)
5. **`toolExecutions`**: Optional pipeline execution logs for analytics (existing)

### localStorage Usage

```javascript
{
  "ytExtension.activeMode": "chat" | "agent",
  "ytExtension.modeSwitchedAt": timestamp
}
```

### In-Memory Only (Never Persisted)

- Mode (except preference to localStorage)
- Pipeline (execution state)
- PipelineStage (progress tracking)
- Context (chat conversation state)

---

## Migration Strategy

**No IndexedDB migrations needed** - existing schema supports all requirements.

**Code Migration**:
1. New services read from existing stores
2. Study writes use new metadata patterns (backward compatible)
3. Old studies without pipeline metadata still render correctly

**Backward Compatibility**:
- Studies without `metadata.pipelineType` → assumed legacy/manual
- Missing optional fields → graceful defaults (e.g., depth="standard")
- Old connection format (if exists) → readable by new code

---

## Validation & Constraints

### Cross-Entity Constraints

1. **Study sources validity**: All videoIds in `sources` array must exist in `videoEntries`
2. **Context item validity**: All item IDs must reference existing videos/studies
3. **Connection integrity**: Both video IDs must exist, no dangling references
4. **Pipeline parameter validity**: videoIds in parameters must exist

### Performance Constraints

1. **Context size**: Recommend max 10 items (token limit ~8K for qwen3:4B)
2. **Study search**: Index studies by title/content for fast retrieval
3. **Connection computation**: Cache results if library >100 videos (compute cost)
4. **Pipeline state**: Keep only current pipeline in memory, discard old

### Data Integrity Rules

1. **No orphaned studies**: If video deleted, studies referencing it should update sources array
2. **Timestamp consistency**: createdAt <= updatedAt for all entities
3. **Pipeline atomicity**: If pipeline fails mid-execution, no partial study created (unless user explicitly saves draft)

---

## Testing Considerations

### Entity Creation Tests

- Study with pipeline metadata validates correctly
- Context with video+study mix resolves IDs correctly
- Pipeline stage transitions follow state machine
- Connection type constraints enforced

### Cross-Entity Tests

- Study with invalid videoId in sources → validation error
- Context item with non-existent ID → filters out gracefully
- Pipeline producing study → study appears in search immediately

### Edge Cases

- Empty context (0 items) → valid, represents "no context attached"
- Pipeline with 0 sources (general knowledge query) → valid study with empty sources
- Study with 100+ sources → should work, but warn about display performance
- Connection with confidence = 0 → valid, represents "no relationship found"

---

## Future Extensions (Out of Scope)

1. **Study versioning**: Track study updates over time
2. **Connection strength decay**: Lower confidence over time if not revalidated
3. **Context history**: Save previous context configurations
4. **Pipeline templates**: Save/reuse pipeline configurations
5. **Collaborative studies**: Share studies with other users (requires sync service)

---

## Summary

This data model leverages the existing IndexedDB v8 schema without modifications, using flexible metadata patterns to support new pipeline-generated study types. In-memory entities (Mode, Pipeline, PipelineStage, Context) manage transient state during user interactions, while persistence focuses on the valuable outputs (Study, optional Connection cache). The design maintains constitutional alignment by avoiding complex migration logic and preserving the simple, local-first architecture.
