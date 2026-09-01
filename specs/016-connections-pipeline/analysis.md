# Connections Pipeline — Analysis & Context Brief
## Branch 016: Discovery → Persistence → Display

**Purpose:** Full context brief for future sessions. Preserves the investigation findings, corrected analysis, and design decisions made during the 016 design work.

---

## 1. Current Implementation (What Exists)

### 1.1 ConnectionDiscovery Engine

**File:** `services/ConnectionDiscovery.js` (462 lines)

Six discovery strategies, all functional:

| Strategy | Method | Type | Cost |
|----------|--------|------|------|
| 1. Thematic Similarity | `findThematicConnections()` | Jaccard on title keywords + entity overlap | Cheap |
| 2. Sequential Relationships | `findSequentialConnections()` | LLM-based prerequisite/follow-up detection | Expensive |
| 3. Author/Channel | `findAuthorConnections()` | Same-channel filtering + topical similarity | Cheap |
| 4. User Patterns | `findUserPatternConnections()` | Temporal proximity (saved within a week) | Cheap |
| 5. Complementary Content | `findComplementaryConnections()` | LLM-based gap analysis | Expensive |
| 6. Embedding Similarity | `findEmbeddingSimilarityConnections()` | L1 dot-product, threshold 0.7 | Cheap |

**Key details:**
- All strategies iterate through ALL candidates (O(n) per strategy)
- Strategies 2 and 5 (LLM-based) are expensive — they call the LLM for each candidate
- Strategy 6 uses `videoEntry.embedding` (L1) — already computed at save time
- `discoverConnections()` runs all 6 sequentially, filters by confidence > 0.6, ranks by confidence × strength

### 1.2 ConnectionsPipeline

**File:** `services/pipelines/ConnectionsPipeline.js` (240 lines)

Orchestrates discovery:
- Runs all 6 strategies in parallel via `Promise.all()`
- Filters by confidence > 0.6
- Groups by type: prerequisites, follow-ups, similar, same-author, complementary
- Formats markdown for display
- Returns `{ result: { connectionMap, content, metadata } }`

**Important:** Results are transient — returned to caller, never persisted.

### 1.3 KnowledgeConnectionRepository

**File:** `models/KnowledgeConnectionRepository.js` (656 lines)

Fully built but NEVER written to. Features:
- `create(input)` — validates source/target IDs, checks for duplicates, creates connection record
- `update(connectionId, updates)` — merge updates
- `findByVideoPair(sourceId, targetId)` — find existing connection
- `getConnectionsForVideo(videoId)` — get all connections where video is source OR target (uses indexes)
- `getConnectionsByStrength(strength)` — filter by strength level
- `getConnectionsByType(type)` — filter by type
- `getLearningPath(startVideoId, maxDepth)` — prerequisite → follow-up chain
- `getPrerequisiteChain()` / `getFollowUpChain()` — recursive chain traversal
- `search(filters)` — multi-filter search with sorting
- `delete(connectionId)` / `deleteConnectionsForVideo(videoId)` — cascade delete

**Schema:**
```javascript
{
  connectionId: UUID,
  sourceVideoId: string,
  targetVideoId: string,
  connectionType: enum, // see schema mismatch below
  similarityScore: number, // 0-1
  matchingStrategy: string,
  relationship: {
    strength: number,
    direction: 'bidirectional' | 'source_to_target',
    learningSequence: 'parallel' | 'prerequisite' | 'follow_up',
    topicOverlap: string[],
    conceptProgression: { sharedConcepts, advancedConcepts, prerequisiteConcepts }
  },
  userFeedback: { validated, rating, notes, lastReviewed },
  analysis: { confidence, reasoning, ollamaModel, promptVersion, alternativeConnections },
  discoveredAt: ISOString,
  lastAnalyzed: ISOString
}
```

**Indexes:** `bySource` (sourceVideoId), `byTarget` (targetVideoId), `byStrength` (relationship.strength), `byType` (connectionType)

### 1.4 Schema Mismatch (Critical)

`KnowledgeConnectionRepository.create()` validates:
```javascript
['topical', 'sequential', 'complementary', 'contrasting']
```

But `ConnectionDiscovery` produces:
```javascript
['thematic-similarity', 'thematic-embedding', 'follows-from', 'leads-to', 'same-author', 'complementary', 'user-pattern']
```

**Result:** Every connection attempt would throw a validation error. The store cannot accept what the engine produces.

### 1.5 Entry Points (All Transient)

| Path | File:Line | Persisted? |
|------|-----------|------------|
| Chat/Agent exploration | `PipelineOrchestrator.js:733` → `connectionDiscovery.discoverConnections()` | ❌ |
| Pipeline command `/connections` | `PipelineOrchestrator.js:1237` → `connectionsPipeline.execute()` | ❌ |
| Background stub (legacy) | `background.js:1804` → basic tag/title matching | ❌ |

### 1.6 UI Rendering

**File:** `sidepanel/DetailView.js` (lines 419-490)

`renderConnectionsSection(connections)` reads:
- `connections.relatedVideos` — array of video IDs
- `connections.learningPath.prerequisites` — array of video IDs
- `connections.learningPath.nextSteps` — array of video IDs

This is the OLD embedded format (`videoEntry.connections`). Initialized empty on video creation, never updated by discovery. Always shows "No connections discovered yet."

### 1.7 Save Flow (Where Checkbox Lives)

```
SaveTab.handlePreviewSave() (line 415)
  → reads saveAiConnections.checked
  → sets userInputs.findConnections = true
  → PreviewDataTransformer.transform() DROPS findConnections (not mapped)
  → background.js saveVideo() never sees it
  → checkbox does nothing
```

---

## 2. Staleness Analysis (Corrected)

### 2.1 What Changes and When

| Field | Changed by | Affects strategy |
|-------|-----------|-----------------|
| `summary` | regenerate | `thematic-embedding` (L1) |
| `sections[].text` | regenerate | `sequential`, `complementary` |
| `tags` | regenerate + edit | `thematic-similarity` |
| `suggestedCategory` | regenerate + edit | *(none directly)* |
| `embedding` (L1) | regenerate (derived from summary) | `thematic-embedding` |

### 2.2 Strategy Staleness

| Strategy | Stable? | Why |
|----------|---------|-----|
| `thematic-embedding` | ❌ Stale | L1 embedding changes if summary regenerated |
| `thematic-similarity` | ❌ Stale | Uses tags — tags change on regenerate/edit |
| `sequential` | ❌ Stale | Uses sections — sections can change on regenerate |
| `complementary` | ❌ Stale | Uses sections — sections can change on regenerate |
| `same-author` | ✅ Stable | channelTitle never changes |
| `user-pattern` | ✅ Stable | createdAt timestamp never changes |

**4 of 6 strategies go stale on regenerate/edit.** Only `same-author` and `user-pattern` remain stable.

### 2.3 Invalidation Triggers

```
Triggers for connection invalidation + re-discovery:
├── saveVideo()          → new entry or re-save
├── updateAIInsights()   → regenerate (summary/sections/tags may change)
└── update()             → edit (tags may change)
```

### 2.4 Invalidation Rule

> When video A is saved/re-saved: delete all connections where `sourceVideoId = A OR targetVideoId = A`, then run discovery for A against all candidates.

**Why this is correct:**
- Re-embedding A's L1 vector is already computed (save-time)
- LLM strategies only run on candidates above 0.7 threshold (cascade)
- O(n) per re-save — cheap enough

**Edge case — model swap:** All `thematic-embedding` connections across the entire library go stale. Handle with a global `_modelVersion` stamp on the discovery class; when it changes, flag all connections for background re-embed. Rare event, manual refresh covers it.

---

## 3. Embedding Architecture Context

From spec 015 (prerequisite for this work):

- **L1:** `videoEntry.embedding` — summary, generated at save time
- **L2:** `sections[i].embedding` — generated at save time
- **L3:** `transcriptChunks[i].embedding` — lazy, on-demand for deep analysis
- All same model, same 768-dim space
- `findEmbeddingSimilarityConnections()` already exists (Strategy 6) — computes L1 dot product, returns `thematic-embedding` connections above threshold 0.7

---

## 4. Design Decisions Made

### D1: Cascade Discovery Architecture
- L1 embedding similarity as cheap pre-filter (O(n))
- Expensive LLM strategies (sequential, complementary) run ONLY on candidates above threshold
- Cheap strategies (thematic, author, user-pattern) run on all candidates
- Threshold: 0.7 default, configurable via constructor

### D2: Save-Time Incremental Persistence
- Discovery runs after embeddings at save time
- Results persisted to `knowledgeConnections` store
- Checkbox triggers the flow

### D3: Invalidation Rule
- Delete all connections where source=videoId OR target=videoId
- Re-run discovery for videoId against all candidates
- O(n) per re-save

### D4: Schema Alignment
- Expand `KnowledgeConnectionRepository.connectionType` enum to match discovery output
- New enum: `['thematic-similarity', 'thematic-embedding', 'follows-from', 'leads-to', 'same-author', 'complementary', 'user-pattern']`

### D5: Deprecate `videoEntry.connections`
- Stop writing to embedded `connections` object
- Update UI to read from `knowledgeConnections` store
- Remove the field entirely

### D6: Settings Design
```
Settings → Connections
├── [x] AI Discovery          ← global ON/OFF, replaces save-time checkbox
├── [↻] Refresh Connections   ← manual button, re-runs discovery for ALL videos
└── Status: 42 connections across 8 videos  ← live count
```

### D7: UI Design
- Compact list with confidence badges
- Invisible data layer via `data-*` attributes (rationale, evidence, strategy, similarity)
- Future expandable cards can read from DOM without schema change

---

## 5. Implementation Phases

| Phase | Goal | Key Files |
|-------|------|-----------|
| **P1: Save-time discovery + persistence** | Checkbox works; discovery runs after embeddings; results persisted | `background.js`, `ConnectionDiscovery.js`, `KnowledgeConnectionRepository.js`, `PreviewDataTransformer.js`, `SaveTab.js` |
| **P2: Cascade architecture** | L1 pre-filter → LLM on candidates only | `ConnectionDiscovery.js` |
| **P3: New UI** | `DetailView` reads from store, shows compact list + confidence badges | `DetailView.js`, `KnowledgeConnectionRepository.js` |
| **P4: Staleness + on-demand** | Invalidation hooks in regenerate/edit; chat/agent paths read from store | `VideoEntryRepository.js`, `PipelineOrchestrator.js`, `ConnectionsPipeline.js` |
| **P5: Deprecate legacy** | Remove `videoEntry.connections`, remove `background.discoverConnections()` stub | `VideoEntryRepository.js`, `background.js`, `DetailView.js` |

---

## 6. Key File Reference

| File | Role | Lines |
|------|------|-------|
| `services/ConnectionDiscovery.js` | Discovery engine (6 strategies) | 462 |
| `services/pipelines/ConnectionsPipeline.js` | Orchestrator (parallel strategies) | 240 |
| `models/KnowledgeConnectionRepository.js` | Persistence layer (unused) | 656 |
| `models/VideoEntryRepository.js` | Video CRUD + schema | 1125 |
| `services/PipelineOrchestrator.js` | Chat/Agent entry point | 1442 |
| `background.js` | Save flow + legacy stub | 2524 |
| `sidepanel/DetailView.js` | UI rendering (old format) | 642 |
| `sidepanel/SaveTab.js` | Save form + checkbox | 806 |
| `lib/PreviewDataTransformer.js` | Data transformation (drops findConnections) | 254 |
| `services/EmbeddingStore.js` | Embedding search (L1/L2/L3) | 790 |
| `algorithms/SimilarityMatcher.js` | Similarity algorithms | 563 |

---

## 7. Specialist Recommendations (from spec 015 Brief_specialist.md)

> **#6 Cross-video connections:** You already compute an L1 embedding for every video, so pairwise L1-to-L1 similarity is just dot products on vectors you already have — no new embedding generation. Use it as a cheap pre-filter before the expensive Jaccard/LLM analysis (same cascade pattern you already use in Analysis Mode), so the LLM-based sequential/complementarity checks only run on pairs that clear a similarity threshold. I'd compute this incrementally — when a video is added, compare it against existing videos once and store the results as a `thematic-embedding` connection type alongside your existing Jaccard/LLM types — rather than recomputing the full O(n²) pass every time Connections Discovery runs.

> **#5 Staleness:** Give each embeddable unit (small stored hash of the exact text that produced its embedding, plus the model identifier you're already tracking (`_resolvedModel`/`_resolvedDimensions`). On any regeneration: Summary changes → hash mismatch on `aiInsights.summary` → regenerate L1 only. A section's text changes → hash mismatch on *that section* → regenerate *that section's* L2 embedding only, not the whole video's sections.

> **Spot-check:** Pull the pairs your L1-similarity pre-filter surfaces at 0.7 against maybe 20-30 examples and eyeball false-positive rate before wiring it in as the production cutoff.

---

## 8. Open Questions / Future Considerations

1. **Threshold tuning:** Default 0.7 — spot-check against false-positive rate later
2. **Invalidate scope:** When video A re-saved, invalidate all connections where A is source or target (not just A as source)
3. **Model swap:** Global `_modelVersion` stamp; when changed, flag all connections for background re-embed
4. **Auto re-run:** Not in Phase 1 — manual refresh button covers edge cases (model swap, bug fixes)
5. **UI expansion:** Compact list first; expandable cards later via `data-*` attributes
6. **Studies:** Not embedded (specialist D7) — connections to studies not in scope
