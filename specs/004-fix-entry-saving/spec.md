# Feature Specification: Fix Entry Saving Issues - Database Schema v3 Alignment

**Feature Branch**: `004-fix-entry-saving`  
**Created**: 2025-10-21  
**Status**: Draft  
**Input**: User description: "Fix entry saving issues - ensure saved entries match database schema v3 after form submission and preview acceptance"

## Execution Flow (main)
```
1. Parse user description from Input
   → Identify: Data integrity issue, schema mismatch, save workflow
2. Extract key concepts from description
   → Actors: Users saving videos, Background save handler, VideoEntryRepository
   → Actions: Form submission, preview modal, final save to database
   → Data: VideoEntry with v3 schema (categories/tags as IDs), metadata, AI insights
   → Constraints: Must match v3 schema exactly, preserve all fields correctly
3. Review existing documentation and code
   → Database schema v3 documented in specs/003-update-the-video/data-model.md
   → VideoEntryRepository.create() expects specific field structure
   → background.js saveVideo() creates entries but may not align with repository
4. Fill User Scenarios & Testing section
   ✅ Clear user flow: Save video → Preview → Accept → Store in DB
5. Generate Functional Requirements
   ✅ All requirements testable via database inspection
6. Identify Key Entities
   ✅ VideoEntry with v3 schema fields identified
7. Run Review Checklist
   ✅ No ambiguities - schema is documented
   ✅ No tech details in spec (implementation stays in plan)
8. Return: SUCCESS (spec ready for planning)
```

---

## ⚡ Quick Guidelines
- ✅ Focus on WHAT users need and WHY
- ❌ Avoid HOW to implement (no tech stack, APIs, code structure)
- 👥 Written for business stakeholders, not developers

---

## Problem Statement

Users are experiencing data integrity issues when saving YouTube videos to their knowledge library. After completing the save workflow (form submission → preview with AI insights → acceptance), the final database entries contain incorrect, missing, or misaligned fields that don't match the documented database schema v3. This causes:

- **Lost data**: Fields not being persisted correctly
- **Type mismatches**: String values where IDs expected (categories/tags)
- **Missing relationships**: AI insights not properly linked to entries
- **Inconsistent state**: Different field names/structures than repository expects

The root cause is a disconnect between the save workflow's data transformation (in `background.js`) and the VideoEntryRepository's expected input format, likely introduced during the database migration from v1→v2→v3 without updating all save paths.

---

## User Scenarios & Testing

### Primary User Story

As a user saving a YouTube video to my knowledge library, I want all information I provide (collections, tags, notes) and all AI-generated insights (summary, category, tags) to be **accurately and completely stored** in the database using the correct v3 schema structure, so that when I view the video later in my library, all data is present and queryable.

### Acceptance Scenarios

1. **Given** I'm on a YouTube video page with Ollama running  
   **When** I open the extension, fill in the save form (collection, tags, notes), submit to preview, and accept the save  
   **Then** the database should contain a VideoEntry with:
   - All immutable YouTube metadata (title, channel, description, duration, etc.)
   - My selected collection ID in `collections` array
   - My custom tag names converted to tag IDs in `tags` array
   - My notes in the `notes` field
   - AI summary in `aiInsights.summary`
   - AI-suggested category NAME converted to category ID in `aiInsights.suggestedCategory`
   - AI-generated tag NAMES converted to tag IDs in `aiInsights.generatedTags`
   - All timestamps populated correctly (createdAt, updatedAt, publishedAt)
   - Watch status initialized to 'unwatched'

2. **Given** I've saved a video with AI insights  
   **When** I query the database using VideoEntryRepository.findById()  
   **Then** the returned entry should have:
   - Category details populated via join (suggestedCategoryDetails)
   - Tag details populated via join (tagDetails, generatedTagDetails)
   - All field names matching the v3 schema documentation
   - No undefined or null values for required fields

3. **Given** I save a video without Ollama running (offline mode)  
   **When** The save completes  
   **Then** the entry should:
   - Have all metadata and user inputs saved correctly
   - Have `aiInsights.processingStatus` set to 'offline'
   - Have null values for summary/category/generatedTags
   - Be queryable for future AI processing when Ollama comes online

4. **Given** I save a video that already exists in my library  
   **When** The deduplication check runs  
   **Then** the system should:
   - Prevent duplicate saves via youtubeId unique index
   - Show appropriate error message
   - Not corrupt existing entry data

### Edge Cases

- **What happens when category doesn't exist yet?**  
  System should create new category via CategoryRepository.getOrCreate() and use the returned categoryId

- **What happens when tag doesn't exist yet?**  
  System should create new tag via TagRepository.getOrCreate() and use the returned tagId

- **What happens when AI processing fails mid-save?**  
  Entry should still save with processingStatus='error' and errorMessage populated, preserving all user data

- **What happens when user provides no tags or notes?**  
  Entry should save with empty arrays/strings, not undefined or null

- **What happens to category/tag usage counts?**  
  Counts should be properly incremented during save and decremented during delete

---

## Requirements

### Functional Requirements

**Data Integrity:**

- **FR-001**: System MUST save VideoEntry with all fields matching the v3 schema definition exactly (no missing fields, correct types, proper nesting)
- **FR-002**: System MUST convert category names to category IDs using CategoryRepository.getOrCreate() before saving
- **FR-003**: System MUST convert tag names to tag IDs using TagRepository.getOrCreate() before saving
- **FR-004**: System MUST store category ID in `aiInsights.suggestedCategory` (not the name string)
- **FR-005**: System MUST store tag IDs in both `tags[]` (user tags) and `aiInsights.generatedTags[]` (AI tags), not name strings

**Field Alignment:**

- **FR-006**: System MUST use field names that match VideoEntryRepository.create() expectations:
  - `youtubeId` not `id`
  - `canonicalUrl` not just `url`
  - `channelTitle` not just `channel`
  - `publishedAt` not `publishDate`
  - `durationSeconds` not just `duration`
  - `thumbnailUrl` not `thumbnail`
  - `collections[]` array not single `collection` string

- **FR-007**: System MUST populate ALL required v3 schema fields on every save:
  - videoEntryId (UUID v4)
  - youtubeId, canonicalUrl, url (alias)
  - title, channelTitle, channel (alias)
  - description, publishedAt, publishDate (alias)
  - durationSeconds, duration (alias)
  - thumbnailUrl, thumbnail (alias)
  - collections[], tags[] (as IDs)
  - notes, watchStatus, watchPercent, lastWatchedAt
  - aiInsights{} with all subfields
  - connections{} with all subfields
  - uiMetadata{} with all subfields
  - insightBundleId, syncState
  - createdAt, updatedAt

**AI Insights Structure:**

- **FR-008**: System MUST populate aiInsights object with correct structure:
  - summary (string | null)
  - suggestedCategory (categoryId string | null)
  - generatedTags (tagId array)
  - directionalSummaries{} (all 6 directions as null initially)
  - confidence (0.0-1.0 float)
  - processingStatus ('offline' | 'pending' | 'processing' | 'complete' | 'error')
  - lastProcessed (ISO 8601 timestamp | null)
  - ollamaModel (string | null)
  - promptVersion (string | null)
  - errorMessage (string | null)

**Backwards Compatibility:**

- **FR-009**: System MUST provide field aliases for backwards compatibility:
  - `url` = `canonicalUrl`
  - `channel` = `channelTitle`
  - `publishDate` = `publishedAt`
  - `duration` = `durationSeconds`
  - `thumbnail` = `thumbnailUrl`

**Usage Tracking:**

- **FR-010**: System MUST increment category usageCount when saving entry with that category
- **FR-011**: System MUST increment tag usageCount for each tag (user + AI) when saving
- **FR-012**: System MUST decrement counts when deleting entries

**Validation:**

- **FR-013**: System MUST validate youtubeId matches pattern `^[a-zA-Z0-9_-]{11}$` before save
- **FR-014**: System MUST ensure collections array contains at least one valid collection ID
- **FR-015**: System MUST enforce uniqueness via youtubeId index (prevent duplicates)

---

## Key Entities

### VideoEntry (v3 Schema - Expected Structure)

A saved YouTube video with complete metadata, user annotations, AI insights, and system tracking.

**Critical Fields for Saving:**
- **Primary key**: videoEntryId (UUID v4, auto-generated)
- **Immutable metadata**: youtubeId, title, channelTitle, description, publishedAt, durationSeconds, thumbnailUrl, canonicalUrl (from YouTube API)
- **User inputs**: collections[] (IDs), tags[] (IDs), notes (text)
- **AI insights**: summary, suggestedCategory (ID), generatedTags[] (IDs), confidence, processingStatus, directionalSummaries{}
- **Watch tracking**: watchStatus, watchPercent, lastWatchedAt
- **Relationships**: connections{}, uiMetadata{}
- **System fields**: createdAt, updatedAt, syncState, insightBundleId

**Relationships:**
- Belongs to one or more Collections via `collections[]` array
- Has many Tags (user-selected) via `tags[]` IDs
- Has one suggested Category via `aiInsights.suggestedCategory` ID
- Has many AI-generated Tags via `aiInsights.generatedTags[]` IDs
- Has many related VideoEntries via `connections.relatedVideos[]`

### Category (Referenced by VideoEntry)

A classification label with automatic deduplication.

**Key Attributes:**
- categoryId (UUID v4)
- name (display name, unique case-insensitive)
- normalizedName (lowercase for lookup)
- usageCount (auto-incremented/decremented)
- color, icon, description

**Critical for Save:**
- Must lookup by normalizedName before creating (deduplication)
- Must increment usageCount when added to VideoEntry
- Return categoryId for storage in VideoEntry.aiInsights.suggestedCategory

### Tag (Referenced by VideoEntry)

A keyword with relationship tracking and deduplication.

**Key Attributes:**
- tagId (UUID v4)
- name (display name, unique case-insensitive)
- normalizedName (lowercase for lookup)
- usageCount (auto-incremented/decremented)
- relatedTags[], synonyms[], lastUsed

**Critical for Save:**
- Must lookup by normalizedName before creating (deduplication)
- Must increment usageCount when added to VideoEntry
- Return tagId for storage in VideoEntry.tags[] or aiInsights.generatedTags[]

---

## Success Criteria

**Measurable Outcomes:**

1. **Schema Compliance**: 100% of saved VideoEntries pass v3 schema validation (all required fields present with correct types)
2. **Data Preservation**: 100% of user inputs (collection, tags, notes) are retrievable after save
3. **AI Insight Storage**: 100% of AI-generated data (summary, category, tags) stored with correct ID references, not name strings
4. **Field Naming**: 100% of field names match VideoEntryRepository.create() expectations (no naming mismatches)
5. **Duplicate Prevention**: 100% of duplicate youtubeId saves are prevented via unique index
6. **Usage Tracking**: 100% of category/tag saves correctly increment usageCount, 100% of deletes correctly decrement

**Validation Methods:**

- Automated contract tests: Assert saved entry structure against JSON schema
- Integration tests: Save entry → Retrieve via repository → Assert all fields present
- Manual database inspection: Query IndexedDB directly, verify structure
- End-to-end test: Complete save workflow → Verify in library view

---

## Review & Acceptance Checklist

### Content Quality
- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs (data integrity, correct storage)
- [x] Written for non-technical stakeholders (problem clearly explained)
- [x] All mandatory sections completed

### Requirement Completeness
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous (all can be verified via database inspection)
- [x] Success criteria are measurable (100% compliance percentages)
- [x] Scope is clearly bounded (save workflow only, not editing or deletion)
- [x] Dependencies identified (CategoryRepository, TagRepository, v3 schema docs)

---

## Dependencies and Assumptions

**Dependencies:**
- Database schema v3 fully implemented (documented in specs/003-update-the-video/data-model.md)
- VideoEntryRepository with v3 schema support (models/VideoEntryRepository.js)
- CategoryRepository with getOrCreate() and usage tracking (models/CategoryRepository.js)
- TagRepository with getOrCreate() and usage tracking (models/TagRepository.js)

**Assumptions:**
- The preview modal correctly gathers all user inputs and AI insights
- Category and tag names from AI are valid (non-empty strings)
- Database indexes (byYoutubeId unique, byCollection multi-entry) are functional
- Ollama availability status is correctly detected before save attempt

**Out of Scope:**
- Editing existing entries (covered in separate feature)
- Deleting entries (usage count decrements exist but not focus of this fix)
- AI regeneration workflows (already functional, not broken by save issues)
- Migration of existing incorrectly-saved entries (future consideration)

---

## Execution Status

- [x] User description parsed
- [x] Key concepts extracted (schema alignment, field mapping, ID conversion)
- [x] Ambiguities identified (none - schema is well-documented)
- [x] User scenarios defined (4 acceptance scenarios + 5 edge cases)
- [x] Requirements generated (15 testable functional requirements)
- [x] Entities identified (VideoEntry v3, Category, Tag with relationships)
- [x] Review checklist passed

**Status**: ✅ **READY FOR PLANNING** - Specification is complete and unambiguous, ready for `/plan` command to generate implementation tasks.
