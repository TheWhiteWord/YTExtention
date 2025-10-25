# Requirements Checklist: Single-Extraction Architecture

**Feature**: Fix YouTube Metadata Extraction Reliability  
**Architecture**: Single-Extraction with Priority Queue  
**Date**: 2025-10-25

---

## 🔍 Critical Issue Identified: "Preview" Terminology Ambiguity

### Problem Statement

The term **"preview"** is used ambiguously throughout documentation, referring to TWO DISTINCT stages:

1. **Save Form Preview** (Initial Display):
   - **When**: User opens side panel on YouTube video page
   - **Purpose**: Show minimal video info for user to decide whether to save
   - **User Action**: Browse, edit fields, decide to save or cancel
   - **Code Location**: `sidepanel.js` lines 1794-1994 (`loadCurrentVideo()`)
   - **Current Implementation**: Extracts minimal metadata (`minimal: true`)

2. **Pre-Save Validation Preview** (Modal):
   - **When**: User clicks "Save" button on save form
   - **Purpose**: Show complete video entry with AI insights for final validation
   - **User Action**: Review, regenerate AI fields, confirm save or cancel
   - **Code Location**: `sidepanel.js` lines 2828-2970 (`saveCurrentVideo()`, `PreviewModal`)
   - **Current Implementation**: Opens `PreviewModal` with full data

### Impact on Single-Extraction Architecture

The **single-extraction with priority queue** architecture must clarify:
- Which "preview" receives Priority 1 fields (0-100ms)?
- Which "preview" receives Priority 2 fields (100-500ms)?
- Which "preview" receives Priority 3 fields (background)?

**Current Documentation Ambiguity**: All Phase 1 documents use "preview" without distinguishing these stages.

---

## ✅ Terminology Recommendations

### Proposed Naming Convention

| Stage | Current Term | Proposed Term | Purpose |
|-------|-------------|---------------|---------|
| **Stage 1** | "Preview" / "Form Preview" | **"Save Form Display"** | Initial form population when side panel opens |
| **Stage 2** | "Preview Modal" / "Pre-Save Preview" | **"Final Review Modal"** | Validation modal before database commit |

### Extraction Mapping with New Terms

```
User Opens Side Panel
  ↓
[SAVE FORM DISPLAY] - Priority 1 Extraction (0-100ms)
  - youtubeId, title, channelTitle, thumbnailUrl
  - Purpose: Make form interactive immediately
  - User sees: Video title, channel, thumbnail
  ↓
[SAVE FORM DISPLAY] - Priority 2 Extraction (100-500ms)
  - description, durationSeconds, publishedAt, channelId
  - Purpose: Complete hidden fields for save readiness
  - User sees: Form fully populated, save button enabled
  ↓
[SAVE FORM DISPLAY] - Priority 3 Extraction (background)
  - tags, category, viewCount
  - Purpose: Nice-to-have stats
  - User sees: Stats section updates (non-blocking)
  ↓
User Clicks "Save" Button
  ↓
[FINAL REVIEW MODAL] - No Extraction (< 100ms)
  - Uses cached data from Priority 1+2+3
  - Purpose: Show complete entry + AI insights
  - User sees: Full preview modal with AI suggestions
  ↓
User Clicks "Confirm Save" in Modal
  ↓
Database Write (< 50ms)
```

---

## 📋 Requirements Completeness Checklist

### 1. Functional Requirements (FR-001 through FR-024)

#### ✅ Complete & Clear
- [ ] FR-001: ytInitialPlayerResponse as primary source
- [ ] FR-002: All 10 fields extracted
- [ ] FR-003: Full description extraction (microformat path)
- [ ] FR-004: Thumbnail URL validation
- [ ] FR-005: ~~Three-point~~ **Two-point** video ID verification ✅ UPDATED
- [ ] FR-006: Cache invalidation on video ID change
- [ ] FR-007: SPA navigation detection
- [ ] FR-008: Debounce (500ms)
- [ ] FR-014: Source priority (ytInitialPlayerResponse > metaTags > DOM)
- [ ] FR-015: Fallback methods
- [ ] FR-016: Extraction method logging
- [ ] FR-017: Performance logging

#### ⚠️ Needs Clarification: "Preview" Ambiguity

- [ ] **FR-009**: "Minimal extraction (4 fields) for preview"
  - **Issue**: Which preview? Save Form Display or Final Review Modal?
  - **Current Spec Text**: "minimal extraction for form **preview**"
  - **Actual Behavior**: Save Form Display gets Priority 1 (4 fields)
  - **Recommendation**: Change to "Minimal extraction (4 fields) for **Save Form Display**"

- [ ] **FR-010**: "Full extraction (10 fields) for save"
  - **Issue**: Ambiguous - "save" could mean save button click or database write
  - **Current Spec Text**: "full extraction for **save**"
  - **Actual Behavior**: All 10 fields extracted during Save Form Display (Priority 1+2+3)
  - **Recommendation**: Change to "Complete extraction (10 fields) during **Save Form Display** (all priorities)"

- [ ] **FR-019a**: "Form preview extraction MUST use debounced retry"
  - **Issue**: "Form preview" unclear
  - **Recommendation**: Change to "**Save Form Display** extraction MUST use debounced retry"

- [ ] **FR-019b**: "Form preview extraction MUST prioritize visible fields"
  - **Issue**: "Form preview" unclear
  - **Recommendation**: Change to "**Save Form Display** extraction MUST prioritize visible fields"

- [ ] **FR-019c**: "Visible field extraction MUST complete within 100-300ms"
  - **Issue**: No reference to which stage
  - **Recommendation**: Add context: "Visible field extraction **for Save Form Display** MUST complete within 100-300ms"

- [ ] **FR-020**: "System MUST show loading state while extracting metadata"
  - **Issue**: Which stage? Save Form Display or Final Review Modal?
  - **Current Behavior**: Save Form Display shows loading, Final Review Modal uses cached data
  - **Recommendation**: Clarify: "**Save Form Display** MUST show loading state while Priority 1 fields extract"

- [ ] **FR-021**: "System MUST display clear success/error messages after save attempts"
  - **Issue**: After which save? Button click or modal confirm?
  - **Current Behavior**: Success shown after database write (modal confirm)
  - **Recommendation**: Clarify: "System MUST display success message after **database write** (Final Review Modal confirmation)"

- [ ] **FR-024**: "System SHOULD extract and cache all metadata fields during form preview"
  - **Issue**: "Form preview" ambiguous
  - **This is the KEY requirement** supporting single-extraction architecture!
  - **Recommendation**: Change to "System MUST extract and cache all metadata fields during **Save Form Display** (Priority 1+2+3) to enable instant **Final Review Modal** display"

#### ✅ Already Clear (No Preview Ambiguity)
- [ ] FR-011: Checkpoint 1 validates cache ✅ Clear (post-cache lookup)
- [ ] FR-012: Checkpoint 2 validates extraction ✅ Clear (mid-extraction after Priority 1)
- [ ] FR-013: Description NOT from DOM ✅ Clear (method validation)
- [ ] FR-018: Transcript extraction reliable ✅ Clear (future feature)
- [ ] FR-022: ~~Checkpoint 3~~ Removed ✅ UPDATED (no longer needed with single-extraction)
- [ ] FR-023: User can navigate away after save ✅ Clear (instant database write)

---

### 2. Acceptance Scenarios (Spec Lines 79-133)

#### ⚠️ Needs Terminology Updates

**Scenario 1**: Basic Save Flow
- Current: "user views **save form** for current YouTube video"
- Issue: "Save form" is clear, but later says "form displays metadata **preview**"
- Recommendation: Change to "form displays metadata in **Save Form Display**"

**Scenario 2**: SPA Navigation
- Current: "**save form** displays only Video B's information"
- Issue: "Save form" is clear
- Status: ✅ OK (no ambiguity)

**Scenario 3**: Opening Video in New Tab
- Current: "no data from Video A appears in Tab 2's **save form**"
- Status: ✅ OK (clear reference to Save Form Display)

**Scenario 4**: Rapid Navigation
- Current: "system debounces rapid changes and extracts only Video C metadata"
- Issue: Missing reference to which stage
- Recommendation: Add: "extracts metadata **for Save Form Display**"

**Scenario 5**: YouTube SPA Navigation
- Current: "new metadata for Video B is extracted"
- Status: ✅ OK (extraction stage implicit)

**Scenario 6**: Long Description Extraction
- Current: "the FULL description is captured"
- Status: ✅ OK (method validation, not stage-specific)

**Scenario 7**: Method Validation vs Content Validation
- Current: Multiple references to "save" without stage clarification
- Example: "allow save to proceed" - which save? Button click or modal confirm?
- Recommendation: Distinguish "save button click" (opens modal) vs "save confirmation" (database write)

---

### 3. Edge Cases (Spec Lines 134-144)

#### ⚠️ Needs Clarification

**Edge Case 3**: "user navigates before extraction completes"
- Issue: Which extraction? Save Form Display or Final Review Modal?
- Current Behavior: Save Form Display debounces, Final Review Modal uses cached data
- Recommendation: Split into two cases:
  - "User navigates before **Save Form Display extraction** completes → System debounces, aborts stale extraction"
  - "User navigates after clicking save button → **Final Review Modal** uses cached data, save proceeds"

**Edge Case 6**: "ytInitialPlayerResponse JSON is malformed"
- Status: ✅ OK (clear - fallback behavior defined)

---

### 4. Data Model (data-model.md)

#### ✅ Strengths
- Clear distinction between Priority 1, 2, 3 fields
- Well-defined ExtractionPriority entity
- Progressive UI update flow documented

#### ⚠️ "Preview" Ambiguity Issues

**Line 11**: "All 10 fields are extracted during form **preview**"
- Issue: "Form preview" could mean Save Form Display or Final Review Modal
- Recommendation: Change to "during **Save Form Display** (progressive priorities)"

**Data Flow Section** (Lines 120-180):
- Title: "Single-Extraction with Priority Queue Flow"
- Issue: References "form UI" without distinguishing Save Form Display vs Final Review Modal
- Current: "Update form UI immediately (title, channel, thumbnail visible)"
- Recommendation: Change to "Update **Save Form Display** UI immediately (title, channel, thumbnail visible)"

**Save Commit Flow** (Lines 182-220):
- Title: "Save Commit Flow (Simplified)"
- Issue: Flow starts with "User clicks 'Save' button" but doesn't clarify this opens Final Review Modal
- Current: "User clicks 'Save' button"
- Recommendation: Change to "User clicks 'Save' button (opens **Final Review Modal**)"

**Integration Points - Side Panel** (Lines 410-450):
- Method: `loadCurrentVideo()`
- Issue: No mention of Save Form Display vs Final Review Modal distinction
- Current: References "form preview" and "save button"
- Recommendation: Add clarifying comments:
  ```javascript
  // SAVE FORM DISPLAY: Progressive extraction
  async loadCurrentVideo() {
    // Priority 1: Make form interactive (0-100ms)
    // Priority 2: Prepare for save (100-500ms)
    // Priority 3: Background stats (non-blocking)
  }
  
  // FINAL REVIEW MODAL: Use cached data
  async handleSaveClick() {
    // Open PreviewModal with cached metadata
    // No extraction needed (data already complete)
  }
  ```

---

### 5. Extraction Contract (extraction-contract.md)

#### ✅ Strengths
- Clear priority-based extraction contract
- Performance targets well-defined per priority
- Progressive callback system documented

#### ⚠️ "Preview" Ambiguity Issues

**Line 5**: "Progressive field availability (visible → hidden → background)"
- Status: ✅ OK (no stage ambiguity)

**ExtractionOptions Schema** (Lines 20-35):
- Callbacks: `onPriority1Complete`, `onPriority2Complete`, `onPriority3Complete`
- Issue: No documentation of WHICH UI component receives these callbacks
- Recommendation: Add JSDoc comments:
  ```javascript
  onPriority1Complete: function,  // Called by Save Form Display to render header
  onPriority2Complete: function,  // Called by Save Form Display to enable save button
  onPriority3Complete: function   // Called by Save Form Display to populate stats
  ```

**Priority 1 Validation** (Lines 55-60):
- "UI Impact: Form header renders, user can start editing"
- Issue: "Form" could be Save Form Display or Final Review Modal
- Recommendation: Change to "UI Impact: **Save Form Display** header renders, user can start editing"

**Priority 2 Validation** (Lines 65-70):
- "UI Impact: Description section available, save button ready"
- Issue: Which save button? (There are two: form save button and modal confirm button)
- Recommendation: Change to "UI Impact: **Save Form Display** description section available, **save button enabled** (opens Final Review Modal)"

**Priority 3 Validation** (Lines 75-78):
- "UI Impact: Stats section populates (non-blocking for save)"
- Issue: "Save" ambiguous
- Recommendation: Change to "UI Impact: **Save Form Display** stats section populates (non-blocking for **Final Review Modal**)"

---

### 6. Quickstart Test Scenarios (quickstart.md)

#### ⚠️ Critical "Preview" Confusion

**Scenario 1 Title**: "First-Time Extraction (Cold Start with Priority Queue)"
- Step 3 Title: "Verify Form **Preview** (Priority 1 Extraction)"
- Issue: Uses "Form Preview" to mean Save Form Display
- Recommendation: Change to "Verify **Save Form Display** (Priority 1 Extraction)"

**Scenario 1 Step 4**: "Verify Full Form (Priority 2 Extraction)"
- Issue: "Full Form" unclear - could mean form is complete or modal
- Recommendation: Change to "Verify **Save Form Display** Completion (Priority 2 Extraction)"

**Scenario 2 Title**: "Cache Hit (Instant Load)"
- Status: ✅ OK (clear stage reference)

**Scenario 5 Title**: "Instant Save (Extraction Already Complete)"
- Step 3: "Click Save Button"
- Issue: No mention that this opens Final Review Modal
- Recommendation: Add clarifying step:
  ```
  3. Click "Save" Button
     Expected: Final Review Modal opens instantly (< 100ms)
     Data: Pre-populated with cached extraction results
  ```

**Scenario 5 Step 7**: "Verify Instant Success Message"
- Issue: Which success? After modal opens or after database write?
- Current: "Video saved successfully!' appears within 100ms of save click"
- Problem: Save click opens modal (100ms), but database write happens after modal confirm
- Recommendation: Split into two verifications:
  - "Step 3: Modal opens within 100ms of save button click"
  - "Step 7: Success message within 100ms of modal confirm button click"

---

### 7. Plan Summary (plan.md)

#### ⚠️ Architecture Decision Section

**Lines 15-25**: "Architecture Decision (2025-10-25)"
- Current: "Single-extraction during **preview** eliminates edge cases"
- Issue: "Preview" ambiguous - which one?
- Recommendation: Change to "Single-extraction during **Save Form Display** eliminates edge cases"

**Benefits List**:
- "Instant saves (< 100ms instead of < 2 seconds)"
- Issue: What counts as "instant save"? Modal open or database write?
- Recommendation: Clarify: "Instant **Final Review Modal** open (< 100ms), instant database write after confirmation (< 100ms)"

---

## 🔧 Consistency Issues

### Issue 1: Cache Key Format Inconsistency

**data-model.md** (Line 85):
```javascript
cacheKey: "{videoId}-transcript:{bool}-chapters:{bool}"
```

**extraction-contract.md** (Line 315):
```javascript
cacheKey: "{videoId}-transcript:{bool}-chapters:{bool}"
```

**Status**: ✅ CONSISTENT

### Issue 2: Checkpoint Count Inconsistency

**spec.md FR-005**: "~~Three-point~~ Two-point video ID verification"
- Status: ✅ UPDATED (strikethrough applied)

**data-model.md Overview**: "two-point video ID verification"
- Status: ✅ CONSISTENT

**extraction-contract.md Purpose**: "Video ID verification at checkpoint 2 (mid-extraction) after Priority 1"
- Status: ✅ CONSISTENT

### Issue 3: Performance Target Inconsistency

**spec.md FR-019c**: "100-300ms"
**data-model.md**: "< 100ms"
**extraction-contract.md**: "< 100ms"
**quickstart.md**: "< 100ms"

**Issue**: Spec allows 100-300ms, but design documents target < 100ms
**Recommendation**: Update spec FR-019c to match design: "< 100ms (p95)"

---

## 📝 Clarity Issues

### Issue 1: "Minimal" vs "Priority 1" Terminology

**Problem**: Some documents use "minimal extraction" (legacy term) while others use "Priority 1"

**Occurrences**:
- spec.md: "minimal extraction (4 fields)"
- data-model.md: "Priority 1 (0-100ms)"
- extraction-contract.md: "Priority 1 extraction (visible fields)"

**Recommendation**: Standardize on "Priority 1/2/3" terminology, deprecate "minimal/full"

### Issue 2: "Save" Overloaded Term

**Problem**: "Save" refers to THREE different actions:
1. **Save Button Click**: Opens Final Review Modal
2. **Modal Confirm Click**: Triggers database write
3. **Database Write**: Actual persistence operation

**Occurrences** (ambiguous usage):
- spec.md FR-010: "full extraction for **save**"
- spec.md FR-021: "after **save** attempts"
- data-model.md: "Save Commit Flow"
- quickstart.md Scenario 5: "Instant **Save**"

**Recommendation**: Use precise terms:
- "Save button click" → Opens modal
- "Save confirmation" → User confirms in modal
- "Database write" → Actual persistence

### Issue 3: ExtractionOptions.minimal Flag Removed

**Problem**: Code still uses `minimal: true` flag (sidepanel.js line 1868)

**Code**:
```javascript
payload: { 
  timestamp: new Date().toISOString(),
  minimal: true,  // ⚠️ Flag still present
  includeTranscript: false,
  includeChapters: false
}
```

**Design Documents**: All references to `options.minimal` removed

**Impact**: CODE-DESIGN MISMATCH

**Recommendation**: 
- **Option A**: Keep `minimal` flag in code for backward compatibility, but redefine it as "Priority 1 only" mode
- **Option B**: Remove flag from code, always extract all priorities
- **Preferred**: Option B (aligns with single-extraction architecture)

---

## ✅ Recommended Changes Summary

### High Priority (Breaks Architecture Clarity)

1. **Terminology Standardization**:
   - Replace "preview" with "Save Form Display" (stage 1)
   - Replace "preview modal" with "Final Review Modal" (stage 2)
   - Replace "minimal extraction" with "Priority 1 extraction"
   - Replace "full extraction" with "Complete extraction (all priorities)"

2. **Functional Requirement Updates**:
   - FR-009: s/form preview/Save Form Display/
   - FR-010: s/for save/during Save Form Display (all priorities)/
   - FR-019a/b/c: s/Form preview/Save Form Display/
   - FR-020: Clarify which stage shows loading
   - FR-021: Clarify after which save action (button vs confirm)
   - FR-024: Reword to emphasize single-extraction architecture

3. **Code-Design Alignment**:
   - Remove `minimal: true` flag from sidepanel.js line 1868
   - Update extraction call to always request all priorities
   - Verify content script handles priority-based extraction

### Medium Priority (Improves Clarity)

4. **Data Flow Documentation**:
   - Add "Save Form Display" and "Final Review Modal" labels to flow diagrams
   - Clarify which UI components receive priority callbacks
   - Document modal open timing (after Priority 2 complete)

5. **Test Scenario Clarity**:
   - Scenario 5: Split "save" into modal open + database write steps
   - Add explicit "Final Review Modal opens" verification steps
   - Clarify performance targets per stage

### Low Priority (Nice-to-Have)

6. **Consistency Polish**:
   - Standardize performance target to "< 100ms (p95)" everywhere
   - Add glossary section defining all terms
   - Create architecture diagram showing both stages

---

## 📊 Completeness Score

| Category | Score | Issues |
|----------|-------|--------|
| **Functional Requirements** | 85% | 8 FRs need preview disambiguation |
| **Acceptance Scenarios** | 75% | 4 scenarios use ambiguous "save" |
| **Edge Cases** | 80% | 1 case needs stage clarification |
| **Data Model** | 90% | Minor preview term ambiguity |
| **Contracts** | 85% | UI Impact sections need stage labels |
| **Test Scenarios** | 70% | Heavy use of ambiguous "preview" |
| **Code Alignment** | 60% | ⚠️ Code still uses `minimal` flag |

**Overall Completeness**: **78%**

**Critical Gaps**:
1. ❌ "Preview" terminology ambiguity (affects 15+ locations)
2. ❌ Code-design mismatch (`minimal` flag)
3. ❌ "Save" overloaded term (3 meanings)

**Recommendation**: Address High Priority changes before proceeding to /tasks phase.

---

## 🎯 Next Steps

1. **Update Functional Requirements** (spec.md):
   - Apply terminology changes to FR-009, FR-010, FR-019a/b/c, FR-020, FR-021, FR-024
   - Add glossary section defining:
     * Save Form Display
     * Final Review Modal
     * Priority 1/2/3 extraction
     * Save button click vs Save confirmation

2. **Update Phase 1 Documents**:
   - data-model.md: Replace "preview" with stage-specific terms
   - extraction-contract.md: Add stage labels to UI Impact sections
   - quickstart.md: Split Scenario 5 into modal open + database write steps

3. **Verify Code Alignment**:
   - Check if `minimal: true` flag should be removed
   - Update content script to handle priority-based extraction
   - Ensure Final Review Modal uses cached data (no re-extraction)

4. **Re-run Constitution Check**:
   - Verify terminology changes don't violate P1-P5
   - Confirm single-extraction architecture still aligns

5. **Update plan.md**:
   - Mark terminology standardization as Phase 1.5
   - Document decision to use "Save Form Display" and "Final Review Modal"

---

## 🏁 Approval Gate

**Before proceeding to /tasks**:
- [ ] All "preview" ambiguities resolved
- [ ] Code-design mismatch addressed (`minimal` flag)
- [ ] Terminology standardized across all documents
- [ ] Test scenarios updated with stage-specific steps
- [ ] Glossary added to spec.md

**Estimated Effort**: 2-3 hours to apply all High Priority changes
**Risk if Skipped**: Implementation confusion, mismatched expectations, unclear test validation
