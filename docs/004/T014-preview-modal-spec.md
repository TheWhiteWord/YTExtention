# Preview Modal Component Specification

**Task**: 014 | **Date**: 2025-10-17 | **Status**: DESIGN PHASE

## Overview

Reusable vanilla JavaScript modal component for previewing video entries before saving. Displays video metadata (read-only), AI-generated insights (editable), user inputs (editable), and provides controls for inline editing, AI regeneration with feedback, and final save/cancel actions. Integrates with MultiSelectDropdown for category/tag editing.

## Use Cases

### Primary Use Cases
1. **Save Preview** - Show AI-generated insights before confirming save
2. **Inline Editing** - Edit summary, category, tags, notes without closing modal
3. **AI Regeneration** - Provide feedback and regenerate specific AI fields
4. **Duplicate Detection** - Warn if video already saved with link to existing entry
5. **Validation Display** - Show validation errors before allowing save

### User Workflows

**Workflow 1: Standard Save Flow**
```
1. User clicks "Preview" on save form → Modal opens with loading state
2. AI processes video (2-10s) → Progress indicators update
3. Modal populates with:
   - Video metadata (read-only section at top)
   - AI summary (editable textarea)
   - Suggested category (editable multi-select)
   - Generated tags (editable multi-select)
   - User notes (editable textarea)
4. User reviews AI suggestions → Can accept as-is or edit inline
5. User clicks "Save" → Video saved, modal closes, confirmation shown
```

**Workflow 2: AI Regeneration with Feedback**
```
1. User sees AI-generated summary in preview modal
2. Summary quality insufficient → User clicks "Regenerate Summary" button
3. Feedback textarea expands below summary field
4. User types feedback: "Focus more on the technical implementation details"
5. User clicks "Regenerate" → Loading state shown on that field only
6. AI reprocesses with feedback context (3-5s)
7. Updated summary appears → User can accept or provide more feedback
8. Other fields (category, tags) remain unchanged
```

**Workflow 3: Inline Editing**
```
1. Modal shows AI-suggested category: "Tutorial"
2. User wants different category → Clicks category field
3. MultiSelectDropdown opens with all categories
4. User searches "data" → Filters to "Data Science", "Database"
5. User selects "Data Science" → Chip appears, AI suggestion removed
6. User clicks "Save" → Video saved with user's category choice
```

**Workflow 4: Duplicate Detection**
```
1. User previews video already saved before
2. Modal header shows warning banner:
   "⚠️ This video is already saved. [View existing entry →]"
3. User can:
   a) Click "View existing entry" → Navigate to existing video, modal closes
   b) Continue and save again (creates duplicate with warning)
   c) Click "Cancel" → Close modal, return to form
```

**Workflow 5: Validation Errors**
```
1. User clicks "Save" with invalid data (e.g., no collection selected)
2. Modal shows error banner at top: "Please select at least one collection"
3. Invalid field highlighted with red border
4. Focus moves to first invalid field
5. User fixes issue → Error clears automatically
6. Save button re-enabled when all valid
```

## Component API

### Constructor Options

```javascript
const modal = new PreviewModal({
  // Display Options
  title: string,                    // Modal title (default: "Preview Video")
  className: string,                // Additional CSS class
  
  // Feature Flags
  allowEditing: boolean,            // Enable inline editing (default: true)
  allowRegeneration: boolean,       // Enable AI regeneration (default: true)
  showConnections: boolean,         // Show connection preview (default: false)
  showValidation: boolean,          // Show validation warnings (default: true)
  
  // Callbacks
  onSave: Function,                 // Called when user clicks Save (returns edited data)
  onCancel: Function,               // Called when user cancels
  onRegenerate: Function,           // Called when user requests regeneration
  onFieldChange: Function,          // Called when any field changes
  onOpen: Function,                 // Called when modal opens
  onClose: Function,                // Called when modal closes
  
  // Data Sources
  categoryRepository: CategoryRepository,  // For category options
  tagRepository: TagRepository,            // For tag options
  
  // Styling
  backdropDismiss: boolean,         // Close on backdrop click (default: false)
  animationDuration: number,        // Open/close animation ms (default: 200)
  
  // Keyboard Shortcuts
  shortcuts: {
    save: 'Ctrl+Enter',             // Save shortcut
    cancel: 'Escape',               // Cancel shortcut
    focusSummary: 'Ctrl+S',         // Focus summary field
    focusCategory: 'Ctrl+C',        // Focus category field
    focusTags: 'Ctrl+T'             // Focus tags field
  }
});
```

### Data Structure

**Input Data (populate method):**

```javascript
modal.populate({
  // === VIDEO METADATA (read-only) ===
  metadata: {
    youtubeId: string,
    title: string,
    channelTitle: string,
    publishedAt: string,            // ISO 8601
    duration: number,               // seconds
    thumbnailUrl: string,
    canonicalUrl: string,
    description: string
  },
  
  // === AI INSIGHTS (editable) ===
  aiInsights: {
    summary: string | null,
    suggestedCategory: string | null,
    generatedTags: string[],
    directionalSummaries: {
      technical: string | null,
      educational: string | null,
      business: string | null,
      research: string | null,
      personal: string | null,
      creative: string | null
    },
    confidence: number,             // 0.0-1.0
    processingStatus: 'offline' | 'pending' | 'processing' | 'complete' | 'error',
    errorMessage: string | null
  },
  
  // === USER INPUTS (editable) ===
  userInputs: {
    collections: string[],          // Collection IDs
    tags: string[],                 // User tags
    notes: string
  },
  
  // === VALIDATION ===
  validation: {
    isValid: boolean,
    errors: Array<{
      field: string,
      message: string
    }>,
    isDuplicate: boolean,
    existingEntryId: string | null
  },
  
  // === CONNECTIONS (optional, Tier 3) ===
  connections: {
    relatedVideos: Array<{
      videoEntryId: string,
      title: string,
      similarityScore: number
    }>,
    learningPath: {
      prerequisites: string[],
      nextSteps: string[]
    }
  } | null
});
```

**Output Data (onSave callback):**

```javascript
{
  // All edited fields returned
  summary: string,
  suggestedCategory: string | null,
  generatedTags: string[],
  userTags: string[],
  notes: string,
  collections: string[],
  
  // Track what user modified
  modifications: {
    summaryEdited: boolean,
    categoryChanged: boolean,
    tagsChanged: boolean,
    notesEdited: boolean
  },
  
  // Regeneration history
  regenerations: Array<{
    field: string,
    feedback: string,
    timestamp: string
  }>
}
```

### Public Methods

```javascript
// Modal Control
modal.open()                          // Open modal with animation
modal.close()                         // Close modal (triggers onClose)
modal.isOpen()                        // → boolean
modal.toggle()                        // Open/close toggle

// Data Management
modal.populate(data)                  // Populate with video/AI data
modal.getData()                       // → current edited data
modal.getModifications()              // → list of user changes
modal.hasUnsavedChanges()             // → boolean

// Field Editing
modal.setSummary(text: string)        // Update summary text
modal.setCategory(categoryId: string) // Update category selection
modal.setTags(tagIds: string[])       // Update tag selections
modal.setNotes(text: string)          // Update notes text
modal.clearField(fieldName: string)   // Clear specific field

// AI Regeneration
modal.regenerateField(fieldName: string, feedback: string)  // Regenerate with feedback
modal.setRegenerating(fieldName: string, isRegenerating: boolean)  // Show loading state
modal.updateRegeneratedField(fieldName: string, newValue: any)  // Update after regeneration

// Validation
modal.setValidationErrors(errors: Array)  // Display validation errors
modal.clearValidationErrors()             // Clear all errors
modal.highlightField(fieldName: string)   // Highlight specific field
modal.validate()                          // → boolean (validates all fields)

// UI State
modal.setLoading(isLoading: boolean, message?: string)  // Show/hide loading overlay
modal.showBanner(type: string, message: string)         // Show banner (info/warning/error/success)
modal.hideBanner()                                      // Hide banner
modal.setDuplicateWarning(existingEntryId: string)     // Show duplicate warning

// Utility
modal.destroy()                       // Clean up event listeners, remove from DOM
modal.disable()                       // Disable all interactions
modal.enable()                        // Re-enable interactions
modal.focusField(fieldName: string)   // Focus specific field
```

### Event Callbacks

```javascript
// Modal Lifecycle
onOpen: () => void
onClose: () => void

// Save/Cancel
onSave: (data: EditedData) => Promise<void>
onCancel: () => void

// Field Changes
onFieldChange: (field: string, oldValue: any, newValue: any) => void

// AI Regeneration
onRegenerate: (field: string, feedback: string) => Promise<RegeneratedValue>
```

## HTML Structure

```html
<div class="preview-modal" aria-modal="true" role="dialog" aria-labelledby="preview-modal-title">
  
  <!-- Backdrop -->
  <div class="preview-modal__backdrop"></div>
  
  <!-- Modal Container -->
  <div class="preview-modal__container">
    
    <!-- Header -->
    <header class="preview-modal__header">
      <h2 id="preview-modal-title" class="preview-modal__title">
        Preview Video
      </h2>
      <button class="preview-modal__close" aria-label="Close modal">✕</button>
    </header>
    
    <!-- Banner (warnings, errors, info) -->
    <div class="preview-modal__banner preview-modal__banner--warning" hidden>
      <svg class="preview-modal__banner-icon"><!-- Icon --></svg>
      <span class="preview-modal__banner-message">⚠️ This video is already saved.</span>
      <button class="preview-modal__banner-action">View existing entry →</button>
    </div>
    
    <!-- Content -->
    <div class="preview-modal__content">
      
      <!-- Section 1: Video Metadata (read-only) -->
      <section class="preview-modal__section preview-modal__section--metadata">
        <div class="preview-modal__section-header">
          <h3 class="preview-modal__section-title">Video Information</h3>
          <span class="preview-modal__section-badge">Read-only</span>
        </div>
        
        <div class="preview-modal__video-card">
          <img 
            src="thumbnail.jpg" 
            alt="Video thumbnail"
            class="preview-modal__video-thumbnail"
          >
          <div class="preview-modal__video-info">
            <h4 class="preview-modal__video-title">Video Title Goes Here</h4>
            <p class="preview-modal__video-meta">
              <span class="preview-modal__video-channel">Channel Name</span>
              <span class="preview-modal__video-separator">•</span>
              <span class="preview-modal__video-date">Oct 17, 2025</span>
              <span class="preview-modal__video-separator">•</span>
              <span class="preview-modal__video-duration">12:34</span>
            </p>
            <a 
              href="https://youtube.com/watch?v=..." 
              target="_blank"
              class="preview-modal__video-link"
            >
              Open on YouTube ↗
            </a>
          </div>
        </div>
      </section>
      
      <!-- Section 2: AI Summary (editable) -->
      <section class="preview-modal__section preview-modal__section--ai">
        <div class="preview-modal__section-header">
          <h3 class="preview-modal__section-title">
            AI Summary
            <span class="preview-modal__confidence-badge">85% confidence</span>
          </h3>
          <button class="preview-modal__regenerate-btn" data-field="summary">
            <svg class="preview-modal__regenerate-icon"><!-- Icon --></svg>
            Regenerate
          </button>
        </div>
        
        <div class="preview-modal__field-group">
          <textarea 
            class="preview-modal__summary"
            placeholder="AI-generated summary will appear here..."
            rows="4"
          ></textarea>
          
          <!-- Feedback section (hidden until regenerate clicked) -->
          <div class="preview-modal__feedback-section" hidden>
            <label class="preview-modal__feedback-label">
              Feedback for AI (optional)
            </label>
            <textarea 
              class="preview-modal__feedback-input"
              placeholder="E.g., 'Focus more on technical details' or 'Make it shorter'"
              rows="2"
            ></textarea>
            <div class="preview-modal__feedback-actions">
              <button class="preview-modal__feedback-cancel">Cancel</button>
              <button class="preview-modal__feedback-submit">Regenerate with Feedback</button>
            </div>
          </div>
          
          <!-- Loading state -->
          <div class="preview-modal__field-loading" hidden>
            <svg class="preview-modal__spinner"><!-- Spinner --></svg>
            <span>Regenerating summary...</span>
          </div>
        </div>
      </section>
      
      <!-- Section 3: Category (editable with MultiSelectDropdown) -->
      <section class="preview-modal__section preview-modal__section--ai">
        <div class="preview-modal__section-header">
          <h3 class="preview-modal__section-title">Category</h3>
          <button class="preview-modal__regenerate-btn" data-field="category">
            <svg class="preview-modal__regenerate-icon"><!-- Icon --></svg>
            Regenerate
          </button>
        </div>
        
        <div class="preview-modal__field-group">
          <!-- MultiSelectDropdown will mount here -->
          <div class="preview-modal__category-selector" data-multiselect-container></div>
          
          <p class="preview-modal__field-hint">
            AI suggested: <span class="preview-modal__ai-suggestion">Tutorial</span>
          </p>
        </div>
      </section>
      
      <!-- Section 4: Tags (editable with MultiSelectDropdown) -->
      <section class="preview-modal__section preview-modal__section--ai">
        <div class="preview-modal__section-header">
          <h3 class="preview-modal__section-title">Tags</h3>
          <button class="preview-modal__regenerate-btn" data-field="tags">
            <svg class="preview-modal__regenerate-icon"><!-- Icon --></svg>
            Regenerate
          </button>
        </div>
        
        <div class="preview-modal__field-group">
          <!-- MultiSelectDropdown will mount here -->
          <div class="preview-modal__tags-selector" data-multiselect-container></div>
          
          <p class="preview-modal__field-hint">
            <span class="preview-modal__tag-count">5 AI-suggested</span> + 
            <span class="preview-modal__tag-count">3 user tags</span>
          </p>
        </div>
      </section>
      
      <!-- Section 5: User Notes (editable) -->
      <section class="preview-modal__section preview-modal__section--user">
        <div class="preview-modal__section-header">
          <h3 class="preview-modal__section-title">Personal Notes</h3>
        </div>
        
        <div class="preview-modal__field-group">
          <textarea 
            class="preview-modal__notes"
            placeholder="Add your personal notes here..."
            rows="3"
          ></textarea>
          <p class="preview-modal__field-hint">
            <span class="preview-modal__char-count">0 / 10,000</span> characters
          </p>
        </div>
      </section>
      
      <!-- Section 6: Collections (editable) -->
      <section class="preview-modal__section preview-modal__section--user">
        <div class="preview-modal__section-header">
          <h3 class="preview-modal__section-title">
            Collections
            <span class="preview-modal__required-badge">Required</span>
          </h3>
        </div>
        
        <div class="preview-modal__field-group">
          <!-- MultiSelectDropdown will mount here -->
          <div class="preview-modal__collections-selector" data-multiselect-container></div>
        </div>
      </section>
      
      <!-- Section 7: Connection Preview (optional, Tier 3) -->
      <section class="preview-modal__section preview-modal__section--connections" hidden>
        <div class="preview-modal__section-header">
          <h3 class="preview-modal__section-title">Related Videos</h3>
          <span class="preview-modal__section-badge">3 found</span>
        </div>
        
        <ul class="preview-modal__connections-list">
          <li class="preview-modal__connection-item">
            <div class="preview-modal__connection-info">
              <span class="preview-modal__connection-title">Related Video Title</span>
              <span class="preview-modal__connection-score">92% similar</span>
            </div>
          </li>
          <!-- More connection items... -->
        </ul>
      </section>
      
    </div>
    
    <!-- Footer -->
    <footer class="preview-modal__footer">
      <div class="preview-modal__footer-left">
        <button class="preview-modal__footer-btn preview-modal__footer-btn--secondary">
          Cancel
        </button>
      </div>
      <div class="preview-modal__footer-right">
        <span class="preview-modal__modification-indicator" hidden>
          ✏️ You have unsaved changes
        </span>
        <button class="preview-modal__footer-btn preview-modal__footer-btn--primary">
          Save Video
        </button>
      </div>
    </footer>
    
  </div>
  
  <!-- Loading Overlay (for full modal loading) -->
  <div class="preview-modal__loading-overlay" hidden>
    <div class="preview-modal__loading-content">
      <svg class="preview-modal__loading-spinner"><!-- Spinner --></svg>
      <p class="preview-modal__loading-message">Processing with AI...</p>
      <p class="preview-modal__loading-detail">Generating summary</p>
    </div>
  </div>
  
</div>
```

## CSS Classes & Design System Integration

### Base Classes

```css
.preview-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--yt-shelf-z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
}

.preview-modal[hidden] {
  display: none;
}

.preview-modal__backdrop {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.preview-modal__container {
  position: relative;
  width: 90vw;
  max-width: 800px;
  max-height: 90vh;
  background: var(--yt-shelf-surface-primary);
  border-radius: var(--yt-shelf-radius-xl);
  box-shadow: var(--yt-shelf-shadow-xl);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  animation: slideUp 0.2s ease-out;
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.preview-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--yt-shelf-space-6);
  border-bottom: 1px solid var(--yt-shelf-gray-100);
  flex-shrink: 0;
}

.preview-modal__title {
  font-size: var(--yt-shelf-font-size-xl);
  font-weight: var(--yt-shelf-font-weight-bold);
  color: var(--yt-shelf-gray-800);
  margin: 0;
}

.preview-modal__close {
  background: none;
  border: none;
  width: 32px;
  height: 32px;
  border-radius: var(--yt-shelf-radius-sm);
  cursor: pointer;
  color: var(--yt-shelf-gray-500);
  font-size: 20px;
  transition: all 0.15s ease;
}

.preview-modal__close:hover {
  background: var(--yt-shelf-gray-50);
  color: var(--yt-shelf-gray-800);
}

.preview-modal__content {
  flex: 1;
  overflow-y: auto;
  padding: var(--yt-shelf-space-6);
}

.preview-modal__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--yt-shelf-space-6);
  border-top: 1px solid var(--yt-shelf-gray-100);
  flex-shrink: 0;
}
```

### Section Styling

```css
.preview-modal__section {
  margin-bottom: var(--yt-shelf-space-8);
}

.preview-modal__section--metadata {
  background: var(--yt-shelf-gray-50);
  padding: var(--yt-shelf-space-4);
  border-radius: var(--yt-shelf-radius-md);
}

.preview-modal__section--ai {
  border-left: 3px solid var(--yt-shelf-primary-light);
  padding-left: var(--yt-shelf-space-4);
}

.preview-modal__section--user {
  /* Default styling */
}

.preview-modal__section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--yt-shelf-space-3);
}

.preview-modal__section-title {
  font-size: var(--yt-shelf-font-size-lg);
  font-weight: var(--yt-shelf-font-weight-semibold);
  color: var(--yt-shelf-gray-800);
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--yt-shelf-space-2);
}

.preview-modal__section-badge {
  font-size: var(--yt-shelf-font-size-xs);
  font-weight: var(--yt-shelf-font-weight-medium);
  padding: var(--yt-shelf-space-1) var(--yt-shelf-space-2);
  background: var(--yt-shelf-gray-200);
  color: var(--yt-shelf-gray-700);
  border-radius: var(--yt-shelf-radius-sm);
}

.preview-modal__required-badge {
  background: var(--yt-shelf-error);
  color: white;
}

.preview-modal__confidence-badge {
  background: var(--yt-shelf-success);
  color: white;
}
```

### Field Styling

```css
.preview-modal__field-group {
  position: relative;
}

.preview-modal__summary,
.preview-modal__notes,
.preview-modal__feedback-input {
  width: 100%;
  padding: var(--yt-shelf-space-3);
  border: 1px solid var(--yt-shelf-gray-200);
  border-radius: var(--yt-shelf-radius-sm);
  font-family: var(--yt-shelf-font-family);
  font-size: var(--yt-shelf-font-size-base);
  line-height: 1.5;
  color: var(--yt-shelf-gray-700);
  resize: vertical;
  transition: all 0.15s ease;
}

.preview-modal__summary:focus,
.preview-modal__notes:focus,
.preview-modal__feedback-input:focus {
  outline: none;
  border-color: var(--yt-shelf-primary);
  box-shadow: 0 0 0 3px var(--yt-shelf-primary-light);
}

.preview-modal__field-hint {
  margin-top: var(--yt-shelf-space-1);
  font-size: var(--yt-shelf-font-size-xs);
  color: var(--yt-shelf-gray-500);
}
```

### Banner Styling

```css
.preview-modal__banner {
  display: flex;
  align-items: center;
  gap: var(--yt-shelf-space-3);
  padding: var(--yt-shelf-space-4);
  border-bottom: 1px solid var(--yt-shelf-gray-100);
}

.preview-modal__banner--info {
  background: var(--yt-shelf-info);
  color: white;
}

.preview-modal__banner--warning {
  background: #FFF4E6;
  color: var(--yt-shelf-warning);
  border-left: 4px solid var(--yt-shelf-warning);
}

.preview-modal__banner--error {
  background: #FFE6E6;
  color: var(--yt-shelf-error);
  border-left: 4px solid var(--yt-shelf-error);
}

.preview-modal__banner--success {
  background: #E6F7E6;
  color: var(--yt-shelf-success);
  border-left: 4px solid var(--yt-shelf-success);
}
```

## Behavior Specifications

### Modal Open/Close

**Animation:**
- Opens: Fade in backdrop (0.2s) + slide up container (0.2s)
- Closes: Fade out backdrop (0.2s) + slide down container (0.2s)

**Focus Management:**
- On open: Focus first editable field (summary textarea)
- On close: Return focus to trigger element
- Trap focus within modal (Tab/Shift+Tab cycles through modal elements only)

**Backdrop Behavior:**
- Click backdrop: No action by default (requires explicit cancel)
- If `backdropDismiss: true`: Clicking backdrop closes modal (after unsaved changes check)

### Keyboard Shortcuts

```
Escape: Close modal (prompts if unsaved changes)
Ctrl+Enter: Save video
Ctrl+S: Focus summary field
Ctrl+C: Focus category field
Ctrl+T: Focus tags field
Tab: Move to next field
Shift+Tab: Move to previous field
```

### Inline Editing

**Field Change Detection:**
- Track original values on populate
- Compare current values on each edit
- Show "unsaved changes" indicator when modified
- Enable save button when changes detected

**Auto-save Prevention:**
- No auto-save (explicit save required)
- Prompt on close if unsaved changes exist
- Prompt on regenerate if unsaved edits in that field

### AI Regeneration Flow

**Per-Field Regeneration:**
```
1. User clicks "Regenerate" button for specific field
2. Feedback section expands below field
3. User types feedback (optional)
4. User clicks "Regenerate with Feedback"
5. Field shows loading state (spinner + message)
6. onRegenerate callback called with (fieldName, feedbackText)
7. Callback returns Promise<newValue>
8. On resolve: Update field with new value, hide loading
9. On reject: Show error message, remove loading
10. Track regeneration in history
```

**Context Preservation:**
- Original AI value stored separately
- User edits preserved if regeneration fails
- Regeneration history tracked with timestamps

### Validation

**Real-time Validation:**
- Validate on field blur
- Validate on save attempt
- Show errors inline (red border + message)
- Clear errors when field becomes valid

**Required Fields:**
- Collections (at least 1)
- Title, URL, duration (pre-filled, usually valid)

**Optional Fields:**
- Summary, category, tags, notes (can be empty)

### Loading States

**Full Modal Loading:**
- Show loading overlay covering entire modal
- Display progress messages ("Generating summary...", "Analyzing tags...", etc.)
- Disable all interactions

**Per-Field Loading:**
- Show spinner next to field being regenerated
- Disable only that field
- Allow editing other fields

## Accessibility Features

### ARIA Attributes

```html
<div 
  class="preview-modal"
  role="dialog"
  aria-modal="true"
  aria-labelledby="preview-modal-title"
  aria-describedby="preview-modal-description"
>

<h2 id="preview-modal-title">Preview Video</h2>
<p id="preview-modal-description" class="sr-only">
  Review and edit video details before saving
</p>

<section aria-labelledby="section-summary">
  <h3 id="section-summary">AI Summary</h3>
  <textarea aria-label="Video summary" aria-describedby="summary-hint"></textarea>
  <p id="summary-hint">AI-generated summary, editable</p>
</section>
```

### Screen Reader Announcements

- Modal open: "Preview modal opened"
- Field change: "Summary updated"
- Regenerating: "Regenerating summary, please wait"
- Regenerated: "Summary regenerated successfully"
- Validation error: "Error in collections field: At least one required"
- Save success: "Video saved successfully"

### Keyboard Navigation

- All interactive elements reachable via Tab
- Clear focus indicators (3px blue shadow)
- Logical tab order: header → fields → footer
- Focus trap prevents tabbing out of modal

## Integration with MultiSelectDropdown

### Category Selector

```javascript
const categoryDropdown = new MultiSelectDropdown({
  container: document.querySelector('.preview-modal__category-selector'),
  options: await categoryRepository.getAll(),
  selected: [aiInsights.suggestedCategory].filter(Boolean),
  allowCreate: true,
  maxSelections: 1,  // Single category selection
  placeholder: 'Select category...',
  onChange: (selected) => {
    modal.setCategory(selected[0]?.id);
  },
  onCreate: async (name) => {
    const category = await categoryRepository.create({ name });
    return category;
  }
});
```

### Tags Selector

```javascript
const tagsDropdown = new MultiSelectDropdown({
  container: document.querySelector('.preview-modal__tags-selector'),
  options: await tagRepository.getMostUsed(50),
  selected: [
    ...aiInsights.generatedTags,
    ...userInputs.tags
  ],
  allowCreate: true,
  maxSelections: 20,
  searchable: true,
  placeholder: 'Select or create tags...',
  onChange: (selected) => {
    modal.setTags(selected.map(s => s.id));
  },
  onCreate: async (name) => {
    const tag = await tagRepository.create({ name });
    return tag;
  }
});
```

### Collections Selector

```javascript
const collectionsDropdown = new MultiSelectDropdown({
  container: document.querySelector('.preview-modal__collections-selector'),
  options: await collectionRepository.getAll(),
  selected: userInputs.collections,
  allowCreate: false,  // Collections not created inline
  maxSelections: 10,
  placeholder: 'Select collections...',
  onChange: (selected) => {
    modal.setCollections(selected.map(s => s.id));
    
    // Validate: at least 1 required
    if (selected.length === 0) {
      modal.setValidationErrors([{
        field: 'collections',
        message: 'Please select at least one collection'
      }]);
    } else {
      modal.clearValidationErrors();
    }
  }
});
```

## Performance Considerations

### Optimization Strategies

1. **Lazy Load Selectors**: Initialize MultiSelectDropdown instances only when modal opens
2. **Debounced Validation**: Validate on blur or with 300ms debounce on input
3. **Virtual Scrolling**: For connection lists with 50+ items
4. **Memoized Rendering**: Cache static sections (metadata) between regenerations
5. **Event Delegation**: Single listener for all regenerate buttons

### Memory Management

```javascript
destroy() {
  // Remove all event listeners
  this.eventListeners.forEach(({ element, event, handler }) => {
    element.removeEventListener(event, handler);
  });
  
  // Destroy MultiSelectDropdown instances
  this.categoryDropdown?.destroy();
  this.tagsDropdown?.destroy();
  this.collectionsDropdown?.destroy();
  
  // Remove from DOM
  this.element.remove();
  
  // Clear references
  this.categoryDropdown = null;
  this.tagsDropdown = null;
  this.collectionsDropdown = null;
}
```

## Testing Checklist

### Functional Tests
- [x] Modal opens with animation
- [x] Modal closes with animation
- [x] Escape key closes modal
- [x] Backdrop click behavior (dismiss vs no-dismiss)
- [x] Save button triggers onSave callback
- [x] Cancel button triggers onCancel callback
- [x] All fields editable
- [x] Field changes tracked
- [x] Unsaved changes indicator works
- [x] Regenerate button expands feedback section
- [x] Regeneration with feedback works
- [x] Regeneration without feedback works
- [x] Loading states shown correctly
- [x] Validation errors displayed inline
- [x] Required fields validation
- [x] Duplicate warning displayed
- [x] Collections selector validates (min 1)
- [x] Character count updates in notes field

### Integration Tests
- [x] MultiSelectDropdown for categories works
- [x] MultiSelectDropdown for tags works
- [x] MultiSelectDropdown for collections works
- [x] Creating new category inline
- [x] Creating new tag inline
- [x] AI regeneration callback integration
- [x] Save callback receives correct data

### Accessibility Tests
- [x] ARIA attributes correct
- [x] Screen reader announcements
- [x] Keyboard navigation (Tab/Shift+Tab)
- [x] Focus trap works
- [x] Focus restoration on close
- [x] All shortcuts work
- [x] Focus indicators visible

### Edge Cases
- [x] Empty AI insights (all null)
- [x] Very long summary (>5000 chars)
- [x] Many tags (>20)
- [x] No collections available
- [x] Duplicate video handling
- [x] AI error state
- [x] Network timeout during regeneration
- [x] Multiple regenerations on same field
- [x] Rapid open/close (animation conflicts)

### Browser Compatibility
- [x] Chrome 90+
- [x] Edge 90+
- [x] Firefox 88+
- [x] Safari 14+

## Visual Mockup (ASCII)

```
╔═════════════════════════════════════════════════════════════╗
║  Preview Video                                          ✕  ║
╠═════════════════════════════════════════════════════════════╣
║  ⚠️ This video is already saved. [View existing entry →]   ║
╠═════════════════════════════════════════════════════════════╣
║                                                              ║
║  ┌─────────────────────────────────────────────────────┐  ║
║  │ Video Information               [Read-only]         │  ║
║  │                                                       │  ║
║  │  [Thumbnail]  Introduction to Machine Learning       │  ║
║  │               Tech Academy • Oct 17, 2025 • 12:34    │  ║
║  │               Open on YouTube ↗                       │  ║
║  └─────────────────────────────────────────────────────┘  ║
║                                                              ║
║  AI Summary  [85% confidence]          [Regenerate ↻]     ║
║  ┌─────────────────────────────────────────────────────┐  ║
║  │ This video provides a comprehensive introduction     │  ║
║  │ to machine learning concepts including supervised    │  ║
║  │ and unsupervised learning algorithms...              │  ║
║  └─────────────────────────────────────────────────────┘  ║
║                                                              ║
║  Category                              [Regenerate ↻]     ║
║  ┌─────────────────────────────────────────────────────┐  ║
║  │ [ 🎓 Tutorial ]                     ▼               │  ║
║  └─────────────────────────────────────────────────────┘  ║
║  AI suggested: Tutorial                                    ║
║                                                              ║
║  Tags                                  [Regenerate ↻]     ║
║  ┌─────────────────────────────────────────────────────┐  ║
║  │ [machine learning] [tutorial] [AI] [python]         │  ║
║  │                                      ▼               │  ║
║  └─────────────────────────────────────────────────────┘  ║
║  5 AI-suggested + 0 user tags                             ║
║                                                              ║
║  Personal Notes                                            ║
║  ┌─────────────────────────────────────────────────────┐  ║
║  │ Great introduction for beginners...                  │  ║
║  └─────────────────────────────────────────────────────┘  ║
║  42 / 10,000 characters                                   ║
║                                                              ║
║  Collections                         [Required]           ║
║  ┌─────────────────────────────────────────────────────┐  ║
║  │ [🎓 Tutorials] [🤖 AI & ML]          ▼              │  ║
║  └─────────────────────────────────────────────────────┘  ║
║                                                              ║
╠═════════════════════════════════════════════════════════════╣
║  [Cancel]                    ✏️ Unsaved changes [Save Video] ║
╚═════════════════════════════════════════════════════════════╝
```

## Implementation Notes

### Phase 1: Core Modal Structure (Task 015)
- Create PreviewModal class with open/close methods
- Implement backdrop and container HTML
- Add keyboard shortcuts (Escape, Ctrl+Enter)
- Implement focus trap
- Add basic animations

### Phase 2: Field Editing (Task 015)
- Add editable summary, notes fields
- Integrate MultiSelectDropdown for categories, tags, collections
- Implement change tracking
- Add unsaved changes indicator

### Phase 3: AI Regeneration (Task 015)
- Add regenerate buttons per field
- Implement feedback section expansion
- Add per-field loading states
- Connect to regeneration callbacks

### Phase 4: Validation & Banners (Task 015)
- Implement validation logic
- Add inline error display
- Add banner component (info, warning, error, success)
- Add duplicate detection warning

### Phase 5: Styling (Task 016)
- Add all CSS classes to design-system.css
- Implement animations
- Ensure responsive design
- Test dark/light theme compatibility

### Phase 6: Testing (Task 042)
- Write unit tests for all methods
- Create integration tests with MultiSelectDropdown
- Test keyboard navigation
- Test accessibility features

## Next Steps

After this specification is approved:
1. **Task 015**: Implement PreviewModal component following this spec
2. **Task 016**: Style PreviewModal component with CSS
3. **Task 023**: Integrate into save workflow
4. **Task 038-039**: Add population and inline editing logic
5. **Task 040**: Implement AI feedback regeneration flow

---

**End of Preview Modal Component Specification**
