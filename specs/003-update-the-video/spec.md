# Feature Specification: Video Entry Management System Refinement

**Feature Branch**: `003-update-the-video`  
**Created**: 2025-10-16  
**Status**: Draft  
**Input**: User description: "Update the video entry management system to refine saving, previewing, and editing"

## Execution Flow (main)
```
1. Parse user description from Input
   → Description provided: Video entry management system updates
2. Extract key concepts from description
   → Actors: Users (basic and advanced)
   → Actions: Save, preview, edit entries; generate AI insights
   → Data: Video metadata, AI-generated insights, user annotations
   → Constraints: Preserve original metadata, modular AI processing
3. For each unclear aspect:
   → All aspects clarified via ENTRIES.md reference document
4. Fill User Scenarios & Testing section
   → User flows defined for basic save, advanced save, preview, and edit
5. Generate Functional Requirements
   → 25 testable requirements identified across saving, previewing, editing, and AI insights
6. Identify Key Entities (if data involved)
   → Entities: Video Entry, AI Insights, Collection, Category, Tag
7. Run Review Checklist
   → No [NEEDS CLARIFICATION] markers
   → No implementation details included
8. Return: SUCCESS (spec ready for planning)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

---

## User Scenarios & Testing

### Primary User Story
A user discovers a YouTube video they want to save to their knowledge library. They click the save button, and the system automatically extracts video metadata and generates an AI summary, suggested category, and relevant tags using their local Ollama installation. A preview appears showing all the AI-generated insights along with the extracted metadata. The user can review and edit any AI suggestions, add personal notes, provide additional guidance for refinement, and optionally enable connection discovery to link this video with related content in their library. After confirming, the video is saved with both original metadata and AI insights stored separately for future regeneration.

### Acceptance Scenarios

#### Basic Saving Flow
1. **Given** a user is watching a YouTube video, **When** they click the save button, **Then** the system extracts title, author, published date, duration, description, video ID, and thumbnail URL from the platform
2. **Given** video metadata has been extracted, **When** the system processes the entry, **Then** it generates an AI summary, suggests a category, and generates tags automatically
3. **Given** AI processing is complete, **When** the preview is displayed, **Then** all fields (title, author, date, duration, description, thumbnail, AI summary, category, tags) are populated
4. **Given** the preview is shown, **When** the user selects a collection and confirms, **Then** the entry is saved with all original metadata preserved and AI insights stored separately

#### Advanced Saving Flow
1. **Given** a user is saving an entry, **When** they select "Advanced" mode, **Then** additional fields appear: manual category selection/creation, manual tag selection/creation, personal notes, and AI guidance input
2. **Given** advanced mode is active, **When** the user provides guidance text, **Then** this context influences the AI summary generation for higher accuracy
3. **Given** advanced mode is active, **When** the user checks "Find Connections", **Then** the system analyzes relationships with existing entries based on content similarity
4. **Given** the user has modified categories or tags, **When** they create a new category or tag, **Then** the system checks for duplicates and either uses existing or creates new entries

#### Preview and Editing Flow
1. **Given** a preview is displayed before saving, **When** the user provides natural language feedback in the comments field, **Then** the AI regenerates the summary incorporating this feedback while maintaining the original context
2. **Given** a preview is displayed, **When** the user edits categories or tags using multi-select dropdowns, **Then** they can add, remove, or modify selections before finalizing
3. **Given** a preview is displayed, **When** the user clicks "Go Back", **Then** the form returns to its previous state with all user inputs preserved
4. **Given** a video entry exists in the library, **When** the user views it in single element extended view, **Then** they can edit description, category, and tags fields

#### Library Viewing Flow
1. **Given** the user is in Library view, **When** entries are displayed, **Then** each shows thumbnail, title, author, published date, tags, and category in a clean layout
2. **Given** the user is viewing an entry, **When** they click to expand, **Then** the single element extended view displays all fields including video ID, full description, and AI-generated summary

### Edge Cases
- What happens when Ollama is not installed? → Extension shows setup screen with installation guide and blocks save functionality until Ollama is running
- What happens when Ollama service stops mid-session? → Extension detects disconnection, shows reconnection prompt, auto-recovers when service restarts
- What happens when a video ID already exists in the system? → System prevents duplicate entries and notifies the user with link to existing entry
- What happens when video metadata is incomplete or unavailable? → Fields are marked as "Not available" and user can optionally fill them manually
- What happens when AI processing fails? → System displays error with retry option, allows user to check Ollama status
- What happens when the user cancels during preview? → No entry is saved, form state is discarded
- What happens when categories or tags lists are very long? → Multi-select dropdowns support search/filtering for easy navigation
- What happens when connection discovery takes too long? → Process runs in background with progress indicator (can take 10-25s), user can continue other tasks
- What happens when clearing cache in settings? → All AI insights and generated content are removed, allowing for regeneration with potentially better models

---

## Requirements

### Functional Requirements

#### Saving Entries - Automatic Field Population
- **FR-001**: System MUST automatically extract and preserve original video metadata: title, author, published date, duration, description, video ID, and thumbnail URL from the video platform
- **FR-002**: System MUST NOT allow modification of original video metadata fields (title, author, published date, duration, description, video ID, thumbnail URL)
- **FR-003**: System MUST automatically generate an AI summary using available context (video description, platform metadata, transcription/captions if available)
- **FR-004**: System MUST automatically suggest or generate a category based on video platform categorization, title, description, and AI analysis
- **FR-005**: System MUST automatically generate tags based on video platform tags, title, description, and AI analysis
- **FR-006**: System MUST check for existing categories before creating new ones to avoid duplicates
- **FR-007**: System MUST check for existing tags before creating new ones to avoid duplicates
- **FR-008**: System MUST prevent saving duplicate entries when a video ID already exists in the system

#### Saving Entries - Advanced Features
- **FR-009**: System MUST provide an "Advanced" mode that exposes additional optional fields: manual category selection/creation, manual tag selection/creation, personal notes, and AI guidance
- **FR-010**: System MUST provide multi-select dropdowns for both categories and tags that allow easy selection of existing items and creation of new ones
- **FR-011**: System MUST accept optional user guidance text to influence AI summary generation and connection discovery
- **FR-012**: System MUST provide an optional "Find Connections" checkbox that triggers analysis of relationships with existing entries
- **FR-013**: System MUST require users to select or create a collection before saving an entry

#### Preview and Validation
- **FR-014**: System MUST display a preview of the entry before finalizing save, showing all fields in proper layout
- **FR-015**: System MUST allow users to edit categories and tags in the preview using multi-select dropdowns
- **FR-016**: System MUST accept natural language comments in preview to regenerate AI summary with user feedback incorporated
- **FR-017**: System MUST provide a "Go Back" option in preview that returns to the form with all user inputs preserved
- **FR-018**: System MUST provide "Confirm and Save" and "Cancel" options in preview
- **FR-019**: System MUST validate all fields before allowing save to ensure data integrity
- **FR-020**: System MUST display a loading indicator during the save process

#### Viewing and Editing Entries
- **FR-021**: System MUST provide a Library view showing entry previews with: thumbnail, title, author, published date, tags, and category
- **FR-022**: System MUST provide a single element extended view showing all fields including video ID, full description, duration, and AI summary
- **FR-023**: System MUST allow editing of description, category, and tags in the single element extended view
- **FR-024**: System MUST store AI insights (summary, categories, tags) separately from original video metadata while linking them by video ID or unique identifier
- **FR-025**: System MUST delete associated AI insights when an entry is deleted to maintain data integrity

### Key Entities

- **Video Entry**: Represents a saved video with original platform metadata (title, author, published date, duration, description, video ID, thumbnail URL). This is the immutable record of the video as it exists on the platform.

- **AI Insights**: Represents generated content for a video entry including AI summary, suggested category, and generated tags. Stored separately from Video Entry but linked by video ID. Can be regenerated without affecting original metadata.

- **Collection**: A user-created organizational container that groups related Video Entries together. Required for saving entries.

- **Category**: A classification label for video entries. Can be platform-provided, AI-suggested, or user-created. Shared across entries with duplicate prevention.

- **Tag**: A keyword or descriptor for video entries. Can be platform-provided, AI-generated, or user-created. Shared across entries with duplicate prevention. Multiple tags can be assigned to a single entry.

- **Connection**: A relationship between two or more video entries based on content similarity, shared categories, or shared tags. Discovered through optional AI analysis.

- **User Annotation**: Optional user-provided data including personal notes and AI guidance that influences processing but is stored separately from both original metadata and AI insights.

---

## Review & Acceptance Checklist

### Content Quality
- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

### Requirement Completeness
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous  
- [x] Success criteria are measurable
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

---

## Execution Status

- [x] User description parsed
- [x] Key concepts extracted
- [x] Ambiguities marked (none found)
- [x] User scenarios defined
- [x] Requirements generated
- [x] Entities identified
- [x] Review checklist passed

---
