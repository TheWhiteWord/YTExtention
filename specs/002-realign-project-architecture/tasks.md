# Tasks: Project Architecture Realignment

**Input**: Design documents from `/specs/002-realign-project-architecture/`

**Prerequisites**: plan.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅

## Execution Flow (main)

```bash
1. Load plan.md from feature directory ✅
   → Tech stack: Vanilla JavaScript, Chrome Extension MV3, IndexedDB, Ollama
   → Structure: Chrome extension (root level files with services/, models/, lib/)
2. Load design documents ✅:
   → data-model.md: Enhanced VideoEntry, Collection, UserQuery, KnowledgeConnection
   → contracts/: Extension messages, UI interfaces  
   → research.md: Progressive enhancement decisions, interface architecture
3. Generate tasks by category:
   → Foundation: Testing framework, design system
   → Tests: Contract tests, tier validation
   → Core: Data layer enhancement, UI modernization
   → Integration: AI coordination, background services
   → Polish: Documentation, deployment validation
4. Apply task rules:
   → Different files = [P] for parallel execution
   → Enhanced existing files = sequential for safety
   → Tests before implementation (TDD approach)
5. Task dependencies: Foundation → Data Safety → UI Enhancement
```

## Implementation Strategy

**Core Principle**: **Enhance, Don't Replace** - Preserve all existing functionality while progressively adding YouTube Knowledge Shelf capabilities

**Existing Assets to Preserve**:

- ✅ 8 AI services (2000+ lines) converted to vanilla JavaScript
- ✅ Core extension files (popup.html/js, background.js, content.js)  
- ✅ 35 validation tests passing
- ✅ Chrome MV3 compliance and direct loading capability
- ✅ IndexedDB data persistence and existing user data

**Enhancement Approach**: Three-tier progressive implementation that maintains backward compatibility

## Format: `[ID] [P?] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- Include exact file paths in descriptions

## Phase 3.1: Foundation & Assessment (PRIORITY START HERE)

**Goal**: Establish enhancement framework without disrupting existing functionality

- [x] **T001** [P] **Enhanced Validation Suite Setup** - Extend existing `tests/validate-extension.js` with new architecture validation functions (preserve existing 35 tests)
- [x] **T002** [P] **Enhanced CSS Design System** - Create `styles/design-system.css` with YouTube Knowledge Shelf variables and components (non-breaking addition)

## Phase 3.2: Data Layer Enhancement (Non-Disruptive)
**Goal**: Extend existing repositories with new schema while preserving all current data

- [x] **T003** [P] **VideoEntry Schema Extension** - Enhance existing `models/VideoEntryRepository.js` with backward-compatible schema v2 fields (aiInsights, connections, uiMetadata)
- [x] **T004** [P] **Collection Hierarchy Support** - Extend existing `models/CollectionRepository.js` with hierarchy fields and methods (preserves existing collections)  
- [x] **T005** [P] **UserQuery Repository** - Create new `models/UserQueryRepository.js` for Tier 3 conversational features (new file, no conflicts)
- [x] **T006** [P] **KnowledgeConnection Repository** - Create new `models/KnowledgeConnectionRepository.js` for enhanced relationship mapping (new file)
- [x] **T007** **Database Schema Simplification** - Simplified data layer to work directly with v2 schema (no migration needed for development environment)

## Phase 3.3: UI Layer Modernization (Tier 1 Enhanced)
**Goal**: Transform existing interfaces to YouTube Knowledge Shelf design while maintaining current functionality

- [x] **T008** **Popup Interface Enhancement (PRIORITY)** - Modernize existing `popup.html` and `popup.js` with YouTube Knowledge Shelf branding, context-aware interface, enhanced capture form (preserve all existing functionality)
  
- [x] **T009** [P] **Navigation Header Component** - Create reusable navigation component in `popup.js` with library/dashboard/settings access (enhance existing structure)

- [x] **T010** [P] **Enhanced Search Interface** - Upgrade existing search functionality in popup with advanced filtering and sorting (preserve basic search)

## Phase 3.4: Contract Tests First (TDD - MUST FAIL BEFORE IMPLEMENTATION)

**CRITICAL: These tests MUST be written and MUST FAIL before ANY implementation**

- [x] **T011** [P] **Extension Message Contract Tests** - Create `tests/contract/extension-messages.test.js` validating all message schemas from `contracts/extension-messages.json`
- [x] **T012** [P] **UI Interface Contract Tests** - Create `tests/contract/ui-interfaces.test.js` validating tier status, video capture, search, and chat interfaces from `contracts/ui-interfaces.json`
- [x] **T013** [P] **Three-Tier Integration Tests** - Create `tests/integration/tier-progression.test.js` validating smooth transitions between tiers
- [x] **T014** [P] **AI Service Integration Tests** - Create `tests/integration/ai-coordination.test.js` testing existing AI service integration with new UI layer

## Phase 3.5: New Interface Development (Additive)
**Goal**: Add new interfaces without modifying existing core functionality

- [x] **T015** [P] **Side Panel Foundation** - Create new `sidepanel.html` and `sidepanel.js` for Chrome extension side panel API integration
- [x] **T016** [P] **Management Dashboard** - Create new `dashboard.html` and `dashboard.js` for comprehensive video library management
- [x] **T017** [P] **Keyboard Shortcuts Handler** - Create new `lib/KeyboardShortcuts.js` for accessibility and power-user features (non-intrusive addition)

## Phase 3.5: AI Integration Layer (Tier 2 Enhanced)  
**Goal**: Expose existing AI services through enhanced UI without modifying core AI functionality unless necessary or an improvement

- [x] **T014** **AI Service Coordinator** - Create new `services/AICoordinator.js` to orchestrate existing AI services (DynamicSummarizer, ConnectionDiscovery, etc.) for UI integration
- [x] **T015** **Ollama Detection Service** - Create new `services/OllamaDetection.js` for real-time AI availability monitoring and graceful degradation  
- [x] **T016** **Enhanced Popup AI Integration** - Extend `popup.js` to display AI insights, processing status, and natural language input processing (conditional enhancement)
- [x] **T017** **AI Processing Status Manager** - Implemented `lib/AIStatusManager.js` with snapshot sync, runtime bridge, and popup/sidepanel UI integrations for unified AI feedback

## Phase 3.6: Advanced Intelligence Features (Tier 3)
**Goal**: Add conversational capabilities using existing AI architecture

- [ ] **T018** [P] **Conversational Query Engine** - Create new `services/QueryEngine.js` leveraging existing AI services for natural language video queries
- [ ] **T019** [P] **Chat Interface Component** - Create reusable chat interface component for side panel and dashboard integration
- [ ] **T020** **Learning Path Discovery** - Create new `services/LearningPathService.js` using existing ConnectionDiscovery and SimilarityMatcher services
- [ ] **T021** **Knowledge Synthesis Engine** - Create new `services/KnowledgeSynthesis.js` for cross-video insight generation using existing AI services

## Phase 3.7: Enhanced Background Integration
**Goal**: Upgrade background service coordination without disrupting existing message handling

- [ ] **T022** **Enhanced Message Router** - Extend existing `lib/messaging.js` with new three-tier message types while preserving existing message handling
- [ ] **T023** **Background Service Coordinator** - Enhance existing `background.js` to orchestrate new services while maintaining existing functionality  
- [ ] **T024** **Content Script Enhancement** - Extend existing `content.js` with enhanced metadata extraction for new UI features (preserve existing YouTube integration)

## Phase 3.8: Testing & Validation
**Goal**: Comprehensive testing of enhanced functionality while preserving existing test coverage

- [ ] **T025** [P] **Tier 1 Enhanced Functionality Tests** - Create new test scenarios for enhanced basic functionality in `tests/tier1-validation.js`
- [ ] **T026** [P] **Tier 2 AI Integration Tests** - Create AI service integration tests in `tests/tier2-validation.js` using existing AI service architecture
- [ ] **T027** [P] **Tier 3 Conversational Tests** - Create advanced intelligence tests in `tests/tier3-validation.js`  
- [ ] **T028** **Migration & Compatibility Tests** - Create data migration and backward compatibility validation in `tests/migration-validation.js`
- [ ] **T029** **Performance Benchmarking** - Create performance validation suite in `tests/performance-validation.js` ensuring all tier targets are met

## Phase 3.9: Documentation & Deployment
**Goal**: Update documentation and ensure smooth deployment without service interruption

- [ ] **T030** [P] **Enhanced README Documentation** - Update existing `README.md` with YouTube Knowledge Shelf features and three-tier usage guide
- [ ] **T031** [P] **Quickstart Validation** - Execute complete `quickstart.md` validation scenarios to ensure all tiers function correctly
- [ ] **T032** **Extension Manifest Enhancement** - Update `manifest.json` with any new permissions needed for side panel and enhanced features (minimal changes)
- [ ] **T033** **Deployment Validation** - Final end-to-end testing in clean Chrome environment using `install.sh` process

## Task Dependencies

### Sequential Dependencies
- **T007 → T003,T004**: Migration manager before schema changes
- **T008 → T009**: Core popup before navigation components
- **T014 → T016**: AI coordinator before popup AI integration
- **T022 → T023**: Message router before background coordination

### Phase Dependencies  
- **Phase 3.1** → **Phase 3.2**: Foundation before data changes
- **Phase 3.2** → **Phase 3.3**: Data layer before UI changes
- **Phase 3.5** → **Phase 3.6**: Tier 2 before Tier 3 features
- **Phase 3.7**: Requires completion of Phases 3.2-3.6
- **Phase 3.8**: Requires completion of Phases 3.3-3.7

### Parallel Execution Groups

**Group A** (Independent Data Extensions): T003, T004, T005, T006

**Group B** (New Interface Files): T015, T016, T017  

**Group C** (Contract Tests - Must Fail First): T011, T012, T013, T014

**Group D** (AI Service Wrappers): T022, T023, T024, T025

**Group E** (Testing Suites): T029, T030, T031, T032

**Group F** (Documentation): T034, T035

## Priority Implementation Order

### Phase A: Critical Foundation (START HERE)

**T001** [P] Enhanced Validation Suite Setup

**T002** [P] Enhanced CSS Design System

**T007** Database Migration Manager (PRIORITY)

### Phase B: Core UI Enhancement

**T008** Popup Interface Enhancement (PRIORITY)

**T009** [P] Navigation Header Component

### Phase C: Contract Tests (TDD - MUST FAIL FIRST)

**T011-T014** [P] All contract and integration tests

## Parallel Example

```bash
# Launch Foundation Tasks (T001, T002) together:
Task: "Enhanced Validation Suite Setup in tests/validate-extension.js"
Task: "Enhanced CSS Design System in styles/design-system.css"

# After T007 completes, launch data extensions:
Task: "VideoEntry Schema Extension in models/VideoEntryRepository.js"
Task: "Collection Hierarchy Support in models/CollectionRepository.js"
Task: "UserQuery Repository in models/UserQueryRepository.js"
Task: "KnowledgeConnection Repository in models/KnowledgeConnectionRepository.js"
```

## Risk Mitigation & Code Organization

### Preservation Strategies
- **No Modification** of existing AI services (services/*.js) - only create coordinating wrappers
- **Additive Schema Changes** only - no existing field modifications in repositories
- **Conditional Enhancement** - new features activate only when explicitly enabled
- **Git Version Control** - master branch preserves original working state for easy reversion

### Clean Environment Maintenance  
- **New Files Only** for major features to avoid merge conflicts
- **Modular Enhancement** - each tier can be developed/tested independently  
- **Incremental Integration** - each phase delivers working functionality
- **Existing Test Preservation** - all current 35 tests must continue passing

### Code Organization Principles
- **Namespace Separation** - new classes use clear prefixes (Enhanced*, Knowledge*, AI*)
- **Configuration-Driven** - feature flags control tier activation and UI variations
- **Service Composition** - new services wrap/coordinate existing services rather than replace
- **Interface Consistency** - unified API patterns across new and existing components

## Success Criteria

### ✅ **Zero Disruption**: All existing functionality continues to work exactly as before
### ✅ **Progressive Enhancement**: Each tier provides complete value independently  
### ✅ **Performance Maintained**: All existing performance characteristics preserved or improved
### ✅ **Data Integrity**: Seamless migration with zero data loss
### ✅ **Testing Coverage**: All existing tests pass + comprehensive new test coverage
### ✅ **Constitutional Compliance**: All principles (P1-P5) satisfied throughout implementation
### ✅ **Clean Codebase**: Well-organized, maintainable code structure with clear separation of concerns

## Execution Notes

- **Commit Strategy**: Commit after each task completion for granular rollback capability
- **Testing Strategy**: Run existing validation suite after each phase to ensure no regressions
- **Development Workflow**: Maintain instant edit-reload cycles throughout implementation
- **User Experience**: Extension remains fully functional and installable after every completed task
- **Version Control**: Use git branches for experimental features with easy merging back to main

This task list transforms the existing extension into the YouTube Knowledge Shelf vision while maintaining a clean, organized development environment and minimizing disruption to proven functionality.