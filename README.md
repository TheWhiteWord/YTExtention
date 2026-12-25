# YouTube Knowledge Shelf

**A Chrome extension for curating YouTube videos with AI-powered insights using local Ollama**

Build your personal knowledge library from YouTube content with automatic AI-powered organization, smart categorization, and connection discovery.

> **Current status:** The new side panel is chat-only. The Library is a separate full-page view at `dist/library.html`, and video detail is a separate full-page view at `dist/video.html`. The manifest loads `dist/sidepanel.html` after `npm run build`. The original `sidepanel.html` and its workflow are kept as a legacy reference for development comparison, not as the default or a compatibility path. See the Phase 1 runbook and `tasks/ui-preview.md`.

## ✨ Key Features

### **🤖 AI-Powered Organization (Always Active)**

- **Automatic Summaries**: AI generates comprehensive summaries for every saved video
- **Smart Categorization**: Suggests relevant categories based on content analysis
- **Tag Generation**: Extracts key topics and concepts automatically
- **Natural Language Feedback**: Regenerate AI insights with natural language guidance

### **📚 Knowledge Management**

- **Smart Collections**: Organize videos into custom collections
- **Category System**: Unified category management with automatic deduplication
- **Tag Relationships**: Related tags and synonyms for better discovery
- **Watch Progress Tracking**: Automatically tracks unwatched, in-progress, watched status
- **Full-Text Search**: Search across titles, descriptions, tags, AI summaries and notes

### **� Conversational Chat (Coming Soon)**

- **Natural Language Search**: Ask questions, get answers from your video collection
- **Semantic Search**: Find relevant videos based on meaning, not just keywords
- **RAG Architecture**: AI synthesizes answers from multiple video summaries
- **Source Attribution**: See which videos contributed to each answer

### **🏗️ Technical Excellence**

- **Built Side Panel**: TypeScript + Vite + Svelte with a dev server, HMR, type checking, tests, and a production build
- **Local-First AI**: All processing via Ollama (127.0.0.1:11434) - your data never leaves your machine
- **Offline Support**: Full functionality without internet (after initial video save)
- **Repository Pattern**: Clean architecture with BaseRepository for all data operations
- **IndexedDB Schema v12**: Consolidated database with proper indexes and relationships

## 🚀 Quick Start

### Prerequisites

**Required:**

- Chrome Browser (latest version)
- [Ollama](https://ollama.ai) (local AI server)

  ```bash
  # Install Ollama from https://ollama.ai
  # Start the server
  ollama serve
  
  # Pull a recommended model
  ollama pull qwen3:4b
  ```

### Installation

1. **Clone this repository**

   ```bash
   git clone <repository-url>
   cd YTExtention
   ```

2. **Build the new side panel**
   ```bash
   npm install
   npm run build
   ```
   This creates `dist/sidepanel.html`, `dist/library.html`, and `dist/video.html` plus hashed assets.

3. **Load extension in Chrome**
   - Open Chrome → `chrome://extensions/`
   - Enable **Developer Mode** (toggle in top-right)
   - Click **"Load unpacked"** → Select this project folder (the root containing `manifest.json`)
   - The manifest points to `dist/sidepanel.html`.

4. **Open the side panel**
   - Click the extension icon and open the side panel.
   - You should see the chat-only side panel. The Library is a separate full-page view at `/library.html`; it is not embedded in the side panel. The video detail page is `/video.html`, and video cards on the Library link to it.
   - The original UI is at root `sidepanel.html` for reference only; the manifest does not use it.
   - See the Phase 1 runbook for details and the temporary legacy switch.

The AI/backend features remain in the legacy implementation; the new shell is the UI foundation.

## 💡 Development Workflow

### New side panel
```bash
npm run dev
```
Open `http://127.0.0.1:5173/sidepanel.html` for the chat-only panel and
`http://127.0.0.1:5173/library.html` for the full-page Library. The Library sample
is at `http://127.0.0.1:5173/library.html?sample=library`; from there, a card opens
`http://127.0.0.1:5173/video.html?sample=library&video=sample-1`.
(`?sample=library`) is dev-only and clearly labeled. Svelte, TypeScript, and CSS changes update live via HMR.

For the built extension:
```bash
npm run build
```
Then reload the extension in `chrome://extensions/`.

### Backend and content scripts
The existing backend, services, and YouTube content integration remain vanilla JavaScript. Edit them and reload the extension; they do not need the Vite build.

See `tasks/ui-preview.md` for the VS Code/browser preview workflow.

### 🔄 Temporary Update Helper (Development Only)

This is a local, temporary convenience for developing the unpacked extension — not a distribution/update mechanism for end users. The helper is a host-side process outside the extension/repo (currently `~/.local/bin/yt-update-helper`); extension JS can't run git or write the extension folder, and keeping the helper outside the update target means the update can't overwrite the updater. This path/config is local to the current dev machine and is not committed or distributed.

Run it in a terminal and leave it open:

```bash
~/.local/bin/yt-update-helper
```

If the executable bit is missing: `python3 ~/.local/bin/yt-update-helper`. It listens on `http://127.0.0.1:8765` and writes `~/.config/yt-update/config.json` (first use registers the loaded extension ID/path; later uses reuse it). Make sure the repo is on `main` with a clean tree (merge/commit/push to `origin/main` first), then:

1. Open the extension side panel → **Settings** → **Updates**.
2. Click **Update plugin**.
3. The helper fast-forwards the loaded extension folder to `origin/main`; the extension reloads, and YouTube tabs reload if `content.js`/`content-scripts/` changed.

If the helper isn't running, the button says so. This is temporary/dev-only: for release use the Chrome Web Store (auto-updates for users) or a packaged native helper; don't ship this helper/button to store users.

## 📺 Enhanced Save Workflow

### Prerequisites

**⚠️ Ollama is Required**: The extension requires [Ollama](https://ollama.ai) to be installed and running for AI-powered features to work.

```bash
# Install Ollama from https://ollama.ai
# Start the Ollama service
ollama serve

# Pull recommended models for best experience
ollama pull summary:latest    # For video summaries
ollama pull qwen3:4b          # For category suggestions
ollama pull qwen3:2b          # For tag extraction
```

**Extension Behavior**:

- ✅ **Ollama Connected**: Full AI analysis (summary, category, tags) runs automatically on every save
- ❌ **Ollama Offline**: Extension shows warning banner, save button disabled until Ollama is available
- 🔄 **Auto-Reconnect**: Extension automatically detects when Ollama comes online

### Save Workflow Step-by-Step

#### Step 1: Navigate to YouTube Video

1. Open any YouTube video in Chrome
2. Click the extension icon in the toolbar
3. The side panel opens with the "Save" tab active

#### Step 2: Automatic Metadata Extraction

The extension automatically extracts:

- **Video title** - Pre-populated, editable if needed
- **Channel name** - Displayed below title
- **Thumbnail** - Shown in preview
- **Duration** - Formatted (e.g., "10:23")
- **Publish date** - ISO 8601 format
- **Video URL** - Canonical YouTube URL
- **Description** - Full video description
- **Tags** - YouTube's video tags (if available)

**Extraction happens in <2 seconds** with zero user interaction.

#### Step 3: Form Validation Rules

Before you can save, the extension validates:

**Required Fields** (blocking):

- ✅ **Collection**: Must select at least one collection
- ✅ **Video URL**: Must be a valid YouTube URL (youtube.com/watch, youtu.be, youtube.com/shorts)
- ✅ **Video Title**: Cannot be empty (auto-filled from metadata)

**Ollama Availability** (blocking):

- ❌ **Ollama Offline**: Save button disabled with warning message
  - Message: "⚠️ Ollama is not running. Please start Ollama to enable AI features."
  - Action: Install/start Ollama, then reload extension
- ✅ **Ollama Online**: Save button enabled, AI will run automatically

**Optional Fields** (non-blocking):

- Tags: Up to 20 tags, max 50 characters each
- Notes: Personal observations (max 10,000 characters)
- AI Guidance: Natural language hints for AI processing (max 1,000 characters)
- Find Connections: Checkbox to enable connection discovery (expensive AI operation)

**Real-time Validation**:

- Errors shown inline below fields with ⚠️ icon
- Save button disabled when validation fails
- Error messages clear automatically when field becomes valid

#### Step 4: Form State Preservation

The extension **automatically saves your form inputs** to prevent data loss:

**What's Preserved**:

- Selected collections
- Tags entered
- Notes text
- AI guidance text
- "Find Connections" checkbox state

**When State is Saved**:

- Automatically after 500ms of no typing (debounced)
- Stored in `sessionStorage` (survives page refresh)
- Unique per video URL (won't mix up different videos)

**When State is Restored**:

- Opening the extension on the same video
- After browser refresh
- After accidentally closing the side panel

**When State is Cleared**:

- After successful save completion
- When video URL changes (different video)
- When manually cleared (future feature)

#### Step 5: Preview Before Save

Click **"Save Video"** to open the preview modal:

**Preview Modal Sections**:

1. **Video Metadata Card**
   - Thumbnail image (clickable to open video)
   - Video title
   - Channel name
   - Publish date and duration

2. **AI Insights Section** (generated automatically)
   - **Summary**: Comprehensive overview of video content
   - **Suggested Category**: Best-fit category from your library
   - **Generated Tags**: Key topics and concepts extracted
   - **Confidence Score**: 0.0-1.0 (higher = more confident)
   - **Processing Status**: offline | pending | processing | complete | error

3. **User Inputs Section**
   - Collections selected
   - Custom tags added
   - Personal notes
   - AI guidance provided

4. **Validation Status**
   - ✅ Valid: Ready to save
   - ⚠️ Warnings: Can save but with issues (e.g., duplicate video)
   - ❌ Errors: Cannot save until fixed

5. **Connections Section** (optional, shown only if "Find Connections" enabled)
   - Related videos in your library
   - Similarity scores
   - Connection types (content, topic, sequential, etc.)

**Loading States**:

- Full modal overlay while AI generates insights (2-10 seconds)
- Per-field loading indicators during regeneration
- Save button shows spinner during final save

#### Step 6: Edit and Regenerate (Optional)

Before finalizing the save, you can:

**Inline Editing**:

- **Summary**: Click textarea to edit (max 5,000 characters)
- **Category**: Multi-select dropdown to change category
- **Tags**: Multi-select dropdown to add/remove tags (max 20)
- **Notes**: Edit personal notes (max 10,000 characters)

**AI Regeneration with Feedback**:

1. Click "🔄 Regenerate" button next to any AI field
2. Feedback section appears with textarea
3. Enter natural language guidance (e.g., "Make it more technical" or "Focus on business implications")
4. Click "Regenerate" to send feedback to AI
5. AI updates the field with your guidance incorporated
6. History tracked in modal (for auditing/debugging)

**Regeneration Examples**:

- Summary: "Too short, expand to 500 words"
- Category: "Suggest a more specific category"
- Tags: "Add tags related to machine learning"

#### Step 7: Save or Cancel

**Save Button** (Ctrl+Enter shortcut):

- Validates all data one final time
- Saves to IndexedDB with all metadata + AI insights + user inputs
- Clears form state from sessionStorage
- Shows success message with video title
- Modal closes automatically

**Cancel Button** (Escape shortcut):

- Closes modal without saving
- **Preserves form state** - all inputs remain in form
- No data loss - can reopen preview anytime
- Returns to form for further editing

**Unsaved Changes Warning**:

- If you edited fields in preview, a warning badge appears
- Confirms intent before closing (prevents accidental data loss)

### Validation Error Reference

| Error Message | Cause | How to Fix |
|--------------|-------|------------|
| "⚠️ Please select a collection" | No collection selected | Choose at least one collection from dropdown |
| "⚠️ Invalid YouTube URL" | URL is not from YouTube | Navigate to a valid YouTube video page |
| "⚠️ Ollama is not running" | Ollama service offline | Start Ollama with `ollama serve` command |
| "⚠️ Too many tags (max 20)" | Exceeded tag limit | Remove some tags to stay under 20 |
| "⚠️ Tag too long (max 50 chars)" | Individual tag exceeds limit | Shorten the tag name |
| "⚠️ Notes too long (max 10k chars)" | Notes exceed character limit | Trim notes content |
| "⚠️ This video is already saved" | Duplicate detection (non-blocking) | Can still save, creates new entry |

### AI Processing Pipeline

When Ollama is online, every save triggers this automatic sequence:

```
1. Extract Metadata (YouTube page)
   ↓
2. Generate Summary (summary:latest model, ~3-5 seconds)
   ↓
3. Suggest Category (qwen3:4b model, ~2-4 seconds, uses summary as context)
   ↓
4. Extract Tags (qwen3:2b model, ~2-3 seconds, uses category + summary as context)
   ↓
5. [Optional] Find Connections (embedding models, ~5-15 seconds)
   ↓
6. Show Preview Modal with all insights
```

**Total AI Processing Time**: 7-15 seconds typical, 20-40 seconds with connections

**Sequential Processing Benefits**:

- Category informed by summary (better accuracy)
- Tags informed by category + summary (more relevant)
- Context accumulation improves AI quality

### Keyboard Shortcuts

When preview modal is open:

- **Escape**: Close modal (cancel)
- **Ctrl+Enter**: Save video
- **Ctrl+S**: Focus summary field
- **Ctrl+C**: Focus category dropdown
- **Ctrl+T**: Focus tags dropdown
- **Tab**: Cycle through fields

### Troubleshooting

**Problem**: "Ollama is not running" warning persists  
**Solution**:

1. Check Ollama is installed: `ollama --version`
2. Start Ollama service: `ollama serve`
3. Verify connection: `curl http://127.0.0.1:11434/api/tags`
4. Reload extension in Chrome

**Problem**: Metadata extraction fails (empty form)  
**Solution**:

1. Ensure you're on a valid YouTube video page (not homepage/search)
2. Wait for page to fully load before opening extension
3. Check browser console for errors (F12)
4. Reload the YouTube page

**Problem**: Form inputs disappear after refresh  
**Solution**:

1. Check sessionStorage is enabled in browser settings
2. Verify you're on the same video URL (form state is per-video)
3. Look for sessionStorage key pattern: `ytextension_saveForm_[videoId]`

**Problem**: AI insights taking too long (>30 seconds)  
**Solution**:

1. Check Ollama model is downloaded: `ollama list`
2. Verify system resources (AI models need CPU/RAM)
3. Try smaller models: `ollama pull qwen3:2b` instead of qwen3:4b
4. Disable "Find Connections" (most expensive operation)

**Problem**: Preview modal shows "AI processing failed"  
**Solution**:

1. Check Ollama service is responding: `curl http://127.0.0.1:11434/api/tags`
2. Verify models are installed: `ollama list`
3. Check browser console for error details (F12)
4. Can still save video without AI insights (manual mode)

### Manual Testing Guides

Comprehensive test guides available in `tests/manual/`:

- `form-state-preservation.test.md` - 23 test scenarios for form state
- `video-metadata-extraction.test.md` - 12 test scenarios for extraction
- `save-form-validation.test.md` - 23 test scenarios for validation rules

Run these tests after any changes to save workflow components.

## 📁 Project Structure

```
YTExtention/
├── manifest.json           # Chrome Extension Manifest V3 (side panel: dist/sidepanel.html)
├── background.js           # Service worker (AI processing coordinator)
├── src/                    # New side panel and full-page Library (TypeScript + Vite + Svelte)
│   ├── app/styles/         # Tokens, base, self-hosted fonts
│   ├── features/chat/      # Chat-only side panel
│   ├── features/library/   # Library DTO/bridge/state/general page
│   ├── features/video/     # Video detail DTO/bridge/state/page and sample fixture
│   ├── shared/bridge/      # Typed bridge contract and stub
│   ├── sidepanel.html      # Side-panel entry
│   ├── library.html        # Full-page Library entry
│   ├── video.html         # Full-page video detail entry
│   ├── main.ts             # Side-panel mount entry
│   ├── main-library.ts     # Library mount entry
│   └── main-video.ts       # Video detail mount entry
├── dist/                   # Built new UI (generated; gitignored)
│   ├── sidepanel.html
│   ├── library.html
│   ├── video.html
│   └── assets/
├── sidepanel.html          # Legacy UI (reference only; not the manifest default)
├── sidepanel.js            # Legacy side panel logic and event handlers
├── content.js              # YouTube page integration
├── models/                 # Data access layer (Repository pattern)
│   ├── BaseRepository.js           # Abstract base class for all repositories
│   ├── VideoEntryRepository.js     # Video CRUD with AI insights
│   ├── CategoryRepository.js       # Category management with deduplication
│   ├── TagRepository.js            # Tag management with relationships
│   ├── CollectionRepository.js     # Collection management
│   ├── UserQueryRepository.js      # Chat query storage
│   ├── KnowledgeConnectionRepository.js  # Video connections
│   ├── Category.js                 # Category entity with validation
│   └── Tag.js                      # Tag entity with validation
│
├── services/               # Business logic layer
│   ├── PipelineOrchestrator.js     # Single entry point for Chat + Agent Mode (replaces AICoordinator)
│   ├── AIPromptTemplates.js        # Prompt generation (v2.0.0 with category/tags)
│   ├── AIConfiguration.js          # AI configuration + model resolution (ProviderProfile, spec 010)
│   ├── DynamicSummarizer.js        # Multi-direction summarization
│   ├── ConnectionDiscovery.js      # Knowledge graph algorithms
│   ├── OllamaDetection.js          # Ollama availability checking
│   ├── OllamaAvailabilityService.js # Auto-reconnect with exponential backoff
│   ├── OllamaPrerequisiteChecker.js # Prerequisite checking with setup guide
│   ├── OllamaStatusCache.js        # Ollama connection state management
│   └── OllamaAPIClient.js          # Ollama API client wrapper
│
├── lib/                    # Shared utilities
│   ├── idb-compat.js              # IndexedDB wrapper for compatibility
│   ├── simple-idb.js              # Simplified IDB interface
│   ├── DatabaseMigration.js       # IndexedDB schema migration logic
│   ├── messaging.js               # Extension message routing
│   ├── AIStatusManager.js         # AI processing status tracking
│   ├── KeyboardShortcuts.js       # Keyboard navigation
│   ├── MultiSelectDropdown.js     # Reusable multi-select component (Phase 2)
│   └── PreviewModal.js            # Preview modal with inline editing (Phase 2)
│
├── algorithms/             # Standalone algorithms
│   └── SimilarityMatcher.js       # 5 similarity matching strategies
│
├── content-scripts/
│   └── YouTubeExtractor.js        # YouTube metadata extraction
│
├── styles/
│   └── design-system.css          # Unified design system
│
├── tests/                  # Comprehensive test suite
│   ├── run-all.js                 # Master test runner
│   ├── unit/                      # Unit tests for models/services/lib
│   │   ├── services/              # AI services (6 test files)
│   │   ├── models/                # Repositories and entities (5 test files)
│   │   ├── lib/                   # UI components and utilities (3 test files)
│   │   └── algorithms/            # Similarity matcher tests
│   ├── contract/                  # JSON schema contract tests (3 test files)
│   ├── integration/               # Workflow integration tests (7 test files: 4 active, 2 deprecated, 1 general)
│   ├── manual/                    # Manual testing guides (3 guides)
│   └── mocks/                     # Mock implementations for testing
│
├── research/               # Standalone experiments/probes/evals/verifications
│
└── specs/                  # Feature specifications
    └── 003-update-the-video/      # Current feature (Phase 4 complete)
        ├── plan.md
        ├── data-model.md
        ├── tasks.md               # Implementation task breakdown
        └── contracts/             # JSON schema definitions
```

## 🎯 User Workflow

### Saving a Video

1. **Navigate to YouTube video** you want to save
2. **Click extension icon** in Chrome toolbar
3. **Side panel opens** with video metadata pre-populated
4. **Select collection** (required) - choose existing or create new
5. **Add tags** (optional) - multi-select with autocomplete
6. **Add notes** (optional) - personal observations or context
7. **Enable "Find Connections"** (optional) - expensive AI operation
8. **Click "Save Video"** - AI processing starts automatically
   - ✅ Ollama connected: Full AI analysis (summary, category, tags)
   - ❌ Ollama offline: Video saved, AI marked as "pending"

### AI Processing (Automatic)

When Ollama is available, every save triggers:

- **Summary generation** - Comprehensive overview of video content
- **Category suggestion** - Best-fit category from your library
- **Tag extraction** - Key topics and concepts identified
- **Directional summaries** - 6 different perspectives (technical, educational, etc.)
- **Connection discovery** (if enabled) - Finds related videos in your library

### Viewing Your Library

The Library tab provides powerful browsing and discovery features:

#### **📚 Library Grid View**

- **Responsive Grid Layout** - Thumbnail cards with key metadata
- **Watch Status Indicators** - Visual badges for unwatched/in-progress/watched
- **Collection Badges** - Quick visual grouping by collection
- **Quick Actions** - Watch on YouTube, Edit, or Delete directly from cards

#### **🔍 Advanced Filtering**

1. **Filter by Collection** - Show only videos from specific collections
2. **Filter by Watch Status** - Unwatched, In Progress, or Watched videos
3. **Sort Options**:
   - Recently Added (newest first)
   - Oldest First
   - Title (A-Z or Z-A)
4. **Search** - Real-time search across titles, channels, and descriptions
5. **Recently Added Section** - Quick access to your 5 most recent saves

#### **📊 Detail View**

Click any video card to see comprehensive information:

**Metadata Display:**

- Video title, channel, thumbnail, duration
- Published date, saved date, last watched date
- Watch status and progress percentage
- YouTube video ID and entry ID

**AI Insights Section:**

- Full AI-generated summary
- Suggested category (resolved from ID to name)
- Generated tags (resolved from IDs to names)
- Processing metadata (model used, confidence score)

**User Content:**

- Personal notes
- Collection memberships (multiple supported)
- Custom tags

**Actions Available:**

- ▶️ **Watch on YouTube** - Opens video in new tab
- ✏️ **Edit** - Opens preview modal for editing (see below)
- 🗑️ **Delete** - Removes video from library

#### **✏️ Edit from Detail View**

When you click "Edit" in detail view:

1. **Preview Modal Opens** - Pre-populated with all current data
2. **All Fields Editable**:
   - Summary text (AI-generated or manual)
   - Category selection (multi-select dropdown)
   - Tags (multi-select dropdown with suggestions)
   - Collections (multi-select dropdown)
   - Personal notes
3. **AI Regeneration Available** - Provide feedback to refine any AI field
4. **Save Updates** - Changes persist to database
5. **Automatic Refresh** - Detail view updates with saved changes
6. **Cancel Option** - Discard all changes and return to detail view

#### **⌨️ Keyboard Shortcuts**

- `Escape` - Close detail view, return to library
- `Ctrl+Enter` - Save changes (when editing)
- `Backspace` - Navigate back to library (when in detail view)

#### **📈 Library Statistics**

Top section shows at-a-glance metrics:

- Total videos saved
- Number of collections
- Unwatched video count

## 🏗️ Architecture & Design Patterns

### Repository Pattern

All data access goes through repository classes extending `BaseRepository`:

```javascript
// BaseRepository provides unified database connection logic
export class BaseRepository {
  constructor(dbName, version) { /* ... */ }
  async getDatabase() { /* Browser/Node.js compatible */ }
  _setupStores(db, oldVersion, newVersion) { /* Abstract - override in subclass */ }
}

// Concrete repositories inherit shared functionality
export class CategoryRepository extends BaseRepository {
  constructor() { super('YouTubeCollections', 3); }
  _setupStores(db, oldVersion, newVersion) { /* Category-specific setup */ }
  async create(name, options) { /* ... */ }
}
```

**Benefits:**

- ✅ Zero code duplication (116 lines eliminated in Phase 1 refactoring)
- ✅ Consistent error handling and logging
- ✅ Easy testing with mock database
- ✅ Browser and Node.js compatible

### Database Schema (legacy v3 reference)

**Consolidated Database**: `YouTubeCollections` (legacy version 3; current schema is v12 with additional stores)

**Object Stores:**

- `videoEntries` - Main video data with AI insights
- `categories` - Shared categories with usage tracking
- `tags` - Shared tags with related tags and synonyms
- `collections` - User-created collections
- `userQueries` - Chat history (future feature)
- `knowledgeConnections` - Video relationship graph
- `uiState` - UI preferences and state

**Key Indexes:**

- `byNormalizedName` (unique) - Case-insensitive deduplication
- `byUsageCount` - Popular categories/tags sorting
- `byYoutubeId` (unique) - Prevent duplicate video saves
- `byCollection` (multi-entry) - Fast collection filtering

### AI Processing Pipeline

```
User Clicks Save
     ↓
Extract YouTube Metadata (title, author, description, etc.)
     ↓
Save to IndexedDB (processingStatus: 'pending')
     ↓
Check Ollama Available?
     ↓              ↓
   YES            NO
     ↓              ↓
PipelineOrchestrator  Set status: 'offline'
     ↓              ↓
Generate       Display: "Install Ollama"
 Summary            ↓
     ↓         Retry when Ollama detected
Suggest
Category
     ↓
Extract Tags
     ↓
Generate Directional
Summaries (6 types)
     ↓
[Optional]
Find Connections
     ↓
Update status: 'complete'
     ↓
Show Preview Modal
```

## 🧪 Testing

### Running Tests

```bash
# Run all tests (unit + contract + integration)
node tests/run-all.js

# Quick validation (3 core test suites, ~30 seconds)
node tests/run-all.js --quick

# Specific test categories
node tests/run-all.js --unit        # Unit tests only
node tests/run-all.js --contract    # Contract tests only
node tests/run-all.js --integration # Integration tests only

# Test with real Ollama models
node tests/run-all.js --real-models
```

### Test Coverage (Phase 1 Complete)

**Unit Tests**: ✅ 16/16 passing (100%)

- AI Services (4 tests) - OllamaDetection, DynamicSummarizer, ConnectionDiscovery, AIPromptTemplates
- Data Models (5 tests) - VideoEntry, Category, Tag repositories
- AI Status Manager (5 tests) - Status tracking and updates

**Contract Tests**: ✅ 23/23 passing (100%)

- Extension Messages (6 tests) - Background/content script contracts
- Category/Tag Management (17 tests) - CRUD operations, deduplication, merge

**Integration Tests**: ⚠️ Partial

- AI Coordination workflow (working)
- Tier progression (needs update - tiers removed)
- Database migration (schema v3 validated)

### Test Architecture

- **Mock IDB**: Node.js-compatible IndexedDB implementation for testing
- **Contract Validation**: JSON schema validation for all message types
- **Real Model Testing**: Optional tests against user's Ollama installation
- **No Build Required**: Tests run directly with Node.js

### Research Harnesses

Standalone experiments, probes, evals, and verifications live in `research/`; they are not part of `npm test`. See `research/README.md`.

## 🧱 Implementation Areas

### New side panel
- **TypeScript + Vite + Svelte** for type checking, a dev server with HMR, tests, linting/formatting, and a production build.
- **Typed bridge** between the UI and the extension backend; the current bridge is a stub with a clear not-connected result.

### Backend and content scripts
- The existing backend, services, and YouTube content integration remain **vanilla JavaScript**.
- They do not need the Vite build; reload the extension after changes.

## 🔧 Development Guide

### Setup Development Environment

1. **Clone and install Ollama**

   ```bash
   # Install Ollama from https://ollama.ai
   ollama serve  # Start server
   ollama pull qwen3:4b  # Recommended model
   ```

2. **Build and load the extension**
   ```bash
   npm install
   npm run build
   ```
   Then Chrome → `chrome://extensions/` → Enable Developer Mode → Load unpacked → select the project root.

3. **Make changes**
   - New UI: edit `src/`, run `npm run dev` for HMR, or run `npm run build` and reload the extension.
   - Backend/content scripts: edit the vanilla JS files and reload the extension; they do not need the Vite build.

### Common Development Tasks

**Add a new repository:**

```javascript
// models/MyRepository.js
import { BaseRepository } from './BaseRepository.js';

export class MyRepository extends BaseRepository {
  constructor() {
    super('YouTubeCollections', 3);  // dbName, version
  }
  
  _setupStores(db, oldVersion, newVersion) {
    if (!db.objectStoreNames.contains('myStore')) {
      const store = db.createObjectStore('myStore', { keyPath: 'id' });
      store.createIndex('byName', 'name', { unique: false });
    }
  }
  
  async create(data) {
    const db = await this.getDatabase();
    // ... your CRUD logic
  }
}
```

**Add a new AI prompt template:**

```javascript
// services/AIPromptTemplates.js
export function getMyNewPrompt(context) {
  return `
Analyze this video: ${context.title}
Description: ${context.description}

Provide analysis for: ...
  `.trim();
}
```

**Update database schema:**

```javascript
// lib/DatabaseMigration.js
// Increment version number in all repositories
// Add migration logic in _setupStores() methods
if (oldVersion < 4) {
  // Add new store or index
}
```

### Code Examples

**Using a Repository:**

```javascript
import { CategoryRepository } from './models/CategoryRepository.js';

const categoryRepo = new CategoryRepository();

// Get or create category (automatic deduplication)
const category = await categoryRepo.getOrCreate('Programming', {
  color: '#3B82F6',
  icon: '💻'
});

// Search categories
const results = await categoryRepo.search('java');

// Get most used categories
const popular = await categoryRepo.getMostUsed(10);
```

**Using PipelineOrchestrator (spec 010 — model resolved from the active ProviderProfile):**

```javascript
import { PipelineOrchestrator } from './services/PipelineOrchestrator.js';
import { resolveTaskModel } from './services/AIConfiguration.js';

// The active model is resolved from the user's saved ProviderProfile, not a
// hardcoded config block. resolveTaskModel() throws a clear error if none is set.
const model = await resolveTaskModel('summary');

const orchestrator = new PipelineOrchestrator({ /* repos, aiClient, ... */ });
```

**Using MultiSelectDropdown Component:**

```javascript
import { MultiSelectDropdown } from './lib/MultiSelectDropdown.js';

// Create dropdown for category selection
const categoryDropdown = new MultiSelectDropdown({
  container: document.querySelector('#category-container'),
  options: [
    { id: 'cat-1', name: 'Programming', icon: '💻', usageCount: 15 },
    { id: 'cat-2', name: 'Tutorial', icon: '📚', usageCount: 8 }
  ],
  selected: ['cat-1'],  // Pre-selected IDs
  maxSelections: 1,     // Single selection mode
  allowCreate: true,    // Allow inline creation
  searchable: true,     // Enable search/filter
  placeholder: 'Select category...',
  
  // Callbacks
  onChange: (selectedOptions) => {
    console.log('Selected:', selectedOptions);
  },
  onCreate: async (newItem) => {
    // Create category in database
    const category = await categoryRepo.create({ name: newItem.name });
    return {
      id: category.categoryId,
      name: category.name,
      normalizedName: category.normalizedName,
      usageCount: 0
    };
  },
  onSearch: (query) => {
    // Optional: Load async results
  }
});

// Programmatic control
categoryDropdown.addSelection('cat-2');
categoryDropdown.removeSelection('cat-1');
categoryDropdown.setOptions(newOptions);
categoryDropdown.open();
categoryDropdown.close();
categoryDropdown.destroy();  // Cleanup
```

**Using PreviewModal Component:**

```javascript
import { PreviewModal } from './lib/PreviewModal.js';
import { CategoryRepository } from './models/CategoryRepository.js';
import { TagRepository } from './models/TagRepository.js';

// Create modal instance (reusable)
const previewModal = new PreviewModal({
  title: 'Preview Video',
  allowEditing: true,
  allowRegeneration: true,
  showConnections: false,  // Tier 3 feature
  categoryRepository: new CategoryRepository(),
  tagRepository: new TagRepository(),
  
  // Callbacks
  onSave: async (editedData) => {
    console.log('Saving with modifications:', editedData.modifications);
    await videoRepo.update(videoId, editedData);
  },
  onCancel: () => {
    console.log('User cancelled');
  },
  onRegenerate: async (field, feedback) => {
    // Regenerate the field through the live regeneration handler
    const result = await regenerateAIField(videoId, field, feedback);
    return result;
  },
  onFieldChange: (field, oldValue, newValue) => {
    console.log(`${field} changed: ${oldValue} → ${newValue}`);
  }
});

// Populate and show modal
previewModal.populate({
  metadata: {
    title: 'Learn JavaScript in 10 Minutes',
    channelTitle: 'CodeMaster',
    thumbnailUrl: 'https://...',
    publishedAt: '2025-10-15T10:00:00Z',
    duration: 600,
    canonicalUrl: 'https://youtube.com/watch?v=abc123'
  },
  aiInsights: {
    summary: 'Comprehensive JavaScript tutorial...',
    suggestedCategory: 'cat-1',
    generatedTags: ['tag-1', 'tag-2'],
    confidence: 0.87
  },
  userInputs: {
    notes: 'Watch later for project',
    collections: ['default']
  },
  validation: {
    isValid: true,
    errors: [],
    isDuplicate: false
  }
});

previewModal.open();

// Programmatic control
previewModal.setSummary('Updated summary');
previewModal.setCategory('cat-2');
previewModal.setTags(['tag-3', 'tag-4']);
previewModal.setLoading(true, 'Regenerating summary...');
previewModal.showBanner('warning', 'This video is already saved');
previewModal.validate();
previewModal.close();
previewModal.destroy();  // Cleanup when done
```

**Chrome Extension APIs:**

```javascript
// Send message to background script
chrome.runtime.sendMessage({
  kind: 'SAVE_VIDEO',
  payload: { youtubeId, collections, tags, notes }
});

// Listen for messages
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.kind === 'AI_PROCESSING_COMPLETE') {
    // Handle completion
  }
});
```

## 🐛 Debugging

1. **Background Script**: `chrome://extensions/` → Extension details → Service worker → Console
2. **Content Script**: YouTube page → F12 → Console
3. **Popup**: Right-click extension icon → Inspect popup

## 📦 Distribution

For production:

```bash
# Build the new side panel and include dist/ in the package
npm run build

# Or build and print load instructions
./build-extension.sh

# Or manually zip the extension root, including dist/
zip -r youtube-knowledge-shelf.zip . \
  -x "*.git*" "node_modules/*" "tests/*" "specs/*" ".specify/*" ".archive/*"
```

The manifest points to `dist/sidepanel.html`, so the built `dist/` directory must be included in the package. The root `sidepanel.html` is legacy reference material.

Upload the zip file to Chrome Web Store or distribute directly.

## 🗺️ Roadmap

### Phase 1: Foundation ✅ COMPLETE

- [x] Remove tier selection UI (cleanup)
- [x] Category and Tag repositories with deduplication
- [x] Database migration to v3 schema
- [x] BaseRepository pattern (eliminated 116 lines of duplication)
- [x] Contract tests for category/tag management (17/17 passing)
- [x] Foundation refactoring checkpoint
- [x] Documentation update

### Phase 2: UI Components ✅ COMPLETE

- [x] Multi-select dropdown component (categories/tags)
- [x] Preview modal with inline editing
- [x] Styles and design system updates

### Phase 3: Enhanced Save Workflow ✅ COMPLETE

- [x] Ollama prerequisite detection
- [x] Form state preservation
- [x] Video metadata auto-extraction
- [x] Validation with Ollama availability check

### Phase 4: AI Enhancement ✅ COMPLETE

- [x] Always-on AI processing (no toggles)
- [x] Natural language feedback for regeneration
- [x] Model resolution via active ProviderProfile (spec 010; legacy AICoordinator retired)
- [x] Directional summary generation (AIPromptTemplates v2.0.0)
- [x] Ollama auto-reconnect with exponential backoff
- [x] Comprehensive AI service test coverage (94 unit + 54 contract + 35 integration)

### Phase 5: Preview & Edit

- [ ] Preview modal with AI insights
- [ ] Inline editing (multi-select for categories/tags)
- [ ] AI feedback regeneration flow

### Phase 6: Library Views

- [ ] Enhanced grid layout with detail expansion
- [ ] Filter by categories and AI status
- [ ] Edit modal from detail view

### Phase 7: Semantic Search Foundation ✅ COMPLETE

Build a semantic search system that enables natural language queries over your video collection, preparing for Phase 8 conversational chat.

#### Features

- **Multi-Chunk Embeddings**: Videos are split into ~1000 char chunks, each indexed with 768-dimensional embeddings
- **Precise Detail Retrieval**: Find exact explanations like "explain backpropagation using chain rule" in specific video sections
- **Query-Time Retrieval**: Find relevant videos by asking natural language questions
- **Local AI**: All embedding generation via local Ollama (embeddinggemma:latest model), privacy-first
- **Performance Optimized**: ~70ms per chunk embedding, search across all chunks to find best matches
- **Zero Information Loss**: Full summaries preserved - no compression, no detail loss
- **Session Cache**: Service Worker cache reduces repeated query time

#### Architecture

**Multi-Chunk RAG Pattern (Google Gemma Cookbook)**:
- Summaries split at sentence boundaries (~1000 chars per chunk)
- Each chunk gets independent 768D embedding
- Query-time: Find best-matching chunk per video → rank videos
- Follows official Google RAG examples (not compression-based)

**Why Multi-Chunk Strategy?**
1. **Zero Detail Loss**: Full content preserved, no AI compression artifacts
2. **Precise Matching**: Finds specific explanations, not just holistic topics  
3. **Proven Pattern**: Matches LangChain, LlamaIndex, ChromaDB implementations
4. **Better for "Find Where X is Explained"**: Chunk-level precision vs holistic matching
#### Usage

**Check Ollama Status**:
```bash
curl http://127.0.0.1:11434/api/embeddings \
  -d '{"model": "embeddinggemma:latest", "prompt": "test"}'
```

**Search Example** (Phase 8 Preview):
```javascript
import { EmbeddingService } from './services/EmbeddingService.js';
import { EmbeddingStore } from './services/EmbeddingStore.js';

// Generate query embedding
const queryEmbedding = await EmbeddingService.generateEmbedding(
  'explain backpropagation using chain rule'
);

// Find top-5 similar videos (searches all chunks, returns best matches)
const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);

for (const { video, similarityScore, matchedChunk, matchedChunkIndex } of results) {
  console.log(`${video.title}: ${similarityScore.toFixed(3)}`);
  console.log(`  Matched chunk ${matchedChunkIndex + 1}: ${matchedChunk.slice(0, 100)}...`);
}
```Find top-5 similar videos
const results = await EmbeddingStore.findSimilar(queryEmbedding, 5);

for (const { video, similarityScore } of results) {
  console.log(`${video.title}: ${similarityScore.toFixed(3)}`);
}
```
#### Performance

- **Embedding Generation**: ~70ms per chunk (Ollama embeddinggemma:latest)
- **Chunking**: <10ms to split 15K char summary into ~15 chunks
- **Total Save Time**: ~1-1.5 seconds for 15 chunks (sequential generation)
- **Semantic Search**: ~100-200ms for 1000 videos × 15 chunks = 15K embeddings (dot product)
- **Cached Queries**: <50ms (Service Worker cache)
- **Storage**: ~46 KB per video (15 chunks × 768 dims × 4 bytes) (~46 MB for 1000 videos)
- **Memory**: ~46 MB cache for 1000 videosg (~7.1 MB for 1000 videos)
- **Memory**: ~4 MB cache for 1000 videos

#### Testing

Run integration tests:
```bash
node --test tests/integration/embedding-search.test.js
```

Validate manually:
```bash
# See quickstart guide
#### Implementation Status

- [x] EmbeddingService.chunkText() - Sentence-boundary chunking (~2500 chars)
- [x] EmbeddingService.generateEmbeddingsForChunks() - Batch embedding generation
- [x] EmbeddingStore - Multi-chunk similarity search (finds best chunk per video)
- [x] VideoEntry extension - chunkEmbeddings[] + chunkTexts[] fields
- [x] Save workflow integration - Auto-generate chunk embeddings on save
- [x] Service Worker multi-chunk cache (session-only)
- [x] Test migration - All tests updated to multi-chunk schema
- [x] Documentation and code commentso-generate embeddings on save
- [x] Service Worker embedding cache (session-only)
- [x] Integration tests (6/8 passing, core functionality validated)
- [x] Documentation and code comments

#### Next: Phase 8 Conversational Chat

Phase 7 provides the foundation for Phase 8, which will add:
- Conversational chat interface in sidepanel
- Natural language queries using semantic search
- Context building from top-K similar videos
- Answer synthesis via Ollama chat models

---

### Phase 8: Conversational Chat RAG

- [ ] Chat UI component (streaming responses)
- [ ] Query-time semantic search (find top-K relevant videos per question)
- [ ] Context-aware responses (RAG with video summaries)
- [ ] Source attribution (show which videos answered the question)
- [ ] Conversation history and branching
- [ ] Natural language video management ("save this video about React")

### Phase 9: Polish & Advanced Features

- [ ] Ollama connection monitoring
- [ ] Setup guide for first-time users
- [ ] Loading indicators and progress tracking
- [ ] Keyboard shortcuts
- [ ] E2E testing

## 🤝 Contributing

This extension is built for simplicity. When contributing:

- Keep backend/content changes in vanilla JavaScript unless a change crosses into the new UI
- New UI changes: TypeScript + Svelte, following the frontend conventions and the relevant phase plan under `tasks/phase_*/plan.md`
- Use modern JavaScript (ES2020+)
- Follow Chrome extension best practices
- Test in latest Chrome version

## 📚 Documentation

### Architecture & Design Patterns

- **[Category/Tag ID vs Name Data Flow](docs/T052-category-tag-id-name-flow.md)** - Critical guide on handling categories and tags through the save/edit workflow. **READ THIS** if working with PreviewModal, repositories, or AI-generated suggestions.

### Implementation Summaries

- Task summaries available in `docs/T0XX-implementation-summary.md` files
- Refactoring checkpoints in `docs/T0XX-refactoring-checkpoint.md` files

## 📄 License

MIT License - feel free to modify and distribute!

---

**Built with a vanilla JS backend and a TypeScript/Vite/Svelte side panel** 🍦
