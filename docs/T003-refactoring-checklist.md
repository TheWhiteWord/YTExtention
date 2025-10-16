# Refactoring Checklist: Video Entry Management System Refinement

**Feature**: 003-update-the-video  
**Created**: 2025-10-16  
**Last Updated**: 2025-10-16  
**Status**: Initial Audit Complete

## Overview

This document tracks refactoring needs identified during the codebase audit for implementing the enhanced video entry management system. The checklist prioritizes technical debt reduction before adding new features.

---

## Priority: CRITICAL - Must Address Before Implementation

### 1. Remove Tier Selection UI Elements
**Status**: ✅ COMPLETE (2025-10-16)  
**Files Affected**: `sidepanel.html`, `sidepanel.js`

**Current Issues**:
- User-facing tier indicators exist (lines 601-605 in sidepanel.html)
- Tier status display shows "Tier 1 - Basic Features" text
- CSS classes for tier indicators (`.tier-indicator--tier2`, `.tier-indicator--tier3`)
- JavaScript code managing tier state changes

**Elements to Remove**:
```html
<!-- sidepanel.html lines 601-605 -->
<div class="tier-status" id="tierStatus">
  <div class="tier-indicator" id="tierIndicator"></div>
  <span id="tierText">Tier 1 - Basic Features</span>
</div>
```

**Elements to Keep**:
- Ollama connection status indicator (needed for prerequisite check)
- "Find Connections" checkbox (only optional AI feature)

**Refactoring Actions**:
- [x] Remove tier status display section from sidepanel.html
- [x] Remove tier indicator CSS classes from sidepanel.html
- [x] Remove `tierStatus`, `tierIndicator`, `tierText` element references from sidepanel.js
- [x] Remove `currentTier` state management logic from SidePanelInterface class
- [x] Remove `updateTierStatus()` method or refactor to only check Ollama
- [x] Replace tier checking with simple Ollama availability check
- [x] Update comments referencing "Tier 2+" or "Tier 3" features

**Success Criteria**:
- [x] No user-visible tier selection or indicators
- [x] Ollama status displayed clearly (connected/disconnected)
- [x] Only "Find Connections" checkbox remains as optional feature
- [x] No console errors after removal

**Completion Summary** (2025-10-16):
- All tier UI elements removed and replaced with AI connection status
- CSS updated with `.ai-status-indicator--connected/disconnected/checking` classes
- JavaScript refactored: removed `currentTier` property, replaced with `ollamaStatus.connected` checks
- All tier-based conditionals replaced with Ollama connection checks
- Message payloads updated from `tier: this.currentTier` to `aiEnabled: this.ollamaStatus.connected`
- All HTML/JS comments updated to reference Ollama connection instead of tiers
- Verification: 0 tier references found in grep search, JavaScript syntax validated

---

### 2. Database Schema Migration Planning
**Status**: ⏳ Pending  
**Files Affected**: `lib/simple-idb.js`, `models/VideoEntryRepository.js`

**Current State**:
- Database version: 2 (from `VideoEntryRepository.js` line 9)
- v2 schema includes: videoEntries, userQueries, knowledgeConnections, uiState
- No dedicated categories or tags stores
- Tags stored inline in VideoEntry.tags array

**Migration Requirements**:
- Upgrade to v3 schema
- Add `categories` object store with indexes
- Add `tags` object store with indexes
- Migrate existing inline tags to dedicated tags store
- Extract unique categories from aiInsights.suggestedCategory
- Maintain backward compatibility for v2 data

**Schema v3 Changes Needed**:
```javascript
// New object stores
categories: { keyPath: 'categoryId', indexes: ['byNormalizedName', 'byUsageCount'] }
tags: { keyPath: 'tagId', indexes: ['byNormalizedName', 'byUsageCount', 'byLastUsed'] }

// Updated indexes on videoEntries
// Keep existing, no breaking changes
```

**Refactoring Actions**:
- [ ] Update database version to 3 in VideoEntryRepository
- [ ] Implement v3 upgrade handler in `_setupDatabase()`
- [ ] Create migration script for existing tags → tags store
- [ ] Create migration script for existing categories → categories store
- [ ] Add rollback documentation
- [ ] Test migration with sample v2 data
- [ ] Ensure no data loss during migration

**Success Criteria**:
- Database upgrades from v2 to v3 without errors
- All existing tags preserved in new tags store
- All existing videos still accessible
- No duplicate categories or tags after migration
- Rollback plan documented

---

## Priority: HIGH - Address During Early Implementation

### 3. VideoEntryRepository Code Quality
**Status**: ⏳ Pending  
**Files Affected**: `models/VideoEntryRepository.js`

**Code Smells Identified**:

#### 3.1 Long Method: `create()` (lines 77-190)
- **Issue**: 114 lines with complex field mapping and transformation
- **Complexity**: High cognitive load with duplicate field assignments
- **Refactoring**: Extract field mapping into separate methods

**Suggested Refactoring**:
```javascript
// Extract methods
_mapMetadataFields(input) { /* YouTube metadata */ }
_mapUserEditableFields(input) { /* collections, tags, notes */ }
_createDefaultAIInsights() { /* aiInsights structure */ }
_createDefaultConnections() { /* connections structure */ }
_createDefaultUIMetadata(input) { /* uiMetadata structure */ }
```

**Actions**:
- [ ] Extract metadata mapping to `_mapMetadataFields()`
- [ ] Extract AI insights initialization to `_createDefaultAIInsights()`
- [ ] Extract connections initialization to `_createDefaultConnections()`
- [ ] Extract UI metadata initialization to `_createDefaultUIMetadata()`
- [ ] Reduce `create()` to ~30 lines (composition of extracted methods)

#### 3.2 Duplicate Field Assignments
- **Issue**: Field aliasing creates duplicate assignments (e.g., `url` and `canonicalUrl`)
- **Lines**: 87-99 in `create()` method
- **Problem**: Maintenance burden, unclear which is canonical

**Example**:
```javascript
// Current (confusing)
canonicalUrl: input.canonicalUrl || input.url,
url: input.url || input.canonicalUrl,
```

**Refactoring Strategy**:
- [ ] Document which field is primary (canonicalUrl)
- [ ] Create single source of truth
- [ ] Add deprecation comments for aliases
- [ ] Plan gradual alias removal (future task)

#### 3.3 Missing Validation in Repository
- **Issue**: No input validation in `create()` or `update()`
- **Risk**: Invalid data can be stored (e.g., empty title, invalid URL)
- **Location**: Throughout VideoEntryRepository

**Actions**:
- [ ] Create `_validateVideoEntry(input)` method
- [ ] Add validation before `create()` database write
- [ ] Add validation before `update()` database write
- [ ] Throw descriptive errors for invalid data
- [ ] Document validation rules in JSDoc

**Validation Rules**:
- Required: youtubeId, title, canonicalUrl, collections (min 1)
- Format: youtubeId matches YouTube pattern
- Format: canonicalUrl is valid YouTube URL
- Limits: title max 200 chars, notes max 10,000 chars, tags max 20

#### 3.4 Inconsistent Error Handling
- **Issue**: Some methods throw errors, others return null
- **Examples**:
  - `findByYoutubeId()` returns null on error (line 207)
  - `update()` throws error if not found (line 222)
- **Problem**: Unpredictable error behavior for callers

**Actions**:
- [ ] Standardize error handling strategy (document in README)
- [ ] Decide: throw vs return null for not-found cases
- [ ] Update all repository methods consistently
- [ ] Add error handling tests

**Suggested Strategy**:
- `find*()` methods: return null for not found
- `get*()` methods: throw error for not found
- All methods: throw for validation errors
- All methods: throw for database errors

---

### 4. AICoordinator Service Quality
**Status**: ⏳ Pending  
**Files Affected**: `services/AICoordinator.js`

**Code Smells Identified**:

#### 4.1 God Object Anti-Pattern
- **Issue**: AICoordinator does too many things (673 lines)
- **Responsibilities**: Processing, caching, availability checking, intent analysis, response generation, event emission
- **Refactoring**: Extract services into focused classes

**Suggested Extraction**:
- [ ] Extract `OllamaAvailabilityService` (lines 280-368)
  - Methods: `checkOllamaAvailability()`, `isAIAvailable()`, `getTierStatus()`
  - Responsibility: Monitor Ollama connection status
- [ ] Extract `AIProcessingCache` (lines 401-418)
  - Methods: `cacheResult()`, `getCachedResult()`
  - Responsibility: Cache management
- [ ] Extract `AIEventEmitter` (lines 632-673)
  - Methods: `emitProcessingEvent()`, `emitOllamaEvent()`
  - Responsibility: Event management

**Actions**:
- [ ] Create `services/OllamaAvailabilityService.js`
- [ ] Create `services/AIProcessingCache.js`
- [ ] Create `services/AIEventEmitter.js`
- [ ] Update AICoordinator to use extracted services
- [ ] Update all imports in dependent files
- [ ] Update tests to reflect new architecture

#### 4.2 Hardcoded Configuration
- **Issue**: Hardcoded Ollama URL and model names throughout code
- **Examples**:
  - `http://127.0.0.1:11434` (lines 293, 453, 504)
  - `qwen3:4B` (line 18)
  - Cache size `100` (line 22)

**Actions**:
- [ ] Create `services/AIConfiguration.js` with all AI settings
- [ ] Move Ollama API base URL to config
- [ ] Move model selection to config
- [ ] Move cache settings to config
- [ ] Allow user configuration via settings (future)

**Configuration Structure**:
```javascript
export const AIConfig = {
  ollama: {
    baseUrl: 'http://127.0.0.1:11434',
    apiEndpoints: {
      tags: '/api/tags',
      generate: '/api/generate'
    },
    checkInterval: 30000, // 30s
    timeout: 10000 // 10s
  },
  models: {
    preferred: 'qwen3:4B',
    fallback: 'qwen3:2B',
    summary: 'summary:latest',
    embeddings: 'nomic-embed-text'
  },
  cache: {
    maxSize: 100,
    maxAge: 3600000 // 1 hour
  }
};
```

#### 4.3 Complex Conditional Logic in `processVideoEntry()`
- **Issue**: Nested try-catch with complex state management
- **Lines**: 30-125
- **Problem**: Hard to test, hard to debug

**Actions**:
- [ ] Extract phases into separate methods
- [ ] Create `_processInsightsPhase()` method
- [ ] Create `_processConnectionsPhase()` method
- [ ] Simplify error aggregation
- [ ] Add progress tracking abstraction

---

### 5. SidePanelInterface Code Quality
**Status**: ⏳ Pending  
**Files Affected**: `sidepanel.js` (2825 lines!)

**Critical Issues**:

#### 5.1 Massive File Size
- **Issue**: 2825 lines in single file
- **Problem**: Unmaintainable, hard to navigate, slow to load
- **Solution**: Split into focused modules

**Suggested Splits**:
- [ ] Extract `lib/SaveFormManager.js` (save form logic ~400 lines)
- [ ] Extract `lib/LibraryViewManager.js` (library view logic ~500 lines)
- [ ] Extract `lib/DetailViewManager.js` (detail view logic ~300 lines)
- [ ] Extract `lib/SearchManager.js` (search logic ~200 lines)
- [ ] Keep `sidepanel.js` as coordinator (~500 lines max)

#### 5.2 Constructor Overload
- **Issue**: 45+ properties initialized in constructor (lines 15-130+)
- **Problem**: Hard to understand state, easy to miss initialization

**Actions**:
- [ ] Group related state into sub-objects
- [ ] Create `_initializeState()` method
- [ ] Create `_initializeUIElements()` method
- [ ] Create `_initializeEventListeners()` method
- [ ] Document state structure in JSDoc

**Suggested State Structure**:
```javascript
this.state = {
  ui: { currentTab, videoDataLoaded, aiProcessing },
  video: { videoData, currentVideoEntryId },
  filters: { watchStatus, collection, sort },
  ai: { ollamaStatus, promptSuggestions, naturalLanguageValue },
  cache: { videos, collections, searchResults }
};
```

#### 5.3 Inconsistent Naming
- **Issue**: Mix of camelCase, kebab-case for IDs
- **Examples**: `save-video-form` vs `saveVideoForm`
- **Problem**: Confusion between HTML IDs and JavaScript variables

**Actions**:
- [ ] Standardize HTML IDs (kebab-case)
- [ ] Standardize JavaScript variables (camelCase)
- [ ] Update all references
- [ ] Document naming convention

#### 5.4 No Clear Separation of Concerns
- **Issue**: Data fetching, UI updates, event handling all mixed
- **Example**: Event handlers that directly manipulate DOM

**Actions**:
- [ ] Separate data layer (repository access)
- [ ] Separate presentation layer (DOM updates)
- [ ] Separate business logic layer (validation, transformation)
- [ ] Use consistent patterns throughout

---

## Priority: MEDIUM - Address During Refactoring Checkpoints

### 6. Missing JSDoc Documentation
**Status**: ⏳ Pending  
**Files Affected**: All JavaScript files

**Current State**:
- Some files have JSDoc (VideoEntryRepository, AICoordinator)
- Many methods lack parameter and return type documentation
- No examples in documentation

**Actions**:
- [ ] Add JSDoc to all public methods in repositories
- [ ] Add JSDoc to all public methods in services
- [ ] Add JSDoc to all UI component classes
- [ ] Include @param, @returns, @throws tags
- [ ] Add usage examples for complex methods

**Priority Files**:
1. VideoEntryRepository.js (partial docs)
2. AICoordinator.js (partial docs)
3. CollectionRepository.js
4. All new files (Category/Tag repositories)

---

### 7. Test Coverage Gaps
**Status**: ⏳ Pending  
**Files Affected**: `tests/` directory

**Current Gaps**:
- No tests for edge cases in VideoEntryRepository
- No tests for error conditions in AICoordinator
- No tests for UI state management in sidepanel.js
- No integration tests for save workflow

**Actions**:
- [ ] Add edge case tests for VideoEntryRepository
- [ ] Add error handling tests for AICoordinator
- [ ] Add UI state tests for SidePanelInterface
- [ ] Create integration test for complete save flow
- [ ] Document test coverage goals (target: 80%+)

---

### 8. Duplicate Code Detection
**Status**: ⏳ Pending  
**Files Affected**: Multiple

**Potential Duplicates**:
- Field mapping in VideoEntryRepository.create() vs update()
- Ollama API calls in multiple services
- Event emission patterns repeated
- UI update patterns in sidepanel.js

**Actions**:
- [ ] Identify all duplicate code blocks
- [ ] Extract shared utilities to lib/
- [ ] Create shared API client for Ollama
- [ ] Create shared event emitter
- [ ] Create shared UI update utilities

---

## Priority: LOW - Nice to Have

### 9. Performance Optimizations
**Status**: 📝 Documented  

**Opportunities**:
- Debounce search input handlers
- Virtualize large video lists (if >100 items)
- Cache Ollama availability check (already implemented)
- Lazy load detail view content

**Actions**:
- [ ] Add debounce to search inputs (300ms)
- [ ] Consider virtual scrolling for library view
- [ ] Profile rendering performance
- [ ] Optimize if issues found

---

### 10. Code Style Consistency
**Status**: 📝 Documented  

**Inconsistencies**:
- Mix of single and double quotes
- Inconsistent indentation in some files
- Mix of arrow functions and function declarations

**Actions**:
- [ ] Set up ESLint configuration
- [ ] Run Prettier for consistent formatting
- [ ] Standardize on single quote style
- [ ] Standardize on arrow functions for methods

---

## Migration Path: Existing Tier UI Removal

### Current Tier UI Elements (To Remove)

**HTML Elements**:
```html
<!-- sidepanel.html -->
<div class="tier-status" id="tierStatus">...</div>
<div class="tier-indicator" id="tierIndicator">...</div>
<span id="tierText">Tier 1 - Basic Features</span>

<!-- Comments referencing tiers -->
<!-- AI Insights Section (Tier 2+) -->
<!-- Natural Language Input (Tier 2+) -->
<!-- AI Enhancement Options (Tier 2+) -->
<!-- Chat Tab (Tier 3) -->
```

**CSS Classes**:
```css
.tier-status { ... }
.tier-indicator { ... }
.tier-indicator--tier2 { ... }
.tier-indicator--tier3 { ... }
.tier-indicator--offline { ... }
```

**JavaScript Properties**:
```javascript
// sidepanel.js
this.currentTier = 1;
```

**JavaScript Methods**:
```javascript
// sidepanel.js
async updateTierStatus() { ... }
async getTierStatus() { ... }
```

### Replacement: Ollama Prerequisite Check

**New HTML Structure**:
```html
<div class="ai-status" id="aiStatus">
  <div class="status-indicator" id="statusIndicator"></div>
  <span id="statusText">AI Features: Checking...</span>
</div>
```

**New Status States**:
- ✅ Connected: "AI Features: Active"
- ❌ Disconnected: "AI Features: Ollama Not Connected"
- ⏳ Checking: "AI Features: Checking..."

**Implementation**:
- [ ] Replace tier status HTML with AI status HTML
- [ ] Replace tier indicator CSS with status indicator CSS
- [ ] Replace `updateTierStatus()` with `updateOllamaStatus()`
- [ ] Remove tier-based feature toggling
- [ ] Keep only "Find Connections" checkbox as optional

---

## Refactoring Milestones

### Milestone 1: Critical Cleanup (Before Phase 1 Tasks)
- [x] Remove tier selection UI completely ✅ COMPLETE
- [x] Replace with Ollama status indicator ✅ COMPLETE
- [x] Verify no breaking changes to existing functionality ✅ COMPLETE

### Milestone 2: Repository Layer (During Phase 1)
- [ ] Refactor VideoEntryRepository.create()
- [ ] Add validation to all repository methods
- [ ] Standardize error handling
- [ ] Extract duplicate code

### Milestone 3: Service Layer (During Phase 2)
- [ ] Extract OllamaAvailabilityService
- [ ] Create AIConfiguration module
- [ ] Simplify AICoordinator
- [ ] Remove tier management logic

### Milestone 4: UI Layer (During Phase 3)
- [ ] Split sidepanel.js into modules
- [ ] Refactor state management
- [ ] Standardize naming conventions
- [ ] Improve separation of concerns

### Milestone 5: Documentation & Testing (Ongoing)
- [ ] Add JSDoc to all public APIs
- [ ] Achieve 80%+ test coverage
- [ ] Document all architectural decisions
- [ ] Create developer onboarding guide

---

## Success Metrics

### Code Quality Metrics
- [ ] No files >500 lines
- [ ] No functions >50 lines
- [ ] No code duplication (DRY)
- [ ] Consistent naming conventions
- [ ] 80%+ test coverage

### User Experience Metrics
- [ ] No tier selection visible to users
- [ ] Clear Ollama status indicator
- [ ] No console errors after refactoring
- [ ] Existing features work unchanged

### Developer Experience Metrics
- [ ] All public APIs documented
- [ ] Clear separation of concerns
- [ ] Easy to add new features
- [ ] Fast development workflow (no build tools)

---

## Notes & Decisions

### Design Decisions Made

**Decision 1: No User-Facing Tiers**
- **Rationale**: Tier system was development tracking only
- **Impact**: Simplifies UI, removes cognitive load
- **Trade-off**: None - improves UX

**Decision 2: Ollama as Prerequisite**
- **Rationale**: AI features are core to the value proposition
- **Impact**: Users must install Ollama to use AI features
- **Trade-off**: Setup friction vs feature quality
- **Mitigation**: Provide clear setup guide

**Decision 3: Gradual Refactoring**
- **Rationale**: Maintain working system during development
- **Impact**: Refactoring happens in phases with checkpoints
- **Trade-off**: Slower vs safer refactoring

**Decision 4: Keep Vanilla JavaScript**
- **Rationale**: Zero build complexity (instant reload)
- **Impact**: No transpilation, no bundling
- **Trade-off**: Manual module management vs instant workflow

### Open Questions

1. **Alias Removal Timeline**: When to remove deprecated field aliases (url/canonicalUrl)?
   - **Answer**: Keep for backward compatibility, add deprecation notices

2. **Error Handling Strategy**: Throw errors or return error objects?
   - **Answer**: Standardize on throwing errors, document in README

3. **Test Framework**: Continue with current setup or introduce testing framework?
   - **Answer**: Keep simple test runner (run-all.js), add more tests

4. **Database Migration Rollback**: How to handle failed migrations?
   - **Answer**: Document rollback steps, test thoroughly before release

---

## Blockers & Dependencies

### Current Blockers
- None identified

### Dependencies for Implementation
1. Complete this audit before starting Phase 1 tasks
2. Ollama installation for local testing
3. Sample v2 data for migration testing

---

## Change Log

### 2025-10-16 - Initial Audit
- Created refactoring checklist
- Identified critical issues (tier UI removal)
- Documented code smells in repositories and services
- Planned migration path for tier UI removal
- Set up refactoring milestones
- Defined success metrics

### 2025-10-16 - Task 002 Complete: Tier UI Removal
- ✅ Removed all tier selection UI elements from sidepanel.html
- ✅ Replaced tier CSS classes with AI status classes
- ✅ Removed `currentTier` state from SidePanelInterface
- ✅ Replaced all tier checks with `ollamaStatus.connected` checks
- ✅ Updated all message payloads to use `aiEnabled` instead of `tier`
- ✅ Replaced `updateTierStatus()`/`updateTierDisplay()` with Ollama-specific methods
- ✅ Updated all HTML/JS comments referencing tiers
- ✅ Verified: 0 tier references remain (grep search clean)
- ✅ JavaScript syntax validated successfully

---

**Status Summary**:
- ✅ **Audit Complete**: All major issues identified
- ✅ **Milestone 1 Complete**: Tier UI removal finished
- 📝 **Documented**: Migration paths and decision rationale clear
- 🚀 **Ready for Phase 1**: No blockers to implementation

**Next Steps**:
1. ✅ ~~Execute Task 002: Remove Existing Tier Selection UI~~ COMPLETE
2. Execute Task 003: Create Category Entity & JSON Schema
3. Begin foundation refactoring during repository creation
4. Update this checklist after each refactoring checkpoint
