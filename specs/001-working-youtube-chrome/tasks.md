# Implementation Tasks: Working YouTube Video Collections Extension

**Feature Branch**: `001-working-youtube-chrome`  
**Date**: 2025-10-08  
**Generated From**: Phase 1 contracts, data model, and quickstart scenarios  
**Structure**: Frontend/Backend separation for parallel development

---

## Task Organization

**Frontend Tasks**: React popup UI, options page, user-facing components  
**Backend Tasks**: Chrome service worker, content scripts, data services  
**Contract Tasks**: Schema validation, message handling, API integration  
**Integration Tasks**: End-to-end workflows, testing, deployment

**Parallel Execution**: Tasks marked `[P]` can proceed simultaneously without file conflicts.

---

## Phase 3: Contract Foundation (Tasks 1-8)

### Task 1: Contract Validation Setup `[P]`

**Scope**: Implement JSON Schema validation for all message contracts  
**Files**: `backend/src/lib/validation.ts`, `backend/tests/contract/`  
**Acceptance**: All contract schemas validate sample payloads successfully  
**Dependencies**: None  
**Estimate**: 2 hours

**Implementation Notes**:

- Set up Ajv JSON Schema validator
- Create validation functions for each contract (messages, content-script, ollama, sync-export)
- Write contract test suite with valid/invalid payload examples
- Ensure TypeScript interfaces align with JSON schemas

### Task 2: Extension Messaging Infrastructure `[P]` ✅ **COMPLETED**

**Scope**: Runtime message passing between popup, background, content scripts  
**Files**: `backend/src/lib/messaging.ts`, `frontend/src/lib/messaging.ts`  
**Acceptance**: Type-safe message sending/receiving with error handling  
**Dependencies**: Task 1  
**Estimate**: 3 hours | **Actual**: 2.5 hours

**Implementation Completed**:
- ✅ Implemented ExtensionMessage union type handling with runtime validation
- ✅ Added comprehensive message validation at all runtime boundaries
- ✅ Created async request/response patterns for popup ↔ background communication
- ✅ Implemented proper message routing for different extension contexts (background/popup/content)
- ✅ Added retry logic with exponential backoff for failed messages
- ✅ Built MessageBuilder utilities for type-safe message construction
- ✅ Created FrontendMessaging class and React hooks for UI integration
- ✅ All 17 messaging tests passing (100% coverage)

**Files Delivered**:
- `backend/src/lib/messaging.ts` - ExtensionMessageRouter, message builders, error handling
- `frontend/src/lib/messaging.ts` - Frontend messaging utilities and React hooks  
- `tests/contract/messaging.test.ts` - Comprehensive test suite (17 tests)

### Task 3: IndexedDB Data Access Layer `[P]` ✅ **COMPLETED**

**Scope**: CRUD operations for all entities using idb wrapper  
**Files**: `backend/src/models/`, `backend/src/services/database.ts`  
**Acceptance**: All entities can be created, read, updated, deleted with proper indexing  
**Dependencies**: None  
**Estimate**: 4 hours | **Actual**: 4 hours

**Implementation Completed**:

- ✅ Set up IndexedDB stores for all 7 entities from data model with proper schema
- ✅ Implemented proper indexes (byYoutubeId, byUpdatedAt, byWatchStatus, etc.)
- ✅ Created comprehensive repository pattern for each entity with full CRUD operations
- ✅ Handled schema migrations and version upgrades with proper database initialization
- ✅ Added transaction support for data consistency in complex operations
- ✅ Implemented uniqueness constraints (YouTube ID, collection names, sync providers)
- ✅ Built search functionality across video content and insights
- ✅ Added relationship management for many-to-many video-collection links
- ✅ Comprehensive test coverage with 34 passing tests (100% coverage)

**Files Delivered**:
- `backend/src/services/database.ts` - Database schema and initialization
- `backend/src/models/VideoEntryRepository.ts` - Video entry CRUD with search and deduplication
- `backend/src/models/CollectionRepository.ts` - Collection management with statistics
- `backend/src/models/VideoCollectionLinkRepository.ts` - Many-to-many relationship handling
- `backend/src/models/InsightBundleRepository.ts` - AI insights with provenance tracking
- `backend/src/models/UserPreferencesRepository.ts` - Singleton preferences management
- `backend/src/models/RefreshLedgerRepository.ts` - AI refresh quota tracking
- `backend/src/models/SyncProfileRepository.ts` - Cloud sync configuration
- `backend/src/models/index.ts` - Repository exports and type definitions
- `tests/database/database.test.ts` - Comprehensive test suite (34 tests)

### Task 4: YouTube Content Script Foundation `[P]`

**Scope**: Inject into YouTube pages and extract video metadata  
**Files**: `backend/src/content/youtube-extractor.ts`  
**Acceptance**: Can extract video ID, title, channel, duration, and player state  
**Dependencies**: Task 2  
**Estimate**: 3 hours

**Implementation Notes**:

- Handle ytInitialPlayerResponse parsing
- Set up video element event listeners (timeupdate, ended, etc.)
- Implement watch percentage calculation with 10-second throttling
- Graceful fallback for YouTube layout changes

### Task 5: Ollama HTTP Client `[P]`

**Scope**: Local API integration with streaming support  
**Files**: `backend/src/services/ollama-client.ts`  
**Acceptance**: Can generate insights with progress streaming and error handling  
**Dependencies**: Task 1  
**Estimate**: 3 hours

**Implementation Notes**:

- Implement streaming consumption with ReadableStream
- Handle connection failures and timeout scenarios  
- Support both generate and chat endpoints
- Request cancellation when user navigates away

### Task 6: Chrome MV3 Service Worker Setup `[P]`

**Scope**: Background script with message handling and keep-alive  
**Files**: `backend/src/background/index.ts`, `backend/src/background/handlers.ts`  
**Acceptance**: Service worker processes messages and maintains active state  
**Dependencies**: Task 2, Task 3  
**Estimate**: 2 hours

**Implementation Notes**:

- Set up chrome.alarms keep-alive pattern
- Route incoming messages to appropriate handlers
- Handle chrome.scripting.executeScript for content injection
- Implement proper error boundaries and logging

### Task 7: Frontend React Foundation `[P]`

**Scope**: Base popup UI with Tailwind styling and routing  
**Files**: `frontend/src/components/`, `frontend/src/pages/`, `frontend/src/App.tsx`  
**Acceptance**: Popup opens with navigation between capture, library, and settings views  
**Dependencies**: Task 2  
**Estimate**: 4 hours

**Implementation Notes**:

- Set up React Router for single-page popup navigation
- Implement responsive layout with Tailwind CSS
- Create reusable UI components (buttons, forms, cards, etc.)
- Handle popup lifecycle and cleanup

### Task 8: Vite Extension Build Pipeline `[P]`

**Scope**: Development and production build with live reload  
**Files**: `vite.config.ts`, `extension.config.ts`, `package.json`, `manifest.json`  
**Acceptance**: `pnpm dev:extension` provides live reload, `pnpm build:extension` creates production bundle  
**Dependencies**: None  
**Estimate**: 2 hours

**Implementation Notes**:

- Configure vite-plugin-web-extension for MV3
- Set up separate builds for frontend and backend
- Implement proper asset handling and chunking
- Ensure manifest.json templating works correctly

---

## Phase 4: Core Features (Tasks 9-18)

### Task 9: Video Capture Workflow

**Scope**: Save YouTube videos from popup with collection selection  
**Files**: `frontend/src/pages/Capture.tsx`, `backend/src/services/video-capture.ts`  
**Acceptance**: Users can save videos with metadata, tags, notes, and collection assignment  
**Dependencies**: Task 3, Task 4, Task 6, Task 7  
**Estimate**: 4 hours

### Task 10: Duplicate Detection and Merge

**Scope**: Prevent duplicate saves and allow entry updates  
**Files**: `backend/src/services/duplicate-detection.ts`  
**Acceptance**: Same YouTube URL shows existing entry and allows updates instead of creating duplicates  
**Dependencies**: Task 9  
**Estimate**: 2 hours

### Task 11: Watch Progress Tracking

**Scope**: Monitor playback and update watch status  
**Files**: `backend/src/content/watch-tracker.ts`, `backend/src/services/watch-status.ts`  
**Acceptance**: Watch percentage and status update based on research thresholds (unwatched/in-progress/watched)  
**Dependencies**: Task 4, Task 6  
**Estimate**: 3 hours

### Task 12: AI Insight Generation

**Scope**: Generate summaries, takeaways, and Q&A using Ollama  
**Files**: `backend/src/services/insight-generator.ts`, `backend/src/templates/prompts.ts`  
**Acceptance**: Creates InsightBundle with streaming progress feedback to popup  
**Dependencies**: Task 5, Task 6  
**Estimate**: 4 hours

### Task 13: Insight Refresh with Quota Control

**Scope**: Manual refresh with 3-per-hour limit enforcement  
**Files**: `backend/src/services/refresh-limiter.ts`  
**Acceptance**: Users can refresh insights up to limit with clear messaging when blocked  
**Dependencies**: Task 12  
**Estimate**: 2 hours

### Task 14: Collection Management

**Scope**: Create, rename, delete, and organize collections  
**Files**: `frontend/src/pages/Collections.tsx`, `backend/src/services/collection-manager.ts`  
**Acceptance**: Full CRUD operations on collections with video assignment/removal  
**Dependencies**: Task 3, Task 7  
**Estimate**: 3 hours

### Task 15: Library Search and Filtering

**Scope**: Real-time search across saved videos with collection filters  
**Files**: `frontend/src/pages/Library.tsx`, `frontend/src/components/SearchFilters.tsx`  
**Acceptance**: Sub-150ms search latency with keyword, collection, and watch status filters  
**Dependencies**: Task 3, Task 7  
**Estimate**: 4 hours

### Task 16: Video Entry Detail View

**Scope**: Full video information with insights display and editing  
**Files**: `frontend/src/components/VideoEntry.tsx`, `frontend/src/pages/VideoDetail.tsx`  
**Acceptance**: Shows complete metadata, AI insights, and allows note/tag editing  
**Dependencies**: Task 7, Task 12  
**Estimate**: 3 hours

### Task 17: User Preferences and Settings

**Scope**: Extension configuration with AI depth and notification controls  
**Files**: `frontend/src/pages/Settings.tsx`, `backend/src/services/preferences.ts`  
**Acceptance**: Users can configure default collection, AI insight depth, and notification preferences  
**Dependencies**: Task 3, Task 7  
**Estimate**: 2 hours

### Task 18: Cloud Sync Foundation

**Scope**: OAuth integration and manual export for Google Drive/Dropbox  
**Files**: `backend/src/services/sync/`, `frontend/src/pages/SyncSettings.tsx`  
**Acceptance**: Users can authenticate and manually export library to cloud storage  
**Dependencies**: Task 3, Task 7  
**Estimate**: 5 hours

---

## Phase 5: Integration & Polish (Tasks 19-25)

### Task 19: Error Handling and User Feedback

**Scope**: Graceful error states with actionable user messaging  
**Files**: `frontend/src/components/ErrorBoundary.tsx`, `frontend/src/lib/notifications.ts`  
**Acceptance**: All error scenarios from quickstart guide handled with clear recovery actions  
**Dependencies**: All previous tasks  
**Estimate**: 3 hours

### Task 20: Loading States and Progress Indicators

**Scope**: Smooth UX during async operations  
**Files**: `frontend/src/components/LoadingSpinner.tsx`, `frontend/src/hooks/useAsyncState.ts`  
**Acceptance**: Users see appropriate loading feedback for all background operations  
**Dependencies**: Task 7, Task 12  
**Estimate**: 2 hours

### Task 21: Offline Functionality Validation

**Scope**: Ensure extension works without network connectivity  
**Files**: Cross-cutting changes to handle offline scenarios  
**Acceptance**: Core capture, search, and management work offline; sync shows appropriate messaging  
**Dependencies**: Task 18  
**Estimate**: 2 hours

### Task 22: Performance Optimization

**Scope**: Meet performance goals from technical context  
**Files**: Performance analysis and optimization across all components  
**Acceptance**: Popup <500ms load, search <150ms latency, memory <150MB  
**Dependencies**: All feature tasks  
**Estimate**: 3 hours

### Task 23: Contract Test Suite

**Scope**: Comprehensive validation of all message contracts  
**Files**: `backend/tests/contract/`, `frontend/tests/contract/`  
**Acceptance**: All contract schemas pass validation with edge case coverage  
**Dependencies**: Task 1, all message implementations  
**Estimate**: 2 hours

### Task 24: Integration Test Scenarios

**Scope**: End-to-end automation for quickstart acceptance scenarios  
**Files**: `tests/integration/`, Playwright test setup  
**Acceptance**: All 7 quickstart scenarios can be automated and pass consistently  
**Dependencies**: All feature tasks  
**Estimate**: 4 hours

### Task 25: Production Build and Packaging

**Scope**: Final extension bundle with proper versioning and assets  
**Files**: Build pipeline refinements, icon assets, store submission preparation  
**Acceptance**: Extension loads in Chrome with all features working, passes Chrome Web Store review requirements  
**Dependencies**: All previous tasks  
**Estimate**: 2 hours

---

## Execution Strategy

### Parallel Development Tracks

**Track A (Backend Focus)**:
Tasks 1, 3, 4, 5, 6 → 9, 10, 11, 12, 13 → 18, 21

**Track B (Frontend Focus)**:
Tasks 2, 7, 8 → 14, 15, 16, 17 → 19, 20

**Track C (Integration)**:
Tasks 23, 24, 25 (after Track A and B completion)

### Risk Mitigation

1. **Contract First**: Tasks 1-2 establish type safety foundation
2. **Incremental Testing**: Each task includes acceptance criteria and validation
3. **Performance Monitoring**: Task 22 validates against stated goals throughout
4. **Constitution Compliance**: Each task references relevant principles (P1-P5)

### Success Metrics

- **100% contract coverage** with schema validation
- **7/7 quickstart scenarios** automated and passing
- **Performance targets met** in 95% of test runs
- **Zero blocking errors** in core workflows
- **Constitution principles** evident in implementation

---

**Total Estimated Effort**: 65 hours  
**Parallel Execution**: Can reduce to ~40 hours with 2 developers  
**Critical Path**: Backend data layer → Core features → Integration testing

Ready to begin implementation following this task breakdown! 🚀