# Research: Video Entry Management System Refinement

**Date**: 2025-10-16  
**Feature**: 003-update-the-video

## Overview

Research findings for implementing enhanced video entry management with basic and advanced saving workflows, preview functionality, AI-powered insights, and improved library views. All research conducted within the constraints of vanilla JavaScript Chrome Extension architecture with local Ollama AI processing.

## Technical Decisions

### 1. UI Component Architecture

**Decision**: Enhance existing sidepanel.html/js with new form states and preview modal

**Rationale**:
- Existing sidepanel already has save form foundation with collection/tags/notes fields
- AI processing (summary, category, tags) happens automatically in background - not optional
- Preview step allows user to review/edit AI suggestions before finalizing
- Only optional feature: "Find Connections" checkbox (resource-intensive Tier 3 feature)
- Modal overlay pattern maintains clean single-page interface
- Preserves instant edit-reload development workflow

**Alternatives Considered**:
- Multi-page wizard: Rejected - adds navigation complexity, breaks flow
- Separate preview page: Rejected - requires tab management, loses context
- Inline preview: Considered but modal better for focus and edit capabilities

**Implementation Notes**:
- Use CSS display toggling for basic/advanced mode switching
- Preview modal with backdrop blur for focus
- Form state preservation via JavaScript object, not DOM manipulation
- Multi-select dropdown component with search/filter/create capabilities

### 2. AI Insight Generation Sequencing

**Decision**: Implement tiered model selection with sequential processing for context dependencies

**Rationale**:
- ENTRIES.md specifies: metadata → category → tags sequencing for accuracy
- Different models excel at different tasks (summary vs classification vs embedding)
- Sequential execution with context passing improves quality over parallel processing
- Modular approach allows future model swapping without code changes

**Model Selection Strategy**:
```javascript
// Tier 1: Metadata extraction (no AI)
// - Direct YouTube API data

// Tier 2: Basic AI insights
// - Summary: summary:latest (fine-tuned) or qwen3:4B (general purpose)
// - Category: qwen3:4B with classification prompt
// - Tags: qwen3:2B (faster, sufficient for tag generation)

// Tier 3: Advanced intelligence
// - Connections: nomic-embed-text for embeddings + SimilarityMatcher
// - Thinking/reasoning: qwen3-4B-thinking for complex analysis
// - Fallback: Lexi (uncensored) for content filtering edge cases
```

**Alternatives Considered**:
- Single model for all tasks: Rejected - less optimal, slower
- Parallel processing: Rejected - loses context dependencies, lower accuracy
- Cloud API: Rejected - violates P3 (local-first privacy)

**Implementation Notes**:
- Extend AICoordinator.js with model selection logic
- Add configuration object for model preferences per task
- Sequential Promise chain with context accumulation
- Error handling per-task with graceful degradation

### 3. Data Model for AI Insights Separation

**Decision**: Enhance existing VideoEntry schema with nested `aiInsights` object, maintain separate lifecycle

**Rationale**:
- VideoEntryRepository already has v2 schema with `aiInsights` field
- Nested structure keeps data colocated while logically separated
- Allows selective regeneration without touching original metadata
- Single IndexedDB transaction for atomicity

**Schema Enhancement**:
```javascript
VideoEntry {
  // Immutable fields (never change after creation)
  videoEntryId, youtubeId, title, author, publishedAt, 
  duration, description, thumbnailUrl, canonicalUrl
  
  // User-editable fields
  collections[], tags[], notes, bookmarked
  
  // AI-generated fields (regenerable)
  aiInsights: {
    summary: string,
    suggestedCategory: string,
    generatedTags: string[],
    processingStatus: 'offline' | 'pending' | 'processing' | 'complete' | 'error',
    lastProcessed: timestamp,
    ollamaModel: string,
    promptVersion: string,
    confidence: number
  }
}

// Categories and Tags remain in separate stores for deduplication
```

**Alternatives Considered**:
- Completely separate AIInsights table: Rejected - adds join complexity, more queries
- Embed everything in VideoEntry: Rejected - harder to regenerate selectively
- Cloud-synced insights: Rejected - violates privacy principles

**Implementation Notes**:
- Update VideoEntryRepository.create() to initialize aiInsights structure
- Add VideoEntryRepository.regenerateAIInsights(videoEntryId) method
- Cache clearing removes only aiInsights, preserves video metadata
- Add index on aiInsights.processingStatus for filtering pending items

### 4. Multi-Select Dropdown Component

**Decision**: Build vanilla JavaScript multi-select with search, create-new, and tag-style display

**Rationale**:
- No React/Vue dependencies allowed (P1 - vanilla JS only)
- Existing single-select in sidepanel insufficient for tags/categories
- Common pattern: user needs to see selections as tags, add/remove easily
- Must support creating new items inline without separate flow

**Component Features**:
- Input field with dropdown appearing on focus/click
- Search-as-you-type filtering of existing items
- "Create new: {term}" option when search has no matches
- Selected items displayed as dismissible tags below input
- Keyboard navigation (arrows, enter, escape, backspace)
- Duplicate prevention with case-insensitive comparison

**Alternatives Considered**:
- Third-party library (Select2, Choices.js): Rejected - adds build step or external dependency
- Native select with multiple: Rejected - poor UX, no inline creation
- Separate modals for category/tag creation: Rejected - breaks flow

**Implementation Notes**:
- Create `lib/MultiSelectDropdown.js` as reusable component
- Uses Promises for async item creation (validation, duplicate check)
- Styling via design-system.css variables
- Accessibility: ARIA labels, keyboard support, screen reader announcements

### 5. Preview and Validation Workflow

**Decision**: Modal preview with inline editing before final save, natural language feedback option

**Rationale**:
- User confirmation step reduces mistakes, improves data quality
- Inline editing avoids "go back → fix → resubmit" friction
- Natural language feedback enables AI refinement without technical prompts
- Modal focus prevents accidental navigation away from unsaved work

**Preview Features**:
- Display all fields in organized sections (metadata, AI insights, user inputs)
- Editable fields: categories (multi-select), tags (multi-select), notes (textarea)
- Read-only fields: title, author, URL, duration (immutable metadata)
- AI feedback textarea: "Tell AI what to change about the summary/tags"
- Actions: "Go Back" (preserve form state), "Save", "Cancel" (discard)

**Validation Rules**:
- Required: collection selection, video URL (must be YouTube)
- Optional: tags, notes, AI feedback
- Duplicate detection: check youtubeId before save
- AI insights: can be missing/offline, save proceeds anyway

**Alternatives Considered**:
- No preview: Rejected - higher error rate, frustrating to fix mistakes
- Read-only preview: Rejected - forces back-navigation for minor edits
- Separate edit modal: Rejected - adds complexity, confusing UX

**Implementation Notes**:
- Preview modal uses existing yt-shelf-modal classes (design-system.css)
- Form state object preserved in closure or component instance
- AI regeneration on feedback: calls AICoordinator with context (original + feedback)
- Save button triggers validation → IndexedDB write → success message → modal close

### 6. Library View Enhancements

**Decision**: Dual view system - grid of cards for overview, expandable detail view for full information

**Rationale**:
- Existing library tab shows thumbnails but lacks detail access
- Grid view optimizes for browsing and recognition (visual thumbnails)
- Detail view provides all information in organized layout (reading mode)
- Expandable pattern common in email/content apps, familiar to users

**Grid View (Library Overview)**:
- Thumbnail, title, author, published date, tags (truncated), category badge
- Hover: show quick actions (watch, edit, delete)
- Click card: expand to detail view in same panel

**Detail View (Single Entry)**:
- Hero section: large thumbnail, full title, channel, published date
- Metadata section: duration, video ID, URL (click to open)
- Description section: full text, scrollable
- Tags section: all tags as badges, click to filter library
- AI Insights section: summary, category, confidence score
- Notes section: user's personal notes
- Connections section: related videos as links
- Actions: Edit (opens edit modal), Delete, Watch on YouTube, Share

**Alternatives Considered**:
- Separate library and detail tabs: Rejected - adds tab clutter
- Side-by-side split view: Rejected - too narrow in sidepanel
- Popup window for details: Rejected - loses context, requires window management

**Implementation Notes**:
- Detail view replaces grid temporarily, "Back to Library" button restores
- Edit modal from detail view prefills form with current values
- State management via simple JavaScript objects (currentView, selectedEntry)
- Keyboard shortcuts: Esc to go back, E to edit, Del to delete (with confirm)

### 7. Category and Tag Management

**Decision**: Shared stores with deduplication, case-insensitive matching, usage counts for autocomplete

**Rationale**:
- Categories and tags are shared across entries (not entry-specific)
- Duplicate prevention improves data consistency, reduces clutter
- Usage counts enable "popular tags" suggestions, better autocomplete
- Case-insensitive matching prevents "JavaScript" vs "javascript" duplicates

**Data Model**:
```javascript
Category {
  categoryId: uuid,
  name: string (unique, case-insensitive),
  description: string (optional),
  color: string (hex),
  usageCount: number,
  createdAt: timestamp
}

Tag {
  tagId: uuid,
  name: string (unique, case-insensitive),
  usageCount: number,
  createdAt: timestamp,
  relatedTags: string[] (for suggestions)
}
```

**Implementation Notes**:
- Create CategoryRepository.js and update existing tag handling
- Before creating: normalize(trim + lowercase), check existing
- If exists: return existing, increment usageCount
- Multi-select shows tags/categories sorted by usageCount desc
- Deletion: only if usageCount === 0 (no entries using it)

### 8. Error Handling and Offline Resilience

**Decision**: Graceful degradation across all three tiers, clear user feedback, retry mechanisms

**Rationale**:
- AI services (Ollama) may be offline/unavailable
- Network errors during YouTube metadata fetch
- IndexedDB quota limits or errors
- Users should never lose work or get stuck

**Error Scenarios & Handling**:

| Scenario | Handling | User Experience |
|----------|----------|-----------------|
| Ollama offline | Block save workflow, prompt to start Ollama | Error: "Ollama required - please start Ollama service" + [Setup Guide] button |
| Ollama error during processing | Save entry with partial insights | Warning: "Some AI insights failed, saved anyway" + Retry button |
| YouTube metadata fetch fails | Allow manual entry | Fallback form: fill title/author manually |
| Duplicate video ID | Prevent save, show existing | Error: "Already saved - view existing entry" + link |
| IndexedDB quota exceeded | Alert user, suggest export/cleanup | Error: "Storage full - export data or delete old entries" |
| Network offline | Full functionality (local data only) | Info: "Offline mode - syncing disabled" |

**Implementation Notes**:
- Try-catch blocks around all AI calls with specific error types
- Timeout for Ollama requests (10s for summary, 30s for connections)
- Exponential backoff for retry logic (user-initiated only)
- Form state persisted to localStorage on error as draft
- Clear error messages with actionable next steps

## Best Practices Integration

### Chrome Extension Manifest V3
- Use chrome.storage.local for settings (AI model preferences, default collection)
- Service worker background.js handles alarms for periodic AI retry
- Content script YouTubeExtractor.js already extracts metadata - no changes needed
- Message passing via lib/messaging.js (already established pattern)

### IndexedDB Performance
- Batch writes where possible (multiple tag creates in single transaction)
- Index on frequently queried fields (aiInsights.processingStatus, tags, collections)
- Cursor-based pagination for large library views (>100 entries)
- Avoid getAll() - use cursor iteration for memory efficiency

### Vanilla JavaScript Patterns
- Module pattern for component encapsulation (MultiSelectDropdown, PreviewModal)
- Event delegation for dynamic content (video cards, tag clicks)
- Promise-based async/await for cleaner error handling
- No transpilation - use ES6+ features supported in Chrome stable

### AI Prompt Engineering
- Store prompts in AIPromptTemplates.js as versioned templates
- Include version number in aiInsights for audit trail
- Structured output formats (JSON where possible) for reliable parsing
- Context window management: truncate long descriptions, prioritize recent content

### Accessibility
- Semantic HTML (button, select, label elements)
- ARIA labels for dynamic content ("Loading AI insights...")
- Keyboard navigation for all interactions
- Focus management in modals (trap focus, restore on close)
- Color contrast compliance (design-system.css variables)

## Dependencies and Integration Points

### Existing Components to Extend
1. **sidepanel.js** - Add preview modal, advanced form toggle, multi-select integration
2. **VideoEntryRepository.js** - Add regenerateAIInsights(), enhance validation
3. **AICoordinator.js** - Add model selection logic, sequential processing
4. **AIPromptTemplates.js** - Add prompts for category selection, tag generation, AI refinement
5. **design-system.css** - Add modal, multi-select, preview styles

### New Components to Create
1. **lib/MultiSelectDropdown.js** - Reusable multi-select with create-new capability
2. **lib/PreviewModal.js** - Preview and edit modal component
3. **models/CategoryRepository.js** - Category CRUD with deduplication
4. **services/AIModelSelector.js** - Model selection and fallback logic

### External Dependencies (Already Available)
- Ollama API (local): No changes, uses existing OllamaDetection.js
- YouTube DOM: No changes, uses existing YouTubeExtractor.js
- IndexedDB: No changes, uses existing idb-compat.js wrapper
- Chrome APIs: No changes, uses established messaging patterns

## Performance Considerations

### AI Processing Times (Estimated)
- Summary generation: 2-5s (summary:latest), 3-8s (qwen3:4B)
- Category selection: 1-2s (qwen3:4B with constrained output)
- Tag generation: 1-3s (qwen3:2B, batch mode)
- Connection discovery: 5-15s (embedding + similarity matching)
- Total basic save (Tier 2): 4-10s
- Total advanced save (Tier 3): 10-25s

**Optimization Strategies**:
- Show progress indicators with step labels ("Generating summary...", "Finding connections...")
- Background processing: save video immediately, AI insights update asynchronously
- Parallel-safe tasks: thumbnail fetch + metadata extraction (already done by YouTube)
- Cache embeddings: store video embeddings, reuse for future connection discoveries

### UI Responsiveness
- Debounce multi-select search: 300ms delay after typing stops
- Virtual scrolling for large tag lists (>200 items): only render visible items
- Lazy load thumbnails in library grid: IntersectionObserver API
- Pagination: load 50 videos at a time, infinite scroll for more

### Storage Optimization
- Thumbnail URLs, not images (let browser cache handle it)
- Compress long descriptions (>1000 chars): store truncated version, load full on detail view
- Periodic cleanup: remove AI insights older than 90 days if confidence < 0.5
- Export/import: JSON format with optional compression (gzip)

## Security and Privacy

### Data Protection
- All AI processing local (Ollama) - no data leaves user's machine
- No telemetry or analytics tracking
- User data stored only in local IndexedDB (chrome.storage.local for settings)
- No authentication required (single-user extension)

### Input Validation
- Sanitize user input in notes/feedback (prevent XSS in UI rendering)
- Validate YouTube URLs (must match pattern, extract videoId safely)
- Limit input lengths (notes: 10,000 chars, tags: 50 chars each, max 20 tags)
- SQL injection N/A (IndexedDB uses key-value, not SQL)

### AI Safety
- No code execution from AI outputs (all outputs treated as text)
- Timeout limits prevent infinite loops in AI processing
- Rate limiting: max 10 AI requests per minute (prevent accidental DOS of local Ollama)
- Fallback to non-AI workflow if repeated AI errors

## Testing Strategy

### Unit Tests
- VideoEntryRepository: CRUD operations, validation, duplicate detection
- CategoryRepository: deduplication logic, case-insensitive matching
- MultiSelectDropdown: search, create-new, keyboard navigation
- AIModelSelector: model selection logic, fallback chains

### Integration Tests
- Full save workflow: form → validation → preview → save → library update
- AI processing pipeline: metadata → category → tags → connections
- Preview editing: modify tags → regenerate AI → save changes
- Error recovery: AI failure → partial save → retry success

### Contract Tests
- VideoEntry schema compliance (immutable fields, aiInsights structure)
- Message passing between sidepanel ↔ background ↔ content script
- Ollama API calls (request/response formats)
- IndexedDB schema migrations (v1 → v2)

### End-to-End Tests
- User saves video with basic form (Tier 1)
- User saves video with AI insights (Tier 2)
- User saves video with connections (Tier 3)
- User edits existing entry from library detail view
- User clears cache and regenerates AI insights

### Performance Tests
- Library load time with 1000 videos
- AI processing time for various models
- Multi-select dropdown with 500+ tags
- Memory usage during extended session

## Migration Path

### Existing Data Compatibility
- v2 schema already deployed (VideoEntryRepository.js has migration logic)
- Entries without aiInsights: initialize empty structure on first access
- Old single-select tags: preserve as array, works with new multi-select
- Categories: if none, create "Uncategorized" default

### Feature Rollout
1. Phase 1: UI changes (forms, preview, library views) - no AI changes
2. Phase 2: AI model selection and sequencing - enhanced but compatible
3. Phase 3: Multi-select dropdowns and preview editing - UX polish
4. Phase 4: Connection discovery and advanced features - optional tier

### Backward Compatibility
- Old entries display correctly in new library views (graceful degradation)
- AI insights optional - entries without them show "Generate Insights" button
- Settings: add new preferences, keep defaults for existing users
- Export format: include version number, support importing old formats

## Open Questions & Decisions Needed

None - all technical aspects clarified through ENTRIES.md guidance and constitution alignment.

## Summary

All research complete. The implementation path is clear:
1. Enhance existing UI components (sidepanel) with new form states and modal preview
2. Implement multi-select dropdown as reusable component
3. Extend VideoEntryRepository and AICoordinator with new methods
4. Create CategoryRepository for deduplication
5. Add AI model selection logic with sequential processing
6. Enhance library views with detail expansion
7. Implement comprehensive error handling and offline resilience

Architecture preserves vanilla JavaScript simplicity while adding sophisticated features. All constitutional principles satisfied. Ready for Phase 1 (Design & Contracts).
