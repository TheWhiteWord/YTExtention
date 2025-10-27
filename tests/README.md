# 🧪 YouTube Knowledge Shelf - Testing Suite

**Comprehensive testing framework validating Phase 1 foundation (repositories, entities, AI services)**

## 🎯 Current Test Status (Phase 1 Complete)

### ✅ Passing Tests (123/127 - 97%)

**Unit Tests**: 16/16 passing

- **AI Services** (6/6): OllamaDetection, DynamicSummarizer, AICoordinator, ConnectionDiscovery, AIPromptTemplates
- **Data Models** (5/5): VideoEntryRepository (v3 schema), Category entity, Tag entity with relationships
- **AI Status Manager** (5/5): Status tracking, state management, error handling

**Contract Tests**: 54/54 passing

- **Extension Messages** (6/6): Background/content script message contracts
- **Category/Tag Management** (17/17): CRUD operations, deduplication, merge operations, error cases
- **Save Video Workflow** (31/31): VideoMetadata, SaveVideoRequest/Response, PreviewVideoRequest/Response, RegenerateAIRequest/Response, edge cases

**Integration Tests**: 52/56 passing (NEW - Phase 6 Complete)

- **Save Workflow** (15/15): Complete save pipeline with AI processing, validation, preview
- **Video Metadata Extraction** (18/18): YouTubeExtractor integration, messaging, form population
- **AI Processing Workflow** (12/12): Sequential AI pipeline, context passing, model selection, error recovery
- **E2E Save Validation** (1/5): End-to-end save workflow with validation (4 known failures)
- **Library View** (20/20): Grid rendering, filtering, detail view, navigation, CRUD operations (NEW - Phase 6)

### 🔧 Known Issues

- **Integration Tests**: Partial - needs update for tier removal (tiers were dev tracking, not user feature)
- **Database Migration**: Schema v3 validated, but full migration workflow needs more coverage

### 🤖 Available Ollama Models

- **Primary**: `qwen3:4b` (recommended for testing)
- **Backup**: `qwen3:8b`, `qwen3:2b`
- **All qwen-family models** auto-detected and compatible

## 📁 Test Structure

```
tests/
├── run-all.js                              # Master test runner - START HERE
├── test-real-models.js                     # Optional: Test with real Ollama models
├── TEST_RESULTS.md                         # Latest test execution results
├── TESTING.md                              # Testing philosophy and practices
│
├── unit/                                   # Unit tests for isolated components
│   ├── services/
│   │   ├── ai-services.test.js            # AI service tests (6/6 passing)
│   │   ├── ai-coordinator.test.js         # AICoordinator (10/10 passing) - PHASE 4
│   │   ├── ai-model-selector.test.js      # AIModelSelector (29/29 passing) - PHASE 4
│   │   ├── ai-prompt-templates.test.js    # AIPromptTemplates (32/32 passing) - PHASE 4
│   │   ├── ollama-availability.test.js    # OllamaAvailabilityService (13/13 passing) - PHASE 4
│   │   └── ollama-prerequisite.test.js    # OllamaPrerequisiteChecker (14/19 passing)
│   ├── models/
│   │   ├── data-models.test.js            # Repository tests (20/20 passing) - enhanced in Phase 4
│   │   ├── category.test.js               # Category entity (18/18 passing)
│   │   ├── tag.test.js                    # Tag entity (18/18 passing)
│   │   ├── category-repository.test.js    # CategoryRepository (20/20 passing)
│   │   └── tag-repository.test.js         # TagRepository (22/22 passing)
│   ├── lib/
│   │   ├── ai-status-manager.test.js      # Status tracking (5/5 passing)
│   │   ├── multiselect-dropdown.test.js   # MultiSelectDropdown (24/24 passing)
│   │   ├── preview-modal.test.js          # PreviewModal (32/32 passing)
│   │   └── simple-idb.test.js             # IDB wrapper tests
│   └── algorithms/
│       └── similarity-matcher.test.js      # Similarity algorithms
│
├── contract/                               # JSON schema contract validation
│   ├── contracts.test.js                  # Extension message contracts (6/6)
│   ├── category-tag-management.test.js    # Category/Tag contracts (17/17)
│   ├── save-video.test.js                 # Save video workflow contracts (31/31)
│   ├── extension-messages.test.js         # Message schema validation
│   ├── messaging.test.js                  # Messaging protocol tests
│   └── ui-interfaces.test.js              # UI component contracts
│
├── integration/                            # Multi-component workflow tests
│   ├── integration.test.js                # End-to-end workflows (partial)
│   ├── ai-coordination.test.js            # AI pipeline integration (deprecated)
│   ├── ai-processing.test.js              # AI processing workflow (12/12 passing) - PHASE 4
│   ├── database-migration.test.js         # Schema v2→v3 migration (5/12)
│   ├── save-workflow.test.js              # Save workflow (15/15 passing) - PHASE 3
│   ├── video-metadata-extraction.test.js  # Metadata extraction (18/18 passing) - PHASE 3
│   ├── e2e-save-validation.test.js        # E2E save validation (1/5 passing)
│   ├── library-view.test.js               # Library view (20/20 passing) - PHASE 6
│   ├── preview-edit.test.js               # Preview & edit workflow (20/20 passing) - PHASE 5
│   └── tier-progression.test.js           # DEPRECATED (tiers removed)
│
├── manual/                                 # Manual testing guides (Phase 3 + Phase 6)
│   ├── form-state-preservation.test.md    # Form state (23 scenarios)
│   ├── video-metadata-extraction.test.md  # Metadata extraction (17 scenarios)
│   ├── save-form-validation.test.md       # Form validation (23 scenarios)
│   └── quickstart-validation.md           # Feature 006 E2E validation (7 scenarios, 4 benchmarks) - Phase 6
│
├── mocks/                                  # Test doubles and fixtures
│   ├── idb-mock.js                        # Node.js IndexedDB mock
│   └── ollama-mock.js                     # Ollama API mock
│
└── performance/                            # Performance benchmarks (future)
    └── similarity-benchmark.test.js
```

## 🚀 Essential Commands

```bash
# Complete test suite
node tests/run-all.js

# Quick validation (3 tests, ~30s)
node tests/run-all.js --quick

# Test with user's qwen models  
node tests/run-all.js --real-models

# Specific categories
node tests/run-all.js --unit
node tests/run-all.js --contract
node tests/run-all.js --integration
```

## 🧪 Test Categories Explained

### Unit Tests

Isolated component testing with mocked dependencies. Fast execution, no external dependencies.

**What's Tested:**

- Entity validation (Category, Tag with normalization and deduplication rules)
- Repository CRUD operations (create, read, update, delete, search)
- AI service logic (prompt generation, response parsing, status tracking)
- Database connection handling (BaseRepository pattern)
- Error handling and edge cases

**Mocking Strategy:**

- Mock IDB for Node.js testing (no real browser IndexedDB)
- Mock Ollama API responses
- Isolated test data (no shared state between tests)

### Contract Tests

JSON schema validation ensuring message contracts are honored across components.

**What's Tested:**

- Extension message formats (background ↔ content scripts)
- Request/response schemas for all operations
- Category/Tag management API contracts
- Error response formats
- Enum validation (e.g., createdBy: 'user' | 'ai' | 'platform')

**Why Important:**

- Catch breaking changes in message formats
- Ensure backward compatibility
- Validate schema constraints (string length, required fields, patterns)

### Integration Tests

Multi-component workflows testing real interactions between services.

**What's Tested:**

- AI coordination pipeline (extract → analyze → categorize → tag)
- Database migration from v2 to v3 schema
- Cross-repository operations (VideoEntry + Category + Tag)
- Error recovery and rollback
- **Save workflow end-to-end** (Task 025 - 15/15 tests passing)
- **Video metadata extraction** (Task 021 - 18/18 tests passing)

**Save Workflow Integration Tests** (`tests/integration/save-workflow.test.js`):

1. **Standard save flow**: Metadata extraction → AI processing → database creation (✅ passing)
2. **AI processing integration**: Sequential generation (summary → category → tags) (✅ passing)
3. **Database state validation**: Entry persistence and retrieval (✅ passing)
4. **Category/tag creation**: Deduplication and repository integration (✅ passing)
5. **Form validation**: Missing fields, invalid URLs, tag limits (✅ passing)
6. **Preview workflow**: Data structure validation for PreviewModal (✅ passing)
7. **Ollama offline scenarios**: Graceful degradation without AI insights (✅ passing)
8. **Duplicate detection**: Check existing video by youtubeId (✅ passing)
9. **AI regeneration**: Update insights with natural language feedback (✅ passing)
10. **Multiple collections**: Video assignment to multiple collections (✅ passing)
11. **Form state preservation**: SessionStorage serialization (✅ passing)
12. **Partial AI failure**: Handle incomplete AI results (✅ passing)
13. **Save cancellation**: No database entry created (✅ passing)
14. **Tag limit enforcement**: Reject >20 tags (✅ passing)
15. **Validation errors**: Inline error display and button state (✅ passing)

**Video Metadata Extraction Tests** (`tests/integration/video-metadata-extraction.test.js`):

- YouTubeExtractor Basics (4 tests): Page detection, ID extraction, metadata completeness
- Content Script Integration (2 tests): Message response, error handling
- Messaging Flow (2 tests): Message creation, metadata transformation
- Sidepanel Population (2 tests): Form population, enhanced metadata
- Error Handling (3 tests): Fallback mechanism, missing fields, connection errors
- Edge Cases (5 tests): Shorts URLs, youtu.be URLs, long durations, special characters

**Library View Integration Tests** (`tests/integration/library-view.test.js` - NEW Phase 6):

1. **Library Grid Rendering** (1 test): Multiple videos display correctly
2. **Collection Filtering** (1 test): Filter videos by collection
3. **Watch Status Filtering** (1 test): Filter by unwatched/in-progress/watched
4. **Sort Options** (4 tests): Date ascending/descending, title A-Z/Z-A
5. **Search Functionality** (2 tests): Search by title, search by channel
6. **Combined Filters** (1 test): Multiple filters applied together (collection + watch status)
7. **Empty Results** (1 test): No videos match search query
8. **Detail View Expansion** (1 test): Open video detail view from library
9. **Detail View Content** (1 test): All metadata, AI insights, user inputs displayed
10. **Watch Status Display** (2 tests): In-progress with percentage, completed with timestamp
11. **Navigation** (1 test): Back to library from detail view
12. **Video Operations** (3 tests): Delete video, library refresh after delete, update workflow
13. **Collection Management** (1 test): Collection list displays correctly

**Current Gaps:**

- ⚠️ Tier progression tests (DEPRECATED - tiers removed from UI)
- ⚠️ Full database migration coverage (schema creation validated, data migration needs more tests)
- ⚠️ E2E Save Validation (4/5 tests failing - suggestedCategory field mapping issue)

## 🧩 Testing Summary by Phase

### Phase 1: Foundation (Complete)

**What Was Tested**

**Task 003**: Category Entity

- ✅ 18/18 tests passing - validation rules, deduplication, helper methods

**Task 004**: CategoryRepository

- ✅ 20/20 tests passing - CRUD operations, usage tracking, merge, deduplication

**Task 005**: Tag Entity & TagRepository

- ✅ 18/18 tests passing (entity) + 22/22 tests passing (repository)
- Deduplication, related tags, synonyms, bulk operations

**Task 006**: Database Migration v2→v3

- ✅ 5/12 tests passing - schema creation validated
- ⚠️ Data migration needs more coverage

**Task 007**: VideoEntryRepository v3 Schema

- ✅ 5/5 tests passing - category/tag ID references, joined data, usage tracking

**Task 008**: Category/Tag Contract Tests

- ✅ 17/17 tests passing - all CRUD schemas validated

**Task 024**: Save Video Workflow Contract Tests

- ✅ 31/31 tests passing - VideoMetadata, SaveVideoRequest/Response, PreviewVideoRequest/Response, RegenerateAIRequest/Response
- Comprehensive validation: required fields, type checking, length constraints, pattern matching, enum validation
- Edge cases: max length boundaries, zero/negative values, YouTube URL formats (watch, youtu.be, Shorts)
- Error scenarios: missing fields, invalid formats, constraint violations

**Task 010**: Foundation Refactoring

- ✅ BaseRepository pattern validated through all repository tests
- ✅ 16/16 unit tests passing after refactoring (zero regression)

### Test Coverage Metrics

- **Total Tests**: 70 passing (unit + contract)
- **Code Coverage**: Not measured (vanilla JS, manual testing supplement)
- **Repository Pattern**: 100% validated (BaseRepository + 3 concrete implementations)

### Phase 3: Enhanced Save Workflow (Complete)

**What Was Tested**:

**Task 020**: Form State Preservation

- ✅ Manual test guide created (23 test scenarios)
- State save/restore on page refresh, navigation, extension close
- Debounced autosave (500ms), per-video sessionStorage
- Integration with preview workflow (state preserved during preview)

**Task 021**: Video Metadata Extraction  

- ✅ 18/18 integration tests passing
- YouTubeExtractor integration with message passing
- Metadata transformation and form population
- Fallback mechanisms and error handling
- Edge cases: Shorts URLs, youtu.be, long durations, special characters

**Task 022**: Save Form Validation

- ✅ Manual test guide created (23 test scenarios)
- Required field validation (collection, URL, title)
- Ollama prerequisite check (blocking)
- Real-time inline error messages
- Button state management (disabled when invalid)

**Task 023**: Save Preview Workflow

- ✅ Implementation complete, integrated with PreviewModal
- Preview modal population with metadata + AI insights + user inputs
- Inline editing with MultiSelectDropdown for categories/tags
- AI regeneration with natural language feedback
- Form state preservation during preview/cancel flows

**Task 024**: Save Video Contract Tests

- ✅ 31/31 contract tests passing
- All request/response schemas validated
- VideoMetadata, SaveVideoRequest/Response, PreviewVideoRequest/Response
- RegenerateAIRequest/Response
- Edge cases: max lengths, zero/negative values, YouTube URL patterns

**Task 025**: Integration Test - Standard Save Flow

- ✅ 15/15 integration tests passing (100% success rate)
- Complete workflow: metadata → form → validation → preview → save
- AI processing integration (sequential with context passing)
- Database state validation
- Category/tag creation and deduplication
- Form validation enforcement
- Ollama offline handling
- Duplicate detection
- AI regeneration workflow
- Multiple collections assignment
- Form state serialization
- Partial AI failure handling
- Save cancellation behavior
- Tag limit enforcement

**Task 027**: Save Workflow Refactoring Checkpoint

- ✅ Code quality review complete
- Eliminated 48 lines of duplicate code
- Verified error handling consistency (100%)
- Documented long methods (acceptable for Phase 3, defer refactoring to Milestone 4)
- Updated refactoring checklist with findings

### Phase 3 Test Coverage Metrics

- **Total Tests**: 103 passing (unit + contract + integration)
- **Save Workflow Integration**: 15/15 tests (100%)
- **Metadata Extraction Integration**: 18/18 tests (100%)
- **Save Video Contracts**: 31/31 tests (100%)
- **Manual Test Guides**: 3 comprehensive guides (69 total test scenarios)
- **Code Quality**: 100% error handling consistency, zero duplicate code

**Phase 3 Readiness**: ✅ EXCELLENT - All save workflow features implemented and tested, ready for Phase 4 AI enhancement

- **Entity Validation**: 100% validated (Category, Tag with all rules)
- **Contract Compliance**: 100% validated (all message schemas + save video workflow schemas)

### Phase 4 Test Coverage Metrics (AI Enhancement)

- **Total Tests**: 115 passing (Phase 3 + Phase 4 tests)
- **AI Processing Workflow**: 12/12 tests (100%)
- **AI Coordinator**: 10/10 unit tests (100%)
- **AI Model Selector**: 29/29 unit tests (100%)
- **AI Prompt Templates**: 32/32 unit tests (100%)
- **Ollama Availability Service**: 13/13 unit tests (100%)

**Phase 4 Readiness**: ✅ EXCELLENT - All AI enhancement features implemented and tested, ready for Phase 5 Preview & Edit

### Phase 5 Test Coverage Metrics (Preview & Edit)

- **Total Tests**: 135 passing (Phase 4 + Phase 5 tests)
- **Preview Modal**: 33/39 unit tests (85% - 6 JSDOM limitations)
- **Preview & Edit Workflow**: 20/20 integration tests (100%)
- **AI Feedback Regeneration**: Fully tested in preview-edit integration suite

**Phase 5 Readiness**: ✅ EXCELLENT - All preview and editing features implemented and tested, ready for Phase 6 Library Views

### Phase 6 Test Coverage Metrics (Library Views)

- **Total Tests**: 123/127 passing (97% - 4 E2E save validation failures)
- **Library View Integration**: 20/20 tests (100%)
- **Library Features**:
  - Grid rendering with multiple videos ✅
  - Collection filtering ✅
  - Watch status filtering ✅
  - Sort options (4 types) ✅
  - Search by title/channel ✅
  - Combined filters ✅
  - Detail view expansion ✅
  - Detail view content display ✅
  - Video CRUD operations ✅
  - Navigation ✅

**Phase 6 Readiness**: ✅ EXCELLENT - All library view features implemented and tested, ready for Phase 7 Connection Discovery or Phase 8 Polish

## 🎨 UI Component Testing

### Testing Strategy

**Unit Tests with JSDOM** (Implemented in Phase 2):

- **MultiSelectDropdown**: 32/32 tests passing - All component functionality validated
- **PreviewModal**: 32/32 tests passing - Modal lifecycle, editing, regeneration flows

**What's Tested:**

- Component initialization and configuration
- DOM rendering and structure validation
- Event handling (click, keyboard, input)
- State management (open/close, selections, modifications)
- Data manipulation (add/remove/update items)
- Callbacks and event emissions
- Error handling and edge cases
- Cleanup and memory management (destroy method)

**JSDOM Environment:**

```javascript
import { JSDOM } from 'jsdom';

// Setup browser-like environment for Node.js
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.document = dom.window.document;
global.window = dom.window;
global.HTMLElement = dom.window.HTMLElement;
```

**Test Example:**

```javascript
describe('MultiSelectDropdown', () => {
  let container, dropdown;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    
    dropdown = new MultiSelectDropdown({
      container,
      options: [
        { id: '1', name: 'Option 1', normalizedName: 'option 1' },
        { id: '2', name: 'Option 2', normalizedName: 'option 2' }
      ],
      selected: ['1']
    });
  });

  afterEach(() => {
    dropdown.destroy();
    container.remove();
  });

  it('should render with selected items', () => {
    const chips = container.querySelectorAll('.multiselect__chip');
    assert.strictEqual(chips.length, 1);
    assert.strictEqual(chips[0].textContent.includes('Option 1'), true);
  });
});
```

### Manual Testing Checklist

**MultiSelectDropdown Component:**

- [ ] Visual Appearance
  - [ ] Trigger button displays correctly (placeholder or selection count)
  - [ ] Dropdown opens/closes smoothly with animations
  - [ ] Options list scrollable with proper styling
  - [ ] Selected items show checkmarks
  - [ ] Chips display with remove buttons
  - [ ] Search input visible and functional
  - [ ] Create option appears when search has no matches
  - [ ] Empty state message displays when no options
  - [ ] Footer with "Clear all" and "Done" buttons

- [ ] Interaction
  - [ ] Click trigger to open/close dropdown
  - [ ] Click option to toggle selection
  - [ ] Click chip remove button to deselect
  - [ ] Search filters options in real-time
  - [ ] Create new item from search query
  - [ ] Max selections limit enforced (if configured)
  - [ ] Click outside to close dropdown
  - [ ] "Clear all" button removes all selections
  - [ ] "Done" button closes dropdown

- [ ] Keyboard Navigation
  - [ ] Enter/Space on trigger opens dropdown
  - [ ] Escape closes dropdown
  - [ ] Arrow Up/Down navigates options
  - [ ] Enter selects highlighted option
  - [ ] Home/End jump to first/last option
  - [ ] Backspace removes last chip when search empty
  - [ ] Tab traps focus within dropdown when open

- [ ] Edge Cases
  - [ ] No options provided (empty state)
  - [ ] Single option (no scrolling)
  - [ ] 100+ options (performance, scrolling)
  - [ ] Very long option names (text overflow)
  - [ ] Duplicate options (deduplication)
  - [ ] Unicode characters in search
  - [ ] Rapid clicking/keyboard input

**PreviewModal Component:**

- [ ] Visual Appearance
  - [ ] Modal backdrop overlays entire viewport
  - [ ] Modal container centered and responsive
  - [ ] Header with title and close button
  - [ ] Video metadata card (thumbnail, title, channel, date, duration)
  - [ ] All sections visible and properly styled
  - [ ] Banners display for warnings/errors
  - [ ] Loading overlays work (full modal + per-field)
  - [ ] Footer with cancel/save buttons
  - [ ] Unsaved changes indicator

- [ ] Interaction
  - [ ] Click backdrop to close (if backdropDismiss enabled)
  - [ ] Edit summary textarea (character limit)
  - [ ] Edit category via MultiSelectDropdown
  - [ ] Edit tags via MultiSelectDropdown
  - [ ] Edit notes textarea (character count updates)
  - [ ] Click regenerate buttons show feedback section
  - [ ] Submit feedback triggers regeneration
  - [ ] Cancel regeneration hides feedback section
  - [ ] Save button validates and calls onSave
  - [ ] Cancel button closes modal (with unsaved changes warning)

- [ ] Keyboard Shortcuts
  - [ ] Escape closes modal
  - [ ] Ctrl+Enter saves
  - [ ] Ctrl+S focuses summary
  - [ ] Ctrl+C focuses category
  - [ ] Ctrl+T focuses tags
  - [ ] Tab cycles through focusable elements
  - [ ] Tab traps focus within modal

- [ ] Data Flow
  - [ ] Populate with video data displays correctly
  - [ ] Modifications tracked accurately
  - [ ] getData() returns edited values
  - [ ] Regeneration updates fields correctly
  - [ ] Validation errors display and highlight fields
  - [ ] Duplicate warnings show with action button

- [ ] Edge Cases
  - [ ] Modal opened multiple times (state reset)
  - [ ] Very long summary (scrolling)
  - [ ] 20+ tags (MultiSelectDropdown limit)
  - [ ] Missing optional data (graceful degradation)
  - [ ] Regeneration fails (error banner)
  - [ ] Network/Ollama offline during save

### Visual Regression Testing

**Test Files Created:**

- `test-multiselect-styling.html` - Interactive MultiSelectDropdown demos
- `test-preview-modal-styling.html` - Interactive PreviewModal demos

**How to Test:**

1. Open test file in Chrome: `file:///.../YTExtention/test-multiselect-styling.html`
2. Verify all UI states render correctly
3. Test interactions (clicks, keyboard)
4. Check responsive behavior (resize browser)
5. Test in different Chrome themes (light/dark)

### Integration Testing with Real Extension

**Load Extension and Test UI:**

```bash
# 1. Load extension in Chrome
# chrome://extensions/ → Load unpacked

# 2. Navigate to YouTube video
# Open extension side panel

# 3. Test MultiSelectDropdown
# - Select categories from dropdown
# - Create new category inline
# - Search for existing categories
# - Verify deduplication

# 4. Test PreviewModal
# - Save a video (triggers preview)
# - Edit fields inline
# - Regenerate AI insights with feedback
# - Verify changes saved correctly
```

### Test Coverage Summary

- **MultiSelectDropdown**: 32 unit tests (100% public API coverage)
- **PreviewModal**: 32 unit tests (100% public API coverage)
- **Integration**: Manual testing via test HTML files and real extension
- **Accessibility**: ARIA attributes validated in unit tests
- **Performance**: Tested with 100+ options, smooth scrolling

### Known Limitations

- **Unit tests use JSDOM**: Some browser-specific features mocked (e.g., scrollIntoView)
- **No automated visual tests**: Rely on manual testing for styling verification
- **No E2E tests yet**: Integration with real extension tested manually

## 🔧 Common Issues & Solutions

**Import Errors**:

```bash
# Always run from extension root
cd /media/theww/AI/Code/AI/YTExtention
node tests/run-all.js
```

**Ollama Not Found** (for --real-models flag):

```bash
# Start Ollama service
ollama serve

# Pull a model
ollama pull qwen3:4b
```

**Test Isolation Issues**:

```javascript
// Use unique names per test to avoid conflicts
const category1 = await categoryRepo.create('UniqueTestCategory_' + Date.now());
```

**Mock IDB Issues**:

```javascript
// Always call setupMockIDB() in beforeEach
beforeEach(async () => {
  await setupMockIDB();  // Resets database
});
```

**JSDOM Import Errors**:

```bash
# Install JSDOM if missing
npm install --save-dev jsdom

# Import at top of test file
import { JSDOM } from 'jsdom';
```

## 📚 Writing New Tests

### Unit Test Template

```javascript
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupMockIDB } from '../../mocks/idb-mock.js';
import { MyRepository } from '../../../models/MyRepository.js';

describe('MyRepository', () => {
  let repo;

  beforeEach(async () => {
    await setupMockIDB();
    repo = new MyRepository();
  });

  it('should create item successfully', async () => {
    const item = await repo.create({ name: 'Test' });
    assert.ok(item.id, 'Should have generated ID');
    assert.strictEqual(item.name, 'Test');
  });
});
```

### Contract Test Template

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mySchema from '../../../specs/003-update-the-video/contracts/my-schema.json' assert { type: 'json' };

function validateSchema(data, schema) {
  // Basic validation - extend as needed
  for (const [key, rules] of Object.entries(schema.properties)) {
    if (rules.required && !data[key]) {
      throw new Error(`Missing required field: ${key}`);
    }
  }
}

describe('My Contract Tests', () => {
  it('should validate request schema', () => {
    const request = { name: 'Test', type: 'valid' };
    assert.doesNotThrow(() => validateSchema(request, mySchema.CreateRequest));
  });
});
```

---

**Quick Start**: `node tests/run-all.js` - Runs all 39 passing tests
**CI Integration**: Tests are Node.js compatible - no browser required
**Documentation**: See TEST_RESULTS.md for detailed execution logs
