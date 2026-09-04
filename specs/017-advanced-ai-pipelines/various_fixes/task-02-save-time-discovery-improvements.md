# Task 2: Move Discovery Optimizations to Save-Time

> **Spec**: 017-advanced-ai-pipelines  
> **Depends on**: Task 1 (completed — DO NOT SEED)  
> **Purpose**: Improve `ConnectionDiscovery.js` so save-time connections are higher quality and include concept bridges. Benefits DetailView (connection map in video detail panel).

---

## Goal

Apply discovery optimizations to `ConnectionDiscovery.js` (save-time) rather than to a pipeline. These improvements benefit DetailView which reads from `knowledgeConnections` store.

## What to Implement

### A. Thematic Strategy Scoping

**Where**: `ConnectionDiscovery.js` — strategy routing in `discoverConnections()`  
**What**: Run thematic on medium-similarity band (0.50–0.70) instead of all candidates. Sequential and complementary on high-similarity (≥0.70).  
**Why**: Fewer LLM calls, better-targeted thematic connections.

### B. L2 Section Connections (Concept Bridges)

**Where**: `ConnectionDiscovery.js` — new strategy or extension of embedding similarity  
**What**: After L1 embedding similarity, compare L2 section embeddings for videos that scored below threshold at L1. Produce new connection type: `concept_bridge` with section titles + timestamps.  
**Why**: Catches concept-level connections L1 misses. Uses existing L2 embeddings (zero LLM cost).

### C. UI Enhancement for Concept Bridges

**Where**: `DetailView.js` — `renderConnectionsSection()`  
**What**: Expandable card UI showing concept bridge details in confirmed format.

#### Confirmed Display Format

For a concept_bridge connection on Video A's detail view:

```
"Backprop Derivation" (04:32) → "Intuition First" (12:15)
Shared: gradient, optimization
[▶ Watch at 12:15]
```

| Element | Meaning |
|---------|---------|
| `"Backprop Derivation" (04:32)` | Source section — current video A (the one being viewed) |
| `"Intuition First" (12:15)` | Target section — other video B |
| `→` | Points from source to target |
| `Shared: gradient, optimization` | Rationale/evidence |
| `[▶ Watch at 12:15]` | Deep-link to **target video B** at 12:15 |

#### Expandable Card Behavior

- Click card header → expand/collapse detail
- Default: collapsed (shows only chips + confidence)
- Expanded: shows concept bridge details per connection
- Multiple concept bridges: all shown in expanded area

#### New Chip Label

```javascript
const typeLabels = {
  'thematic-similarity': 'Similar Themes',
  'thematic-embedding': 'Content Match',
  'same-author': 'Same Creator',
  'follows-from': 'Sequel',
  'leads-to': 'Prequel',
  'complementary': 'Pairs Well',
  'concept_bridge': 'Concept Bridge'      // ← new
};
```

#### Timestamp Format Helper

```javascript
function formatTimestamp(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
// 272 → "04:32"
// 735 → "12:15"
```

#### Deep-Link URL

```
https://youtube.com/watch?v={targetVideo.youtubeId}?t={targetRepStart}
```

#### Data Fields Needed (in `knowledgeConnections` store)

```javascript
{
  connectionType: 'concept_bridge',
  confidence: 0.82,
  sourceSectionTitle: 'Backprop Derivation',    // section in source video
  targetSectionTitle: 'Intuition First',        // section in target video
  sourceRepStart: 272,                          // timestamp in source video
  targetRepStart: 735,                          // timestamp in target video
  rationale: 'Shared: gradient, optimization',  // evidence description
  metadata: {
    discoveryStrategy: 'concept-bridge',
    similarityScore: 0.82
  }
}
```

#### Rendering Logic (in `renderConnectionsSection`)

```javascript
// For each connection in entry.connections
if (conn.connectionType === 'concept_bridge') {
  const sourceTime = formatTimestamp(conn.sourceRepStart);
  const targetTime = formatTimestamp(conn.targetRepStart);
  const targetUrl = `${targetVideo.canonicalUrl}?t=${conn.targetRepStart}`;
  
  return `
    <div class="connection-detail-block">
      <div class="connection-detail-line">
        "${conn.sourceSectionTitle}" (${sourceTime}) → "${conn.targetSectionTitle}" (${targetTime})
      </div>
      <div class="connection-detail-evidence">
        ${conn.rationale || conn.evidence?.join(', ') || ''}
      </div>
      <a href="${targetUrl}" class="connection-deep-link" target="_blank">
        ▶ Watch at ${targetTime}
      </a>
    </div>
  `;
}
```

---

## Output

- [x] `ConnectionDiscovery.js` updated with strategy scoping and L2 section connections
- [x] `knowledgeConnections` store now contains richer connection data (including `concept_bridge` type)
- [x] `DetailView.js` updated with expandable cards + concept bridge rendering
- [x] CSS for expandable card animation

---

## Implementation Summary

### Files Modified

1. **`services/ConnectionDiscovery.js`** — Core logic
   - Added L1 similarity band routing constants (`L1_HIGH_THRESHOLD`, `L1_MEDIUM_MIN`, `L1_MEDIUM_MAX`, `L2_CONCEPT_BRIDGE_THRESHOLD`)
   - Modified `findEmbeddingSimilarityConnections()` to return `{connections, candidateScores}` — scores used for banded routing
   - Modified `discoverConnections()` to compute high/medium/low similarity bands
   - Thematic now runs on medium band (0.50–0.70) instead of all candidates
   - Sequential/complementary run on high band (≥0.70) instead of all embedding-filtered candidates
   - Author continues to run on all candidates (cheap, string-based)
   - Added `findConceptBridgeConnections()` — L2 section embedding comparison on low-similarity band

2. **`models/KnowledgeConnectionRepository.js`** — Persistence
   - Added `concept_bridge` to valid connection types
   - Added `sourceSectionTitle`, `targetSectionTitle`, `sourceRepStart`, `targetRepStart` fields
   - Added `metadata` field for extended discovery strategy info

3. **`services/pipelines/ConnectionsPipeline.js`** — Pipeline fix
   - Updated `execute()` to handle new return type from `findEmbeddingSimilarityConnections()` (`{connections, candidateScores}`)

4. **`background.js`** — Save-time integration
   - Updated `_runConnectionsDiscovery()` to pass through `concept_bridge` fields when persisting

5. **`sidepanel/DetailView.js`** — UI rendering
   - Added `concept_bridge` chip label
   - Added `formatTimestamp()` helper
   - Separated regular connections from concept_bridge connections for display
   - Added expandable card HTML with toggle button
   - Added click handler for concept bridge expand/collapse (stopPropagation to prevent opening target video)

6. **`styles/sidepanel.css`** — Visual styles
   - Added `.concept-bridge-expandable`, `.concept-bridge-toggle`, `.concept-bridge-details`
   - Added `.connection-detail-block`, `.connection-detail-line`, `.connection-detail-evidence`, `.connection-deep-link`
   - Added `[hidden]` rule for expandable card collapse

---

## Notes

- These changes are **additive** — existing connection types still work
- The `/connections` pipeline (Task 3) will be removed, so these optimizations MUST live in save-time
- Task 1 decided NOT to seed `/analyze` — these improvements benefit DetailView only
- The § symbol is NOT used in the display format (per user confirmation)
- LLM call count stays at 3 but each call operates on a better-filtered candidate list
- Concept bridges use existing L2 section embeddings — zero additional LLM cost
- Deep-link uses YouTube ID (`youtubeId`) for the target video URL
