# Tasks: Project Architecture Realignment

**Input**: Design documents from `/specs/002-realign-project-architecture/`
**Prerequisites**: plan.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅

## Implementation Strategy

**Core Principle**: **Enhance, Don't Replace** - Preserve all existing functionality while progressively adding YouTube Knowledge Shelf capabilities

**Existing Assets to Preserve**:
- ✅ 8 AI services (2000+ lines) converted to vanilla JavaScript
- ✅ Core extension files (popup.html/js, background.js, content.js)  
- ✅ 35 validation tests passing
- ✅ Chrome MV3 compliance and direct loading capability
- ✅ IndexedDB data persistence and existing user data

**Enhancement Approach**: Three-tier progressive implementation that maintains backward compatibility

## Phase 3.1: Foundation & Assessment
**Goal**: Establish enhancement framework without disrupting existing functionality

- [ ] **T001** [P] **Enhanced Validation Suite Setup** - Extend existing `tests/validate-extension.js` with new architecture validation functions (preserve existing 35 tests)
- [ ] **T002** [P] **Enhanced CSS Design System** - Create `styles/design-system.css` with YouTube Knowledge Shelf variables and components (non-breaking addition)

## Phase 3.2: Data Layer Enhancement (Non-Disruptive)
**Goal**: Extend existing repositories with new schema while preserving all current data

- [ ] **T003** [P] **VideoEntry Schema Extension** - Enhance existing `models/VideoEntryRepository.js` with backward-compatible schema v2 fields (aiInsights, connections, uiMetadata)
- [ ] **T004** [P] **Collection Hierarchy Support** - Extend existing `models/CollectionRepository.js` with hierarchy fields and methods (preserves existing collections)  
- [ ] **T005** [P] **UserQuery Repository** - Create new `models/UserQueryRepository.js` for Tier 3 conversational features (new file, no conflicts)
- [ ] **T006** [P] **KnowledgeConnection Repository** - Create new `models/KnowledgeConnectionRepository.js` for enhanced relationship mapping (new file)
- [ ] **T007** **Database Migration Manager** - Create `lib/DatabaseMigration.js` to handle seamless v1→v2 schema upgrade without data loss

## Phase 3.3: UI Layer Modernization (Tier 1 Enhanced)
**Goal**: Transform existing interfaces to YouTube Knowledge Shelf design while maintaining current functionality

- [ ] **T008** **Popup Interface Enhancement** - Modernize existing `popup.html` and `popup.js` with:
  - YouTube Knowledge Shelf branding and design system
  - Context-aware interface (YouTube vs non-YouTube pages)  
  - Enhanced capture form with manual organization features
  - Preserve all existing capture functionality
  
- [ ] **T009** [P] **Navigation Header Component** - Create reusable navigation component in `popup.js` with library/dashboard/settings access (enhance existing structure)

- [ ] **T010** [P] **Enhanced Search Interface** - Upgrade existing search functionality in popup with advanced filtering and sorting (preserve basic search)

## Phase 3.4: New Interface Development (Additive)
**Goal**: Add new interfaces without modifying existing core functionality

- [ ] **T011** [P] **Side Panel Foundation** - Create new `sidepanel.html` and `sidepanel.js` for Chrome extension side panel API integration
- [ ] **T012** [P] **Management Dashboard** - Create new `dashboard.html` and `dashboard.js` for comprehensive video library management
- [ ] **T013** [P] **Keyboard Shortcuts Handler** - Create new `lib/KeyboardShortcuts.js` for accessibility and power-user features (non-intrusive addition)

## Phase 3.5: AI Integration Layer (Tier 2 Enhanced)  
**Goal**: Expose existing AI services through enhanced UI without modifying core AI functionality

- [ ] **T014** **AI Service Coordinator** - Create new `services/AICoordinator.js` to orchestrate existing AI services (DynamicSummarizer, ConnectionDiscovery, etc.) for UI integration
- [ ] **T015** **Ollama Detection Service** - Create new `services/OllamaDetection.js` for real-time AI availability monitoring and graceful degradation  
- [ ] **T016** **Enhanced Popup AI Integration** - Extend `popup.js` to display AI insights, processing status, and natural language input processing (conditional enhancement)
- [ ] **T017** **AI Processing Status Manager** - Create new `lib/AIStatusManager.js` for user-friendly AI processing feedback across all interfaces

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
**Group B** (New Interface Files): T011, T012, T013  
**Group C** (AI Service Wrappers): T018, T019, T020, T021
**Group D** (Testing Suites): T025, T026, T027, T028
**Group E** (Documentation): T030, T031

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