# Multi-Select Dropdown Component Specification

**Task**: 011 | **Date**: 2025-10-17 | **Status**: DESIGN PHASE

## Overview

Reusable vanilla JavaScript multi-select dropdown component for category and tag selection in the YouTube Knowledge Shelf extension. Supports search/filter, inline creation, keyboard navigation, and follows the existing design system.

## Use Cases

### Primary Use Cases
1. **Category Selection** - Select one or multiple categories when saving a video
2. **Tag Selection** - Select multiple tags with autocomplete from existing tags
3. **Collection Filtering** - Multi-select collections in library view filters
4. **AI Tag Refinement** - Quick selection of AI-suggested tags

### User Workflows

**Workflow 1: Basic Selection**
```
1. User clicks dropdown trigger → Dropdown opens
2. User sees list of options (categories/tags with usage counts)
3. User clicks option → Option selected, remains visible in dropdown
4. User clicks outside or presses Escape → Dropdown closes
5. Selected items displayed as removable chips above/below trigger
```

**Workflow 2: Search & Filter**
```
1. User opens dropdown → Focus automatically moves to search input
2. User types "java" → Options filter in real-time to matching items
3. User sees "JavaScript (12)", "Java (8)", "Jakarta (1)"
4. User presses ↓ arrow → First result highlighted
5. User presses Enter → Selected, search clears, shows all options again
```

**Workflow 3: Create New Item**
```
1. User types "machine-learning" in search
2. No exact match found → "Create new: machine-learning" appears at top
3. User presses Enter or clicks → New item created and selected
4. New item added to available options (with usage count 0)
```

**Workflow 4: Keyboard Navigation**
```
- Tab: Focus dropdown trigger
- Enter/Space: Open dropdown
- Escape: Close dropdown
- ↓/↑: Navigate options
- Enter: Select highlighted option
- Backspace (in empty search): Remove last selected item
```

## Component API

### Constructor Options

```javascript
const dropdown = new MultiSelectDropdown({
  // Required
  container: HTMLElement,           // Container to mount component
  
  // Data
  options: Array<Option>,           // Initial options list
  selected: Array<string>,          // Initially selected IDs
  
  // Behavior
  allowCreate: boolean,             // Allow creating new items (default: false)
  maxSelections: number | null,     // Max selections allowed (default: null = unlimited)
  searchable: boolean,              // Enable search/filter (default: true)
  clearable: boolean,               // Show clear all button (default: true)
  closeOnSelect: boolean,           // Close after each selection (default: false)
  
  // Display
  placeholder: string,              // Trigger text when nothing selected
  searchPlaceholder: string,        // Search input placeholder
  emptyMessage: string,             // Message when no options
  noResultsMessage: string,         // Message when search returns nothing
  createPrefix: string,             // Prefix for create option (default: "Create new: ")
  
  // Styling
  className: string,                // Additional CSS class for container
  
  // Callbacks
  onChange: Function,               // Called when selection changes
  onSearch: Function,               // Called on search input (for async loading)
  onCreate: Function,               // Called when new item created
  onOpen: Function,                 // Called when dropdown opens
  onClose: Function,                // Called when dropdown closes
  
  // Validation
  validator: Function,              // Validates new items before creation
  
  // Formatting
  formatOption: Function,           // Custom option display formatter
  formatSelection: Function         // Custom selected item formatter
});
```

### Option Data Structure

```javascript
interface Option {
  id: string;              // Unique identifier
  name: string;            // Display name
  normalizedName: string;  // Lowercase for search matching
  usageCount: number;      // Usage count (for sorting popular items)
  icon?: string;           // Optional emoji icon
  color?: string;          // Optional color (for categories)
  description?: string;    // Optional description (shown as subtitle)
  metadata?: object;       // Additional custom data
}
```

### Public Methods

```javascript
// Selection Management
dropdown.getSelected()                    // → Array<Option>
dropdown.setSelected(ids: Array<string>)  // Set selected items
dropdown.addSelection(id: string)         // Add item to selection
dropdown.removeSelection(id: string)      // Remove item from selection
dropdown.clearSelection()                 // Remove all selections
dropdown.hasSelection(id: string)         // → boolean

// Options Management
dropdown.setOptions(options: Array<Option>)  // Replace all options
dropdown.addOption(option: Option)           // Add single option
dropdown.removeOption(id: string)            // Remove option
dropdown.getOptions()                        // → Array<Option>
dropdown.refreshOptions()                    // Re-fetch from data source

// UI Control
dropdown.open()                           // Open dropdown
dropdown.close()                          // Close dropdown
dropdown.toggle()                         // Toggle open/closed
dropdown.isOpen()                         // → boolean
dropdown.focus()                          // Focus search input

// Utility
dropdown.destroy()                        // Clean up event listeners, remove DOM
dropdown.disable()                        // Disable interaction
dropdown.enable()                         // Enable interaction
dropdown.isDisabled()                     // → boolean
```

### Events

```javascript
// Listen to events
dropdown.on('change', (selected) => {
  // selected: Array<Option>
  console.log('Selection changed:', selected);
});

dropdown.on('search', (query) => {
  // query: string
  // Trigger async search, update options
});

dropdown.on('create', (newItem) => {
  // newItem: { name: string, normalizedName: string }
  // Return Promise<Option> with created item (must include id)
  return categoryRepo.create(newItem.name);
});

dropdown.on('open', () => {
  console.log('Dropdown opened');
});

dropdown.on('close', () => {
  console.log('Dropdown closed');
});

// Remove listener
dropdown.off('change', handler);
```

## HTML Structure

```html
<!-- Root container -->
<div class="multiselect" data-multiselect-id="categories">
  
  <!-- Selected items display (chips above trigger) -->
  <div class="multiselect__selections">
    <div class="multiselect__chip" data-id="cat-1">
      <span class="multiselect__chip-icon">💻</span>
      <span class="multiselect__chip-text">Programming</span>
      <button class="multiselect__chip-remove" aria-label="Remove Programming">
        <svg><!-- X icon --></svg>
      </button>
    </div>
    <div class="multiselect__chip" data-id="cat-2">
      <span class="multiselect__chip-icon">🎓</span>
      <span class="multiselect__chip-text">Tutorials</span>
      <button class="multiselect__chip-remove" aria-label="Remove Tutorials">
        <svg><!-- X icon --></svg>
      </button>
    </div>
  </div>
  
  <!-- Trigger button -->
  <button 
    class="multiselect__trigger" 
    type="button"
    aria-haspopup="listbox"
    aria-expanded="false"
    aria-controls="multiselect-dropdown-categories"
  >
    <span class="multiselect__trigger-text">Select categories...</span>
    <svg class="multiselect__trigger-icon"><!-- Chevron down --></svg>
  </button>
  
  <!-- Dropdown panel -->
  <div 
    class="multiselect__dropdown" 
    id="multiselect-dropdown-categories"
    role="listbox"
    aria-multiselectable="true"
    hidden
  >
    
    <!-- Search input -->
    <div class="multiselect__search">
      <svg class="multiselect__search-icon"><!-- Magnifying glass --></svg>
      <input 
        type="text" 
        class="multiselect__search-input"
        placeholder="Search categories..."
        aria-label="Search categories"
        autocomplete="off"
      >
      <button class="multiselect__search-clear" aria-label="Clear search" hidden>
        <svg><!-- X icon --></svg>
      </button>
    </div>
    
    <!-- Options list -->
    <ul class="multiselect__options">
      
      <!-- Create new option (shown when search has no exact match) -->
      <li 
        class="multiselect__option multiselect__option--create"
        role="option"
        data-create="true"
        data-value="machine-learning"
      >
        <svg class="multiselect__option-icon"><!-- Plus icon --></svg>
        <span class="multiselect__option-text">Create new: <strong>machine-learning</strong></span>
      </li>
      
      <!-- Regular option (not selected) -->
      <li 
        class="multiselect__option"
        role="option"
        data-id="cat-3"
        aria-selected="false"
      >
        <div class="multiselect__option-checkbox">
          <svg class="multiselect__option-checkbox-icon" hidden><!-- Checkmark --></svg>
        </div>
        <span class="multiselect__option-icon">🎨</span>
        <div class="multiselect__option-content">
          <span class="multiselect__option-text">Design</span>
          <span class="multiselect__option-meta">5 videos</span>
        </div>
      </li>
      
      <!-- Selected option -->
      <li 
        class="multiselect__option multiselect__option--selected"
        role="option"
        data-id="cat-1"
        aria-selected="true"
      >
        <div class="multiselect__option-checkbox">
          <svg class="multiselect__option-checkbox-icon"><!-- Checkmark --></svg>
        </div>
        <span class="multiselect__option-icon">💻</span>
        <div class="multiselect__option-content">
          <span class="multiselect__option-text">Programming</span>
          <span class="multiselect__option-meta">12 videos</span>
        </div>
      </li>
      
      <!-- Highlighted option (keyboard navigation) -->
      <li 
        class="multiselect__option multiselect__option--highlighted"
        role="option"
        data-id="cat-4"
        aria-selected="false"
      >
        <div class="multiselect__option-checkbox">
          <svg class="multiselect__option-checkbox-icon" hidden><!-- Checkmark --></svg>
        </div>
        <span class="multiselect__option-icon">📊</span>
        <div class="multiselect__option-content">
          <span class="multiselect__option-text">Data Science</span>
          <span class="multiselect__option-meta">8 videos</span>
        </div>
      </li>
      
    </ul>
    
    <!-- Empty state -->
    <div class="multiselect__empty" hidden>
      <svg class="multiselect__empty-icon"><!-- Empty icon --></svg>
      <p class="multiselect__empty-text">No categories found</p>
    </div>
    
    <!-- Footer (optional - for bulk actions) -->
    <div class="multiselect__footer">
      <button class="multiselect__footer-btn" type="button">
        Clear all (2)
      </button>
      <button class="multiselect__footer-btn multiselect__footer-btn--primary" type="button">
        Done
      </button>
    </div>
    
  </div>
  
</div>
```

## CSS Classes & Design System Integration

### Base Classes (using existing design system tokens)

```css
.multiselect {
  position: relative;
  width: 100%;
}

.multiselect__selections {
  display: flex;
  flex-wrap: wrap;
  gap: var(--yt-shelf-space-2);
  margin-bottom: var(--yt-shelf-space-2);
  min-height: 0; /* Collapses when empty */
}

.multiselect__chip {
  display: inline-flex;
  align-items: center;
  gap: var(--yt-shelf-space-1);
  padding: var(--yt-shelf-space-1) var(--yt-shelf-space-2);
  background: var(--yt-shelf-primary-light);
  border-radius: var(--yt-shelf-radius-sm);
  font-size: var(--yt-shelf-font-size-sm);
  color: var(--yt-shelf-gray-800);
  transition: all 0.15s ease;
}

.multiselect__chip:hover {
  background: var(--yt-shelf-gray-100);
}

.multiselect__chip-remove {
  background: none;
  border: none;
  cursor: pointer;
  padding: 2px;
  color: var(--yt-shelf-gray-500);
  display: flex;
  align-items: center;
}

.multiselect__chip-remove:hover {
  color: var(--yt-shelf-error);
}

.multiselect__trigger {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--yt-shelf-space-3);
  background: var(--yt-shelf-surface-primary);
  border: 1px solid var(--yt-shelf-gray-200);
  border-radius: var(--yt-shelf-radius-sm);
  cursor: pointer;
  font-size: var(--yt-shelf-font-size-base);
  color: var(--yt-shelf-gray-700);
  transition: all 0.15s ease;
}

.multiselect__trigger:hover {
  border-color: var(--yt-shelf-primary);
  background: var(--yt-shelf-gray-50);
}

.multiselect__trigger:focus {
  outline: none;
  border-color: var(--yt-shelf-primary);
  box-shadow: 0 0 0 3px var(--yt-shelf-primary-light);
}

.multiselect__trigger[aria-expanded="true"] {
  border-color: var(--yt-shelf-primary);
}

.multiselect__trigger-icon {
  width: 16px;
  height: 16px;
  transition: transform 0.2s ease;
}

.multiselect__trigger[aria-expanded="true"] .multiselect__trigger-icon {
  transform: rotate(180deg);
}

.multiselect__dropdown {
  position: absolute;
  top: calc(100% + var(--yt-shelf-space-1));
  left: 0;
  right: 0;
  background: var(--yt-shelf-surface-primary);
  border: 1px solid var(--yt-shelf-gray-200);
  border-radius: var(--yt-shelf-radius-md);
  box-shadow: var(--yt-shelf-shadow-lg);
  max-height: 320px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  z-index: var(--yt-shelf-z-dropdown);
}

.multiselect__dropdown[hidden] {
  display: none;
}

.multiselect__search {
  position: relative;
  padding: var(--yt-shelf-space-3);
  border-bottom: 1px solid var(--yt-shelf-gray-100);
}

.multiselect__search-icon {
  position: absolute;
  left: var(--yt-shelf-space-4);
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--yt-shelf-gray-400);
  pointer-events: none;
}

.multiselect__search-input {
  width: 100%;
  padding: var(--yt-shelf-space-2) var(--yt-shelf-space-8);
  border: 1px solid var(--yt-shelf-gray-200);
  border-radius: var(--yt-shelf-radius-sm);
  font-size: var(--yt-shelf-font-size-sm);
}

.multiselect__search-input:focus {
  outline: none;
  border-color: var(--yt-shelf-primary);
}

.multiselect__search-clear {
  position: absolute;
  right: var(--yt-shelf-space-4);
  top: 50%;
  transform: translateY(-50%);
  background: none;
  border: none;
  cursor: pointer;
  padding: var(--yt-shelf-space-1);
  color: var(--yt-shelf-gray-400);
}

.multiselect__options {
  list-style: none;
  margin: 0;
  padding: var(--yt-shelf-space-2) 0;
  overflow-y: auto;
  max-height: 240px;
}

.multiselect__option {
  display: flex;
  align-items: center;
  gap: var(--yt-shelf-space-2);
  padding: var(--yt-shelf-space-2) var(--yt-shelf-space-3);
  cursor: pointer;
  transition: background 0.15s ease;
}

.multiselect__option:hover,
.multiselect__option--highlighted {
  background: var(--yt-shelf-gray-50);
}

.multiselect__option--selected {
  background: var(--yt-shelf-primary-light);
}

.multiselect__option--create {
  border-bottom: 1px solid var(--yt-shelf-gray-100);
  color: var(--yt-shelf-primary);
  font-weight: var(--yt-shelf-font-weight-medium);
}

.multiselect__option-checkbox {
  width: 18px;
  height: 18px;
  border: 2px solid var(--yt-shelf-gray-300);
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.multiselect__option--selected .multiselect__option-checkbox {
  background: var(--yt-shelf-primary);
  border-color: var(--yt-shelf-primary);
}

.multiselect__option-checkbox-icon {
  width: 12px;
  height: 12px;
  color: white;
}

.multiselect__option-icon {
  font-size: 16px;
  flex-shrink: 0;
}

.multiselect__option-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.multiselect__option-text {
  font-size: var(--yt-shelf-font-size-sm);
  color: var(--yt-shelf-gray-800);
}

.multiselect__option-meta {
  font-size: var(--yt-shelf-font-size-xs);
  color: var(--yt-shelf-gray-500);
}

.multiselect__empty {
  padding: var(--yt-shelf-space-8);
  text-align: center;
  color: var(--yt-shelf-gray-500);
}

.multiselect__empty-icon {
  width: 48px;
  height: 48px;
  margin: 0 auto var(--yt-shelf-space-3);
  opacity: 0.3;
}

.multiselect__footer {
  display: flex;
  justify-content: space-between;
  gap: var(--yt-shelf-space-2);
  padding: var(--yt-shelf-space-3);
  border-top: 1px solid var(--yt-shelf-gray-100);
}

.multiselect__footer-btn {
  flex: 1;
  padding: var(--yt-shelf-space-2) var(--yt-shelf-space-3);
  border: 1px solid var(--yt-shelf-gray-200);
  border-radius: var(--yt-shelf-radius-sm);
  background: var(--yt-shelf-surface-primary);
  cursor: pointer;
  font-size: var(--yt-shelf-font-size-sm);
  transition: all 0.15s ease;
}

.multiselect__footer-btn:hover {
  background: var(--yt-shelf-gray-50);
}

.multiselect__footer-btn--primary {
  background: var(--yt-shelf-primary);
  color: white;
  border-color: var(--yt-shelf-primary);
}

.multiselect__footer-btn--primary:hover {
  background: var(--yt-shelf-primary-hover);
}

/* Disabled state */
.multiselect--disabled {
  opacity: 0.6;
  pointer-events: none;
}
```

## Behavior Specifications

### Search & Filter

**Algorithm:**
1. Normalize search query (lowercase, trim)
2. Filter options where:
   - `option.normalizedName.includes(query)` OR
   - `option.name.toLowerCase().includes(query)` OR
   - `option.description?.toLowerCase().includes(query)`
3. Sort results by:
   - Exact matches first
   - Starts-with matches second
   - Contains matches third
   - Within each group, sort by `usageCount` descending

**Create New Item Trigger:**
- Show "Create new: {query}" when:
  - Search query is not empty
  - No exact match exists (`option.normalizedName === query`)
  - `allowCreate === true`
  - Query passes validation (if validator provided)

### Keyboard Navigation

```
Key Bindings:
- Tab: Focus trigger (when closed) / Focus search (when open)
- Enter/Space: Toggle dropdown (trigger focused) / Select option (option highlighted)
- Escape: Close dropdown, restore focus to trigger
- ↓ Arrow: Highlight next option (circular)
- ↑ Arrow: Highlight previous option (circular)
- Home: Highlight first option
- End: Highlight last option
- Backspace: Remove last selected chip (when search empty)
- A-Z: Type to search (when dropdown open)
```

**Focus Management:**
- Opening dropdown → Auto-focus search input
- Selecting option → Keep focus in search (unless closeOnSelect=true)
- Closing dropdown → Restore focus to trigger
- Creating new item → Keep focus in search, clear query

### Selection Behavior

**Single Click:**
- Unselected option → Add to selection
- Selected option → Remove from selection

**Chip Removal:**
- Click X button → Remove from selection
- Backspace in empty search → Remove last chip

**Max Selections:**
- When `maxSelections` reached → Disable unselected options
- Show message: "Maximum {maxSelections} items selected"
- Allow deselection to make room for new selections

### Accessibility Features

**ARIA Attributes:**
```html
<button 
  aria-haspopup="listbox"
  aria-expanded="true/false"
  aria-controls="dropdown-id"
  aria-label="Select categories"
>

<div 
  role="listbox"
  aria-multiselectable="true"
  aria-activedescendant="option-id-3"
>

<li 
  role="option"
  aria-selected="true/false"
  id="option-id-1"
>
```

**Screen Reader Announcements:**
- Opening dropdown: "Categories dropdown opened, {count} options available"
- Selecting option: "{name} selected, {count} items selected"
- Removing option: "{name} removed, {count} items remaining"
- Creating new: "New category {name} created and selected"
- Max reached: "Maximum selections reached, remove an item to select more"

**Keyboard-only Operation:**
- All functionality accessible via keyboard
- Visible focus indicators
- Skip links for power users

## Visual States

### State Diagram

```
[Empty] → User clicks trigger → [Open, No Selection]
  ↓ User types search
[Open, Filtering Results]
  ↓ User selects option
[Open, Has Selection] ← User can continue selecting
  ↓ User clicks outside / Escape
[Closed, Has Selection] → Chips displayed above trigger
  ↓ User clicks trigger again
[Open, Has Selection] → Resume selecting
```

### Visual Mockup (ASCII)

```
┌─────────────────────────────────────────────┐
│ 💻 Programming ✕  🎓 Tutorials ✕          │ ← Selected chips
└─────────────────────────────────────────────┘
┌─────────────────────────────────────────────┐
│ Select more categories...              ˅   │ ← Trigger
└─────────────────────────────────────────────┘
┌─────────────────────────────────────────────┐
│ 🔍 Search categories...                     │ ← Search
├─────────────────────────────────────────────┤
│ + Create new: machine-learning              │ ← Create option
├─────────────────────────────────────────────┤
│ ☑ 💻 Programming              12 videos     │ ← Selected
│ ☑ 🎓 Tutorials                 8 videos     │ ← Selected
│ ☐ 🎨 Design                    5 videos     │ ← Available (highlighted)
│ ☐ 📊 Data Science              3 videos     │ ← Available
│ ☐ 🎵 Music                     2 videos     │ ← Available
├─────────────────────────────────────────────┤
│ Clear all (2)              [Done]           │ ← Footer
└─────────────────────────────────────────────┘
```

## Integration Examples

### Example 1: Category Selection in Save Form

```javascript
// In sidepanel.js
import { MultiSelectDropdown } from './lib/MultiSelectDropdown.js';
import { CategoryRepository } from './models/CategoryRepository.js';

const categoryRepo = new CategoryRepository();

// Initialize dropdown
const categoryDropdown = new MultiSelectDropdown({
  container: document.getElementById('category-selector-container'),
  placeholder: 'Select categories...',
  searchPlaceholder: 'Search or create categories...',
  allowCreate: true,
  maxSelections: 3, // Limit to 3 categories per video
  options: await categoryRepo.getMostUsed(20), // Popular categories
  selected: [], // No initial selection
  
  onChange: (selected) => {
    console.log('Categories selected:', selected);
    // Update form state
    formState.categories = selected.map(opt => opt.id);
  },
  
  onCreate: async (newCategory) => {
    // Create category in database
    const created = await categoryRepo.create(newCategory.name, {
      color: generateColorFromName(newCategory.name),
      createdBy: 'user'
    });
    return created; // Must return Option with id
  },
  
  onSearch: async (query) => {
    // Optional: async search for large datasets
    if (query.length >= 2) {
      const results = await categoryRepo.search(query);
      categoryDropdown.setOptions(results);
    }
  }
});
```

### Example 2: Tag Selection with AI Suggestions

```javascript
const tagDropdown = new MultiSelectDropdown({
  container: document.getElementById('tag-selector-container'),
  placeholder: 'Add tags...',
  searchPlaceholder: 'Search tags...',
  allowCreate: true,
  maxSelections: null, // Unlimited tags
  options: await tagRepo.getMostUsed(50),
  selected: aiSuggestedTagIds, // Pre-select AI-suggested tags
  
  onChange: (selected) => {
    formState.tags = selected.map(opt => opt.name);
    updateTagPreview(selected); // Update UI preview
  },
  
  onCreate: async (newTag) => {
    const created = await tagRepo.create(newTag.name, {
      createdBy: 'user'
    });
    return created;
  },
  
  formatOption: (option) => {
    // Custom formatting for AI-suggested vs user tags
    const badge = option.metadata?.source === 'ai' 
      ? '<span class="ai-badge">✨ AI</span>'
      : '';
    return `${option.name} ${badge}`;
  }
});

// Add AI suggestions programmatically
function applyAISuggestions(suggestions) {
  const ids = suggestions.map(tag => tag.id);
  tagDropdown.setSelected(ids);
}
```

### Example 3: Collection Filter in Library View

```javascript
const collectionFilter = new MultiSelectDropdown({
  container: document.getElementById('collection-filter-container'),
  placeholder: 'All collections',
  searchPlaceholder: 'Filter collections...',
  allowCreate: false, // Don't allow creating collections here
  closeOnSelect: false, // Keep open for multiple selections
  clearable: true,
  options: await collectionRepo.getAll(),
  
  onChange: (selected) => {
    // Filter library view by selected collections
    const collectionIds = selected.map(opt => opt.id);
    libraryView.filterByCollections(collectionIds);
  }
});
```

## Performance Considerations

### Optimization Strategies

1. **Virtual Scrolling** (if >100 options)
   - Render only visible options
   - Use Intersection Observer for lazy loading

2. **Debounced Search** (300ms)
   - Prevent excessive filtering on rapid typing
   - Cancel pending searches on new input

3. **Memoized Filtering**
   - Cache filtered results for same query
   - Clear cache on options update

4. **Lazy Option Loading**
   - Initial render with top 20 options
   - Load more on scroll or search

5. **Event Delegation**
   - Single click handler on options list
   - Use data attributes for option identification

### Memory Management

```javascript
// Proper cleanup
dropdown.destroy(); // Removes event listeners, clears DOM references

// Avoid memory leaks
dropdown.off('change', oldHandler); // Remove specific listener
```

## Testing Checklist

### Functional Tests
- [ ] Dropdown opens/closes correctly
- [ ] Search filters options in real-time
- [ ] Selecting option adds to selection
- [ ] Deselecting option removes from selection
- [ ] Creating new item works (when allowCreate=true)
- [ ] Max selections enforced (when maxSelections set)
- [ ] Clear all button removes all selections
- [ ] Keyboard navigation works (↑↓ arrows, Enter, Escape)
- [ ] Focus management correct (search auto-focus on open)
- [ ] Clicks outside close dropdown
- [ ] Change event fires with correct data

### Accessibility Tests
- [ ] Screen reader announces all actions
- [ ] All functionality keyboard-accessible
- [ ] ARIA attributes correct
- [ ] Focus indicators visible
- [ ] Color contrast meets WCAG AA standards
- [ ] Touch targets ≥44x44px (mobile)

### Edge Cases
- [ ] Empty options list shows empty state
- [ ] Search with no results shows no results message
- [ ] Very long option names truncate correctly
- [ ] Many selected items (>10) display correctly
- [ ] Rapid clicking doesn't break state
- [ ] Async onCreate returns properly
- [ ] Validator rejects invalid input

### Browser Compatibility
- [ ] Chrome latest (primary target)
- [ ] Edge latest
- [ ] Firefox latest
- [ ] Safari latest (bonus)

## Implementation Notes

### File Structure
```
lib/
  MultiSelectDropdown.js          # Main component class
  multiselect-dropdown.css        # Component styles (extracted from design-system.css)

tests/unit/lib/
  multiselect-dropdown.test.js    # Unit tests
```

### Dependencies
- **None** - Pure vanilla JavaScript
- Uses existing design system CSS variables
- Compatible with Chrome Extension MV3

### Browser APIs Used
- `Element.classList` - Class manipulation
- `Element.dataset` - Data attribute access
- `Element.scrollIntoView()` - Scroll to highlighted option
- `addEventListener` / `removeEventListener` - Event handling
- `customElements` (optional) - Could be web component in future

## Success Criteria (from tasks.md)

- [x] Component API documented (constructor options, methods, events)
- [x] HTML/CSS structure defined (complete with BEM naming)
- [x] Behavior specification complete (search, selection, keyboard nav)
- [x] Accessibility requirements listed (ARIA, screen reader, keyboard)
- [x] Visual mockup created (ASCII diagram with states)

## Next Steps

1. **Task 012**: Implement `lib/MultiSelectDropdown.js` following this spec
2. **Task 013**: Extract CSS into `styles/multiselect-dropdown.css` or add to `design-system.css`
3. **Testing**: Write comprehensive unit tests
4. **Integration**: Use in save form (categories/tags) and library filters
5. **Documentation**: Add usage examples to README.md

---

**Specification Status**: ✅ COMPLETE  
**Ready for Implementation**: YES  
**Estimated Implementation Time**: 3h (Task 012)
