# Brief: `/timeline` Command

> **Spec**: 017-advanced-ai-pipelines  
> **Command**: `/timeline [topic]`  
> **Pipeline**: `services/pipelines/TimelinePipeline.js`  
> **Entry point**: `PipelineOrchestrator.executeAgent()` → `TimelinePipeline.execute(topic)`  
> **Last verified**: 2026-09-02

---

## What It Does

Generates a staged learning path (foundational → core → advanced) for a topic,
with prerequisite tracking and video ordering.

### User-Visible Behavior

1. User types `/timeline "machine learning"`.
2. Progress tree: Semantic Retrieval → Structure Detection → Path Generation → LLM Refinement → Format Study.
3. Renders a Markdown learning path with 3 stages.
4. "Save as Study" or "Clear".

---

## How It Works Right Now

### Stage Flow

```
Semantic Retrieval → Structure Detection → Path Generation → LLM Refinement (stub) → Format Study
```

#### Semantic Retrieval
- `EmbeddingStore.searchSummaries(topic, 20)` → filter score > 0.7.
- Hydrate videos.

#### Structure Detection
- For each video pair (O(N²), N ≤ 20), find sequential connections via `ConnectionDiscovery.findSequentialConnections()`.
- Build a directed graph of `leads-to` / `follows-from` edges.

#### Path Generation
- Topological sort on the dependency graph.
- Divide into 3 stages: foundational (first 30%), core (next 40%), advanced (remainder).
- For each video, find its prerequisites (incoming edges).

#### LLM Refinement
- **Currently a no-op stub**. The `aiClient` is available but no LLM call is made.
- The code has a placeholder for "review this learning path" but does nothing.

#### Format Study
- Markdown with 3 stages, each video showing title, channel, prerequisites, YouTube link.

### Data Flow

```
Topic string
    │
    ▼
EmbeddingStore.searchSummaries(topic, 20) → filter score > 0.7
    │
    ▼
For each video pair:
  ConnectionDiscovery.findSequentialConnections() → edges
    │
    ▼
Topological sort → ordered sequence
    │
    ▼
Split: 30% foundational, 40% core, 30% advanced
    │
    ▼
Format Markdown
```

### Error Conditions

None specifically — returns empty result if no videos match.

---

## Available Data (What the Pipeline Can Use)

### Already-Embedded
- L1 summary embeddings (used for topic search).

### Retrieved On-Demand
- Video metadata (title, channelTitle).
- Sequential connections from `ConnectionDiscovery`.

### NOT Currently Used
- **L2 section embeddings**: Could build a finer-grained path (section-level progression).
- **L3 chunk embeddings**: Could identify specific concepts to learn.
- **Video difficulty**: No difficulty metadata exists. Could infer from duration, view count, or LLM.
- **User watch status**: Could skip already-watched videos or mark progress.
- **Prerequisite accuracy**: The topological sort assumes the sequential connections are correct. No validation.
- **Learning goals**: No way to specify "I want to learn X for interviews" vs "for research".

---

## Current Inefficiencies (Optimization Targets)

1. **LLM Refinement is a no-op**: The most valuable step (LLM reviewing and optimizing the path) is unimplemented. This is the biggest gap.

2. **O(N²) sequential discovery**: For each video pair, a separate `findSequentialConnections()` call. With 20 videos, that's 400 calls. The current implementation runs them serially in a for-loop — very slow.

3. **Fixed 3-stage split**: The 30/40/30 split is arbitrary. A topic with 2 videos gets 1/1/0; a topic with 100 videos gets 30/40/30.

4. **No difficulty model**: All videos are treated equally. A 10-minute overview and a 2-hour deep dive are sorted purely by dependency, not by complexity.

5. **No cycle handling for real**: Cycles are detected but handled by appending remaining nodes arbitrarily. No feedback to the user about cyclic dependencies.

6. **No alternative paths**: Only one path is generated. No "if you already know X, skip to Y" branching.

7. **No progress tracking**: The user can't mark videos as "completed" in the path.

8. **Sequential connections are video-level, not concept-level**: The path orders whole videos, not concepts within videos.

---

## Constraints

- **N ≤ 20**: Hard-coded limit in `_semanticRetrieval` (topK=20).
- **Score threshold**: Hard-coded at 0.7.
- **Topological sort**: Requires a DAG. Cycles break the sort.
- **No external videos**: Path is limited to the user's library.

---

## Questions for the Specialist

1. Should we implement the LLM Refinement stage? What would the LLM do (reorder, add explanations, estimate time)?
2. Can we batch the O(N²) sequential discovery into fewer calls?
3. Should we introduce a difficulty model (video length, LLM-estimated complexity)?
4. Can we build a concept-level path (sections/chunks) instead of just video-level?
5. Should we support branching paths ("if you know X, skip to Y")?
6. Can we integrate with user watch status to show progress?
7. Should we allow the user to specify a goal (e.g., "for interviews", "for research")?
