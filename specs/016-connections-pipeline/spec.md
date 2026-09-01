# Spec 016: Connections Pipeline Redesign
## Discovery → Persistence → Display

**Source:** Investigation of `ConnectionsPipeline.js`, `ConnectionDiscovery.js`, `KnowledgeConnectionRepository.js`, `DetailView.js`
**Branch:** `016`
**Status:** Design — pending implementation
**Goal:** Build a working connection finding system that persists results, uses embeddings as a cheap pre-filter, and surfaces rich metadata in the UI.

---

## Problem Statement

The "Find Connections" checkbox in the save form does nothing. The discovery engine works but produces transient results. The `KnowledgeConnectionRepository` is fully built but never written to. The UI reads from a deprecated embedded field (`videoEntry.connections`) that is always empty.

**Net effect:** A core "advanced AI" feature is non-functional.

---

## Current State Analysis

### What Works

| Component | Status |
|-----------|--------|
| `ConnectionDiscovery` engine (6 strategies) | ✅ Functional |
| `findEmbeddingSimilarityConnections()` (Strategy 6) | ✅ L1 dot-product, threshold 0.7 |
| `KnowledgeConnectionRepository` | ✅ Full CRUD + indexes |
| `ConnectionsPipeline.execute()` | ✅ Orchestrates 6 strategies in parallel |
| `EmbeddingStore` L1 embeddings | ✅ Available at save time |
| Test coverage | ✅ `ConnectionsPipeline.test.js` |

### What's Broken

| Issue | Impact |
|-------|--------|
| "Find Connections" checkbox does nothing | `PreviewDataTransformer` drops `findConnections`; `saveVideo()` never reads it |
| Discovery results never persisted | All 3 entry points return transient results |
| `KnowledgeConnectionRepository` never written to | Rich connection store unused |
| UI reads wrong data source | `DetailView` reads `video.connections` (always empty) instead of store |
| Schema mismatch | `KnowledgeConnectionRepository` validates `[topical, sequential, complementary, contrasting]` but discovery produces `[thematic-similarity, thematic-embedding, follows-from, leads-to, same-author, complementary, user-pattern]` |
| Legacy stub | `background.discoverConnections()` (line 1804) is basic tag/title matcher — dead code |

### Entry Points (all transient)

| Path | Entry | Persisted? |
|------|-------|------------|
| Chat/Agent exploration | `PipelineOrchestrator._executeExploration()` → `connectionDiscovery.discoverConnections()` | ❌ |
| Pipeline command `/connections` | `ConnectionsPipeline.execute()` | ❌ |
| Background stub (legacy) | `background.discoverConnections()` line 1804 | ❌ |

---

## Design Decisions

### D1: Cascade Discovery Architecture

Restructure `discoverConnections()` from "run all 6 strategies on all candidates" to:

```
Stage 1: L1 embedding similarity (cheap, O(n))
  └─ findEmbeddingSimilarityConnections() → candidate pairs above threshold

Stage 2: Expensive LLM strategies on CANDIDATES only
  ├─ findSequentialConnections(candidates)
  └─ findComplementaryConnections(candidates)

Stage 3: Cheap strategies on ALL candidates
  ├─ findThematicConnections(candidates)
  ├─ findAuthorConnections(candidates)
  └─ findUserPatternConnections(candidates)

Stage 4: Filter → Rank → Return
```

**Rationale:** Specialist recommendation. L1 dot-product is O(n) and uses vectors already computed at save time. Running LLM strategies on ~10-20 candidates instead of N candidates is the difference between feasible and O(n²) expensive.

**Threshold:** Default `0.7` (specialist suggestion), configurable via constructor option `embeddingSimilarityThreshold`. Spot-check against false-positive rate later.

### D2: Save-Time Incremental Persistence

When `findConnections` is checked at save time:

```
saveVideo()
  ├─ step 5: generate L1 + L2 embeddings
  ├─ step 6: videoRepo.create()
  └─ step 7: if findConnections → _runConnectionsDiscovery(videoId)
              ├─ invalidate old connections (delete where source=videoId OR target=videoId)
              ├─ run cascade discovery
              └─ persist to knowledgeConnections store
```

**Rationale:** Specialist recommendation. Compute once at save time, read from store on demand. Avoids O(n²) recomputation every time discovery runs.

### D3: Invalidation Rule

> When video A is saved/re-saved: delete all connections where `sourceVideoId = A OR targetVideoId = A`, then run discovery for A against all candidates.

**Why this is correct:**
- Re-embedding A's L1 vector is already computed (save-time)
- LLM strategies only run on candidates above 0.7 threshold (cascade)
- O(n) per re-save — cheap enough

**Triggers for invalidation:**
| Trigger | Source field changed | Strategies affected |
|---------|---------------------|---------------------|
| `saveVideo()` | summary, sections, tags | All 6 |
| `updateAIInsights()` (regenerate) | summary, sections, tags | thematic-embedding, thematic-similarity, sequential, complementary |
| `update()` (edit) | tags | thematic-similarity |

**Note:** 4 of 6 strategies go stale on regenerate/edit (not just thematic-embedding). Only `same-author` and `user-pattern` remain stable.

### D4: Schema Alignment

Expand `KnowledgeConnectionRepository.connectionType` enum to match discovery output:

```javascript
// OLD (broken):
['topical', 'sequential', 'complementary', 'contrasting']

// NEW (matches ConnectionDiscovery):
['thematic-similarity', 'thematic-embedding', 'follows-from', 'leads-to', 'same-author', 'complementary', 'user-pattern']
```

### D5: Deprecate `videoEntry.connections`

Per "remove legacy code" principle:
- Stop writing to embedded `connections` object
- Update UI to read from `knowledgeConnections` store
- Remove the field entirely from `VideoEntryRepository.create()`

### D6: Settings Design

```
Settings → Connections
├── [x] AI Discovery          ← global ON/OFF, replaces save-time checkbox
├── [↻] Refresh Connections   ← manual button, re-runs discovery for ALL videos
│                                (independent of AI Discovery setting —
│                                 works even if AI Discovery is OFF,
│                                 useful for model swap / bug fixes)
└── Status: 42 connections across 8 videos  ← live count
```

**Rationale:**
- AI Discovery ON → every save keeps network fresh (normal flow)
- AI Discovery OFF → no connections created/updated at save time
- Refresh button → on-demand full re-run regardless of settings
- No silent background re-runs → no surprise compute cost, full user control

**Later expansion (not now):**
- Stale badge per connection (when source/target summary hash changed)
- Auto re-run toggle (default OFF, for power users)

### D7: UI Design

Compact list with confidence badges. Invisible data layer via `data-*` attributes:

```html
<div class="detail-connection-item" 
     data-rationale="Same creator with related content"
     data-evidence='["Same channel: AI Channel","Topical similarity: 75%"]'
     data-strategy="same-author"
     data-similarity="0.85">
  📹 Neural Networks Part 1 <span class="confidence-badge">85%</span>
</div>
```

**Rationale:** Compact by default, expandable cards can read from DOM later without schema change.

---

## Implementation Phases

### Phase 1: Save-Time Discovery + Persistence
**Goal:** Checkbox works; discovery runs after embeddings; results persisted to `knowledgeConnections` store.

**Key files:**
- `background.js` — `saveVideo()` step 7, `_runConnectionsDiscovery()`
- `ConnectionDiscovery.js` — cascade restructuring
- `KnowledgeConnectionRepository.js` — schema alignment
- `PreviewDataTransformer.js` — pass `findConnections` through
- `SaveTab.js` — wire checkbox to payload

**Verification:** Save a video with checkbox → `knowledgeConnections` store populated.

### Phase 2: Cascade Architecture
**Goal:** L1 pre-filter → LLM on candidates only.

**Key files:**
- `ConnectionDiscovery.js` — `discoverConnections()` restructure

**Verification:** Discovery on 50-video library completes in <2s.

### Phase 3: New UI
**Goal:** `DetailView` reads from store, shows compact list + confidence badges.

**Key files:**
- `DetailView.js` — `renderConnectionsSection()` rewrite
- `KnowledgeConnectionRepository.js` — `getConnectionsForVideo()` used by UI

**Verification:** Detail view shows persisted connections with rationale on hover.

### Phase 4: Staleness + On-Demand
**Goal:** Invalidation hooks in regenerate/edit; chat/agent paths read from store.

**Key files:**
- `VideoEntryRepository.js` — `updateAIInsights()` and `update()` hooks
- `PipelineOrchestrator.js` — exploration reads from store
- `ConnectionsPipeline.js` — `/connections` reads from store

**Verification:** Regenerate summary → connections invalidated → re-discovered.

### Phase 5: Deprecate Legacy
**Goal:** Remove `videoEntry.connections`, remove `background.discoverConnections()` stub.

**Key files:**
- `VideoEntryRepository.js` — remove `connections` from `create()`
- `background.js` — remove `discoverConnections()` stub
- `DetailView.js` — remove old rendering path

**Verification:** No references to `videoEntry.connections` remain.

---

## Dependencies to Verify

1. **Section 2 (L1 embedding):** `videoEntry.embedding` must exist. After spec 015 Section 2, guaranteed for new videos.
2. **Section 4 (Content-hash):** Enables fine-grained staleness. After spec 015 Section 4, connections can detect staleness via hash mismatch.
3. **`SimilarityMatcher`:** Not used by embedding strategy (dot-product computed directly). No conflict.
4. **`discoverConnections()` callers:** `ConnectionsPipeline.execute()`, `PipelineOrchestrator._executeExploration()`, `background.discoverConnections()`. All need updating.

---

## Risks

| Risk | Mitigation |
|------|-----------|
| Discovery slow on large libraries | Cascade architecture (D1) + threshold tuning |
| LLM strategies expensive on candidates | Threshold 0.7 limits candidates to ~10-20 |
| Save-time discovery blocks UI | Async fire-and-forget in background |
| Schema migration for existing connections | Fresh start (store is empty) — no migration needed |

---

## Gates

1. **Code complete:** All phases implemented
2. **Tests updated:** `ConnectionsPipeline.test.js` covers persistence + cascade
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **No regressions:** Existing Jaccard/LLM connections still work
5. **Browser verified:** Save with checkbox → connections appear in detail view

---

## Notes for Subsequent Phases

- **Phase 2 (Cascade):** Threshold spot-check against false-positive rate (specialist recommendation). Run discovery on 5-10 videos, eyeball `thematic-embedding` results at 0.7.
- **Phase 4 (Staleness):** Content-hash from spec 015 Section 4 is the staleness signal. If hash matches, skip re-discovery.
- **Phase 5 (Deprecate):** Coordinate with any future `videoEntry.connections` references in tests.
