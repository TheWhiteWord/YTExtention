# Task File: Phase 3 — New UI (Connections Section)

**Spec:** `specs/016-connections-pipeline/spec.md`
**Status:** Ready for implementation
**Goal:** `DetailView.renderConnectionsSection()` reads from `knowledgeConnections` store, shows compact list with confidence badges and invisible data layer.

---

## Deep Analysis

### Current UI Problem

`DetailView.renderConnectionsSection()` (lines 419-491) reads `video.connections` — the OLD embedded format:
```javascript
{
  relatedVideos: [],        // always empty
  similarityScores: {},     // always empty
  learningPath: {
    prerequisites: [],      // always empty
    nextSteps: []           // always empty
  }
}
```

This is initialized in `VideoEntryRepository.create()` (line 377-384) and never updated. Always shows "No connections discovered yet."

### Target UI

Read from `KnowledgeConnectionRepository.getConnectionsForVideo(videoId)` which returns:
```javascript
{
  asSource: [...],  // connections where video is source
  asTarget: [...],  // connections where video is target
  all: [...]        // combined
}
```

Each connection has:
```javascript
{
  connectionId,
  sourceVideoId,
  targetVideoId,
  connectionType,       // 'thematic-similarity', 'thematic-embedding', etc.
  similarityScore,      // 0-1
  relationship: { strength, direction, topicOverlap },
  analysis: { confidence, reasoning },
  discoveredAt
}
```

### Data Flow

```
DetailView.openVideoDetailView(videoId)
  → renderVideoDetailHTML(video)
    → renderConnectionsSection(videoId)  // CHANGE: pass videoId, not video.connections
      → sidePanel.knowledgeConnectionRepo.getConnectionsForVideo(videoId)
      → Group by connectionType
      → Render compact list with confidence badges
```

### Key Insight: `sidePanel` Has Repositories

`DetailView` accesses repositories via `this.sidePanel`:
- `this.sidePanel.categoryRepository` (line 179)
- `this.sidePanel.tagRepository` (line 214)

**Need to add:** `this.sidePanel.knowledgeConnectionRepo`

### Connection Type → Display Mapping

| connectionType | Display Group | Icon |
|----------------|---------------|------|
| `thematic-similarity` | Similar Themes | 🔗 |
| `thematic-embedding` | Similar Themes | 🔗 |
| `same-author` | Same Creator | 👤 |
| `follows-from` | Follow-ups | ➡️ |
| `leads-to` | Prerequisites | ⬅️ |
| `complementary` | Complementary | 💡 |
| `user-pattern` | Related Interest | 📅 |

### Invisible Data Layer

Each connection card carries `data-*` attributes for future expandable cards:

```html
<div class="detail-connection-item" 
     data-video-id="v1"
     data-rationale="Same creator with related content"
     data-evidence='["Same channel: AI Channel","Topical similarity: 75%"]'
     data-strategy="same-author"
     data-similarity="0.85"
     data-connection-id="abc-123">
  📹 Neural Networks Part 1 
  <span class="confidence-badge">85%</span>
</div>
```

### Confidence Badge Color

| Score | Color class |
|-------|-------------|
| ≥ 0.8 | `confidence-high` (green) |
| 0.6-0.8 | `confidence-medium` (yellow) |
| < 0.6 | `confidence-low` (red) |

### Click Handler (Existing)

`attachDetailViewHandlers()` (line 552-560) already handles clicks on `.detail-connection-item`:
```javascript
document.querySelectorAll('.detail-connection-item').forEach(item => {
  item.addEventListener('click', () => {
    const videoId = item.dataset.videoId;
    if (videoId) {
      this.openVideoDetailView(videoId);
    }
  });
});
```

**No change needed** — the click handler reads `data-video-id` which we preserve.

---

## Implementation Steps

### Step 1: Add `knowledgeConnectionRepo` to `sidePanel`
**File:** `sidepanel.js`

**Find where repositories are initialized (around line 891):**
```javascript
categoryRepository: new CategoryRepository(),
tagRepository: new TagRepository(),
```

**Add:**
```javascript
knowledgeConnectionRepo: new KnowledgeConnectionRepository(),
```

**Verify:** `this.sidePanel.knowledgeConnectionRepo` accessible in `DetailView`.

---

### Step 2: Update `renderConnectionsSection()` Signature
**File:** `sidepanel/DetailView.js` (line 419)

**Change from:**
```javascript
renderConnectionsSection(connections) {
```

**To:**
```javascript
async renderConnectionsSection(videoId) {
```

**Why async:** `getConnectionsForVideo()` is async (IndexedDB access).

---

### Step 3: Fetch Connections from Store
**File:** `sidepanel/DetailView.js` (inside `renderConnectionsSection`)

**Replace the entire body:**

```javascript
async renderConnectionsSection(videoId) {
  let html = `
    <div class="detail-section">
      <div class="detail-section-title">🔗 Knowledge Connections</div>
  `;

  // Fetch connections from store
  const connections = await this.sidePanel.knowledgeConnectionRepo.getConnectionsForVideo(videoId);
  const allConnections = connections.all || [];

  if (allConnections.length === 0) {
    html += '<div class="detail-empty">No connections discovered yet.</div>';
  } else {
    // Group by display category
    const groups = {
      'Similar Themes': [],
      'Same Creator': [],
      'Follow-ups': [],
      'Prerequisites': [],
      'Complementary': [],
      'Related Interest': []
    };

    for (const conn of allConnections) {
      const targetId = conn.sourceVideoId === videoId ? conn.targetVideoId : conn.sourceVideoId;
      const targetVideo = await this.sidePanel.videoRepo.findById(targetId);
      const title = targetVideo ? targetVideo.title : targetId;
      
      const item = {
        ...conn,
        title,
        targetId
      };

      switch (conn.connectionType) {
        case 'thematic-similarity':
        case 'thematic-embedding':
          groups['Similar Themes'].push(item);
          break;
        case 'same-author':
          groups['Same Creator'].push(item);
          break;
        case 'follows-from':
          groups['Follow-ups'].push(item);
          break;
        case 'leads-to':
          groups['Prerequisites'].push(item);
          break;
        case 'complementary':
          groups['Complementary'].push(item);
          break;
        case 'user-pattern':
          groups['Related Interest'].push(item);
          break;
        default:
          groups['Similar Themes'].push(item);
      }
    }

    // Render each group
    for (const [groupName, items] of Object.entries(groups)) {
      if (items.length === 0) continue;
      
      html += `
        <div style="margin-bottom: var(--yt-shelf-space-3);">
          <div class="detail-meta-label" style="margin-bottom: var(--yt-shelf-space-2);">${groupName} (${items.length})</div>
          <div class="detail-connections">
      `;
      
      for (const item of items.slice(0, 5)) {
        const confidence = Math.round((item.analysis?.confidence || item.similarityScore || 0) * 100);
        const badgeClass = confidence >= 80 ? 'confidence-high' : confidence >= 60 ? 'confidence-medium' : 'confidence-low';
        const evidence = JSON.stringify(item.analysis?.reasoning ? [item.analysis.reasoning] : []);
        
        html += `
          <div class="detail-connection-item" 
               data-video-id="${escapeHtml(item.targetId)}"
               data-rationale="${escapeHtml(item.analysis?.reasoning || '')}"
               data-evidence="${escapeHtml(evidence)}"
               data-strategy="${escapeHtml(item.connectionType)}"
               data-similarity="${(item.similarityScore || 0).toFixed(2)}"
               data-connection-id="${escapeHtml(item.connectionId)}">
            📹 ${escapeHtml(item.title)}
            <span class="confidence-badge ${badgeClass}">${confidence}%</span>
          </div>
        `;
      }
      
      html += '</div></div>';
    }
  }

  html += '</div>';
  return html;
}
```

---

### Step 4: Update Caller in `renderVideoDetailHTML()`
**File:** `sidepanel/DetailView.js` (line 269-272)

**Change from:**
```javascript
if (video.connections) {
  html += this.renderConnectionsSection(video.connections);
}
```

**To:**
```javascript
html += await this.renderConnectionsSection(video.videoEntryId || video.id);
```

**Why:** Pass videoId instead of the deprecated `connections` object. Always render the section (it handles empty state internally).

---

### Step 5: Add Confidence Badge CSS
**File:** `styles/sidepanel.css`

**Add after `.detail-empty` (after line 559):**

```css
/* Confidence badges for connection items */
.confidence-badge {
  display: inline-block;
  padding: 2px 6px;
  border-radius: var(--yt-shelf-radius-sm);
  font-size: 11px;
  font-weight: 600;
  margin-left: var(--yt-shelf-space-2);
}

.confidence-high {
  background: #dcfce7;
  color: #166534;
}

.confidence-medium {
  background: #fef9c3;
  color: #854d0e;
}

.confidence-low {
  background: #fee2e2;
  color: #991b1b;
}
```

---

### Step 6: Remove Old `connections` Check
**File:** `sidepanel/DetailView.js` (line 270)

**Remove:**
```javascript
if (video.connections) {
```

**Replace with direct call:**
```javascript
html += await this.renderConnectionsSection(video.videoEntryId || video.id);
```

**Why:** The old `video.connections` object is deprecated. Always render the section.

---

## Test Impact

### Tests That Must Be Updated

| Test File | Test | Change |
|-----------|------|--------|
| `tests/integration/e2e-save-validation.test.js` | `connections` structure validation (lines 408-419) | Remove — `connections` is deprecated |
| `tests/contract/ui-interfaces.test.js` | `connections` validation (lines 173-175) | Remove — `connections` is deprecated |

### Tests That Must Be Added

| Test File | Test | Verifies |
|-----------|------|----------|
| `tests/integration/ConnectionsPipeline.test.js` | "UI renders from store" | `renderConnectionsSection` produces HTML with connection items |
| `tests/integration/ConnectionsPipeline.test.js` | "Empty state" | Shows "No connections discovered yet." when store empty |

---

## Verification Checklist

After all changes:

- [ ] `sidePanel.knowledgeConnectionRepo` initialized
- [ ] `renderConnectionsSection(videoId)` is async
- [ ] Fetches from `knowledgeConnectionRepo.getConnectionsForVideo()`
- [ ] Groups by connectionType into display categories
- [ ] Shows confidence badges with color coding
- [ ] Invisible data layer via `data-*` attributes
- [ ] Click handler still works (preserves `data-video-id`)
- [ ] CSS for confidence badges added
- [ ] Old `video.connections` check removed
- [ ] Tests updated for new UI
- [ ] All tests pass: `timeout 180 npm run test`

---

## Dependencies to Verify

1. **Phase 1 complete:** `knowledgeConnections` store populated by save-time discovery
2. **Phase 2 complete:** Cascade architecture produces correct results
3. **`sidePanel.videoRepo`:** Used to fetch target video titles (already exists)

---

## Gates

1. **Code complete:** UI reads from store, renders compact list + badges
2. **Tests updated:** Old `connections` validation removed, new tests added
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **Browser verified:** Detail view shows connections with confidence badges

---

## Notes for Subsequent Phases

- **Phase 4 (Staleness):** When `updateAIInsights()` triggers re-discovery, the UI will automatically reflect new connections on next detail view open
- **Phase 5 (Deprecate):** Remove `connections` from `VideoEntryRepository.create()` — this phase already removes the UI dependency
- **Future expansion:** The `data-*` attributes enable expandable cards without DOM structure changes — just add a click handler that reads `data-rationale`, `data-evidence`, etc.

---

## Subtle Detail: `videoEntryId` vs `id`

`DetailView` receives `video` object that may have `videoEntryId` or `id` depending on the source. The existing code at line 140 already handles this:
```javascript
${escapeHtml(video.id || video.videoEntryId || 'N/A')}
```

Our `renderConnectionsSection` uses `video.videoEntryId || video.id` to match.
