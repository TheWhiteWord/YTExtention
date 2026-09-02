# Task File: Phase 5 — Deprecate Legacy

**Spec:** `specs/016-connections-pipeline/spec.md`
**Status:** Ready for implementation
**Goal:** Remove the legacy `videoEntry.connections` embedded object, the basic `discoverConnections()` stub, and the now-redundant `findConnections` checkbox.

---

## Deep Analysis

### What's Legacy

| Legacy Component | Location | Status |
|-----------------|----------|--------|
| `videoEntry.connections` embedded object | `VideoEntryRepository.create()` line 377-384 | Initialized empty, never updated, UI no longer reads it |
| `background.discoverConnections()` | `background.js` line 1804-1848 | Basic tag/title matcher — dead code, superseded by `ConnectionDiscovery` engine |
| `findConnections` checkbox | `SaveTab.js` + `sidepanel.html` | Redundant — Phase 4 settings toggle (`aiDiscovery`) replaces it |
| `PreviewModal._populateConnections()` | `PreviewModal.js` line 1344-1368 | Reads old `connections.relatedVideos` format — dead code |
| `saveAiConnections` element | `sidepanel.js` line 105 | References the checkbox being removed |

### What Replaces It

| Legacy | Replacement |
|--------|-------------|
| `videoEntry.connections` embedded object | `knowledgeConnections` store (via `KnowledgeConnectionRepository`) |
| `background.discoverConnections()` | `ConnectionDiscovery.discoverConnections()` (6 strategies + cascade) |
| `findConnections` checkbox | `aiDiscovery` setting (Phase 4) |
| `PreviewModal._populateConnections()` | Not needed — preview doesn't show connections |

### Migration Safety

**No data migration needed.** The `videoEntry.connections` object is always empty (never populated by any working code). The `knowledgeConnections` store starts fresh. Existing users have no connections data to preserve.

---

## Implementation Steps

### Step 1: Remove `connections` from `VideoEntryRepository.create()`
**File:** `models/VideoEntryRepository.js` (lines 377-384)

**Remove:**
```javascript
connections: {
  relatedVideos: input.connections?.relatedVideos || [],
  similarityScores: input.connections?.similarityScores || {},
  learningPath: {
    prerequisites: input.connections?.learningPath?.prerequisites || [],
    nextSteps: input.connections?.learningPath?.nextSteps || []
  }
},
```

**Also remove from update preservation (line 410):**
```javascript
videoEntry.connections = existingEntry.connections ?? videoEntry.connections;
```

**Why:** The embedded `connections` object is deprecated. The `knowledgeConnections` store is the single source of truth.

---

### Step 2: Remove `background.discoverConnections()` Stub
**File:** `background.js` (lines 1804-1848)

**Remove the entire method:**
```javascript
async discoverConnections(videoId, options = {}) { ... }
```

**Why:** This is a basic tag/title matcher that was never wired to any functional UI. The `ConnectionDiscovery` engine (6 strategies + cascade) is the replacement.

**Note:** The `discover-connections` message handler (line 720-722) calls this stub. Remove the handler case too.

---

### Step 3: Remove `findConnections` Checkbox from Save Form
**File:** `sidepanel.html` (lines 160-168)

**Remove:**
```html
<div class="yt-shelf-flex yt-shelf-items-start yt-shelf-gap-2">
  <input type="checkbox" id="save-ai-connections" style="margin-top: 2px;">
  <div>
    <div class="yt-shelf-font-medium">Find Connections</div>
    <div class="yt-shelf-text-xs yt-shelf-text-gray-600">Discover relationships with existing videos (adds 10-20 seconds)</div>
  </div>
</div>
```

**Why:** The `aiDiscovery` setting (Phase 4) is now the control. The checkbox is redundant.

---

### Step 4: Remove `saveAiConnections` from `sidepanel.js`
**File:** `sidepanel.js` (line 105)

**Remove:**
```javascript
saveAiConnections: document.getElementById('save-ai-connections'),
```

**Why:** The checkbox is removed. This element reference is dead.

---

### Step 5: Remove `findConnections` Wiring from `SaveTab.js`
**File:** `sidepanel/SaveTab.js`

**Remove all references to `findConnections`:**

Line 274:
```javascript
findConnections: this.elements.saveAiConnections?.checked || false
```
→ Remove this line from the form state object.

Line 320, 415, 599: Same pattern — remove.

Line 577:
```javascript
{ element: this.elements.saveAiConnections, property: 'checked' }
```
→ Remove from form state preservation.

Line 637:
```javascript
if (this.elements.saveAiConnections) this.elements.saveAiConnections.checked = formState.findConnections;
```
→ Remove.

**Why:** The checkbox no longer exists. The `aiDiscovery` setting controls discovery globally.

---

### Step 6: Remove `PreviewModal._populateConnections()`
**File:** `lib/PreviewModal.js` (lines 1344-1368)

**Remove the entire method:**
```javascript
_populateConnections(connections) { ... }
```

**Also remove any call to `_populateConnections()`** in the preview modal save flow (search for `populateConnections` in the file).

**Why:** The preview modal used to show connections via the old embedded format. Connections are not part of the preview flow — they're saved after the entry is created.

---

### Step 7: Remove `connections` Validation from `SaveDataValidator`
**File:** `lib/SaveDataValidator.js` (lines 387-389)

**Remove:**
```javascript
if (!entry.connections || typeof entry.connections !== 'object') {
  issues.push('Missing or invalid connections object');
}
```

**Why:** `connections` is no longer part of the entry schema.

---

### Step 8: Update Tests
**Test File:** `tests/integration/e2e-save-validation.test.js`

**Remove lines 408-419 (connections structure validation):**
```javascript
if (!savedEntry.connections) {
  throw new Error('connections object not initialized');
}
if (!savedEntry.connections.relatedVideos) {
  throw new Error('connections.relatedVideos not initialized');
}
if (!savedEntry.connections.similarityScores) {
  throw new Error('connections.similarityScores not initialized');
}
if (!savedEntry.connections.learningPath) {
  throw new Error('connections.learningPath not initialized');
}
```

**Remove from `assertV3SchemaCompliance()` (line 476):**
```javascript
'connections',
```
→ Remove from the `requiredFields` array.

**Test File:** `tests/contract/ui-interfaces.test.js` (lines 173-175)

**Remove:**
```javascript
TestAssert.isObject(validatedEntry.connections, 'connections must be object');
TestAssert.true(Array.isArray(validatedEntry.connections.relatedVideos), 'relatedVideos must be array');
```

**Test File:** `tests/contract/contracts.test.js` (line 389)

**Remove:**
```javascript
if (!Array.isArray(videoEntrySchema.connections.relatedVideos)) {
```

---

### Step 9: Remove `findConnections` from `PreviewDataTransformer`
**File:** `lib/PreviewDataTransformer.js`

**If `findConnections` was added in Phase 1, remove it:**

```javascript
findConnections: previewData.userInputs?.findConnections || false
```
→ Remove this line.

**Why:** The checkbox no longer exists. Phase 1 added this passthrough, but Phase 5 removes the checkbox entirely.

---

## Test Impact

### Tests That Must Be Updated

| Test File | Change | Reason |
|-----------|--------|--------|
| `tests/integration/e2e-save-validation.test.js` | Remove `connections` validation (lines 408-419) | Deprecated field |
| `tests/integration/e2e-save-validation.test.js` | Remove `connections` from `requiredFields` (line 476) | Deprecated field |
| `tests/contract/ui-interfaces.test.js` | Remove `connections` validation (lines 173-175) | Deprecated field |
| `tests/contract/contracts.test.js` | Remove `connections.relatedVideos` check (line 389) | Deprecated field |

### Tests That Must Be Removed

| Test File | Test | Reason |
|-----------|------|--------|
| None | — | No tests exercise the legacy stub directly |

---

## Verification Checklist

After all changes:

- [x] `VideoEntryRepository.create()` does NOT write `connections`
- [x] `VideoEntryRepository.update()` does NOT preserve `connections`
- [x] `background.discoverConnections()` method removed
- [x] `discover-connections` message handler removed
- [x] `#save-ai-connections` checkbox removed from HTML
- [x] `saveAiConnections` element reference removed from `sidepanel.js`
- [x] `findConnections` wiring removed from `SaveTab.js`
- [x] `PreviewModal._populateConnections()` removed
- [x] `SaveDataValidator` does not validate `connections`
- [x] `PreviewDataTransformer` does not pass `findConnections`
- [x] All tests pass: `timeout 180 npm run test`

---

## Dependencies to Verify

1. **Phase 1 complete:** `knowledgeConnections` store populated by save-time discovery
2. **Phase 2 complete:** Cascade architecture produces correct results
3. **Phase 3 complete:** `DetailView` reads from store (no longer depends on `video.connections`)
4. **Phase 4 complete:** `aiDiscovery` setting controls discovery (replaces checkbox)

---

## Gates

1. **Code complete:** All legacy references removed
2. **Tests updated:** `connections` validation removed from all test files
3. **All tests pass:** `timeout 180 npm run test` — every suite green
4. **No dead code:** No references to `videoEntry.connections`, `findConnections`, or `saveAiConnections` remain

---

## Notes for After Phase 5

- **Code search:** Run `grep -rn "connections" services/ models/ sidepanel/ lib/ background.js` to verify no legacy references remain.
- **Schema documentation:** Update `README.md` data model diagram to remove `videoEntry.connections`.
- **Migration note:** No migration needed — the field was never populated with real data.

---

## Subtle Detail: `JSON.parse(JSON.stringify(videoDetails))`

The `get-video-details` handler (background.js line 707) uses `JSON.parse(JSON.stringify(videoDetails))` to deep-clone. This drops the `connections` object cleanly (it's empty/null), so no change needed there.

---

## Summary of All Removals

| File | What's Removed | Lines |
|------|---------------|-------|
| `models/VideoEntryRepository.js` | `connections` from `create()` | 377-384 |
| `models/VideoEntryRepository.js` | `connections` from `update()` preservation | 410 |
| `background.js` | `discoverConnections()` method | 1804-1848 |
| `background.js` | `discover-connections` handler | 720-722 |
| `sidepanel.html` | `#save-ai-connections` checkbox | 160-168 |
| `sidepanel.js` | `saveAiConnections` element | 105 |
| `sidepanel/SaveTab.js` | `findConnections` wiring (5 locations) | 274,320,415,577,599,637 |
| `lib/PreviewModal.js` | `_populateConnections()` | 1344-1368 |
| `lib/SaveDataValidator.js` | `connections` validation | 387-389 |
| `lib/PreviewDataTransformer.js` | `findConnections` passthrough | (Phase 1 added) |
| `tests/integration/e2e-save-validation.test.js` | `connections` validation | 408-419, 476 |
| `tests/contract/ui-interfaces.test.js` | `connections` validation | 173-175 |
| `tests/contract/contracts.test.js` | `connections.relatedVideos` check | 389 |

---

## Completion Brief

**Phase 5 — Deprecate Legacy: COMPLETE**

All legacy `videoEntry.connections` references removed from the codebase. The `knowledgeConnections` store (via `KnowledgeConnectionRepository`) is now the single source of truth for connections data.

### Files Modified

| File | Change |
|------|--------|
| `models/VideoEntryRepository.js` | Removed `connections` from `create()` and `update()` preservation; updated comment |
| `background.js` | Removed `discoverConnections()` stub method, `discover-connections` message handler, `transformed.findConnections` check from `saveVideo()` |
| `sidepanel.html` | Removed `#save-ai-connections` checkbox from Advanced AI Features section |
| `sidepanel.js` | Removed `saveAiConnections` element reference |
| `sidepanel/SaveTab.js` | Removed `findConnections` from all form state objects, form field listeners, and form state restore (6 locations) |
| `lib/PreviewDataTransformer.js` | Removed `findConnections` from `userInputs` mapping |
| `lib/PreviewModal.js` | Removed `_populateConnections()` method, `showConnections` config option, and connections HTML section from template |
| `lib/SaveDataValidator.js` | Removed `connections` validation from `validatePostSave()` |
| `lib/messaging.js` | Removed `MessageBuilder.discoverConnections()` factory method and `PopupMessaging.discoverConnections()` |
| `tests/integration/e2e-save-validation.test.js` | Removed `findConnections` from test preview data (3 locations) |
| `tests/contract/save-video.test.js` | Removed `discoverConnections` from test request schema; removed `findConnections` from test preview data |
| `tests/live/save-pipeline.test.js` | Removed `findConnections` from test preview data (2 locations) |
| `tests/contract/messaging.test.js` | Removed `discover-connections` from expected message types |
| `tests/unit/lib/preview-modal.test.js` | Removed `showConnections` assertions from configuration tests |

### Verification

- Full test suite: **399/399 passed (100%)**
- No references to `findConnections`, `saveAiConnections`, `videoEntry.connections`, or the legacy `discoverConnections` message type remain in source code.
- Connection discovery now runs unconditionally when `aiDiscovery` setting is enabled (default: true), controlled by Phase 4 settings toggle.
