# Code-Design Alignment Issues

**Purpose**: Document gaps between existing implementation (`sidepanel.js`) and new design (spec.md, data-model.md, extraction-contract.md) to guide refactoring during implementation phase.

---

## Issue 1: `minimal: true` Flag Usage

### Current Implementation (sidepanel.js line 1868)
```javascript
// loadCurrentVideo() - Save Form Display initialization
const metadata = await window.extractYouTubeMetadata(tabId, { minimal: true });
```

**What it does**: Requests minimal metadata extraction (visible fields only) to populate Save Form Display quickly.

### New Design (extraction-contract.md)
- **Removed**: `options.minimal` flag
- **Replaced with**: Priority-based callbacks (`onPriority1Complete`, `onPriority2Complete`, `onPriority3Complete`)
- **Rationale**: Single-extraction architecture extracts ALL fields progressively, not two separate extractions (minimal → full)

### Resolution Options

**Option A: Remove `minimal: true` flag entirely**
- Update `loadCurrentVideo()` to request priority-based extraction
- Use callbacks to update Save Form Display incrementally:
  - `onPriority1Complete`: Show title, channel, thumbnail (0-100ms)
  - `onPriority2Complete`: Enable save button (100-500ms)
  - `onPriority3Complete`: Show stats (background)
- **Pros**: Aligns with single-extraction architecture, eliminates edge cases
- **Cons**: Requires refactoring `loadCurrentVideo()` logic

**Option B: Redefine `minimal: true` as "Priority 1 Only" mode**
- Keep `minimal: true` flag for backward compatibility
- Internally, map to Priority 1 extraction only
- Add separate call for Priority 2+3 extraction
- **Pros**: Minimal code changes to existing UI logic
- **Cons**: Contradicts single-extraction architecture, reintroduces two-phase extraction complexity

**Recommendation**: **Option A** - Remove `minimal: true` flag and implement priority callbacks. This ensures clean alignment with new architecture and prevents technical debt.

### Implementation Tasks (Phase 2)
- [ ] Remove `minimal: true` flag from `loadCurrentVideo()` call (sidepanel.js line 1868)
- [ ] Add priority callback handlers to `loadCurrentVideo()`:
  - `onPriority1Complete`: Update form fields (title, channel, thumbnail)
  - `onPriority2Complete`: Populate description, enable save button
  - `onPriority3Complete`: Display stats section
- [ ] Update `YouTubeExtractor` or content script to support priority callbacks
- [ ] Test that Save Form Display updates incrementally (Priority 1 → 2 → 3)
- [ ] Verify Final Review Modal uses cached data (no `minimal: true` in save flow)

---

## Issue 2: Save Form Display Terminology in Code Comments

### Current Implementation
- Comments use "form preview" and "preview modal" ambiguously
- No clear distinction between Save Form Display and Final Review Modal

### New Design
- **Save Form Display**: Initial form when side panel opens (loadCurrentVideo)
- **Final Review Modal**: Validation modal after save button click (saveCurrentVideo + PreviewModal)

### Resolution
Update code comments and variable names for clarity:
- `loadCurrentVideo()` → Add comment: "// Save Form Display: Progressive extraction (Priority 1 → 2 → 3)"
- `saveCurrentVideo()` → Add comment: "// Final Review Modal: Uses cached data, generates AI insights"
- Rename ambiguous variables if needed (e.g., `previewData` → `saveFormData` vs `modalData`)

### Implementation Tasks (Phase 2)
- [ ] Audit all comments in `sidepanel.js` referencing "preview"
- [ ] Replace with stage-specific terms: "Save Form Display" or "Final Review Modal"
- [ ] Add glossary section to code documentation (JSDoc)

---

## Issue 3: Performance Metrics Tracking

### Current Implementation
- No explicit performance tracking for Priority 1/2/3 extraction times
- No measurement of Final Review Modal open latency

### New Design
- **FR-019c**: Priority 1 < 100ms (p95)
- **FR-019d**: Priority 2 < 500ms cumulative (p95)
- **Modal open**: < 100ms (p95)
- **Database write**: < 100ms (p95)

### Resolution
Add performance logging to extraction and save workflows:
- Track Priority 1/2/3 completion times
- Track modal open latency
- Track database write latency
- Log to console (development) or analytics (production)

### Implementation Tasks (Phase 2)
- [ ] Add performance marks to priority callbacks
- [ ] Log extraction times: `console.debug('[Perf] Priority 1: 85ms')`
- [ ] Add modal open timing: `performance.mark('modalOpen')`
- [ ] Measure database write: `performance.mark('dbWrite')`
- [ ] Create performance test scenarios to validate p95 targets

---

## Issue 4: Cache Invalidation on SPA Navigation

### Current Implementation
- Likely uses MutationObserver or YouTube's event system
- May not have 500ms debounce for rapid navigation

### New Design
- **FR-019a**: 500ms debounce for video changes
- Cache invalidation when video ID changes
- Auto-retry extraction after debounce

### Resolution
Verify existing SPA navigation detection:
- Does it use 500ms debounce?
- Does it clear extraction cache properly?
- Does it abort stale extraction requests?

### Implementation Tasks (Phase 2)
- [ ] Audit existing SPA navigation handling (content script or sidepanel.js)
- [ ] Add 500ms debounce if missing
- [ ] Verify cache invalidation on video ID change
- [ ] Test rapid navigation (Video A → B → C) to ensure only Video C extracts

---

## Summary

**High Priority Issues** (must fix before Phase 2 implementation):
1. Remove `minimal: true` flag, implement priority callbacks
2. Update terminology in code comments

**Medium Priority Issues** (can defer to Phase 3+):
3. Add performance tracking
4. Verify SPA navigation debounce

**Next Steps**:
1. Review this document with implementation team
2. Decide on Option A vs Option B for `minimal: true` flag
3. Update Phase 2 task list to include refactoring tasks
4. Proceed with `/tasks` command to generate implementation checklist
